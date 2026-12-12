import { cheapestId, isSortKey, SORT_OPTIONS, sortListings, type SortKey } from '../lib/compare';
import { DEFAULT_FEES, formatMan, formatYen, normalizeFees, type FeeSettings } from '../lib/cost';
import { csvFileName, toCsv, toTsv } from '../lib/export';
import { FREE_TIER_ITEM_LIMIT, getLicenseStatus } from '../lib/license';
import { chromeStore, DEFAULT_SETTINGS, LISTINGS_KEY, type Settings } from '../lib/storage';
import { SITE_LABELS, type SavedListing } from '../lib/types';
import './popup.css';

const store = chromeStore();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const rowsEl = $<HTMLTableSectionElement>('rows');
const emptyEl = $<HTMLParagraphElement>('empty');
const countEl = $<HTMLSpanElement>('count');
const bestEl = $<HTMLSpanElement>('best');
const toastEl = $<HTMLDivElement>('toast');
const sortEl = $<HTMLSelectElement>('sort');
const csvBtn = $<HTMLButtonElement>('csv');
const tsvBtn = $<HTMLButtonElement>('tsv');
const clearBtn = $<HTMLButtonElement>('clear');
const form = $<HTMLFormElement>('settings');

let listings: SavedListing[] = [];
let sortKey: SortKey = 'trueMonthly';
let toastTimer: number | undefined;

function toast(msg: string, isError = false): void {
  toastEl.textContent = msg;
  toastEl.className = `toast${isError ? ' err' : ''}`;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.textContent = ''), 2500);
}

function td(text: string, className = ''): HTMLTableCellElement {
  const cell = document.createElement('td');
  cell.textContent = text;
  if (className) cell.className = className;
  return cell;
}

function safeHref(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

/** 0 → "なし", 85000 → "8.5万". */
function shortYen(n: number): string {
  return n > 0 ? formatMan(n).replace('円', '') : 'なし';
}

function describe(l: SavedListing): string {
  return [
    SITE_LABELS[l.site] ?? l.site,
    l.layout,
    l.area !== null ? `${l.area}㎡` : '',
    l.age !== null ? (l.age === 0 ? '新築' : `築${l.age}年`) : '',
    `敷${shortYen(l.deposit)}/礼${shortYen(l.keyMoney)}`,
    l.otherOneTime ? `他一時金${shortYen(l.otherOneTime)}` : '',
    l.otherMonthly ? `他月額${formatYen(l.otherMonthly)}` : '',
    l.guarantorAnnual ? `保証更新${formatYen(l.guarantorAnnual)}/年` : '',
    l.parkingFee ? `駐車場${formatYen(l.parkingFee)}${l.includeParking ? '込' : '(未算入)'}` : '',
  ]
    .filter(Boolean)
    .join('・');
}

function render(): void {
  const sorted = sortListings(listings, sortKey);
  const bestId = cheapestId(listings);
  rowsEl.replaceChildren();

  for (const l of sorted) {
    const tr = document.createElement('tr');
    if (l.id === bestId) tr.className = 'best';

    const nameCell = document.createElement('td');
    nameCell.className = 'title';
    if (l.id === bestId) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = '最安';
      nameCell.append(badge);
    }
    const href = safeHref(l.url);
    const a = document.createElement(href ? 'a' : 'span');
    a.className = 'name';
    a.textContent = l.name;
    if (href && a instanceof HTMLAnchorElement) {
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = l.name;
    }
    nameCell.append(a);
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = describe(l);
    nameCell.append(meta);
    if (l.memo) {
      const memo = document.createElement('div');
      memo.className = 'memo';
      memo.textContent = l.memo;
      nameCell.append(memo);
    }
    tr.append(nameCell);

    tr.append(
      td(formatYen(l.trueMonthly), 'num strong'),
      td(formatYen(l.initialCost), 'num'),
      td(formatYen(l.twoYearTotal), 'num'),
      td(formatYen(l.monthlyTotal), 'num'),
      td(l.walkMinutes !== null ? `${l.walkMinutes}分` : '—', 'num'),
      td(l.pricePerSqm !== null ? formatYen(l.pricePerSqm) : '—', 'num'),
    );

    const delCell = document.createElement('td');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del';
    del.textContent = '×';
    del.title = '削除';
    del.setAttribute('aria-label', `${l.name} を削除`);
    del.addEventListener('click', async () => {
      listings = await store.deleteListing(l.id);
      render();
      toast('削除しました');
    });
    delCell.append(del);
    tr.append(delCell);
    rowsEl.append(tr);
  }

  const best = listings.find((l) => l.id === bestId);
  countEl.textContent = String(listings.length);
  bestEl.textContent = best ? formatYen(best.trueMonthly) : '—';
  emptyEl.hidden = listings.length > 0;
  for (const b of [csvBtn, tsvBtn, clearBtn]) b.disabled = listings.length === 0;
}

function downloadCsv(): void {
  const blob = new Blob([toCsv(sortListings(listings, sortKey))], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = csvFileName();
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('CSVをダウンロードしました');
}

async function copyTsv(): Promise<void> {
  const text = toTsv(sortListings(listings, sortKey));
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('TSVをコピーしました。Googleスプレッドシートに貼り付けできます');
}

// ---- settings form ----
const field = (name: keyof FeeSettings) => form.elements.namedItem(name) as HTMLInputElement;
const FEE_KEYS = Object.keys(DEFAULT_FEES) as (keyof FeeSettings)[];

const parkingBox = () => form.elements.namedItem('includeParking') as HTMLInputElement;

function loadFees(s: Pick<Settings, 'fees' | 'includeParking'>): void {
  for (const k of FEE_KEYS) field(k).value = String(s.fees[k]);
  parkingBox().checked = s.includeParking;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fees = normalizeFees(Object.fromEntries(FEE_KEYS.map((k) => [k, field(k).value])));
  const saved = await store.saveSettings({ fees, includeParking: parkingBox().checked });
  loadFees(saved);
  toast('設定を保存しました');
});

$('resetFees').addEventListener('click', async () => {
  const saved = await store.saveSettings({ fees: { ...DEFAULT_FEES }, includeParking: DEFAULT_SETTINGS.includeParking });
  loadFees(saved);
  toast('初期値に戻しました');
});

// ---- wiring ----
for (const o of SORT_OPTIONS) {
  const opt = document.createElement('option');
  opt.value = o.key;
  opt.textContent = o.label;
  sortEl.append(opt);
}
sortEl.addEventListener('change', () => {
  if (!isSortKey(sortEl.value)) return;
  sortKey = sortEl.value;
  render();
  void store.saveSettings({ sortKey });
});
csvBtn.addEventListener('click', downloadCsv);
tsvBtn.addEventListener('click', () => void copyTsv());
clearBtn.addEventListener('click', async () => {
  if (!confirm(`保存済みの ${listings.length} 件をすべて削除します。元に戻せません。よろしいですか？`)) return;
  await store.clearListings();
  listings = [];
  render();
  toast('すべて削除しました');
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[LISTINGS_KEY]) {
    const v = changes[LISTINGS_KEY].newValue;
    listings = Array.isArray(v) ? (v as SavedListing[]) : [];
    render();
  }
});

async function init(): Promise<void> {
  const [loaded, settings, license] = await Promise.all([store.getListings(), store.getSettings(), getLicenseStatus()]);
  listings = loaded;
  sortKey = settings.sortKey;
  sortEl.value = sortKey;
  loadFees(settings);
  render();
  $('license').textContent = license.isPro ? '保存件数：無制限' : `保存件数：${listings.length}/${FREE_TIER_ITEM_LIMIT}件`;
}

void init();

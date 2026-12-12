/**
 * Shared, site-agnostic extraction helpers.
 *
 * Each site extractor tries (1) its own CSS selectors, then (2) generic label → value lookups over
 * th/td, dt/dd and "label: value" text, then (3) <meta>/<title>. Anything still missing stays null
 * and the panel asks the user to type it in.
 */
import {
  dedupeCostItems,
  extractYenAmount,
  parseAge,
  parseArea,
  parseCostItems,
  parseFeeAmount,
  parseGuarantorAnnual,
  parseLayout,
  parseParkingFee,
  parseRenewalFee,
  parseWalkMinutes,
  parseYen,
  type CostItem,
  type CostKind,
} from '../lib/parseRental';
import type { ListingInfo, SiteId } from '../lib/types';

export interface Extractor {
  site: SiteId;
  /** True when the URL looks like a single-listing detail page. */
  isListingPage(url: URL): boolean;
  extract(doc: Document, url: URL, now?: Date): ListingInfo;
}

export type Field = 'name' | 'rent' | 'managementFee' | 'deposit' | 'keyMoney' | 'layout' | 'area' | 'walk' | 'age';

export type SiteSelectors = Partial<Record<Field, readonly string[]>>;

export function textOf(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/[\s 　]+/g, ' ').trim();
}

/** First non-empty text among the selectors (invalid selectors are skipped, never thrown). */
export function firstText(root: ParentNode, selectors: readonly string[] | undefined): string {
  for (const sel of selectors ?? []) {
    try {
      for (const el of Array.from(root.querySelectorAll(sel))) {
        const t = textOf(el);
        if (t) return t;
      }
    } catch {
      /* invalid selector on this engine — try the next one */
    }
  }
  return '';
}

const LABEL_MAX = 24;

/** All (label, value) pairs from th→td, dt→dd and label-ish sibling pairs on the page. */
export function labelPairs(root: ParentNode): [string, string][] {
  const pairs: [string, string][] = [];
  for (const th of Array.from(root.querySelectorAll('th'))) {
    const label = textOf(th);
    if (!label || label.length > LABEL_MAX) continue;
    let td = th.nextElementSibling;
    while (td && td.tagName !== 'TD') td = td.nextElementSibling;
    if (td) pairs.push([label, textOf(td)]);
  }
  for (const dt of Array.from(root.querySelectorAll('dt'))) {
    const label = textOf(dt);
    if (!label || label.length > LABEL_MAX) continue;
    let dd = dt.nextElementSibling;
    while (dd && dd.tagName !== 'DD') dd = dd.nextElementSibling;
    if (dd) pairs.push([label, textOf(dd)]);
  }
  return pairs;
}

const norm = (s: string) => s.normalize('NFKC').replace(/\s+/g, '');

/** Value whose label matches one of the patterns (first match in document order). */
export function byLabel(pairs: readonly [string, string][], patterns: readonly RegExp[]): string {
  for (const re of patterns) {
    for (const [label, value] of pairs) if (re.test(norm(label)) && value) return value;
  }
  return '';
}

/** "管理費・共益費: 5000円" style inline text. Returns the part after the label, up to the next separator. */
export function inlineValue(root: ParentNode, label: RegExp): string {
  for (const el of Array.from(root.querySelectorAll('li, span, p, div'))) {
    if (el.children.length > 4) continue;
    const t = textOf(el);
    if (!t || t.length > 80) continue;
    const n = t.normalize('NFKC');
    // Value ends at a separator or where the next "label:" starts ("敷金: 8.5万円 礼金: -").
    const m = n.match(new RegExp(`(?:${label.source})\\s*[:：]\\s*(.+?)(?=\\s+[^\\s:：]+\\s*[:：]|[/／|｜]|$)`));
    if (m) return m[1].trim();
  }
  return '';
}

/** Split "1ヶ月 / 1ヶ月" (敷金/礼金 combined cell) into its two halves. */
export function splitPair(value: string): [string, string] {
  const parts = value.split(/\s*[/／]\s*/);
  return [parts[0] ?? '', parts[1] ?? ''];
}

/** "8.5万円 (5,000円)" or "8.5万円（管理費等 5,000円）" → [rent, fee]. */
export function splitRentWithFee(value: string): [string, string] {
  const m = value.normalize('NFKC').match(/^(.*?)[(（]\s*(?:管理費等?|共益費|管理費・共益費)?\s*[:：]?\s*(.*?)[)）]/);
  return m ? [m[1].trim(), m[2].trim()] : [value, ''];
}

/** Strip site boilerplate from a page title: "〇〇 2階 1LDK【SUUMO】" → "〇〇 2階 1LDK". */
export function cleanName(raw: string): string {
  return raw
    .replace(/[【\[]\s*(?:SUUMO|スーモ|LIFULL HOME'?S|HOME'?S|ホームズ|アットホーム|at home)[^】\]]*[】\]]/gi, '')
    .replace(/[|｜].*$/, '')
    .replace(/(?:の)?(?:賃貸(?:物件|住宅|マンション|アパート)?(?:情報|詳細)?|物件詳細(?:情報)?)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

const LABELS = {
  rent: [/^(?:賃料|家賃)$/, /^(?:賃料|家賃)/],
  rentWithFee: [/^賃料[(（]管理費/, /^賃料\/管理費/],
  managementFee: [/^(?:管理費(?:・共益費)?|共益費|管理費等|管理費・共益費等?)$/, /管理費|共益費/],
  depositKey: [/^敷金[/／・]礼金$/, /^敷[/／]礼$/],
  deposit: [/^敷金$/, /^敷金(?!.*礼)/],
  keyMoney: [/^礼金$/, /^礼金/],
  layout: [/^間取り?$/, /^間取り/],
  area: [/^(?:専有面積|面積|使用部分面積)$/, /専有面積|面積/],
  walk: [/^(?:交通|最寄駅|駅徒歩|アクセス|最寄り駅)$/, /交通|駅/],
  age: [/^(?:築年数|築年月|築年数\/築年月|竣工|完成時期|建築年月)$/, /築/],
  renewal: [/^更新料$/, /^更新料/, /^更新(?:時)?費用$/],
  guarantor: [/^保証会社$/, /^保証会社/, /^保証(?:人|委託)/],
  parking: [/^(?:駐車場|駐車場料金|駐車場代|駐車料金|駐車場\(月額\)|パーキング)$/, /^駐車場(?!.*駐輪)/],
} as const;

/** Cells that list extra fees as "項目名：金額" — the cell name decides the default kind. */
const OTHER_COST_CELLS: readonly { re: RegExp; hint: CostKind | null }[] = [
  { re: /^(?:その他月額費用|その他月額|月額費用|ほか月額費用|毎月の費用)/, hint: 'monthly' },
  { re: /^(?:その他一時金|その他初期費用|ほか初期費用|初期費用その他|入居時費用|その他一時費用)/, hint: 'oneTime' },
  { re: /^(?:その他費用|その他の費用|ほか諸費用|諸費用|その他諸費用|備考|その他)$/, hint: null },
];
const KEY_ROW = /^(?:鍵交換|鍵交換費用?|鍵交換代|カギ交換)$/;
const INSURANCE_ROW = /^(?:損保|火災保険|損害保険|保険|住宅保険)$/;

/** Hidden costs from every matching cell on the page (all cells, not only the first). */
export function extractOtherCosts(pairs: readonly [string, string][]): CostItem[] {
  const items: CostItem[] = [];
  for (const [rawLabel, value] of pairs) {
    const label = norm(rawLabel);
    const cell = OTHER_COST_CELLS.find((c) => c.re.test(label));
    if (cell) {
      items.push(...parseCostItems(value, cell.hint));
      continue;
    }
    // Dedicated rows: "鍵交換 | 22,000円", "損保 | 要 2万円 2年"
    const category = KEY_ROW.test(label) ? 'key' : INSURANCE_ROW.test(label) ? 'insurance' : null;
    if (!category) continue;
    const yen = extractYenAmount(value);
    const free = /^(?:なし|無し|無料|不要|込み?|-)$/.test(norm(value));
    if (yen !== null || free) {
      items.push({ label: category === 'key' ? '鍵交換' : '火災保険', amount: yen ?? 0, kind: 'oneTime', category });
    }
  }
  return dedupeCostItems(items);
}

/** All values whose label matches (for cells that may repeat, e.g. PC + mobile tables). */
function allByLabel(pairs: readonly [string, string][], patterns: readonly RegExp[]): string[] {
  return pairs.filter(([l, v]) => v && patterns.some((re) => re.test(norm(l)))).map(([, v]) => v);
}

/**
 * Generic extraction with site-specific selectors taking precedence.
 * `now` is injectable so building age is deterministic in tests.
 */
export function extractListing(
  doc: Document,
  url: URL,
  site: SiteId,
  sel: SiteSelectors,
  now: Date = new Date(),
): ListingInfo {
  const pairs = labelPairs(doc);
  const pick = (field: Field, labels: readonly RegExp[], inline?: RegExp): string =>
    firstText(doc, sel[field]) || byLabel(pairs, labels) || (inline ? inlineValue(doc, inline) : '');

  // --- rent & management fee (may be combined: "8.5万円 (5,000円)") ---
  let rentText = firstText(doc, sel.rent);
  let feeText = firstText(doc, sel.managementFee);
  if (!rentText) {
    const combined = byLabel(pairs, LABELS.rentWithFee);
    if (combined) {
      const [r, f] = splitRentWithFee(combined);
      rentText = r;
      feeText ||= f;
    }
  }
  if (!rentText) rentText = byLabel(pairs, LABELS.rent) || inlineValue(doc, /賃料|家賃/);
  if (/[(（]/.test(rentText)) {
    const [r, f] = splitRentWithFee(rentText);
    rentText = r;
    if (!feeText) feeText = f;
  }
  if (!feeText) feeText = byLabel(pairs, LABELS.managementFee) || inlineValue(doc, /管理費・共益費|管理費|共益費/);
  const rent = parseYen(rentText);
  const rentOrNull = rent !== null && rent > 0 ? rent : null;

  // --- deposit & key money (may be combined: "1ヶ月 / 1ヶ月") ---
  let depositText = firstText(doc, sel.deposit);
  let keyText = firstText(doc, sel.keyMoney);
  if (!depositText || !keyText) {
    const combined = byLabel(pairs, LABELS.depositKey);
    if (combined) {
      const [d, k] = splitPair(combined);
      depositText ||= d;
      keyText ||= k;
    }
  }
  depositText ||= byLabel(pairs, LABELS.deposit) || inlineValue(doc, /敷金/);
  keyText ||= byLabel(pairs, LABELS.keyMoney) || inlineValue(doc, /礼金/);

  const layoutText = pick('layout', LABELS.layout, /間取り/);
  const areaText = pick('area', LABELS.area, /専有面積|面積/);
  const walkText = pick('walk', LABELS.walk);
  const ageText = pick('age', LABELS.age, /築年数|築年月/);

  // --- hidden costs ---
  const otherCosts = extractOtherCosts(pairs);
  const renewalFee = parseRenewalFee(byLabel(pairs, LABELS.renewal) || inlineValue(doc, /更新料/), rentOrNull);
  const monthlyTotal = rentOrNull !== null ? rentOrNull + (parseYen(feeText) ?? 0) : null;
  // The guarantor's yearly fee is usually in the 保証会社 cell but sometimes in その他費用 / 備考.
  const guarantorTexts: [string, boolean][] = [
    ...allByLabel(pairs, LABELS.guarantor).map((v) => [v, true] as [string, boolean]),
    ...pairs
      .filter(([l]) => OTHER_COST_CELLS.some((c) => c.re.test(norm(l))))
      .map(([, v]) => [v, false] as [string, boolean]),
  ];
  let guarantorAnnual: number | null = null;
  for (const [t, isCell] of guarantorTexts) {
    guarantorAnnual = parseGuarantorAnnual(t, monthlyTotal, isCell);
    if (guarantorAnnual !== null) break;
  }

  const parkingFee = parseParkingFee(byLabel(pairs, LABELS.parking));

  const name = cleanName(
    firstText(doc, sel.name) ||
      textOf(doc.querySelector('h1')) ||
      doc.querySelector('meta[property="og:title"]')?.getAttribute('content') ||
      doc.title,
  );

  return {
    site,
    name,
    rent: rentOrNull,
    managementFee: parseYen(feeText),
    deposit: parseFeeAmount(depositText, rentOrNull),
    keyMoney: parseFeeAmount(keyText, rentOrNull),
    layout: parseLayout(layoutText),
    area: parseArea(areaText),
    walkMinutes: parseWalkMinutes(walkText),
    age: parseAge(ageText, now),
    otherCosts,
    renewalFee,
    guarantorAnnual,
    parkingFee,
    url: `${url.origin}${url.pathname}${url.search}`,
  };
}

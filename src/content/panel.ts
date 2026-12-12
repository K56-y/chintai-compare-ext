/** Floating 2-year cost panel rendered inside a Shadow DOM (bottom-right, collapsible to a pill). */
import {
  calculateCosts,
  estimateInsuranceKey,
  formatYen,
  normalizeFees,
  type CostBreakdown,
  type CostInput,
  type FeeSettings,
} from '../lib/cost';
import {
  parseArea,
  parseFeeAmount,
  parseLayout,
  parseNumber,
  parseRenewalFee,
  parseYen,
  sumCostItems,
  type CostItem,
} from '../lib/parseRental';
import { newId, type Settings, type Store } from '../lib/storage';
import { SITE_LABELS, type ListingInfo, type SavedListing, type SiteId } from '../lib/types';
import css from './panel.css?inline';

export const HOST_ID = 'chintai-compare-ext-host';

export type ExtractState = 'loading' | 'ok' | 'partial';

type InputField =
  | 'name'
  | 'rent'
  | 'managementFee'
  | 'deposit'
  | 'keyMoney'
  | 'layout'
  | 'area'
  | 'walk'
  | 'age'
  | 'otherOneTime'
  | 'otherMonthly'
  | 'guarantorAnnual'
  | 'renewal'
  | 'insuranceKey'
  | 'parkingFee';

/** "鍵交換費用 ¥22,000・室内清掃 ¥55,000／24時間サポート ¥1,100/月" */
export function describeCostItems(items: readonly CostItem[]): string {
  const one = items.filter((i) => i.kind === 'oneTime').map((i) => `${i.label} ${formatYen(i.amount)}`);
  const mon = items.filter((i) => i.kind === 'monthly').map((i) => `${i.label} ${formatYen(i.amount)}/月`);
  return [one.join('・'), mon.join('・')].filter(Boolean).join('／');
}

const TEMPLATE = /* html */ `
<div class="root">
  <button class="pill" data-ref="pill" type="button" title="パネルを開く" hidden>
    <span class="dot"></span><span data-ref="pillText">賃貸コスト</span>
  </button>
  <section class="panel" data-ref="panel" aria-label="賃貸2年コスト計算">
    <header class="header">
      <span class="brand">賃貸2年コスト</span>
      <span class="badge" data-ref="site"></span>
      <span class="spacer"></span>
      <button class="icon-btn" data-ref="refresh" type="button" title="ページから再取得" aria-label="再取得">↻</button>
      <button class="icon-btn" data-ref="collapse" type="button" title="最小化" aria-label="最小化">–</button>
    </header>
    <div class="body">
      <div class="notice" data-ref="notice" hidden></div>
      <div class="hero" aria-live="polite">
        <span class="k">実質月額（2年総額÷24）</span>
        <span class="v" data-ref="trueMonthly">—</span>
      </div>
      <div class="results">
        <div class="metric"><span class="k">2年間総額</span><span class="v" data-ref="twoYear">—</span></div>
        <div class="metric"><span class="k">初期費用</span><span class="v" data-ref="initial">—</span></div>
        <div class="metric"><span class="k">月額合計</span><span class="v" data-ref="monthly">—</span></div>
        <div class="metric"><span class="k">㎡単価</span><span class="v" data-ref="sqm">—</span></div>
      </div>
      <div class="breakdown" data-ref="breakdown"></div>
      <label>物件名（編集可）
        <input data-ref="name" type="text" autocomplete="off" />
      </label>
      <div class="row">
        <label>家賃（円）<input data-ref="rent" type="text" inputmode="numeric" autocomplete="off" placeholder="例: 8.5万" /></label>
        <label>管理費・共益費<input data-ref="managementFee" type="text" inputmode="numeric" autocomplete="off" placeholder="0" /></label>
      </div>
      <div class="row">
        <label>敷金（円/ヶ月）<input data-ref="deposit" type="text" autocomplete="off" placeholder="例: 1ヶ月" /></label>
        <label>礼金（円/ヶ月）<input data-ref="keyMoney" type="text" autocomplete="off" placeholder="例: なし" /></label>
      </div>
      <div class="row row4">
        <label>間取り<input data-ref="layout" type="text" autocomplete="off" placeholder="1LDK" /></label>
        <label>面積㎡<input data-ref="area" type="text" inputmode="decimal" autocomplete="off" /></label>
        <label>徒歩分<input data-ref="walk" type="text" inputmode="numeric" autocomplete="off" /></label>
        <label>築年数<input data-ref="age" type="text" inputmode="numeric" autocomplete="off" /></label>
      </div>
      <div class="row parking">
        <label class="check"><input data-ref="includeParking" type="checkbox" /> 駐車場を含める</label>
        <label>駐車場（円/月）<input data-ref="parkingFee" type="text" inputmode="numeric" autocomplete="off" placeholder="例: 1.1万" /></label>
      </div>
      <div class="hidden-costs">
        <div class="hc-head">
          <span>隠れコスト（自動抽出・編集可）</span>
          <button class="link-btn" data-ref="clearHidden" type="button" title="その他費用・保証更新料をクリア">クリア</button>
        </div>
        <div class="row row3">
          <label>その他一時金<input data-ref="otherOneTime" type="text" inputmode="numeric" autocomplete="off" placeholder="0" /></label>
          <label>その他月額<input data-ref="otherMonthly" type="text" inputmode="numeric" autocomplete="off" placeholder="0" /></label>
          <label>保証更新料/年<input data-ref="guarantorAnnual" type="text" inputmode="numeric" autocomplete="off" placeholder="0" /></label>
        </div>
        <div class="row">
          <label>更新料（円/ヶ月）<input data-ref="renewal" type="text" autocomplete="off" /></label>
          <label>火災保険・鍵交換<input data-ref="insuranceKey" type="text" inputmode="numeric" autocomplete="off" /></label>
        </div>
        <div class="items" data-ref="costItems"></div>
      </div>
      <label>内見メモ
        <textarea data-ref="memo" rows="2" placeholder="日当たり・騒音・内見候補など"></textarea>
      </label>
      <button class="btn" data-ref="save" type="button">比較リストに保存</button>
      <div class="status" data-ref="status" role="status"></div>
      <div class="foot">目安の概算です。正確な費用は不動産会社にご確認ください。</div>
    </div>
  </section>
</div>`;

type Refs = Record<InputField, HTMLInputElement> & {
  pill: HTMLButtonElement;
  pillText: HTMLSpanElement;
  panel: HTMLElement;
  site: HTMLSpanElement;
  refresh: HTMLButtonElement;
  collapse: HTMLButtonElement;
  notice: HTMLDivElement;
  trueMonthly: HTMLSpanElement;
  twoYear: HTMLSpanElement;
  initial: HTMLSpanElement;
  monthly: HTMLSpanElement;
  sqm: HTMLSpanElement;
  breakdown: HTMLDivElement;
  clearHidden: HTMLButtonElement;
  includeParking: HTMLInputElement;
  costItems: HTMLDivElement;
  memo: HTMLTextAreaElement;
  save: HTMLButtonElement;
  status: HTMLDivElement;
};

const INPUTS: readonly InputField[] = [
  'name',
  'rent',
  'managementFee',
  'deposit',
  'keyMoney',
  'layout',
  'area',
  'walk',
  'age',
  'otherOneTime',
  'otherMonthly',
  'guarantorAnnual',
  'renewal',
  'insuranceKey',
  'parkingFee',
];

const str = (n: number | null) => (n === null ? '' : String(n));

export interface PanelOptions {
  site: SiteId;
  store: Store;
  settings: Settings;
  onRefresh: () => void;
}

/** Values currently in the form, parsed. */
export interface PanelValues {
  name: string;
  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;
  layout: string;
  area: number | null;
  walkMinutes: number | null;
  age: number | null;
  otherOneTime: number;
  otherMonthly: number;
  guarantorAnnual: number | null;
  /** null → default renewal months. */
  renewalFee: number | null;
  /** null → automatic estimate (reduced by itemized key / insurance). */
  insuranceKey: number | null;
  /** 駐車場の月額; null when empty. */
  parkingFee: number | null;
  /** State of the "駐車場を含める" checkbox. */
  includeParking: boolean;
}

export class CostPanel {
  readonly host: HTMLElement;
  private readonly r: Refs;
  private readonly opts: PanelOptions;
  private fees: FeeSettings;
  private listing: ListingInfo | null = null;
  /** Hidden-cost items currently in effect (extracted, or [] after クリア). */
  private items: CostItem[] = [];
  private itemsCleared = false;
  /** Default for "駐車場を含める" (popup: 駐車場代を常に含める). */
  private defaultIncludeParking: boolean;
  /** The user ticked/unticked the checkbox for the current listing. */
  private parkingToggled = false;
  private readonly edited = new Set<InputField>();
  private statusTimer: number | undefined;

  constructor(opts: PanelOptions) {
    this.opts = opts;
    this.fees = normalizeFees(opts.settings.fees);
    this.defaultIncludeParking = opts.settings.includeParking ?? false;
    this.host = document.createElement('div');
    this.host.id = HOST_ID;
    // Host element styles: fixed in the corner, above everything, immune to page layout.
    this.host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647;display:block;';

    const shadow = this.host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = css;
    const tpl = document.createElement('template');
    tpl.innerHTML = TEMPLATE; // static markup only — page data is always set via textContent / value
    shadow.append(style, tpl.content.cloneNode(true));

    const refs = {} as Record<string, Element>;
    shadow.querySelectorAll('[data-ref]').forEach((el) => {
      refs[(el as HTMLElement).dataset.ref!] = el;
    });
    this.r = refs as unknown as Refs;
    this.r.site.textContent = SITE_LABELS[opts.site];
    this.r.includeParking.checked = this.defaultIncludeParking;
    this.bind();
    this.setCollapsed(opts.settings.panelCollapsed, false);
    this.recalc();
  }

  mount(): void {
    if (!this.host.isConnected) document.documentElement.appendChild(this.host);
  }

  destroy(): void {
    this.host.remove();
  }

  setVisible(visible: boolean): void {
    this.host.style.display = visible ? 'block' : 'none';
  }

  /** Apply new default fees (e.g. changed in the popup) and recalculate. */
  setFees(fees: FeeSettings): void {
    this.fees = normalizeFees(fees);
    this.recalc();
  }

  /** Apply settings changed in the popup: fees, and the parking default unless the user already toggled it here. */
  applySettings(settings: Pick<Settings, 'fees' | 'includeParking'>): void {
    this.defaultIncludeParking = settings.includeParking;
    if (!this.parkingToggled) this.r.includeParking.checked = settings.includeParking;
    this.setFees(settings.fees);
  }

  /** Apply freshly extracted listing info. Fields the user edited are kept unless the URL changed. */
  setListing(info: ListingInfo, state: ExtractState): void {
    const isNew = !this.listing || this.listing.url !== info.url;
    if (isNew) {
      this.edited.clear();
      this.itemsCleared = false;
      this.parkingToggled = false;
      this.r.includeParking.checked = this.defaultIncludeParking;
      this.r.memo.value = '';
      this.setStatus('');
    }
    this.listing = info;
    const items = info.otherCosts ?? [];
    if (!this.itemsCleared) this.items = items;
    const sumOrEmpty = (kind: 'oneTime' | 'monthly') =>
      items.some((i) => i.kind === kind) ? String(sumCostItems(items, kind)) : '';
    const values: Record<InputField, string> = {
      name: info.name,
      rent: str(info.rent),
      managementFee: str(info.managementFee),
      deposit: str(info.deposit),
      keyMoney: str(info.keyMoney),
      layout: info.layout,
      area: str(info.area),
      walk: str(info.walkMinutes),
      age: str(info.age),
      otherOneTime: sumOrEmpty('oneTime'),
      otherMonthly: sumOrEmpty('monthly'),
      guarantorAnnual: str(info.guarantorAnnual ?? null),
      renewal: str(info.renewalFee ?? null),
      insuranceKey: '',
      parkingFee: str(info.parkingFee ?? null),
    };
    const hidden: InputField[] = ['otherOneTime', 'otherMonthly', 'guarantorAnnual'];
    for (const f of INPUTS) {
      if (this.edited.has(f) || (this.itemsCleared && hidden.includes(f))) continue;
      this.r[f].value = values[f];
    }

    if (state === 'loading') {
      this.showNotice('物件情報を読み込み中…');
    } else {
      const missing = [
        !info.name && '物件名',
        info.rent === null && '家賃',
        info.deposit === null && '敷金',
        info.keyMoney === null && '礼金',
      ].filter(Boolean);
      this.showNotice(missing.length ? `${missing.join('・')}を自動取得できませんでした。手入力してください。` : '');
    }
    this.recalc();
  }

  /** Parse the form. 敷金・礼金 accept "1ヶ月" (× 家賃) as well as yen. */
  values(): PanelValues {
    const { r } = this;
    const rent = parseYen(r.rent.value) ?? 0;
    const opt = (n: number | null) => (n !== null && n >= 0 ? n : null);
    return {
      name: r.name.value.trim(),
      rent,
      managementFee: parseYen(r.managementFee.value) ?? 0,
      deposit: parseFeeAmount(r.deposit.value, rent || null) ?? 0,
      keyMoney: parseFeeAmount(r.keyMoney.value, rent || null) ?? 0,
      layout: parseLayout(r.layout.value) || r.layout.value.trim().slice(0, 12),
      area: opt(parseArea(r.area.value)),
      walkMinutes: opt(parseNumber(r.walk.value.replace(/徒歩|歩|分/g, ''))),
      age: opt(parseNumber(r.age.value.replace(/築|年/g, ''))),
      otherOneTime: parseYen(r.otherOneTime.value) ?? 0,
      otherMonthly: parseYen(r.otherMonthly.value) ?? 0,
      guarantorAnnual: opt(parseYen(r.guarantorAnnual.value)),
      renewalFee: parseRenewalFee(r.renewal.value, rent || null),
      insuranceKey: opt(parseYen(r.insuranceKey.value)),
      parkingFee: opt(parseYen(r.parkingFee.value)),
      includeParking: r.includeParking.checked,
    };
  }

  /** The 火災保険・鍵交換 estimate after removing what the listing itemizes. */
  insuranceKeyEstimate() {
    return estimateInsuranceKey(this.fees.insuranceKeyYen, this.items);
  }

  private costInput(v: PanelValues): CostInput {
    return { ...v, insuranceKey: v.insuranceKey ?? this.insuranceKeyEstimate().yen };
  }

  costs(): CostBreakdown {
    return calculateCosts(this.costInput(this.values()), this.fees);
  }

  private bind(): void {
    const { r } = this;
    for (const f of INPUTS) {
      r[f].addEventListener('input', () => {
        this.edited.add(f);
        this.recalc();
      });
    }
    r.collapse.addEventListener('click', () => this.setCollapsed(true, true));
    r.pill.addEventListener('click', () => this.setCollapsed(false, true));
    r.refresh.addEventListener('click', () => {
      this.edited.clear();
      this.opts.onRefresh();
    });
    r.save.addEventListener('click', () => void this.save());
    r.clearHidden.addEventListener('click', () => this.clearHidden());
    r.includeParking.addEventListener('change', () => {
      this.parkingToggled = true;
      this.recalc();
    });

    // Keep page keyboard shortcuts from firing while typing in the panel.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) {
      r.panel.addEventListener(type, (e) => e.stopPropagation());
    }
  }

  private setCollapsed(collapsed: boolean, persist: boolean): void {
    this.r.panel.hidden = collapsed;
    this.r.pill.hidden = !collapsed;
    if (persist) void this.opts.store.saveSettings({ panelCollapsed: collapsed }).catch(() => {});
  }

  /** クリア: drop the extracted その他費用 / 保証更新料 (the defaults apply again). */
  clearHidden(): void {
    for (const f of ['otherOneTime', 'otherMonthly', 'guarantorAnnual', 'insuranceKey'] as const) {
      this.r[f].value = '';
      this.edited.delete(f);
    }
    this.items = [];
    this.itemsCleared = true;
    this.recalc();
  }

  private recalc(): void {
    const { r } = this;
    const v = this.values();
    const c = calculateCosts(this.costInput(v), this.fees);
    const est = this.insuranceKeyEstimate();
    const has = v.rent > 0;
    const yen = (n: number | null) => (has ? formatYen(n) : '—');

    r.trueMonthly.textContent = yen(c.trueMonthly);
    r.twoYear.textContent = yen(c.twoYearTotal);
    r.initial.textContent = yen(c.initialCost);
    r.monthly.textContent = yen(c.monthlyTotal);
    r.sqm.textContent = has && c.pricePerSqm !== null ? `${formatYen(c.pricePerSqm)}/㎡` : '—';

    const f = this.fees;
    const extras = [
      c.otherOneTime ? `その他一時金 ${formatYen(c.otherOneTime)}` : '',
    ].filter(Boolean);
    const recurring = [
      c.renewalSource === 'listing' ? `更新料(物件記載) ${formatYen(c.renewalFee)}` : `更新料(${f.renewalMonths}ヶ月) ${formatYen(c.renewalFee)}`,
      c.otherMonthly ? `その他月額 ${formatYen(c.otherMonthly)}×24` : '',
      c.guarantorRenewal ? `保証更新 ${formatYen(c.guarantorRenewal)}` : '',
    ].filter(Boolean);
    const parkingNote =
      v.parkingFee !== null && v.parkingFee > 0
        ? c.parking > 0
          ? `（月額合計に駐車場 ${formatYen(c.parking)} を含む）`
          : `（駐車場 ${formatYen(v.parkingFee)} は含めていません）`
        : '';
    r.breakdown.textContent = has
      ? `初期費用内訳: 敷金 ${formatYen(v.deposit)}・礼金 ${formatYen(v.keyMoney)}・仲介(${f.brokerageMonths}ヶ月) ${formatYen(c.brokerageFee)}・保証(${Math.round(f.guarantorRatio * 100)}%) ${formatYen(c.guarantorFee)}・保険/鍵 ${formatYen(c.insuranceKey)}${extras.map((e) => `・${e}`).join('')}／2年で加算: ${recurring.join('・')}`
      : '家賃を入力すると2年間の総額を計算します';
    if (has && parkingNote) r.breakdown.textContent += parkingNote;

    r.renewal.placeholder = `既定 ${f.renewalMonths}ヶ月`;
    r.insuranceKey.placeholder = `概算 ${formatYen(est.yen)}`;
    const listed = [est.keyListed && '鍵交換', est.insuranceListed && '火災保険'].filter(Boolean);
    const itemText = describeCostItems(this.items);
    r.costItems.textContent = [
      itemText ? `抽出: ${itemText}` : '抽出された隠れコストはありません',
      listed.length && v.insuranceKey === null ? `※${listed.join('・')}は物件記載額を採用し、概算から除外` : '',
    ]
      .filter(Boolean)
      .join(' ');

    r.pillText.textContent = has ? `実質月額 ${formatYen(c.trueMonthly)}` : '賃貸コスト';
  }

  /** Build the record that will be stored. */
  toSaved(): SavedListing {
    const v = this.values();
    const c = calculateCosts(this.costInput(v), this.fees);
    return {
      id: newId(),
      site: this.opts.site,
      name: v.name || '(物件名未入力)',
      url: this.listing?.url ?? location.href,
      rent: v.rent,
      managementFee: v.managementFee,
      deposit: v.deposit,
      keyMoney: v.keyMoney,
      layout: v.layout,
      area: v.area,
      walkMinutes: v.walkMinutes,
      age: v.age,
      monthlyTotal: c.monthlyTotal,
      initialCost: c.initialCost,
      twoYearTotal: c.twoYearTotal,
      trueMonthly: c.trueMonthly,
      pricePerSqm: c.pricePerSqm,
      otherOneTime: c.otherOneTime,
      otherMonthly: c.otherMonthly,
      guarantorAnnual: v.guarantorAnnual,
      renewalFee: c.renewalFee,
      insuranceKey: c.insuranceKey,
      otherCostNote: describeCostItems(this.items).slice(0, 500),
      parkingFee: v.parkingFee,
      includeParking: v.includeParking,
      memo: this.r.memo.value.trim().slice(0, 1000),
      savedAt: new Date().toISOString(),
    };
  }

  private async save(): Promise<void> {
    if (this.values().rent <= 0) {
      this.setStatus('家賃を入力してください', 'err');
      return;
    }
    this.r.save.disabled = true;
    try {
      const res = await this.opts.store.saveListing(this.toSaved());
      if (res.ok) this.setStatus(res.updated ? `更新しました（${res.count}件）` : `保存しました（${res.count}件）`, 'ok');
      else this.setStatus(`保存できる上限（${res.limit}件）に達しました`, 'err');
    } catch {
      this.setStatus('保存に失敗しました。ページを再読み込みしてください', 'err');
    } finally {
      this.r.save.disabled = false;
    }
  }

  private showNotice(text: string): void {
    this.r.notice.textContent = text;
    this.r.notice.hidden = !text;
  }

  private setStatus(text: string, tone: 'ok' | 'err' | '' = ''): void {
    this.r.status.textContent = text;
    this.r.status.className = `status ${tone}`;
    window.clearTimeout(this.statusTimer);
    if (text && tone === 'ok') this.statusTimer = window.setTimeout(() => this.setStatus(''), 3000);
  }
}

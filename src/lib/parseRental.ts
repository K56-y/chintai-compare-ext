/**
 * Parsers for the Japanese notation used on rental listing sites. Pure functions, no DOM.
 * All inputs are NFKC-normalized first, so full-width digits / "㎡" / "，" are handled.
 */

const NONE_RE = /^(?:なし|無し|無|ナシ|不要|無料|-+|ー+|―+|‐+|—+|–+|0+(?:円|万円)?)$/;

function norm(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFKC')
    .replace(/[\s 　]+/g, '')
    .replace(/[ｰ−]/g, '-');
}

/** True for "なし", "無", "-", "—", "0円" etc. */
export function isNone(text: string | null | undefined): boolean {
  const t = norm(text);
  return t !== '' && NONE_RE.test(t);
}

/**
 * Parse a yen amount.
 * "8.5万円" → 85000, "8万5000円" → 85000, "85,000円" → 85000, "¥85,000" → 85000,
 * "なし" / "-" → 0, "" / unparseable → null.
 */
export function parseYen(text: string | null | undefined): number | null {
  const t = norm(text).replace(/[¥￥]/g, '');
  if (!t) return null;
  if (NONE_RE.test(t)) return 0;
  const man = t.match(/(\d+(?:\.\d+)?)万(?:(\d[\d,]*)(?:円)?)?/);
  if (man) {
    const rest = man[2] ? Number(man[2].replace(/,/g, '')) : 0;
    return Math.round(Number(man[1]) * 10000 + rest);
  }
  const yen = t.match(/(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?円?/);
  if (!yen) return null;
  return Number(yen[1].replace(/,/g, ''));
}

/** "1ヶ月" / "1ヵ月" / "1か月" / "1カ月" / "1ケ月" / "0.5ヶ月" → months. Otherwise null. */
const MONTHS_RE = /(\d+(?:\.\d+)?)(?:ヶ|ヵ|か|カ|ケ|箇|个)月/;

export function parseMonths(text: string | null | undefined): number | null {
  const m = norm(text).match(/(\d+(?:\.\d+)?)(?:ヶ|ヵ|か|カ|ケ|箇|个)?月/);
  return m ? Number(m[1]) : null;
}

/**
 * Parse 敷金 / 礼金 / 更新料-style amounts that may be given either in yen or in months of rent.
 * "1ヶ月" with rent 85000 → 85000; "8.5万円" → 85000; "なし" → 0; months without a rent → null.
 */
export function parseFeeAmount(text: string | null | undefined, rent: number | null): number | null {
  const t = norm(text);
  if (!t) return null;
  if (NONE_RE.test(t)) return 0;
  // "1ヶ月(更新事務手数料11,000円)" → the months value comes first, so it wins over the yen aside.
  const monthsAt = t.search(MONTHS_RE);
  const yenAt = t.search(/\d[\d,.]*(?:万|円)|[¥]\d/);
  if (monthsAt !== -1 && (yenAt === -1 || monthsAt <= yenAt)) {
    const months = parseMonths(t.slice(monthsAt));
    return months !== null && rent !== null ? Math.round(rent * months) : null;
  }
  return yenAt !== -1 ? parseYen(t.slice(yenAt)) : parseYen(t);
}

/**
 * Walk minutes to the station. When several stations are listed, the shortest walk wins.
 * "徒歩7分" → 7, "歩7分" (SUUMO) → 7, "JR山手線/渋谷駅 歩12分 / 東急東横線/代官山駅 歩8分" → 8.
 * "バス10分 停歩3分" (walk from a bus stop) is ignored unless nothing else is present.
 */
export function parseWalkMinutes(text: string | null | undefined): number | null {
  const t = norm(text);
  const station: number[] = [];
  const busStop: number[] = [];
  for (const m of t.matchAll(/(停|バス停から)?(?:徒歩|歩)(?:約)?(\d+)分/g)) {
    (m[1] ? busStop : station).push(Number(m[2]));
  }
  const list = station.length ? station : busStop;
  return list.length ? Math.min(...list) : null;
}

/** "25.4m²", "25.4㎡", "25.4m2", "25.4平米", "25.4平方メートル" → 25.4. */
export function parseArea(text: string | null | undefined): number | null {
  // NFKC turns "㎡" into "m2" and "m²" into "m2".
  const t = norm(text);
  const m = t.match(/(\d+(?:\.\d+)?)(?:m2|m\^2|平米|平方メートル|平方m)/i);
  if (m) return Number(m[1]);
  const bare = t.match(/^(\d+(?:\.\d+)?)$/);
  return bare ? Number(bare[1]) : null;
}

/**
 * Building age in years. "築5年" → 5, "新築" → 0, "築1年未満" → 0,
 * "2015年3月築" / "2015年3月" → full years elapsed relative to `now`.
 */
export function parseAge(text: string | null | undefined, now: Date = new Date()): number | null {
  const t = norm(text);
  if (!t) return null;
  if (/新築|築1年未満/.test(t)) return 0;
  const chiku = t.match(/築(\d+)年/);
  if (chiku) return Number(chiku[1]);
  const ym = t.match(/(\d{4})年(?:(\d{1,2})月)?/);
  if (ym) {
    const y = Number(ym[1]);
    const mo = ym[2] ? Number(ym[2]) : 1;
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < mo) age -= 1;
    return Math.max(0, age);
  }
  return null;
}

/** Layout like "1LDK", "2SLDK", "ワンルーム" (→ "1R"). Empty string when not found. */
export function parseLayout(text: string | null | undefined): string {
  const t = norm(text).toUpperCase();
  if (/ワンルーム/.test(t)) return '1R';
  const m = t.match(/(\d+)(S?LDK|S?DK|S?K|R)/);
  return m ? `${m[1]}${m[2]}` : '';
}

/** Parse a user-typed plain number ("1.1", "０．５", "35,000") — returns null when not a number. */
export function parseNumber(text: string | null | undefined): number | null {
  const t = norm(text).replace(/[,円%ヶヵか月]/g, '');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// ---------------------------------------------------------------------------
// Hidden costs: その他費用 / 諸費用 / 更新料 / 保証会社
// ---------------------------------------------------------------------------

export type CostKind = 'oneTime' | 'monthly';
export type CostCategory = 'key' | 'insurance' | 'other';

/** One fee item found in an "その他費用"-style cell. `amount` is yen per month for monthly items. */
export interface CostItem {
  label: string;
  amount: number;
  kind: CostKind;
  category: CostCategory;
}

/** Text with spaces kept (single), NFKC-normalized. */
function soft(text: string | null | undefined): string {
  return (text ?? '').normalize('NFKC').replace(/[\s 　]+/g, ' ').trim();
}

/**
 * First explicit yen amount in the text: "22,000円", "2.2万円", "1万5000円", "¥1,100".
 * Bare numbers without 円/万/¥ are ignored so "2年" or "24時間" are never read as prices.
 */
export function extractYenAmount(text: string | null | undefined): number | null {
  const t = norm(text);
  const m = t.match(/(\d+(?:\.\d+)?)万(\d[\d,]*)?円?|[¥￥](\d[\d,]*)|(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?円/);
  if (!m) return null;
  if (m[1] !== undefined) return Math.round(Number(m[1]) * 10000 + (m[2] ? Number(m[2].replace(/,/g, '')) : 0));
  return Number((m[3] ?? m[4]).replace(/,/g, ''));
}

/** Amount text says the fee is charged every month / every year. */
const PER_MONTH_RE = /\/月|月額|毎月|月々|ヶ月毎|か月毎|カ月毎|月払/;
const PER_YEAR_RE = /\/年|年額|年間|毎年|1年毎|1年ごと|年1回/;
/** Item name says it is a one-off payment, whatever else it says. */
const ONE_TIME_HINT_RE = /初回|入居時|契約時|退去時|一時金|初期|入会金/;
/** Item name for a recurring fee. */
const MONTHLY_NAME_RE = /24時間|サポート|管理費|町内会|町会費|町費|自治会|水道|ネット|インターネット|月額|毎月|\/月/;
const KEY_RE = /鍵|キー|シリンダー/;
const INSURANCE_RE = /保険|損保/;
/** Costs counted elsewhere (rent, deposit, key money, brokerage, renewal, guarantor, parking toggle). */
const EXCLUDED_LABEL_RE =
  /^(?:賃料|家賃|敷金|礼金|保証金|敷引|償却|仲介手数料|更新料|更新事務手数料|管理費|共益費|管理費等|管理費・共益費)$|保証会社|保証料|保証委託|駐車場|駐車料|パーキング/;

/** Split "鍵交換費用：22,000円、室内清掃費用：55,000円 / 24時間サポート 1,100円/月" into item strings. */
export function splitCostSegments(text: string): string[] {
  return soft(text)
    .split(/[、;；\n。]+|,(?!\d{3})|(?<=円|込|無料|不要)\s*[/|]\s*(?![月年])|(?<=[円込料\d)])\s+(?=[^\s\d:：,、]{2,}\s*[:：])/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function classifyKind(label: string, segment: string, hint: CostKind | null): CostKind | 'annual' {
  if (PER_YEAR_RE.test(segment)) return 'annual';
  if (PER_MONTH_RE.test(segment)) return 'monthly';
  if (ONE_TIME_HINT_RE.test(label)) return 'oneTime';
  if (hint) return hint;
  if (MONTHLY_NAME_RE.test(label)) return 'monthly';
  return 'oneTime';
}

function cleanLabel(label: string): string {
  return label
    .replace(/[(（][^)）]*(?:税|込|別)[^)）]*[)）]/g, '')
    .replace(/^[・※●■◆\-\s]+|[\s:：=]+$/g, '')
    .trim()
    .slice(0, 40);
}

/**
 * Parse "項目名：金額" items out of an その他費用 / 諸費用 / 備考 cell.
 * Annual fees ("町内会費 年額3,600円") become monthly items (÷12) so ×24 gives the 2-year cost.
 * "鍵交換：無料" is kept as a ¥0 key item — it still tells us the key change is not an extra cost.
 * `hint` is the kind implied by the cell itself ("その他月額費用" → monthly, "その他一時金" → oneTime).
 */
export function parseCostItems(text: string | null | undefined, hint: CostKind | null = null): CostItem[] {
  const items: CostItem[] = [];
  for (const seg of splitCostSegments(text ?? '')) {
    const m =
      seg.match(/^(.+?)\s*[:：=]\s*(.+)$/) ??
      seg.match(/^(.*?[^\d,.\s])\s*((?:月額|年額|毎月|毎年|年1回|年間|\/月)?\s*[¥]?\d[\d,.]*\s*万?\s*円?.*)$/) ??
      seg.match(/^(.+?)\s*(無料|不要|なし|無し|込み|0円)$/);
    if (!m) continue;
    // Classify on the whole label, but display only the last word: free text before the item name
    // ("ペット相談 24時間サポート：月額990円") is not part of it.
    const fullLabel = cleanLabel(m[1]);
    const lastWord = cleanLabel(fullLabel.split(/\s+/).pop() ?? '');
    const label = lastWord.length >= 2 ? lastWord : fullLabel;
    const amountText = m[2];
    if (!label || label.length < 2 || EXCLUDED_LABEL_RE.test(fullLabel) || EXCLUDED_LABEL_RE.test(label)) continue;
    let amount = extractYenAmount(amountText);
    if (amount === null) {
      if (/^(?:無料|不要|なし|無し|込み|込|-|0)/.test(norm(amountText))) amount = 0;
      else continue; // "要", "実費", "別途" … no number to add
    }
    const kind = classifyKind(fullLabel, seg, hint);
    const category: CostCategory = KEY_RE.test(fullLabel) ? 'key' : INSURANCE_RE.test(fullLabel) ? 'insurance' : 'other';
    items.push(
      kind === 'annual'
        ? { label, amount: Math.round(amount / 12), kind: 'monthly', category }
        : { label, amount, kind, category },
    );
  }
  return items;
}

/** Remove duplicate items (same label, amount and kind — e.g. the PC and mobile tables of one page). */
export function dedupeCostItems(items: readonly CostItem[]): CostItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = `${i.label}\u0000${i.amount}\u0000${i.kind}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function sumCostItems(items: readonly CostItem[], kind: CostKind): number {
  return items.filter((i) => i.kind === kind).reduce((s, i) => s + i.amount, 0);
}

/**
 * 更新料 as stated on the page. "-" / "なし" / "不要" / "0円" → 0, "新賃料の1ヶ月" → rent,
 * "5万円" → 50000. Empty or unreadable → null (the default renewal months are used instead).
 */
export function parseRenewalFee(text: string | null | undefined, rent: number | null): number | null {
  const t = norm(text);
  if (!t) return null;
  if (NONE_RE.test(t) || /^(?:なし|無し|無|不要|無料)/.test(t)) return 0;
  return parseFeeAmount(t, rent);
}

/**
 * Yearly renewal fee of the guarantor company, per year, from a 保証会社 cell such as
 * "保証会社利用必須 初回保証料：総賃料の50% 毎年更新料10000円" or "年間保証料1万円".
 * Percentages are applied to `monthlyTotal` (家賃＋管理費). Returns null when not stated.
 * `guarantorCell` = the text comes from the 保証会社 cell itself; from any other cell (その他費用,
 * 備考) a segment must also mention 保証 / 更新 to count.
 */
export function parseGuarantorAnnual(
  text: string | null | undefined,
  monthlyTotal: number | null,
  guarantorCell = true,
): number | null {
  const segments = soft(text).split(/[、;；\n。]+|,(?!\d{3})|\s+(?=初回|以降|毎年|年間|年額|1年|更新)/);
  for (const seg of segments) {
    const n = seg.replace(/\s+/g, '');
    if (!guarantorCell && !/保証|更新/.test(n)) continue;
    const at = n.search(/毎年|年間|年額|1年毎|1年ごと|年1回|年次|以降年/);
    if (at === -1) continue;
    const tail = n.slice(at);
    const yen = extractYenAmount(tail);
    if (yen !== null) return yen;
    const pct = tail.match(/(\d+(?:\.\d+)?)%/);
    if (pct && monthlyTotal) return Math.round((monthlyTotal * Number(pct[1])) / 100);
    if (/(?:なし|無し|不要|無料)/.test(tail)) return 0;
  }
  return null;
}

/**
 * Monthly parking fee from a 駐車場 cell.
 * "空有 (2台) 13,200円" → 13200, "敷地内 1.1万円" → 11000, "無料" / "賃料込" → 0,
 * "無" / "なし" / "-" / "空無" (no fee stated) → null.
 */
export function parseParkingFee(text: string | null | undefined): number | null {
  const t = norm(text);
  if (!t) return null;
  if (/無料|賃料込|家賃込|込み|^込$|料金込/.test(t)) return 0;
  const yen = extractYenAmount(t);
  if (yen !== null) return yen;
  return null; // "無", "なし", "-", "空無", "有" (no price) …
}

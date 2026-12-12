/**
 * Parsers for the Japanese notation used on rental listing sites. Pure functions, no DOM.
 * All inputs are NFKC-normalized first, so full-width digits / "㎡" / "，" are handled.
 */

const NONE_RE = /^(?:なし|無し|無|ナシ|不要|-+|ー+|―+|‐+|—+|–+|0+(?:円|万円)?)$/;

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
  if (/[円万¥]/.test(t)) return parseYen(t);
  const months = parseMonths(t);
  if (months !== null) return rent !== null ? Math.round(rent * months) : null;
  return parseYen(t);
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

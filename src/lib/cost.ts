/**
 * Rental cost calculations. Pure logic.
 *
 *   月額合計   = 家賃 + 管理費 (+ 駐車場代 when "駐車場を含める" is on)
 *   初期費用   = 敷金 + 礼金 + 仲介手数料(家賃×N) + 保証会社初回(月額合計×R)
 *              + 火災保険・鍵交換(概算) + その他一時金
 *   2年間総額 = 初期費用 + (月額合計 + その他月額)×24 + 更新料 + 保証会社更新料(年額×1回)
 *   実質月額   = 2年間総額 ÷ 24
 *   ㎡単価     = (家賃 + 管理費) ÷ 専有面積   — parking is excluded so rooms stay comparable
 *
 * 更新料 uses the amount stated on the page when there is one (incl. 0 for "なし"), otherwise 家賃×M.
 * The 火災保険・鍵交換 estimate is reduced when the page itself lists those items (no double counting).
 *
 * 敷金 is counted as a cost (conservative: restoration charges usually consume part of it).
 */

export const MONTHS = 24;

export interface FeeSettings {
  /** 仲介手数料 (家賃の何ヶ月分, 税込). Default 1.1. */
  brokerageMonths: number;
  /** 保証会社初回保証料 (月額合計に対する割合). Default 0.5. */
  guarantorRatio: number;
  /** 火災保険・鍵交換などの目安 (円). Default 35,000. */
  insuranceKeyYen: number;
  /** 更新料 (家賃の何ヶ月分, 0〜1). Default 1. */
  renewalMonths: number;
}

export const DEFAULT_FEES: FeeSettings = {
  brokerageMonths: 1.1,
  guarantorRatio: 0.5,
  insuranceKeyYen: 35000,
  renewalMonths: 1,
};

export const FEE_LIMITS = {
  brokerageMonths: { min: 0, max: 1.1 },
  guarantorRatio: { min: 0, max: 2 },
  insuranceKeyYen: { min: 0, max: 500000 },
  renewalMonths: { min: 0, max: 1 },
} as const;

/** Guarantor renewals that fall inside the 2-year window (yearly renewal → once, at month 12). */
export const GUARANTOR_RENEWALS_IN_2Y = 1;

export interface CostInput {
  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;
  /** ㎡. null / 0 → ㎡単価 is not computed. */
  area: number | null;
  /** その他一時金 (円), added to the initial cost. */
  otherOneTime?: number;
  /** その他月額 (円/月), added ×24 to the 2-year total. */
  otherMonthly?: number;
  /** 保証会社の年間更新料 (円/年). */
  guarantorAnnual?: number | null;
  /** 更新料 stated on the page (円). null / undefined → 家賃 × fees.renewalMonths. */
  renewalFee?: number | null;
  /** 火災保険・鍵交換 (円). null / undefined → fees.insuranceKeyYen. */
  insuranceKey?: number | null;
  /** 駐車場の月額 (円). Only counted when includeParking is true. */
  parkingFee?: number | null;
  includeParking?: boolean;
}

export interface CostBreakdown {
  /** 家賃 + 管理費 (+ 駐車場 when included). */
  monthlyTotal: number;
  /** 駐車場の月額 actually added to monthlyTotal (0 when not included). */
  parking: number;
  brokerageFee: number;
  guarantorFee: number;
  insuranceKey: number;
  otherOneTime: number;
  initialCost: number;
  otherMonthly: number;
  /** その他月額 × 24. */
  otherMonthlyTotal: number;
  renewalFee: number;
  /** Where 更新料 came from. */
  renewalSource: 'listing' | 'default';
  /** 保証会社更新料 inside the 2 years (年額 × 1). */
  guarantorRenewal: number;
  twoYearTotal: number;
  trueMonthly: number;
  /** 円/㎡ (rounded), or null without an area. */
  pricePerSqm: number | null;
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

const clean = (n: number | null | undefined): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Coerce arbitrary (stored / user-typed) values into valid fee settings. */
export function normalizeFees(raw: Partial<Record<keyof FeeSettings, unknown>> | null | undefined): FeeSettings {
  const out = { ...DEFAULT_FEES };
  for (const key of Object.keys(DEFAULT_FEES) as (keyof FeeSettings)[]) {
    const v = raw?.[key];
    const n = typeof v === 'string' ? Number(v) : v;
    if (typeof n === 'number' && Number.isFinite(n)) out[key] = clamp(n, FEE_LIMITS[key].min, FEE_LIMITS[key].max);
  }
  return out;
}

export function calculateCosts(input: CostInput, fees: FeeSettings = DEFAULT_FEES): CostBreakdown {
  const f = normalizeFees(fees);
  const rent = clean(input.rent);
  const housing = Math.round(rent + clean(input.managementFee));
  const parking = input.includeParking ? Math.round(clean(input.parkingFee)) : 0;
  const monthlyTotal = housing + parking;
  const brokerageFee = Math.round(rent * f.brokerageMonths);
  const guarantorFee = Math.round(monthlyTotal * f.guarantorRatio);
  const insuranceKey = Math.round(isNum(input.insuranceKey) ? clean(input.insuranceKey) : f.insuranceKeyYen);
  const otherOneTime = Math.round(clean(input.otherOneTime));
  const initialCost = Math.round(
    clean(input.deposit) + clean(input.keyMoney) + brokerageFee + guarantorFee + insuranceKey + otherOneTime,
  );
  const stated = isNum(input.renewalFee);
  const renewalFee = Math.round(stated ? clean(input.renewalFee) : rent * f.renewalMonths);
  const otherMonthly = Math.round(clean(input.otherMonthly));
  const otherMonthlyTotal = otherMonthly * MONTHS;
  const guarantorRenewal = Math.round(clean(input.guarantorAnnual) * GUARANTOR_RENEWALS_IN_2Y);
  const twoYearTotal = initialCost + monthlyTotal * MONTHS + otherMonthlyTotal + renewalFee + guarantorRenewal;
  const trueMonthly = Math.round(twoYearTotal / MONTHS);
  const area = clean(input.area);
  const pricePerSqm = area > 0 && housing > 0 ? Math.round(housing / area) : null;
  return {
    monthlyTotal,
    parking,
    brokerageFee,
    guarantorFee,
    insuranceKey,
    otherOneTime,
    initialCost,
    otherMonthly,
    otherMonthlyTotal,
    renewalFee,
    renewalSource: stated ? 'listing' : 'default',
    guarantorRenewal,
    twoYearTotal,
    trueMonthly,
    pricePerSqm,
  };
}

/** 85000 → "¥85,000". null / NaN → "—". */
export function formatYen(n: number | null | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return `${n < 0 ? '-' : ''}¥${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
}

/** 85000 → "8.5万円", 123400 → "12.34万円". */
export function formatMan(n: number | null | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return `${Math.round(n / 100) / 100}万円`;
}

export interface InsuranceKeyEstimate {
  /** Yen still to add as an estimate. */
  yen: number;
  /** The page lists a key-change item, so the key half of the estimate was dropped. */
  keyListed: boolean;
  /** The page lists an insurance item, so the insurance half of the estimate was dropped. */
  insuranceListed: boolean;
}

/** Share of the 火災保険・鍵交換 estimate assumed to be the key change (the rest is insurance). */
export const KEY_SHARE_OF_ESTIMATE = 0.5;

/**
 * 火災保険・鍵交換の概算 minus what the listing already itemizes, so the same cost is never added twice.
 * Key and insurance listed → 0; only one of them → the other half of the estimate; neither → full estimate.
 */
export function estimateInsuranceKey(
  estimateYen: number,
  items: readonly { category: 'key' | 'insurance' | 'other'; kind: 'oneTime' | 'monthly' }[],
): InsuranceKeyEstimate {
  const keyListed = items.some((i) => i.category === 'key' && i.kind === 'oneTime');
  const insuranceListed = items.some((i) => i.category === 'insurance');
  const base = clean(estimateYen);
  const keyPart = Math.round(base * KEY_SHARE_OF_ESTIMATE);
  const yen = (keyListed ? 0 : keyPart) + (insuranceListed ? 0 : base - keyPart);
  return { yen, keyListed, insuranceListed };
}

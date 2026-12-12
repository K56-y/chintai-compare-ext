/**
 * Rental cost calculations. Pure logic.
 *
 *   月額合計   = 家賃 + 管理費
 *   初期費用   = 敷金 + 礼金 + 仲介手数料(家賃×N) + 保証会社初回(月額合計×R) + 火災保険・鍵交換目安
 *   2年間総額 = 初期費用 + 月額合計×24 + 更新料(家賃×M)
 *   実質月額   = 2年間総額 ÷ 24
 *   ㎡単価     = 月額合計 ÷ 専有面積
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

export interface CostInput {
  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;
  /** ㎡. null / 0 → ㎡単価 is not computed. */
  area: number | null;
}

export interface CostBreakdown {
  monthlyTotal: number;
  brokerageFee: number;
  guarantorFee: number;
  insuranceKey: number;
  initialCost: number;
  renewalFee: number;
  twoYearTotal: number;
  trueMonthly: number;
  /** 円/㎡ (rounded), or null without an area. */
  pricePerSqm: number | null;
}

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
  const monthlyTotal = Math.round(rent + clean(input.managementFee));
  const brokerageFee = Math.round(rent * f.brokerageMonths);
  const guarantorFee = Math.round(monthlyTotal * f.guarantorRatio);
  const insuranceKey = Math.round(f.insuranceKeyYen);
  const initialCost = Math.round(clean(input.deposit) + clean(input.keyMoney) + brokerageFee + guarantorFee + insuranceKey);
  const renewalFee = Math.round(rent * f.renewalMonths);
  const twoYearTotal = initialCost + monthlyTotal * MONTHS + renewalFee;
  const trueMonthly = Math.round(twoYearTotal / MONTHS);
  const area = clean(input.area);
  const pricePerSqm = area > 0 && monthlyTotal > 0 ? Math.round(monthlyTotal / area) : null;
  return {
    monthlyTotal,
    brokerageFee,
    guarantorFee,
    insuranceKey,
    initialCost,
    renewalFee,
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

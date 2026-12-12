// Fictional sample data for store screenshots only (no real properties).
import { calculateCosts, DEFAULT_FEES } from '../../src/lib/cost';
import type { SavedListing, SiteId } from '../../src/lib/types';

type Raw = [SiteId, string, number, number, number, number, string, number, number, number, string];

const RAW: Raw[] = [
  ['suumo', 'サンプルハイツ 201', 85000, 5000, 85000, 85000, '1K', 25.4, 7, 5, '日当たり良好・内見候補'],
  ['homes', 'グリーンテラス 3F', 92000, 8000, 92000, 0, '1LDK', 35.1, 6, 8, '礼金なし・駅近'],
  ['athome', 'メゾン・サンプル 102', 78000, 3000, 0, 78000, '1R', 20.5, 10, 25, 'ゼロ敷金・ネット無料'],
  ['suumo', 'パークサイド南 405', 99000, 10000, 99000, 99000, '1DK', 30.2, 4, 2, '築浅・オートロック'],
  ['homes', 'リバーコート 2F', 72000, 4000, 72000, 72000, '1K', 22.0, 15, 18, 'バス便あり・静か'],
];

const HIDDEN: Record<number, { otherOneTime?: number; otherMonthly?: number; guarantorAnnual?: number; renewalFee?: number; insuranceKey?: number }> = {
  0: { otherOneTime: 77000, otherMonthly: 1100, guarantorAnnual: 10000, renewalFee: 0, insuranceKey: 17500 },
  2: { otherOneTime: 44000, otherMonthly: 990 },
};

export const SAMPLE_LISTINGS: SavedListing[] = RAW.map(([site, name, rent, mgmt, deposit, key, layout, area, walk, age, memo], i) => {
  const hidden = HIDDEN[i] ?? {};
  const c = calculateCosts({ rent, managementFee: mgmt, deposit, keyMoney: key, area, ...hidden }, DEFAULT_FEES);
  return {
    id: `sample-${i}`,
    site,
    name,
    url: `https://example.com/chintai/sample-${i + 1}/`,
    rent,
    managementFee: mgmt,
    deposit,
    keyMoney: key,
    layout,
    area,
    walkMinutes: walk,
    age,
    monthlyTotal: c.monthlyTotal,
    initialCost: c.initialCost,
    twoYearTotal: c.twoYearTotal,
    trueMonthly: c.trueMonthly,
    pricePerSqm: c.pricePerSqm,
    otherOneTime: c.otherOneTime,
    otherMonthly: c.otherMonthly,
    guarantorAnnual: hidden.guarantorAnnual ?? null,
    renewalFee: c.renewalFee,
    insuranceKey: c.insuranceKey,
    memo,
    savedAt: new Date(2026, 11, 12, 10 + i, 0).toISOString(),
  };
});

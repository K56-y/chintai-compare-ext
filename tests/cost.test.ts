import { describe, expect, it } from 'vitest';
import { calculateCosts, DEFAULT_FEES, formatMan, formatYen, normalizeFees } from '../src/lib/cost';

const base = { rent: 85000, managementFee: 5000, deposit: 85000, keyMoney: 85000, area: 25.4 };

describe('calculateCosts', () => {
  it('uses the documented defaults', () => {
    expect(DEFAULT_FEES).toEqual({ brokerageMonths: 1.1, guarantorRatio: 0.5, insuranceKeyYen: 35000, renewalMonths: 1 });
  });

  it('computes initial cost, 2-year total, true monthly and ㎡ price', () => {
    const c = calculateCosts(base);
    expect(c.monthlyTotal).toBe(90000);
    expect(c.brokerageFee).toBe(93500); // 85000 × 1.1
    expect(c.guarantorFee).toBe(45000); // 90000 × 0.5
    expect(c.insuranceKey).toBe(35000);
    expect(c.initialCost).toBe(85000 + 85000 + 93500 + 45000 + 35000); // 343,500
    expect(c.renewalFee).toBe(85000);
    expect(c.twoYearTotal).toBe(343500 + 90000 * 24 + 85000); // 2,588,500
    expect(c.trueMonthly).toBe(Math.round(2588500 / 24)); // 107,854
    expect(c.pricePerSqm).toBe(Math.round(90000 / 25.4)); // 3,543
  });

  it('respects custom fee settings', () => {
    const c = calculateCosts(base, { brokerageMonths: 0.55, guarantorRatio: 1, insuranceKeyYen: 20000, renewalMonths: 0 });
    expect(c.brokerageFee).toBe(46750);
    expect(c.guarantorFee).toBe(90000);
    expect(c.renewalFee).toBe(0);
    expect(c.initialCost).toBe(85000 + 85000 + 46750 + 90000 + 20000);
    expect(c.twoYearTotal).toBe(c.initialCost + 90000 * 24);
  });

  it('treats a no-deposit/no-key listing correctly', () => {
    const c = calculateCosts({ ...base, deposit: 0, keyMoney: 0 });
    expect(c.initialCost).toBe(93500 + 45000 + 35000);
  });

  it('clamps out-of-range fee settings (renewal 0〜1, brokerage ≤ 1.1)', () => {
    const c = calculateCosts(base, { brokerageMonths: 5, guarantorRatio: -1, insuranceKeyYen: 35000, renewalMonths: 3 });
    expect(c.brokerageFee).toBe(93500);
    expect(c.guarantorFee).toBe(0);
    expect(c.renewalFee).toBe(85000);
  });

  it('returns null ㎡ price without an area and ignores invalid numbers', () => {
    const c = calculateCosts({ rent: Number.NaN, managementFee: -5, deposit: 0, keyMoney: 0, area: null });
    expect(c.monthlyTotal).toBe(0);
    expect(c.pricePerSqm).toBeNull();
    expect(calculateCosts({ ...base, area: 0 }).pricePerSqm).toBeNull();
  });
});

describe('normalizeFees', () => {
  it('fills missing keys with defaults and accepts numeric strings', () => {
    expect(normalizeFees({ brokerageMonths: '0.55' as unknown as number })).toEqual({ ...DEFAULT_FEES, brokerageMonths: 0.55 });
    expect(normalizeFees(null)).toEqual(DEFAULT_FEES);
    expect(normalizeFees({ renewalMonths: 'abc' as unknown as number })).toEqual(DEFAULT_FEES);
  });
});

describe('formatters', () => {
  it('formats yen', () => {
    expect(formatYen(107854)).toBe('¥107,854');
    expect(formatYen(-500)).toBe('-¥500');
    expect(formatYen(null)).toBe('—');
    expect(formatMan(85000)).toBe('8.5万円');
    expect(formatMan(123400)).toBe('12.34万円');
  });
});

import { describe, expect, it } from 'vitest';
import { calculateCosts, DEFAULT_FEES, estimateInsuranceKey } from '../src/lib/cost';
import {
  dedupeCostItems,
  extractYenAmount,
  parseCostItems,
  parseFeeAmount,
  parseGuarantorAnnual,
  parseParkingFee,
  parseRenewalFee,
  splitCostSegments,
  sumCostItems,
} from '../src/lib/parseRental';

describe('extractYenAmount', () => {
  it.each([
    ['22,000円', 22000],
    ['2.2万円', 22000],
    ['1万5000円', 15000],
    ['¥1,100', 1100],
    ['２２，０００円（税込）', 22000],
    ['2年 20,000円', 20000],
    ['24時間 1,100円/月', 1100],
  ])('%s → %d', (t, n) => expect(extractYenAmount(t)).toBe(n));
  it('ignores bare numbers', () => {
    expect(extractYenAmount('2年')).toBeNull();
    expect(extractYenAmount('24時間')).toBeNull();
    expect(extractYenAmount('要')).toBeNull();
  });
});

describe('splitCostSegments', () => {
  it('splits on 、 / commas (not thousands separators) / "/" between items / next "label:"', () => {
    expect(splitCostSegments('鍵交換費用：22,000円、室内清掃費用：55,000円, 24時間管理費：1,100円')).toEqual([
      '鍵交換費用:22,000円',
      '室内清掃費用:55,000円',
      '24時間管理費:1,100円',
    ]);
    expect(splitCostSegments('抗菌施工 16,500円/24時間サポート 1,100円/月')).toEqual(['抗菌施工 16,500円', '24時間サポート 1,100円/月']);
    expect(splitCostSegments('鍵交換:22000円 消毒料:11000円')).toEqual(['鍵交換:22000円', '消毒料:11000円']);
  });
});

describe('parseCostItems', () => {
  it('parses the example cell into one-time and monthly items', () => {
    expect(parseCostItems('鍵交換費用：22,000円、室内清掃費用：55,000円、24時間管理費：1,100円')).toEqual([
      { label: '鍵交換費用', amount: 22000, kind: 'oneTime', category: 'key' },
      { label: '室内清掃費用', amount: 55000, kind: 'oneTime', category: 'other' },
      { label: '24時間管理費', amount: 1100, kind: 'monthly', category: 'other' },
    ]);
  });

  it.each([
    ['24時間サポート 990円', 'monthly'],
    ['安心サポート：1,650円', 'monthly'],
    ['町内会費：300円', 'monthly'],
    ['町費 500円', 'monthly'],
    ['水道代：2,000円', 'monthly'],
    ['インターネット使用料：月額550円', 'monthly'],
    ['ゴミ処理費 300円/月', 'monthly'],
    ['毎月 防犯費：200円', 'monthly'],
    ['鍵交換代：16,500円', 'oneTime'],
    ['ルームクリーニング：44,000円', 'oneTime'],
    ['室内消毒：11,000円', 'oneTime'],
    ['抗菌施工費：16,500円', 'oneTime'],
    ['消臭代：11,000円', 'oneTime'],
    ['火災保険：20,000円', 'oneTime'],
    ['事務手数料：5,500円', 'oneTime'],
    ['安心入居サポート（入居時）：16,500円', 'oneTime'],
    ['24時間サポート初回：15,400円', 'oneTime'],
  ])('%s → %s', (text, kind) => {
    const [item] = parseCostItems(text);
    expect(item?.kind).toBe(kind);
  });

  it('classifies on the whole label even when the displayed name is its last word', () => {
    expect(parseCostItems('鍵 交換：16,500円')[0]).toMatchObject({ label: '交換', category: 'key', kind: 'oneTime' });
    expect(parseCostItems('ペット相談 24時間サポート：月額990円')[0]).toMatchObject({ label: '24時間サポート', amount: 990, kind: 'monthly' });
    expect(parseCostItems('入居時 安心サポート：16,500円')[0]).toMatchObject({ label: '安心サポート', kind: 'oneTime' });
  });

  it('categorises key and insurance items', () => {
    const items = parseCostItems('鍵交換：22,000円、火災保険（2年）：18,000円、損保 2年 15,000円、シリンダー交換 11,000円');
    expect(items.map((i) => [i.amount, i.category])).toEqual([
      [22000, 'key'],
      [18000, 'insurance'],
      [15000, 'insurance'],
      [11000, 'key'],
    ]);
  });

  it('turns yearly fees into monthly amounts (÷12) so ×24 gives two years', () => {
    expect(parseCostItems('町内会費：年額3,600円')).toEqual([{ label: '町内会費', amount: 300, kind: 'monthly', category: 'other' }]);
    expect(parseCostItems('自治会費 6,000円/年')[0]).toMatchObject({ amount: 500, kind: 'monthly' });
  });

  it('uses the cell kind as a hint but explicit per-month text wins', () => {
    expect(parseCostItems('防犯システム 5,500円', 'monthly')[0].kind).toBe('monthly');
    expect(parseCostItems('防犯システム 5,500円', 'oneTime')[0].kind).toBe('oneTime');
    expect(parseCostItems('24時間サポート：1,100円/月', 'oneTime')[0].kind).toBe('monthly');
  });

  it('keeps 無料 / なし items as ¥0 and skips items with no amount', () => {
    expect(parseCostItems('鍵交換：無料、クリーニング：実費、消毒：要')).toEqual([
      { label: '鍵交換', amount: 0, kind: 'oneTime', category: 'key' },
    ]);
    expect(parseCostItems('鍵交換費用なし')).toEqual([{ label: '鍵交換費用', amount: 0, kind: 'oneTime', category: 'key' }]);
  });

  it('skips costs counted elsewhere and free text in 備考', () => {
    expect(parseCostItems('敷金：85,000円、礼金：85,000円、仲介手数料：93,500円、保証会社：初回50%、更新料：85,000円')).toEqual([]);
    expect(parseCostItems('ペット相談・楽器不可・南向きバルコニー')).toEqual([]);
    expect(parseCostItems('')).toEqual([]);
  });

  it('dedupes and sums', () => {
    const items = dedupeCostItems([...parseCostItems('清掃：33,000円、24時間：1,100円'), ...parseCostItems('清掃：33,000円')]);
    expect(items).toHaveLength(2);
    expect(sumCostItems(items, 'oneTime')).toBe(33000);
    expect(sumCostItems(items, 'monthly')).toBe(1100);
  });
});

describe('parseRenewalFee', () => {
  it.each([
    ['-', 0],
    ['なし', 0],
    ['無', 0],
    ['不要', 0],
    ['0円', 0],
    ['無料', 0],
    ['新賃料の1ヶ月', 85000],
    ['1ヶ月', 85000],
    ['0.5ヶ月', 42500],
    ['5万円', 50000],
    ['85,000円', 85000],
    ['1ヶ月(更新事務手数料11,000円)', 85000],
  ])('%s → %d', (t, n) => expect(parseRenewalFee(t, 85000)).toBe(n));
  it('returns null when not stated or not convertible', () => {
    expect(parseRenewalFee('', 85000)).toBeNull();
    expect(parseRenewalFee('1ヶ月', null)).toBeNull();
  });
  it('parseFeeAmount prefers whichever notation comes first', () => {
    expect(parseFeeAmount('11,000円(1ヶ月分)', 85000)).toBe(11000);
    expect(parseFeeAmount('1ヶ月(11,000円)', 85000)).toBe(85000);
  });
});

describe('parseGuarantorAnnual', () => {
  it.each([
    ['毎年更新料10000円', 10000],
    ['年間保証料1万円', 10000],
    ['保証会社利用必須 初回保証料：総賃料の50% 毎年更新料10000円', 10000],
    ['初回：月額総賃料の50%、以降年1回 10,000円', 10000],
    ['加入要 初回保証料30,000円 年額保証料 12,000円', 12000],
    ['更新料(1年毎) 10,000円', 10000],
    ['初回50%・1年毎に更新料 総賃料の10%', 9000],
    ['毎年更新料なし', 0],
  ])('%s → %d', (t, n) => expect(parseGuarantorAnnual(t, 90000)).toBe(n));
  it('returns null when only the initial fee is stated', () => {
    expect(parseGuarantorAnnual('保証会社利用必須 初回保証料：総賃料の50%', 90000)).toBeNull();
    expect(parseGuarantorAnnual('要', 90000)).toBeNull();
    expect(parseGuarantorAnnual('', 90000)).toBeNull();
  });
});

describe('estimateInsuranceKey (no double counting)', () => {
  const key = { category: 'key', kind: 'oneTime' } as const;
  const ins = { category: 'insurance', kind: 'oneTime' } as const;
  const other = { category: 'other', kind: 'oneTime' } as const;
  it('keeps the full estimate when the page lists neither', () => {
    expect(estimateInsuranceKey(35000, [other])).toEqual({ yen: 35000, keyListed: false, insuranceListed: false });
  });
  it('drops the key half when 鍵交換 is listed', () => {
    expect(estimateInsuranceKey(35000, [key])).toEqual({ yen: 17500, keyListed: true, insuranceListed: false });
  });
  it('drops the insurance half when 保険 is listed', () => {
    expect(estimateInsuranceKey(35000, [ins]).yen).toBe(17500);
  });
  it('drops all of it when both are listed', () => {
    expect(estimateInsuranceKey(35000, [key, ins]).yen).toBe(0);
  });
});

describe('calculateCosts with hidden costs', () => {
  const base = { rent: 85000, managementFee: 5000, deposit: 85000, keyMoney: 85000, area: 25.4 };

  it('adds その他一時金 to the initial cost and その他月額 ×24 to the 2-year total', () => {
    const items = parseCostItems('鍵交換費用：22,000円、室内清掃費用：55,000円、24時間管理費：1,100円');
    const est = estimateInsuranceKey(DEFAULT_FEES.insuranceKeyYen, items);
    const c = calculateCosts({
      ...base,
      otherOneTime: sumCostItems(items, 'oneTime'),
      otherMonthly: sumCostItems(items, 'monthly'),
      insuranceKey: est.yen,
    });
    expect(c.insuranceKey).toBe(17500); // key listed → only the insurance half remains
    expect(c.otherOneTime).toBe(77000);
    expect(c.initialCost).toBe(85000 + 85000 + 93500 + 45000 + 17500 + 77000);
    expect(c.otherMonthlyTotal).toBe(26400);
    expect(c.twoYearTotal).toBe(c.initialCost + 90000 * 24 + 26400 + 85000);
    expect(c.trueMonthly).toBe(Math.round(c.twoYearTotal / 24));
  });

  it('uses the stated 更新料 (0 for なし) instead of the default months', () => {
    const def = calculateCosts(base);
    const none = calculateCosts({ ...base, renewalFee: 0 });
    expect(def.renewalSource).toBe('default');
    expect(none.renewalSource).toBe('listing');
    expect(none.renewalFee).toBe(0);
    expect(def.twoYearTotal - none.twoYearTotal).toBe(85000);
    expect(calculateCosts({ ...base, renewalFee: 42500 }, { ...DEFAULT_FEES, renewalMonths: 0 }).renewalFee).toBe(42500);
  });

  it('adds the guarantor yearly renewal once within two years', () => {
    const c = calculateCosts({ ...base, guarantorAnnual: 10000 });
    expect(c.guarantorRenewal).toBe(10000);
    expect(c.twoYearTotal).toBe(calculateCosts(base).twoYearTotal + 10000);
  });

  it('is unchanged when no hidden costs are given (backward compatible)', () => {
    expect(calculateCosts({ ...base, otherOneTime: 0, otherMonthly: 0, guarantorAnnual: null, renewalFee: null, insuranceKey: null })).toEqual(
      calculateCosts(base),
    );
  });
});

describe('parseParkingFee', () => {
  it.each([
    ['空有 (2台) 13,200円', 13200],
    ['敷地内 1.1万円', 11000],
    ['敷地内 1.1万円(税込)', 11000],
    ['15,000円～16,500円', 15000],
    ['¥8,800/月', 8800],
    ['無料', 0],
    ['賃料込', 0],
    ['家賃込み', 0],
  ])('%s → %d', (t, n) => expect(parseParkingFee(t)).toBe(n));
  it.each(['無', 'なし', '-', '空無', '有', '空有 (2台)', ''])('%s → null', (t) => expect(parseParkingFee(t)).toBeNull());
});

describe('calculateCosts with parking', () => {
  const base = { rent: 85000, managementFee: 5000, deposit: 85000, keyMoney: 85000, area: 25.4, parkingFee: 13200 };
  it('ignores the fee unless includeParking is true', () => {
    const off = calculateCosts(base);
    expect(off.parking).toBe(0);
    expect(off.monthlyTotal).toBe(90000);
    expect(off).toEqual(calculateCosts({ ...base, parkingFee: null }));
  });
  it('adds it to 月額合計 / 2年総額 / 実質月額 but not ㎡単価 when included', () => {
    const off = calculateCosts(base);
    const on = calculateCosts({ ...base, includeParking: true });
    expect(on.parking).toBe(13200);
    expect(on.monthlyTotal).toBe(103200);
    expect(on.guarantorFee).toBe(51600);
    expect(on.twoYearTotal - off.twoYearTotal).toBe(13200 * 24 + 6600);
    expect(on.trueMonthly).toBe(Math.round(on.twoYearTotal / 24));
    expect(on.pricePerSqm).toBe(off.pricePerSqm);
    expect(calculateCosts({ ...base, includeParking: true, parkingFee: null }).monthlyTotal).toBe(90000);
  });
});

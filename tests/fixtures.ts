// Shared test fixtures.
import type { SavedListing } from '../src/lib/types';

export function listing(over: Partial<SavedListing> = {}): SavedListing {
  return {
    id: 'id-1',
    site: 'suumo',
    name: 'サンプルハイツ 201',
    url: 'https://suumo.jp/chintai/jnc_000000000001/',
    rent: 85000,
    managementFee: 5000,
    deposit: 85000,
    keyMoney: 85000,
    layout: '1K',
    area: 25.4,
    walkMinutes: 7,
    age: 5,
    monthlyTotal: 90000,
    initialCost: 343500,
    twoYearTotal: 2588500,
    trueMonthly: 107854,
    pricePerSqm: 3543,
    memo: '',
    savedAt: '2026-12-12T06:30:00.000Z',
    ...over,
  };
}

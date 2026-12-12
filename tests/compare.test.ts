import { describe, expect, it } from 'vitest';
import { cheapestId, isSortKey, SORT_OPTIONS, sortListings } from '../src/lib/compare';
import { listing } from './fixtures';

const a = listing({ id: 'a', trueMonthly: 110000, initialCost: 300000, walkMinutes: 12, pricePerSqm: 3000 });
const b = listing({ id: 'b', trueMonthly: 95000, initialCost: 420000, walkMinutes: 5, pricePerSqm: 4100 });
const c = listing({ id: 'c', trueMonthly: 102000, initialCost: 250000, walkMinutes: null, pricePerSqm: null });

describe('sortListings', () => {
  it('offers the four sort orders', () => {
    expect(SORT_OPTIONS.map((o) => o.label)).toEqual(['実質月額が安い順', '初期費用が安い順', '駅徒歩が近い順', '㎡単価が安い順']);
    expect(isSortKey('walkMinutes')).toBe(true);
    expect(isSortKey('nope')).toBe(false);
  });
  it('sorts ascending, missing values last', () => {
    const ids = (k: Parameters<typeof sortListings>[1]) => sortListings([a, b, c], k).map((l) => l.id);
    expect(ids('trueMonthly')).toEqual(['b', 'c', 'a']);
    expect(ids('initialCost')).toEqual(['c', 'a', 'b']);
    expect(ids('walkMinutes')).toEqual(['b', 'a', 'c']);
    expect(ids('pricePerSqm')).toEqual(['a', 'b', 'c']);
  });
  it('does not mutate the input', () => {
    const list = [a, b, c];
    sortListings(list, 'trueMonthly');
    expect(list.map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('cheapestId', () => {
  it('picks the lowest 実質月額', () => {
    expect(cheapestId([a, b, c])).toBe('b');
    expect(cheapestId([])).toBeNull();
    expect(cheapestId([listing({ id: 'z', trueMonthly: 0 })])).toBeNull();
  });
});

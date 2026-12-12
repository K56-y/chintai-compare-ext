/** Sorting / highlighting for the popup comparison list. Pure logic. */
import type { SavedListing } from './types';

export type SortKey = 'trueMonthly' | 'initialCost' | 'walkMinutes' | 'pricePerSqm';

export const SORT_OPTIONS: readonly { key: SortKey; label: string }[] = [
  { key: 'trueMonthly', label: '実質月額が安い順' },
  { key: 'initialCost', label: '初期費用が安い順' },
  { key: 'walkMinutes', label: '駅徒歩が近い順' },
  { key: 'pricePerSqm', label: '㎡単価が安い順' },
];

export function isSortKey(v: unknown): v is SortKey {
  return SORT_OPTIONS.some((o) => o.key === v);
}

const valueOf = (l: SavedListing, key: SortKey): number | null => {
  const v = l[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Ascending by key. Listings missing the value go last; ties fall back to 実質月額, then newest. */
export function sortListings(list: readonly SavedListing[], key: SortKey): SavedListing[] {
  return [...list].sort((a, b) => {
    const va = valueOf(a, key);
    const vb = valueOf(b, key);
    if (va === null && vb !== null) return 1;
    if (vb === null && va !== null) return -1;
    if (va !== null && vb !== null && va !== vb) return va - vb;
    if (a.trueMonthly !== b.trueMonthly) return a.trueMonthly - b.trueMonthly;
    return b.savedAt.localeCompare(a.savedAt);
  });
}

/** id of the listing with the lowest 実質月額 (ignores listings without a rent). */
export function cheapestId(list: readonly SavedListing[]): string | null {
  let best: SavedListing | null = null;
  for (const l of list) {
    if (!(l.trueMonthly > 0)) continue;
    if (!best || l.trueMonthly < best.trueMonthly) best = l;
  }
  return best?.id ?? null;
}

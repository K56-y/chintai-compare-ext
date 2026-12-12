/**
 * chrome.storage.local persistence for saved listings + settings.
 * Written against a minimal `StorageAreaLike` so it can be unit-tested with an in-memory fake.
 */
import { DEFAULT_FEES, normalizeFees, type FeeSettings } from './cost';
import { isSortKey, type SortKey } from './compare';
import { canSaveMore, getLicenseStatus, itemLimit } from './license';
import type { SavedListing } from './types';

export interface StorageAreaLike {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface Settings {
  fees: FeeSettings;
  sortKey: SortKey;
  panelCollapsed: boolean;
  /** Default state of the panel's "駐車場を含める" checkbox (popup: 駐車場代を常に含める). */
  includeParking: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  fees: { ...DEFAULT_FEES },
  sortKey: 'trueMonthly',
  panelCollapsed: false,
  includeParking: false,
};

export const LISTINGS_KEY = 'savedListings';
export const SETTINGS_KEY = 'settings';

export type SaveResult =
  | { ok: true; count: number; updated: boolean }
  | { ok: false; reason: 'limit'; limit: number };

export function mergeSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  return {
    fees: normalizeFees(s.fees as Partial<FeeSettings> | undefined),
    sortKey: isSortKey(s.sortKey) ? s.sortKey : DEFAULT_SETTINGS.sortKey,
    panelCollapsed: typeof s.panelCollapsed === 'boolean' ? s.panelCollapsed : DEFAULT_SETTINGS.panelCollapsed,
    includeParking: typeof s.includeParking === 'boolean' ? s.includeParking : DEFAULT_SETTINGS.includeParking,
  };
}

/** URL identity for de-duplication: ignores hash, tracking params and trailing slash. */
export function listingKey(url: string): string {
  try {
    const u = new URL(url);
    u.hash = '';
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/.test(p)) u.searchParams.delete(p);
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}${u.search}`;
  } catch {
    return url;
  }
}

export function createStore(area: StorageAreaLike) {
  async function getListings(): Promise<SavedListing[]> {
    const res = await area.get(LISTINGS_KEY);
    const v = res[LISTINGS_KEY];
    return Array.isArray(v) ? (v as SavedListing[]) : [];
  }

  async function setListings(list: SavedListing[]): Promise<void> {
    await area.set({ [LISTINGS_KEY]: list });
  }

  return {
    getListings,

    /**
     * Newest first. Saving a URL that is already in the list replaces that entry (keeps its id),
     * so re-saving after editing never creates duplicates. Respects the license limit for new entries.
     */
    async saveListing(listing: SavedListing): Promise<SaveResult> {
      const list = await getListings();
      const key = listingKey(listing.url);
      const existing = listing.url ? list.find((l) => listingKey(l.url) === key) : undefined;
      if (existing) {
        const next = [{ ...listing, id: existing.id }, ...list.filter((l) => l !== existing)];
        await setListings(next);
        return { ok: true, count: next.length, updated: true };
      }
      const status = await getLicenseStatus();
      if (!canSaveMore(list.length, status)) return { ok: false, reason: 'limit', limit: itemLimit(status) };
      const next = [listing, ...list];
      await setListings(next);
      return { ok: true, count: next.length, updated: false };
    },

    async deleteListing(id: string): Promise<SavedListing[]> {
      const next = (await getListings()).filter((l) => l.id !== id);
      await setListings(next);
      return next;
    },

    async clearListings(): Promise<void> {
      await setListings([]);
    },

    async getSettings(): Promise<Settings> {
      const res = await area.get(SETTINGS_KEY);
      return mergeSettings(res[SETTINGS_KEY]);
    },

    async saveSettings(patch: Partial<Settings>): Promise<Settings> {
      const current = mergeSettings((await area.get(SETTINGS_KEY))[SETTINGS_KEY]);
      const next = mergeSettings({ ...current, ...patch, fees: { ...current.fees, ...(patch.fees ?? {}) } });
      await area.set({ [SETTINGS_KEY]: next });
      return next;
    },
  };
}

export type Store = ReturnType<typeof createStore>;

/** Store backed by chrome.storage.local (only call inside the extension). */
export function chromeStore(): Store {
  return createStore(chrome.storage.local as unknown as StorageAreaLike);
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

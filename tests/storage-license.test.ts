import { afterEach, describe, expect, it } from 'vitest';
import {
  canSaveMore,
  createDefaultProvider,
  DEV_FULL_ACCESS,
  FREE_TIER_ITEM_LIMIT,
  getLicenseStatus,
  resetLicenseProvider,
  setLicenseProvider,
} from '../src/lib/license';
import { createStore, DEFAULT_SETTINGS, listingKey, mergeSettings, type StorageAreaLike } from '../src/lib/storage';
import { listing } from './fixtures';

export function memoryArea(): StorageAreaLike & { data: Record<string, unknown> } {
  const data: Record<string, unknown> = {};
  return {
    data,
    async get(keys) {
      const ks = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(ks.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]));
    },
    async set(items) {
      Object.assign(data, structuredClone(items));
    },
  };
}

afterEach(() => resetLicenseProvider());

describe('license', () => {
  it('grants full access while DEV_FULL_ACCESS is on', async () => {
    expect(DEV_FULL_ACCESS).toBe(true);
    expect(await getLicenseStatus()).toEqual({ isPro: true, source: 'dev' });
  });
  it('limits the free tier', async () => {
    const free = await createDefaultProvider(false).getStatus();
    expect(canSaveMore(FREE_TIER_ITEM_LIMIT - 1, free)).toBe(true);
    expect(canSaveMore(FREE_TIER_ITEM_LIMIT, free)).toBe(false);
  });
  it('falls back to free when a provider throws', async () => {
    setLicenseProvider({ getStatus: () => Promise.reject(new Error('offline')) });
    expect(await getLicenseStatus()).toEqual({ isPro: false, source: 'free' });
  });
});

describe('store', () => {
  it('saves newest first and de-duplicates by URL', async () => {
    const store = createStore(memoryArea());
    expect(await store.saveListing(listing({ id: '1', url: 'https://suumo.jp/chintai/jnc_1/' }))).toEqual({ ok: true, count: 1, updated: false });
    await store.saveListing(listing({ id: '2', url: 'https://suumo.jp/chintai/jnc_2/' }));
    const res = await store.saveListing(listing({ id: '3', url: 'https://suumo.jp/chintai/jnc_1#photo', memo: '再保存' }));
    expect(res).toEqual({ ok: true, count: 2, updated: true });
    const list = await store.getListings();
    expect(list.map((l) => l.id)).toEqual(['1', '2']);
    expect(list[0].memo).toBe('再保存');
  });

  it('enforces the free-tier limit only for new listings', async () => {
    setLicenseProvider(createDefaultProvider(false));
    const store = createStore(memoryArea());
    for (let i = 0; i < FREE_TIER_ITEM_LIMIT; i++) await store.saveListing(listing({ id: `${i}`, url: `https://suumo.jp/chintai/jnc_${i}/` }));
    expect(await store.saveListing(listing({ id: 'x', url: 'https://suumo.jp/chintai/jnc_x/' }))).toEqual({ ok: false, reason: 'limit', limit: FREE_TIER_ITEM_LIMIT });
    expect((await store.saveListing(listing({ id: 'y', url: 'https://suumo.jp/chintai/jnc_0/' }))).ok).toBe(true);
  });

  it('deletes and clears', async () => {
    const store = createStore(memoryArea());
    await store.saveListing(listing({ id: 'a', url: 'https://a/' }));
    await store.saveListing(listing({ id: 'b', url: 'https://b/' }));
    expect((await store.deleteListing('a')).map((l) => l.id)).toEqual(['b']);
    await store.clearListings();
    expect(await store.getListings()).toEqual([]);
  });

  it('merges settings with defaults and validates them', async () => {
    const store = createStore(memoryArea());
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS);
    const s = await store.saveSettings({ fees: { ...DEFAULT_SETTINGS.fees, renewalMonths: 0 }, sortKey: 'walkMinutes' });
    expect(s.fees.renewalMonths).toBe(0);
    expect(s.fees.brokerageMonths).toBe(1.1);
    expect(s.sortKey).toBe('walkMinutes');
    expect((await store.saveSettings({ panelCollapsed: true })).fees.renewalMonths).toBe(0);
    expect(mergeSettings({ sortKey: 'bogus', fees: { renewalMonths: 9 } })).toMatchObject({ sortKey: 'trueMonthly', fees: { renewalMonths: 1 } });
    expect(mergeSettings('garbage')).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.includeParking).toBe(false);
    expect((await store.saveSettings({ includeParking: true })).includeParking).toBe(true);
    expect((await store.getSettings()).fees.renewalMonths).toBe(0); // other settings kept
    expect(mergeSettings({ includeParking: 'yes' }).includeParking).toBe(false);
  });

  it('normalizes listing URLs for identity', () => {
    expect(listingKey('https://suumo.jp/chintai/jnc_1/?utm_source=x#a')).toBe('https://suumo.jp/chintai/jnc_1');
    expect(listingKey('https://suumo.jp/jj/chintai/shosai/X/?ar=030&bs=040')).toBe('https://suumo.jp/jj/chintai/shosai/X?ar=030&bs=040');
    expect(listingKey('not a url')).toBe('not a url');
  });
});

// Fake chrome.storage for rendering the real popup outside the extension (screenshots only).
import { SAMPLE_LISTINGS } from './sample-listings';

const data: Record<string, unknown> = { savedListings: SAMPLE_LISTINGS };

(globalThis as unknown as { chrome: unknown }).chrome = {
  runtime: { id: 'screenshot-mock' },
  storage: {
    local: {
      async get(keys: string | string[]) {
        const ks = Array.isArray(keys) ? keys : [keys];
        return Object.fromEntries(ks.filter((k) => k in data).map((k) => [k, data[k]]));
      },
      async set(items: Record<string, unknown>) {
        Object.assign(data, items);
      },
    },
    onChanged: { addListener() {} },
  },
};

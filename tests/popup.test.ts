// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { listing } from './fixtures';

const data: Record<string, unknown> = {
  savedListings: [
    listing({ id: 'a', name: '物件A', url: 'https://suumo.jp/chintai/jnc_a/', trueMonthly: 110000, initialCost: 300000, walkMinutes: 12, pricePerSqm: 3000 }),
    listing({ id: 'b', name: '物件B', url: 'https://www.homes.co.jp/chintai/room/b/', site: 'homes', trueMonthly: 95000, initialCost: 420000, walkMinutes: 5, pricePerSqm: 4100, memo: '南向き', parkingFee: 13200, includeParking: true }),
    listing({ id: 'c', name: '物件C', url: 'javascript:alert(1)', site: 'athome', trueMonthly: 102000, initialCost: 250000, walkMinutes: null, pricePerSqm: null }),
  ],
};

const flush = () => new Promise((r) => setTimeout(r, 10));
const names = () => Array.from(document.querySelectorAll('#rows .name')).map((e) => e.textContent);

beforeAll(async () => {
  const html = readFileSync(resolve(import.meta.dirname, '../popup.html'), 'utf8');
  document.body.innerHTML = html.match(/<body>([\s\S]*)<\/body>/)![1].replace(/<script[\s\S]*?<\/script>/g, '');
  (globalThis as unknown as { chrome: unknown }).chrome = {
    runtime: { id: 'test' },
    storage: {
      local: {
        async get(keys: string | string[]) {
          const ks = Array.isArray(keys) ? keys : [keys];
          return Object.fromEntries(ks.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]));
        },
        async set(items: Record<string, unknown>) {
          Object.assign(data, structuredClone(items));
        },
      },
      onChanged: { addListener() {} },
    },
  };
  await import('../src/popup/main');
  await flush();
});

describe('popup', () => {
  it('lists saved listings sorted by 実質月額 and highlights the cheapest', () => {
    expect(names()).toEqual(['物件B', '物件C', '物件A']);
    const best = document.querySelector('#rows tr.best');
    expect(best?.querySelector('.name')?.textContent).toBe('物件B');
    expect(best?.querySelector('.badge')?.textContent).toBe('最安');
    expect(best?.querySelector('.meta')?.textContent).toContain('駐車場¥13,200込');
    expect(document.getElementById('best')!.textContent).toBe('¥95,000');
    expect(document.getElementById('count')!.textContent).toBe('3');
    expect(document.getElementById('license')!.textContent).toBe('保存件数：無制限');
    expect(document.getElementById('license')!.textContent).not.toContain('開発');
  });

  it('re-sorts and remembers the sort order', async () => {
    const sort = document.getElementById('sort') as HTMLSelectElement;
    expect(Array.from(sort.options).map((o) => o.text)).toEqual(['実質月額が安い順', '初期費用が安い順', '駅徒歩が近い順', '㎡単価が安い順']);
    for (const [key, order] of [
      ['initialCost', ['物件C', '物件A', '物件B']],
      ['walkMinutes', ['物件B', '物件A', '物件C']],
      ['pricePerSqm', ['物件A', '物件B', '物件C']],
    ] as const) {
      sort.value = key;
      sort.dispatchEvent(new Event('change'));
      expect(names()).toEqual(order);
    }
    await flush();
    expect((data.settings as { sortKey: string }).sortKey).toBe('pricePerSqm');
    // cheapest highlight does not depend on sort order
    expect(document.querySelector('#rows tr.best .name')?.textContent).toBe('物件B');
  });

  it('links only http(s) URLs', () => {
    const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('#rows a.name'));
    expect(anchors.map((a) => a.textContent).sort()).toEqual(['物件A', '物件B']);
    expect(anchors.every((a) => a.rel.includes('noopener'))).toBe(true);
  });

  it('saves default fee settings', async () => {
    const form = document.getElementById('settings') as HTMLFormElement;
    (form.elements.namedItem('brokerageMonths') as HTMLInputElement).value = '0.55';
    (form.elements.namedItem('renewalMonths') as HTMLInputElement).value = '0';
    const parking = form.elements.namedItem('includeParking') as HTMLInputElement;
    expect(parking.checked).toBe(false);
    parking.checked = true;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect((data.settings as { includeParking: boolean }).includeParking).toBe(true);
    expect((data.settings as { fees: unknown }).fees).toEqual({ brokerageMonths: 0.55, guarantorRatio: 0.5, insuranceKeyYen: 35000, renewalMonths: 0 });
  });

  it('deletes a listing', async () => {
    const del = document.querySelector<HTMLButtonElement>('#rows tr:last-child .del')!;
    del.click();
    await flush();
    expect(names()).toHaveLength(2);
    expect((data.savedListings as unknown[]).length).toBe(2);
  });
});

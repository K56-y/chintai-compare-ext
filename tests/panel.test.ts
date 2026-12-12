// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { CostPanel, HOST_ID } from '../src/content/panel';
import { createStore, DEFAULT_SETTINGS } from '../src/lib/storage';
import type { ListingInfo } from '../src/lib/types';
import { memoryArea } from './storage-license.test';

function setup(settings = DEFAULT_SETTINGS) {
  document.getElementById(HOST_ID)?.remove();
  const area = memoryArea();
  const store = createStore(area);
  let refreshed = 0;
  const panel = new CostPanel({ site: 'suumo', store, settings, onRefresh: () => refreshed++ });
  panel.mount();
  const root = panel.host.shadowRoot!;
  const q = <T extends Element = HTMLElement>(ref: string) => root.querySelector(`[data-ref="${ref}"]`) as unknown as T;
  const type = (ref: string, value: string) => {
    const el = q<HTMLInputElement>(ref);
    el.value = value;
    el.dispatchEvent(new Event('input'));
  };
  return { panel, store, area, root, q, type, refreshes: () => refreshed };
}

const info: ListingInfo = {
  site: 'suumo',
  name: 'サンプルハイツ 201',
  rent: 85000,
  managementFee: 5000,
  deposit: 85000,
  keyMoney: 85000,
  layout: '1K',
  area: 25.4,
  walkMinutes: 7,
  age: 5,
  otherCosts: [],
  renewalFee: null,
  guarantorAnnual: null,
  parkingFee: null,
  url: 'https://suumo.jp/chintai/jnc_000000000001/',
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('CostPanel', () => {
  it('renders inside an open shadow root with its own styles', () => {
    const { panel, root } = setup();
    expect(document.getElementById(HOST_ID)).toBe(panel.host);
    expect(root.mode).toBe('open');
    expect(root.querySelector('style')?.textContent).toContain(':host');
    expect(panel.host.style.position).toBe('fixed');
  });

  it('auto-fills fields and shows the 2-year calculations', () => {
    const { panel, q } = setup();
    panel.setListing(info, 'ok');
    expect(q<HTMLInputElement>('rent').value).toBe('85000');
    expect(q<HTMLInputElement>('walk').value).toBe('7');
    expect(q('trueMonthly').textContent).toBe('¥107,854');
    expect(q('twoYear').textContent).toBe('¥2,588,500');
    expect(q('initial').textContent).toBe('¥343,500');
    expect(q('monthly').textContent).toBe('¥90,000');
    expect(q('sqm').textContent).toBe('¥3,543/㎡');
    expect(q('breakdown').textContent).toContain('仲介(1.1ヶ月) ¥93,500');
    expect(q<HTMLDivElement>('notice').hidden).toBe(true);
  });

  it('accepts manual input in Japanese notation (万円 / ヶ月 / なし)', () => {
    const { panel, q, type } = setup();
    panel.setListing({ ...info, rent: null, deposit: null, keyMoney: null }, 'partial');
    expect(q<HTMLDivElement>('notice').hidden).toBe(false);
    expect(q('notice').textContent).toContain('家賃');
    expect(q('trueMonthly').textContent).toBe('—');
    type('rent', '8.5万');
    type('deposit', '1ヶ月');
    type('keyMoney', 'なし');
    expect(panel.values()).toMatchObject({ rent: 85000, deposit: 85000, keyMoney: 0 });
    // 343,500 - 85,000 礼金
    expect(q('initial').textContent).toBe('¥258,500');
  });

  it('keeps edited fields when the same listing is re-extracted, resets on a new URL', () => {
    const { panel, q, type } = setup();
    panel.setListing(info, 'ok');
    type('rent', '80000');
    panel.setListing(info, 'ok');
    expect(q<HTMLInputElement>('rent').value).toBe('80000');
    panel.setListing({ ...info, url: 'https://suumo.jp/chintai/jnc_2/', rent: 70000 }, 'ok');
    expect(q<HTMLInputElement>('rent').value).toBe('70000');
  });

  it('applies fee settings from the popup', () => {
    const { panel, q } = setup();
    panel.setListing(info, 'ok');
    panel.setFees({ brokerageMonths: 0, guarantorRatio: 0, insuranceKeyYen: 0, renewalMonths: 0 });
    expect(q('initial').textContent).toBe('¥170,000');
    expect(q('trueMonthly').textContent).toBe(`¥${Math.round((170000 + 90000 * 24) / 24).toLocaleString('en-US')}`);
  });

  it('collapses to a 実質月額 pill and persists the state', async () => {
    const { panel, q, store } = setup();
    panel.setListing(info, 'ok');
    q<HTMLButtonElement>('collapse').click();
    expect(q<HTMLElement>('panel').hidden).toBe(true);
    expect(q<HTMLElement>('pill').hidden).toBe(false);
    expect(q('pillText').textContent).toBe('実質月額 ¥107,854');
    await flush();
    expect((await store.getSettings()).panelCollapsed).toBe(true);
    q<HTMLButtonElement>('pill').click();
    expect(q<HTMLElement>('panel').hidden).toBe(false);
  });

  it('starts collapsed when the saved setting says so', () => {
    const { q } = setup({ ...DEFAULT_SETTINGS, panelCollapsed: true });
    expect(q<HTMLElement>('panel').hidden).toBe(true);
    expect(q('pillText').textContent).toBe('賃貸コスト');
  });

  it('saves the listing with memo and calculated costs, then updates instead of duplicating', async () => {
    const { panel, q, store } = setup();
    panel.setListing(info, 'ok');
    q<HTMLTextAreaElement>('memo').value = '日当たり良好・内見候補';
    q<HTMLButtonElement>('save').click();
    await flush();
    let list = await store.getListings();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      site: 'suumo',
      name: 'サンプルハイツ 201',
      url: info.url,
      memo: '日当たり良好・内見候補',
      trueMonthly: 107854,
      initialCost: 343500,
      twoYearTotal: 2588500,
      pricePerSqm: 3543,
      walkMinutes: 7,
    });
    expect(q('status').textContent).toContain('保存しました');
    q<HTMLButtonElement>('save').click();
    await flush();
    list = await store.getListings();
    expect(list).toHaveLength(1);
    expect(q('status').textContent).toContain('更新しました');
  });

  it('refuses to save without a rent', async () => {
    const { panel, q, store } = setup();
    panel.setListing({ ...info, rent: null }, 'partial');
    q<HTMLButtonElement>('save').click();
    await flush();
    expect(await store.getListings()).toHaveLength(0);
    expect(q('status').textContent).toContain('家賃');
  });

  it('re-extract button clears edits and calls back', () => {
    const { panel, q, type, refreshes } = setup();
    panel.setListing(info, 'ok');
    type('rent', '1');
    q<HTMLButtonElement>('refresh').click();
    expect(refreshes()).toBe(1);
    panel.setListing(info, 'ok');
    expect(q<HTMLInputElement>('rent').value).toBe('85000');
  });

  it('shows extracted hidden costs, avoids double counting the key estimate, and saves them', async () => {
    const { panel, q, store } = setup();
    panel.setListing(
      {
        ...info,
        otherCosts: [
          { label: '鍵交換費用', amount: 22000, kind: 'oneTime', category: 'key' },
          { label: '室内清掃費用', amount: 55000, kind: 'oneTime', category: 'other' },
          { label: '24時間管理費', amount: 1100, kind: 'monthly', category: 'other' },
        ],
        renewalFee: 0,
        guarantorAnnual: 10000,
      },
      'ok',
    );
    expect(q<HTMLInputElement>('otherOneTime').value).toBe('77000');
    expect(q<HTMLInputElement>('otherMonthly').value).toBe('1100');
    expect(q<HTMLInputElement>('guarantorAnnual').value).toBe('10000');
    expect(q<HTMLInputElement>('renewal').value).toBe('0');
    expect(q<HTMLInputElement>('insuranceKey').value).toBe('');
    expect(q<HTMLInputElement>('insuranceKey').placeholder).toBe('概算 ¥17,500');
    expect(q('costItems').textContent).toContain('鍵交換費用 ¥22,000');
    expect(q('costItems').textContent).toContain('24時間管理費 ¥1,100/月');
    expect(q('costItems').textContent).toContain('※鍵交換は物件記載額を採用し、概算から除外');
    // initial: 85000+85000+93500+45000 + 17500 (insurance half) + 77000
    const initial = 85000 + 85000 + 93500 + 45000 + 17500 + 77000;
    expect(q('initial').textContent).toBe(`¥${initial.toLocaleString('en-US')}`);
    // 2 years: + 90000×24 + 1100×24 + 更新料 0 + 保証更新 10000
    const total = initial + 90000 * 24 + 1100 * 24 + 0 + 10000;
    expect(q('twoYear').textContent).toBe(`¥${total.toLocaleString('en-US')}`);
    expect(q('breakdown').textContent).toContain('更新料(物件記載) ¥0');
    expect(q('breakdown').textContent).toContain('保証更新 ¥10,000');

    q<HTMLButtonElement>('save').click();
    await flush();
    const [saved] = await store.getListings();
    expect(saved).toMatchObject({
      otherOneTime: 77000,
      otherMonthly: 1100,
      guarantorAnnual: 10000,
      renewalFee: 0,
      insuranceKey: 17500,
      twoYearTotal: total,
    });
    expect(saved.otherCostNote).toBe('鍵交換費用 ¥22,000・室内清掃費用 ¥55,000／24時間管理費 ¥1,100/月');
  });

  it('lets the user override the hidden costs by hand, or clear them', () => {
    const { panel, q, type } = setup();
    panel.setListing(
      { ...info, otherCosts: [{ label: '鍵交換', amount: 22000, kind: 'oneTime', category: 'key' }], guarantorAnnual: 10000 },
      'ok',
    );
    type('insuranceKey', '20000');
    expect(q('breakdown').textContent).toContain('保険/鍵 ¥20,000');
    type('renewal', '0.5ヶ月');
    expect(q('breakdown').textContent).toContain('更新料(物件記載) ¥42,500');
    panel.setListing({ ...info, otherCosts: [{ label: '鍵交換', amount: 22000, kind: 'oneTime', category: 'key' }] }, 'ok');
    expect(q<HTMLInputElement>('insuranceKey').value).toBe('20000'); // edited value survives re-extraction

    q<HTMLButtonElement>('clearHidden').click();
    expect(q<HTMLInputElement>('otherOneTime').value).toBe('');
    expect(q<HTMLInputElement>('guarantorAnnual').value).toBe('');
    expect(q<HTMLInputElement>('insuranceKey').placeholder).toBe('概算 ¥35,000'); // full estimate again
    expect(q('costItems').textContent).toContain('抽出された隠れコストはありません');
    expect(q('initial').textContent).toBe('¥343,500');
    panel.setListing({ ...info, otherCosts: [{ label: '鍵交換', amount: 22000, kind: 'oneTime', category: 'key' }] }, 'ok');
    expect(q<HTMLInputElement>('otherOneTime').value).toBe(''); // stays cleared for this listing
  });

  it('uses the default renewal months when the page does not state 更新料', () => {
    const { panel, q } = setup();
    panel.setListing(info, 'ok');
    expect(q<HTMLInputElement>('renewal').value).toBe('');
    expect(q<HTMLInputElement>('renewal').placeholder).toBe('既定 1ヶ月');
    expect(q('breakdown').textContent).toContain('更新料(1ヶ月) ¥85,000');
  });

  describe('parking', () => {
    const withParking = { ...info, parkingFee: 13200 };

    it('fills the extracted fee but leaves it out until "駐車場を含める" is ticked', () => {
      const { panel, q } = setup();
      panel.setListing(withParking, 'ok');
      expect(q<HTMLInputElement>('parkingFee').value).toBe('13200');
      expect(q<HTMLInputElement>('includeParking').checked).toBe(false);
      expect(q('monthly').textContent).toBe('¥90,000');
      expect(q('trueMonthly').textContent).toBe('¥107,854');
      expect(q('breakdown').textContent).toContain('駐車場 ¥13,200 は含めていません');
    });

    it('adds the fee to 月額合計, 2年総額 (×24) and 実質月額 when ticked', () => {
      const { panel, q } = setup();
      panel.setListing(withParking, 'ok');
      const box = q<HTMLInputElement>('includeParking');
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      expect(q('monthly').textContent).toBe('¥103,200');
      // guarantor first fee follows 月額合計 (0.5 × 13,200 = 6,600 more), plus 13,200 × 24
      const total = 2588500 + 6600 + 13200 * 24;
      expect(q('twoYear').textContent).toBe(`¥${total.toLocaleString('en-US')}`);
      expect(q('trueMonthly').textContent).toBe(`¥${Math.round(total / 24).toLocaleString('en-US')}`);
      expect(q('sqm').textContent).toBe('¥3,543/㎡'); // ㎡単価 stays housing-only
      expect(q('breakdown').textContent).toContain('月額合計に駐車場 ¥13,200 を含む');
      expect(q('pillText').textContent).toBe(`実質月額 ¥${Math.round(total / 24).toLocaleString('en-US')}`);
    });

    it('accepts a hand-typed fee', () => {
      const { panel, q, type } = setup({ ...DEFAULT_SETTINGS, includeParking: true });
      panel.setListing(info, 'ok');
      expect(q<HTMLInputElement>('parkingFee').value).toBe('');
      type('parkingFee', '1.1万');
      expect(q('monthly').textContent).toBe('¥101,000');
    });

    it('starts ticked when the popup setting says "常に含める", and follows setting changes until toggled', () => {
      const { panel, q } = setup({ ...DEFAULT_SETTINGS, includeParking: true });
      panel.setListing(withParking, 'ok');
      const box = q<HTMLInputElement>('includeParking');
      expect(box.checked).toBe(true);
      expect(q('monthly').textContent).toBe('¥103,200');
      panel.applySettings({ fees: DEFAULT_SETTINGS.fees, includeParking: false });
      expect(box.checked).toBe(false);
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      panel.applySettings({ fees: DEFAULT_SETTINGS.fees, includeParking: false });
      expect(box.checked).toBe(true); // the user's choice for this listing wins
      panel.setListing({ ...withParking, url: 'https://suumo.jp/chintai/jnc_9/' }, 'ok');
      expect(box.checked).toBe(false); // next listing starts from the default again
    });

    it('saves the fee and the flag', async () => {
      const { panel, q, store } = setup();
      panel.setListing(withParking, 'ok');
      const box = q<HTMLInputElement>('includeParking');
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      q<HTMLButtonElement>('save').click();
      await flush();
      const [saved] = await store.getListings();
      expect(saved).toMatchObject({ parkingFee: 13200, includeParking: true, monthlyTotal: 103200, pricePerSqm: 3543 });
    });
  });

  it('never renders page text as HTML', () => {
    const { panel, root } = setup();
    panel.setListing({ ...info, name: '<img src=x onerror=alert(1)>' }, 'ok');
    expect(root.querySelector('img')).toBeNull();
  });
});

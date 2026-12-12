// Mounts the real CostPanel (same code as the content script) on the mock listing page,
// fed by the real SUUMO-style extractor reading the mock markup.
import { CostPanel } from '../../src/content/panel';
import { suumo } from '../../src/extractors/suumo';
import { createStore, DEFAULT_SETTINGS } from '../../src/lib/storage';

const data: Record<string, unknown> = {};
const store = createStore({
  async get(keys) {
    const ks = Array.isArray(keys) ? keys : [keys];
    return Object.fromEntries(ks.filter((k) => k in data).map((k) => [k, data[k]]));
  },
  async set(items) {
    Object.assign(data, items);
  },
});

const info = suumo.extract(document, new URL('https://example.com/chintai/jnc_000000000001/'));
if (info.rent !== 85000 || info.walkMinutes !== 7 || info.otherCosts.length !== 3 || info.guarantorAnnual !== 10000 || info.renewalFee !== 0 || info.parkingFee !== 13200) throw new Error(`mock extraction failed: ${JSON.stringify(info)}`);

const panel = new CostPanel({ site: 'suumo', store, settings: DEFAULT_SETTINGS, onRefresh() {} });
panel.host.style.cssText += ';top:100px;bottom:auto;right:40px;zoom:0.86;';
panel.mount();
panel.setListing(info, 'ok');
const memo = panel.host.shadowRoot!.querySelector<HTMLTextAreaElement>('[data-ref="memo"]')!;
memo.value = '日当たり良好・土曜に内見予約';

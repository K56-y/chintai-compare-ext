/**
 * Content script entry. Picks the site extractor, mounts a single Shadow-DOM panel on listing
 * detail pages, retries while the page is still rendering, follows URL changes, and picks up
 * default-fee changes made in the popup.
 */
import { extractorFor, isDetailPage, type Extractor, type ListingInfo } from '../extractors';
import { chromeStore, DEFAULT_SETTINGS, mergeSettings, SETTINGS_KEY } from '../lib/storage';
import { CostPanel, HOST_ID } from './panel';

const GUARD = '__chintaiCompareExtLoaded__';
const URL_POLL_MS = 800;
/** Retry schedule while the page is still rendering (ms after load / navigation). */
const RETRY_AT_MS = [0, 300, 800, 1500, 2500, 4000];

const sleep = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

function contextAlive(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

const complete = (i: ListingInfo) => Boolean(i.name) && i.rent !== null && i.deposit !== null && i.keyMoney !== null;

async function main(ext: Extractor): Promise<void> {
  // Remove any orphaned panel left by a previous (reloaded / updated) extension instance.
  document.getElementById(HOST_ID)?.remove();

  const store = chromeStore();
  const settings = await store.getSettings().catch(() => DEFAULT_SETTINGS);

  let panel: CostPanel | null = null;
  let lastUrl = '';
  let runId = 0;

  const ensurePanel = (): CostPanel => {
    panel ??= new CostPanel({ site: ext.site, store, settings, onRefresh: () => void extract() });
    panel.mount();
    return panel;
  };

  async function extract(): Promise<void> {
    const url = new URL(location.href);
    const id = ++runId;
    const started = Date.now();
    for (let i = 0; i < RETRY_AT_MS.length; i++) {
      const wait = RETRY_AT_MS[i] - (Date.now() - started);
      if (wait > 0) await sleep(wait);
      if (id !== runId) return; // a newer navigation took over

      const info = ext.extract(document, url);
      const last = i === RETRY_AT_MS.length - 1;
      if (!isDetailPage(ext, document, url, info)) {
        if (last) panel?.setVisible(false);
        continue;
      }
      const p = ensurePanel();
      p.setVisible(true);
      if (complete(info) || last) {
        p.setListing(info, complete(info) ? 'ok' : 'partial');
        return;
      }
      p.setListing(info, 'loading');
    }
  }

  const tick = () => {
    if (!contextAlive()) {
      // Extension was reloaded/removed: this script is orphaned — clean up and stop.
      window.clearInterval(timer);
      panel?.destroy();
      return;
    }
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      void extract();
    } else if (panel && !panel.host.isConnected) {
      panel.mount(); // page re-rendered <html>/<body> and dropped our host
    }
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[SETTINGS_KEY] && panel) {
      panel.applySettings(mergeSettings(changes[SETTINGS_KEY].newValue));
    }
  });

  const timer = window.setInterval(tick, URL_POLL_MS);
  window.addEventListener('popstate', tick);
  tick();
}

(() => {
  const w = window as unknown as Record<string, unknown>;
  if (w[GUARD]) return;
  w[GUARD] = true;
  const ext = extractorFor(new URL(location.href));
  if (ext) void main(ext);
})();

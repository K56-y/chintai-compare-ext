import { athome } from './athome';
import { textOf, type Extractor } from './common';
import { homes } from './homes';
import { suumo } from './suumo';
import type { ListingInfo } from '../lib/types';

export type { Extractor } from './common';
export type { ListingInfo } from '../lib/types';

export const EXTRACTORS: readonly Extractor[] = [suumo, homes, athome];

const HOSTS: Record<string, Extractor> = {
  'suumo.jp': suumo,
  'www.homes.co.jp': homes,
  'www.athome.co.jp': athome,
};

export function extractorFor(url: URL): Extractor | null {
  return HOSTS[url.hostname] ?? null;
}

/**
 * Detail page check that survives URL scheme changes: a known detail URL, or a page that has
 * exactly one 賃料/家賃 label (search result pages repeat it per listing) and yielded rent + area.
 */
export function isDetailPage(ext: Extractor, doc: Document, url: URL, info: ListingInfo): boolean {
  if (ext.isListingPage(url)) return true;
  if (info.rent === null || info.area === null) return false;
  const rentLabels = Array.from(doc.querySelectorAll('th, dt')).filter((el) =>
    /^(?:賃料|家賃)/.test(textOf(el).normalize('NFKC')),
  ).length;
  return rentLabels >= 1 && rentLabels <= 2;
}

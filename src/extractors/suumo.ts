/** SUUMO 賃貸 (suumo.jp/chintai/*, suumo.jp/jj/chintai/*). */
import { extractListing, type Extractor } from './common';

export const suumo: Extractor = {
  site: 'suumo',
  isListingPage(url) {
    if (url.hostname !== 'suumo.jp') return false;
    // /chintai/jnc_000012345678/, /chintai/bc_100012345678/, /jj/chintai/shosai/... (detail views)
    return /^\/chintai\/(?:jnc|bc)_\d+/.test(url.pathname) || /^\/jj\/chintai\/.*shosai/i.test(url.pathname);
  },
  extract(doc, url, now) {
    return extractListing(
      doc,
      url,
      'suumo',
      {
        name: ['h1.section_h1-header-title', '.section_h1-header-title', '.property_view_note-title'],
        rent: ['.property_view_note-emphasis', '.property_view_main-emphasis'],
        // 駅徒歩 is read from its table row as a whole so the nearest of several stations wins.
      },
      now,
    );
  },
};

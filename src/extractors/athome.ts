/** アットホーム 賃貸 (www.athome.co.jp/chintai/*). */
import { extractListing, type Extractor } from './common';

export const athome: Extractor = {
  site: 'athome',
  isListingPage(url) {
    if (url.hostname !== 'www.athome.co.jp') return false;
    // /chintai/1234567890/ (detail)
    return /^\/chintai\/\d{6,}/.test(url.pathname);
  },
  extract(doc, url, now) {
    return extractListing(
      doc,
      url,
      'athome',
      {
        name: ['.property-title h1', 'h1.title', '.heading-detail h1', '.bukken-name'],
        rent: ['.property-price .num', '.price .num', '[class*="rent"] .num'],
      },
      now,
    );
  },
};

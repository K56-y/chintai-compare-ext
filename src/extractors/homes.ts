/** LIFULL HOME'S 賃貸 (www.homes.co.jp/chintai/*). */
import { extractListing, type Extractor } from './common';

export const homes: Extractor = {
  site: 'homes',
  isListingPage(url) {
    if (url.hostname !== 'www.homes.co.jp') return false;
    // /chintai/room/<hash>/ (room detail), /chintai/b-12345678/ (building detail)
    return /^\/chintai\/(?:room\/[0-9a-z]+|b-\d+)/i.test(url.pathname);
  },
  extract(doc, url, now) {
    return extractListing(
      doc,
      url,
      'homes',
      {
        name: ['h1:has(.bukkenName)', 'h1 .bukkenName', '.bukkenName', 'h1[class*="heading"]', '[data-component="bukkenName"]'],
        rent: ['[data-component="price"] .num', '.rentLabel', '.priceLabel .num'],
        managementFee: ['[data-component="administrativeExpense"]', '.administrativeExpense'],
      },
      now,
    );
  },
};

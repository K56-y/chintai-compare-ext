/** Shared domain types. */

export type SiteId = 'suumo' | 'homes' | 'athome';

export const SITE_LABELS: Record<SiteId, string> = {
  suumo: 'SUUMO',
  homes: "LIFULL HOME'S",
  athome: 'アットホーム',
};

/** Raw facts about one rental listing, as extracted from a page (or typed by the user). */
export interface ListingInfo {
  site: SiteId;
  name: string;
  /** 家賃 (円/月). */
  rent: number | null;
  /** 管理費・共益費 (円/月). 0 when "なし" / "-". */
  managementFee: number | null;
  /** 敷金 (円). */
  deposit: number | null;
  /** 礼金 (円). */
  keyMoney: number | null;
  /** e.g. "1LDK". */
  layout: string;
  /** 専有面積 (㎡). */
  area: number | null;
  /** 最寄り駅までの徒歩分数 (複数駅なら最短). */
  walkMinutes: number | null;
  /** 築年数 (年). 新築 = 0. */
  age: number | null;
  url: string;
}

/** A listing saved to chrome.storage.local with its calculated costs. */
export interface SavedListing {
  id: string;
  site: SiteId;
  name: string;
  url: string;
  rent: number;
  managementFee: number;
  deposit: number;
  keyMoney: number;
  layout: string;
  area: number | null;
  walkMinutes: number | null;
  age: number | null;
  monthlyTotal: number;
  initialCost: number;
  twoYearTotal: number;
  trueMonthly: number;
  pricePerSqm: number | null;
  memo: string;
  savedAt: string;
}

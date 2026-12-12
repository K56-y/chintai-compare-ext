/** Shared domain types. */
import type { CostItem } from './parseRental';

export type { CostItem } from './parseRental';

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
  /** Items parsed from その他費用 / ほか初期費用 / 諸費用 / 備考 cells (and 鍵交換・損保 rows). */
  otherCosts: CostItem[];
  /** 更新料 as stated on the page (0 for "なし"); null when the page does not say. */
  renewalFee: number | null;
  /** 保証会社の年間更新料 (円/年); null when the page does not say. */
  guarantorAnnual: number | null;
  /** 駐車場の月額 (円); 0 for 無料/賃料込, null when there is no parking or no price. */
  parkingFee: number | null;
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
  /** Hidden costs (optional: listings saved by older versions do not have them). */
  otherOneTime?: number;
  otherMonthly?: number;
  guarantorAnnual?: number | null;
  /** 更新料 used in the 2-year total. */
  renewalFee?: number;
  /** 火災保険・鍵交換 used in the initial cost. */
  insuranceKey?: number;
  /** "鍵交換費用 ¥22,000・24時間サポート ¥1,100/月" */
  otherCostNote?: string;
  /** 駐車場の月額 (円) as entered; null when none. */
  parkingFee?: number | null;
  /** Whether parkingFee was included in monthlyTotal / 2年総額 / 実質月額. */
  includeParking?: boolean;
  memo: string;
  savedAt: string;
}

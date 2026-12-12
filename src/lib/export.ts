/** CSV (UTF-8 with BOM, for Excel) and TSV (for Google Sheets paste) export. Pure logic. */
import { SITE_LABELS, type SavedListing } from './types';

export const UTF8_BOM = '﻿';

interface Column {
  header: string;
  value: (l: SavedListing) => string | number | null;
}

export const EXPORT_COLUMNS: readonly Column[] = [
  { header: '物件名', value: (l) => l.name },
  { header: 'サイト', value: (l) => SITE_LABELS[l.site] ?? l.site },
  { header: '実質月額', value: (l) => l.trueMonthly },
  { header: '2年間総額', value: (l) => l.twoYearTotal },
  { header: '初期費用', value: (l) => l.initialCost },
  { header: '月額合計', value: (l) => l.monthlyTotal },
  { header: '家賃', value: (l) => l.rent },
  { header: '管理費', value: (l) => l.managementFee },
  { header: '敷金', value: (l) => l.deposit },
  { header: '礼金', value: (l) => l.keyMoney },
  { header: '間取り', value: (l) => l.layout },
  { header: '専有面積(㎡)', value: (l) => l.area },
  { header: '㎡単価', value: (l) => l.pricePerSqm },
  { header: '駅徒歩(分)', value: (l) => l.walkMinutes },
  { header: '築年数', value: (l) => l.age },
  { header: 'その他一時金', value: (l) => l.otherOneTime ?? null },
  { header: 'その他月額', value: (l) => l.otherMonthly ?? null },
  { header: '保証会社更新料(年)', value: (l) => l.guarantorAnnual ?? null },
  { header: '更新料', value: (l) => l.renewalFee ?? null },
  { header: '火災保険・鍵交換', value: (l) => l.insuranceKey ?? null },
  { header: 'その他費用内訳', value: (l) => l.otherCostNote ?? '' },
  { header: '駐車場代', value: (l) => l.parkingFee ?? null },
  {
    header: '駐車場を含める',
    value: (l) => (l.includeParking === undefined ? '' : l.includeParking ? 'はい' : 'いいえ'),
  },
  { header: 'メモ', value: (l) => l.memo },
  { header: 'URL', value: (l) => l.url },
  { header: '保存日時', value: (l) => formatDateTime(l.savedAt) },
];

/** "2026-12-12T06:30:00.000Z" → "2026/12/12 15:30" in local time. Falls back to the raw string. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Spreadsheet formula-injection guard for text cells (=, +, -, @, tab, CR at start → prefixed with '). */
export function guardFormula(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function cellText(v: string | number | null | undefined): { text: string; isText: boolean } {
  if (v === null || v === undefined) return { text: '', isText: false };
  if (typeof v === 'number') return { text: Number.isFinite(v) ? String(v) : '', isText: false };
  return { text: String(v), isText: true };
}

export function escapeCsvField(v: string | number | null | undefined): string {
  const { text, isText } = cellText(v);
  const safe = isText ? guardFormula(text) : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function escapeTsvField(v: string | number | null | undefined): string {
  const { text, isText } = cellText(v);
  // Guard first (a leading tab/CR counts as dangerous), then flatten tabs / newlines to spaces so
  // they cannot break rows when pasted.
  return (isText ? guardFormula(text) : text).replace(/[\t\r\n]+/g, ' ');
}

/** CSV with UTF-8 BOM and CRLF line endings so Excel (JP) opens it without mojibake. */
export function toCsv(list: readonly SavedListing[]): string {
  const rows = [
    EXPORT_COLUMNS.map((c) => escapeCsvField(c.header)).join(','),
    ...list.map((l) => EXPORT_COLUMNS.map((c) => escapeCsvField(c.value(l))).join(',')),
  ];
  return UTF8_BOM + rows.join('\r\n') + '\r\n';
}

/** TSV (no BOM) for pasting directly into Google Sheets / Excel. */
export function toTsv(list: readonly SavedListing[]): string {
  const rows = [
    EXPORT_COLUMNS.map((c) => escapeTsvField(c.header)).join('\t'),
    ...list.map((l) => EXPORT_COLUMNS.map((c) => escapeTsvField(c.value(l))).join('\t')),
  ];
  return rows.join('\n');
}

/** CSV as raw UTF-8 bytes (starts with EF BB BF). */
export function csvBytes(list: readonly SavedListing[]): Uint8Array {
  return new TextEncoder().encode(toCsv(list));
}

/** "chintai-compare-20261212-1530.csv" */
export function csvFileName(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `chintai-compare-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.csv`;
}

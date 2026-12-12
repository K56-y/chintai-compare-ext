// Renders the "CSV preview" sheet from the same rows and headers the real CSV export produces.
import { sortListings } from '../../src/lib/compare';
import { csvFileName, EXPORT_COLUMNS } from '../../src/lib/export';
import { SAMPLE_LISTINGS } from './sample-listings';

document.getElementById('csvName')!.textContent = csvFileName(new Date(2026, 11, 12, 15, 30));

const cols = ['物件名', '実質月額', '初期費用', '駅徒歩(分)'];
const picked = cols.map((h) => {
  const c = EXPORT_COLUMNS.find((e) => e.header === h);
  if (!c) throw new Error(`unknown column ${h}`);
  return c;
});

const table = document.getElementById('sheet') as HTMLTableElement;
const addRow = (cells: [string, string][], th = false) => {
  const tr = table.insertRow();
  for (const [text, cls] of cells) {
    const cell = document.createElement(th ? 'th' : 'td');
    cell.textContent = text;
    if (cls) cell.className = cls;
    tr.append(cell);
  }
};
addRow([['', ''], ['A', ''], ['B', ''], ['C', ''], ['D', '']], true);
addRow([['1', 'rowno'], ...cols.map((c) => [c, ''] as [string, string])]);
sortListings(SAMPLE_LISTINGS, 'trueMonthly').forEach((l, i) =>
  addRow([
    [String(i + 2), 'rowno'],
    ...picked.map((c, j) => [String(c.value(l) ?? ''), j === 0 ? 't' : 'num'] as [string, string]),
  ]),
);

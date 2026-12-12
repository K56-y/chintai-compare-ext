import { describe, expect, it } from 'vitest';
import { csvBytes, csvFileName, escapeCsvField, escapeTsvField, EXPORT_COLUMNS, toCsv, toTsv, UTF8_BOM } from '../src/lib/export';
import { listing } from './fixtures';

describe('CSV export', () => {
  it('starts with a UTF-8 BOM and uses CRLF', () => {
    const csv = toCsv([listing()]);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(Array.from(csvBytes([listing()]).slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe(EXPORT_COLUMNS.map((c) => c.header).join(','));
    expect(lines).toHaveLength(3); // header, row, trailing empty
    expect(lines[1].startsWith('サンプルハイツ 201,SUUMO,107854,2588500,343500,90000,85000,5000,85000,85000,1K,25.4,3543,7,5,,,,,,,,')).toBe(true);
  });

  it('quotes commas, quotes and newlines', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"');
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvField('line1\nline2')).toBe('"line1\nline2"');
  });

  it('defends against formula injection in text cells', () => {
    for (const evil of ['=HYPERLINK("http://x")', '+1', '-1+2', '@SUM(A1)', '\tcmd', '\rcmd']) {
      const out = escapeCsvField(evil);
      expect(out.replace(/^"/, '').startsWith("'")).toBe(true);
    }
    const csv = toCsv([listing({ name: '=cmd|"/c calc"!A1', memo: '@evil' })]);
    expect(csv).toContain(`"'=cmd|""/c calc""!A1"`);
    expect(csv).toContain("'@evil");
  });

  it('does not alter numbers (negative numbers stay numeric)', () => {
    expect(escapeCsvField(-500)).toBe('-500');
    expect(escapeCsvField(null)).toBe('');
    expect(escapeCsvField(Number.NaN)).toBe('');
  });

  it('builds a timestamped file name', () => {
    expect(csvFileName(new Date(2026, 11, 12, 9, 5))).toBe('chintai-compare-20261212-0905.csv');
  });
});

describe('hidden-cost columns', () => {
  it('exports その他一時金・その他月額・保証会社更新料・更新料・保険/鍵・内訳', () => {
    const csv = toCsv([
      listing({ otherOneTime: 77000, otherMonthly: 1100, guarantorAnnual: 10000, renewalFee: 0, insuranceKey: 17500, otherCostNote: '鍵交換 ¥22,000, 清掃 ¥55,000' }),
    ]);
    const [head, row] = csv.slice(1).split('\r\n');
    const h = head.split(',');
    for (const c of ['その他一時金', 'その他月額', '保証会社更新料(年)', '更新料', '火災保険・鍵交換', 'その他費用内訳']) expect(h).toContain(c);
    expect(row).toContain(',77000,1100,10000,0,17500,"鍵交換 ¥22,000, 清掃 ¥55,000",');
  });
  it('exports 駐車場代 and whether it was included', () => {
    const rows = toTsv([listing({ parkingFee: 13200, includeParking: true }), listing({ parkingFee: 8800, includeParking: false }), listing()])
      .split('\n')
      .map((r) => r.split('\t'));
    const fee = rows[0].indexOf('駐車場代');
    const flag = rows[0].indexOf('駐車場を含める');
    expect(fee).toBeGreaterThan(-1);
    expect(flag).toBe(fee + 1);
    expect([rows[1][fee], rows[1][flag]]).toEqual(['13200', 'はい']);
    expect([rows[2][fee], rows[2][flag]]).toEqual(['8800', 'いいえ']);
    expect([rows[3][fee], rows[3][flag]]).toEqual(['', '']); // saved before this version
    expect(toCsv([listing({ parkingFee: 13200, includeParking: true })])).toContain(',13200,はい,');
  });

  it('leaves the columns empty for listings saved by older versions', () => {
    const tsv = toTsv([listing()]);
    const cells = tsv.split('\n')[1].split('\t');
    expect(cells[EXPORT_COLUMNS.findIndex((c) => c.header === 'その他一時金')]).toBe('');
  });
});

describe('TSV export', () => {
  it('has no BOM, tab-separated, flattens tabs/newlines and guards formulas', () => {
    const tsv = toTsv([listing({ memo: '日当たり良\n南向き\tバス別', name: '=1+1' })]);
    expect(tsv.startsWith(UTF8_BOM)).toBe(false);
    const [head, row] = tsv.split('\n');
    expect(head.split('\t')).toHaveLength(EXPORT_COLUMNS.length);
    const cells = row.split('\t');
    expect(cells).toHaveLength(EXPORT_COLUMNS.length);
    expect(cells[0]).toBe("'=1+1");
    expect(cells[EXPORT_COLUMNS.findIndex((c) => c.header === 'メモ')]).toBe('日当たり良 南向き バス別');
    // A leading tab is guarded before it is flattened, so "\t=x" can never paste as a formula.
    expect(escapeTsvField('\t=x')).toBe("' =x");
    expect(escapeTsvField(85000)).toBe('85000');
  });
});

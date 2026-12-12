// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { athome } from '../src/extractors/athome';
import { cleanName, inlineValue, splitPair, splitRentWithFee } from '../src/extractors/common';
import { homes } from '../src/extractors/homes';
import { extractorFor, isDetailPage } from '../src/extractors';
import { suumo } from '../src/extractors/suumo';

const NOW = new Date(2026, 11, 12);

function doc(html: string, title = ''): Document {
  const d = document.implementation.createHTMLDocument(title);
  d.body.innerHTML = html;
  return d;
}

const SUUMO_HTML = `
<div class="section_h1"><h1 class="section_h1-header-title">サンプルハイツ 2階 1K</h1></div>
<div class="property_view_note-info">
  <div class="property_view_note-list">
    <span class="property_view_note-emphasis">8.5万円</span>
    <span>管理費・共益費:&nbsp;5000円</span>
  </div>
  <div class="property_view_note-list"><span>敷金:&nbsp;8.5万円</span><span>礼金:&nbsp;-</span></div>
  <div class="property_view_note-list"><span>敷金: 8.5万円 礼金: -</span></div>
</div>
<table class="property_view_table">
  <tr><th class="property_view_table-title">所在地</th><td class="property_view_table-body">東京都渋谷区</td></tr>
  <tr><th class="property_view_table-title">駅徒歩</th><td class="property_view_table-body">
    <div class="property_view_table-read">ＪＲ山手線/渋谷駅 歩12分</div>
    <div class="property_view_table-read">東急東横線/代官山駅 歩8分</div></td></tr>
  <tr><th>間取り</th><td>1K</td><th>専有面積</th><td>25.4m<sup>2</sup></td></tr>
  <tr><th>築年数</th><td>築5年</td><th>階</th><td>2階/5階建</td></tr>
</table>`;

const HOMES_HTML = `
<h1><span class="bukkenName">ホームズテラス</span> <span class="bukkenRoom">3階</span></h1>
<table class="dataTable">
  <tr><th>賃料（管理費等）</th><td>9.2万円 (8,000円)</td></tr>
  <tr><th>敷金 / 礼金</th><td>1ヶ月 / なし</td></tr>
  <tr><th>交通</th><td>東京メトロ丸ノ内線 新宿御苑前駅 徒歩6分</td></tr>
  <tr><th>間取り</th><td>1LDK</td></tr>
  <tr><th>専有面積</th><td>35.12m²</td></tr>
  <tr><th>築年月</th><td>2018年3月 (築8年)</td></tr>
</table>`;

const ATHOME_HTML = `
<div class="property-title"><h1>アットホームコート 102</h1></div>
<table class="data-table">
  <tr><th>賃料</th><td>7.8万円</td><th>管理費等</th><td>3,000円</td></tr>
  <tr><th>敷金</th><td>なし</td><th>礼金</th><td>1ヶ月</td></tr>
  <tr><th>間取り</th><td>ワンルーム</td><th>専有面積</th><td>20.5㎡</td></tr>
  <tr><th>交通</th><td>JR中央線 / 中野駅 徒歩10分</td></tr>
  <tr><th>築年月</th><td>2001年4月</td></tr>
</table>`;

describe('SUUMO extractor', () => {
  const url = new URL('https://suumo.jp/chintai/jnc_000012345678/?bc=100&utm_source=x#top');
  it('recognises detail URLs only', () => {
    expect(suumo.isListingPage(url)).toBe(true);
    expect(suumo.isListingPage(new URL('https://suumo.jp/chintai/bc_100012345678/'))).toBe(true);
    expect(suumo.isListingPage(new URL('https://suumo.jp/jj/chintai/shosai/JJ012FD010/?ar=030'))).toBe(true);
    expect(suumo.isListingPage(new URL('https://suumo.jp/chintai/tokyo/sc_shibuya/'))).toBe(false);
    expect(suumo.isListingPage(new URL('https://suumo.jp/jj/chintai/ichiran/FR301FC001/'))).toBe(false);
  });

  it('extracts all fields', () => {
    const info = suumo.extract(doc(SUUMO_HTML), url, NOW);
    expect(info).toEqual({
      site: 'suumo',
      name: 'サンプルハイツ 2階 1K',
      rent: 85000,
      managementFee: 5000,
      deposit: 85000,
      keyMoney: 0,
      layout: '1K',
      area: 25.4,
      walkMinutes: 8,
      age: 5,
      otherCosts: [],
      renewalFee: null,
      guarantorAnnual: null,
      parkingFee: null,
      url: 'https://suumo.jp/chintai/jnc_000012345678/?bc=100&utm_source=x',
    });
  });
});

describe("LIFULL HOME'S extractor", () => {
  const url = new URL('https://www.homes.co.jp/chintai/room/0123456789abcdef/');
  it('recognises detail URLs only', () => {
    expect(homes.isListingPage(url)).toBe(true);
    expect(homes.isListingPage(new URL('https://www.homes.co.jp/chintai/b-12345678/'))).toBe(true);
    expect(homes.isListingPage(new URL('https://www.homes.co.jp/chintai/tokyo/shinjuku-city/list/'))).toBe(false);
  });

  it('splits combined 賃料(管理費) and 敷金/礼金 cells and converts months', () => {
    const info = homes.extract(doc(HOMES_HTML), url, NOW);
    expect(info).toMatchObject({
      site: 'homes',
      name: 'ホームズテラス 3階',
      rent: 92000,
      managementFee: 8000,
      deposit: 92000,
      keyMoney: 0,
      layout: '1LDK',
      area: 35.12,
      walkMinutes: 6,
      age: 8,
    });
  });
});

describe('アットホーム extractor', () => {
  const url = new URL('https://www.athome.co.jp/chintai/1234567890/');
  it('recognises detail URLs only', () => {
    expect(athome.isListingPage(url)).toBe(true);
    expect(athome.isListingPage(new URL('https://www.athome.co.jp/chintai/tokyo/list/'))).toBe(false);
  });

  it('reads two-column tables and 築年月', () => {
    const info = athome.extract(doc(ATHOME_HTML), url, NOW);
    expect(info).toMatchObject({
      site: 'athome',
      name: 'アットホームコート 102',
      rent: 78000,
      managementFee: 3000,
      deposit: 0,
      keyMoney: 78000,
      layout: '1R',
      area: 20.5,
      walkMinutes: 10,
      age: 25,
    });
  });
});

describe('fallbacks', () => {
  it('uses dt/dd labels and og:title when site selectors miss', () => {
    const d = doc(`<dl><dt>家賃</dt><dd>６．２万円</dd><dt>共益費</dt><dd>なし</dd>
      <dt>敷金</dt><dd>-</dd><dt>礼金</dt><dd>0.5ヶ月</dd><dt>面積</dt><dd>18.2平米</dd><dt>最寄駅</dt><dd>徒歩15分</dd>
      <dt>築年数</dt><dd>新築</dd></dl>`);
    const meta = d.createElement('meta');
    meta.setAttribute('property', 'og:title');
    meta.setAttribute('content', 'リニューアル荘【SUUMO】賃貸物件情報');
    d.head.append(meta);
    const info = suumo.extract(d, new URL('https://suumo.jp/chintai/jnc_1/'), NOW);
    expect(info).toMatchObject({ name: 'リニューアル荘', rent: 62000, managementFee: 0, deposit: 0, keyMoney: 31000, area: 18.2, walkMinutes: 15, age: 0, layout: '' });
  });

  it('returns nulls (for manual entry) on an empty page without throwing', () => {
    const info = athome.extract(doc('<p>読み込み中…</p>'), new URL('https://www.athome.co.jp/chintai/1234567890/'), NOW);
    expect(info).toMatchObject({ rent: null, managementFee: null, deposit: null, keyMoney: null, area: null, walkMinutes: null, age: null, layout: '' });
  });

  it('cannot convert 1ヶ月 without a rent', () => {
    const info = homes.extract(doc('<table><tr><th>敷金 / 礼金</th><td>1ヶ月 / 1ヶ月</td></tr></table>'), new URL('https://www.homes.co.jp/chintai/room/abc/'), NOW);
    expect(info.deposit).toBeNull();
    expect(info.keyMoney).toBeNull();
  });
});

describe('helpers', () => {
  it('splits combined cells', () => {
    expect(splitPair('1ヶ月 / なし')).toEqual(['1ヶ月', 'なし']);
    expect(splitPair('8.5万円／-')).toEqual(['8.5万円', '-']);
    expect(splitRentWithFee('9.2万円 (8,000円)')).toEqual(['9.2万円', '8,000円']);
    expect(splitRentWithFee('9.2万円（管理費等 8,000円）')).toEqual(['9.2万円', '8,000円']);
    expect(splitRentWithFee('9.2万円')).toEqual(['9.2万円', '']);
  });
  it('reads inline "label: value" text, stopping at the next label', () => {
    const d = doc('<span>敷金: 1ヶ月 礼金: なし</span>');
    expect(inlineValue(d, /敷金/)).toBe('1ヶ月');
    expect(inlineValue(d, /礼金/)).toBe('なし');
  });
  it('cleans site boilerplate from names', () => {
    expect(cleanName('サンプルハイツ 2階 1K の賃貸物件情報')).toBe('サンプルハイツ 2階 1K');
    expect(cleanName("ホームズテラス｜LIFULL HOME'S")).toBe('ホームズテラス');
    expect(cleanName('【アットホーム】コート102 賃貸物件詳細')).toBe('コート102');
  });
  it('maps hosts to extractors', () => {
    expect(extractorFor(new URL('https://suumo.jp/chintai/x/'))?.site).toBe('suumo');
    expect(extractorFor(new URL('https://www.homes.co.jp/chintai/x/'))?.site).toBe('homes');
    expect(extractorFor(new URL('https://www.athome.co.jp/chintai/x/'))?.site).toBe('athome');
    expect(extractorFor(new URL('https://example.com/chintai/'))).toBeNull();
  });
  it('detects detail pages by content when the URL scheme is unknown', () => {
    const url = new URL('https://www.athome.co.jp/chintai/new-detail-format/');
    const d = doc(ATHOME_HTML);
    expect(isDetailPage(athome, d, url, athome.extract(d, url, NOW))).toBe(true);
    const list = doc(ATHOME_HTML + ATHOME_HTML + ATHOME_HTML);
    expect(isDetailPage(athome, list, url, athome.extract(list, url, NOW))).toBe(false);
  });
});

describe('hidden costs', () => {
  it('SUUMO: ほか初期費用 / ほか諸費用 / 保証会社 / 損保 rows', () => {
    const html = SUUMO_HTML.replace(
      '</table>',
      `<tr><th>ほか初期費用</th><td>鍵交換費用：22,000円、室内清掃費用：55,000円</td></tr>
       <tr><th>ほか諸費用</th><td>24時間管理費：1,100円、町内会費 年額3,600円</td></tr>
       <tr><th>保証会社</th><td>保証会社利用必 初回保証料：総賃料の50% 毎年更新料10000円</td></tr>
       <tr><th>損保</th><td>要 2年 18,000円</td></tr>
       <tr><th>更新料</th><td>-</td></tr></table>`,
    );
    const info = suumo.extract(doc(html), new URL('https://suumo.jp/chintai/jnc_1/'), NOW);
    expect(info.otherCosts).toEqual([
      { label: '鍵交換費用', amount: 22000, kind: 'oneTime', category: 'key' },
      { label: '室内清掃費用', amount: 55000, kind: 'oneTime', category: 'other' },
      { label: '24時間管理費', amount: 1100, kind: 'monthly', category: 'other' },
      { label: '町内会費', amount: 300, kind: 'monthly', category: 'other' },
      { label: '火災保険', amount: 18000, kind: 'oneTime', category: 'insurance' },
    ]);
    expect(info.guarantorAnnual).toBe(10000);
    expect(info.renewalFee).toBe(0);
  });

  it("HOME'S: その他初期費用 / その他月額費用 / 更新料 in months", () => {
    const html = HOMES_HTML.replace(
      '</table>',
      `<tr><th>その他初期費用</th><td>抗菌施工 16,500円 / 安心サポート 1,650円</td></tr>
       <tr><th>その他月額費用</th><td>インターネット 550円</td></tr>
       <tr><th>更新料</th><td>新賃料の1ヶ月</td></tr>
       <tr><th>保証会社</th><td>加入要 初回保証料30,000円 年額保証料 12,000円</td></tr></table>`,
    );
    const info = homes.extract(doc(html), new URL('https://www.homes.co.jp/chintai/room/abc/'), NOW);
    expect(info.otherCosts).toEqual([
      // cell says 初期費用 → one-time even though "サポート" usually means monthly
      { label: '抗菌施工', amount: 16500, kind: 'oneTime', category: 'other' },
      { label: '安心サポート', amount: 1650, kind: 'oneTime', category: 'other' },
      { label: 'インターネット', amount: 550, kind: 'monthly', category: 'other' },
    ]);
    expect(info.renewalFee).toBe(92000);
    expect(info.guarantorAnnual).toBe(12000);
  });

  it('アットホーム: その他一時金 / 鍵交換 row / 更新料 なし / 備考 / duplicated tables', () => {
    const extra = `<table>
       <tr><th>その他一時金</th><td>クリーニング：33,000円、消毒料：11,000円</td></tr>
       <tr><th>鍵交換</th><td>16,500円</td></tr>
       <tr><th>更新料</th><td>なし</td></tr>
       <tr><th>備考</th><td>ペット相談 24時間サポート：月額990円</td></tr>
       <tr><th>保証会社</th><td>利用必須</td></tr></table>`;
    const info = athome.extract(doc(ATHOME_HTML + extra + extra), new URL('https://www.athome.co.jp/chintai/1234567890/'), NOW);
    expect(info.otherCosts).toEqual([
      { label: 'クリーニング', amount: 33000, kind: 'oneTime', category: 'other' },
      { label: '消毒料', amount: 11000, kind: 'oneTime', category: 'other' },
      { label: '鍵交換', amount: 16500, kind: 'oneTime', category: 'key' },
      { label: '24時間サポート', amount: 990, kind: 'monthly', category: 'other' },
    ]);
    expect(info.renewalFee).toBe(0);
    expect(info.guarantorAnnual).toBeNull();
  });

  it('reads the guarantor renewal from その他費用 only when it mentions 保証/更新', () => {
    const html = `<table><tr><th>賃料</th><td>9万円</td></tr>
      <tr><th>その他費用</th><td>保証会社年間保証料：10,000円、町会費 年1回 2,400円</td></tr></table>`;
    const info = athome.extract(doc(html), new URL('https://www.athome.co.jp/chintai/1234567890/'), NOW);
    expect(info.guarantorAnnual).toBe(10000);
    expect(info.otherCosts).toEqual([{ label: '町会費', amount: 200, kind: 'monthly', category: 'other' }]);
  });
});

describe('parking', () => {
  const row = (label: string, value: string) => `<table><tr><th>賃料</th><td>8万円</td></tr><tr><th>${label}</th><td>${value}</td></tr></table>`;
  it.each([
    [suumo, 'https://suumo.jp/chintai/jnc_1/', '駐車場', '空有 (2台) 13,200円', 13200],
    [homes, 'https://www.homes.co.jp/chintai/room/abc/', '駐車場', '敷地内 1.1万円', 11000],
    [athome, 'https://www.athome.co.jp/chintai/1234567890/', '駐車場', '無料', 0],
    [athome, 'https://www.athome.co.jp/chintai/1234567890/', '駐車場料金', '賃料込', 0],
    [suumo, 'https://suumo.jp/chintai/jnc_1/', '駐車場', '無', null],
    [homes, 'https://www.homes.co.jp/chintai/room/abc/', '駐車場', 'なし', null],
  ] as const)('%#: %s %s → %s', (ext, url, label, value, expected) => {
    expect(ext.extract(doc(row(label, value)), new URL(url), NOW).parkingFee).toBe(expected);
  });

  it('ignores 駐輪場 and keeps parking out of the hidden monthly costs', () => {
    const html = `<table><tr><th>賃料</th><td>8万円</td></tr>
      <tr><th>駐輪場</th><td>500円</td></tr>
      <tr><th>その他月額費用</th><td>駐車場代：13,200円、24時間サポート：1,100円</td></tr></table>`;
    const info = athome.extract(doc(html), new URL('https://www.athome.co.jp/chintai/1234567890/'), NOW);
    expect(info.parkingFee).toBeNull();
    expect(info.otherCosts).toEqual([{ label: '24時間サポート', amount: 1100, kind: 'monthly', category: 'other' }]);
  });
});

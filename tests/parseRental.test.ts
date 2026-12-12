import { describe, expect, it } from 'vitest';
import {
  isNone,
  parseAge,
  parseArea,
  parseFeeAmount,
  parseLayout,
  parseMonths,
  parseNumber,
  parseWalkMinutes,
  parseYen,
} from '../src/lib/parseRental';

describe('parseYen', () => {
  it.each([
    ['8.5万円', 85000],
    ['8万円', 80000],
    ['12.35万円', 123500],
    ['8万5000円', 85000],
    ['85,000円', 85000],
    ['¥85,000', 85000],
    ['８．５万円', 85000],
    ['８５，０００円', 85000],
    ['5000円', 5000],
    ['  3,000 円 ', 3000],
    ['1,234,567円', 1234567],
    ['なし', 0],
    ['無', 0],
    ['-', 0],
    ['－', 0],
    ['—', 0],
    ['ー', 0],
    ['0円', 0],
  ])('%s → %d', (input, expected) => {
    expect(parseYen(input)).toBe(expected);
  });

  it.each(['', '   ', null, undefined, '要相談'])('%s → null', (input) => {
    expect(parseYen(input)).toBeNull();
  });
});

describe('parseMonths / isNone', () => {
  it.each([
    ['1ヶ月', 1],
    ['1ヵ月', 1],
    ['1か月', 1],
    ['2カ月', 2],
    ['0.5ヶ月', 0.5],
    ['１ヶ月', 1],
  ])('%s → %d months', (input, expected) => {
    expect(parseMonths(input)).toBe(expected);
  });
  it('returns null without a month marker', () => {
    expect(parseMonths('8.5万円')).toBeNull();
  });
  it('detects "none" notations', () => {
    for (const t of ['なし', '無し', '-', '－', '―', '0円']) expect(isNone(t)).toBe(true);
    for (const t of ['', '1ヶ月', '8.5万円']) expect(isNone(t)).toBe(false);
  });
});

describe('parseFeeAmount', () => {
  it('converts months to yen using the rent', () => {
    expect(parseFeeAmount('1ヶ月', 85000)).toBe(85000);
    expect(parseFeeAmount('2ヶ月', 85000)).toBe(170000);
    expect(parseFeeAmount('0.5ヶ月', 85001)).toBe(42501);
  });
  it('passes yen amounts through', () => {
    expect(parseFeeAmount('8.5万円', 70000)).toBe(85000);
    expect(parseFeeAmount('100,000円', null)).toBe(100000);
  });
  it('treats なし / - as zero', () => {
    expect(parseFeeAmount('なし', 85000)).toBe(0);
    expect(parseFeeAmount('-', null)).toBe(0);
  });
  it('cannot convert months without rent', () => {
    expect(parseFeeAmount('1ヶ月', null)).toBeNull();
    expect(parseFeeAmount('', 85000)).toBeNull();
  });
});

describe('parseWalkMinutes', () => {
  it.each([
    ['徒歩7分', 7],
    ['歩7分', 7],
    ['ＪＲ山手線/渋谷駅 歩12分', 12],
    ['JR山手線/渋谷駅 歩12分 東急東横線/代官山駅 歩8分', 8],
    ['東京メトロ銀座線「表参道」駅 徒歩 5 分', 5],
    ['徒歩約10分', 10],
    ['バス10分 停歩3分', 3],
    ['JR中央線/三鷹駅 バス10分 停歩3分 / JR中央線/吉祥寺駅 歩20分', 20],
  ])('%s → %d', (input, expected) => {
    expect(parseWalkMinutes(input)).toBe(expected);
  });
  it('returns null without walk info', () => {
    expect(parseWalkMinutes('車5分')).toBeNull();
    expect(parseWalkMinutes('')).toBeNull();
  });
});

describe('parseArea', () => {
  it.each([
    ['25.4m²', 25.4],
    ['25.4㎡', 25.4],
    ['25.4m2', 25.4],
    ['２５．４㎡', 25.4],
    ['30.12平米', 30.12],
    ['40平方メートル', 40],
    ['専有面積 22.5 m²', 22.5],
    ['25.4', 25.4],
  ])('%s → %d', (input, expected) => {
    expect(parseArea(input)).toBe(expected);
  });
  it('returns null for non-areas', () => {
    expect(parseArea('-')).toBeNull();
    expect(parseArea('2階')).toBeNull();
  });
});

describe('parseAge', () => {
  const now = new Date(2026, 11, 12); // 2026-12-12
  it.each([
    ['築5年', 5],
    ['築 12 年', 12],
    ['新築', 0],
    ['築1年未満', 0],
    ['2015年3月', 11],
    ['2015年3月築', 11],
    ['2016年12月', 10],
    ['2020年', 6],
  ])('%s → %d', (input, expected) => {
    expect(parseAge(input, now)).toBe(expected);
  });
  it('subtracts a year when the month has not come yet', () => {
    expect(parseAge('2016年12月', new Date(2026, 10, 1))).toBe(9);
  });
  it('returns null when unknown', () => {
    expect(parseAge('', now)).toBeNull();
    expect(parseAge('不明', now)).toBeNull();
  });
});

describe('parseLayout / parseNumber', () => {
  it.each([
    ['1LDK', '1LDK'],
    ['１ＬＤＫ', '1LDK'],
    ['2SLDK', '2SLDK'],
    ['1K / 25.4m²', '1K'],
    ['ワンルーム', '1R'],
    ['3dk', '3DK'],
  ])('%s → %s', (input, expected) => {
    expect(parseLayout(input)).toBe(expected);
  });
  it('parses plain numbers', () => {
    expect(parseNumber('1.1')).toBe(1.1);
    expect(parseNumber('０．５')).toBe(0.5);
    expect(parseNumber('35,000円')).toBe(35000);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });
});

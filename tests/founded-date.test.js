'use strict';
/* 成立時間存完整日期、KEYMAN 不收純數字（版本 711） */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const { Normalize: N } = loadModules(['normalize']);
const Pack = require('../assets/js/pack.js');

test('foundedValue：完整日期留著，只有年份就只有年份', () => {
  assert.equal(N.foundedValue('2025/8/3'), '2025/08/03');
  assert.equal(N.foundedValue('2025-08-13'), '2025/08/13');
  assert.equal(N.foundedValue('2025年8月13日'), '2025/08/13');
  assert.equal(N.foundedValue('2025'), '2025');
  assert.equal(N.foundedValue('2025/13/40'), '2025', '不是日期：只留年份');
  assert.equal(N.foundedValue('1911年0月0日'), ''); assert.equal(N.foundedValue(''), '');
  assert.equal(N.foundedYear('2025/08/13'), 2025); assert.equal(N.foundedYear('2025'), 2025); assert.equal(N.foundedYear(''), null);
});

test('numberOnlyName：年份、統編、民國日期不是人名；有字的、電話留著', () => {
  ['2025', '1000915', '63541', '2', '12345678 87654321'].forEach((x) => assert.equal(N.numberOnlyName(x), true, x));
  ['', '王小明', '財務長分機105', 'Jack', '0900-000-000'].forEach((x) => assert.equal(N.numberOnlyName(x), false, x));
});

const HEAD = ['公司名稱', '統編', '分級', '成立時間', '資本額', '電話', '負責人', 'KEYMAN', '產業別', '下次聯絡日', '最近聯絡日', '訪談內容', '地址', '名單新增日期', '國家'];
const row = (o) => HEAD.map((h) => o[h] || '');
const base = { 公司名稱: '甲有限公司', 統編: '12345678', 分級: 'A', 資本額: '5,000', 電話: '02-0000-0000', 負責人: '王小明', 地址: '新北市新莊區中正路1號', 國家: '台灣' };
const importOne = (o) => N.toRecords([HEAD, row({ ...base, ...o })], 'A.csv').records[0];

test('匯入：KEYMAN 空白不會撿到年份、統編；成立時間不會撿到聯絡日的年份；新舊表頭都認得', () => {
  const a = importOne({ 成立時間: '1000915', 下次聯絡日: '2026/9/1' });
  assert.equal(a.keyman, ''); assert.equal(a.founded, '', '看不懂就空著，等商工登記補');
  const b = importOne({ 成立時間: '2025/8/13', KEYMAN: '陳小姐' });
  assert.equal(b.founded, '2025/08/13'); assert.equal(b.keyman, '陳小姐');
  const old = HEAD.map((h) => (h === '成立時間' ? '成立年' : h));
  assert.equal(N.toRecords([old, row({ ...base, 成立時間: '2025' })], 'A.csv').records[0].founded, '2025');
});

test('整理成一包：完整日期照寫，只有年份的照舊接「年」', () => {
  const f = (founded) => Pack.build({ today: '2026-12-28', company: '甲有限公司', founded, logs: [] });
  assert.match(f('2019/05/06'), /設立：2019\/05\/06（約 7 年）/); assert.match(f('2019'), /設立：2019 年（約 7 年）/);
});

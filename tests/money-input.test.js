'use strict';
/*
 * 金額輸入框（版本 540）：打的時候加千分位，讀的時候拿掉逗號。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const { MoneyInput } = loadModules(['money-input']);

test('fmt 加千分位、去掉前面的 0 與非數字', () => {
  assert.equal(MoneyInput.fmt('50000'), '50,000');
  assert.equal(MoneyInput.fmt(1234567), '1,234,567');
  assert.equal(MoneyInput.fmt('999'), '999');
  assert.equal(MoneyInput.fmt('007000'), '7,000');
  assert.equal(MoneyInput.fmt('5萬0,000元'), '50,000');
  assert.equal(MoneyInput.fmt(''), '');
  assert.equal(MoneyInput.fmt(0), '0');
});

test('num 讀框或字串都拿掉逗號，空的算 0', () => {
  assert.equal(MoneyInput.num({ value: '120,000' }), 120000);
  assert.equal(MoneyInput.num('3,000'), 3000);
  assert.equal(MoneyInput.num({ value: '' }), 0);
  assert.equal(MoneyInput.num(null), 0);
});

test('中文輸入法打出來的全形數字、注音鍵位都換回數字（版本 541）', () => {
  assert.equal(MoneyInput.fmt('１２３４５'), '12,345');
  assert.equal(MoneyInput.fmt('ㄅㄉˇˋㄓˊ˙ㄚㄞㄢ'), '1,234,567,890');
  assert.equal(MoneyInput.num({ value: '５０,０００' }), 50000);
  assert.equal(MoneyInput.num({ value: 'ㄉㄢㄉˊ' }), 2026);
});

test('日期框注音打數字：照瀏覽器一格一格的規則算日期（版本 542）', () => {
  const { DateIme } = loadModules(['date-ime']);
  const typeAll = (st, iso, s) => { for (const d of s) iso = DateIme.typeDigit(st, iso, d, '2026-12-10'); return iso; };
  assert.equal(typeAll({ seg: 0, buf: '' }, '2026-12-10', '20270105'), '2027-01-05');
  assert.equal(typeAll({ seg: 1, buf: '' }, '2026-12-10', '3'), '2026-03-10');   // 月打 2～9 一碼就跳日
  assert.equal(typeAll({ seg: 1, buf: '' }, '2026-12-10', '315'), '2026-03-15');
  assert.equal(typeAll({ seg: 2, buf: '' }, '2026-02-10', '31'), '2026-02-28');   // 超過那個月的天數就用最後一天
  assert.equal(typeAll({ seg: 0, buf: '' }, '', '2027'), '2027-12-10');          // 空的框用今天補月、日
});

test('日期框格子順序照語系：英文是月/日/年（版本 542）', () => {
  const { DateIme } = loadModules(['date-ime']);
  const st = { seg: 0, buf: '' }; let iso = '2026-12-10';
  for (const d of '07012026') iso = DateIme.typeDigit(st, iso, d, '2026-12-10', ['month', 'day', 'year']);
  assert.equal(iso, '2026-07-01');
});

test('小數點以後不要：貼上 30,000.00 是 30,000，不是 3,000,000（版本 611）', () => {
  assert.equal(MoneyInput.fmt('30,000.00'), '30,000');
  assert.equal(MoneyInput.fmt('12.5'), '12');
  assert.equal(MoneyInput.num({ value: '３０，０００．００' }), 30000);
  assert.equal(MoneyInput.num('1,500.'), 1500);
  assert.equal(MoneyInput.fmt('50,000'), '50,000');
});

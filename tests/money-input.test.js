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

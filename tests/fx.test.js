'use strict';
/*
 * 可談外幣（版本 523）：後台判斷哪些董監法人算「台商的境外控股」、網站 fx.js 的籤。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-fx.mjs')).href);
const res = (...foreign) => ({ ok: true, corps: foreign, foreign, haven: foreign });

test('境外地名：中英文都認得，外商不算境外', async () => {
  const { havenOf } = await tool();
  assert.equal(havenOf('薩摩亞商假名控股有限公司'), '薩摩亞');
  assert.equal(havenOf('英屬維京群島商 FAKE HOLDINGS LTD.'), '英屬維京群島');
  assert.equal(havenOf('SEYCHELLES FAKE CORP.'), '塞席爾');
  assert.equal(havenOf('日商假名株式會社'), '');
  assert.equal(havenOf('香港商假名有限公司'), '');
});

test('可談外幣：只有境外法人的台商才算；外商、上市櫃、開曼百慕達、台灣開頭的不算', async () => {
  const { fxOf } = await tool();
  assert.equal(fxOf(res('薩摩亞商假名控股有限公司'), '甲乙貿易股份有限公司', false), '薩摩亞');
  assert.equal(fxOf(res('塞席爾商假名有限公司', '英屬維京群島商 FAKE LTD.'), '甲乙電子有限公司', false), '塞席爾');
  assert.equal(fxOf(res('英屬維京群島商假名有限公司', '日商假名株式會社'), '甲乙汽車股份有限公司', false), '', '還有日商＝外商子公司');
  assert.equal(fxOf(res('新加坡商假名有限公司'), '甲乙股份有限公司', false), '', '只有新加坡商不算');
  assert.equal(fxOf(res('英屬蓋曼群島商假名有限公司'), '甲乙股份有限公司', false), '', '只有開曼＝集團控股');
  assert.equal(fxOf(res('百慕達商假名公司', '薩摩亞商假名有限公司'), '甲乙股份有限公司', false), '薩摩亞');
  assert.equal(fxOf(res('薩摩亞商假名控股有限公司'), '台灣甲乙股份有限公司', false), '', '台灣開頭＝外商在台子公司');
  assert.equal(fxOf(res('薩摩亞商假名控股有限公司'), '甲乙股份有限公司', true), '', '上市櫃或關係企業');
  assert.equal(fxOf(res(), '甲乙股份有限公司', false), '');
  assert.equal(fxOf({ ok: false }, '甲乙股份有限公司', false), '');
});

test('成立年：民國、西元都換成西元', async () => {
  const { yearOf } = await tool();
  assert.equal(yearOf('110/03/04'), 2021);
  assert.equal(yearOf('2019/1/2'), 2019);
  assert.equal(yearOf(''), 0);
});

test('網站：統編對得上才標「可談外幣（某某商）」', () => {
  const w = loadModules(['fx']);
  const F = w.Fx;
  assert.deepEqual(F.labelsOf('11111111'), []);   // 還沒載
  F._set({ fx: { 11111111: '薩摩亞', 22222222: '英屬維京群島' }, counts: { fx: 2 } });
  assert.deepEqual(F.labelsOf('11111111'), ['可談外幣（薩摩亞商）']);
  assert.deepEqual(F.labelsOf('2222-2222'), ['可談外幣（英屬維京群島商）']);
  assert.deepEqual(F.labelsOf('33333333'), []);
  assert.equal(F.havenOf('abc'), '');
});

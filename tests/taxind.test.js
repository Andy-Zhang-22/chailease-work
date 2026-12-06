'use strict';
/*
 * 稅籍行業（版本 491）：抓資料腳本挑統編、挑稅籍列、組輸出，跟網站的 taxind.js 查詢。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-taxind.mjs')).href);

test('名單 CSV：統編、統一編號、客戶統編三種欄名都抓，只留 8 碼', async () => {
  const { taxIdsOfCsv } = await tool();
  assert.deepEqual([...taxIdsOfCsv('﻿統編,名稱\n11111111,甲\n123,乙\n')], ['11111111']);
  assert.deepEqual([...taxIdsOfCsv('統一編號,公司名稱\n22222222,丙\n')], ['22222222']);
  assert.deepEqual([...taxIdsOfCsv('案件類別,客戶統編,金主統編\n設定,33333333,44444444\n')], ['33333333']);
  assert.equal(taxIdsOfCsv('名稱,地址\n甲,臺北市\n').size, 0);
});

test('稅籍列：要在名單裡、登記在北北桃、有行業代號', async () => {
  const { pickRow } = await tool();
  const want = new Set(['11111111', '22222222', '33333333']);
  const row = (addr, tax, code, name) => [addr, tax, '', '假公司', '1000000', '1100101', '有限公司', 'Y', code, name];
  assert.deepEqual(pickRow(row('新北市新莊區假路1號', '11111111', '434011', '室內裝潢工程'), want), { taxId: '11111111', code: '434011', name: '室內裝潢工程' });
  assert.deepEqual(pickRow(row('台北市大安區假路2號', '22222222', '464211', '電子器材、電子設備批發'), want).code, '464211');
  assert.equal(pickRow(row('新竹市東區假路3號', '33333333', '269999', '其他電子零組件製造'), want), null);   // 北北桃以外
  assert.equal(pickRow(row('桃園市中壢區假路4號', '44444444', '269999', '其他電子零組件製造'), want), null);   // 不在名單
  assert.equal(pickRow(row('桃園市中壢區假路5號', '33333333', '', ''), want), null);   // 沒行業
});

test('輸出：統編 → 代號、代號 → 名稱，同一統編只留第一筆', async () => {
  const { buildIndex } = await tool();
  const idx = buildIndex([
    { taxId: '11111111', code: '434011', name: '室內裝潢工程' },
    { taxId: '11111111', code: '561115', name: '餐廳' },
    { taxId: '22222222', code: '434011', name: '室內裝潢工程' },
  ], { fileDate: '1151201', now: new Date('2026-12-06T00:00:00Z') });
  assert.deepEqual(idx.by, { 11111111: '434011', 22222222: '434011' });
  assert.deepEqual(idx.names, { 434011: '室內裝潢工程' });
  assert.equal(idx.total, 2);
  assert.equal(idx.fileDate, '1151201');
});

test('網站查詢：統編 → 代號 → 名稱，查不到回空字串', () => {
  const w = loadModules(['taxind']);
  w.TaxInd._set({ names: { 434011: '室內裝潢工程' }, by: { 11111111: '434011' } });
  assert.equal(w.TaxInd.codeOf('1111-1111'), '434011');
  assert.equal(w.TaxInd.nameOf('434011'), '室內裝潢工程');
  assert.equal(w.TaxInd.codeOf('99999999'), '');
  assert.equal(w.TaxInd.codeOf(''), '');
});

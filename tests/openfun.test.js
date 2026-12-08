'use strict';
/*
 * 歐噴其他資料與公司變更歷程（版本 536）：後台的判斷規則、網站 openfun.js 的籤。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const ofTool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-openfun.mjs')).href);
const chTool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-changes.mjs')).href);
const sec = (iso) => Date.parse(iso) / 1000;

test('勞動違規：只收勞基法第 22／23 條、有統編的', async () => {
  const { wageOf } = await ofTool();
  const r = (o) => ({ '事業單位名稱(負責人)自然人姓名.統一編號': '88000001', 違反法規條款: '勞動基準法第22條第2項', 處分日期: '2026-10-05', ...o });
  assert.deepEqual(wageOf(r()), { tax: '88000001', d: '2026-10-05' });
  assert.deepEqual(wageOf(r({ 違反法規條款: '勞動基準法第24條;勞動基準法第23條第1項' })), { tax: '88000001', d: '2026-10-05' });
  assert.equal(wageOf(r({ 違反法規條款: '勞動基準法第32條第1項' })), null, '加班時數不算欠薪');
  assert.equal(wageOf(r({ 違反法規條款: '勞動基準法第 2 條' })), null);
  assert.equal(wageOf(r({ '事業單位名稱(負責人)自然人姓名.統一編號': null })), null, '沒統編');
});

test('日期：西元、民國都換成 YYYY-MM-DD；同一家記最近一次與次數', async () => {
  const { isoOf, addHit } = await ofTool();
  assert.equal(isoOf('2026-12-01T00:00:00'), '2026-12-01');
  assert.equal(isoOf('115/3/4'), '2026-03-04');
  assert.equal(isoOf('不明'), '');
  const m = {};
  addHit(m, '88000001', '2026-01-01'); addHit(m, '88000001', '2026-05-01'); addHit(m, '88000001', '2025-01-01');
  assert.deepEqual(m['88000001'], { d: '2026-05-01', n: 3 });
});

test('變更歷程：近兩年增資幾次（同月算一次）、一年內遷址、一年內換董監（只看人名）', async () => {
  const { changesOf } = await chTool();
  const now = Date.parse('2026-12-08T00:00:00Z');
  const logs = {
    '實收資本額(元)': [
      { db_updated_at: sec('2026-03-10'), old_value: '10,000,000', new_value: '20,000,000' },
      { db_updated_at: sec('2025-06-01'), old_value: '5,000,000', new_value: '10,000,000' },
      { db_updated_at: sec('2023-01-01'), old_value: '1,000,000', new_value: '5,000,000' },   // 超過兩年
      { db_updated_at: sec('2026-08-01'), old_value: '20,000,000', new_value: '15,000,000' },   // 減資不算
    ],
    '資本總額(元)': [{ db_updated_at: sec('2026-03-12'), old_value: '10,000,000', new_value: '30,000,000' }],   // 跟實收同月
    公司所在地: [{ db_updated_at: sec('2026-09-20'), old_value: '新北市新莊區假路1號', new_value: '新北市五股區假路2號' }],
    董監事名單: [
      { db_updated_at: sec('2026-11-01'), old_value: [{ 姓名: '甲' }, { 姓名: '乙' }], new_value: [{ 姓名: '甲' }, { 姓名: '丙' }] },
    ],
  };
  assert.deepEqual(changesOf(logs, now), { up: 2, upAt: '2026-03', move: '2026-09', board: '2026-11' });
  // 董監只換持股、人沒變的不算；第一次登記（舊值空）的遷址不算
  const quiet = {
    董監事名單: [{ db_updated_at: sec('2026-11-01'), old_value: [{ 姓名: '甲', 出資額: 1 }], new_value: [{ 姓名: '甲', 出資額: 2 }] }],
    公司所在地: [{ db_updated_at: sec('2026-09-20'), old_value: '', new_value: '新北市五股區假路2號' }],
  };
  assert.equal(changesOf(quiet, now), null);
  assert.equal(changesOf(null, now), null);
});

test('網站的籤：⚠ 開頭的剔除類、其他是籤；臺北新北那份已標欠薪的不重複', () => {
  const { OpenFun, Exclusion } = loadModules(['exclusion', 'openfun']);
  OpenFun._set({
    wage: { 88000001: { d: '2026-10-05', n: 1 }, 88000009: { d: '2026-10-05', n: 1 } },
    arrears: { 88000002: { y: 2026 } },
    court: { 88000003: { d: '2026-11-01' } },
    fsc: {},
    presale: { 88000004: { d: '2026-09-01', name: '假名建案' } },
    grants: { 88000005: { y: 115, item: '參展補助', city: '新北市' } },
  }, { ch: { 88000006: { up: 2, upAt: '2026-03', move: '2026-09', board: '2026-11' } } });
  Exclusion._set({ wage: { 88000009: { d: '2026-10-05', n: 1, city: '新北市' } } });
  assert.deepEqual(OpenFun.labelsOf('88000001'), ['⚠ 欠薪（違反勞基法 2026/10）']);
  assert.deepEqual(OpenFun.labelsOf('88000009'), [], '臺北新北那份已標');
  assert.deepEqual(OpenFun.labelsOf('88000002'), ['⚠ 重大欠稅']);
  assert.deepEqual(OpenFun.labelsOf('88000003'), ['⚠ 破產／清算（2026/11）']);
  assert.deepEqual(OpenFun.labelsOf('88000004'), ['剛推預售屋（假名建案 2026/9）']);
  assert.deepEqual(OpenFun.labelsOf('88000005'), ['縣市補助（參展補助 115 年）']);
  assert.deepEqual(OpenFun.labelsOf('88000006'), ['近兩年增資（2 次，最近 2026/3）', '剛遷址（2026/9）', '剛換董監（2026/11）']);
  assert.deepEqual(OpenFun.labelsOf('88000007'), []);
  assert.deepEqual(OpenFun.eventsOf('88000006').map((x) => x.label), ['增資', '遷址']);
});

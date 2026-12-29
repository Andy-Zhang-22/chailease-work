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
  // 版本 563：最近一次增資從多少到多少也記（實收資本額優先）
  assert.deepEqual(changesOf(logs, now), { up: 2, upAt: '2026-03', cap: [10000000, 20000000], capAt: '2026-03', move: '2026-09', board: '2026-11' });
  assert.deepEqual(changesOf({ '資本總額(元)': [{ db_updated_at: sec('2026-05-02'), old_value: '8,000,000', new_value: '12,000,000' }] }, now), { up: 1, upAt: '2026-05', cap: [8000000, 12000000], capAt: '2026-05' });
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

// 版本 563：營造廠可能升等（名稱有「營造」、近兩年增資跨過甲等 22,500 仟／乙等 12,000 仟的門檻）
test('營造廠可能升等：跨過甲等、乙等門檻才標；補足修法差額、不是營造廠、沒跨過的不標', () => {
  const { OpenFun } = loadModules(['exclusion', 'openfun']);
  OpenFun._set(null, { ch: {
    88000001: { up: 1, upAt: '2026-09', cap: [12000000, 22500000], capAt: '2026-09' },   // 乙 → 甲
    88000002: { up: 1, upAt: '2026-05', cap: [5000000, 12000000], capAt: '2026-05' },    // 丙 → 乙
    88000003: { up: 1, upAt: '2026-05', cap: [10000000, 12000000], capAt: '2026-05' },   // 補足差額（本來就是乙等）
    88000004: { up: 1, upAt: '2026-05', cap: [30000000, 50000000], capAt: '2026-05' },   // 本來就超過甲等
    88000005: { up: 1, upAt: '2026-05', cap: [12000000, 22500000], capAt: '2026-05' },   // 不是營造廠
    88000006: { up: 1, upAt: '2026-05' },                                               // 舊資料沒有金額
  } });
  assert.deepEqual(OpenFun.gradeLabelsOf('88000001', '假甲營造股份有限公司'), ['營造廠可能升等（增資到甲等門檻・2026/9・12,000 → 22,500 仟）']);
  assert.deepEqual(OpenFun.gradeLabelsOf('88000002', '假乙營造有限公司'), ['營造廠可能升等（增資到乙等門檻・2026/5・5,000 → 12,000 仟）']);
  assert.deepEqual(OpenFun.gradeLabelsOf('88000003', '假丙營造有限公司'), []);
  assert.deepEqual(OpenFun.gradeLabelsOf('88000004', '假丁營造有限公司'), []);
  assert.deepEqual(OpenFun.gradeLabelsOf('88000005', '假戊科技有限公司'), []);
  assert.deepEqual(OpenFun.gradeLabelsOf('88000006', '假己營造有限公司'), []);
  // 合併頁的籤：有給名稱才多這一顆，沒給名稱跟以前一樣
  assert.deepEqual(OpenFun.labelsOf('88000001', '假甲營造股份有限公司'), ['近兩年增資（1 次，最近 2026/9）', '營造廠可能升等（增資到甲等門檻・2026/9・12,000 → 22,500 仟）']);
  assert.deepEqual(OpenFun.labelsOf('88000001'), ['近兩年增資（1 次，最近 2026/9）']);
});

// 版本 663：有營造牌＝商工登記的所營事業有 E101011 綜合營造業（甲、乙、丙等）；專業營造業、土木包工業、名稱有營造的不算
test('有營造牌：所營事業有綜合營造業才算；後台記在 bd，網站用統編查', async () => {
  const { isBuilder } = await chTool();
  assert.equal(isBuilder({ 所營事業資料: [['E101011', '綜合營造業'], ['F111090', '建材批發業']] }), true);
  assert.equal(isBuilder({ 所營事業資料: 'E101011 綜合營造業；F111090 建材批發業' }), true, '字串也收');
  assert.equal(isBuilder({ 所營事業資料: [['E102011', '土木包工業'], ['E103011', '鋼構工程專業營造業']] }), false, '土木包工業、專業營造業不算');
  assert.equal(isBuilder({ 公司名稱: '假甲營造有限公司', 所營事業資料: [['E801010', '室內裝潢業']] }), false, '只有名稱像營造廠的不算');
  assert.equal(isBuilder({ 所營事業資料: [['EE1010110', '別的代碼']] }), false, '代碼要整段一樣');
  assert.equal(isBuilder({}), false);
  assert.equal(isBuilder(null), false);
  const { OpenFun } = loadModules(['exclusion', 'openfun']);
  OpenFun._set(null, { ch: {}, bd: { 88000001: 1 } });
  assert.equal(OpenFun.builderOf('88000001'), true);
  assert.equal(OpenFun.builderOf('88000002'), false);
  assert.equal(OpenFun.builderOf(''), false);
  assert.deepEqual(OpenFun.labelsOf('88000001', '假甲營造有限公司'), [], '不是籤：不進訊號');
  OpenFun._set(null, { ch: {} });
  assert.equal(OpenFun.builderOf('88000001'), false, '舊資料沒有 bd 也不會壞');
});

// 版本 667：g0v 限流後一次查不完——還沒看過營造牌的（上次查的日期早於 BD_SINCE）也算要重查，下次接著查
test('要不要重查：沒查過、超過 30 天、還沒看過營造牌的都要；看過且 30 天內的不用', async () => {
  const { isStale, BD_SINCE } = await chTool();
  const now = Date.parse('2026-12-26T00:00:00Z');
  assert.equal(BD_SINCE, '2026-12-25');
  assert.equal(isStale(undefined, now), true, '沒查過');
  assert.equal(isStale('2026-12-17', now), true, '30 天內查過，但那時還沒看營造牌');
  assert.equal(isStale('2026-12-25', now), false, '看過營造牌、30 天內');
  assert.equal(isStale('2026-12-25', Date.parse('2027-01-26T00:00:00Z')), true, '超過 30 天');
});

test('版本 744：從有變成 0、少掉一半以上就沿用上次；正常增減照收', async () => {
  const { shrunk } = await import('../tools/fetch-openfun.mjs');
  const m = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i), 1]));
  assert.ok(shrunk(m(0), m(5)));
  assert.ok(shrunk(m(40), m(100)));
  assert.equal(shrunk(m(60), m(100)), '');
  assert.equal(shrunk(m(3), m(8)), '', '本來就很少的，減少不算壞');
  assert.equal(shrunk(m(0), {}), '');
  assert.equal(shrunk(m(5), undefined), '');
});

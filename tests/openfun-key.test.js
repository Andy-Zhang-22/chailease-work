'use strict';
/* 版本 714：先用歐噴的金鑰查公司資料（tools/openfun-key.mjs），以及後台商工登記「先歐噴、再跟官方核對」的判斷。全部假資料，不連網。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadModules, ROOT } = require('./load');
const tool = (f) => import(path.join(ROOT, 'tools', f));
const URL1 = 'https://company.g0v.ronny.tw/api/show/00000000';
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const FAST = { keyGap: 0, anonGap: 0, backoff: 0 };

test('有金鑰就帶；別的網站不帶；額度用完那一次就換匿名、之後都不再帶', async () => {
  const { openfunFetch } = await tool('openfun-key.mjs');
  const seen = []; let quota = false;
  const f = openfunFetch(async (url, init) => { const k = (init && init.headers && init.headers.Authorization) || ''; seen.push([new URL(url).host.split('.')[0], k]); return k && quota ? json({ error: 'record_quota_exceeded' }, 429) : json({ ok: 1 }); }, { token: 'fake', ...FAST });
  assert.equal((await f(URL1)).status, 200);
  await f('https://data.gcis.nat.gov.tw/x');
  assert.deepEqual(seen, [['company', 'Bearer fake'], ['data', '']]);
  quota = true; seen.length = 0;
  assert.equal((await f(URL1)).status, 200, '同一次查詢自動換匿名');
  assert.equal(f.keyOk(), false);
  await f(URL1);
  assert.deepEqual(seen.map((x) => x[1]), ['Bearer fake', '', ''], '額度用完後不再帶金鑰');
  assert.match(f.note(), /額度用完/); assert.doesNotMatch(f.note(), /fake/, '說明裡沒有金鑰');
});

test('帶金鑰的次數有上限；沒有金鑰直接匿名；匿名一直被擋就不再打', async () => {
  const { openfunFetch } = await tool('openfun-key.mjs');
  let keyed = 0;
  const f = openfunFetch(async (u, i) => { if (i.headers && i.headers.Authorization) keyed += 1; return json({}); }, { token: 'fake', maxWithKey: 2, ...FAST });
  for (let i = 0; i < 5; i += 1) await f(URL1);
  assert.equal(keyed, 2);
  let calls = 0;
  const g = openfunFetch(async () => { calls += 1; return json({}, 429); }, { token: '', ...FAST });
  for (let i = 0; i < 3; i += 1) assert.equal((await g(URL1)).status, 429);
  assert.equal(g.dead(), true); const before = calls;
  assert.equal((await g(URL1)).status, 429); assert.equal(calls, before, '不再真的送出去');
});

test('一次查一批：50 家一批、去重複、只收 8 碼；一批失敗不影響別批', async () => {
  const { openfunFetch, openfunBulk } = await tool('openfun-key.mjs');
  const ids = Array.from({ length: 120 }, (_, i) => String(30000000 + i)); const sizes = [];
  const f = openfunFetch(async (url) => { const list = new URL(url).searchParams.get('ids').split(';'); sizes.push(list.length); if (sizes.length === 2) return json({}, 500); return json(Object.fromEntries(list.map((t) => [t, { 公司名稱: '假' }]))); }, { token: 'fake', ...FAST });
  const m = await openfunBulk(f, [...ids, ids[0], '', '123']);
  assert.deepEqual(sizes, [50, 50, 20]); assert.equal(m.size, 70);
});

test('歐噴的結果能不能直接用：只補空白的可以；有變更、比名單舊、停業解散、欄位不齊都要再問官方', async () => {
  const { judgeOpenfun } = await tool('registry-drive.mjs');
  const { Registry } = loadModules(['registry']);
  const day = (year, month, d) => ({ year, month, day: d });
  const raw = (o) => Registry.mapRow({ 公司名稱: '甲有限公司', '資本總額(元)': '10,000,000', 代表人姓名: '王小明', 公司所在地: '新北市新莊區假想路1號', 登記現況: '核准設立', 核准設立日期: day(2020, 3, 5), 最後核准變更日期: day(2026, 5, 1), ...o });
  const view = { company: '甲有限公司', capital: '10,000', owner: '王小明', address: '新北市新莊區假想路1號', founded: '2020', regChanged: '2026/05/01' };
  let j = judgeOpenfun(view, raw({}));
  assert.equal(j.sure, true); assert.deepEqual(j.changes, { founded: { from: '2020', to: '2020/03/05' } });
  j = judgeOpenfun({ ...view, owner: '' }, raw({})); assert.equal(j.sure, true); assert.equal(j.changes.owner.to, '王小明', '空白的補上');
  j = judgeOpenfun({ ...view, owner: '李大華' }, raw({})); assert.equal(j.sure, false); assert.equal(j.changes.owner, undefined, '跟名單不一樣：不直接改，問官方');
  assert.equal(judgeOpenfun({ ...view, regChanged: '2026/11/01' }, raw({})).sure, false, '比名單舊');
  j = judgeOpenfun(view, raw({ 最後核准變更日期: day(0, 0, 0) })); assert.equal(j.sure, false); assert.equal(j.changes.regChanged, undefined, '沒有日期的不蓋掉名單上的日期');
  assert.equal(judgeOpenfun({ ...view, regChanged: '' }, raw({ 最後核准變更日期: day(0, 0, 0) })).sure, true, '兩邊都沒有變更日期');
  assert.equal(judgeOpenfun(view, raw({ 登記現況: '解散' })).sure, false, '登記現況讀得到，解散的要問官方');
  assert.equal(judgeOpenfun(view, raw({ 代表人姓名: '' })).sure, false, '欄位不齊');
});

test('輪流核對：每天往後挪、每一家都輪得到；一直是空的問法 15 次後不再真的問', async () => {
  const { rotate, skipEmpty } = await tool('registry-drive.mjs');
  const list = ['c', 'a', 'd', 'b'].map((id) => ({ id }));
  assert.equal(rotate(list, 0, 3).map((x) => x.id).join(''), 'abcd');
  assert.equal(rotate(list, 1, 3).map((x) => x.id).join(''), 'dabc');
  assert.deepEqual(rotate([], 1, 3), []);
  let calls = 0; const base = 'https://data.gcis.nat.gov.tw/od/data/api/';
  const f = skipEmpty(async (u) => { calls += 1; return new Response(/BBB/.test(u) ? '[{}]' : '', { headers: { 'content-type': 'application/json' } }); });
  const q = (set, n) => f(`${base}${set}?$format=json&$filter=${encodeURIComponent(`Business_Accounting_NO eq ${30000000 + n}`)}&$skip=0`);
  for (let i = 0; i < 20; i += 1) { assert.equal((await q('AAA', i)).status, 200); assert.equal(await (await q('BBB', i)).text(), '[{}]'); }
  assert.equal(calls, 35, '空的那種停在 15 次，有資料的照問');
});

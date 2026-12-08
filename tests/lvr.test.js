'use strict';
/*
 * 剛買廠房（tools/lvr.mjs）：實價登錄門牌 × 工廠登記地址，比到同一戶。地址、公司都是假的。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'lvr.mjs')).href);

test('門牌：全形、國字段號、里鄰、括號樓層都拆成同一把鑰匙', async () => {
  const L = await tool();
  const k = (a) => (L.addrKey(a) || {}).key;
  assert.equal(k('新北市新莊區甲乙里甲乙路165巷31號(1樓)'), '新莊區|甲乙路165巷|31');
  assert.equal(k('新北市新莊區甲乙路１６５巷３１號一樓'), '新莊區|甲乙路165巷|31');
  assert.equal(k('臺北市內湖區丙里丙丁路三二一巷十弄二十一號三樓'), k('臺北市內湖區丙丁路３２１巷１０弄２１號三樓'));
  assert.equal(k('臺北市內湖區丙里丙丁二路一０七號三樓'), '內湖區|丙丁二路|107');
  assert.equal(k('新北市樹林區戊己路二段１５１巷１２之３號四樓'), '樹林區|戊己路2段151巷|12-3');
  assert.equal(k('新北市五股區五股工業區庚辛路23號'), k('新北市五股區庚辛路23號'), '工業區名稱有寫沒寫都一樣');
  assert.equal(L.addrKey('工建段196地號'), null, '只有地號的對不到');
});

test('樓層：同一戶才算；同棟別層、同層別戶不算；透天對 1 樓或沒寫樓層', async () => {
  const L = await tool();
  assert.equal(L.sameUnit('新北市汐止區甲路一段２３５號八樓之２', '新北市汐止區乙里甲路1段235號8樓之2'), true);
  assert.equal(L.sameUnit('新北市汐止區甲路一段２３５號九樓之５', '新北市汐止區乙里甲路1段235號8樓之2'), false, '同棟別層');
  assert.equal(L.sameUnit('新北市汐止區甲路一段２３５號八樓之１', '新北市汐止區乙里甲路1段235號8樓之2'), false, '同層別戶');
  assert.equal(L.sameUnit('新北市中和區甲路８８０號十樓之二', '新北市中和區乙里甲路880號10樓之1、10樓之2'), true, '工廠登記好幾戶，對到其中一戶');
  assert.equal(L.sameUnit('新北市八里區甲街２８號', '新北市八里區乙里甲街28號'), true, '透天');
  assert.equal(L.sameUnit('新北市三重區甲路２段１０７號', '新北市三重區乙里甲路2段107號(1樓)'), true);
  assert.equal(L.sameUnit('新北市三重區甲路２段１０７號', '新北市三重區乙里甲路2段107號5樓'), false);
});

test('比對：同一戶、工廠在成交後 0～36 個月內登記才算；一家留最近成交的那筆', async () => {
  const L = await tool();
  const table = [
    ['鄉鎮市區', '交易標的', '土地位置建物門牌', '交易年月日', '建物型態', '主要用途', '總價元', '備註', 'x', 'y'],
    ['The villages and towns urban district', 'transaction sign', 'land sector position building sector house number plate', '', '', '', '', '', '', ''],
    ['汐止區', '房地(土地+建物)', '新北市汐止區甲路一段２３５號八樓之２', '1140825', '住宅大樓(11層含以上有電梯)', '工業用', '36720000', '', '', ''],
    ['汐止區', '房地(土地+建物)', '新北市汐止區甲路一段２３５號九樓之５', '1140815', '住宅大樓(11層含以上有電梯)', '工業用', '258940000', '', '', ''],
    ['汐止區', '房地(土地+建物)', '新北市汐止區甲路一段２３５號八樓之２', '1120101', '住宅大樓(11層含以上有電梯)', '工業用', '20000000', '', '', ''],
    ['新莊區', '房地(土地+建物)', '新北市新莊區丙路１號三樓', '1140101', '華廈(10層含以下有電梯)', '住家用', '15000000', '', '', ''],
  ];
  const deals = L.dealsOf(table, '新北市');
  assert.equal(deals.length, 3, '英文表頭、住家用的不算');
  assert.equal(deals[0].ym, '202508');
  const factories = [
    { taxId: '11111111', address: '新北市汐止區乙里甲路1段235號8樓之2', ym: '202602' },
    { taxId: '22222222', address: '新北市汐止區乙里甲路1段235號8樓之2', ym: '202201' },   // 兩筆成交前就登記
    { taxId: '33333333', address: '新北市新莊區丙路1號3樓', ym: '202603' },               // 住家用的交易
  ];
  const m = L.matchBought(deals, factories, { maxGap: 36 });
  assert.deepEqual([...m.keys()], ['11111111']);
  assert.equal(m.get('11111111').ym, '202508', '留最近成交');
  assert.equal(m.get('11111111').price, 36720000);
  assert.equal(L.matchBought(deals, [{ taxId: '11111111', address: '新北市汐止區甲路1段235號8樓之2', ym: '202912' }], { maxGap: 36 }).size, 0, '超過 36 個月');
  assert.deepEqual(L.recentSeasons(3, new Date(2026, 0, 5)), ['115S1', '114S4', '114S3']);
});

test('剛租廠房（版本 490）：租賃檔只留廠房／廠辦，月租放 price，跟工廠比同一戶、起租後 12 個月內登記', async () => {
  const L = await tool();
  const head = ['鄉鎮市區', '交易標的', '土地位置建物門牌', '租賃年月日', '建物型態', '主要用途', '總額元', '備註', 'x', 'y'];
  const t = [head, ['The villages', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'],
    ['新莊區', '房地(土地+建物)', '新北市新莊區甲路１００號三樓', '1150301', '廠辦', '工業用', '120000', '', '', ''],
    ['新莊區', '建物', '新北市新莊區甲路１００號五樓', '1150301', '住宅大樓(11層含以上有電梯)', '住家用', '30000', '', '', '']];
  const r = L.rentalsOf(t, '新北市');
  assert.equal(r.length, 1); assert.equal(r[0].price, 120000); assert.equal(r[0].ym, '202603');
  assert.throws(() => L.rentalsOf([['土地位置建物門牌']], '新北市'), /表頭少了/);
  const fac = [{ taxId: '11111111', address: '新北市新莊區乙里甲路100號3樓', ym: '202606' }, { taxId: '22222223', address: '新北市新莊區甲路100號3樓', ym: '202511' }];
  const m = L.matchBought(r, fac, { maxGap: 12 });
  assert.deepEqual([...m.keys()], ['11111111'], '起租前就登記的不算');
});

test('每 10 天的當期檔（版本 521）：季檔之後的發布日、用編號去重', async () => {
  const L = await tool();
  // 最新季檔 115S3（7～9 月）→ 10/1 起每月 1、11、21 日，到今天為止
  assert.deepEqual(L.releasesAfter('115S3', new Date(2026, 11, 8)), ['20261001', '20261011', '20261021', '20261101', '20261111', '20261121', '20261201']);
  assert.deepEqual(L.releasesAfter('115S4', new Date(2027, 0, 11)), ['20270101', '20270111']);
  assert.deepEqual(L.releasesAfter('', new Date(2026, 11, 8)), []);
  const seen = new Set();
  const t1 = [['編號', '交易年月日'], ['serial', 'date'], ['RPA1', '1151001'], ['RPA2', '1151002']];
  const t2 = [['編號', '交易年月日'], ['serial', 'date'], ['RPA2', '1151002'], ['RPA3', '1151003']];
  assert.equal(L.freshRows(t1, seen).length, 4);
  assert.deepEqual(L.freshRows(t2, seen).slice(2).map((r) => r[0]), ['RPA3']);
  const noId = [['交易年月日'], ['date'], ['1151001']];
  assert.equal(L.freshRows(noId, seen), noId);
});

test('抓季檔＋當期檔：沒發布的（回 HTML 頁）跳過，從最新那季之後接當期檔', async () => {
  const L = await tool();
  const zip = Buffer.concat([Buffer.from('PK'), Buffer.alloc(2000)]);
  const html = Buffer.from('<table>系統訊息</table>');
  const asked = [];
  const get = async (url) => {
    asked.push(url);
    const ok = /season=115S[23]/.test(url) || /fileName=2026(1001|1011|1021|1101|1111|1121)$/.test(url) || /Download\?type=zip/.test(url);
    return { ok: true, status: 200, arrayBuffer: async () => (ok ? zip : html) };
  };
  const logs = [];
  const got = await L.fetchLvrZips({ seasons: 3, now: new Date(2026, 11, 8), get, log: (m) => logs.push(m) });
  assert.deepEqual(got.map((x) => x.label), ['115S3', '115S2', '20261001 那期', '20261011 那期', '20261021 那期', '20261101 那期', '20261111 那期', '20261121 那期', '最新一期']);
  assert.equal(got[0].season, '115S3'); assert.equal(got[2].season, '');
  assert.ok(logs.some((m) => /115S4/.test(m) && /跳過/.test(m)));
  assert.ok(logs.some((m) => /20261201 那期/.test(m) && /還沒發布/.test(m)));
  // 一包都抓不到 → 空的，不去抓當期檔
  asked.length = 0;
  const none = await L.fetchLvrZips({ seasons: 2, now: new Date(2026, 11, 8), get: async (u) => { asked.push(u); return { ok: false, status: 503, arrayBuffer: async () => html }; }, log: () => {} });
  assert.deepEqual(none, []); assert.equal(asked.length, 2);
});

'use strict';
/*
 * 剛搬進新租辦公室（tools/office-move.mjs，版本 502）：實價登錄租賃 × 稅籍地址 × 遷址紀錄。地址、公司都是假的。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'office-move.mjs')).href);

test('租賃檔只留辦公室／商業用（住家、工廠不要），坪數換算、北北桃才有鑰匙', async () => {
  const O = await tool();
  const head = ['鄉鎮市區', '交易標的', '土地位置建物門牌', '租賃年月日', '建物型態', '主要用途', '建物總面積平方公尺', '總額元', 'x', 'y'];
  const t = [head, ['The villages', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'],
    ['中山區', '建物', '臺北市中山區甲路一段１００號八樓', '1150301', '辦公商業大樓', '一般事務所', '330.579', '150000', '', ''],
    ['中山區', '建物', '臺北市中山區甲路一段１００號九樓', '1150301', '住宅大樓(11層含以上有電梯)', '住家用', '100', '30000', '', ''],
    ['新莊區', '建物', '新北市新莊區乙路１號', '1150301', '工廠', '工業用', '500', '90000', '', '']];
  const r = O.officeLeasesOf(t, '臺北市');
  assert.equal(r.length, 1);
  assert.equal(r[0].ym, '202603'); assert.equal(r[0].rent, 150000); assert.equal(Math.round(r[0].area), 100);
  assert.equal(r[0].k, '臺北市|中山區|甲路1段|100');
  assert.equal(O.unitKey('桃園市中壢區丙路２０號３樓'), '桃園市|中壢區|丙路|20');
  assert.equal(O.unitKey('臺中市西區丁路1號'), '', '北北桃以外沒有鑰匙');
});

test('遷址紀錄：只收公司所在地／遷址／遷入，moves.csv 讀寫一致', async () => {
  const O = await tool();
  const tb = [['統一編號', '公司名稱', '核准變更日期', '案由或變更事項'], ['11111111', '甲公司', '115/05/26', '公司所在地'], ['22222223', '乙公司', '115/05/27', '增資'], ['33333333', '丙公司', '115/06/02', '申登機關變更（遷入，含卷）']];
  assert.deepEqual(O.movesOfChangeCsv(tb), [['11111111', '202605'], ['33333333', '202606']]);
  const m = new Map([['11111111', new Set(['202605', '202401'])]]);
  assert.deepEqual(O.readMovesCsv(O.movesCsvOf(m)), m);
});

test('比對：同一戶、起租前 3～後 6 個月有遷址才算；一戶 3 家以上（商務中心）不算；分公司不看', async () => {
  const O = await tool();
  const lease = (loc, ym) => ({ addr: loc, ym, rent: 120000, area: 80, k: O.unitKey(loc) });
  const leases = [lease('臺北市中山區甲路一段１００號八樓', '202603'), lease('新北市板橋區乙路２號五樓', '202603')];
  const moves = new Map([['11111111', new Set(['202604'])], ['22222223', new Set(['202401'])], ['44444444', new Set(['202603'])], ['55555555', new Set(['202603'])], ['66666666', new Set(['202603'])]]);
  const row = (addr, id, head = '') => [addr, id, head, `${id}公司`, '10000000', '1100101', '有限公司', 'Y', '4641', '批發', '', '', '', '', '', ''];
  const mm = O.moveMatcher(leases, moves);
  mm.see(row('臺北市中山區甲路1段100號8樓', '11111111'));   // 起租後 1 個月遷址 → 算
  mm.see(row('臺北市中山區甲路1段100號8樓', '22222223'));   // 兩年前遷的 → 續租，不算
  mm.see(row('臺北市中山區甲路1段100號9樓', '77777777'));   // 同棟別層
  mm.see(row('臺北市中山區甲路1段100號8樓', '88888888', '99999999'));   // 分公司
  ['44444444', '55555555', '66666666'].forEach((id) => mm.see(row('新北市板橋區乙路2號5樓', id)));   // 商務中心
  const { by, crowded, noMove } = await mm.result();
  assert.deepEqual([...by.keys()], ['11111111']);
  assert.equal(by.get('11111111').ym, '202603');
  assert.equal(crowded, 3); assert.equal(noMove, 1);
});


test('買賣檔（版本 504）：只留辦公室、店面、廠辦（住家、純工廠不要），總價、坪數', async () => {
  const O = await tool();
  const head = ['鄉鎮市區', '交易標的', '土地位置建物門牌', '交易年月日', '建物型態', '主要用途', '建物移轉總面積平方公尺', '總價元', 'x', 'y'];
  const t = [head,
    ['新莊區', '房地', '新北市新莊區甲路１００號五樓', '1150215', '廠辦', '工業用', '396.69', '52000000', '', ''],
    ['新莊區', '房地', '新北市新莊區甲路１００號六樓', '1150215', '住宅大樓(11層含以上有電梯)', '住家用', '100', '20000000', '', ''],
    ['新莊區', '房地', '新北市新莊區乙路１號', '1150215', '工廠', '工業用', '500', '90000000', '', '']];
  const r = O.officeBuysOf(t, '新北市');
  assert.equal(r.length, 1);
  assert.equal(r[0].ym, '202602'); assert.equal(r[0].price, 52000000); assert.equal(Math.round(r[0].area), 120);
  assert.equal(O.BUY_KIND, '剛買辦公室／廠辦');
  // 比對：交易後 12 個月內遷址算（租的只算 6 個月）
  const m = O.moveMatcher(r, new Map([['11111111', new Set(['202611'])]]), { after: 12 });
  m.see(['新北市新莊區甲路100號5樓', '11111111', '', '甲科技有限公司', '20000000', '1100101', '有限公司', '', '']);
  const res = m.result();
  assert.equal(res.by.get('11111111').price, 52000000);
});

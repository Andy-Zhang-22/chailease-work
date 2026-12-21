'use strict';
/*
 * 車程與建議出發（版本 592）：照區估的分鐘數、建議出發時間、有 Google 金鑰時查路線並記在裝置。全部假地址。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const XINZHUANG = [25.036, 121.450];
const BANQIAO = [25.011, 121.459];
const NEIHU = [25.069, 121.589];
const ZHONGLI = [24.965, 121.225];

test('照區估：同區 12 分、近的二十幾分、遠的一小時內，五分鐘進位', () => {
  const { Travel } = loadModules(['travel']);
  assert.equal(Travel.estimate(XINZHUANG, XINZHUANG), 12);
  const bq = Travel.estimate(XINZHUANG, BANQIAO);
  assert.ok(bq >= 15 && bq <= 30, `新莊到板橋 ${bq}`);
  const nh = Travel.estimate(XINZHUANG, NEIHU);
  assert.ok(nh >= 35 && nh <= 55, `新莊到內湖 ${nh}`);
  const zl = Travel.estimate(XINZHUANG, ZHONGLI);
  assert.ok(zl >= 40 && zl <= 65, `新莊到中壢 ${zl}`);
  [bq, nh, zl].forEach((m) => assert.equal(m % 5, 0));
  assert.equal(Travel.estimate(null, BANQIAO), 0);
});

test('建議出發＝抵達－車程－多留 10 分，往前取到 5 分', () => {
  const { Travel } = loadModules(['travel']);
  assert.equal(Travel.departFor('14:00', 25), '13:25');
  assert.equal(Travel.departFor('14:00', 22), '13:25');
  assert.equal(Travel.departFor('09:00', 45), '08:05');
  assert.equal(Travel.departFor('', 25), '');
  assert.equal(Travel.toHm(Travel.toMin('13:30') + 60), '14:30');
});

test('沒有金鑰：照區估，不連網', () => {
  let called = 0;
  const { Travel } = loadModules(['travel'], { fetch: async () => { called += 1; return { ok: false, status: 500 }; } });
  const r = Travel.minutes('新北市新莊區假路1號', '新北市板橋區假路2號', XINZHUANG, BANQIAO, Date.now() + 3600e3);
  assert.equal(r.src, 'est');
  assert.equal(called, 0);
});

test('有金鑰：背景問 Google，查到記在裝置、下次直接用；金鑰沒開 Routes API 就照區估', async () => {
  const bodies = [];
  const fetch = async (url, opt) => {
    bodies.push({ url, body: JSON.parse(opt.body), key: opt.headers['X-Goog-Api-Key'] });
    return { ok: true, status: 200, json: async () => ({ routes: [{ duration: '1260s', distanceMeters: 9000 }] }) };
  };
  const w = loadModules(['travel'], { fetch });
  w.localStorage.setItem('places-api-key', 'AIzaFAKE');
  let updated = 0;
  w.Travel.onUpdate = () => { updated += 1; };
  const when = Date.now() + 3600e3;
  const first = w.Travel.minutes('新北市新莊區假路1號', '新北市板橋區假路2號', XINZHUANG, BANQIAO, when);
  assert.equal(first.src, 'est', '第一次先給估的');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(updated, 1);
  assert.match(bodies[0].url, /routes\.googleapis\.com/);
  assert.equal(bodies[0].body.routingPreference, 'TRAFFIC_AWARE');
  assert.equal(bodies[0].body.origin.address, '新北市新莊區假路1號');
  const second = w.Travel.minutes('新北市新莊區假路1號', '新北市板橋區假路2號', XINZHUANG, BANQIAO, when);
  assert.deepEqual({ ...second }, { min: 25, src: 'google' }, '21 分進位成 25');
  assert.equal(bodies.length, 1, '同一段路同一個時段不重查');

  const w2 = loadModules(['travel'], { fetch: async () => ({ ok: false, status: 403 }) });
  w2.localStorage.setItem('places-api-key', 'AIzaFAKE');
  w2.Travel.minutes('甲', '乙', XINZHUANG, BANQIAO, when);
  await new Promise((r) => setTimeout(r, 10));
  assert.match(w2.Travel.status().off, /Routes API/);
  assert.equal(w2.Travel.minutes('甲', '丙', XINZHUANG, BANQIAO, when).src, 'est');
});

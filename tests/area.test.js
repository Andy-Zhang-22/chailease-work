'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const A = require('../assets/js/area.js');
test('北北桃 54 區＋基隆＋宜蘭 12 鄉鎮市，每一區一個場景', () => {
  assert.equal(Object.keys(A.NAME).length, 67); assert.equal(new Set(Object.values(A.NAME)).size, 66);   // 宜蘭的大同跟臺北的大同同名
  Object.entries(A.NAME).forEach(([s]) => assert.match(s, /^[a-z]+$/));
});
test('縣市＋行政區找得到場景；同名的區要看縣市', () => {
  assert.equal(A.of('新北市', '新莊區'), 'xinzhuang'); assert.equal(A.of('台北市', '北投區'), 'beitou'); assert.equal(A.of('桃園市', '桃園區'), 'taoyuan'); assert.equal(A.of('桃園縣', '蘆竹鄉'), 'luzhu');
  assert.equal(A.of('基隆市', '中正區'), 'keelung'); assert.equal(A.of('基隆市', ''), 'keelung'); assert.equal(A.of('臺北市', '中正區'), 'zhongzheng');
  assert.equal(A.of('臺中市', '大安區'), ''); assert.equal(A.of('高雄市', '三民區'), ''); assert.equal(A.of('', '中正區'), ''); assert.equal(A.of('', '三重區'), 'sanchong'); assert.equal(A.of('', ''), '');
});
test('今天看下一場還沒去的；都去完了留在最後一場；庶務、放鳥不算', () => {
  const x = (kind, done, district, city) => ({ kind, done, at: { city: city || '新北市', district } });
  assert.equal(A.today([]), ''); assert.equal(A.today(undefined), '');
  assert.equal(A.today([x('errand', false, '板橋區'), x('visit', false, '三重區'), x('visit', false, '林口區')]), 'sanchong');
  assert.equal(A.today([x('visit', true, '三重區'), x('visit', false, '林口區')]), 'linkou');
  assert.equal(A.today([x('visit', true, '三重區'), x('visit', true, '林口區')]), 'linkou');
  assert.equal(A.next([x('visit', true, '三重區'), x('visit', false, '林口區')]), 'linkou'); assert.equal(A.next([x('visit', true, '三重區'), x('visit', true, '林口區')]), ''); assert.equal(A.next([x('errand', false, '板橋區')]), ''); assert.equal(A.next(undefined), '');   // 版本 767
  assert.equal(A.today([x('stood', false, '三重區')]), ''); assert.equal(A.today([x('visit', false, '竹北市', '新竹縣')]), '');
});
test('每一區都有白天、黃昏、晚上 × 晴、雨 × 電腦、手機的圖', () => {
  const D = path.join(__dirname, '../assets/img/real/cg'); const miss = [];
  const need = (n) => { if (!fs.existsSync(path.join(D, n))) miss.push(n); };
  Object.keys(A.NAME).forEach((s) => ['d', 'm'].forEach((f) => { ['-f.webp', '-k.webp', '-wet.webp', '.json'].forEach((e) => need(`${s}-${f}${e}`)); ['day', 'dusk', 'night'].forEach((t) => ['', '-rain'].forEach((r) => need(`${s}-${t}-${f}${r}.webp`))); }));
  assert.deepEqual(miss, []);
});
test('空拍開場借用的場景都是有影片的', () => { Object.keys(A.NAME).forEach((s) => assert.ok(['city', 'sea', 'palms', 'hills', 'road'].includes(A.like(s)), s)); });

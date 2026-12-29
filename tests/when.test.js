// 紀錄裡講到的時間點（版本 693）：照字讀出「什麼時候該回撥」。例子都是假的。
const test = require('node:test');
const assert = require('node:assert/strict');
const When = require('../assets/js/when.js');

const D = '2026-12-18';   // 週五
const one = (text, date = D) => { const p = When.pick(text, date, 'x'); return p && `${p.kind}:${p.iso}`; };

test('客戶說那時候再聯絡：那段時間一開始就打', () => {
  assert.equal(one('老闆說2月在聯絡吧', '2026-10-15'), 'contact:2027-02-01');
  assert.equal(one('跟他說1月初在約訪看看'), 'contact:2027-01-01');
  assert.equal(one('小姐說12月下旬才會回來', '2026-11-30'), 'contact:2026-12-21');
  assert.equal(one('等他12月初從國外回來', '2026-11-17'), 'contact:2026-12-01');
  assert.equal(one('下個月月初再聯繫一下', '2026-09-20'), 'contact:2026-10-01');
  assert.equal(one('就Ｑ１再聯繫看看吧', '2026-09-19'), 'contact:2027-01-01', '全形也讀');
  assert.equal(one('過半年再連絡', '2026-09-22'), 'contact:2027-03-22');
  assert.equal(one('半年後聯繫', '2026-09-20'), 'contact:2027-03-20');
  assert.equal(one('過一周再跟她約時間', '2026-10-01'), 'contact:2026-10-08');
  assert.equal(one('等年底再電話聯絡執行長', '2026-12-04'), 'contact:2026-12-15');
});

test('年前、年後看農曆年；「10幾年前」「3年後」不是', () => {
  assert.equal(one('他說等年後再拜訪，年前很多事要忙', '2026-12-21'), 'contact:2027-02-14');
  assert.equal(one('年前在問看看吧'), 'contact:2027-01-07');
  assert.equal(one('廠辦是10幾年前購買的，再聯絡'), null);
  assert.equal(one('預計3年後再買設備'), null);
});

test('只講明年：分散在一月前兩週，同一家每次同一天', () => {
  const a = When.pick('明年再聯絡吧', '2026-10-16', 'rec-a'); const b = When.pick('明年再聯絡吧', '2026-10-16', 'rec-b');
  assert.ok(a.iso >= '2027-01-04' && a.iso <= '2027-01-15', a.iso);
  assert.equal(When.pick('明年再聯絡吧', '2026-10-16', 'rec-a').iso, a.iso);
  assert.ok(b.iso >= '2027-01-04' && b.iso <= '2027-01-15');
});

test('那時候有用錢的事：提前三週；太近就一週後', () => {
  assert.equal(one('預計11月會進三台設備', '2026-10-01'), 'money:2026-10-11');
  assert.equal(one('確定12月再來撥款', '2026-09-24'), 'money:2026-11-10');
  assert.equal(one('透漏說1月會再辦額度下來'), 'money:2026-12-25', '提前的那天已經過了：一週後');
  assert.equal(one('預計農曆年前會再開三間門市', '2026-10-13'), 'money:2026-12-17');
  assert.equal(one('會需要資金的時間點都在10-01月', '2026-09-19'), 'money:2026-09-26');
  assert.equal(one('3個月後到期', '2026-10-01'), 'money:2026-12-11');
  assert.equal(one('明年度會再增資3000萬進來', '2026-11-25'), 'money:2026-12-11');
});

test('講過去的、否定的、講營業額的月份不算', () => {
  assert.equal(one('今年6月剛買下隔壁的廠房', '2026-12-07'), null);
  assert.equal(one('關係企業6月買的，銀行設定9月1460萬', '2026-12-09'), null);
  assert.equal(one('去年11月成立新的企業社', '2026-09-22'), null);
  assert.equal(one('別的單位11月撥款', '2026-12-08'), null, '十二月寫 11 月撥款是在講上個月');
  assert.equal(one('7月有增加資本額', '2026-09-20'), null);
  assert.equal(one('資料會給我，但用錢時間不在10月', '2026-10-04'), null);
  assert.equal(one('協理說明年沒有大型的資本支出要做', '2026-12-15'), null);
  assert.equal(one('想一想還是不要九月底撥款', '2026-09-21'), null);
  assert.equal(one('產業淡季落在3-5月', '2026-10-20'), null);
  assert.equal(one('3-9月大約2000萬營業額', '2026-10-21'), null);
  assert.equal(one('已聯絡，沒說什麼'), null);
  assert.equal(one(''), null);
});

test('寫明哪一天的（10/20、下週三）不歸這裡讀；N月N號要有以後的事才算', () => {
  assert.equal(one('約10/20再拜訪', '2026-10-05'), null);
  assert.equal(one('下週三再撥', '2026-10-05'), null);
  assert.equal(one('小孩預計下個月25號出生'), null);
  assert.equal(one('1月5號再聯絡'), 'contact:2027-01-05');
});

test('前一句有時間、後一句「屆時再聯絡」：算，原話兩句一起引用', () => {
  const p = When.pick('別單位3月才滿一年，有老闆的賴，屆時再聯絡', '2026-11-11', 'x');
  assert.equal(p.iso, '2027-03-01');
  assert.match(p.say, /3月才滿一年.*屆時再聯絡/);
});

test('一則裡好幾個時間點：取最早該打的；原話是那一句', () => {
  const p = When.pick('明年度有個燈光設備想買大約80萬，明年再聯絡吧', '2026-10-20', 'x');
  assert.equal(p.kind, 'money'); assert.equal(p.iso, '2026-12-11');
  assert.equal(p.say, '明年度有個燈光設備想買大約80萬');
});

test('版本 695：同音字、口語講法、只寫時間的短句', () => {
  const d = '2026-12-27';
  assert.equal(one('5月在聯絡', d), 'contact:2027-05-01');
  assert.equal(one('五月在連絡', d), 'contact:2027-05-01');
  assert.equal(one('5月再說', d), 'contact:2027-05-01');
  assert.equal(one('5月後再看', d), 'contact:2027-06-01', 'N月後＝過了那個月');
  assert.equal(one('5月以後', d), 'contact:2027-06-01');
  assert.equal(one('等5月', d), 'contact:2027-05-01');
  assert.equal(one('5月吧', d), 'contact:2027-05-01');
  assert.equal(one('過完年再打', d), 'contact:2027-02-14');
  assert.equal(one('下半年再說', d), 'contact:2027-07-01', '不是「半年再說」');
  assert.equal(one('下下個月再聯絡', d), 'contact:2027-02-01');
  assert.equal(one('年中再聯絡', d), 'contact:2027-06-15');
  assert.equal(one('暑假後再聯絡', d), 'contact:2027-09-01');
  assert.equal(one('7月有增加資本額', d), null, '長句裡只是提到月份的照舊不讀');
  assert.equal(one('8月結束', d), null);
  // 使用者 2026/12/27「阿如果我說三月呢」：國字月份、只講月份一樣讀
  assert.equal(one('3月在聯絡', d), 'contact:2027-03-01');
  assert.equal(one('三月再聯絡', d), 'contact:2027-03-01');
  assert.equal(one('三月', d), 'contact:2027-03-01');
  assert.equal(one('明年三月', d), 'contact:2027-03-01');
  assert.equal(one('十一月再聯絡', d), 'contact:2027-11-01');
  assert.equal(one('三月要買設備', d), 'money:2027-02-08', '用錢的事提前三週');
});

test('版本 735：「明年的6月再連絡約訪」整段照原樣；明年的／來年／兩個月的寫法；約好的那句優先', () => {
  const d = '2026-12-29';
  const p = When.pick('說目前原則上都是7-8月開始規劃年底要接案的資金，因此現在過去沒太大幫助，我跟她說不然就是明年的6月再連絡約訪，可能比較有記憶點', d, 'x');
  assert.equal(p.iso, '2027-06-01'); assert.equal(p.say, '我跟她說不然就是明年的6月再連絡約訪');
  assert.equal(one('明年的12月再聯絡', d), 'contact:2027-12-01', '不是今年十二月');
  assert.equal(one('來年6月再約', d), 'contact:2027-06-01');
  assert.equal(one('明年6、7月再聯絡', d), 'contact:2027-06-01');
  assert.equal(one('六七月再聯絡', d), 'contact:2027-06-01');
  assert.equal(one('1、6月再聯絡', d), 'contact:2027-06-01', '前面的 1、是條列編號');
  assert.equal(one('12月再聯絡', d), 'contact:2026-12-31');
  assert.equal(one('老闆說7-8月要規劃資金，明年9月再連絡', d), 'contact:2027-09-01', '寫明哪個月再聯絡的優先');
});

test('版本 735：「7-8月」「4-5點」是範圍，不當成 7/8、4/5 那天', () => {
  const had = global.window; global.window = {};
  require('../assets/js/normalize.js');
  const N = global.window.Normalize;
  global.window = had;
  const f = (t, d) => { const x = N.findFollowUp(t, d); return x && x.iso; };
  assert.equal(f('7-8月開始規劃，明年6月再約訪', '2027-01-10'), null);
  assert.equal(f('老闆4-5點才會進公司，再撥打', '2026-12-01'), null);
  assert.equal(f('3-5月再約訪', '2026-12-29'), null);
  assert.equal(f('約1-20再拜訪', '2026-12-29'), '2027-01-20', '單獨寫的日期照舊讀');
  assert.equal(f('約1/20再拜訪', '2026-12-29'), '2027-01-20');
});

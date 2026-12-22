'use strict';
/*
 * 標案條件（版本 605）：assets/js/tender-terms.js。資料是假的，鍵名照 g0v 標案 API 實際看到的寫（2026/12/22 試算）。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const T = loadModules(['tender-terms']).TenderTerms;
const TAX = '12345678';

const NOTICE = {
  '領投開標:是否須繳納押標金:押標金額度': '新臺幣145萬元整',
  '領投開標:是否須繳納押標金': '是，且提供廠商線上繳納押標金',
  '其他:履約期限': '應於機關通知日開工並起算工期，並於開工之日起300日內竣工。',
  '其他:契約是否訂有依物價指數調整價金規定': '是依總指數漲跌幅調整幅度:2.5%',
  '採購資料:後續擴充': '否',
};
const AWARD = {
  '投標廠商:投標廠商1:廠商代碼': '87654321', '投標廠商:投標廠商1:是否得標': '否', '投標廠商:投標廠商1:履約起迄日期': '',
  '投標廠商:投標廠商2:廠商代碼': TAX, '投標廠商:投標廠商2:是否得標': '是', '投標廠商:投標廠商2:履約起迄日期': '116/01/01－116/12/31(預估)',
};

test('金額文字 → 元', () => {
  assert.equal(T.money('新臺幣145萬元整'), 1450000);
  assert.equal(T.money('236萬元'), 2360000);
  assert.equal(T.money('貳佰參拾萬元(2,300,000)'), 2300000);
  assert.equal(T.money('2,259,000'), 2259000);
  assert.equal(T.money('650000'), 650000);
  assert.equal(T.money('免'), 0);
  assert.equal(T.extMoney('（一）保留後續擴充之權利，擴充之金額為900萬元正。（二）依採購法第18條第4項'), 9000000);
  assert.equal(T.extMoney('後續擴充金額為預算金額扣除契約金額後之餘額'), 0);
});

test('工期：日曆天、工作天、寫日期的', () => {
  assert.deepEqual(T.daysOf('開工之日起300日內竣工'), { days: 300, unit: '日曆天' });
  assert.deepEqual(T.daysOf('廠商應於開工之日起120工作天內全部完工。'), { days: 120, unit: '工作天' });
  assert.deepEqual(T.daysOf('150工作天'), { days: 150, unit: '工作天' });
  assert.equal(T.daysOf('116年9月30日前完成'), null);
});

test('原始條件：招標公告的欄位＋這家得標的履約起迄', () => {
  const r = T.rawOf(NOTICE, AWARD, TAX);
  assert.equal(r.bond, '新臺幣145萬元整');
  assert.match(r.period, /300日內竣工/);
  assert.equal(r.run, '116/01/01－116/12/31(預估)');
  assert.equal(T.rawOf(NOTICE, AWARD, '87654321').run, '', '沒得標的那家不給履約起迄');
});

test('兩行：讀得到的＋估算（仟元）', () => {
  const L = T.lines(T.rawOf(NOTICE, AWARD, TAX), 29000000, '假的園區整建工程');
  assert.equal(L.length, 2);
  assert.match(L[0], /押標金 1,450 仟/);
  assert.match(L[0], /工期 300 日曆天/);
  assert.match(L[0], /履約 2027\/01～2027\/12/);
  assert.match(L[0], /物價調整：有/);
  assert.doesNotMatch(L[0], /後續擴充/);
  assert.match(L[1], /每月估驗約 2,417 仟/, '履約起迄 12 個月：29,000 仟 ÷ 12');
  assert.match(L[1], /履約保證金約 1,450 仟～2,900 仟/);
  assert.match(L[1], /保留款約 1,450 仟/);
  assert.match(L[1], /實際看契約/);
});

test('開口契約講明看派工、免押標金、沒資料回空', () => {
  const raw = { bondNeed: '否', bond: '', period: '120工作天', price: '否，招標文件未訂物價指數調整條款', ext: '後續擴充金額為預算金額扣除契約金額後之餘額' };
  const L = T.lines(raw, 11000000, '假的道路維護工程(開口合約)');
  assert.match(L[0], /免押標金/);
  assert.match(L[0], /物價調整：無/);
  assert.match(L[0], /有後續擴充/);
  assert.match(L[1], /每月估驗約 2,200 仟（開口契約，看派工）/, '120 工作天約 5 個月');
  assert.deepEqual(T.lines({}, 1000000, 'x'), []);
});

test('對到近三件：名稱一樣、公告在決標後 0～3 個月', () => {
  const item = { tender: '假的園區整建工程', y: 2026, m: 11 };
  assert.ok(T.sameCase(item, { date: 20261218, brief: { title: '假的園區整建工程' } }));
  assert.ok(!T.sameCase(item, { date: 20271218, brief: { title: '假的園區整建工程' } }), '隔年的續約不算');
  assert.ok(!T.sameCase(item, { date: 20261218, brief: { title: '別的工程' } }));
});

test('查一家：搜尋→明細→存在這台裝置，第二次不重查', async () => {
  const urls = [];
  const getJson = async (url) => {
    urls.push(url);
    if (url.includes('searchbycompanyid')) return { records: [
      { date: 20261218, filename: 'BDM-1', brief: { type: '決標公告', title: '假的園區整建工程' }, unit_id: '3.1', job_number: 'J1' },
    ] };
    if (url.includes('/api/tender')) return { records: [
      { date: 20261117, filename: 'TIQ-1', brief: { type: '公開招標公告' }, detail: NOTICE },
      { date: 20261218, filename: 'BDM-1', brief: { type: '決標公告' }, detail: AWARD },
    ] };
    return null;
  };
  const items = [{ tender: '假的園區整建工程', y: 2026, m: 12 }, { tender: '找不到的工程', y: 2026, m: 10 }];
  const by = await T.fetchFor(TAX, items, getJson, { gapMs: 0, today: '2026-12-22' });
  assert.equal(by[T.keyOf(items[0])].bond, '新臺幣145萬元整');
  assert.deepEqual(by[T.keyOf(items[1])], {}, '查不到的記成查過');
  assert.equal(urls.length, 2);
  await T.fetchFor(TAX, items, getJson, { gapMs: 0 });
  assert.equal(urls.length, 2, '存過的不重查');
  assert.equal(T.cached(TAX)[T.keyOf(items[0])].run, '116/01/01－116/12/31(預估)');
});

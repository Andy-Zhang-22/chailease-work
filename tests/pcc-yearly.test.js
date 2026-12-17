'use strict';
/*
 * 近年每年得標金額（版本 508）：assets/js/pcc-yearly.js 的規則、tools/pcc-yearly.mjs 的順序。資料是假的，鍵名照 g0v 標案 API 實際看到的寫。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const Y = loadModules(['pcc-yearly']).PccYearly;
const ME = '甲營造有限公司';
const TAX = '12345678';

/** 搜尋結果的一筆：bidders＝[[統編, 名稱, 得標?], …]；items＝得標的分項（name 陣列，每個分項一家） */
function rec({ date, job, title, amount, bidders, type = '決標公告', filename, unit = '3.79.11.3' }) {
  const ids = []; const names = []; const idKey = {}; const nameKey = {};
  let item = 0;
  bidders.forEach(([id, name, won], i) => {
    ids.push(id); names.push(name);
    idKey[id] = [`投標廠商:投標廠商${i + 1}:廠商代碼`];
    nameKey[name] = [`投標廠商:投標廠商${i + 1}:廠商名稱`];
    if (won) { item += 1; nameKey[name].push(`決標品項:第${item}品項:得標廠商1:得標廠商`); }
  });
  return { date, filename: filename || `BDM-${job}-${date}`, brief: { type, title, companies: { ids, names, id_key: idKey, name_key: nameKey } }, job_number: job, unit_id: unit, award_amount: amount };
}
const OTHER = ['87654321', '乙營造有限公司'];
const THIRD = ['11223344', '丙工程有限公司'];

const RECORDS = [
  rec({ date: 20261120, job: 'A001', title: '115年度公園整建工程', amount: 10000000, bidders: [[TAX, ME, true], [...OTHER, false]] }),
  rec({ date: 20261010, job: 'A002', title: '115年度道路維護預約工程', amount: 30000000, bidders: [[TAX, ME, true], [...OTHER, true], [...THIRD, false]] }),   // 分項：要查明細
  rec({ date: 20261001, job: 'A003', title: '某大樓新建工程', amount: 90000000, bidders: [[TAX, ME, false], [...OTHER, true]] }),   // 沒得標
  rec({ date: 20250301, job: 'A004', title: '114年度河濱維護工程', amount: 5000000, bidders: [[TAX, ME, true]] }),
  rec({ date: 20250310, job: 'A004', title: '114年度河濱維護工程', amount: 5200000, bidders: [[TAX, ME, true]], type: '更正決標公告' }),   // 同案更正：算一次、用新的
  rec({ date: 20250601, job: 'A004-Z01', title: '114年度河濱維護工程-第1次變更設計', amount: 800000, bidders: [[TAX, ME, true]] }),
  rec({ date: 20260115, job: 'A004-Y01', title: '114年度河濱維護工程（115年續約）', amount: 6000000, bidders: [[TAX, ME, true]] }),
  rec({ date: 20240501, job: 'A005', title: '某招標公告', amount: 1, bidders: [[TAX, ME, true]], type: '公開招標公告' }),   // 不是決標公告
  rec({ date: 20190501, job: 'A006', title: '太舊的', amount: 7000000, bidders: [[TAX, ME, true]] }),
];
const DETAIL_A002 = {
  '決標品項:第1品項:得標廠商1:得標廠商': ME, '決標品項:第1品項:得標廠商1:決標金額': '12,000,000元',
  '決標品項:第2品項:得標廠商1:得標廠商': '乙營造有限公司', '決標品項:第2品項:得標廠商1:決標金額': '18,000,000元',
  '決標品項:第3品項:得標廠商1:得標廠商': ME, '決標品項:第3品項:得標廠商1:決標金額': '1,500,000元',
};

test('得標的案子：沒得標的剔除、更正公告算一次、分項要查明細、變更設計另列、續約算新約', () => {
  const cs = Y.wonCases(RECORDS, TAX);
  assert.deepEqual(cs.map((c) => c.job).sort(), ['A001', 'A002', 'A004', 'A004-Y01', 'A004-Z01', 'A006']);
  const by = Object.fromEntries(cs.map((c) => [c.job, c]));
  assert.equal(by.A001.amount, 10000000); assert.equal(by.A001.needDetail, false);
  assert.equal(by.A002.needDetail, true, '好幾家各得一項：記錄上是整案總額');
  assert.equal(by.A002.open, true, '預約工程是上限');
  assert.equal(by.A004.amount, 5200000, '更正決標公告蓋掉原公告');
  assert.equal(by['A004-Z01'].change, true); assert.equal(by['A004-Y01'].change, false);
  assert.equal(Y.amountFromDetail(DETAIL_A002, ME), 13500000, '只加自己那兩項');
});

test('一家從頭算：只查需要的明細、年份分開、只留今年＋前三年', async () => {
  const urls = [];
  const getJson = async (url) => {
    urls.push(url);
    if (url.includes('searchbycompanyid')) {
      const page = Number(new URL(url).searchParams.get('page'));
      return { total_pages: 2, records: page === 1 ? RECORDS.slice(0, 5) : RECORDS.slice(5) };
    }
    if (url.includes('job_number=A002')) return { records: [{ filename: 'BDM-A002-20261010', detail: DETAIL_A002 }] };
    return null;
  };
  const r = await Y.compute(TAX, getJson, { gapMs: 0, today: '2026-12-07' });
  assert.equal(urls.length, 3, '兩頁搜尋＋一個明細');
  assert.equal(r.at, '2026-12-07');
  assert.deepEqual(r.y['2026'], { n: 10000000 + 13500000 + 6000000, c: 3, o: 13500000, x: 0, xc: 0 });
  assert.deepEqual(r.y['2025'], { n: 5200000, c: 1, o: 0, x: 800000, xc: 1 });
  assert.equal(r.y['2019'], undefined);
  const L = Y.lines(r);
  assert.equal(L.main, '📊 近年得標（只算它自己得標的）：2026 到 12/7 29,500 仟（3 件）｜2025 5,200 仟（1 件）｜2024 0｜2023 0');
  assert.equal(L.note, '另有變更設計追加（沒算進上面）：2025 800 仟；其中 13,500 仟 是預約／開口契約（金額是上限）');
});

test('任何一次請求失敗就整家不存；一件都沒有講明', async () => {
  assert.equal(await Y.compute(TAX, async () => null, { gapMs: 0, today: '2026-12-07' }), null);
  assert.equal(await Y.compute('123', async () => ({}), { gapMs: 0 }), null, '統編不對不查');
  const none = await Y.compute(TAX, async () => ({ total_pages: 1, records: [] }), { gapMs: 0, today: '2026-12-07' });
  assert.equal(Y.lines(none).main, '📊 近年得標：2023 年以來沒有查到它自己得標的政府標案');
  assert.equal(Y.wan(123456789), '123,457 仟');
});

test('後台算的順序：像新名單會挑的先、又得標的重算、算過還新的跳過', async () => {
  const { plan } = await import(pathToFileURL(path.join(ROOT, 'tools/pcc-yearly.mjs')).href);
  const row = (t, extra) => ({ 統編: t, 地址: '241 新北市三重區某路1號', 資本額: '20000000', 成立日期: '110/01/01', 得標件數: '1', 最近決標日: '2026-11-01', ...extra });
  const rows = [
    row('11111111', { 地址: '300 新竹市東區某路1號' }),          // 不在北北桃：沒算過的第二批
    row('22222222', { 得標件數: '5' }),                          // 像會挑的、件數多
    row('33333333'),                                             // 像會挑的
    row('44444444', { 最近決標日: '2026-12-01' }),               // 算過、之後又得標
    row('55555555'),                                             // 算過、還新
    row('66666666', { 資本額: '600000000' }),                    // 資本額 5 億以上：第二批
  ];
  const by = { 44444444: { at: '2026-11-20', last: '2026-11-01' }, 55555555: { at: '2026-11-20', last: '2026-11-01' } };
  const p = plan(rows, by, '2026-12-07');
  assert.deepEqual(p.map((x) => x.tax), ['22222222', '33333333', '11111111', '66666666', '44444444']);
  assert.deepEqual(plan(rows, { ...by, 55555555: { at: '2026-08-01', last: '2026-11-01' } }, '2026-12-07').map((x) => x.tax).slice(-1), ['55555555'], '超過 90 天重算');
});

// 版本 563：得標變多（今年自己得標的金額是前兩年平均的 2 倍以上）
test('得標變多：今年是前兩年平均 2 倍以上才標；開口契約不算；資本額比今年得標大的不標；前兩年沒得標另外講', () => {
  const y = (o) => ({ at: '2026-12-10', y: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { n: v[0], c: v[1] || 1, o: v[2] || 0, x: 0, xc: 0 }])) });
  const T = { today: '2026-12-17' };
  // 2026 6,000 萬、前兩年平均 2,000 萬 → 3 倍
  assert.deepEqual(Y.surgeOf(y({ 2026: [60000000, 5], 2025: [30000000, 3], 2024: [10000000, 2] }), T), { year: 2026, amount: 60000000, prev: 20000000, times: 3, first: false });
  assert.equal(Y.surgeLabel(Y.surgeOf(y({ 2026: [60000000, 5], 2025: [30000000, 3], 2024: [10000000, 2] }), T)), '得標變多（2026 年 60,000 仟・前兩年平均的 3 倍）');
  // 不到 2 倍、今年不到 5,000 仟：不標
  assert.equal(Y.surgeOf(y({ 2026: [30000000], 2025: [20000000], 2024: [20000000] }), T), null);
  assert.equal(Y.surgeOf(y({ 2026: [4000000], 2025: [1000000], 2024: [1000000] }), T), null);
  // 今年大半是開口契約（上限，不是要先墊的錢）：扣掉之後不夠就不標
  assert.equal(Y.surgeOf(y({ 2026: [60000000, 5, 50000000], 2025: [30000000], 2024: [10000000] }), T), null);
  // 知道資本額：今年得標比資本額小的不標
  assert.equal(Y.surgeOf(y({ 2026: [60000000], 2025: [30000000], 2024: [10000000] }), { ...T, capital: 100000000 }), null);
  assert.ok(Y.surgeOf(y({ 2026: [60000000], 2025: [30000000], 2024: [10000000] }), { ...T, capital: 20000000 }));
  // 前兩年完全沒得標
  const first = Y.surgeOf(y({ 2026: [12000000, 2] }), T);
  assert.deepEqual(first, { year: 2026, amount: 12000000, prev: 0, times: 0, first: true });
  assert.equal(Y.surgeLabel(first), '得標變多（2026 年 12,000 仟・前兩年沒得標）');
  // 前兩年只有開口契約：比不出來，不標
  assert.equal(Y.surgeOf(y({ 2026: [12000000, 2], 2025: [8000000, 1, 8000000] }), T), null);
  // 上半年：今年還小，看去年整年（對再前兩年）；下半年就只看今年
  const s = y({ 2027: [1000000], 2026: [60000000], 2025: [30000000], 2024: [10000000] });
  assert.equal(Y.surgeOf(s, { today: '2027-03-01' }).year, 2026);
  assert.equal(Y.surgeOf(s, { today: '2027-09-01' }), null);
  assert.equal(Y.surgeOf(null, T), null);
});

test('得標變多的小檔：{ 統編: [年, 今年金額, 前兩年平均] }，資本額從 pcc.csv 帶', async () => {
  const { surgeTable } = await import(pathToFileURL(path.join(ROOT, 'tools/pcc-yearly.mjs')).href);
  const b = (n) => ({ n, c: 1, o: 0, x: 0, xc: 0 });
  const by = {
    88000001: { at: '2026-12-10', y: { 2026: b(60000000), 2025: b(30000000), 2024: b(10000000) } },
    88000002: { at: '2026-12-10', y: { 2026: b(60000000), 2025: b(30000000), 2024: b(10000000) } },   // 資本額 1 億：不標
    88000003: { at: '2026-12-10', y: { 2026: b(9000000) } },
    88000004: { at: '2026-12-10', y: { 2026: b(20000000), 2025: b(20000000), 2024: b(20000000) } },
  };
  const caps = new Map([['88000001', 20000000], ['88000002', 100000000]]);
  assert.deepEqual(surgeTable(by, caps, '2026-12-17'), { 88000001: [2026, 60000000, 20000000], 88000003: [2026, 9000000, 0] });
});

'use strict';
/*
 * 排除訊號（版本 481）：抓資料腳本的日期、拒絕往來廠商、欠薪名稱的整理，跟網站的 exclusion.js 查詢。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-exclusion.mjs')).href);

test('日期：西元、民國、七碼、八碼都換成 YYYY-MM-DD，壞的回空', async () => {
  const { isoOf } = await tool();
  assert.equal(isoOf('2025-03-04'), '2025-03-04');
  assert.equal(isoOf('2025/3/4'), '2025-03-04');
  assert.equal(isoOf('114/03/04'), '2025-03-04');
  assert.equal(isoOf('1140304'), '2025-03-04');
  assert.equal(isoOf('20250304'), '2025-03-04');
  assert.equal(isoOf(''), '');
  assert.equal(isoOf('1141304'), '');
});

test('拒絕往來廠商：只留 8 碼統編、還沒到期的', async () => {
  const { rejectMap } = await tool();
  const obj = { Rvlmd_List: { Rvlmd: [
    { Corporation_Number: '11111111', Expire_Date: '1160101' },
    { Corporation_Number: '22222222', Expire_Date: '1130101' },   // 過期
    { Corporation_Number: 'A1234', Expire_Date: '1160101' },      // 不是統編
    { Corporation_Number: '33333333', Expire_Date: '' },           // 沒寫到期＝留著
  ] } };
  assert.deepEqual(rejectMap(obj, '2026-12-05'), { 11111111: '2027-01-01', 33333333: '' });
});

test('欠薪：只收第 22、23 條、期間內的，同名合併記最近一次與次數', async () => {
  const { wageNames, WAGE } = await tool();
  const csv = [
    'principal,date,law,name,id,lawcontent,docno,amt_dollartwd',
    '王假,2025-05-01,勞動基準法第22條第2項,假甲股份有限公司,1,,,',
    '王假,2026-01-02,勞動基準法第23條第1項,假甲股份有限公司,2,,,',
    '李假,2025-05-01,勞動基準法第24條,假乙有限公司,3,,,',
    '陳假,2020-05-01,勞動基準法第22條第2項,假丙有限公司,4,,,',
  ].join('\n');
  const r = wageNames(csv, WAGE[1], '2023-12-05');
  assert.equal(r.hit, 2);
  assert.deepEqual([...r.out.entries()], [['假甲股份有限公司', { d: '2026-01-02', n: 2 }]]);
  const bad = wageNames('a,b\n1,2', WAGE[1], '2023-12-05');
  assert.equal(bad.missing, true);
});

test('桃園：檔案說明看得出是哪個月，壞掉的檔回 null，只收第 22、23 條', async () => {
  const { dataMonth, taoyuanRows, shopOf } = await tool();
  assert.equal(shopOf('王小假即假甲企業社'), '假甲企業社');
  assert.equal(shopOf('假即有限公司'), '假即有限公司');
  assert.equal(dataMonth('桃園市115年10月公布115年9月份違反勞動基準法事業單位名單'), '2026-09');
  assert.equal(dataMonth('桃園市115年1月公布114年12月份違反勞動基準法事業單位名單.csv'), '2025-12');
  assert.equal(dataMonth('107年05月公布107年度3月份公布違反'), '2018-03');
  assert.equal(dataMonth('說明'), '');
  assert.equal(taoyuanRows('{"success":false,"code":500}', '2023-12-30'), null);
  const csv = [
    '編號,事業單位名稱,代表人,違反法令條,違反法規內容,處分書文號,處分日期',
    '1,假甲股份有限公司,王假,勞基法第22條第2項,,,1150901',
    '2,假乙有限公司,李假,勞基法第24條第1項,,,1150901',
    '3,陳大假（即假丙商行）,陳○假,勞基法第23條第1項,,,114/05/02 ',
    '4,假丁有限公司,林假,勞基法第23條第1項,,,110/05/02',
  ].join('\n');
  assert.deepEqual(taoyuanRows(csv, '2023-12-30'), [
    { k: '假甲股份有限公司', owner: '王假', d: '2026-09-01' },
    { k: '假丙商行', owner: '', d: '2025-05-02' },
  ]);
});

test('桃園：公司名和負責人都對得上才算欠薪', async () => {
  const { matchTaoyuan } = await tool();
  const row = (k, owner, d) => ({ k, owner, d });
  const rows = [
    row('假甲有限公司', '王假', '2025-01-02'), row('假甲有限公司', '王假', '2026-01-02'),
    row('假乙有限公司', '李假', '2025-01-02'),   // 同名，現在的負責人不是同一人
    row('假丙有限公司', '陳假', '2025-01-02'),   // 歐噴是舊的負責人，官方才對
    row('假丁有限公司', '', '2025-01-02'),       // 名單上的名字遮住了
    row('假戊有限公司', '林假', '2025-01-02'),   // 稅籍檔沒有
    row('假己有限公司', '周假', '2025-01-02'),   // 上次確認過
    row('假庚商行', '吳假', '2025-01-02'),       // 同名兩家，看負責人分得出來
    row('假辛有限公司', '鄭假', '2025-01-02'),   // 查不到負責人
  ];
  const found = new Map([['假甲有限公司', ['11111111']], ['假乙有限公司', ['22222222']], ['假丙有限公司', ['33333333']], ['假丁有限公司', ['44444444']],
    ['假己有限公司', ['66666666']], ['假庚商行', ['77777777', '88888888']], ['假辛有限公司', ['99999999']]]);
  const asked = [];
  const ask = async (taxes, official) => {
    asked.push([official, [...taxes].sort()]);
    const src = official ? { 22222222: '別人', 33333333: '陳假' } : { 11111111: '王 假', 22222222: '別人', 33333333: '舊的', 77777777: '別人', 88888888: '吳假' };
    return new Map(taxes.filter((t) => src[t]).map((t) => [t, src[t]]));
  };
  const { wage, stat } = await matchTaoyuan(rows, found, { 66666666: { d: '2025-01-02', n: 1, city: '桃園市' } }, ask);
  assert.deepEqual(wage, {
    11111111: { d: '2026-01-02', n: 2, city: '桃園市' },
    33333333: { d: '2025-01-02', n: 1, city: '桃園市' },
    66666666: { d: '2025-01-02', n: 1, city: '桃園市' },
    88888888: { d: '2025-01-02', n: 1, city: '桃園市' },
  });
  assert.deepEqual(asked[1], [true, ['22222222', '33333333', '99999999']]);
  assert.deepEqual([stat.ok, stat.kept, stat.differ, stat.unknown, stat.noOwner, stat.noTax], [3, 1, 1, 1, 1, 1]);
});

test('網站查詢：標籤以 ⚠ 開頭，沒資料或查不到回空', () => {
  const w = loadModules(['exclusion']);
  const E = w.Exclusion;
  assert.deepEqual(E.labelsOf('11111111'), []);   // 還沒載
  E._set({ reject: { 11111111: '2027-01-01', 44444444: '' }, wage: { 11111111: { d: '2026-01-02', n: 2, city: '新北市' } }, counts: { reject: 2, wage: 1 } });
  assert.deepEqual(E.labelsOf('11111111'), ['⚠ 拒絕往來廠商', '⚠ 欠薪（違反勞基法 2026/01）']);
  assert.deepEqual(E.labelsOf('44444444'), ['⚠ 拒絕往來廠商']);
  assert.deepEqual(E.labelsOf('55555555'), []);
  assert.match(E.titleOf('11111111'), /停權到 2027-01-01.*新北市.*2 次/);
});

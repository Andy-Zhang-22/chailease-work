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

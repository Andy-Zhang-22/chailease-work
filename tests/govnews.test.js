'use strict';
/*
 * 政府公告（版本 535）：後台從公告全文抽公司名、判斷合不合格、新舊合併；網站 govnews.js 的籤。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-govnews.mjs')).href);
const co = (o = {}) => ({ 公司名稱: '甲乙科技股份有限公司', 統一編號: '88000001', 公司所在地: '新北市新莊區假路1號', '資本總額(元)': '20,000,000', 核准設立日期: { year: 2020, month: 3, day: 1 }, 登記現況: '核准設立', ...o });

test('公告全文抽公司名：去掉黏在前面的字、不重複', async () => {
  const { namesIn } = await tool();
  const t = '核准投資案包括積體電路產業之甲乙科技股份有限公司、生物技術產業之丙丁生醫有限公司；（一）甲乙科技股份有限公司 再次出現。本公司 不算';
  assert.deepEqual(namesIn(t).sort(), ['丙丁生醫有限公司', '甲乙科技股份有限公司'].sort());
  assert.deepEqual(namesIn('<p>01戊己精密股份有限公司</p>'), ['戊己精密股份有限公司']);
  assert.deepEqual(namesIn(''), []);
});

test('合格：北北桃、資本額 500 萬～未達 5 億、成立 15 年內、存續', async () => {
  const { qualifies } = await tool();
  const now = new Date('2026-12-08T00:00:00Z');
  assert.equal(qualifies(co(), now), true);
  assert.equal(qualifies(co({ 公司所在地: '臺中市西區假路1號' }), now), false, '北北桃以外');
  assert.equal(qualifies(co({ '資本總額(元)': '4,000,000' }), now), false, '未達 500 萬');
  assert.equal(qualifies(co({ '資本總額(元)': '500,000,000' }), now), false, '5 億以上');
  assert.equal(qualifies(co({ 核准設立日期: { year: 2010, month: 1, day: 1 } }), now), false, '成立 15 年以上');
  assert.equal(qualifies(co({ 核准設立日期: {} }), now), false, '查不到成立日');
  assert.equal(qualifies(co({ 登記現況: '解散' }), now), false);
  assert.equal(qualifies(null, now), false);
});

test('新舊合併：同一家留最新那則、超過 180 天的丟掉、統編不對的丟掉', async () => {
  const { mergeGov } = await tool();
  const prev = { 88000001: { kind: '參展補助', date: '2026-10-01', url: 'a' }, 88000002: { kind: '創投媒合', date: '2026-04-01', url: 'b' }, 123: { kind: '創投媒合', date: '2026-11-01' } };
  const fresh = { 88000001: { kind: '創投媒合', date: '2026-12-01', url: 'c' }, 88000003: { kind: '園區核准投資', date: '2026-11-11', url: 'd' } };
  const out = mergeGov(prev, fresh, '2026-12-08');
  assert.deepEqual(Object.keys(out).sort(), ['88000001', '88000003']);
  assert.equal(out['88000001'].kind, '創投媒合');
  assert.equal(out['88000001'].date, '2026-12-01');
});

test('網站的籤：「政府公告（種類 月/日）」，沒有的回空', () => {
  const { GovNews } = loadModules(['govnews']);
  GovNews._set({ gov: { 88000001: { kind: '創投媒合', date: '2026-12-08', url: 'x' } } });
  assert.deepEqual(GovNews.labelsOf('88000001'), ['政府公告（創投媒合 12/8）']);
  assert.deepEqual(GovNews.labelsOf('88000002'), []);
  assert.deepEqual(GovNews.labelsOf(''), []);
  assert.equal(GovNews.lookup('8800-0001').kind, '創投媒合');
});

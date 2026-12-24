'use strict';
// 國定假日表自動更新（版本 634）：tools/fetch-holidays.mjs 的解析（政府 CSV、鏡像 JSON）與整年檢查；不連網路
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../tools/fetch-holidays.mjs');

function yearDays(y, offSet, workSet) {
  const out = [];
  for (let d = new Date(Date.UTC(y, 0, 1)); d.getUTCFullYear() === y; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const wk = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    out.push({ iso, off: offSet[iso] !== undefined ? true : workSet.includes(iso) ? false : wk, name: offSet[iso] || '' });
  }
  return out;
}

test('政府 CSV（UTF-8 有 BOM）：2＝放假、0＝上班；整年才收，只留平日放假與週末補班', async () => {
  const { parseCsv, toYear } = await load();
  const off = { '2030-01-01': '開國紀念日', '2030-02-04': '春節', '2030-02-05': '春節', '2030-02-06': '春節', '2030-02-07': '春節' };
  const rows = yearDays(2030, off, ['2030-02-16']);
  const csv = `\uFEFF西元日期,星期,是否放假,備註\r\n${rows.map((r) => `${r.iso.replace(/-/g, '')},一,${r.off ? 2 : 0},${r.name}`).join('\r\n')}\r\n`;
  const days = parseCsv(Buffer.from(csv, 'utf8'));
  assert.equal(days.length, 365);
  const y = toYear(2030, days);
  assert.deepEqual(Object.keys(y.off), Object.keys(off));
  assert.equal(y.off['2030-02-05'], '春節');
  assert.deepEqual(y.work, ['2030-02-16']);
  assert.equal(toYear(2030, days.slice(0, 200)), null);   // 不是整年不收
  assert.deepEqual(parseCsv(Buffer.from('a,b,c\n1,2,3\n')), []);   // 表頭不對
});

test('鏡像 JSON：isHoliday 轉成同一個格式；一天平日放假都沒有＝抓壞了不收', async () => {
  const { parseMirror, toYear } = await load();
  const off = { '2030-01-01': '開國紀念日', '2030-02-04': '春節', '2030-02-05': '春節', '2030-02-06': '春節', '2030-02-07': '春節' };
  const arr = yearDays(2030, off, []).map((r) => ({ date: r.iso.replace(/-/g, ''), week: '一', isHoliday: r.off, description: r.name }));
  const y = toYear(2030, parseMirror(arr));
  assert.equal(Object.keys(y.off).length, 5);
  const plain = yearDays(2030, {}, []).map((r) => ({ date: r.iso.replace(/-/g, ''), isHoliday: r.off, description: '' }));
  assert.equal(toYear(2030, parseMirror(plain)), null);
  assert.deepEqual(parseMirror(null), []);
});

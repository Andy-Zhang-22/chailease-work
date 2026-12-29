// 公司介紹與消息（版本 738）：只收固定欄位、限長度、網址只收 https；併進設定時的規則。全部假資料。
const test = require('node:test');
const assert = require('node:assert');
const C = require('../assets/js/company-info.js');
const row = (x) => ({ taxId: '30000001', ok: true, what: '做假零件', ...x });

test('消息要有日期和 https 連結，缺一個就不收；新的在前、最多三則', () => {
  const n = (d, t, u) => ({ d, t, u });
  const c = C.clean(row({ news: [n('2026-01-02', '甲', 'https://a.test/1'), n('', '沒日期', 'https://a.test/2'), n('2026-03', '乙', 'https://a.test/3'), n('2026-05-05', '壞連結', 'javascript:alert(1)'), n('2026-02-02', '丙', 'https://a.test/4'), n('2025-02-02', '丁', 'https://a.test/5')] }));
  assert.deepStrictEqual(c.news.map((x) => x.t), ['乙', '丙', '甲']);
});
test('查得到卻沒寫在做什麼的不收；查不到的不帶內容', () => {
  assert.strictEqual(C.clean(row({ what: ' ' })), null);
  assert.strictEqual(C.clean({ what: '沒寫查不查得到' }), null);
  const c = C.clean(row({ ok: false, cust: '亂猜', src: ['https://a.test/'] }));
  assert.deepStrictEqual([c.ok, c.what, c.cust, c.news, c.src], [false, '', '', [], []]);
});
test('太長的截掉並加「…」', () => {
  const c = C.clean(row({ what: '長'.repeat(200) }));
  assert.strictEqual(c.what.length, 100); assert.ok(c.what.endsWith('…'));
});
test('併進設定：新的蓋舊的；沒帶拜訪內容的保留原本那份；clear 拿掉；格式不對略過', () => {
  const deep = { for: '2026-12-30', talk: [{ t: '聊這個', u: 'https://a.test/' }], ask: ['問這個'], care: [] };
  const a = C.merge({}, [row({ deep }), { taxId: '30000002', ok: false }, { taxId: '123', ok: true, what: 'x' }], 1000);
  assert.deepStrictEqual(a.n, { set: 2, ok: 1, no: 1, deep: 1, cleared: 0, bad: 1 });
  const b = C.merge(a.by, [row({ what: '改做別的' }), { taxId: '30000002', clear: true }], 2000);
  assert.strictEqual(b.by['30000001'].what, '改做別的'); assert.strictEqual(b.by['30000001'].at, 2000);
  assert.strictEqual(b.by['30000001'].deep.ask[0], '問這個');
  assert.ok(!b.by['30000002']); assert.strictEqual(b.n.cleared, 1);
});
test('過了拜訪那天，拜訪內容就不給', () => {
  const deep = { for: '2026-12-30', talk: [], ask: ['問這個'], care: [] };
  globalThis.localStorage = { getItem: () => JSON.stringify({ by: { 30000001: row({ at: 1, deep }) } }) };
  assert.ok(C.of('30000001', '2026-12-30').deep);
  assert.ok(!C.of('30000001', '2026-12-31').deep);
  assert.strictEqual(C.of('1234', '2026-12-30'), null);
  delete globalThis.localStorage;
});

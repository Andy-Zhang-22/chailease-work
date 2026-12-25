// 能不能做（版本 664）：照設定判斷的機器。規則是假的（真的規則只在使用者的同步設定，不進 repo）。
const test = require('node:test');
const assert = require('node:assert');
const Fit = require('../assets/js/fit.js');

const RAW = {
  v: 1, ratio: 0.5, creditCap: 900,
  heads: { ok: '可以', cond: '有條件', no: '不行' }, foot: '只是提醒',
  rules: [
    { if: { capMin: 7777 }, level: 'no', badge: '太大：{capital}', lines: [{ cap: '原因：', text: '資本額 {capital}' }] },
    { if: { flag: 'tagA' }, level: 'cond', quiet: true, badge: '有記號', lines: [{ if: { groupMin: 2 }, cap: '同老闆：', text: '{group} 家' }, { if: { groupMax: 1 }, cap: '同老闆：', text: '要問' }], ask: ['問甲'] },
    { if: { dealing: true, mine: false, text: '甲組' }, level: 'cond', badge: '甲組的', ask: ['問甲', '問乙'] },
    { if: { dealing: true, mine: false, textNot: '甲組' }, level: 'cond', badge: '別組的' },
    { if: { risk: '假警示' }, level: 'cond', badge: '有警示' },
    { if: { text: '(' }, level: 'no', badge: '壞掉的正規式不會中' },
  ],
  base: { sum: [{ if: { revenue: true }, text: '大概 {credit}' }], lines: [{ if: { revenue: true }, cap: '額度：', text: '{revenue} → {credit}' }, { if: { revenue: false }, cap: '額度：', text: '要問' }], ask: ['問丙'] },
};
const cfg = Fit.parse(JSON.stringify(RAW));
const ev = (f) => Fit.evaluate(cfg, { capital: 0, revenue: 0, dealing: false, mine: false, text: '', risks: [], flags: [], group: 0, ...f });

test('設定格式不對：不判斷', () => {
  assert.strictEqual(Fit.parse(''), null);
  assert.strictEqual(Fit.parse('{壞掉'), null);
  assert.strictEqual(Fit.parse({ rules: [] }), null, '沒有 heads');
  assert.strictEqual(Fit.parse({ heads: { ok: 'a', cond: 'b', no: 'c' } }), null, '沒有 rules');
  assert.strictEqual(Fit.evaluate(null, {}), null);
});

test('什麼都沒中：可以，額度照營業額算、有上限；沒填營業額寫要問', () => {
  let r = ev({ capital: 100, revenue: 1000 });
  assert.strictEqual(r.level, 'ok'); assert.strictEqual(r.head, '可以'); assert.deepStrictEqual(r.badges, []);
  assert.strictEqual(r.sum, '大概 500'); assert.deepStrictEqual(r.lines, [['額度：', '1,000 → 500']]); assert.deepStrictEqual(r.ask, ['問丙']);
  r = ev({ capital: 100, revenue: 5000 });
  assert.strictEqual(r.sum, '大概 900', '超過上限就寫上限');
  r = ev({ capital: 100 });
  assert.strictEqual(r.sum, ''); assert.deepStrictEqual(r.lines, [['額度：', '要問']]);
});

test('不行的：只列不行的原因，不接一般條件；資本額不明不算中', () => {
  const r = ev({ capital: 7777, revenue: 1000, flags: ['tagA'] });
  assert.strictEqual(r.level, 'no'); assert.strictEqual(r.head, '不行');
  assert.deepStrictEqual(r.badges.map((b) => b.text), ['太大：7,777']);
  assert.deepStrictEqual(r.lines, [['原因：', '資本額 7,777']]); assert.deepStrictEqual(r.ask, []);
  assert.strictEqual(ev({ capital: 7776 }).level, 'ok');
  assert.strictEqual(ev({ capital: 0 }).level, 'ok');
});

test('有條件的：照順序全列、要問的不重複；quiet 的卡片不標但結論寫得到', () => {
  const r = ev({ flags: ['tagA'], dealing: true, text: '跟甲組有本餘', group: 3, risks: ['⚠ 假警示'] });
  assert.strictEqual(r.level, 'cond');
  assert.deepStrictEqual(r.badges.map((b) => [b.text, !!b.quiet]), [['有記號', true], ['甲組的', false], ['有警示', false]]);
  assert.strictEqual(r.sum, '有記號；甲組的；有警示');
  assert.deepStrictEqual(r.lines, [['同老闆：', '3 家'], ['額度：', '要問']]);
  assert.deepStrictEqual(r.ask, ['問甲', '問乙', '問丙']);
  assert.deepStrictEqual(ev({ flags: ['tagA'] }).lines[0], ['同老闆：', '要問']);
});

test('往來：那句話對不上甲組的算別組；自己成交的不算；沒往來不算', () => {
  assert.deepStrictEqual(ev({ dealing: true, text: '本餘 300' }).badges.map((b) => b.text), ['別組的']);
  assert.strictEqual(ev({ dealing: true, mine: true, text: '跟甲組' }).level, 'ok');
  assert.strictEqual(ev({ dealing: false, text: '甲組' }).level, 'ok');
});

test('設定裡的字只當文字：太長的截掉、不認得的條件不理', () => {
  const c = Fit.parse({ heads: { ok: 'a', cond: 'b', no: 'c' }, rules: [{ if: { 亂寫: 1 }, level: '亂寫', badge: 'x'.repeat(100) }] });
  const r = Fit.evaluate(c, { capital: 1 });
  assert.strictEqual(r.level, 'cond', '等級不是 no 的都當有條件');
  assert.strictEqual(r.badges[0].text.length, 30);
});

// 能不能做（版本 666）：照設定判斷的機器。規則是假的（真的規則只在使用者的同步設定，不進 repo）。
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

// ── 讀訪談紀錄（版本 668）：設定與規則都是假的 ──
const RAW2 = {
  ...RAW,
  read: {
    cap: '紀錄寫的：', days: 30,
    slots: [
      { key: 'ask', cap: '要', kind: 'amount', re: '想借|開口', not: '甲行' },
      { key: 'ask', cap: '要', kind: 'amount', re: '\\d+\\s*期', side: 'any', gap: 8 },
      { key: 'rev', cap: '營業額', kind: 'amount', re: '營業額', not: '每月' },
      { key: 'why', cap: '用途', kind: 'text', re: '拿來', max: 20 },
      { key: 'when', cap: '何時', kind: 'text', re: '拿來|年前' },
      { key: 'bad', kind: 'flag', re: '假退票', not: '沒有假退票' },
      { key: 'x', cap: '壞', kind: 'text', re: '(' },
    ],
    rules: [
      { if: { askOver: true, noteNot: 'bad' }, level: 'cond', badge: '要 {ask}，超過 {credit}' },
      { if: { note: 'bad' }, level: 'no', badge: '假退票', lines: [{ cap: '那句：', text: '{note:why}／{revsrc}' }] },
    ],
  },
};
const cfg2 = Fit.parse(JSON.stringify(RAW2));
const ev2 = (logs, f) => Fit.evaluate(cfg2, { capital: 0, revenue: 0, dealing: false, mine: false, text: '', risks: [], flags: [], group: 0, notes: Fit.read(cfg2, logs, '2026-10-30'), ...f });

test('金額換成仟元：萬、千萬、億、E、國字；外幣不算；條列編號不黏進去', () => {
  const v = (t) => Fit.amounts(t).map((x) => x.v);
  assert.deepStrictEqual(v('要300萬'), [3000]);
  assert.deepStrictEqual(v('1,500萬、0.2E、三千萬、1億'), [15000, 20000, 30000, 100000]);
  assert.deepStrictEqual(v('營收1E3'), [130000]);
  assert.deepStrictEqual(v('準備200萬美金'), []);
  assert.deepStrictEqual(v('1.1000萬、20%保證金、48期'), [10000]);
  assert.deepStrictEqual(v('利率7%、3年期'), []);
});

test('讀紀錄：一句一句看、取最新一則；對不上的沒有；not 同一句有就不算；太舊的不看', () => {
  const logs = [
    { date: '2026-10-01', text: '老闆開口500萬，拿來買料' },
    { date: '2026-10-20', text: '甲行想借900萬沒過，他想借 300 萬，年前到位\n去年營業額2000萬，每月營業額150萬' },
    { date: '2026-08-01', text: '有假退票' },
  ];
  const n = Fit.read(cfg2, logs, '2026-10-30');
  assert.strictEqual(n.ask.value, 3000); assert.strictEqual(n.ask.date, '2026-10-20', '新的那一則先；同一句有甲行的不算');
  assert.strictEqual(n.rev.value, 20000);
  assert.strictEqual(n.why.text, '拿來買料', '新的沒寫就往舊的找');
  assert.strictEqual(n.bad, undefined, '超過 days 的紀錄不看');
  assert.strictEqual(n.x, undefined, '正規式壞掉的那一格不用');
  assert.deepStrictEqual(Fit.read(cfg2, [{ date: '2026-10-20', text: '沒人接' }], '2026-10-30'), {});
  assert.deepStrictEqual(Fit.read(cfg, logs, '2026-10-30'), {}, '設定沒有 read：什麼都不讀');
  assert.strictEqual(Fit.read(cfg2, [{ date: '2026-10-20', text: '1.800萬、36期' }], '2026-10-30').ask.value, 8000, 'side any：金額在關鍵字前面也算');
  assert.strictEqual(Fit.read(cfg2, [{ date: '2026-10-20', text: '想借錢但是公司資本額要先確認清楚才行 300萬' }], '2026-10-30').ask, undefined, '金額離關鍵字太遠不算');
});

test('讀到的進結論：沒填營業額用紀錄寫的；開口超過額度才提醒；兩個數字缺一個就不判斷', () => {
  let r = ev2([{ date: '2026-10-20', text: '想借300萬，去年營業額2000萬' }]);
  assert.strictEqual(r.level, 'cond'); assert.strictEqual(r.sum, '要 3,000，超過 900');   // 20,000 × 0.5 → 上限 900
  assert.deepStrictEqual(r.read, [['要', '3,000 仟', '2026-10-20'], ['營業額', '20,000 仟', '2026-10-20']]);
  assert.deepStrictEqual(r.lines, [['額度：', '20,000 → 900']]);
  r = ev2([{ date: '2026-10-20', text: '想借300萬' }]);
  assert.strictEqual(r.level, 'ok', '不知道營業額：不判斷超不超過'); assert.deepStrictEqual(r.lines, [['額度：', '要問']]);
  r = ev2([{ date: '2026-10-20', text: '想借50萬，去年營業額10萬' }], { revenue: 100000 });
  assert.strictEqual(r.level, 'ok', '自己填的營業額優先，沒超過');
  r = ev2([{ date: '2026-10-20', text: '去年營業額2000萬' }]);
  assert.strictEqual(r.level, 'ok'); assert.strictEqual(r.sum, '大概 900');
  r = ev2([]);
  assert.deepStrictEqual(r.read, []); assert.strictEqual(r.level, 'ok');
});

test('flag 只給規則用、不列出來；同一句話不重複列；{note:key}、{revsrc} 會帶進字裡', () => {
  const r = ev2([{ date: '2026-10-20', text: '有假退票，錢要拿來買料，去年營業額2000萬' }, { date: '2026-10-21', text: '沒有假退票' }]);
  assert.strictEqual(r.level, 'no');
  assert.deepStrictEqual(r.lines, [['那句：', '錢要拿來買料／（紀錄寫的）']]);
  assert.deepStrictEqual(r.read.map((x) => x[0]), ['營業額', '用途'], '「何時」跟「用途」是同一句，不重複');
});

test('整句的照原文引用（版本 686）：括號裡的逗號不切、括號成對、太長在頓號邊收尾、開頭的轉折詞與條列編號拿掉', () => {
  const one = (text) => ev2([{ date: '2026-10-20', text }]).read.find((x) => x[0] === '用途');
  assert.deepStrictEqual(one('約了下週，但錢要拿來做新品(推敲是明年，先收資料)，再聯絡'), ['用途', '「錢要拿來做新品(推敲是明年，先收資料)」', '2026-10-20']);
  assert.strictEqual(one('1.拿來買料(漏打括號\n下一行')[1], '「拿來買料(漏打括號)」', '括號沒收：到換行為止，補成對');
  const long = one('拿來買料、買設備、付工程款、發薪水、繳稅、還有很多很多很多很多的別的事情')[1];
  assert.ok(/…」$/.test(long) && long.length <= 24 && !/、…/.test(long), `太長：${long}`);
  assert.strictEqual(Fit.read(cfg2, [{ date: '2026-10-20', text: '甲行那筆(他想借900萬，沒過)' }], '2026-10-30').ask, undefined, '比對照舊一小句一小句：括號裡同一小句有 not 的還是不算');
});

test('版本 692：範圍取中間、月營收照設定的 mul 換成一年', () => {
  const v = (t) => Fit.amounts(t).map((a) => a.v);
  assert.deepStrictEqual(v('營業額2000-3000萬'), [25000]);
  assert.deepStrictEqual(v('營收0.2~0.3E'), [25000]);
  assert.deepStrictEqual(v('營收2000萬到3000萬'), [25000]);
  assert.deepStrictEqual(v('營收2,000-3,000萬'), [25000]);
  assert.deepStrictEqual(v('額度1000萬、24-36期'), [10000], '期數的範圍不是金額');
  assert.deepStrictEqual(v('10/2-3000萬'), [30000], '日期後面的不是範圍');
  assert.deepStrictEqual(v('3000-2000萬'), [20000], '前面比後面大的不當範圍');
  assert.deepStrictEqual(v('營收1E3'), [130000]);
  const c = Fit.parse({ rules: [], heads: { ok: 'a', cond: 'b', no: 'c' }, read: { slots: [
    { key: 'rev', cap: '營業額', kind: 'amount', re: '月營收', mul: 12 },
    { key: 'rev', cap: '營業額', kind: 'amount', re: '營收', not: '月營收' }] } });
  let n = Fit.read(c, [{ date: '2026-10-20', text: '月營收大概500萬' }], '2026-10-30');
  assert.strictEqual(n.rev.value, 60000); assert.strictEqual(n.rev.mul, 12);
  n = Fit.read(c, [{ date: '2026-10-20', text: '營收2000-3000萬' }], '2026-10-30');
  assert.strictEqual(n.rev.value, 25000); assert.strictEqual(n.rev.mul, undefined);
});

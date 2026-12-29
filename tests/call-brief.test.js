// 通話重點自動更新（版本 642）：挑誰重寫、送出去的資料、解析回覆、預算每期重算。全部假資料。
const test = require('node:test');
const assert = require('node:assert');

const load = () => import('../tools/call-brief.mjs');
const H = 3600000;
const NOW = Date.parse('2026-12-28T10:00:00+08:00');

const dump = () => ({
  records: [
    { id: 'a', company: '甲甲有限公司', taxId: '30000001', owner: '王大明', keyman: '李小姐', phoneRaw: '0912-333-444', addedDate: '2026-10-01', timeline: [{ date: '2026-10-01', text: '符合：剛得標' }] },
    { id: 'b', company: '乙乙有限公司', taxId: '30000002', phoneRaw: '', addedDate: '2026-12-27' },
    { id: 'c', company: '丙丙有限公司', taxId: '30000003', phoneRaw: '02-2222-3333', addedDate: '2026-11-01' },
    { id: 'd', company: '丁丁有限公司', taxId: '30000004', phoneRaw: '02-2222-3333', addedDate: '2026-12-20' },
  ],
  states: [{ recordId: 'a', outcome: 'contacted', nextDate: '2027-01-05', edits: { owner: '王大明' } }],
  logs: [
    { recordId: 'a', createdAt: NOW - 2 * H, date: '2026-12-28', who: 'boss', result: 'again', text: '老闆說月底再聯絡，手機 0912-333-444' },
    { recordId: 'c', createdAt: NOW - 1 * H, date: '2026-12-28', kind: 'note', text: '待辦：查本餘' },
    { recordId: 'c', createdAt: NOW - 3 * H, ghost: true, date: '2026-12-28', text: '只留著算數的' },
  ],
});
const briefBy = { a: { v: '排後面', at: NOW - 5 * H }, c: { v: '排後面', at: NOW - 5 * H }, d: { v: '排後面', at: NOW - 5 * H } };

test('挑誰重寫：整理後又記了通話的先，再來沒整理過的；備註、ghost 不算', async () => {
  const { pickTargets } = await load();
  const t = pickTargets(dump(), briefBy, { max: 10 });
  assert.deepStrictEqual(t.ids, ['a', 'b']);
  assert.strictEqual(t.changed, 1); assert.strictEqual(t.fresh, 1);
  assert.deepStrictEqual(pickTargets(dump(), briefBy, { max: 1 }).ids, ['a']);
});

test('送出去的資料：沒有電話號碼、KEYMAN、負責人全名；紀錄裡的電話遮掉', async () => {
  const { packetOf } = await load();
  const p = packetOf(dump(), 'a', briefBy.a);
  const s = JSON.stringify(p);
  assert.ok(!/0912/.test(s), s);
  assert.ok(!/李小姐/.test(s) && !/王大明/.test(s));
  assert.strictEqual(p.ownerSurname, '王');
  assert.strictEqual(p.hasPhone, true); assert.strictEqual(p.mobile, true);
  assert.strictEqual(p.nextDate, '2027-01-05');
  assert.strictEqual(p.logs.length, 1); assert.ok(/（電話）/.test(p.logs[0].text));
  assert.strictEqual(p.prev.v, '排後面');
  assert.strictEqual(packetOf(dump(), 'b').hasPhone, false);
});

test('解析回覆：取最後一段 JSON、建議要是五種之一、長度與電話都收斂', async () => {
  const { parseBrief } = await load();
  const b = parseBrief('想了一下……\n{"v":"現在打","when":"現在","why":"上週老闆說月底要進料","stuck":"老闆在忙","opener":"王董您好，打 0912-333-444 找您","boss":"會","bw":"老闆接過"}');
  assert.strictEqual(b.v, '現在打'); assert.strictEqual(b.when, ''); assert.strictEqual(b.boss, '會');
  assert.ok(!/0912/.test(b.opener));
  assert.strictEqual(parseBrief('{"v":"馬上打"}'), null);
  assert.strictEqual(parseBrief('沒有 JSON'), null);
  assert.strictEqual(parseBrief('{"v":"等到期再打","when":"2027-03","boss":"亂填"}').boss, '');
  assert.ok(parseBrief(`{"v":"排後面","why":"${'很長'.repeat(80)}"}`).why.length <= 60);
});

test('預算：每日、每期到上限就 0；到期不停、換期重算；換期那半天不跑', async () => {
  const { budgetLeft, addSpend, cycleStart, cycleSpent, inCycleGap } = await load();
  const at = (s) => Date.parse(`${s}+08:00`);
  assert.strictEqual(budgetLeft({ total: 0, days: {} }, NOW).usd, 6);
  assert.strictEqual(budgetLeft({ days: { '2026-12-28': 6 } }, NOW).usd, 0);
  assert.strictEqual(budgetLeft({ days: { '2026-12-20': 90 } }, NOW).usd, 0);
  assert.strictEqual(budgetLeft({ days: { '2026-12-20': 87 } }, NOW).usd, 3);
  // 週期：16 日～隔月 15 日，跨年也對
  assert.strictEqual(cycleStart(at('2026-12-28T10:00:00')), '2026-12-16');
  assert.strictEqual(cycleStart(at('2027-01-15T22:00:00')), '2026-12-16');
  assert.strictEqual(cycleStart(at('2027-01-16T00:30:00')), '2027-01-16');
  // 上一期用滿：到期前是 0，換期後從頭算；上一期的不算進來
  const full = { total: 90, days: { '2026-12-20': 80, '2027-01-15': 10 } };
  assert.strictEqual(budgetLeft(full, at('2027-01-15T18:00:00')).usd, 0);
  assert.strictEqual(budgetLeft(full, at('2027-01-16T12:40:00')).usd, 6);
  assert.strictEqual(cycleSpent(full, at('2027-01-16T12:40:00')), 0);
  // 換期那半天
  assert.ok(!inCycleGap(at('2027-01-15T22:59:00')) && inCycleGap(at('2027-01-15T23:00:00')) && inCycleGap(at('2027-01-16T11:59:00')) && !inCycleGap(at('2027-01-16T12:00:00')));
  assert.strictEqual(budgetLeft({}, at('2027-01-16T04:00:00')).usd, 0);
  const s = addSpend(addSpend({ total: 1, days: { '2026-10-01': 1 } }, NOW, 0.5), NOW, 0.25);
  assert.strictEqual(s.total, 1.75); assert.strictEqual(s.days['2026-12-28'], 0.75); assert.ok(!('2026-10-01' in s.days));
});

test('逐家重寫：剩下的預算不夠一家就不再問；401/400 整輪停', async () => {
  const { rewriteBriefs, PER_CALL_CAP } = await load();
  let calls = 0;
  const reply = { stop_reason: 'end_turn', usage: { input_tokens: 3000, output_tokens: 1500 }, content: [{ type: 'text', text: '{"v":"排後面","why":"沒新事件"}' }] };
  const client = { beta: { messages: { create: async () => { calls += 1; return reply; } } } };
  const ps = ['a', 'b', 'c'].map((id) => ({ id, prev: null }));
  let r = await rewriteBriefs(ps, { client, budgetUsd: 10, today: '2026-12-28' });
  assert.strictEqual(r.ok, 3); assert.strictEqual(calls, 3); assert.ok(r.usd > 0);
  calls = 0;
  r = await rewriteBriefs(ps, { client, budgetUsd: PER_CALL_CAP - 0.01, today: '2026-12-28' });
  assert.strictEqual(calls, 0); assert.ok(r.stopped);
  const bad = { beta: { messages: { create: async () => { calls += 1; const e = new Error('x'); e.status = 400; throw e; } } } };
  calls = 0;
  r = await rewriteBriefs(ps, { client: bad, budgetUsd: 10, today: '2026-12-28' });
  assert.strictEqual(calls, 1); assert.ok(/400/.test(r.stopped));
});

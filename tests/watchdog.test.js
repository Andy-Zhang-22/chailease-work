'use strict';
/*
 * 資料來源看門狗（版本 518）：tools/watchdog.mjs 什麼時候補跑、什麼時候不補、資料落後怎麼判斷。執行紀錄是假的，鍵名照 GitHub API。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ROOT } = require('./load');

const load = () => import(pathToFileURL(path.join(ROOT, 'tools/watchdog.mjs')).href);
// 台灣時間 → 毫秒
const at = (s) => Date.parse(`${s}+08:00`);
const run = (created, extra = {}) => ({ id: 1, created_at: new Date(at(created)).toISOString(), status: 'completed', conclusion: 'success', event: 'schedule', actor: { login: 'someone' }, ...extra });

test('每天的：到了該完成的時間還沒成功才補跑', async () => {
  const W = await load();
  const job = { every: 'day', due: 12 };
  assert.equal(W.judge(job, [run('2026-12-07T10:37:00')], at('2026-12-08T11:00:00')).state, 'wait');
  assert.equal(W.judge(job, [], at('2026-12-08T12:30:00')).state, 'dispatch');
  assert.equal(W.judge(job, [run('2026-12-08T10:37:00')], at('2026-12-08T12:30:00')).state, 'ok');
  // 昨天成功的不算今天
  assert.equal(W.judge(job, [run('2026-12-07T10:37:00')], at('2026-12-08T12:30:00')).state, 'dispatch');
  // 功能分支上試跑成功的不算
  assert.equal(W.judge(job, [run('2026-12-08T10:37:00', { head_branch: 'claude/some-fix' })], at('2026-12-08T12:30:00')).state, 'dispatch');
  assert.equal(W.judge(job, [run('2026-12-08T10:37:00', { head_branch: 'main' })], at('2026-12-08T12:30:00')).state, 'ok');
  // 今天失敗的也補
  assert.equal(W.judge(job, [run('2026-12-08T10:37:00', { conclusion: 'failure' })], at('2026-12-08T12:30:00')).state, 'dispatch');
});

test('正在跑的不補；機器人今天補過兩次還不成功就停', async () => {
  const W = await load();
  const job = { every: 'day', due: 10 };
  const now = at('2026-12-08T13:00:00');
  assert.equal(W.judge(job, [run('2026-12-08T12:50:00', { status: 'in_progress', conclusion: null })], now).state, 'running');
  const bot = (t) => run(t, { event: 'workflow_dispatch', conclusion: 'failure', triggering_actor: { login: 'github-actions[bot]' } });
  assert.equal(W.judge(job, [bot('2026-12-08T10:30:00')], now).state, 'dispatch');
  assert.equal(W.judge(job, [bot('2026-12-08T12:30:00'), bot('2026-12-08T10:30:00')], now).state, 'stuck');
});

test('每月的：當月排程日之後要有一次成功', async () => {
  const W = await load();
  const job = { every: 'month', day: 10, due: 13 };
  assert.equal(W.judge(job, [], at('2026-12-09T20:00:00')).state, 'wait');
  assert.equal(W.judge(job, [], at('2026-12-10T12:00:00')).state, 'wait');
  assert.equal(W.judge(job, [run('2026-11-10T16:51:00')], at('2026-12-10T14:00:00')).state, 'dispatch');
  assert.equal(W.judge(job, [run('2026-12-10T16:51:00')], at('2026-12-15T09:00:00')).state, 'ok');
  // 月初別的原因跑過（例如 push）不算這一期
  assert.equal(W.judge(job, [run('2026-12-05T14:00:00', { event: 'push' })], at('2026-12-15T09:00:00')).state, 'dispatch');
});

test('每週的：八天內要有一次成功', async () => {
  const W = await load();
  const job = { every: 'week', due: 0 };
  assert.equal(W.judge(job, [run('2026-12-07T02:16:00')], at('2026-12-14T09:00:00')).state, 'ok');
  assert.equal(W.judge(job, [run('2026-11-29T02:16:00')], at('2026-12-14T09:00:00')).state, 'dispatch');
});

test('收清冊那支：失敗就重跑那一次，重跑過還失敗就要人看', async () => {
  const W = await load();
  assert.equal(W.judgeRerun([]).state, 'ok');
  assert.equal(W.judgeRerun([run('2026-12-07T23:00:00')]).state, 'ok');
  const f = W.judgeRerun([run('2026-12-07T23:00:00', { id: 77, conclusion: 'failure' })]);
  assert.equal(f.state, 'rerun'); assert.equal(f.runId, 77);
  assert.equal(W.judgeRerun([run('2026-12-07T23:00:00', { conclusion: 'failure', run_attempt: 2 })]).state, 'stuck');
});

test('資料：標案看上一個上班日、清冊看上個月那期', async () => {
  const W = await load();
  assert.equal(W.lastWorkday(at('2026-12-07T11:00:00')), '2026-12-04');   // 週一 → 上週五
  assert.equal(W.lastWorkday(at('2026-12-08T11:00:00')), '2026-12-07');
  assert.equal(W.wantPeriod(at('2026-12-07T11:00:00')), '11511');
  assert.equal(W.wantPeriod(at('2027-01-07T11:00:00')), '11512');
  const by = (rows) => Object.fromEntries(rows.map((r) => [r.name, r.state]));
  const d = { pccLatest: '2026-12-04', cmpyLatest: '11510', bmsLatest: '11511', factoryPeriod: '11510' };
  let r = by(W.checkData(at('2026-12-07T11:00:00'), d));
  assert.equal(r['標案最新決標日'], 'ok');
  assert.equal(r['公司登記清冊'], 'wait');   // 8 日前還在等 Mac／公司電腦
  assert.equal(r['工廠清冊'], 'wait');
  r = by(W.checkData(at('2026-12-09T11:00:00'), d));
  assert.equal(r['標案最新決標日'], 'late');   // 應到 12/08，落後兩個上班日
  assert.equal(r['公司登記清冊'], 'late');
  assert.equal(r['商業登記清冊'], 'ok');
  r = by(W.checkData(at('2026-12-22T11:00:00'), { ...d, factoryPeriod: '11511' }));
  assert.equal(r['工廠清冊'], 'ok');
});

test('語法檢查抓得到壞掉的檔', async () => {
  const W = await load();
  const fs = require('node:fs');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-'));
  fs.writeFileSync(path.join(dir, 'good.mjs'), 'export const a = `x`;\n');
  fs.writeFileSync(path.join(dir, 'bad.mjs'), 'export const a = `x;\n');
  fs.writeFileSync(path.join(dir, 'bad.sh'), 'if then\n');
  fs.writeFileSync(path.join(dir, 'ok.py'), 'print(1)\n');
  assert.deepEqual(W.syntaxCheck(dir), ['bad.mjs', 'bad.sh']);
  assert.deepEqual(W.syntaxCheck(path.join(ROOT, 'tools')), []);
});

test('要盯的排程都真的存在', async () => {
  const W = await load();
  const fs = require('node:fs');
  for (const j of [...W.JOBS, ...W.RERUN_ON_FAIL]) assert.ok(fs.existsSync(path.join(ROOT, '.github/workflows', j.file)), j.file);
});

test('排程分支只多了 leads/ 資料就叫自動合併，有程式就不動', async () => {
  const W = await load();
  assert.equal(W.judgeLeadsMerge({ ahead_by: 0, files: [] }).state, 'ok');
  assert.equal(W.judgeLeadsMerge({ ahead_by: 3, files: [{ filename: 'leads/11511/a.csv' }, { filename: 'leads/index.json' }] }).state, 'merge');
  // 版本 611：有程式又有資料＝資料被卡住，要標出來；只有程式沒有資料才是正常等合併
  assert.equal(W.judgeLeadsMerge({ ahead_by: 2, files: [{ filename: 'leads/index.json' }, { filename: 'tools/x.mjs' }] }).state, 'late');
  assert.equal(W.judgeLeadsMerge({ ahead_by: 1, files: [{ filename: 'tools/x.mjs' }] }).state, 'ok');
});

test('一個月好幾次的（版本 525）：看今天以前最近的那一次', async () => {
  const W = await load();
  const job = { every: 'month', days: [3, 13, 20, 23], due: 13 };
  assert.equal(W.judge(job, [], at('2026-12-03T10:00:00')).state, 'wait');
  assert.equal(W.judge(job, [], at('2026-12-03T14:00:00')).state, 'dispatch');
  assert.equal(W.judge(job, [run('2026-12-03T11:00:00')], at('2026-12-10T09:00:00')).state, 'ok');
  assert.equal(W.judge(job, [run('2026-12-03T11:00:00')], at('2026-12-13T14:00:00')).state, 'dispatch');
  assert.equal(W.judge(job, [run('2026-12-13T11:00:00')], at('2026-12-20T09:00:00')).state, 'ok');
  assert.equal(W.judge(job, [run('2026-12-13T11:00:00')], at('2026-12-20T14:00:00')).state, 'dispatch');
});

/* ---------------- 版本 611：全系統查錯 ---------------- */

test('看門狗自己被拖到半夜才跑：看昨天那一期，沒成功就補', async () => {
  const W = await load();
  const job = { every: 'day', due: 12 };
  // 凌晨 2 點：昨天整天沒有成功 → 補跑（以前回「還沒到」，等於永遠不補）
  assert.equal(W.judge(job, [run('2026-12-06T10:00:00')], at('2026-12-08T02:00:00')).state, 'dispatch');
  assert.equal(W.judge(job, [run('2026-12-07T09:00:00', { conclusion: 'failure' })], at('2026-12-08T02:00:00')).state, 'dispatch');
  // 昨天有成功 → 等今天的
  assert.equal(W.judge(job, [run('2026-12-07T09:00:00')], at('2026-12-08T02:00:00')).state, 'wait');
  // 今天凌晨已經成功（手動提早觸發）→ 也不用補
  assert.equal(W.judge(job, [run('2026-12-08T00:30:00', { event: 'workflow_dispatch' })], at('2026-12-08T02:00:00')).state, 'wait');
  // 正在跑的不重複補
  assert.equal(W.judge(job, [run('2026-12-08T01:50:00', { status: 'in_progress', conclusion: null })], at('2026-12-08T02:00:00')).state, 'running');
});

test('程式合併時 push 觸發的那一次不算抓到資料', async () => {
  const W = await load();
  const job = { every: 'day', due: 12 };
  assert.equal(W.judge(job, [run('2026-12-08T10:00:00', { event: 'push' })], at('2026-12-08T12:30:00')).state, 'dispatch');
  assert.equal(W.judge(job, [run('2026-12-08T10:00:00', { event: 'workflow_dispatch' })], at('2026-12-08T12:30:00')).state, 'ok');
  // 一週兩次的工程款訴訟：五天內要有一次排程或手動的成功
  const law = W.JOBS.find((j) => j.file === 'weekly-lawsuit.yml');
  assert.equal(W.judge(law, [run('2026-12-21T07:52:00', { conclusion: 'failure' }), run('2026-12-17T16:52:00', { event: 'push' }), run('2026-12-14T08:00:00')], at('2026-12-23T13:23:00')).state, 'dispatch');
  assert.equal(W.judge(law, [run('2026-12-21T07:52:00')], at('2026-12-23T13:23:00')).state, 'ok');
});

test('每一支有排程的 workflow 不是在盯的清單裡，就是明列不用盯', async () => {
  const W = await load();
  const fs = require('node:fs');
  const dir = path.join(ROOT, '.github/workflows');
  const known = new Set([...W.JOBS.map((j) => j.file), ...W.RERUN_ON_FAIL.map((j) => j.file), ...W.UNWATCHED]);
  const scheduled = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f) && /^\s+schedule:/m.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.ok(scheduled.length >= 15, `找得到有排程的 workflow（${scheduled.length} 支）`);
  assert.deepEqual(scheduled.filter((f) => !known.has(f)), [], '新排程要加進 tools/watchdog.mjs 的 JOBS（或 UNWATCHED）');
});

test('晚上那次挑名單被拖到過午夜：挑今天的，不是後天', async () => {
  const L = await import(pathToFileURL(path.join(ROOT, 'tools/drive-lib.mjs')).href);
  assert.equal(L.feedDayOf('next', at('2026-12-23T21:07:00')), '2026-12-24', '準時跑：挑明天');
  assert.equal(L.feedDayOf('next', at('2026-12-23T23:59:00')), '2026-12-24');
  assert.equal(L.feedDayOf('next', at('2026-12-24T03:33:00')), '2026-12-24', '拖到凌晨：挑今天（以前會挑成 12/25）');
  assert.equal(L.feedDayOf('next', at('2026-12-24T11:59:00')), '2026-12-24');
  assert.equal(L.feedDayOf('next', at('2026-12-24T12:00:00')), '2026-12-25');
  assert.equal(L.feedDayOf('today', at('2026-12-24T03:33:00')), '2026-12-24');
  assert.equal(L.feedDayOf('2026-12-30', at('2026-12-24T03:33:00')), '2026-12-30');
  assert.equal(L.feedDayOf('亂打', at('2026-12-24T03:33:00')), '2026-12-24');
});

test('一天跑兩次的（生意新聞中午那次）：早上成功不算數，13 點後沒有中午以後的成功就補跑（版本 696）', async () => {
  const W = await load();
  const noon = W.JOBS.find((j) => j.file === 'daily-news.yml' && j.from === 12);
  assert.ok(noon);
  const at = (h, m = 0) => Date.UTC(2026, 11, 27, h - 8, m);   // 台灣 12/27 h 點
  const run = (h, extra = {}) => ({ status: 'completed', conclusion: 'success', event: 'schedule', head_branch: 'main', created_at: new Date(at(h)).toISOString(), ...extra });
  assert.equal(W.judge(noon, [run(9)], at(10, 23)).state, 'wait');        // 還沒到 13 點：不看
  assert.equal(W.judge(noon, [run(9)], at(13, 23)).state, 'dispatch');    // 只有早上那次 → 補跑
  assert.equal(W.judge(noon, [run(12, { created_at: new Date(at(12, 30)).toISOString() }), run(9)], at(13, 23)).state, 'ok');
  assert.equal(W.judge(noon, [run(15, { event: 'workflow_dispatch' }), run(9)], at(19, 23)).state, 'ok');
  // 早上那條不受影響
  const morning = W.JOBS.find((j) => j.file === 'daily-news.yml' && j.from == null);
  assert.equal(W.judge(morning, [run(9)], at(13, 23)).state, 'ok');
});

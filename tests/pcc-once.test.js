const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const load = () => import('../tools/pcc-once.mjs');
const now = Date.parse('2026-12-29T01:40:00Z');   // 台灣 09:40
const opts = { now, branch: 'b', self: 9 };
const run = (o) => ({ id: 1, head_branch: 'b', conclusion: 'success', created_at: '2026-12-28T21:31:00Z', ...o });   // 台灣 12/29 05:31
const getter = (runs, steps) => async (p) => (p.includes('/workflows/') ? { workflow_runs: runs } : { jobs: [{ steps }] });

test('今天完整跑完過一次：跳過', async () => {
  const { shouldSkip, DONE_STEP } = await load();
  assert.equal((await shouldSkip(getter([run()], [{ name: DONE_STEP, conclusion: 'success' }]), opts)).skip, true);
});

test('失敗、沒抓齊、昨天的、別的分支、自己這次、查不到紀錄：都照跑', async () => {
  const { shouldSkip, DONE_STEP } = await load();
  const ok = [{ name: DONE_STEP, conclusion: 'success' }];
  for (const o of [{ conclusion: 'failure' }, { conclusion: null }, { created_at: '2026-12-28T15:59:00Z' }, { head_branch: 'main' }, { id: 9 }]) {
    assert.equal((await shouldSkip(getter([run(o)], ok), opts)).skip, false, JSON.stringify(o));
  }
  assert.equal((await shouldSkip(getter([run()], [{ name: DONE_STEP, conclusion: 'skipped' }]), opts)).skip, false);
  assert.equal((await shouldSkip(getter([run()], []), opts)).skip, false, '跳過的那次不算跑完');
  assert.equal((await shouldSkip(async () => { throw new Error('HTTP 500'); }, opts)).skip, false);
});

test('workflow 裡的步驟名稱跟程式認的一樣', async () => {
  const { DONE_STEP } = await load();
  const yml = fs.readFileSync(path.join(__dirname, '../.github/workflows/fetch-pcc.yml'), 'utf8');
  assert.ok(yml.includes(`- name: ${DONE_STEP}\n`));
  assert.ok(yml.includes("needs.check.outputs.skip != 'yes'"));
});

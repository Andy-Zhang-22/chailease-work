'use strict';
/*
 * 後台寫回前釘版本（版本 543）：雲端硬碟一個檔最多永久保留 200 個版本，滿了寫回會 403。
 * 釘之前放掉最舊的釘選，只留最新 PIN_KEEP 個。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ROOT } = require('./load');

const lib = () => import(pathToFileURL(path.join(ROOT, 'tools', 'drive-lib.mjs')).href);
const revs = (pinned, loose = 0) => [
  ...Array.from({ length: pinned }, (_, i) => ({ id: `p${i}`, keepForever: true })),
  ...Array.from({ length: loose }, (_, i) => ({ id: `l${i}`, keepForever: false })),
  { id: 'now', keepForever: false },
];

test('釘選沒滿就不放掉', async () => {
  const { unpinPlan } = await lib();
  assert.deepEqual(unpinPlan(revs(10, 5), 150), []);
  assert.deepEqual(unpinPlan([], 150), []);
});

test('釘選滿了放掉最舊的，留下 keep-1 個再加這次的', async () => {
  const { unpinPlan, PIN_KEEP } = await lib();
  assert.equal(PIN_KEEP, 30);
  const drop = unpinPlan(revs(200, 3), 150);
  assert.equal(drop.length, 51);
  assert.equal(drop[0], 'p0');
  assert.equal(drop[50], 'p50');
  assert.ok(!drop.includes('now'));
});

test('最新那個本來就釘著的不算在要放掉的裡', async () => {
  const { unpinPlan } = await lib();
  const list = revs(149);
  list[list.length - 1].keepForever = true;
  assert.deepEqual(unpinPlan(list, 150), []);
});

test('預設留 30 個：現在 150 個釘選，第一次放掉最舊的 121 個（加上這次剛好 30）', async () => {
  const { unpinPlan } = await lib();
  const drop = unpinPlan(revs(150, 2));
  assert.equal(drop.length, 121);
  assert.equal(drop[0], 'p0');
  assert.equal(drop[120], 'p120');
});

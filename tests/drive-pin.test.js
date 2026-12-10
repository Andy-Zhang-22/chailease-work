'use strict';
/** 雲端硬碟釘選版本快滿時放掉最舊的（版本 543） */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
let revisionsToUnpin;
test.before(async () => { ({ revisionsToUnpin } = await import(path.join(__dirname, '..', 'tools', 'drive-lib.mjs'))); });

const mk = (n, pinned) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, keepForever: pinned(i) }));

test('還沒快滿就不動', () => {
  assert.deepEqual(revisionsToUnpin(mk(100, () => true)), []);
});

test('釘滿 200 個時放掉最舊的，留最近 150 個加最新', () => {
  const revs = mk(201, () => true); // 前 200 個已釘、最新那個也算進來
  const out = revisionsToUnpin(revs);
  assert.equal(out.length, 50);
  assert.equal(out[0], 'r0');
  assert.equal(out[49], 'r49');
});

test('沒釘的版本不算、也不動', () => {
  const revs = mk(400, (i) => i % 2 === 0); // 200 個釘住，穿插沒釘的
  const out = revisionsToUnpin(revs);
  assert.ok(out.every((id) => Number(id.slice(1)) % 2 === 0));
  assert.equal(out.length, 200 - 150);
});

'use strict';
/*
 * 後台程式（tools/*.mjs）的語法檢查（版本 515）。
 * 版本 507 合併時 feed-drive.mjs 少了一個反引號，單元測試和 e2e 都沒跑到這支，
 * 結果每日新名單、drive-list 的後台全部會在啟動時就壞掉。這裡對每一支跑 node --check。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ROOT } = require('./load');

test('tools/*.mjs 語法都正確', () => {
  const dir = path.join(ROOT, 'tools');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs'));
  assert.ok(files.length > 0);
  for (const f of files) {
    assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', path.join(dir, f)], { stdio: 'pipe' }), `${f} 語法錯誤`);
  }
});

// 版本 516：Mac 上跑的 shell 腳本（pcc-daily.sh、gcis-monthly.sh…）也用 bash -n 檢查
test('tools/*.sh 語法都正確', () => {
  const dir = path.join(ROOT, 'tools');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sh'))) {
    assert.doesNotThrow(() => execFileSync('bash', ['-n', path.join(dir, f)], { stdio: 'pipe' }), `${f} 語法錯誤`);
  }
});

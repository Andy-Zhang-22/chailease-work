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

// 版本 611：網站的程式不能用舊 iPhone 不認得的寫法——正則的 lookbehind（(?<= 與 (?<!）在 iOS 16.4 以前是語法錯誤，整支檔載不起來
test('網站程式沒有用正則 lookbehind', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', 'assets', 'js');
  const bad = [];
  fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !f.endsWith('.min.js')).forEach((f) => {
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;                // 註解
      const code = line.replace(/\/\/.*$/, '');                    // 行尾註解
      if (/\(\?<[=!]/.test(code)) bad.push(`${f}:${i + 1}`);
    });
  });
  assert.deepEqual(bad, []);
});

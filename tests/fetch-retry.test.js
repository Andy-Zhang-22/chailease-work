'use strict';
/*
 * 抓資料的重試（版本 549）：上市櫃開放資料斷線或 5xx 要等一下再試、404 不重試；
 * 產業名單的整份下載後面兩次等久一點。不連網，用假的 fetch。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ROOT } = require('./load');

const listedUrl = pathToFileURL(path.join(ROOT, 'tools/fetch-listed.mjs')).href;
const industryUrl = pathToFileURL(path.join(ROOT, 'tools/fetch-industry.mjs')).href;

/*
 * 重試時程式會 console.log「下載失敗…」。node --test 的子行程用 stdout 回傳測試結果，
 * 這些字跟結果交錯時偶爾會讓整支檔案變成「Unable to deserialize cloned data」失敗（PR #496 的 CI 遇過一次），
 * 所以這支測試裡先把 console.log 關掉。
 */
const realLog = console.log;
test.beforeEach(() => { console.log = () => {}; });
test.afterEach(() => { console.log = realLog; });

function fakeFetch(answers) {
  const calls = [];
  const f = async (url) => {
    calls.push(url);
    const a = answers[Math.min(calls.length - 1, answers.length - 1)];
    if (a instanceof Error) throw a;
    return { ok: a.status < 400, status: a.status, text: async () => a.body || '' };
  };
  f.calls = calls;
  return f;
}

test('上市櫃：斷線、5xx 會重試，成功就回資料', async () => {
  const { getJson } = await import(listedUrl);
  const real = globalThis.fetch;
  try {
    const f = fakeFetch([new TypeError('fetch failed'), { status: 525, body: 'cloudflare' }, { status: 200, body: '[{"a":1}]' }]);
    globalThis.fetch = f;
    const rows = await getJson('https://example.test/x', [0, 0, 0]);
    assert.deepEqual(rows, [{ a: 1 }]);
    assert.equal(f.calls.length, 3);
  } finally { globalThis.fetch = real; }
});

test('上市櫃：試滿 4 次還是失敗就丟錯；404 第一次就放棄', async () => {
  const { getJson } = await import(listedUrl);
  const real = globalThis.fetch;
  try {
    const f = fakeFetch([new TypeError('fetch failed')]);
    globalThis.fetch = f;
    await assert.rejects(getJson('https://example.test/x', [0, 0, 0]), /fetch failed/);
    assert.equal(f.calls.length, 4);

    const g = fakeFetch([{ status: 404, body: 'nope' }]);
    globalThis.fetch = g;
    await assert.rejects(getJson('https://example.test/x', [0, 0, 0]), /HTTP 404/);
    assert.equal(g.calls.length, 1);
  } finally { globalThis.fetch = real; }
});

test('上市櫃：哪些錯會重試', async () => {
  const { retryable } = await import(listedUrl);
  const http = (s) => Object.assign(new Error(`HTTP ${s}`), { status: s });
  assert.equal(retryable(new TypeError('fetch failed')), true);
  assert.equal(retryable(new Error('terminated')), true);
  assert.equal(retryable(http(503)), true);
  assert.equal(retryable(http(525)), true);
  assert.equal(retryable(http(429)), true);
  assert.equal(retryable(http(404)), false);
  assert.equal(retryable(new SyntaxError('Unexpected token')), false);
});

test('產業名單：整份下載的等待秒數，前三次照舊、後面拉長', async () => {
  const { retryWaitSec } = await import(industryUrl);
  assert.deepEqual([1, 2, 3, 4, 5].map(retryWaitSec), [4, 8, 16, 60, 120]);
});

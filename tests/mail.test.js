'use strict';
/*
 * 用 Gmail 寄應備資料清單（版本 607）：範本帶入、組信（中文主旨、內文）、寄出與錯誤。全部假公司、假信箱。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const decode = (raw) => Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

test('範本：沒存過用預設；{公司}{稱呼}{署名} 換掉', () => {
  const { Mail } = loadModules(['mail']);
  const t = Mail.template();
  assert.match(t.body, /公司變更登記表/);
  assert.equal(Mail.fill('{稱呼}您好，{公司}｜{署名}{不認得}', { 公司: '測試甲有限公司', 稱呼: '王先生', 署名: '小張' }), '王先生您好，測試甲有限公司｜小張{不認得}');
});

test('存過的範本優先；壞掉的回預設', () => {
  const w = loadModules(['mail']);
  w.localStorage.setItem('mail-docs-template', JSON.stringify({ subject: 'S {公司}', body: 'B', sign: 'X' }));
  assert.deepEqual({ ...w.Mail.template() }, { subject: 'S {公司}', body: 'B', sign: 'X' });
  w.localStorage.setItem('mail-docs-template', '{壞');
  assert.match(w.Mail.template().body, /公司變更登記表/);
});

test('組信：中文主旨編碼、內文 UTF-8 解得回來', () => {
  const { Mail } = loadModules(['mail'], { btoa: (s) => Buffer.from(s, 'binary').toString('base64') });
  const raw = Mail.buildRaw({ to: 'test@example.com', subject: '申請應備資料｜測試甲', body: '第一行\n第二行' });
  assert.match(raw, /^[A-Za-z0-9_-]+$/);
  const msg = decode(raw);
  assert.match(msg, /^To: test@example\.com\r\n/);
  const subj = msg.match(/Subject: =\?UTF-8\?B\?([^?]+)\?=/)[1];
  assert.equal(Buffer.from(subj, 'base64').toString('utf8'), '申請應備資料｜測試甲');
  const body = msg.split('\r\n\r\n')[1].replace(/\r\n/g, '');
  assert.equal(Buffer.from(body, 'base64').toString('utf8'), '第一行\r\n第二行');
});

test('寄出：打 Gmail API；信箱不對不寄；API 沒開講清楚', async () => {
  const calls = [];
  let reply = { ok: true, status: 200, text: async () => '' };
  const fetch = async (url, opt) => { calls.push([url, JSON.parse(opt.body)]); return reply; };
  const { Mail } = loadModules(['mail'], { fetch, btoa: (s) => Buffer.from(s, 'binary').toString('base64') });
  assert.equal(await Mail.send({ to: 'a@example.com', subject: 's', body: 'b' }, 'tok'), true);
  assert.match(calls[0][0], /gmail\/v1\/users\/me\/messages\/send$/);
  assert.ok(calls[0][1].raw);
  await assert.rejects(Mail.send({ to: '不是信箱', subject: 's', body: 'b' }, 'tok'), /信箱看起來不對/);
  reply = { ok: false, status: 403, text: async () => 'accessNotConfigured' };
  await assert.rejects(Mail.send({ to: 'a@example.com', subject: 's', body: 'b' }, 'tok'), /Gmail API/);
});

/*
 * 用自己的 Gmail 寄應備資料清單（版本 607；使用者 2026/12/22 同意「詳細頁按一下就用你的 Gmail 寄出範本信，寄過的會記在那家的紀錄裡」）。
 *
 * 沒有後端：跟雲端同步同一把 Google 授權，第一次寄時多要 gmail.send（只能寄信，讀不到信箱），
 * 瀏覽器直接打 Gmail API 寄出，寄件人就是使用者自己的 Gmail，寄件備份也在他的 Gmail。
 * 範本存在會同步的設定（mail-docs-template），手機、電腦一樣；範本、收件人都不進 repo。
 * 這支只組信、寄信；寄完記一筆備註（不算通數）由 app.js 做。
 */
(function (global) {
  'use strict';

  const ON_KEY = 'gmail-on';
  const TEMPLATE_KEY = 'mail-docs-template';
  const TO_KEY = 'mail-docs-to';
  const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

  /** 預設範本：一般週轉金申請常見的文件，使用者改成自己的版本後存起來 */
  const DEFAULT = {
    subject: '申請應備資料｜{公司}',
    body: [
      '{稱呼} 您好：',
      '',
      '謝謝您撥空，以下是申請需要準備的資料，備齊後拍照或掃描回傳給我即可：',
      '',
      '1. 公司變更登記表（最新一期）',
      '2. 負責人身分證正反面',
      '3. 近一年營業稅申報書（401）',
      '4. 近兩年營利事業所得稅申報書或財務報表',
      '5. 近六個月公司主要往來銀行存摺（封面＋內頁）',
      '6. 目前銀行、租賃的借款明細',
      '',
      '有任何問題隨時打給我，謝謝！',
      '',
      '{署名}',
    ].join('\n'),
    sign: '',
  };

  const read = (k) => { try { return global.localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const isOn = () => read(ON_KEY) === '1';
  const setOn = (on) => { try { if (on) global.localStorage.setItem(ON_KEY, '1'); else global.localStorage.removeItem(ON_KEY); } catch (e) { /* 無痕 */ } };

  /** 現在的範本（存過的優先，沒存過用預設） */
  function template() {
    try {
      const t = JSON.parse(read(TEMPLATE_KEY) || 'null');
      if (t && t.body) return { subject: t.subject || DEFAULT.subject, body: t.body, sign: t.sign || '' };
    } catch (e) { /* 壞掉就用預設 */ }
    return { ...DEFAULT };
  }
  /** 每家上次寄到哪個信箱：{ recordId: email } */
  function toMap() { try { return JSON.parse(read(TO_KEY) || '{}') || {}; } catch (e) { return {}; } }

  /** 把 {公司}{稱呼}{負責人}{署名} 換掉 */
  function fill(text, vars) {
    return String(text || '').replace(/\{(公司|稱呼|負責人|署名)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : ''));
  }

  const isEmail = (s) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(s || '').trim());

  /* ---------------- 組信（RFC 2822，UTF-8） ---------------- */

  function b64utf8(str) {
    const bytes = unescape(encodeURIComponent(str));
    return global.btoa ? global.btoa(bytes) : Buffer.from(bytes, 'binary').toString('base64');
  }
  const b64url = (b64) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  /** 標頭裡的中文：=?UTF-8?B?…?= */
  const encHeader = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64utf8(s)}?=`);

  /** @returns {string} Gmail API 要的 raw（base64url） */
  function buildRaw({ to, subject, body }) {
    const lines = [
      `To: ${String(to).trim()}`,
      `Subject: ${encHeader(String(subject || ''))}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      b64utf8(String(body || '').replace(/\r?\n/g, '\r\n')).replace(/(.{76})/g, '$1\r\n'),
    ];
    return b64url(b64utf8(lines.join('\r\n')));
  }

  async function send({ to, subject, body }, token) {
    if (!isEmail(to)) throw new Error('收件信箱看起來不對');
    const res = await fetch(SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: buildRaw({ to, subject, body }) }),
    });
    if (res.ok) return true;
    const text = await res.text().catch(() => '');
    if (res.status === 401) throw new Error('Google 授權過期，請再按一次寄出');
    if (res.status === 403 && /accessNotConfigured|has not been used|is disabled|SERVICE_DISABLED/.test(text)) {
      throw new Error('你的 Google Cloud 專案還沒啟用「Gmail API」：到主控台「API 和服務 → 程式庫」搜尋 Gmail API 按啟用');
    }
    if (res.status === 403) throw new Error('還沒允許用 Gmail 寄信，請再按一次寄出，同意畫面上勾「代表您傳送電子郵件」');
    throw new Error(`Gmail 寄不出去（${res.status}）${text ? `：${text.slice(0, 100)}` : ''}`);
  }

  global.Mail = { ON_KEY, TEMPLATE_KEY, TO_KEY, DEFAULT, isOn, setOn, template, toMap, fill, isEmail, buildRaw, send };
})(window);

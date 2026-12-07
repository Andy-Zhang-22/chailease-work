/*
 * 政府標案「近年每年得標金額」（版本 508；使用者 2026/12/07 問「你看的到得標廠商近三年的年度得標金額嗎」→ 試算後「好，你試試」）。
 *
 * 資料來源：g0v 標案 API（pcc-api.openfun.app）用統編查一家公司所有的標案（/api/searchbycompanyid，2018 年起），
 * 需要時再查單一標案的明細（/api/tender）。用統編查到的不只是得標的，連「去投標但沒得標」的也在裡面，
 * 而且一個標案分好幾項、由好幾家各得一項的，記錄上的決標金額是整案的總額。所以照試算時講好的規則算：
 *   1. 只算它自己得標的案子（搜尋結果裡這家公司的名稱有出現在「決標品項:…:得標廠商」底下）。
 *   2. 一案只有它一家得標 → 用整案的決標金額；好幾家各得一項 → 查明細，只加它自己那幾項的決標金額。
 *   3. 同一案的「更正決標公告」只算一次（同機關＋同案號留最新那筆）。
 *   4. 續約算一筆新合約；變更設計（案號結尾 -Z01 這種、或標題有「變更」）另外列，不算進新合約。
 *   5. 預約、開口、單價決標的契約，金額是上限、實際做多少請多少，另外記一個數字，畫面上講明。
 *   年份看決標日期。只留近四個年度（今年到今天＋前三年）。
 *
 * 後台（tools/pcc-yearly.mjs，每天在「每日政府標案得標」那支 workflow 裡跑）算好放 leads/pcc/yearly.json；
 * 詳細頁沒有的（剛得標、後台還沒輪到），瀏覽器自己用同一套規則現算一次、存在這台裝置。
 * 這支同時給瀏覽器（window.PccYearly）跟 Node（module.exports）用，規則只寫一份。
 */
(function (global) {
  'use strict';

  const BASE = 'https://pcc-api.openfun.app';
  const AWARD_TYPE = /^(更正)?決標公告$/;
  const CHANGE_RE = /變更/;
  const CHANGE_JOB = /-Z\d+$/i;
  const OPEN_RE = /開口|預約|單價/;
  const KEEP_YEARS = 4;   // 今年＋前三年

  const parseAmount = (s) => { const d = String(s == null ? '' : s).replace(/[^\d]/g, ''); return d ? Number(d) : 0; };
  const isoOf = (n) => { const s = String(n || '').replace(/\D/g, ''); return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : ''; };

  /** 搜尋結果的一筆 → 這家公司在這案裡的名稱（用統編對到「投標廠商N:廠商代碼」，再找同一個 N 的「廠商名稱」） */
  function myNameOf(rec, taxId) {
    const c = (rec.brief && rec.brief.companies) || {};
    const idKeys = (c.id_key && c.id_key[taxId]) || [];
    const nums = idKeys.map((k) => (String(k).match(/投標廠商(\d+):廠商代碼$/) || [])[1]).filter(Boolean);
    const nameKey = c.name_key || {};
    for (const n of nums) {
      const want = `投標廠商:投標廠商${n}:廠商名稱`;
      const hit = Object.keys(nameKey).find((name) => (nameKey[name] || []).includes(want));
      if (hit) return hit;
    }
    return '';
  }
  /** 這案有哪幾家得標（名稱） */
  function winnersOf(rec) {
    const nameKey = (rec.brief && rec.brief.companies && rec.brief.companies.name_key) || {};
    return Object.keys(nameKey).filter((name) => (nameKey[name] || []).some((k) => /得標廠商\d+:得標廠商$/.test(k)));
  }

  /**
   * 搜尋結果（所有頁的 records）→ 這家公司得標的案子。
   * 回 [{ key, date, year, title, unitId, job, filename, change, open, amount, needDetail, myName }]；
   * needDetail＝好幾家分項得標或記錄上沒有金額，要查明細才知道它自己拿多少。
   */
  function wonCases(records, taxId) {
    const tax = String(taxId || '').replace(/\D/g, '');
    const latest = new Map();
    (records || []).forEach((r) => {
      if (!r || !AWARD_TYPE.test(String((r.brief && r.brief.type) || ''))) return;
      const key = `${r.unit_id || ''}|${r.job_number || ''}`;
      const have = latest.get(key);
      if (!have || Number(r.date) > Number(have.date) || (Number(r.date) === Number(have.date) && String(r.filename) > String(have.filename))) latest.set(key, r);
    });
    const out = [];
    latest.forEach((r, key) => {
      const myName = myNameOf(r, tax);
      if (!myName) return;
      const winners = winnersOf(r);
      if (!winners.includes(myName)) return;   // 去投標但沒得標
      const title = String((r.brief && r.brief.title) || '');
      const date = isoOf(r.date);
      const total = parseAmount(r.award_amount);
      const single = winners.length === 1;
      out.push({ key, date, year: Number(date.slice(0, 4)) || 0, title, unitId: String(r.unit_id || ''), job: String(r.job_number || ''), filename: String(r.filename || ''),
        change: CHANGE_JOB.test(String(r.job_number || '')) || CHANGE_RE.test(title), open: OPEN_RE.test(title),
        amount: single && total ? total : null, needDetail: !(single && total), myName });
    });
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  /** 標案明細（detail 物件）→ 這家公司自己得標的那幾項決標金額加總 */
  function amountFromDetail(detail, myName) {
    let sum = 0;
    Object.keys(detail || {}).forEach((k) => {
      const m = k.match(/^決標品項:第(\d+)品項:得標廠商(\d+):得標廠商$/);
      if (!m || String(detail[k]).trim() !== myName) return;
      sum += parseAmount(detail[`決標品項:第${m[1]}品項:得標廠商${m[2]}:決標金額`]);
    });
    return sum;
  }

  /** 得標的案子（金額都有了）→ { y: { 年: { n 新合約金額, c 件數, o 其中預約／開口的金額, x 變更設計金額, xc 件數 } } } */
  function summarize(cases, today) {
    const thisYear = Number(String(today || '').slice(0, 4)) || new Date().getFullYear();
    const y = {};
    (cases || []).forEach((c) => {
      if (!c.year || c.year < thisYear - (KEEP_YEARS - 1) || c.year > thisYear) return;
      const b = y[c.year] || (y[c.year] = { n: 0, c: 0, o: 0, x: 0, xc: 0 });
      const amt = Number(c.amount) || 0;
      if (c.change) { b.x += amt; b.xc += 1; } else { b.n += amt; b.c += 1; if (c.open) b.o += amt; }
    });
    return { y };
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /**
   * 一家公司從頭算一次。getJson(url) → 物件（失敗丟錯誤或回 null）。任何一次請求失敗就整家放棄（回 null），不存半套。
   * 回 { at: 'YYYY-MM-DD', y: {...}, calls: 請求次數 }
   */
  async function compute(taxId, getJson, opts) {
    const o = opts || {};
    const gap = o.gapMs == null ? 1000 : o.gapMs;
    const wait = o.sleep || sleep;
    const base = o.base || BASE;
    const tax = String(taxId || '').replace(/\D/g, '');
    if (tax.length !== 8) return null;
    let calls = 0;
    const get = async (url) => { if (calls) await wait(gap); calls += 1; const j = await getJson(url); if (!j || j.error) throw new Error('API 沒回資料'); return j; };
    try {
      let records = [];
      for (let page = 1; page <= 30; page += 1) {
        const j = await get(`${base}/api/searchbycompanyid?query=${tax}&page=${page}`);
        records = records.concat(j.records || []);
        if (page >= (Number(j.total_pages) || 1)) break;
      }
      const cases = wonCases(records, tax);
      const today = o.today || new Date().toISOString().slice(0, 10);
      const floorYear = Number(today.slice(0, 4)) - (KEEP_YEARS - 1);
      for (const c of cases) {
        if (!c.needDetail || c.year < floorYear) continue;
        const t = await get(`${base}/api/tender?unit_id=${encodeURIComponent(c.unitId)}&job_number=${encodeURIComponent(c.job)}`);
        const hit = (t.records || []).find((x) => x.filename === c.filename);
        c.amount = hit ? amountFromDetail(hit.detail, c.myName) : 0;
      }
      return { at: today, ...summarize(cases, today), calls };
    } catch (e) {
      return null;
    }
  }

  const wan = (n) => {
    const v = Number(n) || 0;
    if (v >= 1e8) return `${(Math.round(v / 1e7) / 10).toLocaleString()} 億`;
    return `${Math.round(v / 1e4).toLocaleString()} 萬`;
  };

  /**
   * 詳細頁那幾行。asOf：資料算到哪一天（今年寫「到 M/D」）。回 { main, note }；一件都沒有回 null。
   * 例：main「📊 近年得標（只算它自己得標的）：2026 到 12/4 7,166 萬（5 件）｜2025 6,970 萬（6 件）｜…」
   */
  function lines(s, today) {
    if (!s || !s.y) return null;
    const thisYear = Number(String(today || s.at || '').slice(0, 4)) || new Date().getFullYear();
    const years = [];
    for (let yr = thisYear; yr > thisYear - KEEP_YEARS; yr -= 1) years.push(yr);
    const any = years.some((yr) => s.y[yr] && (s.y[yr].c || s.y[yr].xc));
    if (!any) return { main: `📊 近年得標：${years[years.length - 1]} 年以來沒有查到它自己得標的政府標案`, note: '' };
    const at = String(s.at || '');
    const md = at ? `${Number(at.slice(5, 7))}/${Number(at.slice(8, 10))}` : '';
    const part = (yr) => {
      const b = s.y[yr];
      const label = yr === thisYear && md ? `${yr} 到 ${md}` : `${yr}`;
      return b && b.c ? `${label} ${wan(b.n)}（${b.c} 件）` : `${label} 0`;
    };
    const chg = years.filter((yr) => s.y[yr] && s.y[yr].xc).map((yr) => `${yr} ${wan(s.y[yr].x)}`);
    const totalNew = years.reduce((t, yr) => t + ((s.y[yr] && s.y[yr].n) || 0), 0);
    const totalOpen = years.reduce((t, yr) => t + ((s.y[yr] && s.y[yr].o) || 0), 0);
    const notes = [];
    if (chg.length) notes.push(`另有變更設計追加（沒算進上面）：${chg.join('、')}`);
    if (totalNew && totalOpen / totalNew >= 0.5) notes.push('大多是預約／開口契約，金額是上限、實際做多少請多少，會跨年施工');
    else if (totalOpen) notes.push(`其中 ${wan(totalOpen)} 是預約／開口契約（金額是上限）`);
    return { main: `📊 近年得標（只算它自己得標的）：${years.map(part).join('｜')}`, note: notes.join('；') };
  }

  const api = { BASE, KEEP_YEARS, parseAmount, wonCases, amountFromDetail, summarize, compute, lines, wan };
  global.PccYearly = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * 標案條件（版本 605；使用者 2026/12/22 問「每個標案的收付款條件你可以透過歐噴資料庫看的到嗎」「我想知道標案的條件細節」→ 試算後「合併」）。
 *
 * 試算（12/22，8 件北北桃公司 12 月剛得標的工程案）：歐噴標案 API（pcc-api.openfun.app）的招標公告、決標公告欄位裡
 *   讀得到（8/8）：押標金、履約期限（工期）、有沒有依物價指數調整、後續擴充、得標廠商的履約起迄（預估）。
 *   讀不到（0/8）：預付款、估驗請款方式、保留款、履約保證金比例——寫在契約草案，要廠商帳號＋工商憑證付費領標，不能自動化。
 * 所以詳細頁每件得標案下面：讀得到的照公告寫；估驗與保證金、保留款只給「估算」，講明是一般慣例、實際看契約。
 *
 * 資料怎麼拿：打開詳細頁時，瀏覽器用統編查這家的標案（/api/searchbycompanyid，最新的在前，看第一頁），
 * 用「標案名稱＋決標年月」對到近三件，再查每件的明細（/api/tender），取最後一筆招標公告與這家得標的決標公告。
 * 查到的存在這台裝置（localStorage），同一件不重查。這支同時給瀏覽器（window.TenderTerms）跟 Node 測試用。
 */
(function (global) {
  'use strict';

  const BASE = 'https://pcc-api.openfun.app';
  const CACHE_KEY = 'pcc-terms-live-v1';
  const AWARD_TYPE = /^(更正)?決標公告$/;
  const NOTICE_TYPE = /招標公告$/;
  const OPEN_RE = /開口|預約|單價/;

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const suffix = (d, re) => { const k = Object.keys(d || {}).find((x) => re.test(x)); return k ? clean(d[k]) : ''; };

  /**
   * 金額文字 → 元。「新臺幣145萬元整」1450000、「236萬元」2360000、「貳佰參拾萬元(2,300,000)」2300000、「2,259,000」2259000、「650000」650000。
   * 有括號裡的阿拉伯數字就用括號裡的；否則第一個數字，後面接「萬」就乘一萬。沒有數字回 0。
   */
  function money(s) {
    const t = clean(s);
    const par = t.match(/[（(]\s*([\d,]+)\s*[)）]/);
    if (par) return Number(par[1].replace(/,/g, '')) || 0;
    const m = t.match(/([\d,]+(?:\.\d+)?)\s*(億|萬)?/);
    if (!m) return 0;
    const n = Number(m[1].replace(/,/g, '')) || 0;
    return Math.round(m[2] === '億' ? n * 1e8 : m[2] === '萬' ? n * 1e4 : n);
  }

  /** 後續擴充的文字常夾法條（第18條第4項），只認後面接「元」的金額；沒有回 0 */
  function extMoney(s) {
    const m = clean(s).match(/([\d,]+(?:\.\d+)?)\s*(億|萬)?\s*元/);
    if (!m) return 0;
    const n = Number(m[1].replace(/,/g, '')) || 0;
    return Math.round(m[2] === '億' ? n * 1e8 : m[2] === '萬' ? n * 1e4 : n);
  }

  /** 民國或西元日期 → YYYY-MM-DD；壞的回空字串 */
  function iso(s) {
    const m = String(s || '').match(/(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
    if (!m) return '';
    let y = Number(m[1]); if (y < 1911) y += 1911;
    const mo = Number(m[2]); const d = Number(m[3]);
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return '';
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  /**
   * 招標公告的 detail、決標公告的 detail、這家的統編 → 原始條件（照公告原文，只修空白）。
   * { bond: 押標金額度, bondNeed: 是否須繳納押標金, period: 履約期限, price: 物價指數調整, ext: 後續擴充, run: 這家的履約起迄日期 }
   */
  function rawOf(notice, award, taxId) {
    const n = notice || {};
    const r = {
      bond: suffix(n, /押標金額度$/), bondNeed: suffix(n, /是否須繳納押標金$/), period: suffix(n, /:履約期限$/),
      price: suffix(n, /契約是否訂有依物價指數調整價金規定$/), ext: suffix(n, /:後續擴充$/), run: '',
    };
    if (!r.price) r.price = suffix(award, /契約是否訂有依物價指數調整價金規定$/);
    const tax = String(taxId || '').replace(/\D/g, '');
    const vend = {};
    Object.keys(award || {}).forEach((k) => {
      const m = k.match(/^投標廠商:投標廠商(\d+):(.+)$/);
      if (m) (vend[m[1]] = vend[m[1]] || {})[m[2]] = award[k];
    });
    const me = Object.values(vend).find((v) => String(v['廠商代碼'] || '').replace(/\D/g, '') === tax && clean(v['是否得標']) === '是');
    if (me) r.run = clean(me['履約起迄日期']);
    return r;
  }

  /** 履約期限 → { days, unit: '日曆天'｜'工作天' }；「開工之日起300日內竣工」300 日曆天、「120工作天」120 工作天；寫日期的回 null */
  function daysOf(period) {
    const m = clean(period).match(/(?:^|[^月\d])(\d{1,4})\s*(工作天|日曆天|個?日曆日|日|天)/);   // 版本 611：不用 lookbehind（iPhone 系統 16.4 以前不認得，整支檔會載不起來）   // 「9月30日前」是日期不是工期
    if (!m) return null;
    return { days: Number(m[1]), unit: m[2] === '工作天' ? '工作天' : '日曆天' };
  }

  const monthsBetween = (a, b) => {
    if (!a || !b) return 0;
    const d = (Date.parse(b) - Date.parse(a)) / 86400000;
    return d > 0 ? Math.max(1, Math.round(d / 30.4)) : 0;
  };

  /** 原始條件＋這家的決標金額（元）＋標案名稱 → 要顯示的數字。估算的都標 est。 */
  function parse(raw, amount, tender) {
    const r = raw || {};
    const free = /^否/.test(r.bondNeed) && !money(r.bond);
    const d = daysOf(r.period);
    const runs = String(r.run || '').split(/[－\-~～至]/).map(iso).filter(Boolean);
    const start = runs[0] || ''; const end = runs[1] || '';
    let months = monthsBetween(start, end);
    if (!months && d) months = Math.max(1, Math.round(d.days / (d.unit === '工作天' ? 22 : 30.4)));
    const amt = Number(amount) || 0;
    const extText = r.ext && !/^否/.test(r.ext) ? r.ext : '';
    return {
      bond: free ? 0 : money(r.bond), bondFree: free,
      days: d, period: r.period || '', start, end, months,
      price: /^是/.test(r.price) ? true : /^否/.test(r.price) ? false : null,
      ext: extText ? (extMoney(extText) || -1) : 0,
      open: OPEN_RE.test(String(tender || '')),
      est: amt > 0 ? {
        monthly: months ? Math.round(amt / months) : 0,
        perfLo: Math.round(amt * 0.05), perfHi: Math.round(amt * 0.1), retain: Math.round(amt * 0.05),
      } : null,
    };
  }

  const ym = (s) => (s ? `${s.slice(0, 4)}/${s.slice(5, 7)}` : '');

  /** 顯示兩行：讀得到的條件、估算。fmt(元) → 金額字串（詳細頁用仟元）。都沒有就回 [] */
  function lines(raw, amount, tender, fmt) {
    const f = fmt || ((n) => `${Math.round(n / 1000).toLocaleString('en-US')} 仟`);
    const p = parse(raw, amount, tender);
    const a = [];
    if (p.bondFree) a.push('免押標金'); else if (p.bond) a.push(`押標金 ${f(p.bond)}`);
    if (p.days) a.push(`工期 ${p.days.days} ${p.days.unit}`);
    else if (p.period) a.push(`履約期限 ${p.period.length > 40 ? `${p.period.slice(0, 40)}…` : p.period}`);
    if (p.start && p.end) a.push(`履約 ${ym(p.start)}～${ym(p.end)}`);
    if (p.price != null) a.push(`物價調整：${p.price ? '有' : '無'}`);
    if (p.ext > 0) a.push(`後續擴充 ${f(p.ext)}`); else if (p.ext < 0) a.push('有後續擴充');
    const out = [];
    if (a.length) out.push(`📋 條件：${a.join('・')}`);
    if (p.est && (a.length || p.months)) {
      const e = [];
      if (p.est.monthly) e.push(`每月估驗約 ${f(p.est.monthly)}${p.open ? '（開口契約，看派工）' : ''}`);
      e.push(`履約保證金約 ${f(p.est.perfLo)}～${f(p.est.perfHi)}`);
      e.push(`保留款約 ${f(p.est.retain)}`);
      out.push(`🧮 估算：${e.join('・')}（一般慣例：保證金契約 5～10%、每期估驗保留 5%，實際看契約）`);
    }
    return out;
  }

  /** 近三件的一件 { tender, y, m } 對搜尋結果的一筆：標案名稱一樣、公告在決標後 0～3 個月內（沒有年月就只比名稱） */
  function sameCase(item, rec) {
    const t = clean(item.tender);
    if (!t || clean(rec.brief && rec.brief.title) !== t) return false;
    if (!(item.y && item.m)) return true;
    // 近三件記的是決標日期，搜尋結果的日期是公告日（常晚幾天、跨月）；同名的續約隔年又一件，所以只認決標後 0～3 個月內公告的
    const dt = String(rec.date || '');
    const gap = (Number(dt.slice(0, 4)) - item.y) * 12 + (Number(dt.slice(4, 6)) - item.m);
    return gap >= 0 && gap <= 3;
  }

  const keyOf = (item) => `${clean(item.tender)}|${item.y || ''}-${item.m || ''}`;

  function cacheLoad() { try { return JSON.parse(global.localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function cacheSave(c) {
    try {
      const keys = Object.keys(c).sort((x, y) => (String(c[x].at) < String(c[y].at) ? 1 : -1));
      keys.slice(200).forEach((k) => delete c[k]);   // 最多留 200 家
      global.localStorage.setItem(CACHE_KEY, JSON.stringify(c));
    } catch (e) { /* 存不了就只顯示這次 */ }
  }
  /** 存在這台裝置的：統編 → { 件的 key: raw } */
  function cached(taxId) { const c = cacheLoad()[String(taxId || '').replace(/\D/g, '')]; return (c && c.by) || {}; }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const runs = new Map();

  /**
   * 查一家的近三件條件。items：[{ tender, y, m }]；getJson(url) → 物件或 null。回 { 件的 key: raw }（查不到的不放）。
   * 已存過的件不重查；任何一次請求失敗就停，已查到的照存。
   */
  async function fetchFor(taxId, items, getJson, opts) {
    const o = opts || {};
    const tax = String(taxId || '').replace(/\D/g, '');
    if (tax.length !== 8) return {};
    const have = cached(tax);
    const todo = (items || []).filter((x) => x && x.tender && !have[keyOf(x)]);
    if (!todo.length) return have;
    const gap = o.gapMs == null ? 600 : o.gapMs;
    const wait = o.sleep || sleep;
    const base = o.base || BASE;
    const got = { ...have };
    let calls = 0;
    const get = async (url) => { if (calls) await wait(gap); calls += 1; const j = await getJson(url); return j && !j.error ? j : null; };
    const s = await get(`${base}/api/searchbycompanyid?query=${tax}`);
    if (s) {
      for (const it of todo) {
        const rec = (s.records || []).find((r) => AWARD_TYPE.test(String((r.brief || {}).type || '')) && sameCase(it, r));
        if (!rec) { got[keyOf(it)] = {}; continue; }   // 搜尋第一頁沒有這件：記成查過，不每次重查
        const t = await get(`${base}/api/tender?unit_id=${encodeURIComponent(rec.unit_id)}&job_number=${encodeURIComponent(rec.job_number)}`);
        if (!t) break;
        const recs = t.records || [];
        const award = (recs.find((x) => x.filename === rec.filename) || recs.filter((x) => AWARD_TYPE.test(String((x.brief || {}).type || ''))).pop() || {}).detail;
        const notice = (recs.filter((x) => NOTICE_TYPE.test(String((x.brief || {}).type || '')) && Number(x.date) <= Number(rec.date)).pop() || {}).detail;
        if (!notice && !award) continue;
        got[keyOf(it)] = rawOf(notice, award, tax);
      }
    }
    if (Object.keys(got).length > Object.keys(have).length) {
      const c = cacheLoad();
      c[tax] = { at: o.today || new Date().toISOString().slice(0, 10), by: got };
      cacheSave(c);
    }
    return got;
  }

  /** 瀏覽器用：同一家同時只查一次 */
  function live(taxId, items) {
    const t = String(taxId || '').replace(/\D/g, '');
    if (runs.has(t)) return runs.get(t);
    const run = fetchFor(t, items, (url) => fetch(url, { headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null))
      .catch(() => cached(t));
    runs.set(t, run);
    run.finally(() => runs.delete(t));
    return run;
  }

  const api = { BASE, CACHE_KEY, money, extMoney, iso, rawOf, daysOf, parse, lines, sameCase, keyOf, cached, fetchFor, live };
  global.TenderTerms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

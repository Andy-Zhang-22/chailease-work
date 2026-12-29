/*
 * 主力名單的公司介紹與消息（版本 738）。使用者 2026/12/29 看了對話裡查的拜訪資料後問「那為什麼我的系統上沒這些資訊」→「主力名單也都查」
 * →「簡單來說要查的是我有機會跟他合作的」。Claude 分批上網查，結果存在會同步的設定 company-info（使用者的雲端硬碟，不放公開的 repo），
 * 後台用 drive-list.yml 的 kind=info 寫：
 *   { at, by: { 統編: { at, ok, what, cust, news: [{ d, t, u }], src: [網址], deep: { for, talk: [{ t, u }], ask: [字], care: [字] } } } }
 *   what＝在做什麼、cust＝客戶是誰、news＝最近消息（日期、一句話、連結）；ok=false＝網路上查不到，照實寫查不到。
 *   deep＝有約拜訪的前一晚查的（for＝拜訪那天）：可以聊的、可以問的、要注意的；過了那天就不顯示。
 * 內容是網路上查到的文字，只收固定欄位、限長度、網址只收 https，只當文字顯示，不會當成指令。不改狀態、日期、排序。
 */
(function (root) {
  'use strict';
  const KEY = 'company-info';
  const DAY = /^\d{4}-\d{2}(-\d{2})?$/;
  const cut = (x, n) => { const s = String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
  const url = (u) => { const s = String(u || '').trim(); return s.length <= 600 && /^https:\/\/[^\s"'<>]+$/.test(s) ? s : ''; };
  const arr = (x) => (Array.isArray(x) ? x : []);
  const texts = (x, n, len) => arr(x).map((t) => cut(t, len)).filter(Boolean).slice(0, n);
  const taxOf = (t) => { const k = String(t || '').replace(/\D/g, ''); return k.length === 8 ? k : ''; };

  function cleanDeep(d) {
    if (!d || typeof d !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(d.for || '')) return null;
    const out = {
      for: d.for,
      talk: arr(d.talk).map((x) => ({ t: cut(x && x.t, 90), u: url(x && x.u) })).filter((x) => x.t).slice(0, 4),
      ask: texts(d.ask, 3, 60),
      care: texts(d.care, 2, 90),
    };
    return out.talk.length || out.ask.length || out.care.length ? out : null;
  }
  /** 一家整理成固定的樣子；不合格（沒寫查不查得到、查得到卻沒寫在做什麼）回 null */
  function clean(x) {
    if (!x || typeof x !== 'object' || typeof x.ok !== 'boolean') return null;
    const what = cut(x.what, 100);
    if (x.ok && !what) return null;
    const deep = cleanDeep(x.deep);
    return {
      at: Number(x.at) || 0,
      ok: x.ok,
      what: x.ok ? what : '',
      cust: x.ok ? cut(x.cust, 80) : '',
      // 消息一定要有日期和連結，缺一個就不收；新的在前面
      news: x.ok ? arr(x.news).map((n) => ({ d: DAY.test((n && n.d) || '') ? n.d : '', t: cut(n && n.t, 80), u: url(n && n.u) })).filter((n) => n.d && n.t && n.u).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 3) : [],
      src: x.ok ? arr(x.src).map(url).filter(Boolean).slice(0, 2) : [],
      ...(deep ? { deep } : {}),
    };
  }
  /** 後台併進設定用：rows＝[{ taxId, … }]；沒帶 deep 的保留原本那份，clear: true＝拿掉那一家 */
  function merge(by, rows, now) {
    const out = { ...(by || {}) }; const n = { set: 0, ok: 0, no: 0, deep: 0, cleared: 0, bad: 0 };
    for (const r of arr(rows)) {
      const tax = taxOf(r && r.taxId);
      if (tax && r.clear === true) { if (out[tax]) { delete out[tax]; n.cleared += 1; } continue; }
      const c = tax ? clean({ ...r, at: now }) : null;
      if (!c) { n.bad += 1; continue; }
      const old = out[tax] && cleanDeep(out[tax].deep);
      if (!c.deep && old) c.deep = old;
      out[tax] = c; n.set += 1; n[c.ok ? 'ok' : 'no'] += 1; if (r.deep && c.deep) n.deep += 1;
    }
    return { by: out, n };
  }
  let cache = { raw: null, by: {} };
  function all() {
    let raw = '';
    try { raw = root.localStorage.getItem(KEY) || ''; } catch (e) { raw = ''; }
    if (raw !== cache.raw) {
      let by = {};
      try { const j = JSON.parse(raw || 'null'); if (j && j.by && typeof j.by === 'object') by = j.by; } catch (e) { by = {}; }
      cache = { raw, by };
    }
    return cache.by;
  }
  /** 這一家查到的；today 給了，過期的拜訪內容就拿掉 */
  function of(tax, today) {
    const k = taxOf(tax);
    const c = k ? clean(all()[k]) : null;
    if (c && c.deep && today && c.deep.for < today) delete c.deep;
    return c;
  }
  root.CompanyInfo = { KEY, clean, merge, all, of };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CompanyInfo;
}(typeof window !== 'undefined' ? window : globalThis));

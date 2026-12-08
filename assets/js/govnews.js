/*
 * 政府公告（版本 535）：歐噴「全政府公告全文搜尋」裡，提到公司在創投媒合會找資金、拿參展補助、進科學園區獲准投資的公司。
 * 使用者 12/08 問歐噴金鑰還能用什麼 → 實測後建議只盯這三種公告做一顆小籤 → 「做」。
 * 資料由 GitHub Actions 每月抓好放 leads/govnews/index.json（tools/fetch-govnews.mjs），只有統編、公告種類、日期、網址：
 *   { gov: { 統編: { kind: '創投媒合', date: 'YYYY-MM-DD', url } }, counts: {…} }；只留北北桃、資本額 500 萬～5 億、成立 15 年內。
 * 找名單合併頁、每日新名單的卡片標「政府公告（創投媒合 12/08）」；只是籤，不改排序、不算需求證據。
 * 名單上聯絡過的老客戶，之後出現在這種公告上，也標「📈 有新變化」（app.js pubEventsOf）。
 */
(function (global) {
  const URL = 'leads/govnews/index.json';
  let data = null;
  let loading = null;
  function ensureData() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = (async () => {
      const res = await fetch(`${URL}?t=${Math.floor(Date.now() / 3600000)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
      return data;
    })();
    loading.catch(() => { loading = null; });   // 抓不到當沒有，下次再試
    return loading;
  }
  const clean = (t) => String(t || '').replace(/\D/g, '');
  /** 統編 → { kind, date, url }，沒有回 null */
  function lookup(taxId) {
    const tax = clean(taxId);
    if (!data || !data.gov || !/^\d{8}$/.test(tax)) return null;
    return Object.prototype.hasOwnProperty.call(data.gov, tax) ? data.gov[tax] : null;
  }
  const md = (d) => { const m = String(d || '').match(/^\d{4}-(\d{2})-(\d{2})/); return m ? `${+m[1]}/${+m[2]}` : ''; };
  /** 合併頁、卡片的訊號字 */
  function labelsOf(taxId) {
    const x = lookup(taxId);
    return x && x.kind ? [`政府公告（${x.kind}${md(x.date) ? ` ${md(x.date)}` : ''}）`] : [];
  }
  const info = () => (data ? { at: data.generatedAt, counts: data.counts || {} } : null);
  const _set = (d) => { data = d; loading = null; };   // 測試用
  global.GovNews = { ensureData, lookup, labelsOf, info, _set };
})(window);

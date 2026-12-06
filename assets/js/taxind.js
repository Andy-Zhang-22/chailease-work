/*
 * 稅籍行業（版本 491）：統編 → 財政部稅籍檔的主行業（6 碼代號），補上動保、政府標案、出進口、登記清冊本來沒有的行業。
 * 使用者 2026/12/06：「給我工程業、貿易業、ai有相關的硬體製造業」→ 看了試算「好，營造廠放回來，其他都照你説的做」。
 * 資料由 GitHub Actions 每月抓好放 leads/taxind/index.json（tools/fetch-taxind.mjs），只有統編與行業代號：
 *   { names: { 代號: 行業名稱 }, by: { 統編: 代號 } }
 * 網站拿來判斷「目標行業」（app.js targetIndOf）。抓不到就當沒有，照原本的行業欄。
 */
(function (global) {
  const URL = 'leads/taxind/index.json';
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
    loading.catch(() => { loading = null; });
    return loading;
  }
  const clean = (t) => String(t || '').replace(/\D/g, '');
  /** 統編 → 行業代號（6 碼字串）；沒有回空字串 */
  const codeOf = (taxId) => { const t = clean(taxId); return (data && data.by && /^\d{8}$/.test(t) && data.by[t]) || ''; };
  /** 行業代號 → 稅籍的行業名稱 */
  const nameOf = (code) => (data && data.names && data.names[code]) || '';
  const info = () => (data ? { at: data.generatedAt, total: data.total || 0 } : null);
  const _set = (d) => { data = d; loading = null; };   // 測試用
  global.TaxInd = { ensureData, codeOf, nameOf, info, _set };
})(window);

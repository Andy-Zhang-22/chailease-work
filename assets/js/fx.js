/*
 * 可談外幣（版本 523）：董監事有境外公司（薩摩亞、英屬維京群島、塞席爾…）當法人代表的公司，老闆在海外多半有控股公司、帳常走 OBU。
 * 使用者 12/08：「我們中租可以服務美金 歐元 人民幣 日圓 港幣 新加坡幣，但須要撥款到客戶的OBU帳戶去」「我想找這類型的客戶」
 * → 看了試算「好」「請做」。資料由 GitHub Actions 每月查好放 leads/fx/index.json（tools/fetch-fx.mjs），只有統編與地名：
 *   { fx: { 統編: '薩摩亞' }, counts: {…} }；外商、上市櫃與關係企業在那邊就排除了。
 * 找名單合併頁、每日新名單的卡片標「可談外幣（薩摩亞商）」；只是籤，不改排序、不算需求證據。
 */
(function (global) {
  const URL = 'leads/fx/index.json';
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
  /** 統編 → 境外地名（薩摩亞、英屬維京群島…），沒有回空字串 */
  function havenOf(taxId) {
    const tax = clean(taxId);
    if (!data || !data.fx || !/^\d{8}$/.test(tax)) return '';
    return Object.prototype.hasOwnProperty.call(data.fx, tax) ? String(data.fx[tax] || '') : '';
  }
  /** 合併頁、卡片的訊號字 */
  function labelsOf(taxId) {
    const h = havenOf(taxId);
    return h ? [`可談外幣（${h}商）`] : [];
  }
  const info = () => (data ? { at: data.generatedAt, counts: data.counts || {} } : null);
  const _set = (d) => { data = d; loading = null; };   // 測試用
  global.Fx = { ensureData, havenOf, labelsOf, info, _set };
})(window);

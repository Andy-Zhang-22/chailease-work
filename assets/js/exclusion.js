/*
 * 排除訊號（版本 481）：政府採購拒絕往來廠商、違反勞基法欠薪（第 22、23 條）。
 * 使用者 12/05 問「票信那些」能不能加進來判斷 → 公開資料做得到的只有這兩種（票信、重大欠稅不公開）。
 * 資料由 GitHub Actions 每月抓好放 leads/exclusion/index.json（tools/fetch-exclusion.mjs），只有統編與日期：
 *   { reject: { 統編: 停權到期日 }, wage: { 統編: { d: 最近處分日, n: 幾次, city } } }
 * 每日新名單直接剔除；找名單合併頁、名單卡片標「⚠」。只提醒，不替使用者改狀態、分級、禁止推廣。
 */
(function (global) {
  const URL = 'leads/exclusion/index.json';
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
  /** 統編 → { reject: { until } | null, wage: { d, n, city } | null }；都沒有回 null */
  function lookup(taxId) {
    const tax = clean(taxId);
    if (!data || !/^\d{8}$/.test(tax)) return null;
    const reject = data.reject && Object.prototype.hasOwnProperty.call(data.reject, tax) ? { until: data.reject[tax] || '' } : null;
    const wage = (data.wage && data.wage[tax]) || null;
    return reject || wage ? { reject, wage } : null;
  }
  const ym = (iso) => String(iso || '').slice(0, 7).replace('-', '/');
  /** 卡片、合併頁的訊號字（都以「⚠ 」開頭，每日新名單看到就剔除） */
  function labelsOf(taxId) {
    const x = lookup(taxId);
    if (!x) return [];
    return [
      x.reject ? '⚠ 拒絕往來廠商' : '',
      x.wage ? `⚠ 欠薪（違反勞基法 ${ym(x.wage.d)}）` : '',
    ].filter(Boolean);
  }
  /** 滑過去看的說明 */
  function titleOf(taxId) {
    const x = lookup(taxId);
    if (!x) return '';
    return [
      x.reject ? `政府採購法刊登拒絕往來廠商${x.reject.until ? `，停權到 ${x.reject.until}` : ''}（工程會公告）` : '',
      x.wage ? `${x.wage.city}勞工局公布違反勞動基準法第 22、23 條（工資給付、發放）${x.wage.n > 1 ? ` ${x.wage.n} 次` : ''}，最近一次 ${x.wage.d}` : '',
    ].filter(Boolean).join('；');
  }
  const info = () => (data ? { at: data.generatedAt, counts: data.counts || {} } : null);
  // 測試用：直接塞資料
  const _set = (d) => { data = d; loading = null; };
  global.Exclusion = { ensureData, lookup, labelsOf, titleOf, info, _set };
})(window);

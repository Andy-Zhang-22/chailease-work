/*
 * 工程款訴訟（版本 561）。使用者 12/17：「客戶如果告他的合作廠商，跟工程款有關係的，是不是也是個明確的訊號」
 * → 試算後「你先全抓下來，作為一個訊號讓我參考」「我這樣更能精準判斷客戶是否有這些東西」。
 * 資料：司法院裁判書查詢系統，臺北／士林／新北／桃園地院案由「給付工程款」的民事裁判，每週抓（tools/fetch-lawsuit.mjs）
 *   leads/lawsuit/index.json：{ generatedAt, cases: [[法院, 日期, 案號, 階段 F｜J｜O, 請求金額(元), [原告公司], [被告公司]]] }
 *   F＝剛起訴（補繳裁判費／審查庭裁定，起訴後幾週內就公開）、J＝判決、O＝其他裁定。只有公司，沒有個人。
 * 用公司全名對（公司名稱全國不重複；裁判書沒有統編）。名單上寫簡稱的對不到。
 * 只是參考用的籤：不改排序、不算需求證據、不剔除、不替使用者改狀態。
 *   原告＝有一筆工程款卡在別人那裡（可能缺週轉）；被告＝被人討工程款（付款有狀況，自己判斷）。
 */
(function (global) {
  const URL = 'leads/lawsuit/index.json';
  const COURT = { TPD: '臺北地院', SLD: '士林地院', PCD: '新北地院', TYD: '桃園地院' };
  const KIND = { F: '剛起訴', J: '判決', O: '審理中的裁定' };
  let data = null;
  let byName = null;
  let loading = null;
  const nameKey = (s) => String(s || '').replace(/[\s\u3000]+/g, '').replace(/[（(].*$/, '').replace(/台/g, '臺');
  function index(d) {
    data = d || null; byName = new Map();
    ((d && d.cases) || []).forEach((c) => {
      const row = { court: c[0], date: c[1], no: c[2], kind: c[3], amt: Number(c[4]) || 0 };
      const put = (names, side, others) => (names || []).forEach((n) => {
        const k = nameKey(n);
        if (!byName.has(k)) byName.set(k, { p: [], d: [] });
        byName.get(k)[side].push({ ...row, others: others || [] });
      });
      put(c[5], 'p', c[6]);
      put(c[6], 'd', c[5]);
    });
    byName.forEach((x) => { x.p.sort((a, b) => (a.date < b.date ? 1 : -1)); x.d.sort((a, b) => (a.date < b.date ? 1 : -1)); });
  }
  function ensureData() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = (async () => {
      const res = await fetch(`${URL}?t=${Math.floor(Date.now() / 3600000)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      index(await res.json());
      return data;
    })();
    loading.catch(() => { loading = null; });   // 抓不到當沒有，下次再試
    return loading;
  }
  /** 公司全名 → { p: [當原告的], d: [當被告的] }（各自新到舊）；沒有回 null */
  function lookup(company) {
    const k = nameKey(company);
    return (byName && k.length >= 4 && byName.get(k)) || null;
  }
  const ym = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})/); return m ? `${m[1]}/${+m[2]}` : ''; };
  const money = (yuan) => `${Math.round(yuan / 1000).toLocaleString('en-US')} 仟`;
  // 同一件官司會有好幾份文件（補費 → 審查 → 判決），案號還會換；用「對方」算幾件比較接近實際
  const countOf = (rows) => { const s = new Set(rows.map((r) => r.others.join('、') || r.no)); return s.size; };
  const maxAmt = (rows) => rows.reduce((m, r) => Math.max(m, r.amt), 0);
  /** 合併頁、卡片的籤：「討工程款（2026/11・3,953 仟）」「被討工程款（2 件・2026/10）」 */
  function labelsOf(company) {
    const x = lookup(company);
    if (!x) return [];
    const out = [];
    if (x.p.length) { const a = maxAmt(x.p); const n = countOf(x.p); out.push(`討工程款（${[n > 1 ? `${n} 件` : '', ym(x.p[0].date), a ? money(a) : ''].filter(Boolean).join('・')}）`); }
    if (x.d.length) { const a = maxAmt(x.d); const n = countOf(x.d); out.push(`被討工程款（${[n > 1 ? `${n} 件` : '', ym(x.d[0].date), a ? money(a) : ''].filter(Boolean).join('・')}）`); }
    return out;
  }
  /** 詳細頁一行一份文件（最多 max 行）：「⚖ 2026/11/16 臺北地院 115審補1879（剛起訴）：告 ○○營造，請求 3,953 仟」 */
  function linesOf(company, max = 6) {
    const x = lookup(company);
    if (!x) return [];
    const line = (r, side) => {
      const who = r.others.length ? `${r.others.slice(0, 2).join('、')}${r.others.length > 2 ? ` 等 ${r.others.length} 家` : ''}` : (side === 'p' ? '對方不是公司或沒寫' : '原告不是公司');
      return { date: r.date, text: `⚖ ${r.date.replace(/-/g, '/')} ${COURT[r.court] || r.court} ${r.no}（${KIND[r.kind] || ''}）：${side === 'p' ? `告 ${who} 要工程款` : `被 ${who} 告要工程款`}${r.amt ? `，${r.kind === 'J' ? '判給' : '請求'} ${money(r.amt)}` : ''}` };
    };
    const all = [...x.p.map((r) => line(r, 'p')), ...x.d.map((r) => line(r, 'd'))].sort((a, b) => (a.date < b.date ? 1 : -1));
    const out = all.slice(0, max).map((r) => r.text);
    if (all.length > max) out.push(`　…還有 ${all.length - max} 份較早的`);
    return out;
  }
  const titleOf = (company) => linesOf(company, 4).join('\n');
  const info = () => (data ? { at: data.generatedAt, to: data.to, counts: data.counts || {} } : null);
  const _set = (d) => { index(d); loading = null; };   // 測試用
  global.Lawsuit = { ensureData, lookup, labelsOf, linesOf, titleOf, info, nameKey, _set };
})(window);

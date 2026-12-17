/*
 * 工程款訴訟（版本 562）。使用者 12/17：「客戶如果告他的合作廠商，跟工程款有關係的，是不是也是個明確的訊號」
 * → 試算後「你先全抓下來，作為一個訊號讓我參考」「我這樣更能精準判斷客戶是否有這些東西」。
 * 資料：司法院裁判書查詢系統，臺北／士林／新北／桃園地院案由「給付工程款」的民事裁判，每週抓（tools/fetch-lawsuit.mjs）
 *   leads/lawsuit/index.json：{ generatedAt, cases: [[法院, 日期, 案號, 階段 F｜J｜O, 請求金額(元), [原告公司], [被告公司]]] }
 *   F＝剛起訴（補繳裁判費／審查庭裁定，起訴後幾週內就公開）、J＝判決、O＝其他裁定。只有公司，沒有個人。
 * 用公司全名對（公司名稱全國不重複；裁判書沒有統編）。名單上寫簡稱的對不到。
 * 只是參考用的籤：不改排序、不算需求證據、不剔除、不替使用者改狀態。
 *   原告＝有一筆工程款卡在別人那裡（可能缺週轉）；被告＝被人討工程款（付款有狀況，自己判斷）。
 * 版本 564（使用者 12/17 看了還能加哪些訊號「好，照你說的做」「全部都做」）：一樣只是參考用的籤。
 *   - 每筆第 8 格是種類：E 工程款（舊資料沒有這格）｜G 貨款｜C 承攬報酬 → 「討貨款」「被討承攬報酬」…各自一顆籤。
 *   - index.big＝{ 名稱: G 公家機關或公營事業｜L 上市櫃興櫃 }：告的對象是這兩種 → 「告大公司或公家機關（…）」（錢收得回來，只是慢）。
 *   - 常被告的業主：近一年被 FREQ 家以上不同公司告（三種合計；公家、上市櫃不算）→ 它自己標「常被討款（N 家告）」，
 *     告它的標「告的對象常被告（…）」（它的下包，款項可能也卡住）。
 */
(function (global) {
  const URL = 'leads/lawsuit/index.json';
  const COURT = { TPD: '臺北地院', SLD: '士林地院', PCD: '新北地院', TYD: '桃園地院' };
  const KIND = { F: '剛起訴', J: '判決', O: '審理中的裁定' };
  const TYPE = { E: '工程款', G: '貨款', C: '承攬報酬' };
  const FREQ = 3;
  let data = null;
  let byName = null;
  let big = new Map();    // 名稱 → G｜L
  let freq = new Map();   // 常被告的名稱 → 幾家告
  let loading = null;
  const nameKey = (s) => String(s || '').replace(/[\s\u3000]+/g, '').replace(/[（(].*$/, '').replace(/台/g, '臺');
  function index(d) {
    data = d || null; byName = new Map();
    big = new Map(Object.entries((d && d.big) || {}).map(([n, v]) => [nameKey(n), v]));
    const suedBy = new Map();
    ((d && d.cases) || []).forEach((c) => {
      const row = { court: c[0], date: c[1], no: c[2], kind: c[3], amt: Number(c[4]) || 0, type: TYPE[c[7]] ? c[7] : 'E' };
      (c[6] || []).forEach((q) => { const k = nameKey(q); if (big.has(k)) return; if (!suedBy.has(k)) suedBy.set(k, new Set()); (c[5] || []).forEach((p) => { if (nameKey(p) !== k) suedBy.get(k).add(nameKey(p)); }); });
      const put = (names, side, others) => (names || []).forEach((n) => {
        const k = nameKey(n);
        if (!byName.has(k)) byName.set(k, { p: [], d: [] });
        byName.get(k)[side].push({ ...row, others: others || [] });
      });
      put(c[5], 'p', c[6]);
      put(c[6], 'd', c[5]);
    });
    freq = new Map([...suedBy].filter(([, v]) => v.size >= FREQ).map(([k, v]) => [k, v.size]));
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
  const short = (names) => `${names[0]}${names.length > 1 ? ` 等 ${names.length} 家` : ''}`;
  const uniq = (a) => [...new Set(a)];
  /** 合併頁、卡片的籤：「討工程款（2026/11・3,953 仟）」「被討貨款（2 件・2026/10）」「告大公司或公家機關（…）」「告的對象常被告（…）」「常被討款（4 家告）」 */
  function labelsOf(company) {
    const x = lookup(company);
    if (!x) return [];
    const out = [];
    const one = (rows, word) => Object.keys(TYPE).forEach((t) => {
      const r = rows.filter((y) => y.type === t);
      if (!r.length) return;
      const a = maxAmt(r); const n = countOf(r);
      out.push(`${word}${TYPE[t]}（${[n > 1 ? `${n} 件` : '', ym(r[0].date), a ? money(a) : ''].filter(Boolean).join('・')}）`);
    });
    one(x.p, '討');
    const others = uniq(x.p.flatMap((r) => r.others));
    const bigs = others.filter((n) => big.has(nameKey(n)));
    if (bigs.length) out.push(`告大公司或公家機關（${short(bigs)}）`);
    const fq = others.filter((n) => freq.has(nameKey(n)));
    if (fq.length) out.push(`告的對象常被告（${short(fq)}・${freq.get(nameKey(fq[0]))} 家告它）`);
    one(x.d, '被討');
    const f = freq.get(nameKey(company));
    if (f) out.push(`常被討款（${f} 家告）`);
    return out;
  }
  /** 詳細頁一行一份文件（最多 max 行）：「⚖ 2026/11/16 臺北地院 115審補1879（剛起訴）：告 ○○營造，請求 3,953 仟」 */
  function linesOf(company, max = 6) {
    const x = lookup(company);
    if (!x) return [];
    const note = (n) => { const k = nameKey(n); return big.get(k) === 'G' ? '（公家）' : big.get(k) === 'L' ? '（上市櫃）' : freq.has(k) ? `（近一年被 ${freq.get(k)} 家告）` : ''; };
    const line = (r, side) => {
      const who = r.others.length ? `${r.others.slice(0, 2).map((n) => n + (side === 'p' ? note(n) : '')).join('、')}${r.others.length > 2 ? ` 等 ${r.others.length} 家` : ''}` : (side === 'p' ? '對方不是公司或沒寫' : '原告不是公司');
      // 這份文件本身沒寫金額（移轉管轄、命補正的裁定常這樣）：同一個對方、同一種款項的其他文件有寫就拿來用；都沒有就明講
      const same = r.amt || !r.others.length ? 0 : maxAmt(x[side].filter((y) => y !== r && y.type === r.type && y.others.join('、') === r.others.join('、')));
      const amt = r.amt ? `，${r.kind === 'J' ? '判給' : '請求'} ${money(r.amt)}` : same ? `，請求 ${money(same)}（同案另一份文件寫的）` : '，這份裁定沒寫金額';
      return { date: r.date, text: `⚖ ${r.date.replace(/-/g, '/')} ${COURT[r.court] || r.court} ${r.no}（${KIND[r.kind] || ''}）：${side === 'p' ? `告 ${who} 要${TYPE[r.type]}` : `被 ${who} 告要${TYPE[r.type]}`}${amt}` };
    };
    const all = [...x.p.map((r) => line(r, 'p')), ...x.d.map((r) => line(r, 'd'))].sort((a, b) => (a.date < b.date ? 1 : -1));
    const out = all.slice(0, max).map((r) => r.text);
    if (all.length > max) out.push(`　…還有 ${all.length - max} 份較早的`);
    const f = freq.get(nameKey(company));
    if (f) out.unshift(`⚖ 近一年被 ${f} 家公司告要工程款、貨款或承攬報酬`);
    return out;
  }
  const titleOf = (company) => linesOf(company, 4).join('\n');
  const info = () => (data ? { at: data.generatedAt, to: data.to, counts: data.counts || {} } : null);
  const _set = (d) => { index(d); loading = null; };   // 測試用
  global.Lawsuit = { ensureData, lookup, labelsOf, linesOf, titleOf, info, nameKey, _set };
})(window);

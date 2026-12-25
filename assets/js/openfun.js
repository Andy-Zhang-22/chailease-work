/*
 * 歐噴資料庫的其他資料＋公司變更歷程（版本 536）。使用者 12/08「還有什麼歐噴能做的」→「都做」。
 * 資料由 GitHub Actions 每月抓好（只有統編、日期、次數）：
 *   leads/openfun/index.json（tools/fetch-openfun.mjs）：
 *     剔除用 wage（全國勞動違規：勞基法 22／23 條欠薪）、arrears（重大欠稅）、court（宣告破產／清算）、fsc（金管會重大裁罰）
 *     籤 presale（剛申報預售屋建案的起造人）、grants（縣市補助）
 *   leads/changes/index.json（tools/fetch-changes.mjs）：ch { up: 近兩年增資次數, upAt, move: 一年內遷址年月, board: 一年內換董監年月 }
 * 剔除用的籤都以「⚠ 」開頭：每日新名單看到就剔除，合併頁、卡片只標出來（跟 exclusion.js 同一套，不替使用者改狀態）。
 * 其他籤只是籤，不改排序、不算需求證據。
 */
(function (global) {
  const FILES = { of: 'leads/openfun/index.json', ch: 'leads/changes/index.json' };
  const data = { of: null, ch: null };
  let loading = null;
  async function load(url) {
    const res = await fetch(`${url}?t=${Math.floor(Date.now() / 3600000)}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
  function ensureData() {
    if (data.of && data.ch) return Promise.resolve(data);
    if (loading) return loading;
    loading = (async () => {
      const [a, b] = await Promise.all([load(FILES.of).catch(() => null), load(FILES.ch).catch(() => null)]);
      if (a) data.of = a;
      if (b) data.ch = b;
      if (!a && !b) throw new Error('都抓不到');
      return data;
    })();
    loading.catch(() => { loading = null; });
    return loading;
  }
  const clean = (t) => String(t || '').replace(/\D/g, '');
  const pick = (obj, tax) => (obj && Object.prototype.hasOwnProperty.call(obj, tax) ? obj[tax] : null);
  /** 統編 → { wage, arrears, court, fsc, presale, grants, ch }；都沒有回 null */
  function lookup(taxId) {
    const tax = clean(taxId);
    if (!/^\d{8}$/.test(tax)) return null;
    const o = data.of || {};
    const x = { wage: pick(o.wage, tax), arrears: pick(o.arrears, tax), court: pick(o.court, tax), fsc: pick(o.fsc, tax), presale: pick(o.presale, tax), grants: pick(o.grants, tax), ch: pick(data.ch && data.ch.ch, tax) };
    return Object.values(x).some(Boolean) ? x : null;
  }
  const ym = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})/); return m ? `${m[1]}/${+m[2]}` : ''; };
  /*
   * 營造廠可能要升等（版本 563；使用者 12/17「全部都做」第 7 項：營造業升等＝準備接更大的案子，銀行額度常跟不上）。
   * 營造業的等級名冊（國土署營造業資訊系統）程式連不到，沒有逐家的升等公告；改用看得到的：營造業法施行細則第 4 條的資本額門檻
   * （甲等 22,500 仟、乙等 12,000 仟），名稱有「營造」的公司近兩年增資「跨過」門檻＝多半是在準備升等。
   *   乙等：從未達 10,000 仟增到 12,000 仟以上（10,000～12,000 之間增上來的是 107 年修法後補足差額，不算）；甲等：從未達 22,500 仟增到以上。
   * 只是推測（要升等還要年資、業績、評鑑），籤上寫「可能」。回 { grade: '甲等'|'乙等', at, from, to } 或 null。
   */
  const GRADE_A = 22500000; const GRADE_B = 12000000; const GRADE_B_OLD = 10000000;
  function gradeUpOf(taxId, name) {
    if (!/營造/.test(String(name || ''))) return null;
    const ch = pick(data.ch && data.ch.ch, clean(taxId));
    const cap = ch && Array.isArray(ch.cap) ? ch.cap : null;
    if (!cap) return null;
    const from = Number(cap[0]) || 0; const to = Number(cap[1]) || 0;
    const grade = from < GRADE_A && to >= GRADE_A ? '甲等' : from < GRADE_B_OLD && to >= GRADE_B ? '乙等' : '';
    return grade ? { grade, at: ch.capAt || ch.upAt || '', from, to } : null;
  }
  /*
   * 有營造牌（版本 663；使用者 12/25：一般組不能做有甲、乙、丙營造牌的公司，除非客戶另有一家沒有營造牌的公司 →「好啊」排最後並標出來）。
   * 營造業的名冊程式連不到（同上），改看商工登記的所營事業：有 E101011 綜合營造業的才算（甲、乙、丙等登記的都是這一項；是許可業務，
   * 拿到營造業許可才登記得上去）。每月查變更歷程時順便記在 leads/changes 的 bd。不看公司名稱、不看稅籍行業；專業營造業、土木包工業不算。
   */
  const builderOf = (taxId) => !!pick(data.ch && data.ch.bd, clean(taxId));
  const qian = (yuan) => Math.round(yuan / 1000).toLocaleString('en-US');
  /** 「營造廠可能升等（增資到甲等門檻・2026/9・12,000 → 22,500 仟）」 */
  function gradeLabelsOf(taxId, name) {
    const g = gradeUpOf(taxId, name);
    return g ? [`營造廠可能升等（增資到${g.grade}門檻${ym(g.at) ? `・${ym(g.at)}` : ''}・${qian(g.from)} → ${qian(g.to)} 仟）`] : [];
  }
  /** 合併頁、卡片的訊號字（name 有給才看營造廠升等） */
  function labelsOf(taxId, name) {
    const x = lookup(taxId);
    if (!x) return [];
    const exWage = global.Exclusion && global.Exclusion.lookup ? (global.Exclusion.lookup(taxId) || {}).wage : null;   // 臺北、新北那份已經標了就不重複
    return [
      x.wage && !exWage ? `⚠ 欠薪（違反勞基法 ${ym(x.wage.d)}）` : '',
      x.arrears ? '⚠ 重大欠稅' : '',
      x.court ? `⚠ 破產／清算（${ym(x.court.d)}）` : '',
      x.fsc ? `⚠ 金管會裁罰（${ym(x.fsc.d)}）` : '',
      x.ch && x.ch.up ? `近兩年增資（${x.ch.up} 次，最近 ${ym(x.ch.upAt)}）` : '',
      ...(name ? gradeLabelsOf(taxId, name) : []),
      x.ch && x.ch.move ? `剛遷址（${ym(x.ch.move)}）` : '',
      x.ch && x.ch.board ? `剛換董監（${ym(x.ch.board)}）` : '',
      x.presale ? `剛推預售屋（${x.presale.name ? `${x.presale.name} ` : ''}${ym(x.presale.d)}）` : '',
      x.grants ? `縣市補助（${x.grants.item || ''}${x.grants.y ? ` ${x.grants.y} 年` : ''}）` : '',
    ].filter(Boolean);
  }
  /** 老客戶的新動靜（app.js pubEventsOf）：[{ date, label }] */
  function eventsOf(taxId) {
    const x = lookup(taxId);
    if (!x) return [];
    const ev = [];
    if (x.ch && x.ch.upAt) ev.push({ date: x.ch.upAt, label: '增資' });
    if (x.ch && x.ch.move) ev.push({ date: x.ch.move, label: '遷址' });
    if (x.presale && x.presale.d) ev.push({ date: x.presale.d, label: '推預售屋建案' });
    return ev;
  }
  const info = () => ({ of: data.of ? { at: data.of.generatedAt, counts: data.of.counts || {} } : null, ch: data.ch ? { at: data.ch.generatedAt, counts: data.ch.counts || {} } : null });
  const _set = (of, ch) => { data.of = of || null; data.ch = ch || null; loading = null; };   // 測試用
  global.OpenFun = { ensureData, lookup, labelsOf, builderOf, gradeUpOf, gradeLabelsOf, eventsOf, info, _set };
})(window);

/*
 * 新聞分頁（版本 649）：每天跟他生意有關的新聞，排在分頁列「名單池」後面。
 * 使用者 2026/12/25：「另外我想要系統裡也可以提供當天跟我生意有關的新聞或資訊欄」「可以新增在這後面」。
 *
 * 資料由 GitHub Actions 每天 06:05、12:05 抓好放 leads/news/index.json（tools/fetch-news.mjs）：
 *   { generatedAt, topics: [{ key, name, items: [{ title, src, url, at, hint }] }], pool: [{ title, src, url, at }] }
 * 畫面：最上面「名單上的公司上新聞」（拿 pool＋各主題的標題比對他名單上的公司名，比對只在這台裝置上做，名單不送出去），
 * 底下七個主題，每個可以收起來（記在這台裝置）。每則：標題（點了開原文）、媒體・幾小時前、一句「可以怎麼用在電話裡」。
 * 只顯示，不改名單上任何東西。
 */
(function (global) {
  const URL = 'leads/news/index.json';
  const FOLD_KEY = 'news-folded';
  const FIRST = 3;   // 每個主題先列 3 則，其他按「再看 N 則」（整頁不要太長）
  let data = null;
  let loading = null;
  let root = null;
  let ctx = null;

  function ensureData() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = (async () => {
      const res = await fetch(`${URL}?t=${Math.floor(Date.now() / 600000)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
      return data;
    })();
    loading.catch(() => { loading = null; });
    return loading;
  }

  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const safeUrl = (u) => (/^https:\/\//.test(String(u || '')) ? String(u) : '');

  function ago(at, now = Date.now()) {
    const m = Math.round((now - Number(at || 0)) / 60000);
    if (!at || m < 0) return '';
    if (m < 60) return `${Math.max(1, m)} 分鐘前`;
    if (m < 24 * 60) return `${Math.round(m / 60)} 小時前`;
    const d = new Date(Number(at));
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  /* ---------- 名單上的公司上新聞（純函式，測試用 News._match） ---------- */
  const SUFFIX = /(股份有限公司|有限公司|股份公司|企業社|工作室|商行|商號|公司)$/;
  const GENERIC = new Set(['台灣', '臺灣', '中華', '國際', '科技', '實業', '工業', '企業', '貿易', '工程', '建設', '營造', '電子', '機械', '開發', '投資', '控股', '中租', '銀行', '新北', '桃園', '台北', '臺北']);
  /** 公司名 → 拿來比對的簡稱（去掉公司型態；太短或太普通的不用） */
  function shortName(name) {
    let s = String(name || '').replace(/[\s（）()]/g, '');
    for (let i = 0; i < 2; i += 1) s = s.replace(SUFFIX, '');
    const noTw = s.replace(/^(臺灣|台灣)/, '');
    if (noTw.length >= 3 && !GENERIC.has(noTw)) s = noTw;
    if (s.length < 3 || GENERIC.has(s)) return '';
    return s;
  }
  /** names＝[{ id, company, aliases }]；回 [{ id, company, item }]，同一家只留最新那則，最多 20 家 */
  function match(names, items) {
    const keys = [];
    for (const n of names || []) {
      const ks = new Set([n.company, ...(n.aliases || [])].map(shortName).filter(Boolean));
      for (const k of ks) keys.push({ k, n });
    }
    keys.sort((a, b) => b.k.length - a.k.length);
    const byId = new Map();
    for (const it of [...(items || [])].sort((a, b) => (b.at || 0) - (a.at || 0))) {
      const t = String(it.title || '');
      for (const { k, n } of keys) {
        if (!t.includes(k) || byId.has(n.id)) continue;
        byId.set(n.id, { id: n.id, company: n.company, item: it });
      }
      if (byId.size >= 20) break;
    }
    return [...byId.values()];
  }

  const folded = () => { try { return new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || '[]')); } catch (e) { return new Set(); } };
  function setFold(key, on) {
    const s = folded(); if (on) s.add(key); else s.delete(key);
    try { localStorage.setItem(FOLD_KEY, JSON.stringify([...s])); } catch (e) { /* 無痕 */ }
  }

  function itemRow(it, extra) {
    const li = h('li', 'news-item');
    const url = safeUrl(it.url);
    const a = h(url ? 'a' : 'span', 'news-title', it.title);
    if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    if (extra) li.append(extra);
    li.append(a);
    const meta = h('div', 'news-meta');
    meta.append(h('span', 'news-src', it.src || ''), h('span', 'news-ago', ago(it.at)));
    li.append(meta);
    if (it.hint) li.append(h('p', 'news-hint', it.hint));
    return li;
  }

  /*
   * 相關公司（版本 681；使用者 2026/12/26「我只想做2」）：主題底下一行「🔎 相關公司：主力名單 N 家・名單池 M 家」，點了直接到那一頁、只列那幾家。
   * 怎麼算相關、點了做什麼都在 app.js（ctx.rel）；對不準的主題（利率、中小企業融資）ctx.rel 回 null，整行不出現。
   * 家數要等各份名單載好才算得出來（背景算），算好才把按鈕放上去；兩邊都是 0 就整行拿掉。
   */
  let relSeq = 0;
  function relRow(t) {
    const rel = ctx && ctx.rel ? ctx.rel(t.key, t.name) : null;
    if (!rel) return null;
    const seq = relSeq;
    const row = h('div', 'news-rel');
    row.title = `怎麼算相關：${rel.what}`;
    row.append(h('span', 'news-rel-h', '🔎 相關公司'));
    const wait = h('span', 'news-rel-wait', '計算中…');
    row.append(wait);
    const got = {};
    const done = () => {
      if (seq !== relSeq || !('main' in got) || !('pool' in got)) return;
      wait.remove();
      if (!got.main && !got.pool) { row.remove(); return; }
      const btn = (cls, label, n, go) => { const b = h('button', `news-rel-btn ${cls}`); b.type = 'button'; b.append(h('span', '', label), h('b', '', n.toLocaleString()), h('span', '', '家')); b.onclick = go; return b; };
      if (got.main) row.append(btn('is-main', '主力名單', got.main, rel.goMain));
      if (got.pool) row.append(btn('is-pool', '名單池', got.pool, rel.goPool));
    };
    const run = (k) => Promise.resolve().then(rel[k]).then((n) => { got[k] = Number(n) || 0; }, () => { got[k] = 0; }).then(done);
    run('main'); run('pool');
    return row;
  }

  function draw() {
    relSeq += 1;
    if (!root) return;
    root.textContent = '';
    if (!data) return;
    const head = h('div', 'news-head');
    head.append(h('h2', 'news-h', '今日生意新聞'));
    const at = data.generatedAt ? new Date(data.generatedAt) : null;
    head.append(h('p', 'news-sub', `${at ? `${at.getMonth() + 1}/${at.getDate()} ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')} 更新・` : ''}每天 6 點、12 點自動抓。點標題開原文，💡 是可以怎麼用在電話裡。`));
    root.append(head);

    const topics = Array.isArray(data.topics) ? data.topics : [];
    const all = [...(Array.isArray(data.pool) ? data.pool : []), ...topics.flatMap((t) => t.items || [])];
    const names = ctx && ctx.names ? ctx.names() : [];
    const hits = match(names, all);
    if (hits.length) {
      const box = h('section', 'news-mine');
      box.append(h('h3', 'news-mine-h', `📌 名單上的公司上新聞（${hits.length} 家）`));
      const ul = h('ul', 'news-list');
      for (const x of hits) {
        const co = h('button', 'news-co', x.company);
        co.type = 'button';
        co.onclick = () => ctx && ctx.open && ctx.open(x.id);
        ul.append(itemRow({ ...x.item, hint: '打之前看一下：可以拿這則當開場，問老闆接下來的資金安排。' }, co));
      }
      box.append(ul);
      root.append(box);
    }

    const fold = folded();
    for (const t of topics) {
      if (!t.items || !t.items.length) continue;
      const d = h('details', 'news-topic');
      d.dataset.key = t.key;
      d.open = !fold.has(t.key);
      const sum = h('summary', 'news-topic-h');
      sum.append(h('span', 'news-topic-name', t.name), h('span', 'news-count', String(t.items.length)));
      d.append(sum);
      if (t.hint) d.append(h('p', 'news-topic-hint', t.hint));
      const rel = relRow(t);
      if (rel) d.append(rel);
      const ul = h('ul', 'news-list');
      t.items.forEach((it, i) => { const li = itemRow(it); if (i >= FIRST) li.hidden = true; ul.append(li); });
      d.append(ul);
      if (t.items.length > FIRST) {
        const more = h('button', 'btn btn-tiny news-more', `再看 ${t.items.length - FIRST} 則`);
        more.type = 'button';
        more.onclick = () => { ul.querySelectorAll('.news-item[hidden]').forEach((li) => { li.hidden = false; }); more.remove(); };
        d.append(more);
      }
      d.addEventListener('toggle', () => setFold(t.key, !d.open));
      root.append(d);
    }
    if (!topics.some((t) => t.items && t.items.length)) root.append(h('p', 'empty', '今天還沒抓到新聞，晚一點再看。'));
  }

  /** 切到新聞分頁時 app.js 呼叫：opts＝{ names: () => [{ id, company, aliases }], open: (id) => 開詳細頁 } */
  function show(opts) {
    ctx = opts || ctx;
    root = document.getElementById('paneNews');
    if (!root) return Promise.resolve();
    if (data) { draw(); return Promise.resolve(); }
    root.textContent = '';
    root.append(h('p', 'news-loading', '新聞載入中…'));
    return ensureData().then(draw).catch(() => {
      root.textContent = '';
      root.append(h('p', 'empty', '新聞暫時載不到，等一下再按一次「新聞」。'));
    });
  }

  const _set = (d) => { data = d; loading = null; };   // 測試用
  global.News = { show, ensureData, _match: match, _short: shortName, _set };
})(typeof window !== 'undefined' ? window : globalThis);

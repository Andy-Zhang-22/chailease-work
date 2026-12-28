/*
 * 送件資料包（版本 682）。使用者 2026/12/26：拜訪完回公司要做徵授信文件，他是交給 Claude 寫的——
 * 所以這裡不另外做一套文件，只把「這家的公司資料＋公開資料看到的＋他自己寫的每一則拜訪／通話紀錄」整理成一包文字，
 * 詳細頁按一下就複製，貼給他做徵授信的 Claude，不用自己再打一次。
 *
 * 全部在使用者的裝置上組：不連網、不用 AI、不花錢；內容不進 repo、不寫進同步檔（每次按都重組）。
 * 這一支只管「把事實排成文字」：事實由 app.js 從畫面上本來就有的資料收集；額度與條件那一段照「能不能做」（fit.js，規則在使用者的同步設定）的結果抄，這裡不寫任何規則。
 * 沒有的欄位整行不列；整段都沒有的不列（紀錄那一段例外：沒有就寫沒有）。電話、Email 不放（徵授信用不到）。
 *
 * build(f)：
 *   f = { today, company, taxId, owner, keyman, founded, capital, capitalPaid, scale, industry, what（上網查到在做什麼）,
 *         addressRegistered, addressActual, branch, group: [公司名], flags: [字], revenue（仟元）, revenueFrom,
 *         pub: [字]（公開資料：得標、動保、變更登記、新事件…，一行一件）, risks: [字],
 *         fit: { head, sum, lines: [[cap, text]], ask: [字], read: [[cap, text, date]] }, missing: [字]（紀錄裡還沒讀到的）,
 *         dealing: { label, snippet }, relations: [[label, 名稱, 原文]], channel, dealWon,
 *         logs: [{ date, kind: 'visit'｜'errand'｜'note'｜'call', who, text, company }]（順序不拘）, background: [字] }
 *   回一整包文字。
 */
(function (root) {
  'use strict';
  const s = (x) => String(x == null ? '' : x).replace(/[ \t\u3000]+/g, ' ').trim();
  const one = (x) => s(x).replace(/\s*[\r\n]+\s*/g, ' ');
  const KIND = { visit: '拜訪', errand: '庶務／收件', stood: '約了拜訪但沒見到（放鳥）', note: '備註', call: '電話' };
  const NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];

  function build(f0) {
    const f = f0 || {};
    const secs = [];
    const add = (title, lines) => { const ls = lines.filter(Boolean); if (ls.length) secs.push([title, ls]); };
    const kv = (k, v) => (one(v) ? `${k}：${one(v)}` : '');
    const years = /^\d{4}(\/|$)/.test(s(f.founded)) && /^\d{4}/.test(s(f.today)) ? Number(s(f.today).slice(0, 4)) - Number(s(f.founded).slice(0, 4)) : null;

    const org = /股份有限公司/.test(s(f.company)) ? '股份有限公司' : /有限公司/.test(s(f.company)) ? '有限公司' : /(商行|企業社|工作室|行|社|號|店)$/.test(s(f.company)) ? '商號（獨資或合夥，以登記為準）' : '';
    add('基本資料（來源：公開登記與名單資料）', [
      kv('公司名稱', f.company), kv('統一編號', f.taxId), kv('組織', org), kv('負責人', f.owner),
      s(f.keyman) && s(f.keyman) !== s(f.owner) ? kv('主要窗口', f.keyman) : '',
      s(f.founded) ? `設立：${s(f.founded)}${/^\d{4}$/.test(s(f.founded)) ? ' 年' : ''}${years != null && years >= 0 ? `（約 ${years} 年）` : ''}` : '',
      s(f.capital) ? `資本總額：${s(f.capital)} 仟元${s(f.scale) ? `（${s(f.scale)}）` : ''}` : '',
      s(f.capitalPaid) ? `實收資本額：${s(f.capitalPaid)} 仟元` : '',
      kv('營業項目／產業別', f.industry), kv('實際在做（上網查到的，待客戶確認）', f.what),
      kv('所在地（登記地址）', f.addressRegistered),
      s(f.addressActual) && s(f.addressActual) !== s(f.addressRegistered) ? kv('實際地址', f.addressActual) : '',
      kv('行銷區域', f.branch),
      (f.group || []).length ? `關係事業（同一老闆的其他公司）：${f.group.map(one).filter(Boolean).join('、')}` : '',
      ...(f.flags || []).map(one),
    ]);

    add('公開資料看到的（來源：政府公開資料，不是客戶給的文件）', [...(f.pub || []).map(one).filter(Boolean).map((t) => `・${t}`), ...(f.risks || []).map(one).filter(Boolean).map((t) => `・警示：${t.replace(/^⚠\s*/, '')}`)]);

    const fit = f.fit || {};
    const read = (fit.read || []).filter((x) => x && one(x[1]));
    add('原擬額度與資金用途（來源：口述，從我的訪談紀錄讀到的，尚無文件佐證）', [
      ...read.map(([cap, text, date]) => `${one(cap).replace(/[：:]\s*$/, '')}：${one(text)}（口述${s(date) ? `，${s(date).replace(/-/g, '/')} 的紀錄` : ''}）`),
      (f.missing || []).length ? `紀錄裡還沒寫到：${f.missing.map((x) => one(x).replace(/[：:]\s*$/, '')).filter(Boolean).join('、')}` : '',
    ]);

    add('營業額、額度與承作條件（來源：系統推算，照我設定的規則估的，不是核定條件）', [
      f.revenue > 0 ? `年營業額：${Math.round(f.revenue).toLocaleString('en-US')} 仟元${s(f.revenueFrom) ? `（${s(f.revenueFrom)}）` : ''}` : '年營業額：還沒問到',
      one(fit.head) ? `初步判斷：${one(fit.head)}${one(fit.sum) ? `（${one(fit.sum)}）` : ''}` : '',
      ...(fit.lines || []).filter((x) => x && one(x[1])).map(([cap, text]) => `${one(cap)}${one(text)}`),
      (fit.ask || []).length ? `還要跟客戶確認：${fit.ask.map(one).filter(Boolean).join('、')}` : '',
    ]);

    const d = f.dealing || {};
    add('與中租及其他金融機構往來（來源：口述與我的紀錄，聯徵到了再更新）', [
      kv('中租往來', d.label), one(d.snippet) ? `　紀錄原文：「${one(d.snippet)}」` : '',
      ...(f.relations || []).filter((x) => x && one(x[1])).map(([label, names, snip]) => `${one(label)}：${one(names)}${one(snip) ? `（紀錄原文：「${one(snip)}」）` : ''}`),
      kv('客戶來源', f.channel), kv('成交日', f.dealWon),
    ]);

    // 紀錄：舊到新（照時間讀下來才看得懂前因後果）；同一天照原本的順序。原文照抄，不改寫
    const logs = (f.logs || []).filter((l) => l && s(l.text)).map((l, i) => ({ ...l, i }))
      .sort((a, b) => s(a.date).localeCompare(s(b.date)) || a.i - b.i);
    const logLines = logs.map((l) => {
      const head = [s(l.date) || '日期未標示', KIND[l.kind] || '紀錄', one(l.who), one(l.company) ? `同老闆的「${one(l.company)}」` : ''].filter(Boolean).join('｜');
      return `【${head}】${s(l.text).replace(/\s*[\r\n]+\s*/g, '\n　')}`;
    });
    const visits = logs.filter((l) => l.kind === 'visit').length;
    secs.push([`我的拜訪與通話紀錄（共 ${logs.length} 則${visits ? `，其中拜訪 ${visits} 則` : ''}；來源：口述；由舊到新，原文）`, logLines.length ? logLines : ['（這家還沒有紀錄）']]);

    add('名單上原本的背景資料（來源：名單檔）', (f.background || []).map(s).filter(Boolean));

    const head = [
      `【送件資料包】${one(f.company)}${one(f.taxId) ? `（統編 ${one(f.taxId)}）` : ''}`,
      `整理日：${s(f.today).replace(/-/g, '/')}。這是電推系統整理的一包，給徵授信送件用：可當第 8 項資料（訪談紀錄、原擬額度、資金用途）與「基本資料」頁的底稿。`,
      '金額單位仟元。每段標了來源：公開登記／公開資料、口述（我的訪談紀錄）、系統推算；口述與推算都還沒有文件證實，沒寫到的請列為待確認，不要推測。',
    ];
    return [head.join('\n'), ...secs.map(([title, lines], i) => `${NUM[i] || i + 1}、${title}\n${lines.join('\n')}`)].join('\n\n');
  }

  /*
   * 送件表連結（版本 682；使用者 2026/12/26 對「公司詳細頁放一個連到你雲端硬碟那份 Excel 的連結」：「做4就好」）。
   * 送件表是另外做的 Excel，放在使用者自己的雲端硬碟；這裡只記「哪一家 → 哪個連結」，存在會同步的設定 credit-files（不進 repo）：
   *   { by: { 統編（沒統編用「id:名單 id」）: { url, name, at } } }
   * 兩條路寫進來：後台（tools/feed-drive.mjs --credit-files，做完送件表順手掛上）、或在「📄 送件資料包」視窗最下面自己貼。
   * 只收 Google 雲端硬碟／文件的 https 連結；其他網址一律不收（連結會變成畫面上可以點的按鈕）。
   */
  const LINKS_KEY = 'credit-files';
  const LINK_RE = /^https:\/\/(drive|docs)\.google\.com\/[^\s"'<>]{8,400}$/;
  const linkOk = (u) => LINK_RE.test(String(u || '').trim());
  const linkKey = (r) => { const t = String((r && r.taxId) || '').replace(/\D/g, ''); return t.length === 8 ? t : r && r.id ? `id:${r.id}` : ''; };
  const linkMap = (raw) => { try { const j = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw; return j && j.by && typeof j.by === 'object' ? j.by : {}; } catch (e) { return {}; } };
  /*
   * 送件表做完帶回來的結果（版本 682；使用者 2026/12/26 對「送件表做完後把結果帶回系統那家公司」「要確認的事、還缺的文件出現在那家」：「1、2也做」）。
   * 同一個設定、同一筆，多幾格（都可以沒有）：
   *   rev＝年營業額（仟元，文件算的，例如 401）、revNote＝怎麼算的（「2025 年 401」）、
   *   ask＝要跟客戶確認的事 [字]、docs＝還缺的文件 [字]、facts＝送件表整理的重點 [[標題, 內容]]（負責人、合夥人、關係事業、不動產…）。
   * 只當文字顯示；rev 給「能不能做」算額度（自己填的營業額優先）。不改名單上任何欄位、狀態、日期。
   */
  const list = (a, n, len) => (Array.isArray(a) ? a : []).map((x) => one(x).slice(0, len)).filter(Boolean).slice(0, n);
  const clean = (x, now) => {
    const o = {};
    const u = String((x && x.url) || '').trim();
    if (linkOk(u)) o.url = u;
    if (s(x && x.name)) o.name = s(x.name).slice(0, 80);
    const rev = Math.round(Number(x && x.rev)); if (Number.isFinite(rev) && rev > 0 && rev < 1e9) o.rev = rev;
    if (o.rev && one(x.revNote)) o.revNote = one(x.revNote).slice(0, 40);
    const ask = list(x && x.ask, 20, 100); if (ask.length) o.ask = ask;
    const docs = list(x && x.docs, 20, 60); if (docs.length) o.docs = docs;
    const facts = (Array.isArray(x && x.facts) ? x.facts : []).map((p) => (Array.isArray(p) ? [one(p[0]).slice(0, 14), one(p[1]).slice(0, 200)] : null)).filter((p) => p && p[1]).slice(0, 16);
    if (facts.length) o.facts = facts;
    if (!Object.keys(o).length) return null;
    o.at = Number(x && x.at) || now || Date.now();
    return o;
  };
  const entryOf = (raw, r) => { const by = linkMap(raw); return by[linkKey(r)] || (r && r.id ? by[`id:${r.id}`] : null) || null; };
  /** 這家的送件表連結：{ url, name, at }｜null（沒有連結、或連結格式不對的當作沒有） */
  function linkOf(raw, r) {
    const x = clean(entryOf(raw, r));
    return x && x.url ? { url: x.url, name: x.name || '', at: x.at } : null;
  }
  /** 這家送件表帶回來的全部：{ url?, name?, rev?, revNote?, ask?, docs?, facts?, at }｜null */
  const sheetOf = (raw, r) => clean(entryOf(raw, r));
  const put = (raw, r, entry) => {
    const k = linkKey(r); if (!k) return null;
    const by = { ...linkMap(raw) };
    if (r && r.id && k !== `id:${r.id}`) delete by[`id:${r.id}`];
    if (entry) by[k] = entry; else delete by[k];
    return JSON.stringify({ by });
  };
  /** 掛上／換掉／拿掉（url 空白＝拿掉）一家的連結，帶回來的其他格子照舊；回新的設定字串，連結格式不對回 null */
  function linkSet(raw, r, url, name, now) {
    const u = String(url || '').trim();
    if (u && !linkOk(u)) return null;
    const old = clean(entryOf(raw, r)) || {};
    const next = { ...old }; delete next.url; delete next.name;
    if (u) { next.url = u; if (s(name)) next.name = s(name).slice(0, 80); }
    return put(raw, r, clean({ ...next, at: now || Date.now() }, now));
  }
  /** 後台用：整筆換成 x（{ url, name, rev, revNote, ask, docs, facts }；什麼都沒有、或 clear: true＝拿掉）；url 有給但格式不對回 null */
  function sheetSet(raw, r, x, now) {
    if (x && String(x.url || '').trim() && !linkOk(x.url)) return null;
    return put(raw, r, x && x.clear !== true ? clean({ ...x, at: now || Date.now() }, now) : null);
  }

  const api = { build, LINKS_KEY, linkOk, linkKey, linkOf, linkSet, sheetOf, sheetSet };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pack = api;
})(typeof window !== 'undefined' ? window : globalThis);

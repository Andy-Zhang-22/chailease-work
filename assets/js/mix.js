/*
 * 「新名單」合併頁：登記清冊、動產擔保、出進口廠商、剛開始請人、剛開電子發票、新設工廠六份名單合在一起。
 *
 * 使用者：「這些找名單的分頁很多，有沒有辦法幫我全部匯總成一個分頁，同時又有各自名單的功能及更新頻率？」
 * →「除了上市櫃、商行維持獨立名單外，其餘都能合併」。
 *
 * 做法：六頁各自照舊（自己的篩選、加入名單、每月更新），這一頁把它們的候選依統編合成一家（app.js 的 mixCandidates，
 * 跟每日新名單同一套 mergeFeed 排序：訊號多的在前 → 最近買設備 → 成立 2～7 年 → 資本額 → 有電話 → 分公司遠近），
 * 卡片上寫每一份名單看到的那一句。在各頁藏起來的、刪過的不列；名單裡已經有的照樣列、標「已在名單　📝 記錄」（跟各頁一樣，
 * 使用者：「合併頁跟其他分頁不同，其他分頁我加入名單到重點名單後，在該分頁上還是留在上面」）。
 * 篩選只留共用的幾組；各頁特有的（動保契約、清冊案由…）到那一頁看。
 */
(function (global) {
  'use strict';

  const PAGE = 60;
  const HIDDEN_KEY = 'mix-hidden-v1';
  let root = null;
  const $ = (sel) => root.querySelector(sel);
  const el = (tag, props, children) => {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (k.includes('-')) n.setAttribute(k, v); else n[k] = v; });
    (children || []).forEach((c) => { if (c !== '' && c != null) n.append(c); });
    return n;
  };
  function toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
  }
  const money = (n) => (global.Biz && global.Biz.money ? global.Biz.money(n) : String(n));
  const myBranch = () => { let b = ''; try { b = localStorage.getItem('my-branch') || ''; } catch (e) { /* 無痕 */ } return `${b || '新莊'}分公司`; };
  // 「最近買設備（2026/08）」「利率不敏感（跟和潤借）」這種括號裡是細節，篩選歸在同一條
  // 去掉尾巴的括號：「104 徵才中（7 件）」→「104 徵才中」。版本 424：括號套括號（徵財務主管的職稱「財務經理（FP&A）」）也要一次去乾淨，不然散成一個一個籤
  const sigKey = (s) => String(s || '').replace(/（[\s\S]*）$/, '');

  let items = [];
  let limit = PAGE;
  let loading = null;
  let status = [];
  const f = { src: new Set(), sig: new Set(), cond: new Set(), phone: new Set(), mine: new Set(), topic: new Set(), q: '' };
  // 版本 683：從新聞分頁點「名單池 N 家」進來＝只列跟那個新聞主題相關的（app.js newsTopicsOf 標在 it.news）；不存起來，按 ✕ 或換分頁就清掉
  let news = null;   // { key, name, what }
  // 時事（版本 460）：現在有效的時事主題（設定 topic-boost）；每家對得上哪個主題由 app.js 的 mixTopics 標在 it.topic
  let topics = [];
  const markTopics = () => { topics = typeof global.mixTopics === 'function' ? global.mixTopics(items) : []; [...f.topic].forEach((t) => { if (!topics.includes(t)) f.topic.delete(t); }); };
  // 記住上次的篩選（版本 315；使用次數顯示三天篩了 37 次，多半是每次打開都在重設同一組）
  const FILTER_KEY = 'mix-filters-v1';
  const saveF = () => { try { localStorage.setItem(FILTER_KEY, JSON.stringify({ src: [...f.src], sig: [...f.sig], cond: [...f.cond], phone: [...f.phone], mine: [...f.mine], topic: [...f.topic], q: f.q })); } catch (e) { /* 無痕 */ } };
  const loadF = () => {
    let o = null; try { o = JSON.parse(localStorage.getItem(FILTER_KEY) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return;
    ['src', 'sig', 'cond', 'phone', 'mine', 'topic'].forEach((k) => { f[k] = new Set(Array.isArray(o[k]) ? o[k] : []); });
    f.q = typeof o.q === 'string' ? o.q : '';
  };
  const mmdd = (iso) => { const m = String(iso || '').match(/^\d{4}-(\d{2})-(\d{2})/); return m ? `${+m[1]}/${+m[2]}` : ''; };
  const mineKey = (it) => (!it.mine ? 'out' : it.mine.declined ? 'declined' : 'in');
  const MINE = [['out', '名單裡沒有'], ['in', '已在我的名單裡'], ['declined', '名單上禁止推廣']];
  const openLog = (id) => { if (typeof global.openCustomerLog === 'function') global.openCustomerLog(id); else if (typeof global.openCustomer === 'function') global.openCustomer(id); };
  let hidden = new Set();
  try { hidden = new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]')); } catch (e) { hidden = new Set(); }
  const saveHidden = () => { try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden])); } catch (e) { /* 無痕 */ } };
  // 「這家不用了」跟六頁共用一份（依統編，app.js 的 srcHide）：這裡藏、那裡也藏
  const isHid = (it) => hidden.has(it.key) || (typeof global.srcHidden === 'function' && global.srcHidden(it.d.taxId));
  const hide = (it) => { if (it.d.taxId && typeof global.srcHide === 'function') global.srcHide(it.d.taxId); else { hidden.add(it.key); saveHidden(); } };
  const unhide = (it) => { hidden.delete(it.key); saveHidden(); if (typeof global.srcUnhide === 'function') global.srcUnhide(it.d.taxId); };

  /** 一家合併後要顯示的：電話、資本額、成立年、地址各取看得到的第一個（地址優先公司登記地，不用動保的標的物所在地） */
  function digest(it) {
    const pick = (fn) => { for (const x of it.facts) { const v = fn(x); if (v) return v; } return ''; };
    const addrFacts = [...it.facts.filter((x) => x.key !== 'ch'), ...it.facts.filter((x) => x.key === 'ch')];
    return {
      taxId: pick((x) => x.taxId), tel: pick((x) => x.tel), telPublic: pick((x) => x.tel), telFound: null, capital: Math.max(0, ...it.facts.map((x) => x.capital || 0)),
      years: (it.facts.find((x) => x.years != null) || {}).years, address: (addrFacts.find((x) => x.address) || {}).address || '',
      branchKey: pick((x) => x.branchKey),
    };
  }
  /*
   * 上網查到的電話（版本 473，設定 found-phones）：公開資料沒電話的，顯示查到的那一支，telFound 記著它是查來的。
   * 跟時事的標記一樣每次打開這一頁都重對一次——設定是同步進來的，不用重新合併九份名單。
   */
  function markFound() {
    const of = typeof global.foundPhoneOf === 'function' ? global.foundPhoneOf : null;
    items.forEach((it) => {
      const f = !it.d.telPublic && of ? of(it.d.taxId || it.key) : null;
      it.d.tel = it.d.telPublic || (f ? f.tel : '');
      it.d.telFound = f || null;
    });
  }
  /*
   * 名單上刪掉的公司不列（版本 557；使用者 12/15：「我先加進主力名單後又刪除掉，怎麼會在找名單頁面中仍存在?」）：
   * 合併好的那一份是快取，只有重新合併（重新整理、按「這家不用了」）才會把刪過的濾掉，所以加進名單又刪掉的那一家還留在畫面上、
   * 還變回「加入客戶名單」。跟時事、電話一樣，每次切到這一頁、每次名單重畫都重標一次（app.js 的 deletedCompany，讀的是已排除的公司）。
   */
  function markDeleted() {
    const of = typeof global.deletedCompany === 'function' ? global.deletedCompany : null;
    items.forEach((it) => { it.del = !!(of && of(it.name, it.d.taxId)); });
  }
  const COND = [
    ['branch', '我的分公司', (it) => it.d.branchKey === myBranch()],
    ['age', '成立 2～7 年', (it) => it.d.years != null && it.d.years >= 2 && it.d.years <= 7],
    ['cap', '資本額 3,000～60,000 仟', (it) => it.d.capital >= 3e6 && it.d.capital <= 6e7],
  ];
  /*
   * 電話篩選（使用者：「新增一個篩選，有電話、有手機、無電話」）：跟各頁一樣，籤是「或」的關係；
   * 手機算有電話的一種（只按「有手機」就只剩手機的）。
   */
  const isMobile = (tel) => /^0?9\d{8}$/.test(String(tel || '').replace(/\D/g, '').replace(/^886/, '0'));
  const phoneKinds = (it) => (it.d.tel ? (isMobile(it.d.tel) ? ['Y', 'M'] : ['Y']) : ['N']);
  const PHONE = [['Y', '有電話'], ['M', '有手機'], ['N', '沒電話']];
  function passes(it, except) {
    if (it.del) return false;   // 名單上刪過的（版本 557）
    // 關鍵字欄有字就只看字對不對得上：篩選、藏起來的、成立太老的全部不算，字清掉照原本的條件
    // （版本 585，使用者 2026/12/20「照你說的做」：找名單各分頁比照重點推廣名單版本 555）
    const terms = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length) return terms.every((t) => it.blob.includes(t));
    if (it.old) return false;   // 成立 15 年以上的平常不列（版本 452），只在搜尋時出現
    if (!showHidden && isHid(it)) return false;
    if (news && !(it.news || []).includes(news.key)) return false;
    if (except !== 'topic' && f.topic.size && !f.topic.has(it.topic)) return false;   // 時事：按了幾個主題就列這幾個主題對得上的（或）
    if (except !== 'src' && f.src.size && !it.facts.some((x) => f.src.has(x.key))) return false;
    // 訊號是「且」（版本 424；使用者：「我在篩選訊號時，為什麼數字沒有減少」）：按「104 徵才中」再按「食品工廠」＝徵才中的食品工廠。來源、電話那幾組照舊是「或」
    if (except !== 'sig' && f.sig.size) { const keys = new Set(it.signals.map(sigKey)); for (const k of f.sig) if (!keys.has(k)) return false; }
    if (except !== 'cond') for (const [k, , fn] of COND) if (f.cond.has(k) && !fn(it)) return false;
    if (except !== 'phone' && f.phone.size && !phoneKinds(it).some((k) => f.phone.has(k))) return false;
    if (except !== 'mine' && f.mine.size && !f.mine.has(mineKey(it))) return false;
    return true;
  }
  let showHidden = false;
  /*
   * 照日期排（版本 460；使用者 11/30：「像是剛得標這種的，明顯可以看出時間序的名單，都幫我預設從日期最近期到最早來看」）：
   * 按了來源或訊號的籤，就照「那一份名單看到的日期」（得標日、動保登記月、清冊期別、進出口登記月…）從新到舊排；
   * 同一天（同一月）的照原本的順序。沒有日期的（104 徵才中）排後面；什麼都沒按時照原本的順序（跟每日新名單同一套）。
   */
  const factDate = (x) => {
    const ym = String(x.ym || '');
    if (!/^\d{4}-\d{2}/.test(ym)) return '';
    if (ym.length >= 10) return ym.slice(0, 10);
    const d = String(x.info || '').match(/^\d{4}\/\d{1,2}\/(\d{1,2})/);   // 得標那一句開頭有日（2026/10/13 得標…）
    return `${ym.slice(0, 7)}-${d ? String(d[1]).padStart(2, '0') : '00'}`;
  };
  function sortDate(it) {
    const keys = new Set(f.src);
    if (f.sig.size) it.signals.forEach((s) => { if (f.sig.has(sigKey(s)) && it.sigSrc && it.sigSrc[s]) keys.add(it.sigSrc[s]); });
    let best = '';
    it.facts.forEach((x) => { if (keys.has(x.key)) { const d = factDate(x); if (d > best) best = d; } });
    // 「最近買設備」的日期在動保明細裡（不一定是卡片上那一件）
    const buy = f.sig.has('最近買設備') && it.buy && /^\d{4}\/\d{2}$/.test(String(it.buy.ym || '')) ? `${it.buy.ym.replace('/', '-')}-00` : '';
    if (buy > best) best = buy;
    // 「剛買廠房」照成交年月排（版本 484；訊號字是「剛買廠房（2026/03，4,650 萬）」，版本 485 加了總價），不是工廠登記的年月
    // 版本 490（使用者 12/06 選「做 4＋2＋1 的工廠段」）：照「該打的時間」排——現在該打（買後 6～18 個月）→ 還沒到 → 超過一年半，
    // 同一段裡照成交年月新到舊。按了這顆籤每家都有這個訊號，前面加 c／b／a 讓三段分開（字母排在數字後面）
    if (f.sig.has('剛買廠房')) {
      const s = it.signals.find((x) => /^剛買廠房（\d{4}\/\d{2}/.test(String(x)));
      const m = s && String(s).match(/^剛買廠房（(\d{4})\/(\d{2})/);
      if (m) best = `${/現在該打/.test(s) ? 'c' : /起該打/.test(s) ? 'b' : 'a'}${m[1]}-${m[2]}-00`;
    }
    // 剛租廠房（版本 490）照起租年月排，不是工廠登記的年月
    if (f.sig.has('剛租廠房') && !f.sig.has('剛買廠房')) { const m = it.signals.map((x) => String(x).match(/^剛租廠房（(\d{4})\/(\d{2})/)).find(Boolean); if (m) best = `${m[1]}-${m[2]}-00`; }
    // 剛搬進新租辦公室（版本 502）照起租年月排
    if (f.sig.has('剛搬進新租辦公室') && !f.sig.has('剛買廠房') && !f.sig.has('剛租廠房')) { const m = it.signals.map((x) => String(x).match(/^剛搬進新租辦公室（(\d{4})\/(\d{2})/)).find(Boolean); if (m) best = `${m[1]}-${m[2]}-00`; }
    // 剛買辦公室／廠辦（版本 504）照交易年月排
    if (f.sig.has('剛買辦公室／廠辦') && !f.sig.has('剛買廠房') && !f.sig.has('剛租廠房') && !f.sig.has('剛搬進新租辦公室')) { const m = it.signals.map((x) => String(x).match(/^剛買辦公室／廠辦（(\d{4})\/(\d{2})/)).find(Boolean); if (m) best = `${m[1]}-${m[2]}-00`; }
    // 版本 514（使用者 12/07：「剛買或租的廠房、辦公室、工廠名單很多沒電話」→ 查不到電話的排到籤的最後面）：
    // 按了這四顆籤，有電話的照上面的日期排在前面，沒電話的（公開資料、網路查到的都沒有）一樣照日期排在最後
    if (best && MOVE_TAGS.some((t) => f.sig.has(t))) best = `${it.d.tel ? '1' : '0'}${best}`;
    return best;
  }
  const MOVE_TAGS = ['剛買廠房', '剛租廠房', '剛搬進新租辦公室', '剛買辦公室／廠辦'];
  const noPhoneLast = () => MOVE_TAGS.some((t) => f.sig.has(t));

  function chips(host, options, set) {
    host.textContent = '';
    options.forEach(([value, label, count]) => {
      const b = el('button', { className: 'chip', type: 'button' }, [document.createTextNode(label), count != null ? el('small', { textContent: String(count) }) : '']);
      b.setAttribute('aria-pressed', String(set.has(value)));
      b.onclick = () => { if (set.has(value)) set.delete(value); else set.add(value); limit = PAGE; render(); };
      host.append(b);
    });
  }
  /** 現在勾著的籤，寫成「組：籤上的字」（版本 533；搜尋框打的字不算，可能是公司名） */
  function chipLabels() {
    const srcLabel = new Map((global.MIX_SOURCES || []).map((s) => [s.key, s.label]));
    const lab = (arr) => new Map(arr.map((x) => [x[0], x[1]]));
    const P = lab(PHONE); const C = lab(COND); const M = lab(MINE);
    return [
      ...[...f.topic].map((t) => `時事：${t}`),
      ...[...f.src].map((k) => `來源：${srcLabel.get(k) || k}`),
      ...[...f.sig].map((x) => `訊號：${x}`),
      ...[...f.phone].map((k) => `電話：${P.get(k) || k}`),
      ...[...f.cond].map((k) => `條件：${C.get(k) || k}`),
      ...[...f.mine].map((k) => `比對：${M.get(k) || k}`),
    ];
  }
  function drawChips() {
    const count = (except, pred) => items.filter((it) => pred(it) && passes(it, except)).length;
    $('#mix-gTopic').hidden = !topics.length;   // 沒有有效的時事主題就整組不出現
    chips($('#mix-fTopic'), topics.map((t) => [t, t, count('topic', (it) => it.topic === t)]), f.topic);
    chips($('#mix-fSrc'), (global.MIX_SOURCES || []).map((s) => [s.key, s.label, count('src', (it) => it.facts.some((x) => x.key === s.key))]), f.src);
    const sigs = new Map();
    // 籤旁的數字＝「再加這個會剩幾家」：連目前按著的訊號一起算，所以會跟著減少（版本 424）
    items.forEach((it) => { if (passes(it)) new Set(it.signals.map(sigKey)).forEach((s) => sigs.set(s, (sigs.get(s) || 0) + 1)); });
    f.sig.forEach((s) => { if (!sigs.has(s)) sigs.set(s, 0); });
    chips($('#mix-fSig'), [...sigs.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => [s, s, n]), f.sig);
    chips($('#mix-fPhone'), PHONE.map(([k, label]) => [k, label, count('phone', (it) => phoneKinds(it).includes(k))]), f.phone);
    chips($('#mix-fCond'), COND.map(([k, label, fn]) => [k, label, count('cond', fn)]), f.cond);
    chips($('#mix-fMine'), MINE.map(([k, label]) => [k, label, count('mine', (it) => mineKey(it) === k)]), f.mine);
  }

  const findbiz = (taxId, text) => (taxId && global.Normalize && global.Normalize.findbizUrl
    ? el('a', { href: global.Normalize.findbizUrl(taxId, text), target: '_blank', rel: 'noopener', textContent: text, title: '商工登記公示資料（開新分頁）' })
    : el('span', { textContent: text }));
  const copyName = (name) => (typeof global.copyDot === 'function' ? global.copyDot(name, '複製公司名稱', `已複製：${name}`) : '');
  const fitBadges = (it) => {
    if (!global.Fit || !global.Fit.ready()) return [];
    const f = global.Fit.of({ capital: (it.d.capital || 0) / 1000, revenue: 0, dealing: false, text: '', risks: it.signals.filter((s) => /^⚠ /.test(s)), flags: it.builder ? ['builder'] : [], group: 0 });
    return f ? f.badges.filter((x) => !x.quiet).slice(0, 2) : [];
  };
  const whyOf = (it) => (global.Why ? global.Why.of(it.signals) : { line: '', lead: '', layer: '', layers: [], rest: it.signals.filter((s) => !/^⚠ /.test(s)) });
  function card(it) {
    const d = it.d;
    const why = whyOf(it);
    const isHidden = isHid(it);
    // 尋寶地圖的小旗子（版本 588；使用者 2026/12/20「都做」第四項）：四種需求證據各一種顏色的旗子（Why 的 A～D 層），沒有證據的插白旗
    const layers = (why.layers && why.layers.length) ? why.layers : [''];
    const flags = el('span', { className: 'mix-flags', title: layers[0] ? layers.map((k) => global.Why.labelOf(k)).join('、') : '沒有需求證據' },
      layers.map((k) => el('i', { className: `mix-flag is-${k || 'none'}` })));
    const top = el('div', { className: 'card-top' }, [
      flags,
      el('span', { className: 'card-name' }, [findbiz(d.taxId, it.name), copyName(it.name)]),
      // 版本 547：只寫一句「為什麼打」（Why.of 挑最有力的那個訊號），⚠ 照舊標；其他籤收進底下「其他 N 個訊號」
      ...(why.line ? [el('span', { className: `badge badge-up badge-why${why.layer ? '' : ' is-bg'}`, textContent: `為什麼打：${why.line}`, title: why.layer ? `需求證據：${why.layers.map((k) => global.Why.labelOf(k)).join('、')}` : '沒有缺錢的證據，只有描述公司的標籤' })] : []),
      ...it.signals.filter((s) => /^⚠ /.test(s)).map((s) => el('span', { className: 'badge badge-risk', textContent: s })),
      // 版本 663：有營造牌（商工登記有綜合營造業）的標出來——一般組不能做，除非老闆另有一家沒有營造牌的公司；順序不動
      // 版本 765：負責人是上市櫃老闆的，加之前就看得到；只是提醒，順序不動
      it.bossListed ? el('span', { className: 'badge badge-foreign badge-boss-listed', textContent: it.bossListed.text, title: it.bossListed.title }) : '',
      it.builder && global.builderMark ? el('span', { className: 'badge badge-builder', textContent: `${global.builderMark.badge}・一般組不能做`, title: global.builderMark.title }) : '',
      // 能不能做（版本 666）：公開資料看得到的只有資本額與警示籤；要注意的才標
      ...fitBadges(it).map((x) => el('span', { className: `badge badge-fit badge-fit-${x.level}`, textContent: x.text, title: '照你教的規則判斷的，只是提醒' })),
      it.topic ? el('span', { className: 'badge badge-up badge-topic', textContent: `時事（${it.topic}）` }) : '',
      d.branchKey ? el('span', { className: 'badge badge-branch', textContent: d.branchKey }) : '',
      !it.mine ? '' : it.mine.declined
        ? el('span', { className: 'badge badge-own', textContent: `名單上是禁止推廣${it.mine.lastDate ? `・${mmdd(it.mine.lastDate)}` : ''}` })
        : el('span', { className: 'badge badge-mine is-log', textContent: `已在名單${it.mine.addedDate ? `・${mmdd(it.mine.addedDate)} 加入` : ''}${it.mine.lastDate ? `・上次 ${mmdd(it.mine.lastDate)}` : ''}${it.mine.nextDate ? `・下次 ${mmdd(it.mine.nextDate)}` : ''}　📝 記錄`, title: '點一下打開名單上這一筆，直接記這通電話', onclick: () => openLog(it.mine.id) }),
    ]);
    const phone = el('div', { className: 'card-actions phone-search' }, [
      ...(d.tel ? [el('a', { className: 'tel', href: `tel:${d.tel.replace(/[^\d+#]/g, '')}`, textContent: `📞 ${d.tel}` }), typeof global.copyTel === 'function' ? global.copyTel(d.tel) : '',
        d.telFound ? el('span', { className: 'badge badge-found', textContent: d.telFound.conf === '確定' ? '網路查到' : '網路查到・打前核對', title: d.telFound.src || '' }) : '',
        d.telFound && d.telFound.note ? el('span', { className: 'muted found-note', textContent: d.telFound.note }) : ''] : [el('span', { className: 'muted', textContent: '📞 沒電話' })]),
      ...(typeof global.phoneSearchLinks === 'function' ? global.phoneSearchLinks(it.name, d.address) : []),
    ]);
    const meta = el('div', { className: 'card-meta' }, [
      d.capital ? el('span', { textContent: `💰 資本額 ${money(d.capital)}` }) : el('span', { className: 'muted', textContent: '💰 資本額不明' }),
      d.years != null ? el('span', { textContent: `🎂 成立 ${d.years} 年` }) : el('span', { className: 'muted', textContent: '🎂 成立時間不明' }),
      d.address ? el('span', { textContent: `📍 ${d.address}` }) : '',
      d.taxId ? el('span', { textContent: `#${d.taxId}` }) : '',
    ]);
    // 每一份名單看到的那一句（版本 327：來源名稱不再是連結，那幾頁的按鈕收掉了）
    const srcs = el('ul', { className: 'mix-srcs' }, it.facts.map((x) => el('li', {}, [
      el('span', { className: 'mix-src', textContent: x.label }),
      document.createTextNode(`：${x.info || ''}`),
    ])));
    const add = el('button', { className: 'btn btn-tiny btn-primary mix-add-one', type: 'button', textContent: '加入客戶名單' });
    add.onclick = async () => {
      add.disabled = true;
      try { await it.facts[0].add(); } finally { add.disabled = false; }
      await reload();
      // 加入時勾著哪些籤（版本 533）：記在那一家，覆盤算每顆籤加了幾家、約到幾場
      if (typeof global.noteAddChips === 'function') await global.noteAddChips(it.key, it.name, chipLabels(), it.signals);
    };
    // 版本 572：現在還不缺、之後可能缺的——加入名單並放進盯時機（不排日期，有新事件才跳到今天要打）
    const watch = el('button', { className: 'btn btn-tiny mix-watch-one', type: 'button', textContent: '👁 盯時機', title: '加進名單但先不排：公開資料上有新事件（得標、買或租廠房辦公室、增資、訴訟、新的動保…）才跳到今天要打' });
    watch.onclick = async () => {
      watch.disabled = true; add.disabled = true;
      try { await it.facts[0].add(); } finally { watch.disabled = false; add.disabled = false; }
      await reload();
      if (typeof global.noteAddChips === 'function') await global.noteAddChips(it.key, it.name, chipLabels(), it.signals);
      if (typeof global.watchAfterAdd === 'function' && await global.watchAfterAdd(it.key, it.name)) { await reload(); toast('放進盯時機了：有新事件才跳到今天要打'); }
    };
    const actions = el('div', { className: 'card-actions' }, [it.mine ? '' : add, it.mine ? '' : watch,
      isHidden ? el('button', { className: 'btn btn-tiny', type: 'button', textContent: '放回來', onclick: () => { unhide(it); render(); } })
        : el('button', { className: 'btn btn-tiny mix-hide', type: 'button', textContent: '這家不用了', onclick: () => { hide(it); render(); toast('藏起來了（七份名單一起藏）'); } })]);
    // 按了訊號籤、而那顆籤收在底下時自動打開，看得到為什麼它在篩選結果裡
    const more = why.rest.length ? el('details', { className: 'mix-more', open: why.rest.some((s) => f.sig.has(sigKey(s))) }, [
      el('summary', { textContent: `其他 ${why.rest.length} 個訊號` }),
      el('div', { className: 'mix-more-list' }, why.rest.map((s) => el('span', { className: 'badge badge-up', textContent: s }))),
    ]) : '';
    return el('article', { className: `card leads-card mix-card${it.mine ? ' is-mine' : d.branchKey === myBranch() ? ' is-up' : ''}${isHidden ? ' is-hidden' : ''}`, 'data-key': it.key }, [top, more, phone, meta, srcs, actions]);
  }

  let current = [];
  function render() {
    if (!root || !items) return;
    drawChips();
    current = items.filter((it) => passes(it, null));
    let byDate = false;
    if (f.src.size || f.sig.size) {
      const rows = current.map((it, i) => [it, sortDate(it), i]);
      byDate = rows.some((x) => x[1]);
      if (byDate) current = rows.sort((a, b) => (a[1] === b[1] ? a[2] - b[2] : a[1] < b[1] ? 1 : -1)).map((x) => x[0]);
    }
    // 版本 668（使用者 2026/12/26「2可以做」）：一般組不能做的（有營造牌、資本額 5 億以上）排到最後；照列、不藏（各頁是排序不是門檻）
    { const large = (global.Rules && global.Rules.LARGE_CAPITAL_LIMIT ? global.Rules.LARGE_CAPITAL_LIMIT : 500000) * 1000;
      const cant = (it) => !!it.builder || (Number(it.d && it.d.capital) || 0) >= large;
      if (current.some(cant)) current = [...current.filter((it) => !cant(it)), ...current.filter(cant)]; }
    saveF();
    { const bar = $('#mix-news');
      bar.hidden = !news; bar.textContent = '';
      if (news) bar.append(
        el('span', { className: 'news-bar-text' }, [el('b', { textContent: `📰 新聞「${news.name}」相關的 ${current.length.toLocaleString()} 家` }), document.createTextNode(`　${news.what}`)]),
        el('button', { className: 'btn btn-tiny news-bar-back', type: 'button', textContent: '← 回新聞', onclick: () => { if (typeof global.switchTab === 'function') global.switchTab('news'); } }),
        el('button', { className: 'btn btn-tiny news-bar-off', type: 'button', textContent: '✕ 看回全部', onclick: () => { news = null; limit = PAGE; render(); } })); }
    const host = $('#mix-cards');
    host.textContent = '';
    current.slice(0, limit).forEach((it) => host.append(card(it)));
    const multi = current.filter((it) => it.facts.length > 1).length;
    const mineN = current.filter((it) => it.mine).length;
    const oldN = Number(global.mixOldHidden) || 0;   // 版本 452：成立太老的不列（版本 527 起 15 年），寫出藏了幾家
    const notes = [multi ? `${multi} 家出現在兩份以上的名單` : '', mineN ? `${mineN} 家已在名單` : ''].filter(Boolean);
    $('#mix-count').innerHTML = `符合 <b>${current.length.toLocaleString()}</b> 家<span class="muted">${notes.length ? `　／ 其中 ${notes.join('、')}` : ''}${oldN ? `　／ 成立 ${(global.Rules && global.Rules.AGE_OLD) || 15} 年以上的 ${oldN.toLocaleString()} 家不列` : ''}${byDate ? `　／ 照日期從新到舊排${noPhoneLast() ? '，沒電話的排最後' : ''}` : ''}${f.q.trim() ? '　／ 搜尋中：篩選先不算，字清掉就恢復' : ''}</span>`;
    $('#mix-more').hidden = current.length <= limit;
    $('#mix-empty').hidden = !!current.length;
    $('#mix-empty').textContent = items.length ? '沒有符合條件的，把篩選放寬試試。' : '各份名單都還沒載好。';
    const hid = items.filter((it) => !it.old && isHid(it)).length;
    $('#mix-hidden').hidden = !hid;
    $('#mix-hidden').textContent = `${showHidden ? '收起' : '顯示'}藏起來的 ${hid} 家`;
    const pill = document.getElementById('countMix');
    if (pill) pill.textContent = current.length.toLocaleString();
  }
  function drawStatus() {
    const host = $('#mix-status');
    if (!host) return;
    host.textContent = '';
    host.append(el('strong', { textContent: '各份名單的更新：' }));
    status.forEach((s, i) => host.append(el('span', { textContent: `${i ? '・' : ''}${s.label} ${s.every}${s.at ? `（${s.at.replace(/-/g, '/')} 更新${s.extra ? `，${s.extra}` : ''}）` : s.err ? '（讀不到）' : ''}` })));
  }

  let seenVersion = -1;
  async function reload() {
    seenVersion = global.srcHiddenVersion || 0;
    $('#mix-loading').hidden = false;
    $('#mix-loading').textContent = '九份名單合併中…（第一次要下載各份資料，會久一點）';
    try {
      const got = typeof global.mixCandidates === 'function' ? await global.mixCandidates() : [];
      items = await (global.mapSoft || ((l, fn) => l.map(fn)))(got, (it) => { const d = digest(it); return { ...it, d, blob: [it.name, d.taxId, d.address, d.tel, ...it.signals, ...it.facts.map((x) => `${x.label} ${x.info || ''}`)].join(' ').toLowerCase() }; });
    } catch (err) { console.error(err); toast(`新名單合併失敗：${err.message}`); items = []; }
    $('#mix-loading').hidden = true;
    markTopics(); markFound(); markDeleted();
    render();
  }

  function build() {
    root.textContent = '';
    const group = (label, node, forId) => el('div', { className: 'leads-group' }, [
      forId ? el('label', { htmlFor: forId, textContent: label }) : el('span', { className: 'lbl', textContent: label }), node]);
    const filters = el('details', { className: 'leads-filters', id: 'mix-filters' }, [
      el('summary', {}, [el('strong', { textContent: '篩選' })]),
      // data-group：使用統計只記「篩選（哪一組）」，不記籤上的字，才看得出哪一組該改預設
      Object.assign(group('時事（每天的新名單先挑這些）', el('div', { className: 'chips', id: 'mix-fTopic', 'data-group': '時事' })), { id: 'mix-gTopic', hidden: true }),
      group('來源', el('div', { className: 'chips', id: 'mix-fSrc', 'data-group': '來源' })),
      group('訊號', el('div', { className: 'chips', id: 'mix-fSig', 'data-group': '訊號' })),
      group('電話', el('div', { className: 'chips', id: 'mix-fPhone', 'data-group': '電話' })),
      group('條件（都要符合）', el('div', { className: 'chips', id: 'mix-fCond', 'data-group': '條件' })),
      group('跟我的名單比對', el('div', { className: 'chips', id: 'mix-fMine', 'data-group': '比對' })),
      group('關鍵字', el('input', { id: 'mix-q', type: 'search', placeholder: '名稱、統編、地址、電話、訊號', autocomplete: 'off' }), 'mix-q'),
      el('div', { className: 'leads-row' }, [
        el('button', { className: 'btn btn-tiny', id: 'mix-reset', type: 'button', textContent: '清除篩選' }),
        el('button', { className: 'btn btn-tiny', id: 'mix-hidden', type: 'button', hidden: true })]),
    ]);
    filters.open = (() => { try { return localStorage.getItem('leads-filters-open') === '1'; } catch (e) { return false; } })();
    loadF();
    filters.querySelector('#mix-q').value = f.q;
    root.append(
      el('div', { className: 'news-bar', id: 'mix-news', hidden: true }),
      filters,
      el('div', { className: 'leads-head' }, [el('div', { className: 'leads-count', id: 'mix-count', textContent: '—' })]),
      el('div', { className: 'mix-legend', 'aria-label': '旗子的意思' }, [['A', '在外面借錢'], ['B', '剛買／租場所'], ['C', '接了標案'], ['D', '在擴編增資'], ['none', '沒證據']]
        .map(([k, t]) => el('span', {}, [el('i', { className: `mix-flag is-${k}` }), document.createTextNode(t)]))),
      el('div', { className: 'leads-loading', id: 'mix-loading', hidden: true }),
      el('div', { className: 'cards', id: 'mix-cards' }),
      el('div', { className: 'empty', id: 'mix-empty', hidden: true }),
      el('div', { className: 'leads-row leads-more' }, [el('button', { className: 'btn', id: 'mix-more', type: 'button', textContent: '載入更多', hidden: true })]),
      // 各份名單的更新收成一行，點了才展開（畫面瘦身；上面那段說明也拿掉了）
      el('details', { className: 'leads-foot mix-status-box' }, [
        el('summary', { className: 'muted', textContent: '資料更新狀態' }),
        el('p', { className: 'muted mix-status', id: 'mix-status' })]),
    );
    let qt = null;
    $('#mix-q').oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { f.q = e.target.value; limit = PAGE; render(); }, 120); };
    $('#mix-more').onclick = () => { limit += PAGE; render(); };
    $('#mix-hidden').onclick = () => { showHidden = !showHidden; limit = PAGE; render(); };
    $('#mix-reset').onclick = () => { f.src.clear(); f.sig.clear(); f.cond.clear(); f.phone.clear(); f.mine.clear(); f.topic.clear(); f.q = ''; $('#mix-q').value = ''; news = null; showHidden = false; limit = PAGE; render(); };
  }

  function show() {
    if (!root) root = document.getElementById('paneMix');
    if (!root) return;
    if (!loading) {
      build();
      loading = reload();
      if (typeof global.mixSourceStatus === 'function') global.mixSourceStatus().then((s) => { status = s; drawStatus(); }).catch(() => {});
      return;
    }
    if ((global.srcHiddenVersion || 0) !== seenVersion) { loading = reload(); return; }
    markDeleted();   // 名單上剛刪掉的不列（版本 557）
    markTopics(); markFound();   // 時事主題、上網查到的電話可能剛同步進來（版本 460、473）
    if (items && typeof global.mixMine === 'function') global.mixMine(items);   // 名單變了（別的分頁加的、同步拉的）重新比對（版本 336）
    render();
  }
  /*
   * 新聞相關公司（版本 683）。
   * newsCount：新聞分頁要寫「名單池 N 家」——名單池還沒合併過就先在背景合併（畫在藏著的那一頁上），算的方式跟點進去看到的一樣：
   * 「條件」「電話」「跟我的名單比對」照他現在勾的，來源／訊號／時事／關鍵字不算（點進去時會清掉，新聞主題取代它們）。
   * openNews：清掉來源／訊號／時事／關鍵字、只列這個主題相關的；順序照名單池原本的（需求證據在前、本命區在前）。
   */
  function ensureItems() {
    if (!root) root = document.getElementById('paneMix');
    if (!root) return Promise.resolve();
    if (!loading) { build(); loading = reload(); if (typeof global.mixSourceStatus === 'function') global.mixSourceStatus().then((s) => { status = s; drawStatus(); }).catch(() => {}); }
    return loading;
  }
  const passNews = (it, key) => !it.del && !it.old && !isHid(it) && (it.news || []).includes(key)
    && COND.every(([k, , fn]) => !f.cond.has(k) || fn(it))
    && (!f.phone.size || phoneKinds(it).some((k) => f.phone.has(k)))
    && (!f.mine.size || f.mine.has(mineKey(it)));
  async function newsCount(key) {
    await ensureItems();
    markDeleted(); markFound();
    if (typeof global.mixMine === 'function') global.mixMine(items);
    return items.filter((it) => passNews(it, key)).length;
  }
  function openNews(key, name, what) {
    news = { key, name, what };
    f.src.clear(); f.sig.clear(); f.topic.clear(); f.q = '';
    showHidden = false; limit = PAGE;
    if (root && root.querySelector('#mix-q')) root.querySelector('#mix-q').value = '';
  }
  const clearNews = () => { news = null; };
  global.Mix = { show, reload: () => (root ? reload() : Promise.resolve()), newsCount, openNews, clearNews };
})(window);

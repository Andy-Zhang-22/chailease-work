/*
 * 「新設工廠」分頁：經濟部「生產中工廠清冊」（data.gov.tw 6569）裡最近登記的工廠。
 *
 * 使用者：「還有什麼能讓我做的嗎」→ 選「新設立或變更的工廠」、「1、2能做嗎」→ 2 可以做。剛登記工廠＝在擴廠、買設備、擴產能，
 * 是「正在花錢」的訊號，接動產擔保那條線；利率不敏感。
 * 資料由 GitHub Actions 每月抓好放 leads/factory/（tools/fetch-factory.mjs，只留新北市、臺北市、最近 12 個月登記的）：
 *   factory.csv：統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數
 *   名稱是工廠名稱；同一家好幾個廠只留最近登記的那一個（工廠數另外記）。電話對貿易署的電話表；成立日期（公司的）、資本額是
 *   fill-founded.mjs 查商工登記填的。
 * 程式照「剛開始請人」（nhi.js）那一頁：篩選、加入名單、每日新名單揉合都同一套。
 *
 * 剛買廠房（使用者：「透過政府實價登陸的系統跟工廠登記的公開資料去交叉比對」「找近三年的」）：fetch-factory.mjs 拿實價登錄最近約三年的
 * 廠房／廠辦買賣跟全部工廠比到同一戶（tools/lvr.mjs），工廠在成交後 36 個月內登記的記上 買廠年月,買廠總價,買廠型態；
 * 不在最近 12 個月裡的也加進來。買廠房多半跟銀行辦房貸、剛付完頭期款，算「剛擴張」，這一頁的「利率不敏感」也算它（每日新名單的順序沒動）。
 */
(function (global) {
  'use strict';

  const PAGE = 60;
  const DATA_BASE = 'leads/factory/';
  const HIDDEN_KEY = 'factory-hidden-v1';
  const CSV_HEAD = ['公司名稱', '統編', '分級', '成立', '資本額', '電話', '負責人', 'KEYMAN', '產業別', '下次聯絡日', '最近聯絡日', '訪談內容', '地址', '名單新增日期', '國家'];
  const WHEN = [['m3', '3 個月內'], ['m6', '3～6 個月'], ['y1', '半年以上']];
  const AGE = [['lt1', '未滿 1 年（新公司）'], ['lt5', '1～5 年'], ['5to10', '5～10 年'], ['ge10', '10 年以上'], ['unknown', '不明']];
  const ORG = [['company', '公司'], ['biz', '商行／企業社'], ['other', '其他']];

  let root = null;
  const $ = (sel) => root.querySelector(sel);
  // 「已在名單　📝 記錄」：打開名單上那一筆、直接捲到「記錄這通電話」（使用者：在新名單打完電話不用再回重點名單搜尋）
  const openLog = (id) => { if (typeof global.openCustomerLog === 'function') global.openCustomerLog(id); else if (typeof global.openCustomer === 'function') global.openCustomer(id); };
  const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const parseCsv = (text) => (global.Leads && global.Leads.parseCsv ? global.Leads.parseCsv(text) : [[]]);
  const el = (tag, props, children) => {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (k.includes('-')) n.setAttribute(k, v); else n[k] = v; });
    (children || []).forEach((c) => { if (c !== '' && c != null) n.append(c); });
    return n;
  };
  const copyTel = (t) => (typeof global.copyTel === 'function' ? global.copyTel(t) : '');   // 電話後面的複製鈕
  function toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
  }

  /* ---------------- 純邏輯 ---------------- */

  const parseAnyDate = (s) => (global.Biz && global.Biz.parseAnyDate ? global.Biz.parseAnyDate(s) : null);
  const yearsSince = (dt, today) => (global.Biz && global.Biz.yearsSince ? global.Biz.yearsSince(dt, today) : null);
  const money = (n) => (global.Biz && global.Biz.money ? global.Biz.money(n) : String(n));
  const thousands = (yuan) => (yuan ? Math.round(yuan / 1000).toLocaleString() : '');
  const ageOf = (r) => (!r.founded ? 'unknown' : r.years < 1 ? 'lt1' : r.years < 5 ? 'lt5' : r.years < 10 ? '5to10' : 'ge10');
  // 組織：清冊有「工廠組織型態」（有限公司、股份有限公司、獨資、合夥…）
  const orgOf = (r) => (/公司$/.test(r.orgType) && !/分公司/.test(r.orgType) ? 'company' : /獨資|合夥/.test(r.orgType) ? 'biz' : r.orgType ? 'other' : (/公司/.test(r.name) ? 'company' : 'other'));
  /** 登記年月 11508／202508／2025-08 → { y, m } */
  function parseYm(s) {
    const t = String(s || '').replace(/\D/g, '');
    if (t.length === 6) return { y: +t.slice(0, 4), m: +t.slice(4) };
    if (t.length === 5) return { y: +t.slice(0, 3) + 1911, m: +t.slice(3) };
    return null;
  }
  const ymLabel = (ym) => (ym ? `${ym.y}/${String(ym.m).padStart(2, '0')}` : '');
  const ymIso = (ym) => (ym ? `${ym.y}-${String(ym.m).padStart(2, '0')}` : '');   // factsOf 的 ym 給 app.js 比月份（ymKey 另有用途）
  /** 登記年月距今幾個月（同一個月＝0） */
  const monthsSinceYm = (ym, today) => { const t = today || new Date(); return Math.max(0, (t.getFullYear() - ym.y) * 12 + (t.getMonth() + 1 - ym.m)); };
  const whenOf = (r) => (r.regMonths == null ? 'y1' : r.regMonths < 3 ? 'm3' : r.regMonths < 6 ? 'm6' : 'y1');
  /*
   * 電話的種類：有電話／手機／沒電話。「手機」是「有電話」的一部分（使用者：「還有哪邊可以精準找到公司負責人的手機」——
   * 登記上填手機當聯絡電話的，多半就是老闆本人）。籤是「或」的關係：只按「手機」就只剩手機的。
   */
  const isMobile = (tel) => /^0?9\d{8}$/.test(String(tel || '').replace(/\D/g, '').replace(/^886/, '0'));
  const phoneKinds = (r) => (r.tel ? (isMobile(r.tel) ? new Set(['Y', 'M']) : new Set(['Y'])) : new Set(['N']));
  function branchOf(address) {
    if (!global.Rules || !global.Normalize) return { key: '', label: '', kind: '', city: '', district: '' };
    const { city, district } = global.Normalize.parseAddress(address);
    const b = global.Rules.branchOf(city, district);
    const key = b.kind === 'branch' ? `${b.branches[0]}分公司`
      : b.kind === 'common' ? `${b.branches.join('／')}共同區`
      : b.kind === 'shared' ? '全公司共同區域'
      : (city ? '不在劃分表上' : '無地址');
    return { key, label: b.label || key, kind: b.kind, city, district, b };
  }
  /** factory.csv 一列 → 卡片資料 */
  function toRecord(o, today) {
    const r = {
      taxId: String(o['統編'] || '').replace(/\D/g, ''), name: String(o['名稱'] || '').trim(),
      address: String(o['地址'] || '').trim(), indCode: String(o['行業代號'] || '').trim(), industry: String(o['行業'] || '').trim(),
      tel: String(o['電話'] || '').trim(),
      founded: parseAnyDate(o['成立日期']),
      ym: parseYm(o['登記年月']),
      capital: Number(String(o['資本額'] || '').replace(/\D/g, '')) || 0,   // 元；fill-founded 查商工登記填的，0＝還沒查到
      products: String(o['主要產品'] || '').trim(), orgType: String(o['組織型態'] || '').trim(),
      factories: Number(o['工廠數']) || 1,
      bought: parseYm(o['買廠年月']) ? { ym: parseYm(o['買廠年月']), price: Number(String(o['買廠總價'] || '').replace(/\D/g, '')) || 0, type: String(o['買廠型態'] || '').trim() } : null,
      // 剛租廠房（版本 490）：實價登錄租賃檔，工廠在起租後 12 個月內登記的那一戶；price＝月租
      rented: parseYm(o['租廠年月']) ? { ym: parseYm(o['租廠年月']), price: Number(String(o['租廠月租'] || '').replace(/\D/g, '')) || 0, type: String(o['租廠型態'] || '').trim() } : null,
    };
    if (r.bought) r.bought.months = monthsSinceYm(r.bought.ym, today);
    r.years = r.founded ? yearsSince(r.founded, today) : null;
    r.regMonths = r.ym ? monthsSinceYm(r.ym, today) : null;
    r.branch = branchOf(r.address);
    r.district = r.branch.district || '';
    r.key = r.taxId || r.name;
    r.blob = [r.name, r.taxId, r.address, r.industry, r.products, r.tel, r.bought ? '剛買廠房' : '', r.rented ? '剛租廠房' : ''].join(' ').toLowerCase();
    return r;
  }

  /* ---------------- 跟名單比對 ---------------- */

  function customerMap() {
    const byTax = new Map(); const byName = new Map();
    const views = typeof global.customerViews === 'function' ? global.customerViews() : [];
    views.forEach((v) => {
      const tax = String(v.taxId || '').replace(/\D/g, '');
      if (tax && !byTax.has(tax)) byTax.set(tax, v);
      if (v.company && !byName.has(v.company)) byName.set(v.company, v);
    });
    return { byTax, byName };
  }
  const mineOf = (r, cm) => (r.taxId && cm.byTax.get(r.taxId)) || (r.name && cm.byName.get(r.name)) || null;
  const declined = (v) => !!v && (v.blocked || v.outcome === 'blocked');
  const mineKey = (r, cm) => { const m = mineOf(r, cm); return m ? (declined(m) ? 'declined' : 'in') : 'out'; };
  const mmdd = (iso) => { const m = String(iso || '').match(/^\d{4}-(\d{2})-(\d{2})/); return m ? `${+m[1]}/${+m[2]}` : ''; };
  const myBranch = () => { let b = ''; try { b = localStorage.getItem('my-branch') || ''; } catch (e) { /* 無痕 */ } return `${b || '新莊'}分公司`; };

  /* ---------------- 狀態 ---------------- */

  let index = null;
  let rows = [];
  let limit = PAGE;
  let ready = false;
  let showHidden = false;
  // 「利率不敏感」預設勾（使用者：「在各來源的分頁裡也預設篩選利率不敏感的」）；rate-filter-default＝'0' 是預設不勾（測試用）
  const rateDefault = () => { try { return localStorage.getItem('rate-filter-default') === '0' ? [] : ['Y']; } catch (e) { return ['Y']; } };
  const f = { bought: new Set(), rate: new Set(rateDefault()), branches: new Set(), districts: new Set(), when: new Set(), ages: new Set(), org: new Set(), phone: new Set(), mine: new Set(), q: '' };
  let hidden = new Set();
  try { hidden = new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]')); } catch (e) { hidden = new Set(); }
  const saveHidden = () => { try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden])); } catch (e) { /* 無痕 */ } };
  /*
   * 「這家不用了」各頁互通（使用者：「分頁各自的資訊都能互通」）：除了這一頁自己的清單，也記在共用的那份（依統編，app.js 的 srcHide），
   * 在任何一頁藏，六頁與合併頁都藏；放回來也一起。
   */
  const taxOfRec = (r) => String(r.taxId || '').replace(/\D/g, '');
  const isHid = (r) => hidden.has(r.key) || (typeof global.srcHidden === 'function' && global.srcHidden(taxOfRec(r)));
  // 有統編就只記共用那份（不然別頁「放回來」收不回這一頁自己的）；沒統編才記在這一頁
  const hide = (r) => { if (taxOfRec(r).length === 8 && typeof global.srcHide === 'function') global.srcHide(taxOfRec(r)); else hidden.add(r.key); };
  const unhide = (r) => { hidden.delete(r.key); if (typeof global.srcUnhide === 'function') global.srcUnhide(taxOfRec(r)); };

  const criteria = () => ({ min: (global.MoneyInput.num($('#factory-capMin')) || 0) * 1e3, max: (global.MoneyInput.num($('#factory-capMax')) || 0) * 1e3 || Infinity, terms: f.q.trim().toLowerCase().split(/\s+/).filter(Boolean), cm: customerMap() });
  function passes(r, c, except) {
    // 關鍵字欄有字就只看字對不對得上：篩選、資本額、藏起來的全部不算，字清掉照原本的條件（版本 585，使用者 2026/12/20「照你說的做」：找名單各分頁比照重點推廣名單版本 555）
    if (c.terms.length) return !deletedOf(r.name, r.taxId) && c.terms.every((t) => r.blob.includes(t));
    return (except === 'branches' || !f.branches.size || f.branches.has(r.branch.key))
      && (except === 'districts' || !f.districts.size || f.districts.has(r.district))
      && (except === 'when' || !f.when.size || f.when.has(whenOf(r)))
      && (except === 'ages' || !f.ages.size || f.ages.has(ageOf(r)))
      && (except === 'org' || !f.org.size || f.org.has(orgOf(r)))
      && (except === 'cap' || ((c.min <= 0 && c.max === Infinity) || (r.capital >= c.min && r.capital <= c.max)))   // 沒設門檻時沒查到資本額的也列
      && (except === 'rate' || !f.rate.size || f.rate.has(rateKey(r)))
      && (except === 'bought' || !f.bought.size || f.bought.has(r.bought ? 'Y' : 'N'))
      && (except === 'phone' || !f.phone.size || [...f.phone].some((k) => phoneKinds(r).has(k)))
      && (except === 'mine' || !f.mine.size || f.mine.has(mineKey(r, c.cm)))
      && (showHidden || !(isHid(r) || deletedOf(r.name, r.taxId)))
      && c.terms.every((t) => r.blob.includes(t));
  }
  const ymKey = (ym) => (ym ? `${ym.y}${String(ym.m).padStart(2, '0')}` : '0');
  const dtKey = (dt) => (dt ? `${dt.y}${String(dt.m).padStart(2, '0')}${String(dt.d).padStart(2, '0')}` : '0');
  function visible(c) {
    const list = rows.filter((r) => passes(r, c, null));
    const sort = $('#factory-sort').value;
    list.sort((a, b) => (sort === 'capital' ? b.capital - a.capital || ymKey(b.ym).localeCompare(ymKey(a.ym))
      : sort === 'founded' ? dtKey(b.founded).localeCompare(dtKey(a.founded))
      : sort === 'name' ? a.name.localeCompare(b.name, 'zh-Hant')
        : ymKey(b.ym).localeCompare(ymKey(a.ym)) || b.capital - a.capital));
    return list;
  }

  /* ---------------- 畫面 ---------------- */

  // 名單上刪掉的公司（公司排除）：各分頁一起當「藏起來」，放回來＝收回排除（app.js 的 deletedCompany／liftCompany）
  const deletedOf = (name, tax) => (typeof global.deletedCompany === 'function' ? global.deletedCompany(name, tax) : false);
  const restoreBtn = (name, tax) => el('button', { className: 'btn btn-tiny', type: 'button', textContent: '放回來（名單刪過）', title: '這家你在名單上刪過，匯入與每日挑選都會跳過；放回來就收回排除', onclick: async () => { if (typeof global.liftCompany === 'function') await global.liftCompany(name, tax); render(); toast('放回來了，之後匯入與每日挑選會再出現'); } });
  const typed = new Map();   // 卡片 key → 使用者貼的電話（重畫不會掉）
  // 公司名底下那排 Google／地圖／104／1111（使用者：「所有分頁的公司名底下都要有，無論有無電話；有電話的就不用輸入框」）
  function phoneBox(r, key, hasAuto) {
    const stop = (e) => e.stopPropagation();
    const input = el('input', { type: 'tel', className: 'phone-paste', placeholder: '找到電話貼這裡，加入時一起帶', autocomplete: 'off', value: typed.get(key) || '', onclick: stop });
    input.oninput = () => { const v = input.value.trim(); if (v) typed.set(key, v); else typed.delete(key); };
    return el('div', { className: 'card-actions phone-search', onclick: stop }, [
      ...(typeof global.phoneSearchLinks === 'function' ? global.phoneSearchLinks(r.name, r.address) : []),
      hasAuto ? '' : input,
    ]);
  }
  const copyName = (name) => (typeof global.copyDot === 'function' ? global.copyDot(name, '複製公司名稱', `已複製：${name}`) : '');
  // 加一家就直接打開詳細頁；那家其實早就在名單上（名稱寫法不同、別份名單加過）就打開名單上那一筆
  function openJustAdded(fileName, single, who) {
    if (!single || typeof global.customerViews !== 'function' || typeof global.openCustomer !== 'function') return;
    const v = global.customerViews().find((x) => x.source === fileName)
      || (who && typeof global.findCustomer === 'function' ? global.findCustomer(who.name, who.taxId) : null);
    if (v) global.openCustomer(v.id);
  }
  // 公司直達登記頁、商業連用統編查的結果頁（規則在 Normalize.findbizUrl）
  const findbiz = (taxId, text) => (taxId
    ? el('a', { href: global.Normalize.findbizUrl(taxId, text), target: '_blank', rel: 'noopener', textContent: text, title: '商工登記公示資料（開新分頁）' })
    : el('span', { textContent: text }));
  const wan = (yuan) => { const k = (Number(yuan) || 0) / 1000; return `${k > 0 && k < 1 ? k.toFixed(1) : Math.round(k).toLocaleString('en-US')} 仟`; };   // 版本 530：中租內部用仟元（名稱沒改）
  const boughtText = (r) => `${ymLabel(r.bought.ym)} 成交${r.bought.price ? `，總價 ${wan(r.bought.price)}` : ''}${r.bought.type ? `（${r.bought.type.replace(/\(.*\)/, '')}）` : ''}`;
  const whenText = (r) => (r.regMonths == null ? '' : r.regMonths < 1 ? '這個月' : `${r.regMonths} 個月前`);

  function card(r, c) {
    const mine = mineOf(r, c.cm);
    const isHidden = isHid(r) || deletedOf(r.name, r.taxId);
    const top = el('div', { className: 'card-top' }, [
      el('span', { className: 'card-name' }, [findbiz(r.taxId, r.name), copyName(r.name)]),
      r.regMonths != null && r.regMonths < 3 ? el('span', { className: 'badge badge-up', textContent: '剛登記工廠', title: '最近 3 個月才核准工廠登記：在設廠、擴廠' }) : '',
      r.bought ? el('span', { className: 'badge badge-up', textContent: '剛買廠房', title: '實價登錄：工廠登記的這一戶（同門牌同樓層）是成交後才登記工廠的，很可能是這家自己買的；買廠房多半有銀行房貸。也可能是房東買來出租，電話確認' }) : '',
      r.factories > 1 ? el('span', { className: 'badge badge-ind', textContent: `${r.factories} 個廠`, title: '清冊裡這家最近一年登記的工廠數' }) : '',
      r.branch.key && r.branch.kind ? el('span', { className: `badge badge-branch${r.branch.kind === 'common' ? ' badge-branch-common' : ''}`, textContent: r.branch.key, title: r.branch.label }) : '',
      mine ? (declined(mine) ? el('span', { className: 'badge badge-own', textContent: '名單上是禁止推廣' }) : el('span', { className: 'badge badge-mine is-log', textContent: `已在名單${mine.addedDate ? `・${mmdd(mine.addedDate)} 加入` : ''}${mine.lastDate ? `・上次 ${mmdd(mine.lastDate)}` : ''}　📝 記錄`, title: '點一下打開名單上這一筆，直接記這通電話', onclick: () => openLog(mine.id) })) : '',
    ]);
    const meta = el('div', { className: 'card-meta' }, [
      r.tel ? el('span', {}, ['📞 ', el('a', { href: `tel:${r.tel.replace(/[^\d+#]/g, '')}`, textContent: r.tel }), copyTel(r.tel), el('small', { className: 'muted', textContent: isMobile(r.tel) ? '（出進口登記，手機，多半是老闆本人）' : '（出進口登記）' })]) : el('span', { className: 'muted', textContent: '📞 工廠清冊沒有電話' }),
      r.industry ? el('span', { textContent: `🏷 ${r.industry}${r.indCode ? ` (${r.indCode})` : ''}` }) : '',
      r.capital ? el('span', { textContent: `💰 資本額 ${money(r.capital)}`, title: '資本總額，查商工登記來的' }) : el('span', { className: 'muted', textContent: '💰 資本額還沒查到' }),
      r.founded ? el('span', { textContent: `🎂 成立 ${r.founded.y}/${String(r.founded.m).padStart(2, '0')}（${r.years} 年）` }) : el('span', { className: 'muted', textContent: '🎂 成立日不明' }),
      r.ym ? el('span', { textContent: `🏭 ${ymLabel(r.ym)} 登記工廠（${whenText(r)}）`, title: '經濟部生產中工廠清冊：工廠登記核准的年月' }) : '',
      r.bought ? el('span', { textContent: `🏢 ${boughtText(r)}`, title: '內政部實價登錄：這一戶的成交年月、總價（沒有買方名稱）' }) : '',
      r.products ? el('span', { textContent: `📦 ${r.products}`, title: '主要產品（工廠清冊）' }) : '',
      r.address ? el('span', {}, ['📍 ', el('a', { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.address)}`, target: '_blank', rel: 'noopener', textContent: r.address })]) : '',
      r.taxId ? el('span', { textContent: `#${r.taxId}` }) : '',
    ]);
    const actions = el('div', { className: 'card-actions' }, [
      mine ? '' : el('button', { className: 'btn btn-tiny btn-primary factory-add-one', type: 'button', textContent: '加入客戶名單', onclick: () => addToList([r]) }),
      deletedOf(r.name, r.taxId) ? restoreBtn(r.name, r.taxId) : isHidden
        ? el('button', { className: 'btn btn-tiny', type: 'button', textContent: '放回來', onclick: () => { unhide(r); saveHidden(); render(); } })
        : el('button', { className: 'btn btn-tiny factory-hide', type: 'button', textContent: '這家不用了', onclick: () => { hide(r); saveHidden(); render(); toast('藏起來了'); } }),
    ]);
    return el('article', { className: `card leads-card factory-card${r.branch.key === myBranch() ? ' is-up' : ''}${isHidden ? ' is-hidden' : ''}`, 'data-key': r.key }, [top, phoneBox(r, r.key, !!r.tel || !!mine), meta, typeof global.crossLine === 'function' ? global.crossLine(r.taxId, 'factory') : '', actions]);
  }

  function chips(host, options, set) {
    host.textContent = '';
    options.forEach(([value, label, count]) => {
      const b = el('button', { className: 'chip', type: 'button' }, [document.createTextNode(label), count != null ? el('small', { textContent: String(count) }) : '']);
      b.setAttribute('aria-pressed', String(set.has(value)));
      b.onclick = () => { if (set.has(value)) set.delete(value); else set.add(value); limit = PAGE; render(); };
      host.append(b);
    });
  }
  function drawChips(c) {
    const facet = (except, pred) => { let n = 0; rows.forEach((r) => { if (pred(r) && passes(r, c, except)) n += 1; }); return n; };
    const count = (except, keyOf) => { const m = new Map(); rows.forEach((r) => { if (!passes(r, c, except)) return; const k = keyOf(r); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
    const bc = count('branches', (r) => r.branch.key);
    const order = (k) => (k === myBranch() ? -1 : /分公司$/.test(k) ? 0 : /共同區$/.test(k) ? 1 : 2);
    const bkeys = [...new Set([...bc.keys(), ...f.branches])].sort((a, b) => order(a) - order(b) || (bc.get(b) || 0) - (bc.get(a) || 0));
    chips($('#factory-fBranch'), bkeys.map((k) => [k, k, bc.get(k) || 0]), f.branches);
    const dc = count('districts', (r) => r.district);
    const dkeys = [...new Set([...dc.keys(), ...f.districts])].sort((a, b) => (dc.get(b) || 0) - (dc.get(a) || 0));
    chips($('#factory-fDistrict'), dkeys.map((k) => [k, k, dc.get(k) || 0]), f.districts);
    chips($('#factory-fWhen'), WHEN.map(([k, label]) => [k, label, facet('when', (r) => whenOf(r) === k)]), f.when);
    chips($('#factory-fAge'), AGE.map(([k, label]) => [k, label, facet('ages', (r) => ageOf(r) === k)]), f.ages);
    chips($('#factory-fOrg'), ORG.map(([k, label]) => [k, label, facet('org', (r) => orgOf(r) === k)]), f.org);
    chips($('#factory-fBought'), [['Y', '剛買廠房'], ['N', '其他']].map(([k, label]) => [k, label, facet('bought', (r) => (r.bought ? 'Y' : 'N') === k)]), f.bought);
    chips($('#factory-fRate'), [['Y', '利率不敏感'], ['N', '其他']].map(([k, label]) => [k, label, facet('rate', (r) => rateKey(r) === k)]), f.rate);
    chips($('#factory-fPhone'), [['Y', '有電話'], ['M', '手機'], ['N', '沒電話']].map(([k, label]) => [k, label, facet('phone', (r) => phoneKinds(r).has(k))]), f.phone);
    chips($('#factory-fMine'), [['out', '名單裡沒有'], ['in', '已在我的名單裡'], ['declined', '名單上禁止推廣']].map(([k, label]) => [k, label, facet('mine', (r) => mineKey(r, c.cm) === k)]), f.mine);
  }

  let current = [];
  function render() {
    if (!ready) return;
    const c = criteria();
    drawChips(c);
    current = visible(c);
    const host = $('#factory-cards');
    host.textContent = '';
    current.slice(0, limit).forEach((r) => host.append(card(r, c)));
    const fresh = current.filter((r) => !mineOf(r, c.cm)).length;
    $('#factory-count').innerHTML = `符合 <b>${current.length.toLocaleString()}</b> 家<span class="muted">${current.length - fresh ? `　／ 其中 ${current.length - fresh} 家已在名單` : ''}</span>`;
    const del = rows.filter((r) => deletedOf(r.name, r.taxId)).length;
    const hid = rows.filter((r) => isHid(r)).length + del;
    const hb = $('#factory-hidden');
    hb.hidden = !hid;
    hb.textContent = `${showHidden ? '收起' : '顯示'}藏起來的 ${hid} 家${del ? `（含名單刪過的 ${del} 家）` : ''}`;
    $('#factory-more').hidden = current.length <= limit;
    $('#factory-empty').hidden = !!current.length;
    $('#factory-empty').textContent = rows.length ? '沒有符合條件的，把篩選放寬試試。' : '';
    $('#factory-add').disabled = !fresh;
    $('#factory-add').textContent = `把篩出來的加入客戶名單${fresh ? `（${Math.min(fresh, 200)} 家）` : ''}`;
    $('#factory-export').disabled = !current.length;
    const pill = document.getElementById('countFactory');
    if (pill) pill.textContent = current.length.toLocaleString();
  }

  /* ---------------- 加入客戶名單 ---------------- */

  function noteFor(r) {
    // 只留重點（使用者：「訪談紀錄那的文字有點太多」）
    return [`工廠登記 ${r.ym ? `${r.ym.y}-${String(r.ym.m).padStart(2, '0')} ` : ''}新登記`, r.bought ? `${ymIso(r.bought.ym)} 剛買廠房${r.bought.price ? ` ${wan(r.bought.price)}` : ''}` : '', r.products ? `產品 ${r.products}` : (r.industry || '')].filter(Boolean).join('，');
  }
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function toStandardCsv(list, dates) {
    const lines = [CSV_HEAD, ...list.map((r, i) => [r.name, r.taxId, '', r.founded ? String(r.founded.y) : '', thousands(r.capital), r.tel || typed.get(r.key) || '', '', '', r.industry || '', (dates && dates[i]) || '', '', [noteFor(r), r._why ? `每日新名單，${r._why}` : ''].filter(Boolean).join('\n'), r.address, todayIso(), ''])].map((row) => row.map(csvCell).join(','));
    return `﻿${lines.join('\n')}\n`;
  }
  const fromDate = () => { const v = $('#factory-from') && $('#factory-from').value; return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : ''; };
  async function addToList(list) {
    if (typeof global.importLeadsFile !== 'function') { toast('主站還沒準備好匯入，請重新整理再試'); return; }
    const cm = customerMap();
    const fresh = list.filter((r) => !mineOf(r, cm)).slice(0, 200);
    if (!fresh.length) { toast('這些都已經在名單裡了'); return; }
    const from = fromDate();
    const dates = typeof global.planNewDates === 'function' ? global.planNewDates(fresh.map(() => from)) : fresh.map(() => from);
    const file = new File([toStandardCsv(fresh, dates)], (global.uniqueSourceName || ((x) => x))(`新設工廠-${todayIso()}-${fresh.length}家.csv`), { type: 'text/csv' });
    try { await global.importLeadsFile(file); } catch (err) { toast(`加入失敗：${err.message}`); }
    fresh.forEach((r) => typed.delete(r.key));
    openJustAdded(file.name, fresh.length === 1, { name: fresh[0].name, taxId: fresh[0].taxId });
    const got = (typeof global.customerViews === 'function' ? global.customerViews() : []).filter((v) => v.source === file.name).length;
    const lost = fresh.length - got;
    const sorted = dates.filter(Boolean).sort();
    if (!got) toast(`${fresh.length === 1 ? '這家' : `這 ${fresh.length} 家`}早就在名單上了（同名或同統編），沒有再加一次；卡片上的「已在名單」有寫哪天加的`);
    else if (sorted.length) toast(`${got} 家排在 ${sorted[0].replace(/-/g, '/')}${sorted.length > 1 && sorted[sorted.length - 1] !== sorted[0] ? `～${sorted[sorted.length - 1].replace(/-/g, '/')}` : ''}${lost > 0 ? `；另外 ${lost} 家早就在名單上（同名），略過` : ''}`);
    render();
  }

  /* ---------------- 每日挑選（給 app.js 的每日新名單用） ---------------- */

  /*
   * 優先順序（是順序不是門檻）：有電話（沒電話等於沒用）→ 資本額 300～6,000 萬 → 我的分公司（遠近）→ 成立 2～7 年
   * （Rules.ageRank，成交多半 7～8 年）→ 最近 3 個月才登記工廠；全一樣最近登記的先。
   */
  const DAILY_PRIORITY = ['利率不敏感', '有電話', '資本額 3,000～60,000 仟', '我的分公司', '成立 2～7 年', '剛登記工廠 3 個月內'];
  // 使用者：「每天補給我的名單優先給我加入利率不敏感的客群」——排最前面：動產擔保上跟同業（租賃／融資，不含銀行）借的，或剛登記工廠的（在擴廠，缺的是錢，不是便宜的錢）
  const peerOf = (id) => (global.Chattel && global.Chattel.peerLenderOf ? global.Chattel.peerLenderOf(id) : '');
  const rateFreeOf = (r) => {
    const peer = peerOf(r.taxId);
    if (peer) return `跟${peer}借`;
    if (r.regMonths != null && r.regMonths < 3) return '剛登記工廠';
    return '';
  };
  // 分頁篩選的「利率不敏感」：跟每日新名單同一套
  const rateKey = (r) => (rateFreeOf(r) || r.bought ? 'Y' : 'N');
  const capRank = (r) => (r.capital >= 3000000 && r.capital <= 60000000 ? 0 : 1);
  const branchRank = (r) => (global.Rules && global.Rules.branchRank ? global.Rules.branchRank(r.branch.b, myBranch()) : (r.branch.key === myBranch() ? 0 : 9));
  const ageRankOf = (r) => (global.Rules && global.Rules.ageRank ? global.Rules.ageRank(r.years) : (ageOf(r) === '5to10' ? 0 : 3));
  const dailyChecks = (r) => [!!rateFreeOf(r), !!r.tel, capRank(r), branchRank(r), ageRankOf(r), r.regMonths != null && r.regMonths < 3];
  function dailyCompare(a, b) {
    for (let i = 0; i < a._checks.length; i++) {
      const x = a._checks[i]; const y = b._checks[i];
      if (x === y) continue;
      if (typeof x === 'number') return x - y;
      return x ? -1 : 1;
    }
    return ymKey(b.ym).localeCompare(ymKey(a.ym)) || b.capital - a.capital;
  }
  const whyOf = (r, hitAt) => {
    const hit = DAILY_PRIORITY.filter((_, i) => hitAt(i)).map((x) => (x === '利率不敏感' ? `利率不敏感（${rateFreeOf(r)}）` : x));
    const rk = r._checks[DAILY_PRIORITY.indexOf('我的分公司')];
    const relax = rk > 0 && rk < 9 ? `分公司放寬到 ${r.branch.key}` : '';
    return [hit.length ? `符合：${hit.join('、')}` : '基準都不符，補位', relax].filter(Boolean).join('；');
  };
  // withMine：合併頁要連名單裡已經有的也列（卡片標「已在名單」）；每日新名單照舊不要
  async function dailyCandidates({ withMine = false } = {}) {
    if (!root) root = document.getElementById('paneFactory');
    if (!root) return [];
    await start();
    if (!ready) return [];
    if (global.Chattel && global.Chattel.ensureData) { try { await global.Chattel.ensureData(); } catch (e) { /* 沒動保資料就不看同業 */ } }
    const cm = customerMap();
    return rows.filter((r) => (withMine || !mineOf(r, cm)) && !isHid(r) && !deletedOf(r.name, r.taxId))
      .map((r) => { r._checks = dailyChecks(r); r._why = whyOf(r, (i) => (typeof r._checks[i] === 'number' ? r._checks[i] === 0 : r._checks[i])); return r; })
      .sort(dailyCompare);
  }

  /* ---------------- 建畫面、載資料 ---------------- */

  function build() {
    root.textContent = '';
    const group = (label, node, forId) => el('div', { className: 'leads-group' }, [
      forId ? el('label', { htmlFor: forId, textContent: label }) : el('span', { className: 'lbl', textContent: label }), node]);
    const filters = el('details', { className: 'leads-filters', id: 'factory-filters' }, [
      el('summary', {}, [el('strong', { textContent: '篩選' })]),
      el('p', { className: 'muted leads-hint', textContent: '籤上的數字＝套用其他條件後這一顆會剩幾家。預設篩資本額 3,000～60,000 仟、公司、我的分公司；要看全部就把數字清掉、籤按掉。' }),
      group('歸屬分公司（同「規則」的劃分表）', el('div', { className: 'chips', id: 'factory-fBranch' })),
      group('區', el('div', { className: 'chips', id: 'factory-fDistrict' })),
      group('什麼時候登記工廠', el('div', { className: 'chips', id: 'factory-fWhen' })),
      group('剛買廠房（實價登錄近三年，同一戶成交後才登記工廠）', el('div', { className: 'chips', id: 'factory-fBought' })),
      group('公司成立', el('div', { className: 'chips', id: 'factory-fAge' })),
      group('組織', el('div', { className: 'chips', id: 'factory-fOrg' })),
      group('利率（跟同業借、剛擴張、剛買廠房的，比較不在乎利率）', el('div', { className: 'chips', id: 'factory-fRate' })),
      group('電話（對出進口廠商登記來的）', el('div', { className: 'chips', id: 'factory-fPhone' })),
      group('跟我的名單比對', el('div', { className: 'chips', id: 'factory-fMine' })),
      group('資本額（仟元；查商工登記來的）', el('div', { className: 'leads-row' }, [
        el('input', { id: 'factory-capMin', type: 'text', inputMode: 'numeric', autocomplete: 'off', className: 'money-input', placeholder: '下限' }), '～',
        el('input', { id: 'factory-capMax', type: 'text', inputMode: 'numeric', autocomplete: 'off', className: 'money-input', placeholder: '上限' })])),
      group('關鍵字', el('input', { id: 'factory-q', type: 'search', placeholder: '名稱、統編、地址、行業、主要產品、電話', autocomplete: 'off' }), 'factory-q'),
      group('排序', el('select', { id: 'factory-sort' }, [
        el('option', { value: 'capital', textContent: '資本額（高到低）' }),
        el('option', { value: 'ym', textContent: '最近登記在前' }),
        el('option', { value: 'founded', textContent: '最新成立在前' }),
        el('option', { value: 'name', textContent: '名稱' })]), 'factory-sort'),
      el('div', { className: 'leads-row' }, [
        el('button', { className: 'btn btn-tiny', id: 'factory-reset', type: 'button', textContent: '清除篩選' }),
        el('button', { className: 'btn btn-tiny', id: 'factory-hidden', type: 'button', hidden: true })]),
    ]);
    // 使用者：「找名單的預設篩選畫面都先收起來，我每次點進來都要自己關」；leads-filters-open＝'1' 是預設打開（測試用）
    filters.open = (() => { try { return localStorage.getItem('leads-filters-open') === '1'; } catch (e) { return false; } })();
    root.append(
      el('p', { className: 'muted leads-sub', id: 'factory-sub', textContent: '經濟部生產中工廠清冊（新北市、臺北市）：最近登記的工廠' }),
      filters,
      el('div', { className: 'leads-head' }, [
        el('div', { className: 'leads-count', id: 'factory-count', textContent: '—' }),
        el('div', { className: 'leads-row' }, [
          el('label', { className: 'leads-from', title: '加進來的從這天起排下次聯絡日，照「每天打得完幾家」的上限與新名單額度往後找位子；空白＝明天' }, [
            el('span', { className: 'muted', textContent: '排進日程：從' }),
            el('input', { id: 'factory-from', type: 'date' }),
            el('span', { className: 'muted', textContent: '起' })]),
          el('button', { className: 'btn btn-primary', id: 'factory-add', type: 'button', title: '把目前篩出來、還不在名單裡的全部送進匯入流程（一次最多 200 家）', textContent: '把篩出來的加入客戶名單' }),
          el('button', { className: 'btn', id: 'factory-export', type: 'button', textContent: '匯出 CSV' }),
        ]),
      ]),
      el('div', { className: 'leads-loading', id: 'factory-loading', hidden: true }),
      el('div', { className: 'cards', id: 'factory-cards' }),
      el('div', { className: 'empty', id: 'factory-empty', hidden: true }),
      el('div', { className: 'leads-row leads-more' }, [el('button', { className: 'btn', id: 'factory-more', type: 'button', textContent: '載入更多', hidden: true })]),
      el('div', { className: 'chattel-legend' }, [el('span', {}, [el('i', { className: 'swatch is-up' }), ' 在我的分公司轄區'])]),
      el('p', { className: 'muted leads-foot', textContent: '資料來源：經濟部「生產中工廠清冊」（政府資料開放平臺 6569「登記工廠名錄」，每月），GitHub Actions 每月抓，只留新北市、臺北市、最近 12 個月核准工廠登記的；同一家好幾個廠只列最近登記的那一個。「剛買廠房」：內政部實價登錄最近約三年的廠房／廠辦買賣，門牌和樓層跟工廠登記同一戶、成交後 36 個月內才登記工廠的（不在最近 12 個月裡的也列進來）；實價登錄沒有買方名稱，也可能是房東買來出租。工廠清冊沒有電話：抓的時候拿統編對貿易署的出進口廠商登記填，對不到的用卡片上的「找電話」。公司成立日、資本額是查商工登記補的。「已在名單」是在這台瀏覽器裡比對的，名單不會上傳。' }),
    );
  }

  /*
   * 資料載入跟畫面分開：名單頁的卡片要標「🏭 新登記工廠」（名單上已經有的客戶剛登記工廠＝在擴廠），
   * 不用打開這一頁也要載得到（app.js 一開網站就呼叫 ensureData）。
   */
  let loading = null;
  function ensureData() {
    if (loading) return loading;
    loading = (async () => {
      const res = await fetch(`${DATA_BASE}index.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.noIndex = true; throw e; }
      index = await res.json();
      const csvRes = await fetch(`${DATA_BASE}factory.csv?t=${index.generatedAt}`, { cache: 'force-cache' });
      if (!csvRes.ok) throw new Error(`factory.csv：HTTP ${csvRes.status}`);
      const table = parseCsv(await csvRes.text());
      const head = table[0] || [];
      rows = [];
      table.slice(1).forEach((cells) => { const o = {}; head.forEach((h, i) => { o[h] = cells[i] || ''; }); rows.push(toRecord(o)); });
      byTax = new Map(rows.filter((r) => r.taxId).map((r) => [r.taxId, r]));
      byName = new Map(rows.filter((r) => r.name).map((r) => [nameKey(r.name), r]));
    })();
    loading.catch(() => { loading = null; });   // 失敗下次再試
    return loading;
  }
  let byTax = new Map();
  let byName = new Map();
  // 名單上沒統編的客戶用名稱對（去掉空白與「XX廠」，工廠名稱常是「某某有限公司三重廠」）
  const nameKey = (n) => String(n || '').replace(/\s/g, '').replace(/(股份)?有限公司.*$/, '').replace(/[臺台]灣/g, '');
  const lookupName = (name) => { const k = nameKey(name); return k.length >= 2 ? byName.get(k) || null : null; };
  /** 名單上的客戶：統編 → 這家最近登記的工廠（沒有回 null） */
  const lookup = (taxId) => byTax.get(String(taxId || '').replace(/\D/g, '')) || null;

  let starting = null;
  function start() {
    if (starting) return starting;
    starting = (async () => {
      build();
      $('#factory-loading').hidden = false;
      $('#factory-loading').textContent = '下載資料…';
      try { await ensureData(); }
      catch (err) {
        $('#factory-loading').hidden = true;
        $('#factory-empty').hidden = false;
        if (!err.noIndex) { $('#factory-empty').textContent = `資料下載失敗：${err.message}`; return; }
        $('#factory-empty').textContent = '還沒有抓好的資料。GitHub Actions 每月 20 日會自動抓，也可以到 repo 的 Actions 頁手動執行「每月新設工廠」。';
        return;
      }
      $('#factory-loading').hidden = true;
      $('#factory-sub').textContent = `${(index.cities || []).join('、')}最近 ${index.months || ''} 個月登記的工廠${index.bought ? `＋近三年剛買廠房的` : ''} ${Number(index.total || 0).toLocaleString()} 家（對到電話 ${Number(index.withPhone || 0).toLocaleString()}${index.bought ? `，剛買廠房 ${Number(index.bought).toLocaleString()}` : ''}）　·　資料到 ${index.latestYm || ''}，上次抓取 ${String(index.generatedAt || '').slice(0, 10).replace(/-/g, '/')}${index.foundedAt ? '　·　成立日、資本額查商工登記補的' : ''}`;
      $('#factory-loading').hidden = true;
      ready = true;
      if (global.Chattel && global.Chattel.ensureData) global.Chattel.ensureData().then(() => { if (ready) render(); }).catch(() => {});   // 動保載好才知道誰跟同業借（利率不敏感）
      const rerender = () => { limit = PAGE; render(); };
      $('#factory-sort').onchange = rerender;
      ['#factory-capMin', '#factory-capMax'].forEach((s) => { $(s).oninput = rerender; });
      let qt = null;
      $('#factory-q').oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { f.q = e.target.value; rerender(); }, 120); };
      $('#factory-more').onclick = () => { limit += PAGE; render(); };
      $('#factory-hidden').onclick = () => { showHidden = !showHidden; rerender(); };
      // 預設篩成最值得打的那批：資本額 300～6,000 萬、公司（商行多半小）、我的分公司。電話不預設篩：這份對到電話的本來就少
      const defaults = () => {
        Object.values(f).forEach((v) => { if (v instanceof Set) v.clear(); }); f.q = ''; rateDefault().forEach((k) => f.rate.add(k));
        f.org.add('company'); f.branches.add(myBranch());
        $('#factory-q').value = ''; $('#factory-capMin').value = '3,000'; $('#factory-capMax').value = '60,000'; $('#factory-sort').value = 'capital'; showHidden = false;
      };
      $('#factory-reset').onclick = () => { defaults(); rerender(); };
      $('#factory-reset').textContent = '回到預設篩選';
      defaults();
      $('#factory-add').onclick = () => { const c = criteria(); addToList(current.filter((r) => !mineOf(r, c.cm))); };
      $('#factory-export').onclick = () => {
        const blob = new Blob([toStandardCsv(current)], { type: 'text/csv;charset=utf-8' });
        const a = el('a', { href: URL.createObjectURL(blob), download: `新設工廠-${todayIso()}-${current.length}家.csv` });
        document.body.append(a); a.click(); a.remove();
      };
      render();
    })();
    return starting;
  }
  function show() {
    if (!root) root = document.getElementById('paneFactory');
    if (!root) return;
    if (!starting) { start().catch((err) => { console.error(err); toast(`新設工廠：${err.message}`); }); return; }
    render();
  }

  /*
   * 每日新名單揉合用（使用者：「除了商行那頁外其他五頁揉在一起，照總分挑但每分頁至少保底」）：
   * 這一家在這一頁看得到的訊號與排序要素，格式五頁一樣，app.js 的 dailyFeed 依統編合併成一家再算總分。
   * 剛買廠房（版本 484）：新設工廠分頁在版本 327 收進找名單合併頁、沒有自己的按鈕，所以要當訊號才看得到（卡片標籤＋訊號篩選籤）；
   * 版本 547 起也算需求證據（NEED_TIERS 剛有新廠那一層），成立 2～7 年以外的也進得了每日新名單。
   */
  /*
   * 該打的時間（版本 490；使用者 12/06 選「做 4＋2＋1 的工廠段」）：買廠房時銀行額度多半用在房貸，
   * 過半年到一年半要買設備、備料，最缺週轉金。買後 6～18 個月寫「現在該打」，還沒滿 6 個月寫幾月起該打；超過的不寫。
   */
  const callHint = (b) => {
    if (b.months == null) return '';
    if (b.months >= 6 && b.months <= 18) return '，現在該打';
    if (b.months < 6) { const t = new Date(b.ym.y, b.ym.m - 1 + 6, 1); return `，${t.getFullYear()}/${String(t.getMonth() + 1).padStart(2, '0')} 起該打`; }
    return '';
  };
  const rentText = (x) => `${ymLabel(x.ym)} 起租${x.price ? `，月租 ${wan(x.price)}` : ''}${x.type ? `（${x.type.replace(/\(.*\)/, '')}）` : ''}`;
  // 剛買／剛租廠房那兩句：合併頁的籤、詳細頁上方（版本 520）同一句
  const placeSignals = (r) => [
    ...(r.bought ? [`剛買廠房（${ymLabel(r.bought.ym)}${r.bought.price ? `，${wan(r.bought.price)}` : ''}${callHint(r.bought)}）`] : []),
    ...(r.rented ? [`剛租廠房（${ymLabel(r.rented.ym)}${r.rented.price ? `，月租 ${wan(r.rented.price)}` : ''}）`] : [])];
  /**
   * 名單上的客戶（詳細頁用）：統編 → [{ text: 剛買／剛租廠房那句, address: 那一戶的門牌 }]，沒有回 []。
   * 實價登錄是跟工廠登記地址比到同一戶（同門牌同樓層）才算，所以那一戶就是這裡的工廠地址（版本 522）；
   * 同一家好幾個廠時 factory.csv 只留一個，不一定是買／租的那個，note 寫出來。
   */
  const placeOf = (taxId) => { const r = lookup(taxId); return r ? placeSignals(r).map((text) => ({ text, address: r.address || '', note: r.factories > 1 ? `這家有 ${r.factories} 個廠，這裡只記最近登記的一個，買／租的可能是另一個` : '' })) : []; };
  function dailyFacts(r) {
    return { key: String(r.taxId || '').replace(/\D/g, '') || String(r.name || '').replace(/\s/g, ''), name: r.name, signals: [...((r.regMonths != null && r.regMonths < 3) ? ['剛登記工廠'] : []),
      ...placeSignals(r)],
      ageRank: ageRankOf(r), capOk: capRank(r) === 0, phone: !!r.tel, branchRank: branchRank(r), industry: r.industry || r.products || '', mobile: phoneKinds(r).has('M') };
  }
  /*
   * 「新名單」合併頁用（使用者：「除了上市櫃、商行維持獨立名單外，其餘都能合併」）：這一家在這一頁的卡片資料，
   * 六頁同一種格式（地址、資本額〔元〕、成立幾年、電話、歸屬分公司、這一頁看到的那一句），加入名單走這一頁自己的流程。
   */
  function cardFacts(r) {
    return { name: r.name, taxId: r.taxId, address: r.address, capital: r.capital || 0, years: r.years, tel: r.tel, branchKey: r.branch.key,
      info: `${r.ym ? `${ymLabel(r.ym)} ` : ''}登記工廠${r.bought ? `，剛買廠房 ${boughtText(r)}` : ''}${r.rented ? `，剛租廠房 ${rentText(r.rented)}` : ''}${r.products ? `，${r.products}` : ''}`, ym: ymIso(r.ym), add: () => addToList([r]) };
  }
  /** 統編 → 這一頁看到的那一句（別的分頁卡片上「🔗 也在」用；名單裡有沒有都算） */
  let factIdx = null; let factIdxN = -1;
  function factsOf(taxId) {
    if (factIdxN !== rows.length) {
      const idx = new Map();
      rows.forEach((r) => { const t = taxOfRec(r); if (t.length !== 8) return; const have = idx.get(t); if (!have) idx.set(t, r); });
      factIdx = idx; factIdxN = rows.length;
    }
    const r = factIdx.get(String(taxId || '').replace(/\D/g, ''));
    return r ? cardFacts(r) : null;
  }
  /*
   * 順路上門（版本 513；使用者 12/07「剛買或租的廠房、辦公室、工廠名單很多沒電話」→ 選「好，做」）：
   * 剛買／剛租廠房、公開資料沒電話的，給 app.js 的行事曆挑「拜訪地點附近」的幾家，讓使用者順路進去遞名片、抄招牌電話。
   * 藏起來、刪過的、名單上有沒有電話、成立年、資本額由 app.js 那邊看（每次打開行事曆都重對一次）。
   */
  async function walkIns() {
    if (!root) root = document.getElementById('paneFactory');
    if (!root) return [];
    await start();
    if (!ready) return [];
    return rows.filter((r) => (r.bought || r.rented) && !r.tel && !isHid(r) && !deletedOf(r.name, r.taxId)).map((r) => ({
      taxId: r.taxId, name: r.name, address: r.address, city: r.branch.city || '', district: r.district, capital: r.capital || 0, years: r.years, industry: [r.products, r.industry].filter(Boolean).join('・'),
      kind: r.bought ? '剛買廠房' : '剛租廠房', ym: ymIso(r.bought ? r.bought.ym : r.rented.ym),
      due: !!(r.bought && r.bought.months != null && r.bought.months >= 6 && r.bought.months <= 18),   // 買後 6～18 個月＝現在該打
      what: r.bought ? boughtText(r) : rentText(r.rented), add: () => addToList([r]),
    }));
  }
  global.Factory = { show, walkIns, ensureData, lookup, placeOf, lookupName, dailyFacts, cardFacts, factsOf, toRecord, parseYm, monthsSinceYm, whenOf, ageOf, orgOf, toStandardCsv, noteFor, dailyCandidates, DAILY_PRIORITY };
})(window);

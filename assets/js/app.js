/*
 * app.js — 介面與流程。
 */
(function () {
  'use strict';

  const { OUTCOME_LABEL } = window.Normalize;
  /*
   * 靜態主機會把 js/css 快取起來，沒有版本號的話使用者更新後還是拿到舊檔案。
   * index.html 的每個 assets 網址都帶 ?v=，改版時一起換掉這個字串即可。
   */
  const APP_VERSION = '20270101-767';
  const TAX_LABEL = { yes: '有統編', no: '無統編' };
  const PHONE_LABEL = { yes: '有電話', no: '無電話' };
  // 變更登記：商工登記查核時發現的異動。一家公司可以同時有好幾種（增資＋負責人異動）
  /*
   * 後台模式（版本 323）：feed-drive.mjs 用無頭瀏覽器開網站時在 localStorage 設 backend-run=1。
   * 網站一開不要自己跑每日那串（挑新名單、重排、商工登記更新、找電話、摘要檔、自動換版），全部由後台照順序叫，
   * 使用者的設定（自動挑有沒有開、額度、要不要自動重排）同步下來照樣算數。
   */
  const BACKEND_RUN = (() => { try { return localStorage.getItem('backend-run') === '1'; } catch (e) { return false; } })();
  /** 登記現況不是營業中（跟 tools/registry-drive.mjs 的 CLOSED_RE 同一條）：解散、撤銷、廢止、清算、停業、歇業、合併消滅 */
  const CLOSED_RE = /解散|撤銷|廢止|清算|停業|歇業|消滅|撤回/;
  const regClosed = (v) => CLOSED_RE.test(String(v.regStatus || ''));
  const REG_KIND_LABEL = {
    capitalUp: '增資', capitalDown: '減資', address: '變更登記地址', owner: '負責人異動',
    other: '其他', none: '無變更', unchecked: '未查核',
  };
  const REG_KIND_ORDER = ['capitalUp', 'capitalDown', 'address', 'owner', 'other', 'none', 'unchecked'];
  // 動產擔保（同業）：客戶現在跟誰借錢、什麼時候到期。清冊是新北市登記的，其他縣市的客戶對不到
  const CHATTEL_LABEL = { m3: '3 個月內到期', m12: '12 個月內到期', has: '有動保登記', none: '清冊裡沒有' };
  const CHATTEL_ORDER = ['m3', 'm12', 'has', 'none'];
  /*
   * 有沒有機會：業務自己判斷的，不是從訪談內容猜的。
   *
   * 「有意願給資料評估」這種判斷只有打過電話的人知道，任何自動判讀都會猜錯；
   * 猜錯的後果是業務照著錯的名單打，比沒有這個欄位還糟。所以只收手動標記，
   * 沒標的一律算「未判斷」，不預設成無機會。
   */
  const CHANCE_ORDER = ['yes', 'no', 'none'];
  const CHANCE_LABEL = { yes: '有機會', no: '無機會', none: '未判斷' };
  /*
   * 名單怎麼來的（版本 496）：使用者 12/06 講今年成交的來源——公司資源戶、協銷、系統名單、陌生推廣、轉介紹、長期追蹤。
   * 成交時帶得出來、每月覆盤可以分來源算哪條路有效。
   */
  const CHANNEL_LABEL = { resource: '公司資源戶', cosell: '協銷', system: '系統名單', cold: '陌生推廣', referral: '轉介紹', longterm: '長期追蹤' };
  /*
   * 沒成的原因（版本 496）：被拒絕、送件沒過不結案，選了原因就自動帶下次聯絡日（幾個月後），到期排回來。
   * 安德那種送件沒過、隔一年多才成交的，就是要靠這個不被忘掉。
   */
  const LONG_REASONS = { limit: ['額度不夠', 6], bank: ['銀行還借得到', 6], timing: ['時機未到', 3], rejected: ['送件沒過', 6] };
  const LONG_CAP = 3;   // 長期追蹤到期的，一天最多排幾家（不擠掉新名單與趁熱回撥）
  /** 沒自己選來源時：有介紹人＝轉介紹、系統挑進來的名單＝系統名單，其他不猜 */
  function channelOf(v) {
    if (v.channelSet) return v.channelSet;
    if (v.referredBy) return 'referral';
    if (FRESH_SOURCE_RE.test(String(v.source || '')) || freshOrigin(v)) return 'system';
    return '';
  }
  const PAGE_SIZE = 60;
  const $ = (sel) => document.querySelector(sel);
  /*
   * 線條圖示（版本 383，使用者挑了 D2 設計）：名單頁的 📞 📅 從系統 emoji 換成跟文字同色的細線圖，
   * 每台電腦長得一樣、也不會比字還搶眼。只有名單頁用；其他地方的 emoji 沒動。
   */
  const ICON = {
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  };
  const icon = (name) => { const i = document.createElement('i'); i.className = 'ic'; i.setAttribute('aria-hidden', 'true'); i.innerHTML = ICON[name]; return i; };

  const el = (tag, props, children) => {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(([key, value]) => {
      /*
       * aria-label 這種帶連字號的要走 setAttribute。
       *
       * 原本整包丟 Object.assign，`node['aria-label'] = x` 只是在物件上掛一個
       * 沒人看得到的欄位，屬性根本沒進 DOM——讀螢幕的人什麼也聽不到，
       * 而且不會有任何錯誤訊息，就這樣靜悄悄地失效。
       */
      if (key.includes('-')) { if (value !== null && value !== undefined) node.setAttribute(key, value); }
      else node[key] = value;
    });
    (children || []).forEach((c) => node.append(c));
    return node;
  };

  // 打到一半的通話紀錄（每家各一份）。localStorage 失效時靠這個撐過詳細頁重畫。
  const logDrafts = new Map();
  /*
   * 回撥備註的草稿，以及「還沒寫完就要離開」的收尾。
   *
   * 備註輸入框原本只有在按時間鈕的那一刻才被讀取，本身什麼都不存：打好備註去按
   * 「儲存紀錄」，詳細頁一重畫就換回資料庫裡的舊值——使用者說的「紀錄會被洗掉」。
   * 而且提醒設好之後那個框其實是動不了的，想改備註只能重按時間鈕，連時間一起改。
   */
  const remindNoteDrafts = new Map();
  const remindNoteFlush = new Map();

  /** 算通數、拜訪場數用的紀錄：名單上的＋刪掉的公司留下來的（版本 627） */
  const statLogs = () => (state.ghosts && state.ghosts.length ? state.logs.concat(state.ghosts) : state.logs);
  const state = {
    records: [],
    logs: [],
    ghosts: [],   // 版本 627：公司刪掉後留著算數的紀錄（只算通數、拜訪場數，不掛在任何公司底下）
    userStates: new Map(),
    tab: 'all',
    search: '',
    /*
     * 預設照「最近核准變更」由新到舊排。
     *
     * 使用者要的是追蹤客戶：剛增資、剛換負責人、剛搬家的公司排在最前面，那是
     * 最值得打的一批。下次聯絡日那條線有提醒列在顧，不需要靠排序。
     */
    sort: 'regchanged',
    limit: PAGE_SIZE,
    hideBlocked: true,
    news: null,   // 版本 683：從新聞分頁點「主力名單 N 家」進來時＝{ key, name, what, ids: Set }；只列這幾家，按 ✕ 或換分頁就清掉
    // 隱藏「中租往來」（使用者：「請幫我像隱藏禁止推廣一樣，隱藏中租往來的客戶」）：預設勾、每台記自己的（hide-dealing＝'0' 是取消）
    hideDealing: (() => { try { return localStorage.getItem('hide-dealing') !== '0'; } catch (e) { return true; } })(),
    filters: { due: '', dueFrom: '', dueTo: '', dueNone: false, source: new Set(), outcome: new Set(), city: new Set(), scale: new Set(), territory: new Set(), relation: new Set(), visit: new Set(), chance: new Set(), taxKind: new Set(), phoneKind: new Set(), regChange: new Set(), chattel: new Set(), branch: new Set(), added: new Set(), cold: new Set(), opp: new Set(), industry: '' },
  };

  /* ---------------- 工具 ---------------- */

  // 每分鐘算一次就夠了，這個函式在篩選與排序裡會被呼叫上千次
  let todayCache = { at: 0, iso: '', ms: 0 };
  const todayISO = () => {
    const now = Date.now();
    if (now - todayCache.at > 60000) {
      const d = new Date();
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      todayCache = { at: now, iso, ms: Date.parse(`${iso}T00:00:00`) };
    }
    return todayCache.iso;
  };
  const addDays = (iso, n) => {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  /** 幾個月後的同一天（10/1 → 1/1）；那個月沒有這一天就取月底（8/31 → 9/30）。使用者：「按三個月後的聯絡按鈕不會顯示正確日期」——以前是 +90 天 */
  const addMonths = (iso, n) => {
    const [y, m, d] = iso.split('-').map(Number);
    const last = new Date(y, m - 1 + n + 1, 0).getDate();
    const t = new Date(y, m - 1 + n, Math.min(d, last));
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  };
  window.addMonths = addMonths;   // 測試用
  /*
   * 分級的聯絡節奏（版本 475；使用者 2026/12/05 要「培養每年循環的客戶」，看完規劃「照你說的做」）：
   * S、A 每月，B 每季，C 每半年。只拿來「建議」下次聯絡日，分級本身照舊由使用者自己填（CLAUDE.md：別亂幫我標記）。
   */
  const GRADE_MONTHS = { S: 1, A: 1, B: 3, C: 6 };
  const GRADE_EVERY = { 1: '每月', 3: '每季', 6: '每半年' };
  const gradeMonths = (g) => GRADE_MONTHS[String(g || '').trim().toUpperCase().charAt(0)] || 0;
  window.gradeMonths = gradeMonths;   // 測試用
  /*
   * 日期一律顯示西元 yyyy/mm/dd。
   *
   * 曾經改成民國年，使用者用了之後要求改回西元：他的 Excel 母檔、104 與
   * 商工登記全是西元，名單上混著民國反而要換算。
   */
  const dateLabel = (iso) => {
    if (!iso) return '—';
    const [y, m, d] = iso.split('-');
    return `${y}/${m}/${d}`;
  };
  /*
   * 日期輸入框旁邊即時顯示 yyyy/mm/dd。
   *
   * <input type="date"> 的顯示格式跟著瀏覽器語系走，在使用者的電腦上是 mm/dd/yyyy，
   * 網頁改不了。選擇器本身很好用（有月曆、有快速鍵），不想換掉，
   * 所以在旁邊補一個跟名單同格式的標示，選了什麼一眼就對得上。
   */
  /**
   * 日期框旁邊的民國日期提示。
   * @param {HTMLInputElement} input
   * @param {boolean} [warnHoliday] 排未來的日期才要提醒放假；紀錄「哪天打的」不用，
   *   那是已經發生的事，週六打過電話也很正常，標上去只是噪音。
   */
  function withDateHint(input, warnHoliday) {
    const hint = el('span', { className: 'date-hint' });
    const sync = () => {
      if (!input.value) { hint.textContent = ''; hint.classList.remove('is-holiday'); return; }
      const H = warnHoliday ? window.Holidays : null;
      const why = H ? H.holidayName(input.value) : '';
      // 那一年的行事曆還沒補進來時要講明，不然使用者會以為網站已經幫他避開國定假日了
      const gap = H && why && !H.covered(input.value) ? `（${String(input.value).slice(0, 4)} 年行事曆還沒更新，只避得開週末）` : '';
      const label = why ? `${dateLabel(input.value)}　⚠ ${/^週/.test(why) ? `${why}，放假` : `${why}（放假）`}` : dateLabel(input.value);
      hint.textContent = label + gap;
      hint.classList.toggle('is-holiday', !!why);
    };
    /*
     * 自己選的日期撞到假日也順延。
     *
     * 本來只有快捷鍵（明天、一週後…）會順延，自己用日期框挑的照留、旁邊標一行警告；
     * 使用者說不用留，挑到假日就直接跳到下一個上班日——反正那天打不到人。
     *
     * 不在每次 change 就改（版本 393）：Chrome 的日期框是一格一格打的，每打一個數字只要湊得成日期就送一次 change。
     * 要打 11/11，打第一個「1」時是 11/01（週日），馬上被挪成 11/02，第二個「1」接上去就變 11/12——使用者 10/27：
     * 「下次聯絡日要輸入 2026 年 11 月 11 號時，因為 1 號放假，系統不讓我輸入」。
     * 改成：離開欄位（blur，按儲存紀錄之前一定會先 blur）就檢查；還在欄位裡的，停手 2 秒才檢查（用日期選擇器挑完也是走這條）。
     * 改完再送一次 change，讓草稿那些跟著存到順延後的日期；fixing 擋住自己觸發自己。
     */
    let fixing = false;
    let shiftTimer = 0;
    const shift = () => {
      clearTimeout(shiftTimer);
      if (fixing || !warnHoliday || !input.value || !window.Holidays) return;
      // 選「今天」就是今天，今天放假也是他自己知道——快捷鍵那顆也是走這條
      if (input.value === todayISO()) return;
      const got = window.Holidays.nextWorkday(input.value);
      if (!got.moved) return;
      fixing = true;
      input.value = got.iso;
      input.dispatchEvent(new Event('change'));
      fixing = false;
      toast(`${dateLabel(got.from)} 是${got.reason}，順延到 ${dateLabel(got.iso)}（${window.Holidays.weekLabel(got.iso)}）`);
    };
    input.addEventListener('input', sync);
    input.addEventListener('change', () => {
      sync();
      if (fixing) return;
      clearTimeout(shiftTimer);
      // 還在欄位裡（正在打字或剛用選擇器挑完）：停手 2 秒再看；已經不在欄位裡（程式改的）：馬上看
      if (document.activeElement === input) shiftTimer = setTimeout(() => { shift(); sync(); }, 2000);
      else { shift(); sync(); }
    });
    input.addEventListener('blur', () => { shift(); sync(); });
    sync();
    return el('span', { className: 'date-with-hint' }, [input, hint]);
  }

  const dayDiff = (iso) => {
    todayISO();
    return Math.round((Date.parse(`${iso}T00:00:00`) - todayCache.ms) / 86400000);
  };

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  /*
   * 自己畫的確認框，取代瀏覽器的 confirm()。
   *
   * 使用者回報「我剛刪除這筆，但為什麼還讀得到他的資訊」：畫面上那筆還開著、
   * 刪除鈕還留著點過的外框，就是沒刪掉。原因不在資料庫——Chrome 只要在同一個
   * 頁面連續跳出兩次對話框，就會多一個「不要再讓這個網頁建立對話方塊」的勾選，
   * 使用者（或手機瀏覽器自己）勾下去之後，後面每一次 confirm() 都直接回傳
   * false，不會有任何畫面。對刪除來說就是「按了沒反應」，而且完全無聲無息。
   *
   * 刪除同一家公司的重複那筆時會連問兩次，正好踩在這個條件上。
   * 改成自己畫的框就沒有這件事：它是頁面裡的一個 div，瀏覽器管不到，
   * 手機上也比原生對話框好按，還能把重點字放大。
   *
   * 回傳 Promise<boolean>，所以呼叫端一律要 await。
   */
  function askConfirm(message, opts) {
    const o = opts || {};
    const okText = o.okText || '確定';
    const cancelText = o.cancelText || '取消';
    return new Promise((resolve) => {
      const box = el('div', { className: 'ask-box' });
      const text = el('div', { className: 'ask-text', textContent: String(message) });
      const cancel = el('button', { className: 'btn', type: 'button', textContent: cancelText });
      const ok = el('button', { className: o.danger ? 'btn btn-primary danger' : 'btn btn-primary', type: 'button', textContent: okText });
      box.append(text, el('div', { className: 'ask-actions' }, [cancel, ok]));
      const overlay = el('div', { className: 'ask-overlay', 'aria-modal': 'true' }, [box]);
      overlay.setAttribute('role', 'dialog');

      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
        resolve(value);
      };
      // 攔在 capture 階段並且擋掉冒泡：Esc 只關這個框，不要順手把後面的詳細頁也關掉
      function onKey(e) {
        if (e.key !== 'Escape' && e.key !== 'Enter') return;
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === 'Enter');
      }
      ok.onclick = () => finish(true);
      cancel.onclick = () => finish(false);
      // 點框外當作取消，跟原生對話框一樣不會誤按到「確定」
      overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });
      document.addEventListener('keydown', onKey, true);
      document.body.append(overlay);
      ok.focus();
    });
  }
  window.askConfirm = askConfirm;

  /*
   * 從幾個選項裡挑一個，同樣不用瀏覽器的 prompt()。
   *
   * 「管理已匯入名單」原本要使用者把檔名一字不差打出來，打錯就當作取消，
   * 而且 prompt() 跟 confirm() 一樣會被瀏覽器的「不要再建立對話方塊」關掉。
   * 直接列成按鈕：少一個出錯的地方，也少一個會靜靜失效的地方。
   *
   * 回傳 Promise<string|null>，取消是 null。
   */
  function askPick(message, options, opts) {
    return new Promise((resolve) => {
      const box = el('div', { className: 'ask-box' });
      const list = el('div', { className: 'ask-list' });
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
        resolve(value);
      };
      function onKey(e) {
        if (e.key !== 'Escape') return;
        e.preventDefault(); e.stopPropagation(); finish(null);
      }
      (options || []).forEach((opt) => {
        const b = el('button', { className: 'btn', type: 'button', textContent: opt });
        b.onclick = () => finish(opt);
        list.append(b);
      });
      /*
       * 自己寫原因（版本 505）：opts.freeText 給按鈕上的字，選項底下多一格可以打字，
       * 寫了才按得下去，回傳 { text }（跟選項的字串分得開）。
       */
      let own = null;
      if (opts && opts.freeText) {
        const input = el('input', { type: 'text', className: 'ask-own-input', maxLength: 80, placeholder: opts.placeholder || '自己寫原因' });
        const go = el('button', { className: 'btn ask-own-go', type: 'button', textContent: opts.freeText, disabled: true });
        const val = () => input.value.trim();
        input.oninput = () => { go.disabled = !val(); };
        input.onkeydown = (e) => { if (e.key === 'Enter' && val()) { e.preventDefault(); finish({ text: val() }); } };
        go.onclick = () => { if (val()) finish({ text: val() }); };
        own = el('div', { className: 'ask-own' }, [input, go]);
      }
      const cancel = el('button', { className: 'btn', type: 'button', textContent: '取消' });
      cancel.onclick = () => finish(null);
      box.append(
        el('div', { className: 'ask-text', textContent: String(message) }),
        list,
        own || '',
        el('div', { className: 'ask-actions' }, [cancel]),
      );
      const overlay = el('div', { className: 'ask-overlay', 'aria-modal': 'true' }, [box]);
      overlay.setAttribute('role', 'dialog');
      overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
      document.addEventListener('keydown', onKey, true);
      document.body.append(overlay);
      cancel.focus();
    });
  }
  window.askPick = askPick;
  /** 時間戳 → 「11:05」 */
  const timeLabel = (ts) => {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  /** 時間戳 → 「2026/09/18 11:05」；不是今天的才帶日期 */
  const whenLabel = (ts) => {
    const d = new Date(ts);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return iso === todayISO() ? timeLabel(ts) : `${dateLabel(iso)} ${timeLabel(ts)}`;
  };
  /** 提醒列那一欄用的短標籤：今天只有時間；別天是「10/5」換行「10:30」 */
  const remindTimeLabel = (ts) => {
    const d = new Date(ts);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return iso === todayISO() ? timeLabel(ts) : `${d.getMonth() + 1}/${d.getDate()}\n${timeLabel(ts)}`;
  };

  /*
   * 回撥提醒。
   *
   * 客戶說「晚點再打」，業務掛了電話就忘。做法：在詳細頁按一下「1 小時後」「14:00」
   * 就記在這筆的追蹤狀態（跟著雲端同步）；名單頁最上面有一條提醒列，時間到了變紅、
   * 跳提示，開了瀏覽器通知的話也會發通知。沒有後端，所以只有網站開著（或裝成
   * 主畫面 App）時才會提醒——這點在提醒列裡講清楚。
   */
  const NOTIFIED_KEY = 'remind-notified';
  async function setReminder(recordId, remindAt, note) {
    // 存不進去要講出來：以前沒有 try，失敗就是一個沒人看得到的錯誤，
    // 畫面上的提醒時間動都不動，使用者只會覺得「調整一直失敗」
    try {
      await saveState(recordId, { remindAt: remindAt || null, remindNote: remindAt ? (note || '') : '', remindSetAt: Date.now() });
    } catch (err) {
      console.error('設定回撥提醒失敗', err);
      toast(`提醒存不進去：${err && err.message ? err.message : err}。請重新整理再試一次。`);
      return false;
    }
    scheduleSync();
    render();
    return true;
  }
  function reminders() {
    return allViews().filter((r) => r.remindAt).sort((a, b) => a.remindAt - b.remindAt);
  }
  /*
   * 下次聯絡日也算提醒：訪談紀錄填了下次聯絡日，就不用再另外設時間，
   * 當天打開網站就列在提醒列、跳一次提示與通知（一天一次）。
   */
  const DUE_NOTIFIED_KEY = 'due-notified';
  /** 不排、不列的：自己標了禁止推廣，或同老闆連結的公司有一家標了（版本 450）。成效統計照舊只算自己被標的 */
  function offLimits(r) { return !!(r && (r.blocked || r.groupBlocked)); }
  function dueToday() {
    const today = todayISO();
    // 今天已經在提醒列按過「完成」的就不再列——按掉了又跳回來是使用者最不能接受的
    return allViews().filter((r) => r.nextDate === today && !offLimits(r) && r.dueDoneOn !== today)
      .sort((a, b) => a.company.localeCompare(b.company, 'zh-Hant'));
  }
  /*
   * 存完、刪完直接開今天要打的下一家（版本 447；使用者 11/19 看了使用次數——一個月存紀錄 214 次、刪除 238 次，每次都要回名單再點下一家——「照你說的做」）。
   * 只有「這一家本來就是今天要打的」才跳：翻別天的客戶、補記一筆時照舊回名單，不會突然跳到別家。
   * 順序跟名單畫面一樣（照現在的排序與篩選），畫面上沒有的才照公司名；跳的是這一家後面那一家，後面沒有就從頭。
   */
  /*
   * 版本 585（使用者 2026/12/20「照你說的做」：打完自動接下一通）：下一家改成照名單頁最上面「今天要打」那張清單的先後
   * （版本 573 的時機順序：約好的回撥、轉介紹、14 天內談過、盯時機新事件、中租合約快到期、自己加的、每日新名單…），
   * 以前照名單畫面的排序，跟眼睛看的那張清單對不上；盯時機、合約快到期這些不是「排在今天」的也接得到。
   * 還沒到時間的回撥不算（時間到了才打）；同老闆收在底下的關係企業不另外跳。
   */
  function dueQueue() {
    // 今天已經記過通話的不算「下一家」：存的時候沒改下次聯絡日的，日期還停在今天，不濾掉會打完一輪又跳回來
    const today = todayISO();
    let items = [];
    try { items = remindItems(); } catch (e) { items = []; }
    return items.filter((x) => (x.kind !== 'timed' || x.due) && x.r.lastDate !== today && !offLimits(x.r)).map((x) => x.r);
  }
  /** 動手之前先記位置：回 { wasDue, after }；after＝這一家後面依序的 id */
  function dueSpot(id) {
    const q = dueQueue().map((r) => r.id);
    const i = q.indexOf(id);
    return { wasDue: i >= 0, after: i >= 0 ? [...q.slice(i + 1), ...q.slice(0, i)] : [] };
  }
  /** 動手之後：開下一家，回有沒有開。沒有下一家就講一聲 */
  function openNextDue(spot, doneId) {
    if (!spot || !spot.wasDue) return false;
    const still = new Set(dueQueue().map((r) => r.id));
    still.delete(doneId);
    const next = spot.after.find((id) => still.has(id)) || [...still][0];
    if (!next) { toast('今天要打的都打完了'); return false; }
    openDetail(next, { queueLeft: still.size });
    return true;
  }
  function checkDueToday() {
    const today = todayISO();
    let seen = '';
    try { seen = localStorage.getItem(DUE_NOTIFIED_KEY) || ''; } catch (e) { /* 無痕模式 */ }
    if (seen === today) return;
    const list = dueToday();
    if (!list.length) return;
    try { localStorage.setItem(DUE_NOTIFIED_KEY, today); } catch (e) { /* 無痕模式 */ }
    const names = list.slice(0, 3).map((r) => r.company).join('、') + (list.length > 3 ? ` 等 ${list.length} 家` : '');
    toast(`📅 今天要聯絡：${names}`);
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(`今天要聯絡 ${list.length} 家`, { body: names, tag: 'due-today' });
        n.onclick = () => { window.focus(); applyDueQuick('today'); state.limit = PAGE_SIZE; render(); };
      } catch (e) { /* 有些瀏覽器不給在網頁直接 new Notification */ }
    }
  }
  function notifiedSet() {
    try { return new Set(JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '[]')); } catch (e) { return new Set(); }
  }
  function checkReminders() {
    const now = Date.now();
    checkDueToday();
    try { checkDepart(); } catch (e) { console.error(e); }
    const due = reminders().filter((r) => r.remindAt <= now);
    if (!due.length) return;
    const seen = notifiedSet();
    const fresh = due.filter((r) => !seen.has(`${r.id}|${r.remindAt}`));
    if (!fresh.length) return;
    fresh.forEach((r) => seen.add(`${r.id}|${r.remindAt}`));
    try { localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...seen].slice(-200))); } catch (e) { /* 無痕模式 */ }
    const names = fresh.map((r) => r.company).join('、');
    toast(`⏰ 該回撥了：${names}`);
    if ('Notification' in window && Notification.permission === 'granted') {
      fresh.forEach((r) => {
        try {
          const n = new Notification(`該回撥：${r.company}`, { body: r.remindNote || `約 ${timeLabel(r.remindAt)} 回撥`, tag: `remind-${r.id}` });
          n.onclick = () => { window.focus(); openDetail(r.id); };
        } catch (e) { /* 有些瀏覽器不給在網頁直接 new Notification */ }
      });
    }
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* 不支援就算了 */ }
    renderRemindBar();
  }
  /*
   * 提醒列：一份清單就好。
   *
   * 有時間的回撥提醒與「下次聯絡日是今天」合在一起，同一家只列一次（有時間的優先）；
   * 每列固定三欄：時間｜公司＋窗口、電話｜動作，不換行。說明文字不放在列上，
   * 整條可收起，收起後只剩一行標題。
   */
  function remindItems() {
    const now = Date.now();
    /*
     * 放假那天（週末、國定假日、補假、颱風假）今天要打只列「你自己排在今天的」（版本 634；使用者 2026/12/25：
     * 「紅字放假的話應該不會有要打的電話吧」）：約在今天幾點的回撥、下次聯絡日就是今天的（固定的、約了拜訪的；
     * 其他的後台清晨會挪到下個上班日）。前幾天約好但沒打的回撥、別天的回撥、盯時機的新事件先收著，
     * 下個上班日打開就照舊出現。只動顯示，資料一個字都沒改。
     */
    const today = todayISO();
    const off = !!(window.Holidays && !window.Holidays.isWorkday(today));
    const dayStart = Date.parse(`${today}T00:00:00`);
    const onToday = (ms) => ms >= dayStart && ms < Date.parse(`${addDays(today, 1)}T00:00:00`);
    const items = reminders().filter((r) => !off || onToday(r.remindAt)).map((r) => ({ r, kind: 'timed', at: r.remindAt, due: r.remindAt <= now }));
    const seen = new Set(items.map((x) => x.r.id));
    dueToday().forEach((r) => { if (!seen.has(r.id)) { seen.add(r.id); items.push({ r, kind: 'date', at: 0, due: false }); } });
    // 版本 572：盯時機的有新事件就列進來（按「完成」＝這些事件看過了，就沒有新事件、不會再列）；放假那天不列（版本 634）
    if (!off) allViews().forEach((r) => { if (r.watchHits && r.watchHits.length && !seen.has(r.id)) { seen.add(r.id); items.push({ r, kind: 'watch', at: 0, due: false }); } });
    // 到期的排最前，再來有時間的照時間，最後是只有日期的
    const hiringOf = (x) => Number((x.r.hiring && x.r.hiring.count) || 0);   // 104 有徵才的排前面、職缺多的先（版本 387）
    /*
     * 只有日期的照「時機」排（版本 573；使用者 2026/12/19 問「哪些值得打你會怎麼做」，看了順序說「合併」）：
     *   轉介紹來、還沒打過的（版本 496，照舊最前）→ 14 天內談過、該回撥的（快滿 14 天的先）→ 盯時機有新事件的（要用錢的事先，訴訟、遷址、換負責人後）
     *   → 自己加進來、還沒講到話的 → 系統挑的每日新名單、還沒講到話的 → 其他 → 長期追蹤到期（版本 496）→ 例行回訪（版本 494）。
     * 只動提醒列顯示的先後：誰排在今天、下次聯絡日、每日新名單怎麼挑都不動。
     */
    items.forEach((x) => { const t = todayTier(x); x.tier = t[0]; x.sub = t[1]; });
    items.sort((x, y) => (Number(y.due) - Number(x.due)) || ((x.at || Infinity) - (y.at || Infinity)) || (x.tier - y.tier) || (x.sub - y.sub) || (hiringOf(y) - hiringOf(x)) || x.r.company.localeCompare(y.r.company, 'zh-Hant'));
    /*
     * 同老闆連結的關係企業只列一家（使用者：「同個連結的公司，撥打提醒都只顯示一間就好」）：
     * 一通電話談的是整組。排最前的那家代表整組，其他家收在它底下寫「＋N 家關係企業」，
     * 按「完成」整組一起完成。
     */
    const byGroup = new Map();
    const out = [];
    items.forEach((it) => {
      const g = it.r.group;
      if (!g) { out.push(it); return; }
      const head = byGroup.get(g);
      if (head) head.mates.push(it);
      else { it.mates = []; byGroup.set(g, it); out.push(it); }
    });
    return out;
  }
  /*
   * 名單頁最上面那一條「今天的新名單」：幾家、處理了幾家、以及「再補 N 家」。
   * 使用者：「當天我名單用完後，我會再要求你再補給我，請設置在網站上」。提醒列打完就消失，
   * 所以這一條獨立放、只要有名單就一直在；不是上班日也留著（假日想打也補得到）。
   */
  function renderFeedBar() {
    const bar = $('#feedBar');
    if (!bar) return;
    bar.textContent = '';
    if (!state.records.length) { bar.hidden = true; const d0 = $('#feedDiag'); if (d0) d0.hidden = true; return; }
    const today = todayISO();
    // 今天的新名單：排在今天的，加上今天已經打過（記了通話）的——打完不能從「今天的新名單」裡消失
    const fresh = allViews().filter((v) => FRESH_SOURCE_RE.test(String(v.source || '')) && (v.nextDate === today || v.lastDate === today));
    const done = fresh.filter((v) => v.dueDoneOn === today || v.lastDate === today).length;
    const quota = Math.max(1, newQuota());
    const off = window.Holidays && !window.Holidays.isWorkday(today);
    // 額度是「今天排著的完全新名單」總數：自動挑的 ＋ 自己從分頁加、排在今天的 ＋ 之前的新名單移到今天的。拆開寫，不然會以為自動只挑了幾家
    const auto = fresh.filter((v) => String(v.source || '').startsWith(`每日新名單-${today}`)).length;
    const others = fresh.length - auto;
    const text = off
      ? `今天放假（${(window.Holidays.holidayName(today)) || '週末'}），再補的會排在下一個上班日 ${dateLabel(window.Holidays.nextWorkday(today).iso)}`
      : fresh.length
        ? `今天的新名單 ${fresh.length} 家${others && auto ? `（自動挑 ${auto}、其他 ${others}）` : ''}${done ? `，處理了 ${done} 家` : ''}${done >= fresh.length ? '，都打完了' : ''}`
        : '今天還沒有新名單';
    const more = el('button', { className: 'btn btn-tiny btn-primary', id: 'feedMore', type: 'button', textContent: `再補 ${quota} 家`,
      title: '照優先順序從登記清冊、動產擔保、商行／企業社再挑一批進名單，排在今天' });
    more.onclick = async () => { more.disabled = true; more.textContent = '挑選中…'; try { await dailyFeed({ more: true }); } finally { more.disabled = false; more.textContent = `再補 ${quota} 家`; render(); } };
    bar.append(el('span', { className: 'feed-text', textContent: text }), more);
    // 自動補電話做好很久了，但要有 Google 金鑰才會動：今天的新名單有沒電話的、又還沒設金鑰，提一句（版本 315）
    if (!placesKey() && fresh.some((v) => !v.phones.length)) {
      bar.append(el('button', { className: 'btn btn-tiny feed-key', type: 'button', textContent: '設定 Google 金鑰，沒電話的自動補', title: '每天挑完新名單，沒電話的用 Google 地圖自動查一次（在 Google 的免費額度內）',
        onclick: () => { $('#clientId').value = window.DriveSync.clientId(); $('#placesKeyInput').value = placesKey(); $('#syncSetup').hidden = false; renderGcalBox(); } }));
    }
    /*
     * 今天不打了：把今天排著的全部挪到下一個上班日（使用者：「把今日提醒的 18 通名單退回去，明天再發送給我，今天不想工作了」）。
     * 禁止推廣的、今天已經處理過的不動。明天的新名單額度會把這些算進去，不會又多補 20 家上去。
     */
    // 今天約了拜訪的不挪：挪了下次聯絡日，行事曆上那天的拜訪就不見了
    const due = movableToday();
    // 放假那天也給這顆（版本 373）：後台清晨會自動挪，後台沒跑到就自己按
    if (due.length) {
      const next = window.Holidays ? window.Holidays.nextWorkday(addDays(today, 1)).iso : addDays(today, 1);
      const defer = el('button', { className: 'btn btn-tiny', id: 'feedDefer', type: 'button', textContent: `今天的 ${due.length} 家挪到 ${dateLabel(next)}`, title: off ? '今天放假：今天排著、還沒處理的全部改到下一個上班日' : '今天不打了：今天排著、還沒處理的全部改到下一個上班日' });
      defer.onclick = async () => {
        if (!await askConfirm(`把今天排著的 ${due.length} 家全部改到 ${dateLabel(next)}（${window.Holidays ? window.Holidays.weekLabel(next) : ''}）？今天已經處理過的、禁止推廣的不動。`, { okText: '挪到那天' })) return;
        defer.disabled = true; defer.textContent = '挪動中…';
        if (!await freshBeforeBulkMove()) { defer.disabled = false; render(); return; }
        for (const v of due) await saveState(v.id, { nextDate: next });
        await reload(); render(); scheduleSync();
        toast(`${due.length} 家挪到 ${dateLabel(next)} 了，今天休息`);
      };
      bar.append(defer);
    }
    /*
     * 後台每天清晨跑完留的一句（版本 324；使用者：「把後台的三行摘要直接顯示在首頁頂端，你早上一開就知道今天有多少名單」）：
     * 原本收在「每天打得完幾家」視窗裡，搬到這條下面。三天前的就不顯示（後台沒跑也看得出來）。
     */
    // 版本 574（使用者：「這個資訊我不會去看請隱藏」）：下面三行（後台挑了幾家、104／標案今天跑了沒、Google 次數）搬到名單頁最底下、
    // 預設收起來的「後台紀錄」（#feedDiag）；內容與計算照舊，查問題時點開看
    const diag = $('#feedDiag');
    const diagBox = el('div', { className: 'feed-diag-body' });
    const diagShow = () => { if (diag) diag.hidden = ![...diagBox.children].some((c) => !c.hidden); };
    if (diag) { diag.textContent = ''; diag.append(el('summary', { textContent: '後台紀錄' }), diagBox); }
    const stamp = registryPref('feed-drive-summary');
    const m = /^(\d{2})-(\d{2}) /.exec(stamp || '');
    if (m) {
      const y = Number(today.slice(0, 4));
      const iso = `${y}-${m[1]}-${m[2]}`;
      const days = Math.round((Date.parse(today) - Date.parse(iso > today ? `${y - 1}-${m[1]}-${m[2]}` : iso)) / 86400000);
      // 不是今天的就講明（版本 360；使用者：「為什麼日期還是怪怪的」——後台兩天沒寫成，那行停在 10-17 看起來像今天的）
      const forToday = String(stamp).includes(`排在 ${today}`);   // 版本 539：前一晚就挑好今天的，不算「還沒跑」
      if (days >= 0 && days <= 3) diagBox.append(el('div', { className: 'feed-backend muted', textContent: days && !forToday ? `後台今天還沒跑；最近一次 ${stamp}` : `後台 ${stamp}` }));
    }
    /*
     * 本機今天跑了沒（版本 401；使用者：「我現在有mac跟公司電腦可以在本機上使用，有什麼建議讓我增強我的系統」→「1、2都做」）：
     * 104 看同步檔設定 hiring-results（Mac 在 Chrome 查完寫的），標案看 leads/pcc/index.json 的 generatedAt（Mac 或公司電腦抓完推上來的）。
     * 兩個都是非同步讀，先放一格空的，讀到再填字；沒有跑過的（還沒設定 Mac）就整行不顯示。
     */
    const dev = el('div', { className: 'feed-devices muted', hidden: true });
    diagBox.append(dev);
    deviceStatus(today).then((t) => { if (t) { dev.textContent = t; dev.hidden = false; diagShow(); } }).catch(() => {});
    // Google 地圖本月查了幾次（版本 349）：免費 1,000 次，超過每次約 NT$1
    const gm = googleMonth();
    if (gm.n > 0) diagBox.append(el('div', { className: 'feed-google muted', textContent: `Google 地圖本月查了 ${gm.n}／1,000 次（免費額度，超過每次約 NT$1）` }));
    diagShow();
    bar.hidden = false;
  }

  /*
   * 「104：13:50 查了 57 家、8 家徵才、加了 4 家｜標案：09:29 抓了，資料到 2026/10/29」（版本 401）。
   * 今天沒跑就講明：「104 今天還沒查（最近 2026/10/28）」「標案今天還沒抓（資料到 2026/10/29）」。
   * 標案那段是抓完推上 GitHub、Pages 部署完才看得到，會慢個幾分鐘。
   */
  let pccIdxAsk = null;   // { at, p }：標案索引檔上次什麼時候問的、問到什麼
  async function deviceStatus(today) {
    const parts = [];
    const res = await settingJson('hiring-results');
    if (res && Array.isArray(res.list) && res.list.length && Number(res.at) > 0) {
      if (isoOfMs(res.at) === today) {
        const hiring = res.list.filter((x) => Number(x && x.count) > 0).length;
        const added = state.records.filter((r) => String(r.source || '').startsWith(`每日新名單-${today}-104`)).length;
        parts.push(`104：${timeLabel(Number(res.at))} 查了 ${res.list.length} 家、${hiring} 家徵才${added ? `、加了 ${added} 家` : ''}`);
      } else parts.push(`104 今天還沒查（最近 ${dateLabel(isoOfMs(res.at))}）`);
    }
    try {
      /*
       * 五分鐘內問過就用上次的（版本 611）。這個函式每次重畫名單都會被叫到——搜尋每打一個字、點篩選、存紀錄——
       * 以前每次都重新上網抓一次標案的索引檔（不走快取），開站 7 秒內就抓了 13 次，手機一直被叫醒上網、耗電耗流量。
       */
      if (!pccIdxAsk || Date.now() - pccIdxAsk.at > 5 * 60000) {
        pccIdxAsk = { at: Date.now(), p: fetch(`leads/pcc/index.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => { pccIdxAsk = null; return null; }) };
      }
      const idx = await pccIdxAsk.p;
      const at = idx && Date.parse(idx.generatedAt || '');
      if (at > 0 && idx.latestDate) {
        parts.push(isoOfMs(at) === today ? `標案：${timeLabel(at)} 抓了，資料到 ${dateLabel(idx.latestDate)}` : `標案今天還沒抓（資料到 ${dateLabel(idx.latestDate)}）`);
      }
    } catch (e) { /* 離線或還沒有資料 */ }
    return parts.join('｜');
  }

  /*
   * 重新聯絡的時機：🔁 換約時機、📈 有新變化（定義見 oppOf）。按一下把名單篩成那幾家，再按一次取消。
   * 打過（30 天內聯絡過）或排了 7 天內的下次聯絡日就自動不列了，不用另外按掉。
   */
  function renderOppBar() {
    const bar = $('#oppBar');
    if (!bar) return;
    bar.textContent = '';
    const views = allViews();
    const btns = OPP_ORDER.map((k) => {
      const who = views.filter((v) => (v.opp || []).includes(k));
      if (!who.length) return null;
      const on = state.filters.opp.has(k);
      const b = el('button', { className: `btn btn-tiny opp-btn${on ? ' is-on' : ''}`, type: 'button', 'data-opp': k,
        textContent: `${OPP_LABEL[k]} ${who.length} 家${k === 'watch' && who.some((v) => v.watch.from) ? `（關企 ${who.filter((v) => v.watch.from).length}）` : ''}${k === 'watch' && who.some((v) => v.watchHits.length) ? `・${who.filter((v) => v.watchHits.length).length} 家有新事件` : ''}${on ? '（看全部）' : ''}`,
        title: `${OPP_HINT[k]}\n` + who.slice(0, 12).map((v) => `${v.company}：${oppText(v, k)}`).join('\n') + (who.length > 12 ? `\n…還有 ${who.length - 12} 家` : '') });
      b.onclick = () => {
        state.filters.opp.clear();
        if (!on) { state.filters.opp.add(k); applyDueQuick(''); }
        state.limit = PAGE_SIZE;
        render();
      };
      return b;
    }).filter(Boolean);
    bar.hidden = !btns.length;
    if (!btns.length) return;
    bar.append(...btns);
  }

  /*
   * 出發提醒（使用者：「還有什麼你能幫我做的？」→「出發提醒」）：今天還沒去的拜訪列在名單最上面，
   * 出發前 15 分鐘起變色、跳通知（有開通知的話），附導航。沒填時間的也列，只是不提醒。
   */
  const DEPART_LEAD = 15 * 60000;
  const todayAt = (hm) => { const [h, m] = String(hm).split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
  /** 這場什麼時候出發：自己填的出發優先，沒填用車程算的建議（版本 592；以前是抵達前固定 30 分） */
  function departOf(x) {
    const leg = visitLeg(x.log && x.log.meetingDate ? x.log.meetingDate : todayISO(), x.at || x.v, x.arrive, x.depart);
    return { hm: x.depart || (leg && leg.depart) || (x.arrive && window.Travel ? window.Travel.toHm(window.Travel.toMin(x.arrive) - 30) : ''), leg };
  }
  function todayVisits() {
    return (calEvents().get(todayISO()) || []).filter((x) => !x.done);
  }
  function renderDepartBar() {
    const bar = $('#departBar');
    if (!bar) return;
    bar.textContent = '';
    const list = todayVisits();
    bar.hidden = !list.length;
    if (!list.length) return;
    const now = Date.now();
    const nErr = list.filter((x) => x.kind === 'errand').length;
    bar.append(el('div', { className: 'depart-head', textContent: nErr ? `🚗 今天要出門（拜訪 ${list.length - nErr}・📋 庶務 ${nErr}）` : `🚗 今天要拜訪（${list.length}）` }));
    list.forEach((x) => {
      const { hm, leg } = departOf(x);
      const go = hm ? todayAt(hm) : 0;
      const due = go && now >= go - DEPART_LEAD;
      const addr = visitAddr(x.at);
      // 沒填出發的，用車程算的建議出發（版本 592）
      const when = x.depart ? `${x.depart} 出發${x.arrive ? `・${x.arrive} 到` : ''}` : hm ? `建議 ${hm} 出發・${x.arrive} 到` : x.arrive ? `${x.arrive} 到` : '沒排時間';
      bar.append(el('div', { className: `depart-row${due ? ' is-due' : ''}` }, [
        el('b', { className: 'depart-time', textContent: when }),
        el('button', { className: 'link-btn depart-name', type: 'button', textContent: `${x.kind === 'errand' ? `${calIcon(x)} ` : ''}${x.v.company}`, onclick: () => openDetail(x.v.id) }),
        addr ? el('a', { className: 'btn btn-tiny', href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr)}&travelmode=driving`, target: '_blank', rel: 'noopener', textContent: '導航' }) : '',
        x.place ? el('small', { className: 'depart-place muted', textContent: `📍 約在 ${x.place.place}` }) : '',
        leg ? el('small', { className: 'depart-leg muted', textContent: `🚗 ${legText(leg, true)}${!x.depart && leg.depart ? `（多留 ${window.Travel.BUFFER} 分停車）` : ''}` }) : '',
      ]));
    });
  }
  /*
   * 本週拜訪進度（版本 509；使用者 12/07 貼了老闆的 11 月評分表「我想成為優質」：電推量、送件都夠，缺的是拜訪場數，
   * 11 月 10 場、最高分的都在 18 場以上 → 每週 5 場、每月 18 場當目標，數字可以自己改）。
   * 算法跟行事曆同一個認法，只認通話紀錄勾了「🚗 約到拜訪」的那則，看「約的那天」落在哪一週／哪個月：
   *   - 那天過了＝去過；今天或之後＝已排（還沒去，跟行事曆一樣：要是這家最近一則約的、而且下次聯絡日還是那天，改期沒再勾的不算）。
   *   - 那天還沒到就又約了別天（改期）的舊約不算，免得一次拜訪算兩場；那天記過紀錄（去過回來記的）照算。
   *   - 同老闆連結的一組同一天算一場（一次拜訪談的是整個老闆）。
   *   - 標了禁止推廣的照算（拜訪是真的去了）。內容寫什麼都不算，沒接、待辦、查本餘那些紀錄不會被算進來。
   */
  const VISIT_GOAL_WEEK = 5;
  const VISIT_GOAL_MONTH = 18;
  // 一個設定存兩個數字（{"week":5,"month":18}）：兩個設定同時寫會互相蓋掉（Store.setSetting 是讀整包、改、寫回）
  const visitGoal = (key, def) => {
    let o = {};
    try { o = JSON.parse(registryPref('visit-goal') || '{}') || {}; } catch (e) { o = {}; }
    const n = Math.round(Number(o[key]));
    return n > 0 ? n : def;
  };
  /*
   * 庶務處理（版本 597；使用者 2026/12/21：「我行事曆再多一個選項是庶務處理，原因是有些拜訪是庶務處理、非拜訪」
   * 「我想知道數據，不然都混在一起」；12/17 說過「留名片蓋章收件等不算拜訪」）。
   * 存法跟約到拜訪一樣（meeting、meetingDate、出發／抵達），另外記 errand: true：行事曆、出發提醒、車程照樣算，
   * 拜訪場數（本週／本月、跳島、票根、約到拜訪特效、覆盤的約到拜訪）都不算，另外算庶務幾次。
   */
  const isErrandLog = (l) => !!l && !!l.meeting && !!l.errand;
  const isVisitLog = (l) => !!l && !!l.meeting && !l.errand;
  /*
   * 留名片／收件（版本 599；使用者 2026/12/21 看了「有一家只是去留名片卻被勾成拜訪」的建議說「好，都做」）：
   * 跟庶務處理同一套（errand: true，不算拜訪場數），另外記 errandType: 'card'，次數跟庶務分開算。
   */
  const isCardLog = (l) => isErrandLog(l) && l.errandType === 'card';
  /*
   * 放鳥（使用者 2026/12/28：「行事曆那多一個選項是放鳥」「放鳥不算拜訪」）：約好了、人也到了，老闆不在或沒出現。
   * 另外記 noShow: true（不用 errand——那通電話真的約到了，「老闆接 → 答應見面」、約到拜訪通數照算）：
   *   - 不算：本週／本月拜訪場數、本月旅程、獎盃、票根、每月覆盤與月報的拜訪場數；另外算放鳥幾次。
   *   - 約訪漏斗「答應見面 → 真的見到」算沒見到，之後再約也一樣（那次就是沒見到）。
   * 只認他自己標的，不從紀錄文字猜；標錯隨時改回拜訪。
   */
  const isStoodLog = (l) => isVisitLog(l) && !!l.noShow;
  /** 一趟出門是什麼：visit 拜訪｜errand 庶務處理｜card 留名片／收件｜stood 放鳥 */
  const tripKindOf = (l) => (!l ? 'visit' : l.errand ? (l.errandType === 'card' ? 'card' : 'errand') : l.noShow ? 'stood' : 'visit');
  const TRIP_KIND = {
    visit: { icon: '🚗', label: '拜訪', hint: '跟老闆／決策者坐下來談：算本週、本月拜訪場數' },
    errand: { icon: '📋', label: '庶務處理', hint: '蓋章、送資料、對保：照樣算車程，不算拜訪場數' },
    card: { icon: '🪪', label: '留名片／收件', hint: '去留名片、收件、送東西：照樣算車程，不算拜訪場數' },
    stood: { icon: '🐦', label: '放鳥', hint: '人到了，老闆不在或沒出現：不算拜訪場數，漏斗算沒見到' },
  };
  /** 排行程時能選的：放鳥是去了才知道，不能先排 */
  const TRIP_PLAN = Object.entries(TRIP_KIND).filter(([k]) => k !== 'stood');
  /** 存進紀錄的欄位：errand、errandType、noShow 一起寫，改來改去不會留舊值 */
  const tripPatch = (k) => ({ errand: k === 'errand' || k === 'card', errandType: k === 'card' ? 'card' : '', noShow: k === 'stood' });
  /** 那一刻是幾點幾分（HH:MM，裝置的時間），跟紀錄上約好的抵達時間比 */
  const clockOf = (t) => { const d = new Date(t || 0); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const visitTallyCache = { visit: { key: '', list: null }, errand: { key: '', list: null }, card: { key: '', list: null }, stood: { key: '', list: null } };
  /** 每一場拜訪：[{ date, done }]，同一組同一天只留一場；errand＝true 改算庶務處理（不含留名片）、'card' 算留名片／收件、'stood' 算放鳥 */
  function visitTally(errand) {
    const kind = errand === 'card' || errand === 'stood' ? errand : errand ? 'errand' : 'visit';
    const key = `${dataVersion}|${todayISO()}`;
    const cache = visitTallyCache[kind];
    if (cache.key === key && cache.list) return cache.list;
    const today = todayISO();
    const byId = new Map();
    allViews().forEach((v) => byId.set(v.id, v));
    const groupIds = new Map();
    byId.forEach((v) => { if (!v.group) return; if (!groupIds.has(v.group)) groupIds.set(v.group, []); groupIds.get(v.group).push(v.id); });
    const idsOf = (v) => (v.group ? (groupIds.get(v.group) || [v.id]) : [v.id]);
    // 放鳥跟拜訪是同一種約：一起看改期、取消（被放鳥之後再約，前面沒去成的那場照樣算改期），最後才分開數
    const same = (l) => { const t = tripKindOf(l); return t === kind || (kind === 'visit' && t === 'stood') || (kind === 'stood' && t === 'visit'); };
    const meets = statLogs().filter((l) => l && l.meeting && same(l) && l.meetingDate && (byId.has(l.recordId) || l.ghost));   // 版本 627：刪掉的公司去過的也算
    const dayMeet = new Map();   // 同一家同一天最後約的那則：標了放鳥，那天就是放鳥（同一天更早約的不再算成拜訪）
    meets.forEach((l) => { const k = `${l.recordId}|${l.meetingDate}`; const cur = dayMeet.get(k); if (!cur || (l.createdAt || 0) > (cur.createdAt || 0)) dayMeet.set(k, l); });
    const lastMeet = new Map();
    meets.forEach((l) => { const cur = lastMeet.get(l.recordId); if (!cur || (l.createdAt || 0) > (cur.createdAt || 0)) lastMeet.set(l.recordId, l); });
    const seen = new Map();   // 組（或那家）|日期 → { date, done }
    [...meets].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).forEach((l) => {
      const v = byId.get(l.recordId) || { id: l.recordId };   // 刪掉的公司：沒有下次聯絡日，還沒到的約不算、過去的照算
      const ids = idsOf(v);
      const k = `${v.group || v.id}|${l.meetingDate}`;
      if (seen.has(k) && seen.get(k).done) return;
      const stood = isStoodLog(dayMeet.get(`${l.recordId}|${l.meetingDate}`));
      if (stood !== (kind === 'stood')) return;
      if (stood) { seen.set(k, { date: l.meetingDate, done: true, k }); return; }   // 他自己標的，不用再猜去了沒
      /*
       * 版本 630（使用者 2026/12/24 同意「取消沒再約、當天改期、隔天才補記改期」這三種不算）：只看他在系統上選的，不看內容寫什麼。
       *   - 當天改期：約的那天、在約好抵達的時間之前，就記了一則改約別天的 → 這場沒去。沒填抵達時間的分不出來，照舊算去過。
       *   - 取消沒再約：約的那天之前最後一通電話把下次聯絡日改到別天、也沒再約（紀錄上的 next，這一版起才有記）→ 這場取消了。
       *   - 隔天才補記改期：約的那天沒有任何紀錄，之後第一則紀錄就是改約別天 → 這場沒去。
       */
      const later = statLogs().filter((o) => o && o !== l && ids.includes(o.recordId) && (o.createdAt || 0) > (l.createdAt || 0)).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      const rebook = (o) => !!o.meeting && !!o.meetingDate && o.meetingDate !== l.meetingDate && same(o);
      const sameDay = later.filter((o) => o.date === l.meetingDate);
      if (l.meetingArrive && sameDay.some((o) => rebook(o) && clockOf(o.createdAt) < l.meetingArrive)) return;
      const went = visitWent(l, ids) || (l.meetingDate === today && v.dueDoneOn === today);
      if (!went && l.meetingDate < today) {
        const calls = later.filter((o) => !isNoteLog(o) || o.meeting);   // 在行事曆直接改約的那則是備註，也要看
        const lastBefore = calls.filter((o) => (o.date || '') < l.meetingDate).pop();
        if (lastBefore && !lastBefore.meeting && typeof lastBefore.next === 'string' && lastBefore.next !== l.meetingDate) return;
        const firstAfter = calls.find((o) => (o.date || '') > l.meetingDate);
        if (firstAfter && rebook(firstAfter)) return;
      }
      let done;
      if (went) done = true;
      else if (l.meetingDate >= today) {
        if (lastMeet.get(l.recordId) !== l || v.nextDate !== l.meetingDate) return;   // 改期沒再勾、取消的
        done = false;
      } else {
        // 那天還沒到就改約別天：這次沒去成
        const moved = meets.some((o) => o !== l && ids.includes(o.recordId) && (o.createdAt || 0) > (l.createdAt || 0)
          && o.meetingDate !== l.meetingDate && (o.date || '') <= l.meetingDate);
        if (moved) return;
        done = true;
      }
      if (!seen.has(k) || done) seen.set(k, { date: l.meetingDate, done, k });
    });
    visitTallyCache[kind] = { key, list: [...seen.values()] };
    return visitTallyCache[kind].list;
  }
  /** 這週（週一到週日）、這個月的拜訪場數 */
  function visitProgress() {
    const today = todayISO();
    const dow = (new Date(`${today}T00:00:00`).getDay() + 6) % 7;   // 週一＝0
    const wFrom = addDays(today, -dow);
    const wTo = addDays(wFrom, 6);
    const ym = today.slice(0, 7);
    const list = visitTally();
    const inWeek = list.filter((x) => x.date >= wFrom && x.date <= wTo);
    const inMonth = list.filter((x) => x.date.slice(0, 7) === ym);
    const errands = visitTally(true);
    const cards = visitTally('card');
    const stood = visitTally('stood');
    const H = window.Holidays;
    let workLeft = 0;
    for (let d = today; d <= wTo; d = addDays(d, 1)) {
      const wd = new Date(`${d}T00:00:00`).getDay();
      if (wd !== 0 && wd !== 6 && (!H || H.isWorkday(d))) workLeft += 1;
    }
    return {
      wFrom, wTo, workLeft,
      week: inWeek.length, weekDone: inWeek.filter((x) => x.done).length,
      month: inMonth.length,
      errandWeek: errands.filter((x) => x.date >= wFrom && x.date <= wTo).length,
      errandMonth: errands.filter((x) => x.date.slice(0, 7) === ym).length,
      cardWeek: cards.filter((x) => x.date >= wFrom && x.date <= wTo).length,
      cardMonth: cards.filter((x) => x.date.slice(0, 7) === ym).length,
      stoodWeek: stood.filter((x) => x.date >= wFrom && x.date <= wTo).length,
      stoodMonth: stood.filter((x) => x.date.slice(0, 7) === ym).length,
      goalWeek: visitGoal('week', VISIT_GOAL_WEEK), goalMonth: visitGoal('month', VISIT_GOAL_MONTH),
    };
  }
  window.visitProgress = visitProgress;   // 測試用
  let visitGoalEditing = false;
  let funnelOpen = false;   // 約訪漏斗那一行有沒有展開（重畫後照舊）
  /*
   * 三格海報（版本 569；使用者 2026/12/19 看了插畫的草圖：「我想要多一些對我工作有幫助的地方」→「照這版做完整」）。
   * 名單頁最上面一排三格，背景是 hud-art.js 自己畫的插畫，前面放每天要看的數字，都是系統本來就在算的：
   *   - 今天要打：跟下面「今天要打（N）」同一個數字（remindItems）；今天已打＝今天記過通話的家數（lastDate 是今天）。點了捲到那張清單。
   *   - 下一場拜訪：行事曆上還沒去的、離現在最近的那一場（calEvents；勾了「約到拜訪」的才算）。點了開行事曆那一天。
   *     版本 601（使用者 2026/12/21「下一場是去（某家，庶務），怎麼會跳過」→ 選「改成下一個行程」）：改叫「下一個行程」，
   *     拜訪、庶務、留名片都算，公司名前面用 🚗／📋／🪪 標是哪一種；本週、本月拜訪場數照舊只算拜訪。
   *   - 本週拜訪：一場一顆星（visitProgress）——去過的實心、已排還沒去的空心亮框、還差的暗。點了展開原本那張「本週拜訪」（改目標在裡面）。
   * 只是把現有的數字換個地方放，不動名單排序與挑選。
   */
  // 版本 593（使用者 2026/12/21 週一早上看到收著以為名單空了，展開後說「預設打開」）：本週拜訪那張（跳島、接下來的拜訪）一打開就展開；點第三格照樣可以收
  let visitGoalOpen = true;
  const shortCo = (name) => String(name || '').replace(/股份有限公司|有限公司|企業社|商行|工作室/g, '').trim() || String(name || '');
  function nextVisit() {
    const today = todayISO();
    const map = calEvents();
    const days = [...map.keys()].filter((d) => d >= today).sort();
    for (const d of days) { const x = (map.get(d) || []).find((it) => !it.done && it.kind === 'visit'); if (x) return { date: d, x }; }   // 庶務不算下一場拜訪
    return null;
  }
  /** 下一個行程（版本 601）：拜訪、庶務、留名片都算，還沒去的、最近的那一個 */
  function nextTrip() {
    const today = todayISO();
    const map = calEvents();
    const days = [...map.keys()].filter((d) => d >= today).sort();
    for (const d of days) { const x = (map.get(d) || []).find((it) => !it.done && (it.kind === 'visit' || it.kind === 'errand')); if (x) return { date: d, x }; }
    return null;
  }
  // 特效（版本 576，assets/js/effects.js）：只是畫面，壞了也不能影響存紀錄
  const fxFire = (type, d) => { try { if (window.Effects) window.Effects.fire(type, d); } catch (e) { console.error('特效', e); } };
  /*
   * 我的吉祥物（版本 579，使用者 2026/12/19 貼了車上掛的玩偶照片：「把這隻玩偶放到系統內，我看到他會開心」
   * →「我不要這個吉祥物，請給我照片那隻」）。
   * 那隻玩偶是別人有版權的角色，repo 又是公開的，所以不重畫、不把照片放進 repo；系統自己也不畫預設的吉祥物：
   * 使用者在自己的裝置選照片 → 拖、放大 →（可以）用手指沿著玩偶畫一圈，裁成去背的貼紙（白邊，最長 900px；版本 712 以前是 144px），
   * 沒圈就是圓形小貼紙（384px JPEG；以前 128px）。存在會同步的設定 mascot-photo（只在他的裝置與他自己的雲端硬碟同步檔），
   * 像車上的吊飾一樣掛在頁首右下角晃；點它就能換。還沒放的時候是一張小吊牌「＋吉祥物」。
   */
  const mascotData = () => {
    const v = registryPref('mascot-photo') || '';
    return v.length < 400000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
  };
  /*
   * 去背貼紙修邊（版本 585；使用者 2026/12/20 放上去的玩偶，圈的時候多圈進一圈深色的車內背景，「照你說的做」）：
   * 手指圈不會剛好貼著玩偶，圈線內側常留一圈背景。顯示前從貼紙的邊往內，把跟邊上同一種顏色的深色、偏灰背景清掉，
   * 細線碎點也拿掉，再重新描一圈白邊。邊上大多是玩偶自己的顏色（圈得很貼）、或背景是亮的就不動，免得把玩偶啃掉。
   * 只改顯示：存在設定裡的照片不動（重新整理一樣從原圖算，結果一樣），所以已經放上去的不用重做。
   */
  function cleanSticker(img, opt) {
    opt = opt || {};
    const W = img.naturalWidth || img.width; const H = img.naturalHeight || img.height;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, W, H); const p = id.data; const N = W * H;
    const OUT = 1, RING = 2, BG = 3; const tag = new Uint8Array(N);
    const white = (i) => p[i * 4 + 3] < 200 || Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) > 200;
    const nb = (i, f) => { const x = i % W; if (x > 0) f(i - 1); if (x < W - 1) f(i + 1); if (i >= W) f(i - W); if (i < N - W) f(i + W); };
    let q = [];
    for (let i = 0; i < N; i++) if (p[i * 4 + 3] < 24) { tag[i] = OUT; q.push(i); }
    // 白邊：從外面連進來的白色
    for (let k = 0; k < q.length; k++) nb(q[k], (j) => { if (!tag[j] && white(j)) { tag[j] = RING; q.push(j); } });
    /*
     * 版本 680（使用者 2026/12/26 換了新的吉祥物：「再幫我修正一下吉祥物的去背」「我沒有修的很完美」）：
     * 他那張圈進一圈舞台的深藍背景，以前完全沒清——以前拿「緊貼白邊的那一排」當背景色，但那一排是白邊跟背景混出來的過渡色，
     * 對不出一個主要的顏色就整張放棄；背景偏藍（不是灰的）也會被跳過。現在：
     *   1. 背景色看白邊往內第 2～4 排（不含混色的那一排）；深色就清，不管偏不偏藍。
     *   2. 背景常常上下不一樣深（上面深藍、下面近黑），每個位置跟「附近的背景色」比，不是跟整張的平均比。
     *   3. 深色頭髮跟深色背景只差在偏不偏藍，比的時候把「偏藍／偏紅」的差別加重，頭髮才不會被當背景啃掉。
     */
    const depth = new Int16Array(N).fill(-1);
    const seeds = [];
    for (let i = 0; i < N; i++) if (!tag[i]) { let edge = false; nb(i, (j) => { if (tag[j]) edge = true; }); if (edge) { seeds.push(i); depth[i] = 0; } }
    if (seeds.length < 12) return null;
    q = seeds.slice();
    for (let k = 0; k < q.length; k++) { const i = q[k]; if (depth[i] >= 3) continue; nb(i, (j) => { if (!tag[j] && depth[j] < 0 && p[j * 4 + 3] >= 24) { depth[j] = depth[i] + 1; q.push(j); } }); }
    let band = q.filter((i) => depth[i] >= 1);
    if (band.length < seeds.length) band = q;   // 很小的貼紙：連最外面那排一起看
    const bins = new Map();
    for (const i of band) { const k = (p[i * 4] >> 5) * 64 + (p[i * 4 + 1] >> 5) * 8 + (p[i * 4 + 2] >> 5); bins.set(k, (bins.get(k) || 0) + 1); }
    let top = -1; let tn = 0; for (const [k, n] of bins) if (n > tn) { tn = n; top = k; }
    const c0 = [((top >> 6) << 5) + 16, (((top >> 3) & 7) << 5) + 16, ((top & 7) << 5) + 16];
    const d2 = (i, c) => { const a = p[i * 4] - c[0]; const b = p[i * 4 + 1] - c[1]; const e = p[i * 4 + 2] - c[2]; return a * a + b * b + e * e; };
    const T0 = opt.t || 70;
    const near = band.filter((i) => d2(i, c0) < T0 * T0);
    const ref = [0, 1, 2].map((c) => near.reduce((s, i) => s + p[i * 4 + c], 0) / Math.max(1, near.length));
    const lum = 0.3 * ref[0] + 0.59 * ref[1] + 0.11 * ref[2];
    const sat = Math.max(...ref) - Math.min(...ref);
    // 只清深色的背景（車內、桌面、舞台）；邊上大多是玩偶本身的顏色、或背景是亮的就不動，免得把玩偶啃掉
    if (near.length < band.length * 0.35 || lum > 110 || (sat > 70 && lum > 70)) return null;
    // 附近的背景色：把背景樣本抹開（兩次方框模糊），沒有樣本的地方用整張的
    const R = Math.max(4, Math.round(Math.min(W, H) * 0.09));
    const acc = [0, 1, 2, 3].map(() => new Float32Array(N));
    for (const i of near) { acc[0][i] = p[i * 4]; acc[1][i] = p[i * 4 + 1]; acc[2][i] = p[i * 4 + 2]; acc[3][i] = 1; }
    const blur = (src) => {
      const tmp = new Float32Array(N); const out = new Float32Array(N);
      for (let y = 0; y < H; y++) { let s = 0; for (let x = -R; x < W; x++) { const a = x + R; if (a < W) s += src[y * W + a]; const d = x - R - 1; if (d >= 0) s -= src[y * W + d]; if (x >= 0) tmp[y * W + x] = s; } }
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -R; y < H; y++) { const a = y + R; if (a < H) s += tmp[a * W + x]; const d = y - R - 1; if (d >= 0) s -= tmp[d * W + x]; if (y >= 0) out[y * W + x] = s; } }
      return out;
    };
    const est = acc.map((ch) => blur(blur(ch)));
    const bgAt = (i) => { const w = est[3][i]; return w > 0.5 ? [est[0][i] / w, est[1][i] / w, est[2][i] / w] : ref; };
    // 跟附近背景色差多少：紅綠藍的差，再加重「偏藍／偏紅」的差
    const off = (i) => { const c = bgAt(i); const a = p[i * 4] - c[0]; const b = p[i * 4 + 1] - c[1]; const e = p[i * 4 + 2] - c[2]; const h = (e - a) * 2; return Math.sqrt(a * a + b * b + e * e + h * h); };
    // 門檻跟著背景自己的起伏：平的背景抓緊一點（少啃到玩偶），雜的背景放寬
    const offs = near.map(off).sort((x, y) => x - y);
    const T = Math.min(T0, Math.max(26, offs[Math.floor(offs.length * 0.9)] * 1.5 + 10));
    const bgLike = (i) => off(i) < T;
    // 緊貼白邊那一排：背景色、或白邊跟背景混出來的過渡色
    const mixed = (i) => { const c = bgAt(i); let num = 0; let den = 0; for (let k = 0; k < 3; k++) { const v = 255 - c[k]; num += (p[i * 4 + k] - c[k]) * v; den += v * v; } const t = Math.max(0, Math.min(1, num / Math.max(1, den))); let r2 = 0; for (let k = 0; k < 3; k++) { const e = p[i * 4 + k] - (c[k] + (255 - c[k]) * t); r2 += e * e; } return r2 < 30 * 30; };
    const reach = new Int16Array(N).fill(-1); const D = opt.depth || Math.round(Math.min(W, H) * 0.45);
    q = [];
    for (const i of seeds) if (bgLike(i) || mixed(i)) { tag[i] = BG; reach[i] = 0; q.push(i); }
    for (let k = 0; k < q.length; k++) {
      const i = q[k]; if (reach[i] >= D) continue;
      nb(i, (j) => { if (tag[j] || p[j * 4 + 3] < 24) return; if (bgLike(j)) { tag[j] = BG; reach[j] = reach[i] + 1; q.push(j); } });
    }
    // 版本 593（使用者 2026/12/21 看了頁首的玩偶「一起調整」）：被玩偶圍起來的背景（兩腿中間那塊）連不到邊，上面清不到；
    // 顏色跟背景一樣、又夠大塊（不是眼睛那種小點）的也清掉。再把貼著背景、偏背景色的一圈毛邊削掉一層
    const free = (i) => !tag[i] && p[i * 4 + 3] >= 24 && bgLike(i);
    const seen = new Uint8Array(N); const HOLE = Math.max(16, Math.round(N * 0.003));
    for (let i = 0; i < N; i++) {
      if (seen[i] || !free(i)) continue;
      const part = [i]; seen[i] = 1;
      for (let k = 0; k < part.length; k++) nb(part[k], (j) => { if (!seen[j] && free(j)) { seen[j] = 1; part.push(j); } });
      if (part.length >= HOLE) for (const j of part) tag[j] = BG;
    }
    const fr = [];
    for (let i = 0; i < N; i++) if (!tag[i] && off(i) < T * 1.5) { let edge = false; nb(i, (j) => { if (tag[j] === BG) edge = true; }); if (edge) fr.push(i); }
    for (const i of fr) tag[i] = BG;
    // 版本 680：玩偶跟背景交界那一排是兩邊混出來的暗色（手、腿外面一圈黑點）。比較像背景（混了一半以上）的那一排也削掉
    const rim = [];
    for (let i = 0; i < N; i++) {
      if (tag[i] || p[i * 4 + 3] < 24) continue;
      let edge = false; nb(i, (j) => { if (tag[j] === BG) edge = true; });
      if (!edge) continue;
      const x = i % W; const y = (i / W) | 0; const inn = [0, 0, 0]; let n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx; const yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx; if (tag[j] || p[j * 4 + 3] < 24) continue;
        let deep = true; nb(j, (k) => { if (tag[k]) deep = false; });
        if (deep) { inn[0] += p[j * 4]; inn[1] += p[j * 4 + 1]; inn[2] += p[j * 4 + 2]; n++; }
      }
      if (!n) continue;
      const c = bgAt(i); let num = 0; let den = 0;
      for (let k = 0; k < 3; k++) { const v = inn[k] / n - c[k]; num += (p[i * 4 + k] - c[k]) * v; den += v * v; }
      if (den > 60 * 60 && num / den < 0.5) rim.push(i);
    }
    for (const i of rim) tag[i] = BG;
    // 同一版（使用者看了樣張：「兔耳朵的部分再修飾一下」）：舞台背景被燈打亮的地方（比較亮的藍）跟背景差太多，上面清不到，
    // 留在兩隻耳朵中間、耳朵上緣。背景偏藍時，離圈線不遠（不會深到玩偶身上，像手上的藍色麥克風）、一樣偏藍又不太亮、
    // 而且連著已經清掉的地方的，也當背景清掉。接著把白毛邊跟背景混出來的灰點削掉（最多兩排）。
    const blue0 = ref[2] - Math.max(ref[0], ref[1]);
    if (blue0 >= 12) {
      const far = new Int16Array(N).fill(-1); const FAR = Math.round(Math.min(W, H) * 0.15); let fq = seeds.slice();
      for (const i of fq) far[i] = 0;
      for (let k = 0; k < fq.length; k++) { const i = fq[k]; if (far[i] >= FAR) continue; nb(i, (j) => { if (far[j] < 0 && p[j * 4 + 3] >= 24 && tag[j] !== OUT && tag[j] !== RING) { far[j] = far[i] + 1; fq.push(j); } }); }
      const lit = (i) => { const r = p[i * 4]; const g = p[i * 4 + 1]; const b = p[i * 4 + 2]; return far[i] >= 0 && b - Math.max(r, g) >= Math.max(12, blue0 * 0.6) && b < 215 && r < 150 && g < b * 0.8; };
      fq = [];
      for (let i = 0; i < N; i++) if (!tag[i] && lit(i)) { let edge = false; nb(i, (j) => { if (tag[j] === BG) edge = true; }); if (edge) { tag[i] = BG; fq.push(i); } }
      for (let k = 0; k < fq.length; k++) nb(fq[k], (j) => { if (!tag[j] && p[j * 4 + 3] >= 24 && lit(j)) { tag[j] = BG; fq.push(j); } });
    }
    for (let round = 0; round < 2; round++) {
      const dust = [];
      for (let i = 0; i < N; i++) {
        if (tag[i] || p[i * 4 + 3] < 24) continue;
        let edge = false; nb(i, (j) => { if (tag[j] === BG) edge = true; });
        if (!edge) continue;
        const c = bgAt(i); let num = 0; let den = 0;
        for (let k = 0; k < 3; k++) { const v = 255 - c[k]; num += (p[i * 4 + k] - c[k]) * v; den += v * v; }
        const t = num / Math.max(1, den); if (t < 0.08 || t > 0.8) continue;
        let r2 = 0; for (let k = 0; k < 3; k++) { const e = p[i * 4 + k] - (c[k] + (255 - c[k]) * t); r2 += e * e; }
        if (r2 < 26 * 26) dust.push(i);
      }
      if (!dust.length) break;
      for (const i of dust) tag[i] = BG;
    }
    // 圈線上殘留的細線、碎點：只留最大的那一塊（和夠大的）
    const comp = new Int32Array(N).fill(-1); const sizes = [];
    for (let i = 0; i < N; i++) {
      if (tag[i] || comp[i] >= 0 || p[i * 4 + 3] < 24) continue;
      const c = sizes.length; let n = 0; const st = [i]; comp[i] = c;
      while (st.length) { const k = st.pop(); n++; nb(k, (j) => { if (!tag[j] && comp[j] < 0 && p[j * 4 + 3] >= 24) { comp[j] = c; st.push(j); } }); }
      sizes.push(n);
    }
    const big = Math.max(0, ...sizes);
    for (let i = 0; i < N; i++) if (!tag[i] && (comp[i] < 0 || sizes[comp[i]] < big * 0.06)) tag[i] = BG;
    // 留下來的：玩偶
    let kept = 0; let x0 = W; let y0 = H; let x1 = 0; let y1 = 0;
    for (let i = 0; i < N; i++) { if (tag[i]) { p[i * 4 + 3] = 0; continue; } kept++; const x = i % W; const y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (kept < N * 0.08) return null;
    if (opt.maskOnly) { const mask = new Uint8Array(N); for (let i = 0; i < N; i++) mask[i] = tag[i] ? 0 : 1; return { mask, W, H }; }
    g.putImageData(id, 0, 0);
    const pad = 4; const ow = x1 - x0 + 1 + pad * 2; const oh = y1 - y0 + 1 + pad * 2;
    const sil = document.createElement('canvas'); sil.width = W; sil.height = H; const sg = sil.getContext('2d');
    sg.drawImage(cv, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#fff'; sg.fillRect(0, 0, W, H);
    const out = document.createElement('canvas'); out.width = ow; out.height = oh; const og = out.getContext('2d');
    for (let a = 0; a < 16; a++) { const r = a % 2 ? pad : pad - 1.5; og.drawImage(sil, pad - x0 + Math.cos(a / 16 * Math.PI * 2) * r, pad - y0 + Math.sin(a / 16 * Math.PI * 2) * r); }
    og.drawImage(sil, pad - x0, pad - y0);
    og.drawImage(cv, pad - x0, pad - y0);
    return { url: out.toDataURL('image/png'), ref, lum, sat, T, removed: N - kept, seeds: seeds.length, near: near.length };
  }
  /*
   * 大尺寸去背貼紙（版本 712；使用者 2026/12/28「我覺得吉祥物的畫質很差，請調整清晰一點的」「我在電腦上跟手機上都看不清楚」）：
   * 以前選照片時就縮成最長 144px 存起來，約到拜訪的動畫在手機上要 400 個實際像素，怎麼放都糊；去背也是在 144px 上一點一點切，邊緣鋸齒、頭髮被啃。
   * 現在最長存 900px（不放大：照片本身沒那麼大就存到照片原本的大小），去背分兩步：
   *   1. 用縮到 300px 的那張找出哪裡是人／玩偶（cleanSticker 同一套規則，300px 看得到髮絲、144px 看不到）；
   *   2. 回到大圖，只在交界那一圈算「這一點有幾成是人」：跟附近的人、附近的背景各是什麼顏色比，算出半透明，再把混進去的背景色拿掉。
   * 只做縮放、去背、修邊，照片裡的人不動。背景清不出來（亮的、太雜的）就照圈的線裁。存的時候做一次，顯示時不再修（見 mascotShownUrl）。
   */
  const STICKER = 900; const STICKER_LO = 300; const STICKER_MAX = 380000;   // 最長邊、找輪廓用的大小、存成字串最長（mascotData 的上限是 400000）
  const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  /** 一次縮太多會有鋸齒：先對半縮到接近，再縮到要的大小。回傳畫布 */
  function shrinkTo(src, w, h) {
    let cur = src; let cw = src.naturalWidth || src.width; let ch = src.naturalHeight || src.height;
    while (cw > w * 2 && ch > h * 2) { const c = newCanvas(cw / 2, ch / 2); c.getContext('2d').drawImage(cur, 0, 0, c.width, c.height); cur = c; cw = c.width; ch = c.height; }
    const out = newCanvas(w, h); const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, out.width, out.height);
    return out;
  }
  /** 方框模糊（兩次）；數值陣列進、出 */
  function boxBlur(src, W, H, R) {
    let a = src;
    for (let n = 0; n < 2; n++) {
      const t = new Float32Array(W * H); const o = new Float32Array(W * H);
      for (let y = 0; y < H; y++) { let s = 0; const b = y * W; for (let x = -R; x < W; x++) { if (x + R < W) s += a[b + x + R]; if (x - R - 1 >= 0) s -= a[b + x - R - 1]; if (x >= 0) t[b + x] = s / (2 * R + 1); } }
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -R; y < H; y++) { if (y + R < H) s += t[(y + R) * W + x]; if (y - R - 1 >= 0) s -= t[(y - R - 1) * W + x]; if (y >= 0) o[y * W + x] = s / (2 * R + 1); } }
      a = o;
    }
    return a;
  }
  /** art＝照片裁好的那一塊（四邊各留 edge 沒畫東西），pts＝圈的線（同一個座標）。回傳去背、描好白邊的畫布 */
  function bigSticker(art, pts, edge) {
    const W = art.width; const H = art.height; const N = W * H;
    const outline = (g, k) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k))); g.closePath(); };
    // 圈的範圍（邊緣有反鋸齒）
    const lc = newCanvas(W, H); const lg = lc.getContext('2d'); outline(lg, 1); lg.fill();
    const lasso = lg.getImageData(0, 0, W, H).data;
    const ag = art.getContext('2d'); const id = ag.getImageData(0, 0, W, H); const p = id.data;
    // 1. 小張找輪廓：做成以前那種「圈起來＋白邊」的樣子交給 cleanSticker
    const lk = Math.min(1, STICKER_LO / Math.max(W, H));
    const lo = newCanvas(W * lk, H * lk); const g = lo.getContext('2d'); const small = shrinkTo(art, lo.width, lo.height);
    g.lineJoin = 'round'; outline(g, lk); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = Math.max(4, edge * lk * 1.6); g.stroke(); g.fill();
    g.save(); outline(g, lk); g.clip(); g.drawImage(small, 0, 0); g.restore();
    let m = null; try { m = cleanSticker(lo, { maskOnly: true }); } catch (e) { console.warn('吉祥物去背', e); }
    if (m) {
      const mc = newCanvas(m.W, m.H); const mg = mc.getContext('2d'); const mi = mg.createImageData(m.W, m.H);
      for (let i = 0; i < m.mask.length; i++) mi.data[i * 4 + 3] = m.mask[i] ? 255 : 0;
      mg.putImageData(mi, 0, 0);
      const up = newCanvas(W, H); const ug = up.getContext('2d'); ug.imageSmoothingQuality = 'high'; ug.drawImage(mc, 0, 0, W, H);
      const ud = ug.getImageData(0, 0, W, H).data; const u = new Float32Array(N); for (let i = 0; i < N; i++) u[i] = ud[i * 4 + 3] / 255;
      const step = 1 / lk;
      // 2. 交界那一圈：跟附近確定是背景的顏色差多少（偏藍／偏紅的差別加重，深色頭髮跟深藍背景才分得開）。差得多＝是人、差不多＝背景，中間的半透明
      const soft = boxBlur(u, W, H, Math.max(1, Math.round(step * 0.8)));
      const R = Math.max(3, Math.round(step * 4));
      const w = new Float32Array(N); const c = [0, 1, 2].map(() => new Float32Array(N));
      for (let i = 0; i < N; i++) if (soft[i] < 0.02 && lasso[i * 4 + 3] > 250) { w[i] = 1; for (let k = 0; k < 3; k++) c[k][i] = p[i * 4 + k]; }
      const bw = boxBlur(w, W, H, R); const bc = c.map((x) => boxBlur(x, W, H, R));
      const w2 = new Float32Array(N); const c2 = [0, 1, 2].map(() => new Float32Array(N)); const R2 = Math.max(2, Math.round(step * 1.5));   // 附近確定是人的顏色
      for (let i = 0; i < N; i++) if (soft[i] > 0.98) { w2[i] = 1; for (let k = 0; k < 3; k++) c2[k][i] = p[i * 4 + k]; }
      const fw = boxBlur(w2, W, H, R2); const fc = c2.map((x) => boxBlur(x, W, H, R2));
      const apart = (r, g, b) => { const h = (b - r) * 1.6; return Math.sqrt(r * r + g * g + b * b + h * h); };
      // 手指這種細的地方，附近沒有「確定是人」的點：改拿旁邊跟背景差很多的亮色（皮膚、白毛邊）當人的顏色
      const w3 = new Float32Array(N); const c3 = [0, 1, 2].map(() => new Float32Array(N));
      for (let i = 0; i < N; i++) if (soft[i] > 0.3 && bw[i] > 0.002 && p[i * 4 + 1] > 110 && apart(p[i * 4] - bc[0][i] / bw[i], p[i * 4 + 1] - bc[1][i] / bw[i], p[i * 4 + 2] - bc[2][i] / bw[i]) > 200) { w3[i] = 1; for (let k = 0; k < 3; k++) c3[k][i] = p[i * 4 + k]; }
      const sw = boxBlur(w3, W, H, R2 + 1); const sc = c3.map((x) => boxBlur(x, W, H, R2 + 1));
      for (let i = 0; i < N; i++) if (fw[i] < 0.02 && sw[i] > 0.02) { fw[i] = sw[i]; for (let k = 0; k < 3; k++) fc[k][i] = sc[k][i]; }
      // 小張的輪廓在手指縫、指尖會多包到一點背景：從外面往裡走，跟附近背景幾乎一樣的顏色也算背景（最多走幾格，不會走到身體裡）
      const near4 = (i, f) => { const x = i % W; if (x > 0) f(i - 1); if (x < W - 1) f(i + 1); if (i >= W) f(i - W); if (i < N - W) f(i + W); };
      // 旁邊是皮膚、白毛邊這種亮的：照片壓縮會在外面暈一圈偏紫的背景，放寬一點；旁邊是深色頭髮就抓緊，才不會啃到頭髮
      const loose = (j) => { if (fw[j] < 0.002) return 17; const d = apart(fc[0][j] / fw[j] - bc[0][j] / bw[j], fc[1][j] / fw[j] - bc[1][j] / bw[j], fc[2][j] / fw[j] - bc[2][j] / bw[j]); return d > 120 && fc[1][j] / fw[j] > 90 ? Math.min(75, d * 0.34) : 17; };
      const walk = new Int16Array(N).fill(-1); let wq = []; const deep = Math.round(step * 5);
      for (let i = 0; i < N; i++) if (w[i]) { walk[i] = 0; wq.push(i); }
      for (let n = 0; n < wq.length; n++) {
        const i = wq[n]; if (walk[i] >= deep) continue;
        near4(i, (j) => { if (walk[j] >= 0 || bw[j] < 0.002 || lasso[j * 4 + 3] < 250) return; if (apart(p[j * 4] - bc[0][j] / bw[j], p[j * 4 + 1] - bc[1][j] / bw[j], p[j * 4 + 2] - bc[2][j] / bw[j]) < loose(j)) { walk[j] = soft[j] < 0.02 ? 0 : walk[i] + 1; wq.push(j); } });
      }
      wq = []; for (let i = 0; i < N; i++) if (walk[i] > 0) { soft[i] = 0; near4(i, (j) => { if (walk[j] < 0) wq.push(j); }); }
      for (let n = 0; n < 2; n++) { const nx = []; for (const i of wq) { if (soft[i] > 0.9) soft[i] = 0.75; near4(i, (j) => { if (walk[j] < 0) nx.push(j); }); } wq = nx; }   // 新的交界也要算半透明
      const like = new Float32Array(N);   // 1＝不是背景、0＝背景、0.5＝看不出來
      for (let i = 0; i < N; i++) {
        like[i] = soft[i] > 0.98 ? 1 : soft[i] < 0.02 ? 0 : 0.5;
        if (like[i] !== 0.5 || bw[i] < 0.002) continue;
        const b0 = bc[0][i] / bw[i]; const b1 = bc[1][i] / bw[i]; const b2 = bc[2][i] / bw[i];
        // 人跟背景差很多的地方（皮膚、白毛邊），差一點點的是混到的過渡色，不能算人，不然會留一圈黑線
        const full = fw[i] > 0.002 ? apart(fc[0][i] / fw[i] - b0, fc[1][i] / fw[i] - b1, fc[2][i] / fw[i] - b2) * 0.72 : 60;
        like[i] = Math.min(1, Math.max(0, (apart(p[i * 4] - b0, p[i * 4 + 1] - b1, p[i * 4 + 2] - b2) - 16) / (Math.min(190, Math.max(60, full)) - 16)));
      }
      for (let i = 0; i < N; i++) {
        let a = soft[i] > 0.98 ? 1 : soft[i] < 0.02 ? 0 : -1;
        if (a < 0) {
          const x = i % W; let t = like[i] * 4; let n = 4;   // 跟上下左右平均一下，雜訊不會變成一點一點的洞
          if (x > 0) { t += like[i - 1]; n++; } if (x < W - 1) { t += like[i + 1]; n++; } if (i >= W) { t += like[i - W]; n++; } if (i < N - W) { t += like[i + W]; n++; }
          a = Math.min(1, Math.max(0, (soft[i] - 0.5) * 1.5 + 0.5 + (t / n - 0.5) * 1.3));
          a = Math.min(1, Math.max(0, (a - 0.22) / 0.68));   // 很淡的殘點不要，不然白邊上一點一點的
          if (a > 0.15 && a < 0.98 && bw[i] >= 0.002) for (let k = 0; k < 3; k++) p[i * 4 + k] = Math.min(255, Math.max(0, (p[i * 4 + k] - (1 - a) * bc[k][i] / bw[i]) / a));   // 拿掉混進去的背景色
        }
        p[i * 4 + 3] = Math.round(a * lasso[i * 4 + 3]);
      }
    } else for (let i = 0; i < N; i++) p[i * 4 + 3] = lasso[i * 4 + 3];
    // 白邊上飄著的碎點、細線（沒連著身體的）拿掉
    const seen = new Uint8Array(N); const parts = [];
    for (let i = 0; i < N; i++) {
      if (seen[i] || p[i * 4 + 3] < 90) continue;
      const part = [i]; seen[i] = 1;
      for (let n = 0; n < part.length; n++) { const j = part[n]; const x = j % W; for (const q of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (q >= 0 && q < N && !seen[q] && p[q * 4 + 3] >= 90) { seen[q] = 1; part.push(q); } }
      parts.push(part);
    }
    const most = parts.reduce((x, part) => Math.max(x, part.length), 0);
    for (const part of parts) if (part.length < most * 0.004) for (const i of part) p[i * 4 + 3] = 0;
    ag.putImageData(id, 0, 0);
    // 白邊：輪廓往外長一圈，再抹順（不跟著每根髮絲抖）
    const al = new Float32Array(N); for (let i = 0; i < N; i++) al[i] = p[i * 4 + 3] > 110 ? 1 : 0;
    const rim = edge * 0.62; const RR = Math.max(1, Math.round(rim / 2)); const fat = boxBlur(al, W, H, RR);
    const wc = newCanvas(W, H); const wg = wc.getContext('2d'); const wi = wg.createImageData(W, H); const soft2 = Math.max(0.03, 0.5 / rim);
    let x0 = W; let y0 = H; let x1 = 0; let y1 = 0;
    for (let i = 0; i < N; i++) {
      const v = Math.min(1, Math.max(0, (fat[i] - 0.05) / soft2 + 0.5)); const a = Math.max(v, al[i]);
      wi.data[i * 4] = wi.data[i * 4 + 1] = wi.data[i * 4 + 2] = 255; wi.data[i * 4 + 3] = Math.round(a * 255);
      if (a > 0.02) { const x = i % W; const y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < x0) return art;
    wg.putImageData(wi, 0, 0); wg.drawImage(art, 0, 0);
    const out = newCanvas(x1 - x0 + 3, y1 - y0 + 3); out.getContext('2d').drawImage(wc, 1 - x0, 1 - y0);
    // 照片很小的也撐到 260：顯示時用「超過 240」認出這是修好邊的，不會再修一次把頭髮啃掉
    const long = Math.max(out.width, out.height);
    return long >= 260 ? out : shrinkTo(out, out.width * 260 / long, out.height * 260 / long);
  }
  /** 存成字串：會存 webp 的存 webp；Safari 只會存 PNG（檔案大），太長就縮小一點再存 */
  function stickerData(cv) {
    let c = cv;
    for (let n = 0; n < 12; n++) {
      let s = c.toDataURL('image/webp', 0.92);
      if (!/^data:image\/webp/.test(s)) s = c.toDataURL('image/png');
      if (s.length <= STICKER_MAX) return s;
      const k = Math.min(0.92, Math.sqrt(STICKER_MAX / s.length)); c = shrinkTo(cv, c.width * k, c.height * k);
    }
    return c.toDataURL('image/png');
  }
  window.mascotCut = { bigSticker, stickerData, shrinkTo, size: STICKER };   // 測試用
  const mascotClean = { src: '', url: '' };
  /** 去背貼紙要顯示的那張：修過邊的（算不出來、不用修就用原圖） */
  async function mascotShownUrl(src) {
    if (mascotClean.src === src) return mascotClean.url || src;
    let url = '';
    try {
      const im = new Image();
      im.src = src;
      await im.decode();
      // 版本 712：大張的（最長超過 240px）存的時候就去好背、修好邊了，直接用
      const r = Math.max(im.naturalWidth, im.naturalHeight) > 240 ? null : cleanSticker(im);
      url = r ? r.url : '';
    } catch (e) { console.warn('吉祥物修邊', e); url = ''; }
    mascotClean.src = src; mascotClean.url = url;
    return url || src;
  }
  window.mascotShownUrl = mascotShownUrl;   // 測試用
  /** 頁首那張：照螢幕真正要畫的點數先縮好、輕輕銳利一下再放上去，不讓瀏覽器自己一次縮到底變得糊糊的。只動不透明的地方，白邊不會長雜點 */
  const crisp = { src: '', w: 0, url: '' };
  async function crispMascot(img, src) {
    if (!img.isConnected || !img.offsetWidth) return;
    const w = Math.round(img.offsetWidth * Math.min(3, window.devicePixelRatio || 1));
    if (crisp.src !== src || crisp.w !== w) {
      try {
        const im = new Image(); im.src = src; await im.decode();
        if (im.naturalWidth < w * 1.15) return;   // 沒有比較大張，縮不了
        const cv = shrinkTo(im, w, w * im.naturalHeight / im.naturalWidth); const W = cv.width; const H = cv.height;
        const g = cv.getContext('2d'); const id = g.getImageData(0, 0, W, H); const d = id.data; const o = new Uint8ClampedArray(d);
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const i = (y * W + x) * 4; const q = [i - 4, i + 4, i - W * 4, i + W * 4];
          if (o[i + 3] < 255 || q.some((j) => o[j + 3] < 255)) continue;
          for (let k = 0; k < 3; k++) d[i + k] = o[i + k] + 0.45 * (o[i + k] - (o[i + k] * 2 + o[q[0] + k] + o[q[1] + k] + o[q[2] + k] + o[q[3] + k]) / 6);
        }
        g.putImageData(id, 0, 0);
        crisp.src = src; crisp.w = w; crisp.url = cv.toDataURL('image/png');
      } catch (e) { console.warn('吉祥物縮圖', e); return; }
    }
    if (img.isConnected && img.src !== crisp.url) img.src = crisp.url;
  }
  let crispT = 0;
  window.addEventListener('resize', () => { clearTimeout(crispT); crispT = setTimeout(() => { const m = $('#mascot.is-cut img'); const own = mascotData(); if (m && own) mascotShownUrl(own).then((u) => crispMascot(m, u)); }, 200); });
  function renderMascot() {
    const top = document.querySelector('.topbar');
    if (!top) return;
    const own = mascotData();
    let m = $('#mascot');
    if (!m) {
      m = el('button', { id: 'mascot', className: 'mascot', type: 'button' });
      m.onclick = () => openMascot();
      top.append(m);
    }
    const mode = !own ? 'empty' : /^data:image\/jpeg/.test(own) ? 'photo' : 'cut';
    if (m.dataset.mode !== mode || (own && m.dataset.own !== String(own.length) + own.slice(-24))) {
      m.textContent = '';
      const img = own ? el('img', { alt: '', src: mode === 'cut' && mascotClean.src === own && mascotClean.url ? mascotClean.url : own }) : null;
      let fig = null;
      if (img) {
        fig = el('span', { className: 'mascot-fig' });   // 照片＋接到老闆時的墨鏡一起晃、一起跳
        fig.append(img);
        img.addEventListener('load', () => fitMascotWear(fig, img, mode));
      }
      m.append(el('i'), fig || el('span', { textContent: '＋吉祥物' }));
      m.dataset.mode = mode;
      m.dataset.own = own ? String(own.length) + own.slice(-24) : '';
      if (img && mode === 'cut') mascotShownUrl(own).then(async (u) => { if (!img.isConnected || !u) return; if (img.src !== u && img.src !== crisp.url) { img.src = u; await img.decode().catch(() => {}); } await crispMascot(img, u); });
    }
    ['empty', 'photo', 'cut'].forEach((k) => m.classList.toggle(`is-${k}`, k === mode));   // 不整個換掉 class：正在跳、轉圈的不要被重畫打斷
    m.title = own ? '我的吉祥物（點一下可以換）' : '放上你的吉祥物';
    m.setAttribute('aria-label', m.title);
    document.documentElement.classList.add('has-mascot');
  }
  window.renderMascot = renderMascot;   // 測試用
  // 接到老闆時那副墨鏡的位置：從去背照片的輪廓找頭頂與脖子，眼睛在中間，算一次記著。
  // 版本 680（使用者 2026/12/26「以後吉祥物不需要跟著天氣有任何變化」）：冷天圍巾、熱天草帽、下雨的傘都拿掉，這裡只剩墨鏡在用
  const wearCache = new Map();
  function mascotWear(img, mode) {
    if (mode !== 'cut') return { neckY: 80, neckX: 50, neckW: 72, headY: 2, headX: 50, headW: 96, eyeY: 42, eyeX: 50, eyeW: 62, umbW: 95 };
    const key = img.currentSrc || img.src;
    if (wearCache.has(key)) return wearCache.get(key);
    let out = { neckY: 38, neckX: 50, neckW: 60, headY: 0, headX: 50, headW: 90, eyeY: 20, eyeX: 50, eyeW: 60, umbW: 110 };
    try {
      const W = 48; const H = Math.max(8, Math.round(W * img.naturalHeight / Math.max(1, img.naturalWidth)));
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H).data;
      const rows = [];
      for (let y = 0; y < H; y++) {
        let l = -1; let r = -1;
        for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 60) { if (l < 0) l = x; r = x; }
        rows.push(l < 0 ? null : { l, r, w: r - l + 1 });
      }
      const top = rows.findIndex(Boolean);
      let bot = H - 1; while (bot > top && !rows[bot]) bot--;
      if (top >= 0 && bot - top > 6) {
        const span = bot - top + 1;
        const at = (f) => top + Math.round(span * f);
        // 版本 672（使用者 2026/12/26「吉祥物的圍巾都做的不好」「尺寸不對」）：脖子＝輪廓上「頭跟身體中間凹進去」最上面的那一處。
        // 以前找的是六成以上最窄的那排，頭大腿細的玩偶會找到腰、腿上；寬度也改成跟脖子差不多（以前是 2.4 倍，比玩偶還寬）。
        const wAt = (y) => { let n = 0; let sum = 0; for (let k = y - 1; k <= y + 1; k++) if (rows[k]) { sum += rows[k].w; n++; } return n ? sum / n : 0; };
        const lo = at(0.15); const hi = at(0.58); const end = Math.min(bot, at(0.78));
        const depth = [];
        let best = 0;
        for (let y = lo; y <= hi; y++) {
          let up = 0; let dn = 0;
          for (let k = top; k < y; k++) up = Math.max(up, wAt(k));
          for (let k = y + 1; k <= end; k++) dn = Math.max(dn, wAt(k));
          depth[y] = Math.min(up, dn) - wAt(y);
          if (depth[y] > best) best = depth[y];
        }
        let neck = -1;
        if (best >= W * 0.06) {
          let s0 = lo; while (depth[s0] < best * 0.6) s0++;
          let e0 = s0; while (e0 < hi && depth[e0 + 1] >= best * 0.6) e0++;
          neck = s0; for (let y = s0; y <= e0; y++) if (depth[y] > depth[neck]) neck = y;
          let e = neck; while (e < e0 && depth[e + 1] === depth[neck]) e++;
          neck = Math.round((neck + e) / 2);   // 一樣細的一段取中間
        }
        if (neck < 0) neck = at(0.4);   // 看不出脖子（圓滾滾的）就放在上面約四成
        let hw = 0; for (let k = top; k < neck; k++) if (rows[k]) hw = Math.max(hw, rows[k].w);
        if (!hw) hw = W;
        const n = rows[neck] || { l: 0, r: W - 1, w: W };
        const sw = Math.min(n.w * 1.25, hw * 0.95);   // 圍巾比脖子寬一點點，不超過頭
        const t = rows[top];
        const pct = (v, of) => Math.round(v / of * 1000) / 10;
        // 版本 673（使用者 2026/12/26「配件請幫我都修正好」）：墨鏡、雨傘也照頭的位置與大小放。眼睛約在頭頂到脖子的中間。
        const eye = Math.round(top + (neck - top) * 0.48);
        const ey = rows[eye] || t;
        out = {
          neckY: pct(neck, H), neckX: pct((n.l + n.r + 1) / 2, W), neckW: Math.min(90, Math.max(30, pct(sw, W))),
          headY: pct(top, H), headX: pct((t.l + t.r + 1) / 2, W), headW: Math.min(110, Math.max(55, pct(hw * 1.25, W))),
          eyeY: pct(eye, H), eyeX: pct((ey.l + ey.r + 1) / 2, W), eyeW: Math.min(90, Math.max(34, pct(hw * 0.74, W))),
          umbW: Math.min(150, Math.max(85, pct(hw * 1.5, W))),
        };
      }
      // 版本 712：吉祥物放大後看得出墨鏡掛在嘴巴上（兔耳朵、長頭髮、舉起來的手讓輪廓猜不準）。是人的照片就從膚色找臉：最上面那一塊夠大的膚色
      const f = faceOf(img); if (f) Object.assign(out, f);
    } catch (e) { /* 讀不到像素就用預設位置 */ }
    wearCache.set(key, out);
    return out;
  }
  /** 去背照片裡的臉：回傳墨鏡的位置（%）；沒有膚色（玩偶、動物）回傳 null */
  function faceOf(img) {
    const W = 96; const H = Math.max(8, Math.round(W * img.naturalHeight / Math.max(1, img.naturalWidth)));
    const px = shrinkTo(img, W, H).getContext('2d').getImageData(0, 0, W, H).data;
    const skin = (i) => { const k = i * 4; const a = px[k]; const b = px[k + 1]; const c = px[k + 2]; return px[k + 3] > 200 && a > 150 && b > 95 && c > 70 && a > b + 8 && b >= c - 6 && a - c < 110 && a - c > 14; };
    const seen = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {   // 由上往下掃，第一塊夠大的就是臉
      if (seen[i] || !skin(i)) continue;
      const part = [i]; seen[i] = 1;
      for (let n = 0; n < part.length; n++) { const j = part[n]; const x = j % W; for (const q of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (q >= 0 && q < W * H && !seen[q] && skin(q)) { seen[q] = 1; part.push(q); } }
      if (part.length < W * H * 0.004) continue;
      const top = (i / W) | 0; if (top > H * 0.45) return null;
      // 臉寬：從髮際往下，最寬的那一排（還沒到脖子、肩膀：最多往下看一個臉寬）
      let l = W; let r = 0; const lim = top + Math.max(6, Math.round(W * 0.2));
      for (const j of part) { if (((j / W) | 0) <= lim) { const x = j % W; if (x < l) l = x; if (x > r) r = x; } }
      const w = r - l + 1; if (w < 8 || w > W * 0.6) return null;
      const pct = (v, of) => Math.round(v / of * 1000) / 10;
      return { eyeY: pct(top + w * 0.42, H), eyeX: pct((l + r + 1) / 2, W), eyeW: pct(w * 1.12, W) };
    }
    return null;
  }
  function fitMascotWear(fig, img, mode) {
    const w = mascotWear(img, mode);
    fig.style.setProperty('--eye-y', w.eyeY + '%');
    fig.style.setProperty('--eye-x', w.eyeX + '%');
    fig.style.setProperty('--eye-w', w.eyeW + '%');
  }
  window.mascotWear = mascotWear;   // 測試用
  /*
   * 我的照片（版本 639；使用者 2026/12/25 貼了一張照片「我想把他放在我的系統裡」→ 看板與相框「1、2都做」，
   * 接著「我想要照片是可以放多張的」「並且沒有上限」「讓他可以隨機播放」）：
   * 3D 大道路邊的大看板、名單頁最下面一個相框，隨機輪流放他自己選的照片，張數不設上限（裝置空間放不下時明白告訴他）。
   * 照片存在這台裝置的 IndexedDB（meta 的 my-photo:<id>，清單在 my-photos），版本 640 起另外一張一個檔同步到他自己的雲端硬碟（見 syncPhotos），
   * 不進名單同步檔、不放進網站的程式；
   * 每張先縮成 600×800 的 JPEG（約 60～150 KB）。還沒放時相框是一個「＋放照片」的空框，看板是一張夕陽海報。
   */
  const PH = { ids: [], urls: new Map(), loaded: false, ready: false, loading: null, cur: '', bill: '', timer: 0 };
  const PH_EVERY = 9000;   // 幾毫秒換一張
  async function loadMyPhotos() {
    try {
      const ids = (await window.Store.getMeta('my-photos')) || [];
      PH.ids = Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [];
      for (const id of PH.ids) {
        if (PH.urls.has(id)) continue;
        const b = await window.Store.getMeta(`my-photo:${id}`);
        if (b instanceof Blob) PH.urls.set(id, URL.createObjectURL(b));
      }
      PH.ids = PH.ids.filter((id) => PH.urls.has(id));
    } catch (e) { console.error('我的照片', e); }
    PH.loaded = true; PH.ready = true;
  }
  /** 隨機挑一張，盡量不跟現在這張一樣。 */
  const pickPhoto = (not) => {
    const ids = PH.ids.filter((id) => id !== not);
    const pool = ids.length ? ids : PH.ids;
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : '';
  };
  const myPhotoCount = () => PH.ids.length;
  function showPhotos(force) {
    if (!PH.ids.includes(PH.cur) || force) PH.cur = pickPhoto(PH.cur);
    if (!PH.ids.includes(PH.bill) || force) PH.bill = pickPhoto(PH.cur);
    const url = PH.urls.get(PH.cur) || '';
    document.querySelectorAll('#photoFrame .pf-mat img').forEach((img) => {
      if (img && url && img.getAttribute('src') !== url) {
        img.classList.add('is-out');
        setTimeout(() => { img.src = url; img.classList.remove('is-out'); }, 380);
      }
    });
    renderCardPhotos();
    try { if (window.Street3D) window.Street3D.photo(PH.urls.get(PH.bill) || ''); } catch (e) { /* 沒有 3D 就算了 */ }
    scenePhotoNext(false);
  }
  // 版本 675：最下面場景裡的那一張（看板／帆／熱氣球）。換分頁（場景換了）才換下一張，平常不輪播、不會動。
  function scenePhotoNext(next) {
    if (next || !PH.ids.includes(PH.scene)) PH.scene = pickPhoto(PH.scene || PH.cur);
    // 帆船、熱氣球上的照片隨機出現（一半的機會；使用者 2026/12/26「太刻意了」→「放照片的部分是隨機出現」），看板固定放。測試：window.__picPlain
    if (next || PH.scenePlain === undefined) PH.scenePlain = typeof window.__picPlain === 'boolean' ? window.__picPlain : Math.random() < 0.5;
    try { if (window.StreetFilm && window.StreetFilm.scenePhoto) window.StreetFilm.scenePhoto(PH.urls.get(PH.scene) || '', PH.scenePlain); } catch (e) { /* 只是最底下那張圖 */ }
  }
  /*
   * 版本 688（使用者 2026/12/26 貼名單卡片右下角的小圖：「我想要把系統左上角的照片換到名單列的圖片中」；
   *   「把加照片的功能放到吉祥物那」；左上角那一格「拿掉」；「我現在有43張照片…應該是要無上限的啊」）：
   *   他放的照片改放在名單每張卡片右下角（圓形小相框），取代風景小圖；每張卡片輪流放不同張，張數不設上限（有幾張就輪幾張）。
   *   左上角那一格（版本 653 放照片、原本的電話圖示）整個拿掉；加照片、刪照片改從頁首右邊的吉祥物進去。看板、最下面風景裡的照片照舊是同一組。
   *   沒放照片的照舊是風景小圖。
   * 效能：每張照片只縮一次成 132px 的小圓圖（一張一張做、中間讓出時間），用一段樣式照卡片的順序分給各張卡片——卡片本身不多塞任何東西，
   *   同一張圖全頁共用；畫面外的卡片瀏覽器本來就不畫（content-visibility），所以只有看得到的那幾張會解碼。不會動，捲動時沒有額外的重畫。
   *   照片有增減才重做；每次開站洗一次順序。
   */
  const CARD_PH = { key: '', urls: [], busy: false, order: [] };
  // 版本 689：從照片的膚色找臉大概在哪（最上面那一塊夠寬的膚色＝臉），回傳要取的正方形 { sx, sy, side }（0～1，對照片寬高）。
  // 找不到、或整片都是膚色（木頭牆、特寫）就取整個寬度；只會在照片裡面移動與放大（最多放大到寬的 64%），猜錯也只是偏一點。
  function photoFocus(d, w, h) {
    const skin = (i) => { const r = d[i], g = d[i + 1], b = d[i + 2]; return r > 95 && g > 40 && b > 20 && r > g && r > b && r - g > 15 && Math.max(r, g, b) - Math.min(r, g, b) > 15; };
    const runs = [];
    for (let y = 0; y < h; y++) {
      let best = 0, bx = 0, cur = 0, lo = -1, hi = -1;
      for (let x = 0; x <= w; x++) {
        if (x < w && skin((y * w + x) * 4)) cur += 1;
        else { if (cur > best) { best = cur; bx = x - cur; } if (cur >= 3) { if (lo < 0) lo = x - cur; hi = x; } cur = 0; }
      }
      runs.push({ n: best, x: bx, lo, hi });
    }
    const min = Math.max(3, Math.round(w * 0.08));
    let y0 = -1;
    for (let y = 0; y < h - 3 && y0 < 0; y++) if (runs[y].n >= min && runs[y + 1].n >= min && runs[y + 2].n >= min) y0 = y;
    const whole = { sx: 0, sy: 0, side: 1 };
    if (y0 < 0) return whole;
    let fw = 0, fx = 0;
    for (let y = y0; y < Math.min(h, y0 + Math.round(h * 0.22)); y++) if (runs[y].n > fw) { fw = runs[y].n; fx = runs[y].x; }
    // 臉那幾排裡膚色從哪到哪：兩個人、手在臉旁邊時範圍會比一張臉寬，就少放大一點、對準整個範圍的中間
    let lo = fx, hi = fx + fw;
    for (let y = y0; y < Math.min(h, y0 + Math.round(fw * 1.2)); y++) if (runs[y].lo >= 0) { lo = Math.min(lo, runs[y].lo); hi = Math.max(hi, runs[y].hi); }
    const ratio = w / h, wide = (hi - lo) > fw * 1.6;            // side 以寬為 1；高度方向的單位是 ratio
    const side = Math.min(1, Math.max(0.7, (fw / w) * 2.7, wide ? ((hi - lo) / w) * 1.5 : 0));
    const cx = (wide ? (lo + hi) / 2 : fx + fw / 2) / w, cy = (y0 + fw * 0.66) / h;   // 臉的中心（臉高約寬的 1.2～1.3 倍）
    const sx = Math.min(1 - side, Math.max(0, cx - side / 2));
    const syMax = 1 - side * ratio;
    const sy = Math.min(syMax, Math.max(0, cy - side * ratio * 0.5));
    return { sx, sy, side };
  }
  function cardThumb(url) {
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => {
        try {
          const S = 132, c = document.createElement('canvas'); c.width = S; c.height = S;
          const g = c.getContext('2d');
          // 版本 689：照臉的位置取（原本固定從往下 30% 的地方取，頭頂、頭飾會被切掉；臉偏一邊的也不在中間）
          const W = im.naturalWidth, H = im.naturalHeight;
          let fo = { sx: Math.max(0, (W - H) / 2 / W), sy: 0, side: Math.min(W, H) / W };
          if (H >= W) {
            try {
              const pw = 60, ph = Math.max(1, Math.round(pw * H / W)), pc = document.createElement('canvas'); pc.width = pw; pc.height = ph;
              const pg = pc.getContext('2d', { willReadFrequently: true }); pg.drawImage(im, 0, 0, pw, ph);
              fo = photoFocus(pg.getImageData(0, 0, pw, ph).data, pw, ph);
            } catch (e) { /* 讀不到像素就從最上面取 */ }
          }
          const side = fo.side * W, sx = fo.sx * W, sy = fo.sy * H;
          g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 6, 0, Math.PI * 2); g.clip();
          g.imageSmoothingQuality = 'high';
          g.drawImage(im, sx, sy, side, side, 0, 0, S, S); g.restore();
          // 米白邊＋一圈淡金線的小相框
          g.lineWidth = 4; g.strokeStyle = '#f6efe1'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 5, 0, Math.PI * 2); g.stroke();
          g.lineWidth = 1.5; g.strokeStyle = 'rgba(201, 169, 106, .9)'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.stroke();
          c.toBlob((b) => resolve(b ? URL.createObjectURL(b) : ''), 'image/webp', 0.9);   // 不會存 webp 的瀏覽器（Safari）自己給 PNG
        } catch (e) { resolve(''); }
      };
      im.onerror = () => resolve('');
      im.src = url;
    });
  }
  function cardPhotoStyle(urls) {
    let st = document.getElementById('cardPhotoStyle');
    if (!urls.length) { if (st) st.remove(); document.documentElement.classList.remove('has-card-photo'); return; }
    if (!st) { st = document.createElement('style'); st.id = 'cardPhotoStyle'; document.head.append(st); }
    const n = urls.length;
    st.textContent = urls.map((u, i) => `html.has-card-photo .card:nth-child(${n}n+${i + 1}){background-image:url("${u}")}`).join('\n');
    document.documentElement.classList.add('has-card-photo');
  }
  async function renderCardPhotos() {
    if (BACKEND_RUN || !document.body || CARD_PH.busy) return;
    const key = PH.ids.join(',');
    if (key === CARD_PH.key) return;
    CARD_PH.busy = true;
    try {
      // 順序：已經排過的照舊（多一張不會整頁洗牌），新的隨機插進去
      const keep = CARD_PH.order.filter((id) => PH.ids.includes(id));
      PH.ids.filter((id) => !keep.includes(id)).forEach((id) => keep.splice(Math.floor(Math.random() * (keep.length + 1)), 0, id));
      const had = new Map(CARD_PH.order.map((id, i) => [id, CARD_PH.urls[i]]));
      const urls = []; const order = [];
      for (const id of keep) {
        let u = had.get(id);
        if (!u) { u = await cardThumb(PH.urls.get(id) || ''); await new Promise((r) => setTimeout(r, 0)); }
        if (u) { urls.push(u); order.push(id); }
        if (order.length === 6 && !CARD_PH.urls.length) cardPhotoStyle(urls);   // 照片多的時候先讓前幾張出來
      }
      const old = CARD_PH.urls.filter((u) => !urls.includes(u));
      CARD_PH.urls = urls; CARD_PH.order = order; CARD_PH.key = key;
      cardPhotoStyle(urls);
      setTimeout(() => old.forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) { /* 沒差 */ } }), 1500);
    } catch (e) { console.error('卡片上的照片', e); }
    CARD_PH.busy = false;
    if (PH.ids.join(',') !== CARD_PH.key) renderCardPhotos();   // 做到一半照片又有增減
  }
  function photoTick() {
    clearInterval(PH.timer); PH.timer = 0;
    if (PH.ids.length < 2) return;
    PH.timer = setInterval(() => { if (!document.hidden) showPhotos(true); }, PH_EVERY);
  }
  function renderPhotoFrame() {
    const pane = $('#paneList');
    if (!pane) return;
    if (!PH.ready) {
      if (!PH.loading) { PH.loaded = true; PH.loading = loadMyPhotos().then(() => { PH.ready = true; }); }
      if (!PH.waiting) { PH.waiting = true; PH.loading.then(() => { renderPhotoFrame(); photoTick(); }); }
      return;
    }
    // 版本 659（使用者 2026/12/25「這個我刪掉，加入照片的功能坐在頁首」）：名單頁底下的大相框拿掉，照片只在頁首左上角那格與大道看板
    const f = $('#photoFrame'); if (f) f.remove();
    if (!PH.ids.includes(PH.cur)) PH.cur = pickPhoto('');
    try { photoSyncNote(); } catch (e) { /* 還沒初始化 */ }
    showPhotos(false);
  }
  /** 一張圖檔縮成 600×800（3:4，置中裁切）的 JPEG Blob。 */
  const shrinkPhoto = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const OW = 600; const OH = 800;
      const cv = el('canvas', { width: OW, height: OH }); const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, OW, OH);
      const k = Math.max(OW / im.naturalWidth, OH / im.naturalHeight);
      const w = im.naturalWidth * k; const h = im.naturalHeight * k;
      g.drawImage(im, (OW - w) / 2, (OH - h) / 2, w, h);
      URL.revokeObjectURL(url);
      const go = (q) => cv.toBlob((bl) => { if (!bl) return reject(new Error('轉檔失敗')); if (bl.size > 160000 && q > 0.5) return go(q - 0.1); resolve(bl); }, 'image/jpeg', q);
      go(0.84);
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('看不懂的圖片')); };
    im.src = url;
  });
  async function addMyPhotos(files, onEach) {
    let ok = 0; let bad = 0; let full = false;
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* 不支援就算了 */ }
    for (const f of files) {
      let bl;
      try { bl = await shrinkPhoto(f); } catch (e) { bad++; continue; }
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      try {
        await window.Store.setMeta(`my-photo:${id}`, bl);
        PH.ids.push(id); PH.urls.set(id, URL.createObjectURL(bl));
        await window.Store.setMeta('my-photos', PH.ids.slice());
        ok++; if (onEach) onEach();
      } catch (e) {
        PH.ids = PH.ids.filter((x) => x !== id);
        try { await window.Store.setMeta(`my-photo:${id}`, null); } catch (e2) { /* 已經滿了 */ }
        full = true; break;
      }
    }
    return { ok, bad, full };
  }
  async function removeMyPhoto(id) {
    PH.ids = PH.ids.filter((x) => x !== id);
    await window.Store.setMeta('my-photos', PH.ids.slice());
    await window.Store.setMeta(`my-photo:${id}`, null);
    const u = PH.urls.get(id); if (u) URL.revokeObjectURL(u);
    PH.urls.delete(id);
    // 已經放上雲端硬碟的：記下來，下次同步照片時從雲端刪掉（別台也會跟著拿掉）
    const map = (await window.Store.getMeta('my-photos-drive')) || {};
    if (map[id]) { const gone = (await window.Store.getMeta('my-photos-gone')) || []; gone.push(map[id]); delete map[id]; await window.Store.setMeta('my-photos-gone', gone); await window.Store.setMeta('my-photos-drive', map); }
    photoSyncSoon();
  }
  /*
   * 照片放一次、手機電腦都有（版本 640；使用者 2026/12/25「放一次兩邊有」）：每張照片另外存成他自己雲端硬碟裡的一個 JPEG
   * （sync.js photoList／photoUpload…），跟名單同步檔分開。每次名單同步完、加照片或刪照片後跑一次：
   *   這台新加的 → 傳上去；雲端有、這台沒有的 → 抓下來；這台傳過、雲端已經沒有的（別台刪了）→ 這台也拿掉；這台刪的 → 雲端刪掉。
   * my-photos-drive＝這台每張照片對應的雲端檔 id；my-photos-gone＝這台刪了、還沒從雲端刪掉的。
   */
  let photoSyncing = null; let photoAgain = false; let photoTimer = 0;
  const photoSyncSoon = () => { clearTimeout(photoTimer); photoTimer = setTimeout(() => { syncPhotos().catch((e) => console.error('照片同步', e)); }, 1500); };
  /*
   * 版本 644（使用者 2026/12/25「為什麼手機上顯示44張，電腦只有6張？」）：原本一張一張傳、每張約 2 秒，
   * 手機一切到別的 App 網頁就被暫停，傳幾張就停；某張失敗還會讓後面的整批不傳。改成：
   *   一次同時傳／抓 3 張、某張失敗就跳過繼續（下一輪再補）、相框與照片視窗顯示「雲端同步中 已傳 N／M」、
   *   回到網站（visibilitychange）有沒傳完的就馬上接著傳、還沒完就每 20 秒再補一輪。
   */
  const PSYNC = { on: false, done: 0, total: 0, left: 0 };
  const photoSyncNote = () => {
    const t = PSYNC.on && PSYNC.total ? `雲端同步中：${PSYNC.done}／${PSYNC.total} 張（網站開著不要切走會比較快）` : '';
    document.querySelectorAll('.pf-sync').forEach((n) => { n.textContent = t; n.hidden = !t; });
  };
  const pool = async (items, n, fn) => { let i = 0; const run = async () => { while (i < items.length) { const k = i++; try { await fn(items[k]); } catch (e) { PSYNC.left++; console.error('照片同步', e); } } }; await Promise.all(Array.from({ length: Math.min(n, items.length) }, run)); };
  async function syncPhotos() {
    if (!window.DriveSync || !window.DriveSync.isConfigured() || !window.DriveSync.photoList) return null;
    if (photoSyncing) { photoAgain = true; return photoSyncing; }
    photoSyncing = (async () => {
      if (!PH.ready) { if (!PH.loading) { PH.loaded = true; PH.loading = loadMyPhotos().then(() => { PH.ready = true; }); } await PH.loading; }
      const S = window.Store; const DS = window.DriveSync;
      PSYNC.left = 0;
      const gone = (await S.getMeta('my-photos-gone')) || [];
      for (const fid of gone.slice()) { try { await DS.photoDelete(fid); gone.splice(gone.indexOf(fid), 1); await S.setMeta('my-photos-gone', gone); } catch (e) { PSYNC.left++; console.error('照片同步', e); } }
      const map = (await S.getMeta('my-photos-drive')) || {};
      const remote = await DS.photoList();
      const byPid = new Map(remote.map((f) => [f.pid, f.id]));
      let changed = 0; let up = 0; let down = 0;
      // 別台刪掉的
      for (const pid of PH.ids.slice()) {
        if (map[pid] && !byPid.has(pid)) { delete map[pid]; await S.setMeta('my-photos-drive', map); await removeMyPhotoLocal(pid); changed++; }
      }
      // 這台新加的（雲端已經有的只補對照）
      const ups = [];
      for (const pid of PH.ids.slice()) {
        if (map[pid]) continue;
        if (byPid.has(pid)) { map[pid] = byPid.get(pid); continue; }
        ups.push(pid);
      }
      await S.setMeta('my-photos-drive', map);
      // 別台新加的
      const downs = remote.filter((f) => !PH.ids.includes(f.pid) && !gone.includes(f.id));
      PSYNC.total = ups.length + downs.length; PSYNC.done = 0; PSYNC.on = PSYNC.total > 0; photoSyncNote();
      await pool(ups, 3, async (pid) => {
        const b = await S.getMeta(`my-photo:${pid}`); if (!(b instanceof Blob)) { PSYNC.done++; return; }
        const fid = await DS.photoUpload(pid, b);
        map[pid] = fid; await S.setMeta('my-photos-drive', map); up++; PSYNC.done++; photoSyncNote();
      });
      await pool(downs, 3, async (f) => {
        const b = await DS.photoDownload(f.id);
        if (PH.ids.includes(f.pid)) return;
        await S.setMeta(`my-photo:${f.pid}`, b);
        PH.ids.push(f.pid); PH.urls.set(f.pid, URL.createObjectURL(b)); map[f.pid] = f.id;
        await S.setMeta('my-photos', PH.ids.slice()); await S.setMeta('my-photos-drive', map); down++; changed++; PSYNC.done++; photoSyncNote();
        if (down % 6 === 0) { const g = $('#editorBody .pf-grid'); if (g && g.refresh) g.refresh(); }
      });
      PSYNC.on = false; photoSyncNote();
      if (changed) { renderPhotoFrame(); showPhotos(true); photoTick(); const g = $('#editorBody .pf-grid'); if (g && g.refresh) g.refresh(); }
      // 有失敗的（網路斷、被暫停）：20 秒後再補一輪
      if (PSYNC.left) { clearTimeout(photoTimer); photoTimer = setTimeout(() => { syncPhotos().catch((e) => console.error('照片同步', e)); }, 20000); }
      return { up, down, total: PH.ids.length, failed: PSYNC.left };
    })().catch((e) => { PSYNC.on = false; photoSyncNote(); throw e; }).finally(() => { photoSyncing = null; if (photoAgain) { photoAgain = false; photoSyncSoon(); } });
    return photoSyncing;
  }
  // 回到網站：照片還沒同步完（這台有沒傳上去的）就馬上接著傳
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !PH.ready || !window.DriveSync || !window.DriveSync.isConfigured()) return;
    window.Store.getMeta('my-photos-drive').then((map) => { const m = map || {}; if (PH.ids.some((id) => !m[id]) || PSYNC.left) photoSyncSoon(); }).catch(() => {});
  });
  async function removeMyPhotoLocal(id) {
    PH.ids = PH.ids.filter((x) => x !== id);
    await window.Store.setMeta('my-photos', PH.ids.slice());
    await window.Store.setMeta(`my-photo:${id}`, null);
    const u = PH.urls.get(id); if (u) URL.revokeObjectURL(u);
    PH.urls.delete(id);
  }
  window.syncPhotos = syncPhotos;   // 測試用
  function openMyPhoto() {
    const host = $('#editorBody');
    host.textContent = '';
    const grid = el('div', { className: 'pf-grid' });
    const count = el('p', { className: 'muted pf-count' });
    const refresh = () => {
      grid.textContent = '';
      count.textContent = PH.ids.length ? `共 ${PH.ids.length} 張，每張卡片輪流放（沒有張數上限）` : '還沒有照片：卡片右下角照舊是風景小圖';
      PH.ids.forEach((id) => {
        const del = el('button', { className: 'pf-del', type: 'button', textContent: '×', onclick: async () => { await removeMyPhoto(id); refresh(); renderPhotoFrame(); showPhotos(true); photoTick(); } });
        del.setAttribute('aria-label', '刪掉這張');
        grid.append(el('div', { className: 'pf-thumb' }, [el('img', { alt: '', src: PH.urls.get(id) || '' }), del]));
      });
    };
    const file = el('input', { type: 'file', accept: 'image/*', multiple: true, className: 'mascot-file' });
    file.onchange = async () => {
      const fs = Array.from(file.files || []); if (!fs.length) return;
      file.disabled = true; count.textContent = `處理中…（${fs.length} 張）`;
      const r = await addMyPhotos(fs, refresh);
      photoSyncSoon();
      file.disabled = false; file.value = '';
      refresh(); renderPhotoFrame(); showPhotos(true); photoTick();
      if (r.full) toast(`裝置空間不夠，只放進 ${r.ok} 張；刪掉一些照片或清出手機空間再加`);
      else toast(`放進 ${r.ok} 張${r.bad ? `，${r.bad} 個檔案不是看得懂的圖片` : ''}`);
    };
    grid.refresh = () => refresh();
    host.append(
      el('h2', { textContent: '我的照片' }),
      el('p', { className: 'muted', textContent: '可以一次選很多張，張數沒有上限。照片放在名單每張卡片右下角的小圓框，每張卡片輪流放不同張；也會掛上大道旁的看板、出現在最下面的風景裡。照片存在這台裝置和你自己的 Google 雲端硬碟（跟名單同步同一個帳號，只有你看得到），不會放到網站上；放一次，手機和電腦都會有。' }),
      el('label', { className: 'btn btn-primary pf-add' }, [el('span', { textContent: '＋加照片' }), file]),
      count, el('p', { className: 'muted pf-sync', hidden: true }), grid,
    );
    refresh(); photoSyncNote();
    $('#editor').hidden = false;
  }
  window.renderPhotoFrame = renderPhotoFrame;   // 測試用
  function openMascot() {
    const host = $('#editorBody');
    const VIEW = 260; const OUT = 384;
    let pic = null; let z = 1; let ox = 0; let oy = 0;
    let lasso = false; let path = []; let drawing = false;
    host.textContent = '';
    const frame = el('div', { className: 'mascot-crop' });
    const view = el('img', { alt: '', draggable: false });
    view.hidden = true;
    const ink = el('canvas', { width: VIEW * 2, height: VIEW * 2, className: 'mascot-ink' });
    frame.append(view, ink);
    // 版本 712：頁首那張小，點開來先看到現在這張的大圖；選了新照片就收起來
    const now = mascotData(); let big = null;
    if (now) { big = el('img', { className: `mascot-now${/^data:image\/jpeg/.test(now) ? ' is-round' : ''}`, alt: '現在的吉祥物' }); mascotShownUrl(now).then((u) => { big.src = u; }); frame.hidden = true; }
    const zoom = el('input', { type: 'range', min: '1', max: '5', step: '0.01', value: '1', className: 'mascot-zoom' });
    zoom.disabled = true;
    const use = el('button', { className: 'btn btn-primary', type: 'button', textContent: '用這張' });
    use.disabled = true;
    const cut = el('button', { className: 'btn mascot-cut', type: 'button', textContent: '✂ 圈出玩偶（去背）' });
    cut.disabled = true;
    const tip = el('p', { className: 'muted mascot-tip', textContent: '先選一張照片。' });
    const size = () => { const s0 = VIEW / Math.min(pic.naturalWidth, pic.naturalHeight); return { w: pic.naturalWidth * s0 * z, h: pic.naturalHeight * s0 * z }; };
    const place = () => {
      if (!pic) return;
      const { w, h } = size();
      ox = Math.max(-(w - VIEW) / 2, Math.min((w - VIEW) / 2, ox));
      oy = Math.max(-(h - VIEW) / 2, Math.min((h - VIEW) / 2, oy));
      view.style.width = `${w}px`; view.style.height = `${h}px`;
      view.style.left = `${VIEW / 2 - w / 2 + ox}px`; view.style.top = `${VIEW / 2 - h / 2 + oy}px`;
    };
    const trace = (g, k) => { g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k))); };
    const closed = () => !drawing && path.length >= 8;
    // 畫圈圈的那層：畫的時候是一條線；圈好了，圈外蓋白、圈內看得到
    const paint = () => {
      const g = ink.getContext('2d');
      g.clearRect(0, 0, ink.width, ink.height);
      if (!path.length) return;
      if (closed()) {
        g.fillStyle = 'rgba(255,255,255,.78)'; g.fillRect(0, 0, ink.width, ink.height);
        g.save(); g.globalCompositeOperation = 'destination-out'; trace(g, 2); g.closePath(); g.fill(); g.restore();
      }
      g.lineJoin = 'round'; g.lineCap = 'round';
      trace(g, 2); if (closed()) g.closePath();
      g.strokeStyle = '#fff'; g.lineWidth = 9; g.stroke();
      g.strokeStyle = '#ff2e88'; g.lineWidth = 4; g.setLineDash(closed() ? [] : [10, 8]); g.stroke(); g.setLineDash([]);
    };
    const mode = () => {
      frame.classList.toggle('is-lasso', lasso);
      zoom.disabled = !pic || lasso;
      cut.textContent = lasso ? '↩ 回去調位置' : '✂ 圈出玩偶（去背）';
      tip.textContent = !pic ? '先選一張照片。'
        : !lasso ? '拖一拖、放大，讓玩偶在框框裡越大越好。直接按「用這張」是圓形貼紙；想要去背就按「圈出玩偶」。'
          : closed() ? '圈好了，白白的地方會被去掉；圈進來的深色背景邊邊，掛上去時會自動清掉。不滿意就再畫一次。'
            : '用手指沿著玩偶的邊緣畫一圈（不用很準，放開就會自動接起來）。';
      paint();
    };
    const file = el('input', { type: 'file', accept: 'image/*', className: 'mascot-file' });
    file.onchange = () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      const im = new Image();
      im.onload = () => { pic = im; z = 1; ox = 0; oy = 0; zoom.value = '1'; use.disabled = false; cut.disabled = false; lasso = false; path = []; view.src = url; view.hidden = false; frame.hidden = false; if (big) big.remove(); [zoomRow, cutRow].forEach((x) => { x.hidden = false; }); place(); mode(); };
      im.onerror = () => { toast('這個檔案不是看得懂的圖片，換一張試試'); };
      im.src = url;
    };
    zoom.oninput = () => { z = Number(zoom.value) || 1; place(); };
    cut.onclick = () => { lasso = !lasso; path = []; drawing = false; mode(); };
    let drag = null;
    const at = (e) => { const r = frame.getBoundingClientRect(); return [Math.max(0, Math.min(VIEW, (e.clientX - r.left) * (VIEW / r.width))), Math.max(0, Math.min(VIEW, (e.clientY - r.top) * (VIEW / r.height)))]; };
    frame.onpointerdown = (e) => {
      if (!pic) return;
      e.preventDefault();
      try { frame.setPointerCapture(e.pointerId); } catch (e2) { /* 舊瀏覽器 */ }
      if (lasso) { drawing = true; path = [at(e)]; mode(); return; }
      drag = { x: e.clientX, y: e.clientY, ox, oy };
    };
    frame.onpointermove = (e) => {
      if (lasso) {
        if (!drawing) return;
        const p = at(e); const q = path[path.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 3) { path.push(p); paint(); }
        return;
      }
      if (!drag) return;
      ox = drag.ox + (e.clientX - drag.x); oy = drag.oy + (e.clientY - drag.y); place();
    };
    const up = () => {
      drag = null;
      if (!drawing) return;
      drawing = false;
      if (path.length < 8) path = [];
      mode();
    };
    frame.onpointerup = up; frame.onpointercancel = up;
    const done = (data, msg) => {
      registryPref('mascot-photo', data);
      renderMascot(); scheduleSync(); closeOverlays();
      // 版本 680（使用者 2026/12/26「我吉祥物有換」「跳島那個沒跟著改」）：換了照片，本月跳島上那一隻也當下重畫（以前要等下一次整頁重畫才換）
      try { renderVisitGoal(); } catch (e) { console.error('跳島地圖', e); }
      toast(msg);
    };
    use.onclick = () => {
      if (!pic) return;
      const { w, h } = size();
      const x0 = VIEW / 2 - w / 2 + ox; const y0 = VIEW / 2 - h / 2 + oy;
      if (lasso && closed()) {
        // 去背貼紙：只留圈起來的那一塊，外面加一圈白邊。用照片原本的像素算，最長 900px，不放大
        const xs = path.map((p) => p[0]); const ys = path.map((p) => p[1]);
        const bx = Math.min(...xs); const by = Math.min(...ys);
        const bw = Math.max(1, Math.max(...xs) - bx); const bh = Math.max(1, Math.max(...ys) - by);
        const real = pic.naturalWidth / w;   // 畫面上 1px＝照片幾個像素
        const k = Math.max(260, Math.min(STICKER, Math.max(bw, bh) * real)) / Math.max(bw, bh);
        const edge = Math.max(5, Math.round(Math.max(bw, bh) * k * 0.034));
        use.disabled = true; use.textContent = '去背中…';
        setTimeout(() => {
          try {
            const crop = newCanvas(bw * real, bh * real);
            crop.getContext('2d').drawImage(pic, (bx - x0) * real, (by - y0) * real, bw * real, bh * real, 0, 0, crop.width, crop.height);
            const art = newCanvas(bw * k + edge * 2, bh * k + edge * 2);
            art.getContext('2d').drawImage(shrinkTo(crop, bw * k, bh * k), edge, edge);
            done(stickerData(bigSticker(art, path.map((p) => [(p[0] - bx) * k + edge, (p[1] - by) * k + edge]), edge)), '去背的吉祥物掛上去了，在頁首右邊');
          } catch (e) { console.error('吉祥物去背', e); use.disabled = false; use.textContent = '用這張'; toast('這張處理不了，換一張試試'); }
        }, 30);
        return;
      }
      const real = pic.naturalWidth / w; const side = VIEW * real;
      const n = Math.round(Math.max(128, Math.min(OUT, side)));
      const crop = newCanvas(side, side); const g = crop.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, crop.width, crop.height);
      g.drawImage(pic, -x0 * real, -y0 * real, side, side, 0, 0, crop.width, crop.height);
      done(shrinkTo(crop, n, n).toDataURL('image/jpeg', 0.9), '吉祥物掛上去了，在頁首右邊');
    };
    const off = el('button', { className: 'btn', type: 'button', textContent: '拿掉吉祥物' });
    off.hidden = !mascotData();
    off.onclick = () => done('', '吉祥物拿掉了');
    // 版本 688（使用者：「把加照片的功能放到吉祥物那」）：名單卡片上那些照片從這裡加、刪
    const zoomRow = el('div', { className: 'card-actions mascot-row' }, [el('span', { className: 'muted', textContent: '放大' }), zoom]);
    const cutRow = el('div', { className: 'card-actions mascot-row' }, [cut]);
    if (big) { zoomRow.hidden = true; cutRow.hidden = true; tip.textContent = '現在掛的是這張。要換就再選一張照片。'; }
    const photos = el('button', { className: 'btn mascot-photos', type: 'button', textContent: PH.ids.length ? `名單卡片的照片（${PH.ids.length} 張）：加照片／管理` : '名單卡片的照片：＋加照片', onclick: () => openMyPhoto() });
    host.append(
      el('div', { className: 'card-actions mascot-photos-row' }, [photos]),
      el('h2', { textContent: '我的吉祥物' }),
      el('p', { className: 'muted', textContent: '選一張你喜歡的照片（例如車上的吊飾），它會像吊飾一樣掛在頁首右邊晃，存一通電話時會跳一下。照片只存在你的裝置和你自己的雲端硬碟同步檔，不會放到網站上。' }),
      ...(big ? [big] : []), file, frame, tip, zoomRow, cutRow,
      el('div', { className: 'card-actions' }, [use, off]),
    );
    $('#editor').hidden = false;
  }
  /*
   * 出門小幫手（版本 582，使用者 2026/12/20 問「還有什麼東西能做？」，三樣「三樣都做」）：
   *   1. 拜訪跳島地圖：本月拜訪目標畫成一串小島（跟「本月 N/目標」同一個算法、同一個可改的目標），每約到一場吉祥物往前跳一島；
   *      接下來要去的那幾場，同一區還有誰可以順路約（沿用詳細頁「附近可以順訪的」那份名單）。放在「本週拜訪」那張卡裡。
   *   2. 黃金時段：用「誰接的」那排按鈕記下來的紀錄，算星期幾、幾點老闆最常自己接。資料不夠（GOLD_MIN 通）只寫還在累積，不下結論。
   *   3. 出門前小卡：約到拜訪的公司，把歷次紀錄整理成一張十秒看得完的卡（誰接過、上次結果、講過什麼、他說過哪句）。
   * 都只是整理既有的紀錄來看：不寫資料、不改狀態、不動排序。
   */
  const GOLD_MIN = 30;        // 有按「誰接的」的通話滿幾通才開始算
  const GOLD_SLOT_MIN = 4;    // 一個時段（星期幾＋幾點）至少幾通才列入
  const GOLD_WD = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
  /** 黃金時段：{ n, need, slots: [{ wd, h, n, boss, rate }], rate, now } */
  function goldenHours(nowDate) {
    const slots = new Map(); let n = 0; let boss = 0;
    for (const l of statLogs()) {
      if (!l || isNoteLog(l) || !WHO[l.who] || !l.createdAt) continue;
      const d = new Date(l.createdAt);
      // 事後補記的不算：要是紀錄那天當下記的、而且在上班時段
      if (isoOf(d) !== l.date) continue;
      const h = d.getHours();
      if (h < 8 || h > 18) continue;
      const k = `${d.getDay()}|${h}`;
      const s = slots.get(k) || { wd: d.getDay(), h, n: 0, boss: 0 };
      s.n += 1; n += 1;
      if (l.who === 'boss') { s.boss += 1; boss += 1; }
      slots.set(k, s);
    }
    const rate = n ? boss / n : 0;
    if (n < GOLD_MIN) return { n, need: GOLD_MIN, slots: [], rate, now: null };
    const best = [...slots.values()].map((s) => ({ ...s, rate: s.boss / s.n }))
      .filter((s) => s.n >= GOLD_SLOT_MIN && s.boss >= 2 && s.rate >= rate * 1.3)
      .sort((a, b) => b.rate - a.rate || b.n - a.n || a.wd - b.wd || a.h - b.h).slice(0, 3);
    const t = nowDate || new Date();
    return { n, need: GOLD_MIN, slots: best, rate, now: best.find((s) => s.wd === t.getDay() && s.h === t.getHours()) || null };
  }
  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  window.goldenHours = goldenHours;   // 測試用
  function renderGolden() {
    const hud = $('#hudBar');
    if (!hud) return null;
    let line = $('#goldenLine');
    const g = goldenHours();
    if (!g.n) { if (line) line.remove(); return g; }
    if (!line) { line = el('div', { id: 'goldenLine', className: 'golden-line' }); hud.after(line); }
    const slot = (s) => `${GOLD_WD[s.wd]} ${s.h} 點`;
    const txt = g.n < g.need ? `⏰ 黃金時段還在累積：已記 ${g.n}/${g.need} 通（存紀錄時按「誰接的」就會算）`
      : !g.slots.length ? `⏰ 已記 ${g.n} 通，還看不出老闆特別常接的時段`
        : g.now ? `⏰ 現在是黃金時段！${slot(g.now)}老闆最常自己接（${g.now.n} 通接到 ${g.now.boss} 通）`
          : `⏰ 老闆最常自己接：${g.slots.map((s) => `${slot(s)}（${s.n} 通接 ${s.boss}）`).join('、')}`;
    if (line.textContent !== txt) line.textContent = txt;
    line.classList.toggle('is-now', !!g.now);
    line.title = g.n >= g.need ? `全部 ${g.n} 通裡老闆自己接的佔 ${Math.round(g.rate * 100)}%；一個時段至少 ${GOLD_SLOT_MIN} 通才列` : '';
    return g;
  }
  /*
   * 約訪漏斗自動診斷（版本 698；使用者 2026/12/27：「1和3都先做其他等1/11」）。
   * 用存紀錄時按的「誰接的」和勾的「約到拜訪」，算最近四週每一段過了幾成、掉了多少，指出掉最多的那一段：
   *   撥出 → 有人接 → 老闆接 → 答應見面（老闆接的那通勾了約到拜訪）→ 真的見到（約的那天已過；照算拜訪場數的同一套 visitTally，
   *   取消沒再約的算掉、改約別天的不算掉；行事曆標了「放鳥」的算掉，就算後來又約了——只看他在系統上排的、標的，不看紀錄文字）。
   * 「誰接的」12/19（版本 570）才有，之前的紀錄沒有這一格、不補猜。每一段的樣本不到門檻（通話 20 通、拜訪 5 場）就寫資料不足，不給比例；
   * 資料夠的不到兩段就不說哪一段掉最多。沒接的幾乎沒記（按「沒接」的 0 通）時，「撥出 → 有人接」這段也不算。
   * 只是算給他看：不寫資料、不改狀態、不動排序。放在「本週拜訪」那張卡裡，收成一行，點了才展開。
   */
  const FUN_DAYS = 28; const FUN_MIN = 20; const FUN_MIN_MEET = 5;
  const FUN_TIP = {
    answer: '沒接的多：照上面「⏰ 黃金時段」那行的時段打，同一家換時段再撥。',
    boss: '多半停在財務或總機：被擋時記「老闆幾點會在」，到時間系統會排到今天要打最上面。',
    meet: '老闆有接但沒約成：存紀錄時按「🗣 他說」記下原因，下一通照拒絕小抄先講對方的事。',
    went: '約了沒見到：前一天先打一通確認時間，改期就當場約下一個時間。',
  };
  function visitFunnel() {
    const today = todayISO(); const since = addDays(today, -(FUN_DAYS - 1));
    let miss = 0; let ans = 0; let boss = 0; let bossMeet = 0; let otherMeet = 0; let unknown = 0; let missTagged = 0;
    statLogs().forEach((l) => {
      if (!l || isNoteLog(l) || !(l.date >= since && l.date <= today)) return;
      if (WHO[l.who]) {
        if (l.who === 'none') { miss += 1; missTagged += 1; return; }
        ans += 1;
        if (l.who === 'boss') { boss += 1; if (isVisitLog(l)) bossMeet += 1; } else if (isVisitLog(l)) otherMeet += 1;
      } else if (window.Normalize.normalizeOutcome(l.outcome) === 'noanswer') miss += 1;
      else unknown += 1;
    });
    // 答應見面 → 真的見到：約的那天落在這四週、而且已經過了的每一場（同老闆同一天算一場）；後來改約別天的不算掉
    const groupOf = new Map(); allViews().forEach((v) => groupOf.set(v.id, v.group || v.id));
    const went = new Set(visitTally().filter((x) => x.done).map((x) => x.k));
    const stoodSet = new Set(visitTally('stood').map((x) => x.k));
    const books = statLogs().filter((l) => isVisitLog(l) && l.meetingDate);
    const seen = new Set(); let due = 0; let saw = 0; let moved = 0; let stood = 0;
    books.forEach((l) => {
      // 今天的要明天才算，除非今天已經標了放鳥（結果出來了）
      if (!(l.meetingDate >= since && (l.meetingDate < today || (l.meetingDate === today && isStoodLog(l))))) return;
      const g = groupOf.get(l.recordId) || l.recordId; const k = `${g}|${l.meetingDate}`;
      if (seen.has(k)) return; seen.add(k);
      if (went.has(k)) { due += 1; saw += 1; return; }
      if (stoodSet.has(k)) { due += 1; stood += 1; return; }
      if (books.some((o) => (groupOf.get(o.recordId) || o.recordId) === g && o.meetingDate !== l.meetingDate && (o.createdAt || 0) > (l.createdAt || 0))) { moved += 1; return; }
      due += 1;
    });
    const mk = (key, from, to, n, pass, min, unit) => ({ key, from, to, n, pass, lost: n - pass, min, unit, ok: n >= min, rate: n ? pass / n : 0 });
    const stages = [
      mk('answer', '撥出', '有人接', ans + miss, ans, FUN_MIN, '通'),
      mk('boss', '有人接', '老闆接', ans, boss, FUN_MIN, '通'),
      mk('meet', '老闆接', '答應見面', boss, bossMeet, FUN_MIN, '通'),
      mk('went', '答應見面', '真的見到', due, saw, FUN_MIN_MEET, '場'),
    ];
    // 沒接的沒在記：這一段算出來會是假的 100%，不列入
    if (stages[0].ok && !missTagged && miss / stages[0].n < 0.05) { stages[0].ok = false; stages[0].noMiss = true; }
    const okays = stages.filter((s) => s.ok);
    const worst = okays.length >= 2 ? [...okays].sort((a, b) => a.rate - b.rate)[0] : null;
    return { since, today, stages, worst, unknown, otherMeet, moved, stood, tagged: ans + missTagged };
  }
  window.visitFunnel = visitFunnel;   // 測試用
  function funnelBox() {
    const f = visitFunnel();
    if (!f.tagged && !f.stages[3].n) return null;
    const pct = (s) => `${Math.round(s.rate * 100)}%`;
    const okN = f.stages.filter((s) => s.ok).length;
    const head = f.worst
      ? `🔎 約訪漏斗：掉最多在「${f.worst.from} → ${f.worst.to}」（${f.worst.n} ${f.worst.unit}裡只有 ${f.worst.pass} ${f.worst.unit}）`
      : `🔎 約訪漏斗：資料不足，還比不出掉最多的一段（已記 ${f.tagged} 通）`;
    const det = el('details', { className: 'vg-funnel' }, [el('summary', { textContent: head })]);
    const list = el('div', { className: 'fn-list' });
    f.stages.forEach((s) => {
      const isWorst = f.worst && f.worst.key === s.key;
      const right = s.noMiss ? '沒接的幾乎沒記，這段先不算'
        : !s.ok ? `資料不足（${s.n} ${s.unit}，滿 ${s.min} ${s.unit}才算）`
          : `${s.n} ${s.unit}裡 ${s.pass} ${s.unit}（${pct(s)}），掉 ${s.lost} ${s.unit}${s.key === 'went' && f.stood ? `，其中放鳥 ${f.stood} 場` : ''}`;
      list.append(el('div', { className: `fn-row${s.ok ? '' : ' is-thin'}${isWorst ? ' is-worst' : ''}` }, [
        el('span', { className: 'fn-name', textContent: `${s.from} → ${s.to}` }),
        el('span', { className: 'fn-bar', 'aria-hidden': 'true' }, [el('i', { style: `width:${s.ok ? Math.max(4, Math.round(s.rate * 100)) : 0}%` })]),
        el('span', { className: 'fn-num', textContent: right }),
      ]));
    });
    det.append(list);
    if (f.worst) det.append(el('p', { className: 'fn-tip', textContent: FUN_TIP[f.worst.key] }));
    else det.append(el('p', { className: 'fn-tip', textContent: okN ? '目前只有一段的資料夠，再累積一陣子才比得出哪一段掉最多。' : '每一段的資料都還不夠；存紀錄時照常按「誰接的」，滿了就會自己算出來。' }));
    const notes = [
      `算最近四週（${calMd(f.since)} 起）有按「誰接的」的通話`,
      f.unknown ? `另有 ${f.unknown} 則沒按、沒算進來` : '',
      f.otherMeet ? `另有 ${f.otherMeet} 場是財務或總機那通約到的` : '',
      f.stages[3].n ? '約了又取消沒再約的、在行事曆標了「🐦 放鳥」的，算沒見到' : '',
      f.moved ? `改期的 ${f.moved} 場不算掉` : '',
    ].filter(Boolean).join('；');
    det.append(el('p', { className: 'muted fn-note', textContent: `${notes}。` }));
    return det;
  }
  /** 接下來要去的拜訪（還沒去的），最多 n 場：[{ date, x }] */
  function upcomingVisits(n) {
    const today = todayISO(); const out = [];
    const map = calEvents();
    [...map.keys()].filter((d) => d >= today).sort().forEach((d) => (map.get(d) || []).forEach((x) => { if (x.kind === 'visit' && !x.done && out.length < n) out.push({ date: d, x }); }));
    return out;
  }
  /** 跳島地圖：放進「本週拜訪」那張卡 */
  function islandMap(p) {
    const ym = todayISO().slice(0, 7);
    const list = visitTally().filter((x) => x.date.slice(0, 7) === ym);
    const done = list.filter((x) => x.done).length;
    const wrap = el('div', { className: 'isle-map' });
    wrap.append(el('div', { className: 'isle-cap' }, [
      el('b', { textContent: '🧭 本月旅程' }),
      el('span', { textContent: p.month >= p.goalMonth ? `${p.month} 站都走完，達標了！` : p.month ? `第 ${p.month} 站／${p.goalMonth} 站，下一站約到才揭曉` : `${p.goalMonth} 站都還蓋著，約到第一場就出發` }),
    ]));
    // 版本 685（使用者 2026/12/26 選「丙 神秘旅程」）：跳島換成本月旅程；每一站對到那一場（照日期排），大圖上寫日期與公司簡稱（只在這台裝置的畫面上）
    const labels = [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map((x) => `${calMd(x.date)}${x.v && x.v.company ? ` ${shortCo(x.v.company)}` : ''}`);
    if (window.Effects && window.Effects.islands) wrap.append(window.Effects.islands({ n: p.month, done, goal: p.goalMonth, ym, labels }));
    const next = upcomingVisits(3);
    if (next.length) {
      const box = el('div', { className: 'isle-next' });
      next.forEach(({ date, x }) => {
        const near = nearbyCustomers(x.v).filter((y) => y.tier <= 2).slice(0, 3);
        const row = el('div', { className: 'isle-row' }, [
          el('button', { className: 'link-btn isle-co', type: 'button', textContent: `${calMd(date)} ${x.time ? `${x.time} ` : ''}${shortCo(x.v.company)}${(x.at || x.v).district ? `（${(x.at || x.v).district}）` : ''}`, onclick: () => openDetail(x.v.id) }),
          el('button', { className: 'btn btn-tiny isle-brief', type: 'button', textContent: '🧳 出門前小卡', onclick: () => openBrief(x.v, x) }),
        ]);
        box.append(row);
        if (near.length) {
          const nr = el('div', { className: 'isle-near' }, [el('span', { className: 'muted', textContent: '同區可以順路約：' })]);
          near.forEach((y) => nr.append(el('button', { className: 'link-btn', type: 'button', textContent: shortCo(y.v.company), onclick: () => openDetail(y.v.id) })));
          box.append(nr);
        }
      });
      wrap.append(box);
    }
    return wrap;
  }
  /** 出門前小卡：這家歷次紀錄濃縮成十秒看得完的一張 */
  function briefOf(v, x) {
    const ids = new Set([v.id, ...groupMembers(v).map((m) => m.id)]);
    const logs = (state.logs || []).filter((l) => ids.has(l.recordId) && !isNoteLog(l)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const who = {};
    logs.forEach((l) => { if (WHO[l.who] && l.who !== 'none') who[l.who] = (who[l.who] || 0) + 1; });
    const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
    const said = logs.filter((l) => String(l.text || '').trim());
    const objs = [...new Set(logs.map((l) => (OBJECTIONS[l.objection] ? OBJECTIONS[l.objection].label : '')).filter(Boolean))];
    return {
      when: x ? `${calMd(x.log.meetingDate)}${x.time ? ` ${x.time}` : ''}` : '',
      calls: logs.length,
      who: Object.entries(who).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${WHO[k]} ${n} 次`),
      last: said[0] ? { date: said[0].date, line: whoLine(said[0]), text: cut(said[0].text, 70) } : null,
      notes: said.slice(1, 4).map((l) => ({ date: l.date, text: cut(l.text, 46) })),
      objs,
    };
  }
  window.briefOf = (id) => { const v = allViews().find((r) => r.id === id); return v ? briefOf(v, null) : null; };   // 測試用
  /* 公司介紹與消息（版本 738，assets/js/company-info.js）：詳細頁的小卡、出門前小卡都用這幾個 */
  const infoLink = (u, text) => (u ? el('span', {}, [document.createTextNode(' '), el('a', { className: 'co-info-link', href: u, target: '_blank', rel: 'noopener noreferrer', textContent: text })]) : '');
  const infoDay = (d) => `${+d.slice(0, 4) === +todayISO().slice(0, 4) ? '' : `${d.slice(0, 4)}/`}${+d.slice(5, 7)}${d.length > 7 ? `/${+d.slice(8, 10)}` : ' 月'}`;
  const infoNews = (n) => el('p', {}, [el('span', { className: 'co-info-day', textContent: infoDay(n.d) }), document.createTextNode(`　${n.t}`), infoLink(n.u, '看新聞')]);
  const infoTalk = (t) => el('li', {}, [document.createTextNode(t.t), infoLink(t.u, '來源')]);
  function companyInfoCard(info) {
    const box = el('div', { className: 'co-info' });
    const cap = (t) => el('span', { className: 'co-info-cap', textContent: t });
    const day = info.at ? dateLabel(isoOfMs(info.at)) : '';
    if (!info.ok) box.append(el('p', { className: 'muted', textContent: `🔎 網路上查不到這家在做什麼${day ? `（${day} 查的）` : ''}` }));
    else {
      box.append(el('p', {}, [cap('🔎 在做：'), document.createTextNode(info.what), ...info.src.map((u, i) => infoLink(u, `來源${info.src.length > 1 ? ` ${i + 1}` : ''}`))]));
      if (info.cust) box.append(el('p', {}, [cap('🤝 客戶：'), document.createTextNode(info.cust)]));
      if (info.news.length) {
        const first = infoNews(info.news[0]); first.prepend(cap('📰 消息：'));
        box.append(first);
        if (info.news.length > 1) box.append(el('details', { className: 'co-info-more' }, [el('summary', { textContent: `再看 ${info.news.length - 1} 則` }), ...info.news.slice(1).map(infoNews)]));
      }
    }
    if (info.deep) {
      const d = info.deep;
      const det = el('details', { className: 'co-info-more co-info-visit' }, [el('summary', { textContent: `🧳 ${infoDay(d.for)} 拜訪可以聊的` })]);
      const list = (t, items) => { if (items.length) det.append(el('p', { className: 'co-info-cap', textContent: t }), el('ul', {}, items)); };
      list('可以聊', d.talk.map(infoTalk));
      list('可以問', d.ask.map((t) => el('li', { textContent: `「${t}」` })));
      list('要注意', d.care.map((t) => el('li', { textContent: t })));
      box.append(det);
    }
    if (info.ok && day) box.append(el('p', { className: 'muted co-info-foot', textContent: `${day} 上網查的，只供參考` }));
    return box;
  }
  function openBrief(v, x) {
    const host = $('#editorBody');
    const b = briefOf(v, x);
    host.textContent = '';
    const row = (label, kids) => el('div', { className: 'brief-row' }, [el('small', { textContent: label }), el('div', {}, kids)]);
    const p = (t, cls) => el('p', { className: cls || '', textContent: t });
    const card = el('div', { className: 'brief-card' }, [
      el('h2', { textContent: shortCo(v.company) }),
      p([b.when ? `🚗 ${b.when}` : '', `${x && x.place ? '📍 約在 ' : ''}${visitAddr((x && x.at) || v)}`].filter(Boolean).join('　'), 'brief-when'),
    ]);
    // 車程（版本 592）：從公司或前一場算，沒填出發的給建議出發
    const leg = x ? visitLeg(x.log && x.log.meetingDate, x.at || v, x.arrive, x.depart) : null;
    if (leg) card.append(row('車程', [p(legText(leg))]));
    const base = [v.capital ? `資本額 ${v.capital}` : '', v.founded ? `${v.founded}${/^\d{4}$/.test(v.founded) ? ' 年' : ' '}成立` : '', v.owner ? `負責人 ${v.owner}` : '', v.keyman ? `窗口 ${v.keyman}` : ''].filter(Boolean);
    if (base.length) card.append(row('這家', [p(base.join('・'))]));
    const info = window.CompanyInfo ? window.CompanyInfo.of(v.taxId, todayISO()) : null;   // 版本 738
    if (info && info.ok) card.append(row('在做', [p(info.what), info.cust ? p(`客戶：${info.cust}`) : ''].filter(Boolean)));
    card.append(row('誰接過', [p(b.who.length ? b.who.join('、') : b.calls ? `打過 ${b.calls} 通，沒記誰接的` : '還沒有通話紀錄')]));
    if (b.last) card.append(row('上次', [p(`${calMd(b.last.date)}${b.last.line ? `　${b.last.line}` : ''}`, 'muted'), p(b.last.text, 'brief-last')]));
    if (b.notes.length) card.append(row('講過什麼', b.notes.map((n) => p(`${calMd(n.date)}　${n.text}`))));
    if (b.objs.length) card.append(row('他說過', [p(b.objs.join('、'))]));
    if (info && info.news.length) card.append(row('消息', info.news.slice(0, info.deep ? 1 : 3).map(infoNews)));   // 有拜訪內容的只留最新一則，出門前看得完
    if (info && info.deep) {
      const d = info.deep;
      if (d.talk.length) card.append(row('可以聊', [el('ul', { className: 'brief-list' }, d.talk.map(infoTalk))]));
      if (d.ask.length) card.append(row('可以問', d.ask.map((t) => p(`「${t}」`, 'brief-ask'))));
      if (d.care.length) card.append(row('要注意', d.care.map((t) => p(t))));
    }
    card.append(el('div', { className: 'card-actions' }, [
      el('button', { className: 'btn btn-primary', type: 'button', textContent: '看完整紀錄', onclick: () => { closeOverlays(); openDetail(v.id); } }),
    ]));
    host.append(card);
    $('#editor').hidden = false;
    for (let e = card; e && e.id !== 'editor'; e = e.parentElement) e.scrollTop = 0;   // 上一張捲到底的，這張從頭看
  }
  function renderHud() {
    const bar = $('#hudBar');
    if (!bar) return;
    bar.textContent = '';
    const today = todayISO();
    const art = window.HudArt || {};
    const cell = (cls, svg, label, onclick, kids) => {
      const b = el('button', { className: `hud-cell ${cls}`, type: 'button', onclick });
      b.setAttribute('aria-label', label);
      const bg = el('span', { className: 'hud-art' });
      bg.innerHTML = svg || '';   // 自己寫死的向量圖字串，沒有外來的內容
      b.append(bg, el('span', { className: 'hud-txt' }, kids));
      return b;
    };
    // 底下那行小字分兩段（版本 575）：電腦上用「・」接成一行，手機上一段一行，才不會被切掉
    const sub = (s1, s2) => el('span', { className: 'hud-sub' }, s1 ? [el('span', { textContent: s1 }), el('i', { textContent: '・' }), el('span', { textContent: s2 })] : [el('span', { textContent: s2 })]);
    // 一、今天要打
    const items = remindItems();
    const dueCount = items.filter((x) => x.due).length;
    const called = allViews().filter((v) => v.lastDate === today).length;
    const a = cell('hud-a', art.sunset, `今天要打 ${items.length} 家，今天已打 ${called} 家`, () => {
      const t = $('#remindBar');
      if (t && !t.hidden) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, [
      el('small', { textContent: '今天要打' }),
      el('b', { textContent: String(items.length) }), el('em', { textContent: '家' }),
      sub(dueCount ? `⏰ 該回撥 ${dueCount}` : '', `今天已打 ${called} 家`),
    ]);
    // 二、下一個行程（版本 601：庶務、留名片也算，名字前面標種類）
    const nv = nextTrip();
    const dayLabel = (d) => (d === today ? '今天' : d === addDays(today, 1) ? '明天' : `${+d.slice(5, 7)}/${+d.slice(8, 10)}${window.Holidays ? `（${window.Holidays.weekLabel(d)}）` : ''}`);
    const when = nv ? (nv.x.arrive || nv.x.depart || '') : '';
    const kindName = nv ? (nv.x.kind === 'errand' ? (nv.x.card ? '留名片' : '庶務') : '拜訪') : '';
    const b2 = cell('hud-b', art.night, nv ? `下一個行程（${kindName}）：${dayLabel(nv.date)} ${when} ${nv.x.v.company}` : '還沒有排行程', () => openCalendar(nv ? nv.date : today), nv ? [
      el('small', { textContent: '下一個行程' }),
      el('b', { className: 'hud-time', textContent: when || dayLabel(nv.date) }),
      sub(when ? `${dayLabel(nv.date)}・${kindName}` : kindName, `${calIcon(nv.x)} ${shortCo(nv.x.v.company)}`),
    ] : [
      el('small', { textContent: '下一個行程' }),
      el('b', { className: 'hud-time', textContent: '—' }),
      el('span', { className: 'hud-sub', textContent: '還沒排，約到就會出現' }),
    ]);
    // 三、本週拜訪
    // 版本 662：超過目標的每一場多一顆更亮的星（去過＝實心、已排＝亮框）；總共超過 6 顆手機那格放不下，改寫「+N」
    const overStars = (q) => {
      const over = Math.max(0, q.week - q.goalWeek); if (!over) return [];
      if (q.goalWeek + over > 6) return [el('span', { className: 'is-extra is-more', textContent: ` +${over}` })];
      const od = Math.max(0, Math.min(q.weekDone, q.week) - q.goalWeek);
      return [el('span', { className: 'is-extra', textContent: '★'.repeat(od) }), el('span', { className: 'is-extra is-booked', textContent: '★'.repeat(over - od) })];
    };
    const p = visitProgress();
    const done = Math.min(p.weekDone, p.goalWeek);
    const booked = Math.min(p.week, p.goalWeek) - done;
    const stars = p.goalWeek <= 8
      ? el('span', { className: 'hud-stars' }, [
        el('span', { className: 'is-done', textContent: '★'.repeat(done) }),
        el('span', { className: 'is-booked', textContent: '★'.repeat(booked) }),
        el('span', { className: 'is-left', textContent: '★'.repeat(p.goalWeek - done - booked) }),
        ...overStars(p),
      ])
      : el('b', { className: 'hud-time', textContent: `${p.week}/${p.goalWeek}` });
    const c = cell('hud-c', art.beach, `本週拜訪 ${p.week} / ${p.goalWeek} 場，本月 ${p.month} / ${p.goalMonth} 場`, () => { visitGoalOpen = !visitGoalOpen; renderVisitGoal(); }, [
      el('small', { textContent: p.week >= p.goalWeek ? '本週拜訪・達標' : '本週拜訪' }),
      stars,
      sub(`${p.week}/${p.goalWeek} 場`, `本月 ${p.month}/${p.goalMonth}`),
    ]);
    c.setAttribute('aria-expanded', String(visitGoalOpen));
    bar.append(a, b2, c);
    try { if (window.Street3D) { window.Street3D.attach(bar); show3dView($('.topbar'), 'sky', true); show3dView($('.content'), 'shore', false, 's3d-footer'); } } catch (e) { console.error('3D 大道', e); }   // 版本 637：三格後面的即時 3D 大道（assets/js/street3d.js）；版本 639 路邊看板放他的照片
    try { renderPhotoFrame(); } catch (e) { console.error('相框', e); }
    try { renderMascot(); } catch (e) { console.error('吉祥物', e); }
    // 版本 576：天色、太陽高度、連續紀錄火焰（每天的通數＝不是備註的紀錄則數）
    try {
      if (window.Effects) {
        const calls = {}; const boss = {}; const meets = {}; const bossSeen = new Set(); const meetSeen = new Set();
        for (const l of statLogs()) {
          if (!l || !l.date || l.kind === 'note') continue;
          calls[l.date] = (calls[l.date] || 0) + 1;
          // 版本 584 儀式感：講到老闆（同一天同一家算一位）、約到拜訪（那天記下的、同一家同一場算一場）
          if (l.who === 'boss' && !bossSeen.has(`${l.date}|${l.recordId}`)) { bossSeen.add(`${l.date}|${l.recordId}`); boss[l.date] = (boss[l.date] || 0) + 1; }
          if (isVisitLog(l) && l.meetingDate && !meetSeen.has(`${l.recordId}|${l.meetingDate}`)) { meetSeen.add(`${l.recordId}|${l.meetingDate}`); meets[l.date] = (meets[l.date] || 0) + 1; }
        }
        let golden = null;
        try { golden = renderGolden(); } catch (e) { console.error('黃金時段', e); }   // 版本 582
        try { renderTicker({ p, items, calls: calls[today] || 0, nv, today, dayLabel, golden }); } catch (e) { console.error('跑馬燈', e); }   // 版本 610
        try { if (window.Street3D) window.Street3D.stats({ calls: calls[today] || 0 }); } catch (e) { console.error('3D 大道', e); }   // 版本 637：打一通亮一扇窗
        // 版本 703：場景裡的細節跟著戰績——遠方城市亮的窗＝今天通數、海上停的帆船＝本週拜訪場數、城市跟這個月拜訪進度長高（月初留上個月的淡影）
        try {
          if (window.StreetFilm && window.StreetFilm.area && window.Area) { const ev = (calEvents().get(today) || []).map((x) => { const a = window.Normalize.parseAddress(visitAddr(x.at)); return { kind: x.kind, done: x.done, at: { city: a.city || x.at.city, district: a.district || x.at.district } }; }); window.StreetFilm.area(window.Area.today(ev), window.Area.next(ev)); }   // 版本 745：今天去哪一區，後面就是哪一區
          if (window.StreetFilm && window.StreetFilm.stats) {
            const d0 = new Date(`${today.slice(0, 8)}01T00:00:00`); d0.setDate(0);
            const lastYm = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}`;
            window.StreetFilm.stats({ calls: calls[today] || 0, week: p.week, month: p.month, goalMonth: p.goalMonth, lastMonth: visitTally().filter((x) => (x.date || '').slice(0, 7) === lastYm).length });
          }
        } catch (e) { console.error('場景細節', e); }
        // 版本 645（使用者 2026/12/25「全部都換成3D規格」）：（路邊寫公司名的牌子版本 736 拿掉）本週拜訪達標或收工了整條街點燈；收工後鏡頭停在高處
        try {
          if (window.Street3D) {
            const closed = !!(window.Rituals && window.Rituals.closedToday && window.Rituals.closedToday(today));
            window.Street3D.lights((p.goalWeek > 0 && p.week >= p.goalWeek) || closed);
            if (closed) window.Street3D.crane(false);
          }
        } catch (e) { console.error('3D 大道', e); }
        window.Effects.refresh({ today, calls, week: p.week, goalWeek: p.goalWeek, month: p.month, goalMonth: p.goalMonth, visits: visitTally().map((x) => x.date), golden: golden && golden.slots.length ? golden.slots.map((x) => [x.wd, x.h]) : [] });
        // 儀式感（版本 584，assets/js/rituals.js）：開工、收工、票根夾、月份大章都用這些數字
        if (window.Rituals) {
          window.Rituals.tick({
            today, ready: state.records.length > 0, due: items.length, calls, boss, meets,
            week: p.week, goalWeek: p.goalWeek, month: p.month, goalMonth: p.goalMonth, wFrom: p.wFrom, wTo: p.wTo,
            visits: visitTally(),
            weekPlan: () => upcomingVisits(20).filter((v) => v.date <= p.wTo).map((v) => ({ date: v.date, time: v.x.arrive || v.x.depart || '', company: shortCo(v.x.v.company) })),
            tickets: ticketList,
          });
        }
      }
    } catch (e) { console.error('特效', e); }
  }
  /*
   * 戰況跑馬燈（版本 610；使用者 2026/12/22 從特效清單選「5 跑馬燈」：頁首一條像新聞台的跑馬燈，輪流播即時戰況）。
   * 放在三格海報上面，內容全是系統本來就在算的：本週／本月拜訪（visitProgress）、今天已打幾通、今天要打還有幾家（remindItems）、
   * 下一個行程（nextTrip）、約好時間的回撥、14 天內談過的熱客戶、盯時機的新事件、名單上得標變多的公司、黃金時段。
   * 跟公司有關的那則點了直接開那家；不動名單排序與挑選。效能：只有一條 transform 動畫，內容沒變就不重畫（動畫不會一直重來），
   * 捲出畫面、詳細頁打開（html.is-still）、系統設定減少動態時都停。
   */
  const TICKER_SPEED = 55;   // 每秒跑幾 px
  let tickerKey = '';
  function tickerItems(ctx) {
    const out = [];
    const add = (icon, text, go, hot) => out.push({ icon, text, go, hot: !!hot });
    const p = ctx.p;
    const left = Math.max(0, p.goalWeek - p.week);
    const goal = () => { visitGoalOpen = true; renderVisitGoal(); const b = $('#visitGoalBar'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    add('🗓', `本週已約 ${p.week} 場${left ? `，還差 ${left} 場達標` : '，本週達標！'}`, goal, !left);
    add('🏝', `本月拜訪 ${p.month}／${p.goalMonth} 場`, goal);
    const toList = () => { const t = $('#remindBar'); if (t && !t.hidden) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    add('📞', `今天已打 ${ctx.calls} 通${ctx.items.length ? `，今天要打還有 ${ctx.items.length} 家` : '，今天要打的都清空了'}`, toList);
    const nv = ctx.nv;
    if (nv) {
      const kind = nv.x.kind === 'errand' ? (nv.x.card ? '留名片' : '庶務') : '拜訪';
      const t = nv.x.arrive || nv.x.depart || '';
      add('🚗', `下一個行程：${ctx.dayLabel(nv.date)}${t ? ` ${t}` : ''} ${kind} ${shortCo(nv.x.v.company)}`, () => openDetail(nv.x.v.id), nv.date === ctx.today);
    }
    const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    ctx.items.filter((x) => x.kind === 'timed').slice(0, 2).forEach((x) => add('⏰', x.due ? `該回撥了：${shortCo(x.r.company)}（約 ${hm(x.at)}）` : `${hm(x.at)} 約好回撥 ${shortCo(x.r.company)}`, () => openDetail(x.r.id), x.due));
    // 今天就要去的那家不再叫你回撥
    ctx.items.filter((x) => x.kind !== 'timed' && x.tier === 1 && !(nv && nv.date === ctx.today && nv.x.v.id === x.r.id)).slice(0, 3).forEach((x) => {
      const ago = -x.sub;
      add('🔥', `${shortCo(x.r.company)} ${ago ? `${ago} 天前` : '今天'}談過，趁熱回撥`, () => openDetail(x.r.id));
    });
    ctx.items.filter((x) => x.r.watchHits && x.r.watchHits.length).slice(0, 3).forEach((x) => add('👁', `盯時機 ${shortCo(x.r.company)}：${watchHitText(x.r.watchHits[0])}`, () => openDetail(x.r.id), true));
    if (window.Pcc && window.Pcc.surgeLabelsOf) {
      const surge = [];
      allViews().forEach((v) => {
        if (offLimits(v) || !v.taxId) return;
        const s = window.Pcc.surgeLabelsOf(v.taxId)[0];
        if (!s) return;
        const m = /([\d.,]+) 倍/.exec(s);
        surge.push({ v, times: m ? Number(m[1].replace(/,/g, '')) : Infinity, first: !m });
      });
      surge.sort((a, b) => b.times - a.times).slice(0, 2).forEach((s) => add('📊', s.first ? `${shortCo(s.v.company)} 今年得標，前兩年都沒得標` : `${shortCo(s.v.company)} 今年得標是前兩年平均的 ${s.times} 倍`, () => openDetail(s.v.id)));
    }
    if (ctx.golden && ctx.golden.now) add('⭐', '現在是黃金時段，老闆最常自己接', toList, true);
    return out;
  }
  function renderTicker(ctx) {
    const box = $('#ticker');
    if (!box) return;
    if (!state.records.length) { box.hidden = true; tickerKey = ''; return; }
    const list = tickerItems(ctx);
    const key = list.map((x) => `${x.icon}${x.text}${x.hot ? '!' : ''}`).join('|');
    box.hidden = false;
    if (key === tickerKey) { box._go = list; return; }   // 一樣的內容不重畫，動畫才不會一直從頭跑
    tickerKey = key;
    box._go = list;
    box.textContent = '';
    const track = el('div', { className: 'ticker-track' });
    const lane = (copy) => {
      const g = el('div', { className: 'ticker-lane' });
      if (copy) g.setAttribute('aria-hidden', 'true');
      list.forEach((x, i) => {
        const b = el('button', { className: `ticker-item${x.hot ? ' is-hot' : ''}`, type: 'button' }, [el('i', { textContent: x.icon }), el('span', { textContent: x.text })]);
        b.dataset.i = String(i);
        if (copy) b.tabIndex = -1;
        g.append(b);
      });
      return g;
    };
    track.append(lane(false), lane(true));
    track.addEventListener('click', (e) => {
      const b = e.target.closest('.ticker-item');
      const x = b && box._go && box._go[Number(b.dataset.i)];
      if (x && x.go) x.go();
    });
    box.append(el('span', { className: 'ticker-tag' }, [el('i', { className: 'ticker-dot' }), el('b', { textContent: '即時戰況' })]), el('div', { className: 'ticker-win' }, [track]));
    // 速度固定：內容越長跑越久
    requestAnimationFrame(() => {
      const w = track.firstChild ? track.firstChild.scrollWidth : 0;
      track.style.setProperty('--tk-dur', `${Math.max(12, Math.round(w / TICKER_SPEED))}s`);
    });
    if (!box._io && 'IntersectionObserver' in window) {
      box._io = new IntersectionObserver((es) => es.forEach((en) => box.classList.toggle('is-off', !en.isIntersecting)));
      box._io.observe(box);
    }
  }
  window.tickerItems = () => { const b = $('#ticker'); return b && b._go ? b._go.map((x) => `${x.icon} ${x.text}`) : []; };   // 測試用
  /** 票根夾（版本 584）：勾了「約到拜訪」的紀錄，同一家同一天算一張；新的在前 */
  function ticketList() {
    const byId = new Map(allViews().map((v) => [v.id, v]));
    const seen = new Set(); const out = [];
    for (const l of state.logs || []) {
      if (!isVisitLog(l) || isStoodLog(l) || !l.meetingDate) continue;   // 庶務、放鳥不印票根
      const k = `${l.recordId}|${l.meetingDate}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const v = byId.get(l.recordId);
      out.push({ company: v ? shortCo(v.company) : '', date: l.meetingDate, time: l.meetingArrive || l.meetingDepart || '', at: l.createdAt || 0 });
    }
    return out.sort((a, b) => b.at - a.at);
  }
  window.ticketList = ticketList;   // 測試用
  window.nextTrip = () => { const n = nextTrip(); return n ? { date: n.date, company: n.x.v.company, kind: n.x.kind, card: !!n.x.card, time: n.x.arrive || n.x.depart || '' } : null; };   // 測試用
  window.nextVisit = () => { const n = nextVisit(); return n ? { date: n.date, company: n.x.v.company, time: n.x.arrive || n.x.depart || '' } : null; };   // 測試用
  function renderVisitGoal() {
    renderHud();
    const bar = $('#visitGoalBar');
    if (!bar) return;
    bar.hidden = !visitGoalOpen;
    bar.textContent = '';
    const p = visitProgress();
    const left = Math.max(0, p.goalWeek - p.week);
    bar.classList.toggle('is-met', !left);
    const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
    const pct = (n, g) => `${Math.min(100, Math.round((n / g) * 100))}%`;
    const head = el('button', { className: 'vg-head', type: 'button', title: '打開行事曆看這週排了誰', onclick: () => openCalendar(todayISO()) }, [
      el('span', { className: 'vg-label', textContent: '🚗 本週拜訪' }),
      el('span', { className: 'vg-count' }, [el('b', { textContent: String(p.week) }), document.createTextNode(` / ${p.goalWeek} 場`)]),
      el('span', { className: 'vg-left', textContent: left ? `還差 ${left} 場` : '達標 🎉' }),
    ]);
    const track = el('div', { className: 'vg-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(p.goalWeek), 'aria-valuenow': String(p.week) }, [
      el('span', { className: 'vg-fill vg-done', style: `width:${pct(p.weekDone, p.goalWeek)}` }),
      el('span', { className: 'vg-fill vg-booked', style: `width:${pct(Math.min(p.week, p.goalWeek) - Math.min(p.weekDone, p.goalWeek), p.goalWeek)}` }),
    ]);
    const hint = left
      ? (p.workLeft ? `這週還有 ${p.workLeft} 個工作天，每天約到 ${Math.ceil(left / p.workLeft)} 場就趕得上` : '這週工作天過完了，下週補回來')
      : '';
    const editBtn = el('button', { className: 'link-btn vg-edit', type: 'button', textContent: '改目標', onclick: () => { visitGoalEditing = !visitGoalEditing; renderVisitGoal(); } });
    const meta = el('div', { className: 'vg-meta' }, [
      el('span', { textContent: `${md(p.wFrom)}–${md(p.wTo)}　去過 ${p.weekDone}・已排 ${p.week - p.weekDone}` }),
      el('span', { className: 'vg-month', textContent: `本月 ${p.month} / ${p.goalMonth} 場` }),
      // 版本 597：庶務處理另外算，不進拜訪場數
      p.errandWeek || p.errandMonth ? el('span', { className: 'vg-errand', title: '蓋章、送資料、對保：不算拜訪場數', textContent: `📋 庶務 本週 ${p.errandWeek}・本月 ${p.errandMonth} 次` }) : '',
      // 版本 599：留名片／收件另外算
      p.cardWeek || p.cardMonth ? el('span', { className: 'vg-errand vg-card', title: '去留名片、收件：不算拜訪場數', textContent: `🪪 留名片 本週 ${p.cardWeek}・本月 ${p.cardMonth} 次` }) : '',
      p.stoodWeek || p.stoodMonth ? el('span', { className: 'vg-errand vg-stood', title: '人到了，老闆不在或沒出現：不算拜訪場數', textContent: `🐦 放鳥 本週 ${p.stoodWeek}・本月 ${p.stoodMonth} 次` }) : '',
      editBtn,
    ]);
    bar.append(head, track, meta);
    if (hint) bar.append(el('div', { className: 'vg-hint', textContent: hint }));
    try { const fb = funnelBox(); if (fb) { fb.open = funnelOpen; fb.ontoggle = () => { funnelOpen = fb.open; }; bar.append(fb); } } catch (e) { console.error('約訪漏斗', e); }   // 版本 698
    try { bar.append(islandMap(p)); } catch (e) { console.error('跳島地圖', e); }   // 版本 582
    if (visitGoalEditing) {
      const wk = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 3, value: String(p.goalWeek), className: 'cap-input num-input vg-in-week' });
      const mo = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 3, value: String(p.goalMonth), className: 'cap-input num-input vg-in-month' });
      const save = el('button', { className: 'btn btn-tiny btn-primary', type: 'button', textContent: '存', onclick: () => {
        const w = Math.max(1, Math.min(50, Math.round(Number(wk.value) || VISIT_GOAL_WEEK)));
        const m = Math.max(1, Math.min(200, Math.round(Number(mo.value) || VISIT_GOAL_MONTH)));
        registryPref('visit-goal', JSON.stringify({ week: w, month: m }));
        visitGoalEditing = false;
        renderVisitGoal();
        toast(`拜訪目標改成每週 ${w} 場、每月 ${m} 場`);
      } });
      bar.append(el('div', { className: 'vg-editor' }, [
        el('span', { className: 'muted', textContent: '每週' }), wk, el('span', { className: 'muted', textContent: '場、每月' }), mo, el('span', { className: 'muted', textContent: '場' }), save,
      ]));
    }
  }

  /** 出發前 15 分鐘：提示＋通知，一個拜訪只提醒一次 */
  function checkDepart() {
    const now = Date.now();
    const seen = notifiedSet();
    const fresh = todayVisits().filter((x) => {
      const { hm } = departOf(x);
      const go = hm ? todayAt(hm) : 0;
      return go && now >= go - DEPART_LEAD && now <= go + 60 * 60000 && !seen.has(`visit|${x.log.uid || x.log.logId}|${todayISO()}`);
    });
    if (!fresh.length) return;
    fresh.forEach((x) => seen.add(`visit|${x.log.uid || x.log.logId}|${todayISO()}`));
    try { localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...seen].slice(-200))); } catch (e) { /* 無痕模式 */ }
    toast(`🚗 該出發了：${fresh.map((x) => { const { hm } = departOf(x); return `${x.v.company}${hm ? `（${hm} 出發）` : ''}`; }).join('、')}`);
    if ('Notification' in window && Notification.permission === 'granted') {
      fresh.forEach((x) => {
        try {
          const n = new Notification(`該出發了：${x.v.company}`, { body: [departOf(x).hm ? `${departOf(x).hm} 出發` : '', x.arrive ? `${x.arrive} 到` : '', visitAddr(x.at)].filter(Boolean).join('　'), tag: `visit-${x.v.id}` });
          n.onclick = () => { window.focus(); openDetail(x.v.id); };
        } catch (e) { /* 有些瀏覽器不給在網頁直接 new Notification */ }
      });
    }
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* 不支援就算了 */ }
    renderDepartBar();
  }

  /*
   * 登記現況提醒（版本 323；使用者點頭的「登記現況提醒（解散、廢止、停業）」）：商工登記更新（網站或後台）記下登記現況，
   * 不是營業中的在名單上方提一條，點開列出來；不自動標禁止推廣，由使用者在詳細頁決定。
   */
  /** 還沒按「知道了」的（版本 566）：按的時候記下當時的登記現況，之後登記現況又變了（停業 → 解散）會再提醒一次 */
  const closedPending = () => allViews().filter((v) => regClosed(v) && !v.blocked && v.closedAck !== v.regStatus);
  function renderClosedBar() {
    const bar = $('#closedBar');
    if (!bar) return;
    bar.textContent = '';
    const list = closedPending();
    bar.hidden = !list.length;
    if (!list.length) return;
    bar.append(el('button', { className: 'btn btn-tiny', type: 'button', textContent: `⚠ ${list.length} 家登記現況是解散／停業，看一下`,
      title: list.slice(0, 12).map((v) => `${v.company}：${v.regStatus}`).join('\n'), onclick: openClosedList }));
  }
  /**
   * 登記現況不是營業中的清單（版本 566；使用者 2026/12/19「停業的兩間我知道了，有沒有辦法讓我消掉」）：
   * 每家一顆「知道了」，按了那家不再出現在名單上方的提醒（存在追蹤狀態 closedAck，會同步）；
   * 不刪、不改狀態，詳細頁那行登記現況照留。之後別家變成解散／停業照樣提醒。
   */
  function openClosedList() {
    const host = $('#editorBody');
    const ack = async (views) => {
      for (const v of views) await saveState(v.id, { closedAck: v.regStatus });
      await reload(); render(); scheduleSync();
      if (closedPending().length) openClosedList(); else { $('#editor').hidden = true; toast('好，這幾家不再提醒；之後有別家解散／停業會再提醒'); }
    };
    const list = closedPending();
    host.textContent = '';
    host.append(el('h2', { textContent: '登記現況不是營業中' }),
      el('p', { className: 'muted', textContent: '商工登記查到的登記現況。看過了按「知道了」，那家就不再提醒（公司還在名單上，詳細頁照樣寫著登記現況）。要標禁止推廣就打開那家按「禁止推廣」。' }));
    host.append(el('div', { className: 'simple-list' }, list.map((v) => el('div', { className: 'simple-row' }, [
      el('button', { className: 'link-btn simple-open', type: 'button', textContent: v.company, onclick: () => { $('#editor').hidden = true; openDetail(v.id); } }),
      el('span', { className: 'muted', textContent: `　${v.regStatus}` }),
      el('button', { className: 'btn btn-tiny closed-ack', type: 'button', textContent: '知道了', onclick: () => ack([v]) }),
    ]))));
    if (list.length > 1) host.append(el('p', {}, [el('button', { className: 'btn btn-tiny closed-ack-all', type: 'button', textContent: `${list.length} 家都知道了`, onclick: () => ack(list) })]));
    $('#editor').hidden = false;
  }
  // 客戶新動態（版本 323～336）拿掉了：使用者「這個對我沒有太大幫助」→「刪掉」。追蹤狀態裡舊的 sigs 留著不讀。
  /*
   * 主力客戶每月上網查一次擴張訊號（版本 328；使用者：「Claude api 金鑰還能應用在系統的哪裡？」→「主力客戶那個做」）。
   * 後台每月 1 日叫：主力名單（不是每日新名單）、沒標禁止推廣、有統編、不是中租往來的，一個月最多 max 家（版本 351 預設 260、Opus）；
   * 有機會的先、最近聯絡過的先；60 天內查過的跳過。結果存進追蹤狀態 intel（跟新名單同一格）：卡片掛「🌐 網路有擴張訊號」、詳細頁一行。
   * 送出去的只有公司名、統編、地址。
   */
  async function customerIntel({ max = 120 } = {}) {
    if (typeof window.backendResearch !== 'function') return { off: true, asked: 0, withSignals: 0, strong: 0, skipped: 0 };
    const recent = Date.now() - 60 * 86400000;   // 版本 351：30 → 60 天（每月 260 家輪一遍要兩個月，Opus 一家約 US$0.17）
    // 中租往來的（dealingKind active，首頁預設隱藏的那群）不查（版本 348；使用者：「主力客戶不是 525 家嗎」）
    const pool = allViews().filter((v) => /^\d{8}$/.test(String(v.taxId || '').replace(/\D/g, '')) && !offLimits(v) && v.dealingKind !== 'active' && !FRESH_SOURCE_RE.test(String(v.source || '')));
    const fresh = pool.filter((v) => !(v.intel && v.intel.at > recent));
    fresh.sort((a, b) => Number(b.chance === 'yes') - Number(a.chance === 'yes') || String(b.lastDate || '').localeCompare(String(a.lastDate || '')));
    const batchItems = fresh.slice(0, max);
    let withSignals = 0; let strong = 0; let asked = 0;
    for (let i = 0; i < batchItems.length; i += 15) {
      const batch = batchItems.slice(i, i + 15);
      const got = (await window.backendResearch(batch.map((v) => ({ key: v.id, name: v.company, taxId: String(v.taxId || '').replace(/\D/g, ''), address: v.address || '' })))) || {};
      asked += batch.length;
      for (const v of batch) {
        const it = got[v.id];
        if (!it) continue;
        if (it.expansion) { withSignals += 1; if ((it.score || 0) >= 2) strong += 1; }
        await saveState(v.id, { intel: { at: Date.now(), expansion: !!it.expansion, score: it.score || 0, summary: it.summary || '', sources: (it.sources || []).slice(0, 5) } });
      }
    }
    if (asked) { await reload(); render(); scheduleSync(); }
    return { asked, withSignals, strong, skipped: pool.length - fresh.length, left: Math.max(0, fresh.length - batchItems.length) };
  }
  window.customerIntel = customerIntel;   // 後台、測試用
  /*
   * 今天排著的新名單裡還沒上網查過訊號的，補查（版本 331）：後台來的時候額度已經被別處挑的（裝置自己挑的、
   * 假日按「再補」排到今天的、重排挪過來的）排滿，就不會挑、也就沒查訊號。這些還是今天要打的 15 家，補查一次
   * 讓卡片掛 🌐、詳細頁看得到那句。只存 intel，不改訪談內容、不改順序。
   */
  async function fillTodayIntel() {
    if (typeof window.backendResearch !== 'function' || window.researchDaily === false) return { off: true, asked: 0, withSignals: 0, strong: 0 };
    const today = todayISO();
    const list = allViews().filter((v) => isFreshLead(v) && v.nextDate === today && !offLimits(v) && !v.intel);
    let withSignals = 0; let strong = 0; let asked = 0;
    for (let i = 0; i < list.length; i += 15) {
      const batch = list.slice(i, i + 15);
      const got = (await window.backendResearch(batch.map((v) => ({ key: v.id, name: v.company, taxId: String(v.taxId || '').replace(/\D/g, ''), address: v.address || '' })))) || {};
      asked += batch.length;
      for (const v of batch) {
        const it = got[v.id];
        if (!it) continue;
        if (it.expansion) { withSignals += 1; if ((it.score || 0) >= 2) strong += 1; }
        await saveState(v.id, { intel: { at: Date.now(), expansion: !!it.expansion, score: it.score || 0, summary: it.summary || '', sources: (it.sources || []).slice(0, 5) } });
      }
    }
    if (asked) { await reload(); render(); scheduleSync(); }
    return { asked, withSignals, strong };
  }
  window.fillTodayIntel = fillTodayIntel;   // 後台、測試用

  /** 13:00～15:00（版本 550）。測試可以用 window.__quietHourNow 指定小時。 */
  const inQuietHours = () => {
    const h = Number.isFinite(window.__quietHourNow) ? window.__quietHourNow : new Date().getHours();
    return h >= 13 && h < 15;
  };
  function renderRemindBar() {
    renderVisitGoal();
    renderFeedBar();
    renderDepartBar();
    renderOppBar();
    renderPhoneBackBar();
    renderClosedBar();
    const bar = $('#remindBar');
    if (!bar) return;
    const items = remindItems();
    bar.hidden = !items.length;
    bar.textContent = '';
    /*
     * 版本 612（手感升級）：今天處理掉幾家——今天記過通話的（lastDate）或按了「完成」的（dueDoneOn），還排在清單上的不算。
     * 清單清空時原本整塊消失，改放一張收工海灘的小海報（feel.js clear）；只是顯示，不動誰排在今天。
     */
    const feelToday = todayISO();
    const feelLeft = new Set(items.map((x) => x.r.id));
    const feelDone = allViews().filter((v) => (v.lastDate === feelToday || v.dueDoneOn === feelToday) && !feelLeft.has(v.id)).length;
    const oldClear = $('#dayClear');
    if (oldClear) oldClear.remove();
    if (bar.hidden) {
      if (feelDone && window.Feel) {
        try {
          const own = mascotData();
          const scene = window.Feel.clear({ done: feelDone, today: feelToday, mascot: '', onFind: () => switchTab('sources') });
          bar.after(scene);
          if (own) mascotShownUrl(own).then((u) => { const art = scene.querySelector('.clear-art'); if (!u || !scene.isConnected) return; const im = el('img', { className: `clear-me${/^data:image\/jpeg/.test(own) ? ' is-photo' : ''}`, alt: '' }); im.src = u; art.append(im); }).catch(() => {});   // 吉祥物是他自己放的照片，只在他的裝置上
        } catch (e) { console.error('清空海報', e); }
      }
      return;
    }
    const dueCount = items.filter((x) => x.due).length;
    bar.classList.toggle('is-due', dueCount > 0);
    // 固定展開：以前可以收起來，使用次數顯示三天內展開／收合點了一百多次，等於每次都要先點開才看得到（版本 314 拿掉）
    const title = el('strong', { className: 'remind-title', textContent: dueCount ? `該回撥了（${dueCount}）` : `今天要打（${items.length}）` });
    const head = el('div', { className: 'remind-head' }, [title]);
    // 13:00～15:00 先做功課（版本 550）：2026/10/1～12/11 這段打了 141 通、一場都沒約到；15～18 點每 100 通約到 7 場
    if (inQuietHours()) head.append(el('span', { className: 'muted remind-quiet', textContent: '13～15 點先查本餘、整理名單，15 點再打' }));
    // 「開通知」按鈕版本 325 拿掉（一週用 1 次）；以前已經允許通知的裝置照樣會跳。
    // 「只看今天到期」版本 495 拿掉（10 月 7 次、11 月 0 次；這一條本來就只列今天的，存完會自動開下一家）
    bar.append(head);
    try { if (window.Feel) bar.append(window.Feel.road({ left: items.length, done: feelDone, today: feelToday })); } catch (e) { console.error('公路進度', e); }   // 版本 612

    const list = el('div', { className: 'remind-list' });
    items.forEach(({ r, kind, due, mates = [] }) => {
      const row = el('div', { className: `remind-row ${due ? 'is-due' : ''} ${kind === 'date' ? 'is-today' : ''}` });
      // 排在別天的回撥：「2026/10/05 10:30」塞不進那一欄、會壓到名字，改成兩行「10/5」「10:30」
      const time = el('b', { className: 'remind-time', textContent: kind === 'timed' ? remindTimeLabel(r.remindAt) : kind === 'watch' ? '新事件' : '今天' });
      if (kind === 'timed') time.dataset.at = String(r.remindAt);   // 版本 600：約的時間前 10 分鐘亮倒數時鐘、到了「就是現在」（effects.js clockTick）
      const hits = watchRowHits(r, mates);
      const openBtn = el('button', { className: 'remind-open', type: 'button', title: mates.length ? `同一組關係企業：${mates.map((m) => m.r.company).join('、')}` : '' }, [
        el('span', { className: 'remind-name' }, [document.createTextNode(r.company), mates.length ? el('span', { className: 'remind-mates', textContent: `＋${mates.length} 家關係企業` }) : '']),
        el('span', { className: `remind-meta${r.timeHint ? ' is-say' : ''}${hits.length ? ' is-hit' : ''}`, textContent: [r.timeHint ? `🗓 ${dShort(r.timeHint.from)} 你寫的「${r.timeHint.say}」` : '', hits.length ? `👁 ${hits[0]}${hits.length > 1 ? `（還有 ${hits.length - 1} 件）` : ''}` : '', r.remindNote, r.keyman].filter(Boolean).join('　') }),
      ]);
      openBtn.onclick = () => openDetail(r.id);
      const main = el('div', { className: 'remind-main' }, [openBtn]);
      const p = r.phones && r.phones[0];
      if (p) main.append(el('a', { className: 'remind-tel', href: `tel:${p.dial || p.digits}` }, [icon('phone'), document.createTextNode(p.display || p.digits)]));
      const actions = el('div', { className: 'remind-actions' });
      /*
       * 「完成」是把這一列處理掉，不是只取消那個鬧鐘。
       *
       * 原本只清掉 remindAt，但同一家的「下次聯絡日」常常就是今天——清掉之後它
       * 立刻以「今天要打」的身分又出現在同一條列上，使用者看到的就是「按掉又跳回來」。
       * 所以一併記下「今天處理過了」（dueDoneOn），當天就不再列。
       * 下次聯絡日本身不動：那是使用者自己排的計畫，卡片上照樣看得到。
       */
      const doneToday = async () => {
        const patchFor = (k, v) => ({ dueDoneOn: todayISO(), ...(k === 'timed' ? { remindAt: null, remindNote: '', remindSetAt: Date.now() } : {}) });
        try {
          await saveState(r.id, { ...patchFor(kind), ...watchSeenPatch(r) });   // 版本 572：盯時機的按完成＝這些事件看過了
          // 收在底下的關係企業一起完成，不然按掉一家下一家又跳出來
          for (const m of mates) await saveState(m.r.id, { ...patchFor(m.kind, m.r), ...watchSeenPatch(m.r) });   // 版本 710：關係企業的新事件也算看過
        } catch (err) {
          console.error('完成提醒失敗', err);
          toast(`存不進去：${err && err.message ? err.message : err}。請重新整理再試一次。`);
          return;
        }
        scheduleSync();
        render();
        toast(`「${r.company}」${mates.length ? `與 ${mates.length} 家關係企業` : ''}今天不再提醒`);
      };
      const done = el('button', { className: 'btn btn-tiny btn-done', type: 'button', textContent: '完成', title: mates.length ? '今天不再提醒這一組關係企業（下次聯絡日不變）' : '今天不再提醒這一家（下次聯絡日不變）' });
      done.onclick = doneToday;
      actions.append(done);
      if (kind === 'timed') {
        const later = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '延 15 分' });
        // 同樣在按下去的那一刻才算：從「現在」和「原訂時間」取晚的那個再加 15 分
        later.onclick = () => setReminder(r.id, Math.max(Date.now(), r.remindAt) + 15 * 60000, r.remindNote);
        actions.append(later);
      }
      row.append(time, main, actions);
      list.append(row);
    });
    bar.append(list);
    try { if (window.Effects && window.Effects.clockTick) window.Effects.clockTick(); } catch (e) { console.error('倒數時鐘', e); }   // 版本 600：一畫好就亮，不等 15 秒
  }
  /**
   * 「最近核准變更」那一列後面的一句話摘要：查到哪幾種變更、哪些欄位前後值。
   * 完整清單還是在下面的「變更登記」，這裡只求一眼看完。
   */
  function regChangeBrief(r) {
    const hist = r.regChanges || [];
    if (!hist.length) return '';
    // 每次一段「種類＋日期」，欄位前後值留給下面的變更登記那一列，這裡塞不下
    const bits = hist.slice(0, 3).map((c) => `${(c.kinds || []).map((k) => REG_KIND_LABEL[k]).join('、')} ${dateLabel(c.date)}`);
    const more = hist.length > bits.length ? `，另外還有 ${hist.length - bits.length} 次` : '';
    return `查到${bits.join('；')}${more}`;
  }

  /*
   * 卡片上的變更登記標記要帶日期。
   *
   * 只寫「增資」看不出是這禮拜還是三月的事——而且變更只要查到就一直留著，
   * 不會自己過期，沒有日期就等於把半年前的當成新的在打。
   * 標記很窄，所以今年的只寫月日，跨年才補年份：舊的絕不能看起來像新的。
   */
  const regKindDateLabel = (iso) => {
    const [y, m, d] = String(iso || '').split('-');
    if (!y) return '';
    return y === todayISO().slice(0, 4) ? `${+m}/${+d}` : `${y}/${+m}/${+d}`;
  };
  const chattelMoney = (yuan) => { const k = (Number(yuan) || 0) / 1000; return `${k > 0 && k < 1 ? k.toFixed(1) : Math.round(k).toLocaleString('en-US')} 仟`; };   // 版本 530：中租內部用仟元
  /** 滑過動保標記看到全部案件 */
  function chattelBrief(r) {
    return (r.chattel || []).map((c) => `${window.Chattel.lenderShort(c.lender.name)} ${window.Chattel.typeShort(c.type)} ${chattelMoney(c.amount)}，${c.start} → ${c.end}${c.days == null ? '' : c.days < 0 ? `（已過期 ${-c.days} 天，未註銷）` : `（還有 ${c.days} 天）`}`).join('\n');
  }
  function regBadgeText(r) {
    return r.regKinds
      .filter((k) => k !== 'none' && k !== 'unchecked')
      .map((k) => {
        const at = regKindDateLabel(r.regKindDate && r.regKindDate[k]);
        return at ? `${REG_KIND_LABEL[k]} ${at}` : REG_KIND_LABEL[k];
      })
      .join('、');
  }

  /** 詳細頁的「回撥提醒」區塊 */
  function reminderSection(r) {
    // 預設收起來，點標題才展開；已經設了提醒、或備註打到一半的就直接打開（畫面瘦身）
    const sec = el('details', { className: 'detail-section remind-section remind-fold' });
    sec.append(el('summary', {}, [el('h3', { textContent: '回撥提醒' })]));
    const now = Date.now();
    // 備註存進去之後，上面那行要立刻跟著變，不然看起來像沒生效
    let noteEcho = null;
    if (r.remindAt) {
      noteEcho = el('span', { textContent: r.remindNote ? `　${r.remindNote}` : '' });
      const cur = el('p', { className: `rule-verdict ${r.remindAt <= now ? 'is-fail' : 'is-ok'}` }, [
        el('strong', { textContent: `${r.remindAt <= now ? '該回撥了：' : '約 '}${whenLabel(r.remindAt)}${r.remindAt > now ? ' 回撥' : ''}` }),
        noteEcho,
      ]);
      const cancel = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '完成／取消提醒' });
      cancel.onclick = async () => {
        stopNote(); clearNoteDraft();     // 提醒沒了，備註也就沒有意義
        await setReminder(r.id, null); openDetail(r.id); toast('已取消提醒');
      };
      cur.append(document.createTextNode('　'), cancel);
      sec.append(cur);
    } else {
      sec.append(el('p', { className: 'muted', textContent: '客戶說晚點再打？按一下時間，名單頁最上面會提醒你。' }));
    }
    /*
     * 備註要自己活下來。
     *
     * 草稿存兩份（localStorage 與記憶體），理由跟通話紀錄的草稿一樣：localStorage
     * 失效的時候完全無聲，打到一半的字會在下一次重畫時消失。
     */
    const NOTE_DRAFT_KEY = `remind-note-draft:${r.id}`;
    const readNoteDraft = () => {
      try { const v = localStorage.getItem(NOTE_DRAFT_KEY); if (v !== null) return v; } catch (e) { /* 無痕模式 */ }
      return remindNoteDrafts.has(r.id) ? remindNoteDrafts.get(r.id) : null;
    };
    const writeNoteDraft = (v) => {
      remindNoteDrafts.set(r.id, v);
      try { localStorage.setItem(NOTE_DRAFT_KEY, v); } catch (e) { /* 無痕模式 */ }
    };
    const clearNoteDraft = () => {
      remindNoteDrafts.delete(r.id);
      try { localStorage.removeItem(NOTE_DRAFT_KEY); } catch (e) { /* 無痕模式 */ }
    };

    let savedNote = r.remindNote || '';
    const draft = readNoteDraft();
    const note = el('input', { type: 'text', className: 'remind-note', placeholder: '備註（例如：找財務長、老闆 3 點開完會）',
      value: draft === null ? savedNote : draft });
    const noteOk = el('span', { className: 'muted note-ok', hidden: true, textContent: '備註已更新' });
    const noteHint = el('p', { className: 'muted remind-note-hint', hidden: true });
    /*
     * 還沒設提醒的備註不寫進追蹤狀態：同步合併時沒有提醒的備註會被丟掉
     * （`if (!out.remindAt) delete out.remindNote`），寫了只是製造「別台看不到」。
     * 所以先留本機草稿，並且講明它還不是提醒。
     */
    const refreshNoteHint = () => {
      const pending = !r.remindAt && note.value.trim();
      noteHint.textContent = pending ? '備註先留著。按上面的時間設成提醒之後，備註才會一起存起來。' : '';
      noteHint.hidden = !pending;
    };
    let noteTimer = 0;
    const stopNote = () => { clearTimeout(noteTimer); noteTimer = 0; };
    const commitNote = async () => {
      stopNote();
      const v = note.value.trim();
      if (!r.remindAt) { writeNoteDraft(note.value); refreshNoteHint(); return; }
      if (v === savedNote) { clearNoteDraft(); return; }
      try {
        // 只動備註，不動提醒時間；remindSetAt 要跟著換，雲端合併才知道這邊比較新
        await saveState(r.id, { remindNote: v, remindSetAt: Date.now() });
      } catch (err) {
        console.error('備註存不進去', err);
        writeNoteDraft(note.value);           // 存不進去至少別讓字消失
        toast(`備註存不進去：${err && err.message ? err.message : err}。你打的字還留著。`);
        return;
      }
      savedNote = v;
      clearNoteDraft();
      if (noteEcho) noteEcho.textContent = v ? `　${v}` : '';
      noteOk.hidden = false;
      setTimeout(() => { noteOk.hidden = true; }, 2000);
      scheduleSync();
      render();                               // 名單頁的提醒列也要跟著換
    };
    remindNoteFlush.set(r.id, commitNote);
    note.addEventListener('input', () => {
      writeNoteDraft(note.value);             // 先落地，再慢慢寫進去
      refreshNoteHint();
      stopNote();
      noteTimer = setTimeout(() => { commitNote().catch((e) => console.error(e)); }, 600);
    });
    note.addEventListener('blur', () => { commitNote().catch((e) => console.error(e)); });
    refreshNoteHint();

    const quick = el('div', { className: 'card-actions' });
    const at = async (ts) => {
      stopNote();
      if (!(await setReminder(r.id, ts, note.value.trim()))) return;
      clearNoteDraft();                       // 已經寫進提醒裡了
      openDetail(r.id);
      toast(`已設提醒：${whenLabel(ts)} 回撥 ${r.company}`);
    };
    /*
     * 時間一律在「按下去的那一刻」才算，不是畫面畫出來的那一刻。
     *
     * 原本是 b.onclick = at(Date.now() + 60 分鐘)——那個時間戳在 render 時就定下來了。
     * 實際使用是：打開詳細頁、講電話、講完才按「1 小時後」，於是設進去的是「開頁面
     * 之後一小時」，早就過了；畫面照樣顯示「該回撥了」，看起來就是「調整一直失敗」。
     * 整點按鈕更明顯：清單是 render 當下過濾的，頁面開著放到 11 點之後，11:00 還在
     * 那裡可以按，按了就設進一個過去的時間。
     */
    [['30 分鐘後', 30], ['1 小時後', 60], ['2 小時後', 120]].forEach(([label, mins]) => {
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: label });
      b.onclick = () => at(Date.now() + mins * 60000);
      quick.append(b);
    });
    // 今天的整點。已經過了的不列；但頁面開著會放到過期，所以按下去時還要再確認一次
    const today = new Date();
    [9, 10, 11, 13, 14, 15, 16, 17].forEach((h) => {
      const ts = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, 0, 0, 0).getTime();
      if (ts <= Date.now()) return;
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: `${h}:00` });
      b.onclick = async () => {
        const now = Date.now();
        if (ts > now) { await at(ts); return; }
        // 已經過了：設進去只會變成「該回撥了」，等於白按。改設明天同一個時間並講明
        const d = new Date(ts + 24 * 3600 * 1000);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const got = window.Holidays ? window.Holidays.nextWorkday(iso) : { iso, moved: false };
        const [y, m, day] = got.iso.split('-').map(Number);
        const next = new Date(y, m - 1, day, h, 0, 0, 0).getTime();
        stopNote();
        if (!(await setReminder(r.id, next, note.value.trim()))) return;
        clearNoteDraft();
        openDetail(r.id);
        toast(`今天 ${h}:00 已經過了，改設 ${whenLabel(next)} 回撥`);
      };
      quick.append(b);
    });
    const custom = el('input', { type: 'datetime-local', className: 'remind-custom' });
    const customBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '自訂時間' });
    customBtn.onclick = async () => {
      const ts = custom.value ? new Date(custom.value).getTime() : NaN;
      if (!ts) { toast('請先選日期時間'); return; }
      // 選到已經過去的時間，設進去馬上就是「該回撥了」，跟沒設一樣——直接擋掉並講明
      if (ts <= Date.now()) { toast(`${whenLabel(ts)} 已經過了，請選一個之後的時間`); return; }
      /*
       * 撞到國定假日或週末就順延到下一個上班日，時間點（幾點幾分）照留。
       * 連假整串會一起跳過，因為是一天一天往後找的。
       */
      const d = new Date(ts);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const got = window.Holidays ? window.Holidays.nextWorkday(iso) : { iso, moved: false };
      if (!got.moved) { await at(ts); return; }
      const [y, m, day] = got.iso.split('-').map(Number);
      const moved = new Date(y, m - 1, day, d.getHours(), d.getMinutes(), 0, 0).getTime();
      await at(moved);
      toast(`${dateLabel(got.from)} 是${got.reason}，提醒順延到 ${whenLabel(moved)}`);
    };
    sec.append(el('div', { className: 'remind-note-row' }, [note, noteOk]), noteHint,
      quick, el('div', { className: 'card-actions' }, [custom, customBtn]));
    if (r.remindAt || readNoteDraft()) sec.open = true;
    return sec;
  }

  /** 使用者自己記的狀態會覆蓋 PDF 裡的原始值。 */
  // 每筆客戶最新的一則通話紀錄（依建立時間），跟著資料版本快取
  let lastLogKey = '';
  let lastLogMap = new Map();
  /** 這家最近連續未接幾次（從最新一則往回數，碰到不是未接的就停） */
  function missedStreak(recordId) {
    const logs = state.logs.filter((l) => l.recordId === recordId && l.kind !== 'visit' && l.kind !== 'note').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    let n = 0;
    for (const l of logs) { if (window.Normalize.normalizeOutcome(l.outcome) === 'noanswer') n += 1; else break; }
    return n;
  }
  function latestLog(recordId) {
    const key = String(dataVersion);
    if (lastLogKey !== key) {
      lastLogKey = key;
      lastLogMap = new Map();
      state.logs.forEach((l) => {
        const seen = lastLogMap.get(l.recordId);
        if (!seen || (l.createdAt || 0) > (seen.createdAt || 0)) lastLogMap.set(l.recordId, l);
      });
    }
    return lastLogMap.get(recordId) || null;
  }

  function view(record) {
    const mine = state.userStates.get(record.id);
    // 狀態（結果、最近聯絡日）跟通話紀錄是分開存的；狀態若在同步時弄丟了，
    // 紀錄本身通常還在，就從最新一則紀錄把結果與最近聯絡日補回來。
    const lastLog = latestLog(record.id);
    const edits = (mine && mine.edits) || null;
    const base = edits ? { ...record, ...edits } : { ...record };
    // 缺欄位的舊資料（手改過的備份檔、很早期匯入的）補成空的（版本 611）：少了這幾欄，下面排序、搜尋會丟錯，整頁名單空白
    if (typeof base.company !== 'string') base.company = String(base.company == null ? '' : base.company);
    if (!Array.isArray(base.aliases)) base.aliases = [];
    if (!Array.isArray(base.phones)) base.phones = [];
    // 檔案裡「下次聯絡日」跟「最近聯絡日」填同一天，是使用者的習慣寫法，
    // 意思是那次沒有約下一次；照字面收會讓 19 筆沒約的客戶掛著逾期好幾個月。
    // 只套在檔案帶進來的值，使用者自己在網站上記的下次聯絡日照原樣。
    const fileNext = base.nextDate && base.nextDate === base.lastDate ? null : base.nextDate;
    /*
     * 在網站上記過這家的通話之後，檔案帶進來的下次聯絡日就不再算數。
     *
     * 每日新名單匯進來時下次聯絡日＝今天；使用者打完記了通話、沒約下次（或約了別天），
     * 狀態的 nextDate 是 null，原本會退回檔案的「今天」，那家就一直掛在「今天要打」
     * （使用者：「只要我在訪談紀錄有新增今天的對話內容後，就依照我的下次聯絡日去做更動，
     * 不要再跳回今日提醒了」）。有通話紀錄、或狀態記過最近聯絡日，就只看使用者自己記的。
     */
    const talked = !!(lastLog || (mine && mine.lastDate));
    /*
     * 名單新增日期：檔案沒填的，用進名單那天補（每日新名單看檔名的日期，其他看匯入時間）。
     * 使用者：「今天加進來的名單，為什麼沒有出現在今天新增的選項內」——每日新名單的 CSV
     * 以前這欄空著，篩選一律算「未填」。
     */
    const fromSource = (String(base.source || '').match(/^每日新名單-(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
    const fromImport = base.importedAt > 1e12 ? (() => { const d = new Date(base.importedAt); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })() : '';
    const out = {
      ...base,
      addedDate: base.addedDate || fromSource || fromImport || null,
      nextDate: (mine && mine.nextDate) || (talked || (mine && mine.watch && mine.watch.since) ? null : fileNext),   // 版本 572：盯時機的不照檔案帶的日期排，等新事件
      lastDate: (mine && mine.lastDate) || (lastLog && lastLog.kind !== 'note' && lastLog.date) || base.lastDate,
      // 洽談狀態每次都從訪談內容重新判讀，不用匯入時存下來的那份：
      // 判讀規則會改（例如「最上面沒日期＝未撥打」），改了要對已經在名單上的
      // 客戶也生效，不能只對之後匯入的有效。使用者自己記的結果照樣優先。
      outcome: window.Normalize.normalizeOutcome((mine && mine.outcome) || (lastLog && lastLog.kind !== 'note' && lastLog.outcome) || window.Normalize.guessOutcome(base.notesRaw || '')),
      starred: !!(mine && mine.starred),
      chance: (mine && mine.chance) || '',
      chanceAt: (mine && mine.chanceAt) || 0,
      intel: (mine && mine.intel) || null,   // 後台用網路查到的擴張訊號（版本 322）
      web: (mine && mine.web) || null,   // 新名單上網查到在做什麼（版本 496）
      hiring: (mine && mine.hiring) || hiringFromNotes(record),   // 104 徵才（版本 387：Mac 查的 { count, at }；版本 410：每週池揉進來的從備註讀）
      regStatus: (mine && mine.regStatus) || '',   // 商工登記的登記現況（版本 323）
      closedAck: (mine && mine.closedAck) || '',   // 登記現況提醒按過「知道了」時的登記現況（版本 566）
      edited: !!edits,
      group: groupMap().get(record.id) || '',
    };
    // 電話與地址改過就要先重新解析，再去算衍生欄位。
    // 順序不能反過來：服務區域是從地址拆出來的縣市與行政區算的，先算就會拿到
    // 編輯前的舊縣市，改了地址之後篩選與卡片標記都不會跟著動。
    // 電話每次都從原文重新拆：拆法改了（例如備註各歸各的）舊資料才會跟著更新，
    // 不用等重新匯入；名單檔存的 phones 只當原文空白時的備援
    if (String(base.phoneRaw || '').trim()) out.phones = window.Normalize.extractPhones(base.phoneRaw);
    else if (edits && edits.phoneRaw !== undefined) out.phones = [];
    // 登記地址／實際地址：舊資料一格裡寫「104登記：… / 公司登記：…」的在這裡拆開；
    // 實際地址空著就用登記地址。縣市、行政區看實際地址。
    {
      const split = window.Normalize.splitAddress(base.address);
      out.addressRegistered = split.registered;
      out.addressActual = String(base.addressActual || '').trim() || split.actual;
      if (edits && edits.address !== undefined) out.addressRegistered = String(edits.address || '').trim();
      if (edits && edits.addressActual !== undefined) out.addressActual = String(edits.addressActual || '').trim();
      if (!out.addressActual) out.addressActual = out.addressRegistered;
      out.address = out.addressRegistered;
      Object.assign(out, window.Normalize.parseAddressAny(out.addressActual, out.addressRegistered));
    }

    out.scale = capitalScale(out);
    out.territory = territory(out);
    out.relations = window.Normalize.detectRelations(out.notesRaw);
    out.relationKinds = window.Normalize.relationKinds(out.relations);
    // 往來情形看的是「最新一次談話」，在網站上記的通話也算：打完電話聽到
    // 對方說已經解約，這筆就該立刻歸到沒有往來，不用等下次匯入檔案。
    // 關係企業的訪談互通：同組其他家的通話與訪談內容一起看
    const bundle = notesBundle({ ...record, notesRaw: out.notesRaw });
    const allNotes = bundle.text;
    out.dealing = window.Normalize.detectDealing(allNotes);
    out.dealingKind = out.dealing.kind;
    /*
     * 有沒有實際拜訪過：跟往來情形一樣，網站上記的通話也算。
     *
     * 以前用「記錄這次拜訪」表單存的紀錄是明講的（kind='visit'，表單已拿掉、舊紀錄還在），先看它；沒有才回頭從字面猜。
     * 字面判讀會漏（寫「到廠看了設備」就抓不到），明講的不該再被猜錯。
     */
    const visitLog = bundle.logs.find((l) => l.kind === 'visit');
    out.visit = visitLog
      ? { visited: true, date: visitLog.date || null, snippet: '', logged: true, company: visitLog.company || '' }
      : window.Normalize.detectVisit(allNotes);
    out.visitKind = out.visit.visited ? 'yes' : 'no';
    /*
     * KEYMAN：使用者自己改過的最優先；訪談裡明講「KEYMAN 是 X」次之（比名單檔新）；
     * 再來是名單檔原本的值；都沒有就用訪談稱謂判讀；還是沒有就填負責人。
     */
    {
      const edited = edits && edits.keyman !== undefined ? String(edits.keyman || '').trim() : null;
      const found = window.Normalize.detectKeyman(allNotes);
      // 名單檔帶進來只有數字的（年份、統編、日期）不是人名，當成沒填（版本 711）；原始資料沒動
      const fileValue = window.Normalize.numberOnlyName(record.keyman) ? '' : String(record.keyman || '').trim();
      if (edited !== null && edited) { out.keyman = edited; out.keymanFrom = 'edit'; }
      else if (found.name && found.reason === '訪談明講') { out.keyman = found.name; out.keymanFrom = 'notes'; }
      else if (fileValue) { out.keyman = fileValue; out.keymanFrom = 'file'; }
      else if (found.name) { out.keyman = found.name; out.keymanFrom = 'notes'; }
      else if (out.owner) { out.keyman = out.owner; out.keymanFrom = 'owner'; }
      else { out.keyman = ''; out.keymanFrom = ''; }
      out.keymanInfo = found;
    }
    /*
     * 行業別照紀錄判讀（版本 693；使用者 2026/12/27：「有些主力名單的行業別填錯，請跟據我的紀錄裡有提到的行業為判斷基準，
     * 判斷不出來的就先暫以現有的，之後我紀錄有填寫系統都要自動判斷出來」）。跟 KEYMAN 同一套、不另外存：
     * 自己在「編輯」改過的永遠優先 → 這家自己的紀錄寫到做什麼（Normalize.detectIndustry，照他的原話）→ 名單原本的值。
     * 紀錄讀到的跟原本的是同一行（「食品業月子餐」對「月子餐」）就留原本的。關係企業的紀錄不拿來讀（那是別家公司）。
     * 只換主力名單上這一格（卡片、詳細頁、搜尋、產業別篩選、匯出）；每日新名單與名單池的行業看的是稅籍行業代號，沒動。
     */
    {
      const edited = edits && edits.industry !== undefined ? String(edits.industry || '').trim() : '';
      const fileValue = String(record.industry || '').trim();
      const own = [...bundle.logs.filter((l) => !l.company && l.text && l.kind !== 'visit').map((l) => ({ date: l.date || '', text: l.text })),
        ...window.Normalize.parseNotes(out.notesRaw || '').map((e) => ({ date: e.date || '', text: e.text || '' }))];
      const found = edited ? { industry: '', snippet: '', date: '' } : window.Normalize.detectIndustry(own);
      out.industryFile = fileValue;
      out.industryInfo = found;
      if (edited) { out.industry = edited; out.industryFrom = 'edit'; }
      else if (found.industry && !(fileValue && window.Normalize.sameIndustry(fileValue, found.industry))) { out.industry = found.industry; out.industryFrom = 'notes'; }
      else if (edits && edits.industry !== undefined) { out.industry = ''; out.industryFrom = ''; }   // 自己清掉的、紀錄也沒寫：照舊空著
      else { out.industry = fileValue; out.industryFrom = fileValue ? 'file' : ''; }
    }
    // 有沒有統編：欄位裡有數字就算有（編輯過的以編輯後為準）
    out.taxKind = /\d/.test(String(out.taxId || '')) ? 'yes' : 'no';
    out.phoneKind = (out.phones && out.phones.length) ? 'yes' : 'no';
    /*
     * 變更登記：歷次查到的異動，新到舊。
     *
     * 以前只留最後一次，9/16 查到增資、10/8 查到變更地址，增資那件事就被蓋掉了——
     * 篩「增資」撈不到這家，詳細頁也看不出他增過資。現在整串留著。
     * regChange 仍然是最近那一次，給舊版與只要看一眼的地方用。
     */
    out.regChanges = window.DriveSync.regHistoryOf(mine);
    out.regChange = out.regChanges[0] || null;
    out.regAt = (mine && mine.regAt) || 0;
    out.regError = (mine && mine.regError) || '';
    // 歸屬分公司：依規範用「公司登記地址」對劃分表；卡片標示與篩選都用這個
    {
      const reg = window.Normalize.parseAddress(out.addressRegistered);
      const b = window.Rules && window.Rules.branchOf ? window.Rules.branchOf(reg.city, reg.district) : { kind: '', label: '' };
      out.branch = b;
      out.branchKey = b.kind === 'branch' ? `${b.branches[0]}分公司`
        : b.kind === 'common' ? `${b.branches.join('／')}共同區`
        : b.kind === 'shared' ? '全公司共同區域'
        : (reg.city ? '不在劃分表上' : '無登記地址');
    }
    /*
     * 動產擔保（同業）：拿統編對新北市動保清冊（chattel.js 載好的資料）。
     * 使用者要的是「打電話前就知道對方的金主和換約時機」：卡片標「新鑫 11/12 到期」，
     * 詳細頁列全部案件，篩選可以撈 3 個月內到期的。清冊沒載好或不是新北市登記的就是空的。
     */
    out.chattel = (window.Chattel && window.Chattel.casesOf) ? window.Chattel.casesOf(out.taxId) : [];
    out.chattelNext = out.chattel.find((c) => c.days != null && c.days >= 0) || null;
    // 剛登記工廠（經濟部生產中工廠清冊，最近 6 個月）：在擴廠、買設備
    {
      const fac = window.Factory && window.Factory.lookup ? window.Factory.lookup(out.taxId) : null;
      out.newFactory = fac && fac.regMonths != null && fac.regMonths < 6 ? fac : null;
      // 剛買廠房（版本 486；使用者 12/05 看了主力名單裡有 4 家買過廠房：「請加進來」）：不管買在上次聯絡之前或之後都標，只提醒、不改狀態
      const fb = fac || (window.Factory && window.Factory.lookupName ? window.Factory.lookupName(out.company) : null);
      out.bought = fb && fb.bought ? fb.bought : null;
    }
    // 剛得標（政府電子採購網決標公告，最近 6 個月）：要付履約保證金、墊款（版本 378）
    {
      const aw = window.Pcc && window.Pcc.lookup ? window.Pcc.lookup(out.taxId) : null;
      out.newAward = aw && aw.regMonths != null && aw.regMonths < 6 ? aw : null;
    }
    // 公開名單上看到的動靜（版本 461）：補助、新商辦／新廠、登記工廠、登記進出口、徵才擴編——oppOf 拿來標「📈 有新變化」
    out.pubEvents = pubEventsOf(out.taxId);
    // 排除訊號（版本 481）：拒絕往來廠商、欠薪——名單上的客戶只標警示，不改狀態
    out.risk = window.Exclusion ? window.Exclusion.labelsOf(out.taxId) : [];
    out.riskTitle = out.risk.length ? window.Exclusion.titleOf(out.taxId) : '';
    // 版本 536：歐噴的全國欠薪、重大欠稅、破產／清算、金管會裁罰也標
    if (window.OpenFun) { const more = window.OpenFun.labelsOf(out.taxId).filter((x) => /^⚠ /.test(x)); if (more.length) { out.risk = out.risk.concat(more); out.riskTitle = [out.riskTitle, more.map((x) => x.slice(2)).join('、')].filter(Boolean).join('；'); } }
    // 版本 562：工程款訴訟（司法院裁判書，用公司全名對）——當原告＝有工程款卡在別人那裡、當被告＝被人討工程款；只標出來給使用者參考（版本 564：加貨款、承攬報酬、告公家或上市櫃、常被告）
    out.suits = window.Lawsuit ? window.Lawsuit.labelsOf(out.company) : [];
    // 版本 563（使用者 12/17「全部都做」）：得標變多（今年得標是前兩年平均的 2 倍以上）、營造廠可能升等（增資跨過甲等／乙等門檻）；一樣只標出來給使用者參考
    out.refs = [...(window.Pcc && window.Pcc.surgeLabelsOf ? window.Pcc.surgeLabelsOf(out.taxId) : []), ...(window.OpenFun && window.OpenFun.gradeLabelsOf ? window.OpenFun.gradeLabelsOf(out.taxId, out.company) : [])];
    out.chattelKinds = out.chattel.length
      ? ['has', out.chattelNext && out.chattelNext.days <= 92 ? 'm3' : '', out.chattelNext && out.chattelNext.days <= 366 ? 'm12' : ''].filter(Boolean)
      : ['none'];
    out.remindAt = (mine && mine.remindAt) || 0;
    // 提醒列上按過「完成」的那一天，當天就不再列出來（見 remindItems）
    out.dueDoneOn = (mine && mine.dueDoneOn) || '';
    // 固定日期：使用者講明「這天一定要打」，照上限重排、挪到下個上班日、移到下週都不動它（關係企業整組看同一個日期，見 linkGroupDates，版本 756）
    out.pinDate = !!(mine && mine.pinDate && out.nextDate);
    // 冷名單：連續未接太多次自動移出每日名單（哪天移的）；打通一次就清掉
    out.cold = (mine && mine.cold) || '';
    out.remindNote = (mine && mine.remindNote) || '';
    // 成交日（版本 475）：詳細頁「往來情形」自己填；3 個月後提醒回訪、請客戶介紹（oppOf 的 referral）
    out.dealWon = (mine && mine.dealWon) || '';
    out.dealAmt = Number(mine && mine.dealAmt) || 0;   // 成交金額（仟元），可不填
    // 之前成交過的日期（版本 725）：同一家又成交一筆時，上一筆的日期收在這裡，覆盤照樣算得到
    out.dealPast = (mine && Array.isArray(mine.dealPast)) ? mine.dealPast : [];
    // 從找名單合併頁加入時勾著的籤（版本 533）：{ date, chips }
    out.addChips = (mine && mine.addChips && Array.isArray(mine.addChips.chips)) ? mine.addChips : null;
    // 從找名單加入時，這家是因為哪一類被挑進來的（版本 547）：{ date, layer, layers, line }
    out.pickWhy = (mine && mine.pickWhy && mine.pickWhy.line) ? mine.pickWhy : null;
    // 自己加入時打的那一句「為什麼挑這家」（版本 764）：{ date, text, at }
    out.myWhy = (mine && mine.myWhy && mine.myWhy.text) ? mine.myWhy : null;
    // 營業額（萬，版本 479）：電話上問到的，詳細頁「往來情形」自己填；摘要檔拿來比對哪些公開線索最準
    out.revenueWan = Number(mine && mine.revenueWan) || 0;
    // 紀錄讀到的營業額不對、被他清掉的那個數字（仟元，版本 692）：同一個數字不再自動帶；紀錄之後寫了別的數字才會再帶
    out.revenueSkip = Number(mine && mine.revenueSkip) || 0;
    // 紀錄講到的時間點自動排的回撥日（版本 693）：{ due 排到哪天, say 原話, from 哪天的紀錄, kind, prev: { next, pin } }。下次聯絡日還是它排的那天才算數——自己改了日期就照自己的
    out.timeHint = (mine && mine.timeHint && mine.timeHint.say && mine.timeHint.due && mine.timeHint.due === out.nextDate) ? mine.timeHint : null;
    // 自動讀錯、被他按「不對」的（版本 693）：{ 哪一格: '紀錄日期|讀到的' }，同一則同一個結果不再帶
    out.readSkip = (mine && mine.readSkip && typeof mine.readSkip === 'object') ? mine.readSkip : null;
    /*
     * 怎麼來的、誰介紹的、長期追蹤（版本 496；使用者 12/06 看了今年成交多半是轉介紹、追很久等到時機的：「做看看」）。
     * channel：詳細頁自己選的來源；沒選的話，有介紹人算轉介紹、系統挑的名單算系統名單，其他留空（見 channelOf）。
     * referredBy：轉介紹新增時記下介紹的那家 { id, company }。
     * longTrack：沒成的原因 { reason, since }，到期照下次聯絡日排回來（一天最多 LONG_CAP 家）。
     */
    out.channelSet = (mine && CHANNEL_LABEL[mine.channel]) ? mine.channel : '';
    out.referredBy = (mine && mine.referredBy && mine.referredBy.company) ? mine.referredBy : null;
    out.longTrack = (mine && mine.longTrack && LONG_REASONS[mine.longTrack.reason]) ? mine.longTrack : null;
    out.channel = channelOf(out);
    // 盯時機（版本 572）：{ since, known: [看過的事件] }；有新事件才列進今天要打（watchHitsOf）
    out.watch = (mine && mine.watch && mine.watch.since) ? mine.watch : null;
    // 董監事裡的外國／境外法人（g0v 董監事名單；見 Registry.corpHolders、refreshCorps）
    out.foreignCorps = (mine && mine.corps && mine.corps.foreign) || [];
    out.havenCorps = (mine && mine.corps && mine.corps.haven) || [];
    out.corpsAt = (mine && mine.corps && mine.corps.at) || 0;
    out.corpsPh = !!(mine && mine.corps && mine.corps.ph);   // 版本 719：母公司真的查完了（見 parentDue）
    // 版本 663：有營造牌（所營事業有綜合營造業）——每月查好的那份，或這家自己查董監事時看到的；只標出來，不改狀態、排序、下次聯絡日
    out.corpsBd = mine && mine.corps && mine.corps.bd != null ? Number(mine.corps.bd) : null;
    out.builder = out.corpsBd === 1 || builderTax(out.taxId);
    // 版本 565：自己從找名單加入的公司，母公司是上市櫃／成立 12 年以上的提醒 { kind: 'listed'｜'old', name, year }
    out.parentHint = (mine && mine.corps && mine.corps.parent && /^(listed|old)$/.test(String(mine.corps.parent.kind || ''))) ? mine.corps.parent : null;
    // 電話是從 Google 地圖找來的話，詳細頁要標明來源
    out.phoneSource = (mine && mine.phoneSource) || null;
    out.mobileSource = (mine && mine.mobileSource) || null;   // 公開資料加進來的手機（版本 363）
    /*
     * 篩選要撈得到每一次查到的變更：9/16 增資、10/8 變更地址，兩個籤都該有這家。
     * regKindDate 記每一種最近那次的日期，卡片標記才寫得出「增資 9/16」。
     */
    {
      const kinds = [];
      const dates = {};
      out.regChanges.forEach((c) => (c.kinds || []).forEach((k) => {
        if (!kinds.includes(k)) kinds.push(k);
        if (!dates[k]) dates[k] = c.date;   // regChanges 已經是新到舊，第一個就是最近的
      }));
      out.regKindDate = dates;
      out.regKinds = kinds.length
        ? REG_KIND_ORDER.filter((k) => kinds.includes(k))
        : (out.regAt && !out.regError ? ['none'] : ['unchecked']);
    }
    /*
     * 禁止推廣獨立於 outcome。
     *
     * outcome 會被之後記的通話紀錄覆蓋，隨便記一通「已聯絡」就會把禁止推廣洗掉，
     * 那位客戶就悄悄回到待打名單裡。所以以訪談內容為準，再把使用者自己選的
     * 「禁止推廣」也算進來——兩邊任一成立就是禁打，只能加不能減。
     */
    out.blockedInfo = window.Normalize.detectBlocked(out.notesRaw);
    out.blocked = out.blockedInfo.blocked || out.outcome === 'blocked';
    // 禁止推廣的原因與日期：最近一則標禁止推廣的通話紀錄（個資法：不要打的名單要留得住為什麼、什麼時候）
    if (out.blocked) {
      const bl = state.logs.filter((l) => l.recordId === record.id && window.Normalize.normalizeOutcome(l.outcome) === 'blocked').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
      out.blockedAt = (bl && bl.date) || '';
      out.blockedReason = (bl && bl.text) || out.blockedInfo.snippet || '';
    }
    return out;
  }

  /*
   * 刪掉單一筆客戶。
   *
   * 原本只能用「管理已匯入名單」整份刪掉，但實際上會遇到的是單筆要移除：
   * 公司倒了、統編重複、或是明確表示不要再打的。為了一筆而整份重匯不合理。
   *
   * 提示裡把會一起消失的東西講清楚（通話紀錄、編輯內容），因為這個動作救不回來。
   */
  /** 同一家公司：有統編就比統編，沒有就比公司名稱（去掉空白）。 */
  function sameCompany(a, b) {
    const tax = (x) => String(x.taxId || '').replace(/\D/g, '');
    if (tax(a) && tax(b)) return tax(a) === tax(b);
    const name = (x) => String(x.company || '').replace(/\s/g, '');
    return !!name(a) && name(a) === name(b);
  }

  /*
   * 把「以前自己刪掉的公司」從要匯入的名單裡剔除。
   *
   * 使用者的名單是一份一份拿到的，同一家公司會在好幾份裡重複出現。
   * 刪掉一次之後，下一份名單又把它帶回來，等於每個月都要重刪一次。
   *
   * 刪除時已經記下公司本身的墓碑（統編＋公司名，見 store.deleteRecord），
   * 這裡拿來比對：只要中一個鍵就是同一家，直接不匯入。
   *
   * 只用在整份匯入的路徑。手動一筆一筆新增不走這裡——那是使用者明講要這家，
   * 擋下來只會讓人覺得網站壞了（那邊反而會把墓碑清掉）。
   */
  /*
   * 在「記公司墓碑」這版之前刪掉的，只留下 id 墓碑，而 id 是雜湊，反推不出公司名。
   * 但可以正推：id = makeId(來源檔名, 公司名, 統編)，公司名和統編就在眼前這一列上，
   * 來源檔名則是使用者手上有過的那幾份。全部算一次，對得上舊墓碑就是同一家。
   * 使用者不必為了新功能把早上刪掉的那些重刪一次。
   *
   * 統編有兩種可能：舊名單有、新名單沒有（或相反），所以帶統編和不帶各算一次。
   */
  function deletedBeforeChecker(all) {
    const oldIds = all.records || {};
    const knownSources = [...new Set([
      ...state.records.map((r) => r.source),
      ...Object.keys(all.sources || {}),
    ])].filter(Boolean);
    if (!Object.keys(oldIds).length || !knownSources.length) return null;
    return (r) => {
      const tax = String(r.taxId || '').replace(/\D/g, '');
      return knownSources.some((src) => (
        oldIds[window.Normalize.makeId(src, r.company, tax)] !== undefined
        || (tax && oldIds[window.Normalize.makeId(src, r.company, '')] !== undefined)
      ));
    };
  }

  async function dropDeletedCompanies(records) {
    let all = { companies: {}, records: {}, sources: {} };
    try { all = await window.Store.getTombstones(); } catch (e) { return { keep: records, dropped: [] }; }
    const tombs = all.companies || {};
    const checkOld = deletedBeforeChecker(all);
    const deletedBefore = (r) => !!checkOld && checkOld(r);

    if (!Object.keys(tombs).length && !checkOld) return { keep: records, dropped: [] };
    const keep = [];
    const dropped = [];
    const upgrade = [];
    records.forEach((r) => {
      const keys = window.Normalize.companyKeys(r);
      // 收回過就不再擋，連舊的 id 墓碑也不算——那正是使用者說「這家我還是要」的意思
      if (keys.some((k) => tombs[k] && tombs[k].lifted)) { keep.push(r); return; }
      if (keys.some((k) => tombs[k] !== undefined)) { dropped.push(r); return; }
      // 舊墓碑對上了就順手補一張公司墓碑：下次不用再重算，也才列得進「管理已排除的公司」
      if (deletedBefore(r)) { dropped.push(r); upgrade.push(r); return; }
      keep.push(r);
    });
    if (upgrade.length) {
      const rows = [];
      upgrade.forEach((r) => {
        window.Normalize.companyKeys(r).forEach((key) => rows.push({ key, company: r.company, taxId: r.taxId || '' }));
      });
      try { await window.Store.addCompanyTombstones(rows); } catch (e) { /* 補不上不影響這次剔除 */ }
    }
    return { keep, dropped };
  }

  /** 「排除了 3 筆你先前刪掉的公司（甲、乙…）」——一定要講，不然又變成無聲失效。 */
  function droppedNote(dropped) {
    if (!dropped.length) return '';
    const names = dropped.slice(0, 3).map((r) => r.company).join('、');
    return `，排除 ${dropped.length} 筆你先前刪掉的公司（${names}${dropped.length > 3 ? '…' : ''}）`;
  }

  /*
   * 使用者明確要這家公司：收回排除，不然下次匯入又被自己的墓碑擋住。
   *
   * 舊版刪掉的只有 id 墓碑，沒有公司墓碑可以收回——但匯入時那張舊墓碑一樣擋得住，
   * 所以對得上舊墓碑的也要留下「已收回」標記，否則手動加回來的公司下次匯入又消失。
   */
  async function unDropCompanies(records) {
    let all;
    try { all = await window.Store.getTombstones(); } catch (e) { return; }
    const tombs = all.companies || {};
    const checkOld = deletedBeforeChecker(all);
    for (const r of records) {
      const keys = window.Normalize.companyKeys(r);
      if (!keys.length) continue;
      const known = keys.some((k) => tombs[k] !== undefined);
      if (!known && !(checkOld && checkOld(r))) continue;
      try {
        await window.Store.liftCompanyTombstones(keys, { company: r.company, taxId: r.taxId || '' }, { force: true });
      } catch (e) { /* 不影響新增 */ }
    }
  }

  const NO_PHONE_PICK = '找不到電話，先收起來（之後查到電話會提醒你）';
  // 版本 346：「其他原因」改成「總機不轉接」——使用者說會選其他的都是總機不幫忙轉給老闆；key 不改，舊資料照舊
  const DELETE_REASONS = [['target', '不是目標（行業、規模不對）'], ['customer', '已是客戶／跟中租有往來'], ['other', '總機不轉接給老闆，刪掉']];
  const REASON_BADGE = { target: '不是目標', customer: '已是客戶', other: '總機不轉接', own: '自己寫' };
  /*
   * 自己寫的刪除原因（版本 505，使用者 2026/12/07「刪除的這欄多一個讓我自己填刪除原因」）：
   * 記成 reason 'own'＋note（原文，最多 80 字），跟著墓碑同步、進摘要檔給覆盤看。
   * 不算「不是目標」：不餵行業、不讓來源排後面，也不拿去做任何自動規則。
   */
  /*
   * 不是目標：一步刪掉（版本 447；11 月刪除 238 次裡 167 次選「不是目標」，每次都是「刪除這筆」→ 選原因兩步）。
   * 只給「還沒動過」的單一家用：沒通話紀錄、沒連結同老闆的公司、名單裡沒有同一家的重複、沒改過欄位——
   * 這種刪掉沒有東西會跟著消失，不用再確認一次；有的照舊走「刪除這筆」看清楚再選。
   */
  function notTargetBtn(r) {
    const members = groupMembers(r);
    const twins = state.records.filter((x) => x.id !== r.id && sameCompany(x, r));
    const hasLogs = state.logs.some((l) => l.recordId === r.id);
    if (members.length || twins.length || hasLogs || r.edited || r.blocked) return '';
    const btn = el('button', { className: 'btn btn-tiny danger-text not-target', type: 'button', textContent: '不是目標', title: '行業、規模不對：直接刪掉（這種行業刪過兩次，之後不再挑），接著開今天要打的下一家' });
    btn.onclick = async () => {
      btn.disabled = true;
      const spot = dueSpot(r.id);
      const why = { noPhone: false, reason: 'target', src: freshOrigin(r) || '', industry: String(r.industry || '').slice(0, 40) };
      try {
        await window.Store.deleteRecord(r.id, why);
        if ((await window.Store.allRecords()).some((x) => x.id === r.id)) throw new Error('刪掉了但還讀得到');
      } catch (err) {
        console.error('刪除客戶失敗', err);
        btn.disabled = false;
        toast(`刪不掉：${err && err.message ? err.message : err}。請重新整理再試一次。`);
        return;
      }
      await reload();
      closeOverlays();
      render();
      toast(`已刪除「${r.company}」（不是目標）`);
      openNextDue(spot, r.id);
      scheduleSync();
    };
    return btn;
  }
  function deleteBtn(r) {
    const btn = el('button', { className: 'btn btn-tiny danger', type: 'button', textContent: '刪除這筆' });
    btn.onclick = async () => {
      /*
       * 連結在一起的關係企業一起刪。
       *
       * 使用者的要求很直接：「刪除有關聯企業的客戶時，請將全部跟他有連結在一起的公司
       * 都刪除」。合理——會連起來就是因為那是同一個老闆、同一個案子，判斷不打了是整組
       * 一起不打；留下半組在名單上只會每天看到它、又不知道為什麼只剩這幾家。
       *
       * 同一家公司在別份名單裡的重複（twins）也要一起收掉，而且是整組每一家各自的
       * 重複都要，不然刪完還會有漏網的跑回來。
       */
      const members = groupMembers(r);
      const core = [r, ...members];
      const coreIds = new Set(core.map((x) => x.id));
      const twins = state.records.filter((x) => !coreIds.has(x.id) && core.some((c) => sameCompany(x, c)));
      const all = [...core.map((x) => x.id), ...twins.map((x) => x.id)];

      const logCount = state.logs.filter((l) => all.includes(l.recordId)).length;
      const extra = [
        logCount ? `${logCount} 則通話紀錄` : '',
        core.some((x) => x.edited) ? '你改過的欄位內容' : '',
      ].filter(Boolean).join('、');
      // 要刪掉哪幾家一定要講名字：一次刪好幾筆，看不到名單就等於閉著眼睛按
      const names = members.length
        ? `\n同老闆連結在一起的 ${members.length} 家也會一起刪掉：\n${members.map((m) => `・${m.company}`).join('\n')}\n`
        : '';
      const dupNote = twins.length
        ? `\n另外名單裡還有 ${twins.length} 筆同一家公司（來源：${[...new Set(twins.map((x) => x.source))].join('、')}），一起刪掉。\n`
        : '';
      const msg = `確定要從名單刪掉「${r.company}」嗎？\n`
        + names + dupNote
        + (extra ? `\n連同${extra}會一起刪掉。\n` : '')
        + `\n總共 ${all.length} 筆。這個動作救不回來，其他裝置同步後也會一起消失。`
        + '\n（之後重新匯入同一份 PDF 的話，這些會再出現）';
      /*
       * 沒電話的分兩種刪法（使用者：「我刪除的電話中目前有些是在公開資訊上找不到電話的，但可能未來會找的到」）：
       * 「找不到電話」記在排除名單上，之後出進口、健保、電子發票、新設工廠的公開資料查到電話會提醒；「不要了」照舊。
       */
      /*
       * 刪的時候記一個原因（版本 326；使用者看了「一週刪掉約 46 筆、存紀錄 27 筆，刪的原因沒留下來」→「1 做」）：
       * 還是一下點擊（取代原本的「刪掉」確認鈕），原因連同這家是哪一份名單來的記在排除名單的墓碑上。
       * 「不是目標」太多的來源，挑新名單時排後面（demotedOrigins，是排序不是門檻）；「找不到電話」照舊會在查到電話時提醒。
       */
      const noPhoneOk = core.every((x) => !(x.phones && x.phones.length));
      const pick = await askPick(msg, [...(noPhoneOk ? [NO_PHONE_PICK] : []), ...DELETE_REASONS.map(([, t]) => t)],
        { freeText: '照這個原因刪掉', placeholder: '或自己寫原因（例如：老闆說今年不缺錢）' });
      if (!pick) return;
      const spot = dueSpot(r.id);   // 版本 447：刪完開今天要打的下一家
      const ownNote = typeof pick === 'object' ? String(pick.text).slice(0, 80) : '';
      const noPhone = pick === NO_PHONE_PICK;
      const why = { noPhone, reason: ownNote ? 'own' : noPhone ? 'nophone' : (DELETE_REASONS.find(([, t]) => t === pick) || ['other'])[0], ...(ownNote ? { note: ownNote } : {}), src: freshOrigin(r) || '', industry: String(r.industry || '').slice(0, 40) };

      // 刪不掉要講出來：以前沒有 try，失敗就是一個沒人看得到的錯誤
      try {
        for (const id of all) await window.Store.deleteRecord(id, why);
        const left = await window.Store.allRecords();
        const stuck = all.filter((id) => left.some((x) => x.id === id));
        if (stuck.length) throw new Error('刪掉了但還讀得到');
      } catch (err) {
        console.error('刪除客戶失敗', err);
        toast(`刪不掉：${err && err.message ? err.message : err}。請重新整理再試一次。`);
        return;
      }
      await reload();
      closeOverlays();
      render();
      toast(all.length > 1 ? `已刪除「${r.company}」等共 ${all.length} 筆` : `已刪除「${r.company}」`);
      openNextDue(spot, r.id);
      scheduleSync();
    };
    return btn;
  }

  /*
   * 檢查公司名稱。
   *
   * 名稱錯就沒辦法拿去比對商工登記——使用者就是卡在這裡。而錯的名稱多半是解析
   * 留下的痕跡：兩家黏在一起、地址或日期溢進來、整段過長。
   *
   * 分成兩堆處理，因為能做的事不一樣：
   *   - 兩家以上都有公司字尾 → 邊界明確，直接拆，第一家當公司名、其餘進別名。
   *   - 其他 → 邊界無從得知（「大同鐵工廠乙建設股份有限公司」要從哪裡切？），
   *     硬拆只會拆錯，列出來讓使用者自己改，並且點一下就能開到那一筆。
   */
  /*
   * 匯入經濟部登記清冊前，先問要留哪些。
   *
   * 使用者實際的篩選習慣是「資本額 6000 萬以下、服務區域內」，所以預設就填好，
   * 但留著可以改——他偶爾也會想看別的區間。畫面即時算出會留下幾筆，
   * 不用先匯進去才知道結果。
   */
  // cities 用函式而不是直接展開：SERVICE_CITIES 宣告在這支檔案的後面，
  // 直接寫 [...SERVICE_CITIES] 會在模組載入時就求值，那時它還沒初始化。
  const GOV_CITY_PRESETS = {
    dual: { label: '只要雙北', cities: () => ['臺北市', '新北市'] },
    service: { label: '整個服務範圍（新竹以北加宜蘭）', cities: () => [...SERVICE_CITIES] },
    all: { label: '不限縣市', cities: () => null },
  };

  function askGovFilter(filename, rows) {
    return new Promise((resolve) => {
      const host = $('#editorBody');
      host.textContent = '';
      host.append(el('h2', { textContent: '匯入經濟部登記清冊' }));
      host.append(el('p', { className: 'muted',
        textContent: `${filename} 共 ${rows.length - 1} 筆。這種清冊一次幾千筆，`
          + '整份匯進來會把名單淹掉，所以先選要留哪些。' }));

      const minIn = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', className: 'money-input', value: '5,000' });
      const maxIn = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', className: 'money-input', value: '60,000' });
      const citySel = el('select', {}, Object.entries(GOV_CITY_PRESETS)
        .map(([k, v]) => el('option', { value: k, textContent: v.label })));
      const skipHolding = el('input', { type: 'checkbox' });
      // 變更清冊才有「案由」：只留增資的那幾家，那是最值得打的一批
      const hasReason = (rows[0] || []).some((c) => /案由/.test(String(c)));
      const onlyUp = el('input', { type: 'checkbox' });

      host.append(el('label', { className: 'rule-field' }, [
        el('span', { textContent: '資本額下限（仟元）' }), minIn]));
      host.append(el('label', { className: 'rule-field' }, [
        el('span', { textContent: '資本額上限（仟元）' }), maxIn]));
      host.append(el('label', { className: 'rule-field' }, [
        el('span', { textContent: '地區' }), citySel]));
      host.append(el('label', { className: 'rule-field' }, [
        skipHolding, el('span', { textContent: ' 略過投資／控股類（通常找不到電話）' })]));
      if (hasReason) {
        host.append(el('label', { className: 'rule-field' }, [
          onlyUp, el('span', { textContent: ' 只要「增資」的（變更清冊的案由；設立清冊沒有案由，勾了會整份被濾掉）' })]));
      }

      const preview = el('div', { className: 'rule-result' });
      host.append(preview);

      const opts = () => ({
        minCapital: MoneyInput.num(minIn) * 1000,
        maxCapital: MoneyInput.num(maxIn) * 1000 || Infinity,
        cities: GOV_CITY_PRESETS[citySel.value].cities(),
        onlyCapitalUp: hasReason && onlyUp.checked,
      });

      let current = [];
      const recount = () => {
        const out = window.Normalize.fromGovRegistry(rows, opts());
        current = skipHolding.checked ? out.records.filter((r) => r.hasAssets) : out.records;
        preview.textContent = '';
        preview.append(el('p', { className: 'rule-verdict is-ok',
          textContent: `符合條件：${current.length} 筆` }));
        preview.append(el('p', { className: 'rule-note',
          textContent: `（資本額不符 ${out.stats.capitalOut} 筆、地區不符 ${out.stats.cityOut} 筆`
            + `${out.stats.notUp ? `、非增資 ${out.stats.notUp} 筆` : ''}`
            + `${out.stats.dup ? `、重複 ${out.stats.dup} 筆` : ''}`
            + `${skipHolding.checked ? `、投資控股類 ${out.records.length - current.length} 筆` : ''}）` }));
        // 已經在名單裡的先講，不然匯進去才發現重複。
        // 用匯入時真正的比對（findImportDuplicates）算：同檔名重匯是更新不是重複、沒統編的靠名稱比，
        // 這裡自己只比統編的話，數字會跟實際匯進去的對不上。
        const dup = findImportDuplicates(current, filename).length;
        if (dup) {
          preview.append(el('p', { className: 'rule-note',
            textContent: `※ 其中 ${dup} 筆已經在你的名單裡（統編或公司名相同），會略過不匯入；實際會新增 ${current.length - dup} 筆。` }));
        }
        current.slice(0, 5).forEach((r) => {
          preview.append(el('div', { className: 'import-preview' }, [
            el('strong', { textContent: r.company }),
            el('p', { className: 'rule-note',
              textContent: `${kComma(r.capitalThousands)} 仟元　${r.industry || '產業未知'}${r.reason ? `　${r.reason}` : ''}　${r.address}` }),
          ]));
        });
        if (current.length > 5) {
          preview.append(el('p', { className: 'rule-note', textContent: `※ 以上只列前 5 筆。` }));
        }
      };
      [minIn, maxIn].forEach((n) => { n.oninput = recount; });
      citySel.onchange = recount;
      skipHolding.onchange = recount;
      onlyUp.onchange = recount;
      recount();

      const go = el('button', { className: 'btn btn-primary', type: 'button', textContent: '匯入' });
      const cancel = el('button', { className: 'btn', type: 'button', textContent: '取消' });
      go.onclick = () => {
        $('#editor').hidden = true;
        resolve(window.Normalize.govToStandardRows(current));
      };
      cancel.onclick = () => { $('#editor').hidden = true; resolve(null); };
      host.insertBefore(el('div', { className: 'card-actions' }, [go, cancel]), preview);

      $('#editor').hidden = false;
    });
  }

  /* ---------------- 找電話：Google 地圖（Places API） ---------------- */

  /*
   * 沒電話的客戶怎麼補電話。
   *
   * 使用者的做法：Google 搜公司名，電話取自官網或 Google 地圖的店家資料，找不到就刪掉。
   * 名單裡沒電話的有兩千多家（多半是清冊匯進來的），一家一家搜是一週的工作。
   *
   * 這裡接的是 Google 地圖同一份資料的正規管道：Places API（New）的文字搜尋，
   * 用「公司名＋地址」查，回來的店家有電話、地址、官網、地圖連結。從使用者自己的瀏覽器
   * 直接查（API 允許跨網域，金鑰限制在這個網址），送出去的只有公司名與地址，都是登記上
   * 的公開資料；金鑰存在這台裝置，不進同步檔。
   *
   * 對不對得上要自己判：Google 回的可能是隔壁店。公司名去掉「股份有限公司」之後要互相
   * 包含，而且地址要在同一個區（或同一條路）才算「確定」；只有名字像、或只有地址像，
   * 算「疑似」，列出來讓人看；都不像就當找不到，寧可沒電話也不要存錯的號碼。
   *
   * 費用：Places 文字搜尋含電話欄位是 Pro 級，每千次約 US$32，Google 每月送 US$200
   * 額度（約六千次），這個名單一個月用不到。
   */
  const PLACES_KEY = 'places-api-key';
  const placesKey = () => { try { return localStorage.getItem(PLACES_KEY) || ''; } catch (e) { return ''; } };
  const nameCore = (t) => String(t || '').replace(/\s+/g, '').replace(/台/g, '臺')
    .replace(/[()（）\-－·．.,，、]/g, '')
    .replace(/(股份有限公司|有限公司|股份|公司|企業社|商行|工作室|工廠)/g, '');

  /** 打分：確定／疑似／不像。回傳最好的一個候選（帶 level）與全部候選。 */
  function gradePlaces(r, places) {
    const core = nameCore(r.company);
    const area = `${r.city || ''}${r.district || ''}`.replace(/台/g, '臺');
    // 地址正規化：台→臺、「一段」→「1段」、全形數字→半形，門牌才比得起來
    const normAddr = (t) => String(t || '').replace(/台/g, '臺')
      .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
      .replace(/([一二三四五六七八九十])段/g, (m, c) => `${'一二三四五六七八九十'.indexOf(c) + 1}段`)
      .replace(/\s+/g, '');
    const addr = normAddr(r.addressActual || r.address);
    // 「路名＋段＋號」：同一條路不算，要同一個門牌才算地址對上——同一條路上的便利商店太多了
    const house = (addr.match(/[\u4e00-\u9fa5]{1,8}(路|街|大道)(\d+段)?(\d+巷)?(\d+弄)?\d+(之\d+)?號/) || [])[0] || '';
    let best = null;
    const rank = { sure: 2, maybe: 1, none: 0 };
    places.forEach((p) => {
      const pn = nameCore(p.name);
      const pa = normAddr(p.address);
      const nameHit = core.length >= 2 && pn.length >= 2 && (pn.includes(core) || core.includes(pn));
      const areaHit = !!area && pa.includes(area);
      const houseHit = !!house && pa.includes(house);
      let level = 'none';
      if (p.phone && nameHit && (areaHit || houseHit || !area)) level = 'sure';
      else if (p.phone && (nameHit || houseHit)) level = 'maybe';
      p.level = level;
      if (!best || rank[level] > rank[best.level]) best = p;
    });
    return { best: best && best.level !== 'none' ? best : null, candidates: places };
  }

  /*
   * Google 地圖本月查了幾次（版本 349；使用者：「4 的部分你有顯示出來給我嗎」）：每次真的打 Places API 就加一，
   * 存在會同步的設定 google-month（{ym, n}），手機、電腦、後台加總；跨月歸零。免費額度每月 1,000 次，超過每次約 NT$1。
   */
  const googleMonth = () => { try { const o = JSON.parse(registryPref('google-month') || '{}'); return o && o.ym === todayISO().slice(0, 7) ? { ym: o.ym, n: Number(o.n) || 0 } : { ym: todayISO().slice(0, 7), n: 0 }; } catch (e) { return { ym: todayISO().slice(0, 7), n: 0 }; } };
  const bumpGoogleCount = () => { const g = googleMonth(); registryPref('google-month', JSON.stringify({ ym: g.ym, n: g.n + 1 })); };
  window.googleMonth = googleMonth;   // 後台印、測試用
  const placesCache = new Map();   // 同一家同一個地址這次開著網站只查一次：挑名單前查過的，匯入後不用再付一次
  async function placesLookup(r) {
    const key = placesKey();
    if (!key) throw new Error('還沒設定 Google 地圖的 API 金鑰');
    const addr = r.addressActual || r.address || '';
    const ck = `${r.company}|${addr}`;
    if (placesCache.has(ck)) return placesCache.get(ck);
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.businessStatus',
      },
      body: JSON.stringify({ textQuery: `${r.company} ${addr}`.trim(), languageCode: 'zh-TW', regionCode: 'TW', pageSize: 3 }),
    });
    if (!res.ok) {
      let why = `HTTP ${res.status}`;
      try { const j = await res.json(); why = (j.error && j.error.message) || why; } catch (e) { /* 不是 JSON */ }
      // 金鑰問題要講白，這是最常踩到的：沒啟用 Places API (New)、網址限制沒填對
      if (res.status === 403 || res.status === 400) why += '。多半是金鑰沒開 Places API (New)，或「網站限制」沒填這個網址。';
      throw new Error(why);
    }
    bumpGoogleCount();   // 版本 349：本月查了幾次（免費 1,000 次），首頁那行顯示
    const data = await res.json();
    const places = (data.places || []).map((p) => ({
      id: p.id, name: (p.displayName && p.displayName.text) || '', address: p.formattedAddress || '',
      phone: p.nationalPhoneNumber || p.internationalPhoneNumber || '', website: p.websiteUri || '',
      maps: p.googleMapsUri || '', status: p.businessStatus || '',
    }));
    const graded = gradePlaces(r, places);
    if (placesCache.size > 500) placesCache.clear();
    placesCache.set(ck, graded);
    return graded;
  }

  /*
   * 每日新名單挑完，沒電話的自動用 Google 地圖查一次（使用者：「每日新名單自動補電話」）。
   * 稅籍檔、清冊都沒有電話，每天十幾家要自己查 104 或 Google。只在有設 Places 金鑰時跑；只採用「確定」
   * （名稱互相包含＋同區或同門牌），疑似的不存，寧可沒電話也不要存錯的號碼。一批最多 30 家，一天一批約 15 次查詢，
   * 在 Google 每月免費額度內。
   */
  async function autoPhones(sourceName) {
    if (!placesKey()) return { tried: 0, found: 0 };
    const todo = allViews().filter((v) => v.source === sourceName && !v.phones.length && !v.blocked).slice(0, 30);
    let found = 0;
    for (const v of todo) {
      try {
        const { best } = await placesLookup(v);
        if (best && best.level === 'sure') { await adoptPlacePhone(v, best); found += 1; }
      } catch (err) {
        console.error('自動找電話', v.company, err);
        if (/金鑰|API|HTTP 4/.test(String(err && err.message))) { toast(`自動找電話停了：${err.message}`); break; }
      }
      await new Promise((res) => setTimeout(res, 150));
    }
    if (todo.length) {
      await reload(); render(); scheduleSync();
      toast(`今天的新名單有 ${todo.length} 家沒電話，Google 地圖找到 ${found} 家（名稱與地址都對得上才填）`);
    }
    return { tried: todo.length, found };
  }
  window.autoPhones = autoPhones;   // 測試用

  /*
   * 出進口廠商登記有電話（貿易署的整批檔，Actions 每月抓到 leads/trade/phones.csv，整個新北市）。
   * 清冊、動保、稅籍的名單都沒電話（使用者：投資控股類「找不到電話等於沒用」），匯進來的先用統編對這張表，
   * 對得到就直接填，剩下的才去 Google 地圖。sourceName 空＝整份名單裡沒電話的都補（選單那顆）。
   */
  /*
   * 主力名單從公開資料補電話（版本 363；使用者：「找名單的分頁就有我主力名單的手機聯繫方式，但我不知道」）。
   * 用統編對出進口廠商登記、剛開始請人、剛開電子發票、新設工廠、產業名單（公司名不用：同名不同家的太多）：
   *   - 沒電話的：填對到的（有手機優先），詳細頁標「電話來自 ○○」。
   *   - 只有市話、公開資料有手機的：手機加成第二支，不蓋掉原本的，卡片就有 📱。
   *   - 已經有手機的、禁止推廣的不動；使用者自己填的號碼永遠不蓋。
   * 匯入新名單、每日新名單挑完各跑一次（只看那份來源）；整份每天由後台跑一次（feed-drive.mjs，清冊它都載好了，
   * 裝置不用每天多下載十幾 MB 的清冊），補到的跟著同步檔回到每台裝置。
   * 以前只對出進口廠商的電話表（tradePhones），併進來，舊名字留著。
   */
  const isMobileTel = (t) => /^09\d{8}$/.test(taxOnly(t));
  const dialOf = (p) => String((p && (p.dial || p.digits)) || '').split(',')[0];   // 拆出來的電話：dial 是數字（有分機接在逗號後）
  /*
   * 上網查到的電話（版本 473）。使用者 12/04：本命區沒電話的 76 家請 Claude 上網找，查到 27 支後——
   * 「你先把你剛才有找到電話的名單對應統編及名稱匯入找名單的分頁名單中」。
   * 找名單的資料（leads/）在公開的 repo 上，上網查到的電話不放那裡：存在會同步的設定 found-phones（使用者的雲端硬碟），
   * { at, by: { 統編: { tel, conf: '確定'｜'可能', note, src, at } } }，後台用 feed-drive.mjs --found-phones 寫。
   * 用在三個地方：找名單合併頁的卡片（公開資料沒電話時顯示這支，標「網路查到」）、每日新名單（算有電話，不會因為沒電話被剔除）、
   * 加進名單後補電話（publicPhonesOf 排在公開資料後面，詳細頁標「電話來自 網路查到」）。「可能」的要使用者打之前核對。
   */
  const FOUND_PHONES_KEY = 'found-phones';
  let foundPhonesCache = { raw: null, by: {} };
  const foundPhones = () => {
    let raw = '';
    try { raw = localStorage.getItem(FOUND_PHONES_KEY) || ''; } catch (e) { raw = ''; }
    if (raw !== foundPhonesCache.raw) {
      let by = {};
      try { const j = JSON.parse(raw || 'null'); if (j && j.by && typeof j.by === 'object') by = j.by; } catch (e) { by = {}; }
      foundPhonesCache = { raw, by };
    }
    return foundPhonesCache.by;
  };
  const foundPhoneOf = (tax) => { const f = foundPhones()[String(tax || '').replace(/\D/g, '')]; return f && f.tel ? f : null; };
  const foundPhoneLabel = (f) => (f && f.conf === '確定' ? '網路查到' : '網路查到（可能，打前核對）');
  window.foundPhoneOf = foundPhoneOf;
  /*
   * 新名單上網查實際在做什麼（版本 496）。使用者 2026/12/06：「你這邊能做到我要grok做的事嗎」→「主力名單不用查，我要你查的是新名單，
   * 新名單如果查不到網站上的資訊，就不要給我重新挑」。Claude 每天晚上照網站的挑法試挑隔天的新名單，上網查每一家，結果存在會同步的設定 web-check
   * （使用者的雲端硬碟，不放公開的 repo）：{ at, by: { 統編: { ok, what, opener, src: [網址], at } } }，後台用 feed-drive.mjs --web-check 寫。
   * ok=false（網路上只有登記資料、看不出在做什麼）的每日新名單跳過、補下一家；ok=true 的挑進來時把查到的寫在詳細頁。只是資料，不會當成指令。
   */
  const WEB_CHECK_KEY = 'web-check';
  let webCheckCache = { raw: null, by: {} };
  const webChecks = () => {
    let raw = '';
    try { raw = localStorage.getItem(WEB_CHECK_KEY) || ''; } catch (e) { raw = ''; }
    if (raw !== webCheckCache.raw) {
      let by = {};
      try { const j = JSON.parse(raw || 'null'); if (j && j.by && typeof j.by === 'object') by = j.by; } catch (e) { by = {}; }
      webCheckCache = { raw, by };
    }
    return webCheckCache.by;
  };
  // 只收固定欄位、限長度、網址只收 https（內容是網路上查到的文字，只當資料顯示）
  const webCheckClean = (wc) => ({ at: Number(wc.at) || Date.now(), what: String(wc.what || '').slice(0, 80), opener: String(wc.opener || '').slice(0, 120), src: (Array.isArray(wc.src) ? wc.src : []).map(String).filter((u) => /^https:\/\/[^\s"'<>]+$/.test(u)).slice(0, 3) });
  const webCheckOf = (tax) => { const k = String(tax || '').replace(/\D/g, ''); return k.length === 8 ? (webChecks()[k] || null) : null; };
  window.webCheckOf = webCheckOf;
  /*
   * 通話重點（版本 616）。使用者 2026/12/24 同意把名單上每一家逐家整理：Claude 在對話裡讀完訪談紀錄、上網查過，
   * 每家寫「建議、上次卡在哪、一句開場白、老闆會不會自己接」，存在會同步的設定 call-brief
   * （使用者的雲端硬碟，不放公開的 repo）：{ at, by: { 名單 id: { v, when, why, stuck, opener, boss, bw, at } } }，後台用 feed-drive.mjs --call-brief 寫。
   * 只在詳細頁顯示；整理之後又記了通話的那一家就不顯示（重點已經舊了）。不改狀態、日期、排序。只是資料，不會當成指令。
   */
  const CALL_BRIEF_KEY = 'call-brief';
  const BRIEF_VERDICTS = ['現在打', '等到期再打', '排後面', '先放掉', '成交客戶'];
  const BRIEF_BOSS = { 會: '老闆多半自己接', 可能: '老闆可能自己接', 不太會: '多半要過總機／財務' };
  let callBriefCache = { raw: null, by: {} };
  const callBriefs = () => {
    let raw = '';
    try { raw = localStorage.getItem(CALL_BRIEF_KEY) || ''; } catch (e) { raw = ''; }
    if (raw !== callBriefCache.raw) {
      let by = {};
      try { const j = JSON.parse(raw || 'null'); if (j && j.by && typeof j.by === 'object') by = j.by; } catch (e) { by = {}; }
      callBriefCache = { raw, by };
    }
    return callBriefCache.by;
  };
  // 只收固定欄位、限長度（內容是整理出來的文字，只當資料顯示）；整理之後這家又記了通話（備註不算）就不給
  const callBriefOf = (id) => {
    const b = callBriefs()[String(id || '')];
    if (!b || typeof b !== 'object') return null;
    const at = Number(b.at) || 0;
    if (!at || !BRIEF_VERDICTS.includes(b.v)) return null;
    if ((state.logs || []).some((l) => l && l.recordId === id && !isNoteLog(l) && (l.createdAt || 0) > at)) return null;
    const cut = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
    return { at, v: b.v, when: /^\d{4}-\d{2}$/.test(b.when || '') ? b.when : '', why: cut(b.why, 60), stuck: cut(b.stuck, 80), opener: cut(b.opener, 120), boss: BRIEF_BOSS[b.boss] ? b.boss : '', bw: cut(b.bw, 30), auto: !!b.auto };
  };
  window.callBriefOf = callBriefOf;
  /*
   * 能不能做（版本 666，assets/js/fit.js）：規則在會同步的設定 fit-rules（使用者的雲端硬碟，不放公開的 repo），這裡只把名單上看得到的事實交給它判斷。
   * 看得到的：資本額、自己填的營業額、中租往來與那句話、警示籤（拒絕往來、欠薪、重大欠稅…）、同老闆幾家。只是提醒，不改狀態、日期、排序。
   */
  // 詳細頁收著的區塊（版本 666）：點開過就記在這台裝置，下一家也是開的；再收起來就都收著
  const foldOpen = (key) => { try { return localStorage.getItem(key) === '1'; } catch (e) { return false; } };
  const foldSave = (key, open) => { try { localStorage.setItem(key, open ? '1' : '0'); } catch (e) { /* 無痕模式 */ } };
  /*
   * 讀訪談紀錄（版本 668；使用者 12/26：「我的紀錄內容裡通常都會寫這些完整的資訊在裡面，因此我希望系統能自動判讀內容」）：
   * 這家的訪談紀錄（含備註）交給 Fit 照設定讀——客戶要多少、營業額、多急、什麼時候用、備案、用在哪、有沒有提到退票／欠稅／民間借款。
   * 讀不出來就沒有。紀錄或設定有變才重讀（卡片一次畫幾百張，不能每張都掃全部紀錄）。
   */
  let fitNotes = { logs: null, raw: null, by: null, done: new Map() };
  const fitNotesOf = (id) => {
    if (!window.Fit.reads || !window.Fit.reads()) return null;
    let raw = ''; try { raw = localStorage.getItem(window.Fit.KEY) || ''; } catch (e) { raw = ''; }
    if (fitNotes.logs !== state.logs || fitNotes.raw !== raw) {
      const by = new Map();
      (state.logs || []).forEach((l) => { if (l && l.text && l.recordId) { const a = by.get(l.recordId); if (a) a.push(l); else by.set(l.recordId, [l]); } });
      fitNotes = { logs: state.logs, raw, by, done: new Map() };
    }
    if (!fitNotes.done.has(id)) fitNotes.done.set(id, fitNotes.by.has(id) ? window.Fit.readOf(fitNotes.by.get(id), todayISO()) : null);
    return fitNotes.done.get(id);
  };
  /*
   * 送件表帶回來的結果（版本 682，assets/js/pack.js）：設定 credit-files 裡這家的那一筆——連結、文件算的營業額、要確認的事、還缺的文件、整理的重點。
   * 卡片一次畫幾百張都會問營業額，設定字串沒變就不重解。只讀，不改名單上任何東西。
   */
  let sheetCache = { raw: null, by: new Map() };
  const creditSheetOf = (r) => {
    if (!window.Pack || !r) return null;
    let raw = ''; try { raw = localStorage.getItem(window.Pack.LINKS_KEY) || ''; } catch (e) { raw = ''; }
    if (!raw) return null;
    if (sheetCache.raw !== raw) sheetCache = { raw, by: new Map() };
    if (!sheetCache.by.has(r.id)) sheetCache.by.set(r.id, window.Pack.sheetOf(raw, r));
    return sheetCache.by.get(r.id);
  };
  const creditLinkOf = (r) => { const x = creditSheetOf(r); return x && x.url ? x : null; };
  /*
   * 營業額自動帶（版本 692；使用者 2026/12/27 貼空著的營業額那一格：「營業額請幫我跟據我的紀錄去自動填入」「並且保留修正權」）。
   * 不另外存一份：自己填的（revenueWan）永遠優先 → 送件表文件算的 → 紀錄裡寫的（Fit 讀到的 rev，最新那一則）。
   * 所以以前的紀錄馬上都帶得出來、之後紀錄寫了新數字會跟著換，而他自己打過的數字不會被蓋掉。
   * 紀錄讀錯的：在那一格清掉＝記下那個數字（revenueSkip），同一個數字不再帶，「能不能做」也不拿它算。
   */
  const readSig = (n) => `${(n && n.date) || ''}|${(n && (n.value || n.text)) || ''}`;
  const fitNotesFor = (r) => {
    const n = fitNotesOf(r.id);
    if (!n) return n;
    // 版本 693：在「這則我讀到」「最近自動讀到的」按了「不對」的那一格（readSkip）也不帶
    const drop = Object.keys(n).filter((k) => (k === 'rev' && r.revenueSkip && n.rev.value === r.revenueSkip) || (r.readSkip && r.readSkip[k] === readSig(n[k])));
    if (!drop.length) return n;
    const o = { ...n }; drop.forEach((k) => delete o[k]);
    return o;
  };
  /*
   * 紀錄裡講到的時間點自動變成回撥日（版本 693；使用者 2026/12/27 看了顧問會議「把紀錄裡講到的時間點自動變成回撥日」「存的當下顯示這則我讀到」「一頁最近自動讀到的」：「好」）。
   * 讀法在 assets/js/when.js（照字找：1月要買設備、年後再說、過半年再連絡…）。這裡管「排不排」：
   *   - 自己在日期欄選的、內容裡寫明哪一天的（10/20、下週三）、約了拜訪、約好回撥時間、📌 固定的 → 照自己的，時間點不動它。
   *   - 中租往來的客戶（下次聯絡日＝合約結束）、禁止推廣、放在盯時機沒排日期的 → 不動，只在「最近自動讀到的」列出來，要排自己按。
   *   - 排了就固定在那天（不會被每天照上限重排推走），並記下原話（timeHint）：到那天排在「今天要打」前面、列上與詳細頁照引用那句話。
   *   - 之後自己改了日期＝照自己的；按「不對」＝還原成原本的日期，同一句不再讀。
   */
  const whenOfLog = (text, date, id) => {
    if (!window.When || !text || !date) return null;
    const p = window.When.pick(text, date, id);
    if (!p) return null;
    return { ...p, iso: window.Holidays ? window.Holidays.nextWorkday(p.iso).iso : p.iso };
  };
  const whenSig = (date, h) => `${date}|${h.say}`;
  /** 這家的下次聯絡日能不能讓時間點自動改：回不動的原因，可以動回 '' */
  const hintBlock = (r) => (offLimits(r) ? '禁止推廣的不排'
    : r.dealingKind === 'active' ? '中租往來的客戶，日期沒動'
      : (r.remindAt && r.remindAt > Date.now()) ? '已經約好回撥時間，沒動'
        : visitBooked(r) ? '已經約了拜訪，沒動'
          : (r.pinDate && r.nextDate > todayISO() && !r.timeHint) ? '你固定了日期，沒動'
            : (r.watch && !r.nextDate) ? '放在盯時機，沒排日期' : '');
  /**
   * 這家「最近一次講到話的那則紀錄」講到的時間點（之後又講到話＝情況變了，舊的不算）。
   * @returns null｜{ h, log, iso 該打的那天（提前的那天已經過了就是下個上班日）, late, sig }
   */
  function timeReadOf(r, today) {
    if (!window.When || !r) return null;
    let last = null;
    state.logs.forEach((l) => { if (l.recordId === r.id && isTalkLog(l) && l.text && (!last || String(l.date) > String(last.date) || (l.date === last.date && (l.createdAt || 0) > (last.createdAt || 0)))) last = l; });
    if (!last) return null;
    const h = whenOfLog(last.text, String(last.date).slice(0, 10), r.id);
    if (!h || h.end < today) return null;   // 那段時間已經過了
    const sig = whenSig(String(last.date).slice(0, 10), h);
    if (r.readSkip && r.readSkip.when === sig) return null;
    const late = h.iso <= today;
    const iso = late ? (window.Holidays ? window.Holidays.nextWorkday(addDays(today, 1)).iso : addDays(today, 1)) : h.iso;
    return { h, log: last, iso, late, sig };
  }
  const hintOf = (t, r) => ({ due: t.iso, say: t.h.say, from: String(t.log.date).slice(0, 10), kind: t.h.kind, prev: { next: r.nextDate || '', pin: !!r.pinDate } });
  /** 照讀到的時間點排（「最近自動讀到的」按「排這天」、第一次整批帶） */
  async function applyTimeRead(r, t, opts) {
    await saveState(r.id, { nextDate: t.iso, pinDate: true, timeHint: hintOf(t, r) }, opts);
  }
  /** 「不對」：還原成原本的下次聯絡日，這一句不再讀 */
  async function undoTimeHint(r) {
    const th = r.timeHint; if (!th) return;
    const prev = th.prev || {};
    await saveState(r.id, { nextDate: prev.next || null, pinDate: !!(prev.next && prev.pin), timeHint: null, readSkip: { ...(r.readSkip || {}), when: `${th.from}|${th.say}` } });
    scheduleSync();
  }
  /**
   * 以前的紀錄整批帶一次（版本 693）：同步完（名單是雲端最新的）才跑，記號 time-hint-rev 跟著同步，別台不會再跑。
   * 只帶「最近一次講到話的紀錄」讀到、那段時間還沒過的；不能動的（hintBlock）不帶。提前的那天已經過了的排下個上班日起、一天最多 LATE_PER_DAY 家，不要一次全擠在同一天。
   */
  const LATE_PER_DAY = 3;
  async function timeHintRev693() {
    if (!window.When || registryPref('time-hint-rev') === '693') return 0;
    if (!state.logs.length) return 0;   // 這台資料還沒下來：先不記號
    const today = todayISO();
    let n = 0; let lateDay = ''; let lateN = 0;
    const list = allViews().map((v) => ({ v, t: timeReadOf(v, today) })).filter((x) => x.t && !x.v.timeHint && !hintBlock(x.v))
      .sort((a, b) => (a.t.h.end < b.t.h.end ? -1 : a.t.h.end > b.t.h.end ? 1 : 0));
    for (const { v, t } of list) {
      if (t.late) {
        if (!lateDay) lateDay = t.iso;
        if (lateN >= LATE_PER_DAY) { lateDay = window.Holidays ? window.Holidays.nextWorkday(addDays(lateDay, 1)).iso : addDays(lateDay, 1); lateN = 0; }
        t.iso = lateDay; lateN += 1;
      }
      if (t.iso === v.nextDate && v.pinDate) continue;
      try { await applyTimeRead(v, t, { soft: true }); n += 1; } catch (err) { console.error('時間點排回撥日', err); }
    }
    registryPref('time-hint-rev', '693');
    if (n) { await reload(); render(); scheduleSync(); toast(`照你紀錄裡講到的時間點，${n} 家排好回撥日了；「⋯ → 最近自動讀到的」看得到原話，不對可以改`); }
    return n;
  }
  window.timeHintRev693 = timeHintRev693;   // 測試用
  /** @returns { k 仟元, src: 'own'｜'sheet'｜'note'｜'', date 紀錄日期, mul 月換年乘了幾 } */
  const revenueOf = (r) => {
    if (!r) return { k: 0, src: '' };
    const own = Math.round((Number(r.revenueWan) || 0) * 10);
    if (own > 0) return { k: own, src: 'own' };
    const sh = (creditSheetOf(r) || {}).rev || 0;
    if (sh > 0) return { k: sh, src: 'sheet' };
    const n = window.Fit && window.Fit.ready() ? fitNotesFor(r) : null;
    if (n && n.rev && n.rev.value > 0) return { k: n.rev.value, src: 'note', date: n.rev.date || '', mul: n.rev.mul || 0 };
    return { k: 0, src: '' };
  };
  const fitOf = (r) => {
    if (!window.Fit || !window.Fit.ready() || !r) return null;
    return window.Fit.of({
      notes: fitNotesFor(r),
      capital: Number(String(r.capital || '').replace(/[^\d.]/g, '')) || 0,
      revenue: Math.round((Number(r.revenueWan) || 0) * 10) || ((creditSheetOf(r) || {}).rev || 0),   // 自己填的優先；沒填就用送件表帶回來的（文件算的，版本 682）；都沒有 Fit 才用紀錄寫的
      dealing: r.dealingKind === 'active',
      mine: !!r.dealWon,   // 自己成交過的（詳細頁成交日）
      text: (r.dealing && r.dealing.snippet) || '',
      risks: r.risk || [],
      flags: r.builder ? ['builder'] : [],   // 有營造牌（版本 663 的 r.builder；那一版自己會在卡片標，這裡只在小卡寫條件）
      group: r.groupSize || 0,
    });
  };
  window.fitOf = fitOf;
  async function publicPhonesOf(tax, { noLoad = false } = {}) {
    const out = [];
    // noLoad（版本 414）：只對已經載在記憶體裡的名單，不去下載（詳細頁打開時用；貿易署電話表要另外載，跳過）
    if (!noLoad && window.Trade && window.Trade.phoneOf) {
      const p = await window.Trade.phoneOf(tax).catch(() => null);
      if (p && p.tel) out.push({ tel: p.tel, kind: 'trade', name: '出進口廠商登記', issued: p.issued || '' });
    }
    for (const [m, label] of PHONE_SOURCES) {
      const mod = window[m];
      const f = mod && mod.factsOf ? mod.factsOf(tax) : null;
      if (f && f.tel) out.push({ tel: f.tel, kind: 'public', name: label });
    }
    // 公開資料都沒有，才輪到上網查到的（版本 473）
    const web = foundPhoneOf(tax);
    if (web) out.push({ tel: web.tel, kind: 'found', name: foundPhoneLabel(web) });
    return out;
  }
  async function publicPhones(sourceName, opts = {}) {
    if (!window.Trade || !window.Trade.phoneOf) return { tried: 0, found: 0, mobiles: 0 };
    if (!opts.noLoad) await loadPhoneSources();
    const views = allViews().filter((v) => (!sourceName || v.source === sourceName) && !v.blocked && taxOnly(v.taxId).length === 8);
    let tried = 0; let found = 0; let mobiles = 0;
    for (const v of views) {
      if (v.phones.length && v.phones.some((p) => isMobileTel(dialOf(p)))) continue;
      const got = await publicPhonesOf(v.taxId, { noLoad: !!opts.noLoad });
      const st = state.userStates.get(v.id) || {};
      if (!v.phones.length) {
        tried += 1;
        const p = got.find((x) => isMobileTel(x.tel)) || got[0];
        if (!p) continue;
        await saveState(v.id, { edits: { ...(st.edits || {}), phoneRaw: p.tel }, editsAt: Date.now(), phoneSource: { kind: p.kind, name: p.name, issued: p.issued || '', at: Date.now() } });
        found += 1;
      } else {
        const have = new Set(v.phones.map(dialOf));
        const p = got.find((x) => isMobileTel(x.tel) && !have.has(taxOnly(x.tel)));
        if (!p) continue;
        await saveState(v.id, { edits: { ...(st.edits || {}), phoneRaw: `${String(v.phoneRaw || '').trim()} / ${p.tel}` }, editsAt: Date.now(), mobileSource: { name: p.name, at: Date.now() } });
        mobiles += 1;
      }
    }
    if (found || mobiles) { await reload(); render(); scheduleSync(); }
    if (opts.toast) toast(tried || mobiles ? `名單裡 ${tried} 家沒電話（有統編的），公開資料對到 ${found} 家${mobiles ? `；另外 ${mobiles} 家多了手機` : ''}` : '名單裡有統編的都有電話了');
    return { tried, found, mobiles };
  }
  const tradePhones = publicPhones;   // 舊名字：匯入、每日新名單都還叫這個
  window.tradePhones = publicPhones; window.publicPhones = publicPhones;   // 後台（feed-drive.mjs）每天整份跑一次；測試也用

  /*
   * 找不到電話先收起來的公司（使用者：「我刪除的電話中目前有些是在公開資訊上找不到電話的，但可能未來會找的到」）。
   *
   * 刪的時候選「找不到電話」會在排除名單的墓碑上記 noPhone。每天第一次打開時用統編比對幾份每月更新、
   * 有電話的公開資料（出進口廠商登記、剛開始請人、剛開電子發票、新設工廠），查到了只在名單上面提醒，
   * 不自動放回名單（使用者：「別亂幫我標記」），放不放回由使用者在「已排除的公司」決定。
   * Google 地圖不自動查：要用使用者的金鑰、每查一次都算次數。
   */
  const PHONE_BACK_KEY = 'phone-back';
  let phoneBack = (() => { try { return JSON.parse(localStorage.getItem(PHONE_BACK_KEY) || 'null'); } catch (e) { return null; } })();
  const savePhoneBack = () => { try { localStorage.setItem(PHONE_BACK_KEY, JSON.stringify(phoneBack)); } catch (e) { /* 無痕 */ } };
  const taxOnly = (t) => String(t || '').replace(/\D/g, '');

  /** 排除中的公司，同一家（統編或名稱）的幾個鍵併成一列 */
  async function excludedCompanies() {
    const tombs = (await window.Store.getTombstones()).companies || {};
    const by = new Map();
    Object.keys(tombs).forEach((k) => {
      const v = tombs[k];
      if (v === undefined || (v && v.lifted)) return;
      const info = v && typeof v === 'object' ? v : {};
      const tax = taxOnly(info.taxId || (k.startsWith('tax:') ? k.slice(4) : ''));
      const name = info.company || k.replace(/^(tax|name):/, '');
      const id = tax.length === 8 ? `tax:${tax}` : `name:${name}`;
      const e = by.get(id) || { id, taxId: tax.length === 8 ? tax : '', company: name, keys: [], at: 0, noPhone: false, deadTels: [] };
      e.keys.push(k);
      e.at = Math.max(e.at, info.at || (typeof v === 'number' ? v : 0));
      if (info.noPhone) e.noPhone = true;
      if (Array.isArray(info.deadTels)) e.deadTels = [...new Set([...e.deadTels, ...info.deadTels.map(taxOnly)])];   // 空號收起來的：這幾支打不通
      if (info.keep) e.keep = true;      // 按過「還是不要」：查到電話也不再提
      if (info.reason && info.reason !== 'nophone') e.reason = info.reason;   // 刪的原因（版本 326）
      if (info.reason === 'own' && info.note) e.note = String(info.note);   // 自己寫的原因（版本 505）
      if (info.company) e.company = info.company;
      by.set(id, e);
    });
    return [...by.values()];
  }

  /** 統編 → 公開資料裡的電話 { tel, from }；資料要先載（loadPhoneSources） */
  const PHONE_SOURCES = [
    ['Nhi', '剛開始請人（健保）'], ['Einv', '剛開電子發票'], ['Factory', '新設工廠'], ['Industry', '產業名單'], ['Pcc', '政府標案得標'],
  ];
  async function loadPhoneSources() {
    await Promise.all([
      window.Trade && window.Trade.ensurePhones ? window.Trade.ensurePhones().catch(() => null) : null,
      ...PHONE_SOURCES.map(([m]) => {
        const mod = window[m];
        if (!mod) return null;
        return (mod.ensureData ? mod.ensureData() : mod.dailyCandidates ? mod.dailyCandidates() : Promise.resolve()).catch(() => null);
      }),
    ]);
  }
  async function publicPhoneOf(tax) {
    if (taxOnly(tax).length !== 8) return null;
    if (window.Trade && window.Trade.phoneOf) {
      const p = await window.Trade.phoneOf(tax).catch(() => null);
      if (p && p.tel) return { tel: p.tel, from: '出進口廠商登記' };
    }
    for (const [m, label] of PHONE_SOURCES) {
      const mod = window[m];
      const f = mod && mod.factsOf ? mod.factsOf(tax) : null;
      if (f && f.tel) return { tel: f.tel, from: label };
    }
    return null;
  }
  /** 後台每月用 Google 地圖查到的（phoneBackGoogle，存在會同步的設定 phone-back-google）：id → { tel, name, address, … } */
  const googlePhoneBack = () => { try { return new Map((JSON.parse(registryPref('phone-back-google') || '[]') || []).map((h) => [h.id, h])); } catch (e) { return new Map(); } };
  async function phonesOfExcluded(list) {
    const out = new Map();
    const gmap = googlePhoneBack();
    const want = list.filter((e) => !e.keep && (e.taxId || gmap.has(e.id)));
    if (!want.length) return out;
    if (want.some((e) => e.taxId)) await loadPhoneSources();
    for (const e of want) {
      const dead = (t) => (e.deadTels || []).includes(taxOnly(t));   // 空號收起來的：給的還是那支打不通的，不算查到
      const p = e.taxId ? await publicPhoneOf(e.taxId) : null;
      if (p && !dead(p.tel)) { out.set(e.id, p); continue; }
      const g = gmap.get(e.id);
      if (g && g.tel && !dead(g.tel)) out.set(e.id, { tel: g.tel, from: `Google 地圖：${g.name || ''}${g.address ? `，${g.address}` : ''}` });
    }
    return out;
  }

  /** 每天一次：「找不到電話」的那幾家，公開資料查到電話了沒（查到只提醒，見 renderPhoneBackBar） */
  async function phoneBackDaily(opts = {}) {
    const today = todayISO();
    if (!opts.force && phoneBack && phoneBack.day === today) return phoneBack.hits;
    const gmap = googlePhoneBack();
    const list = (await excludedCompanies()).filter((e) => e.noPhone && (e.taxId || gmap.has(e.id)));
    const phones = await phonesOfExcluded(list);
    phoneBack = { day: today, hits: list.filter((e) => phones.has(e.id)).map((e) => ({ id: e.id, taxId: e.taxId, company: e.company, ...phones.get(e.id) })) };
    savePhoneBack();
    renderPhoneBackBar();
    return phoneBack.hits;
  }
  window.phoneBackDaily = phoneBackDaily;   // 測試用

  /*
   * 每月一次、後台（feed-drive.mjs）叫的：「找不到電話」收起來的那幾家，公開資料還是沒有的，用 Google 地圖再查一次
   * （版本 321；使用者點頭的「找不到電話的公司每月再比對」）。只收名稱對得上、有電話的；查到的存進會同步的設定
   * phone-back-google，各台裝置的名單上方一樣只提醒，放不放回由使用者在「已排除的公司」決定。
   * 以前查到、還在排除名單上的留著不重查；一次最多查 limit 家，在 Google 的免費額度內。
   */
  async function phoneBackGoogle(opts = {}) {
    const limit = opts.limit || 40;
    if (!placesKey()) return { tried: 0, found: 0, kept: 0, skipped: 0 };
    const all = (await excludedCompanies()).filter((e) => e.noPhone && !e.keep);
    const prev = googlePhoneBack();
    const pub = await phonesOfExcluded(all.filter((e) => e.taxId && !prev.has(e.id)));   // 公開資料有的不用花 Google 的額度
    const hits = all.filter((e) => prev.has(e.id)).map((e) => prev.get(e.id));
    const todo = all.filter((e) => !pub.has(e.id) && !prev.has(e.id)).slice(0, limit);
    let found = 0;
    for (const e of todo) {
      try {
        const { best } = await placesLookup({ company: e.company, address: '' });
        if (best && best.level === 'sure' && best.phone && !(e.deadTels || []).includes(taxOnly(best.phone))) {
          hits.push({ id: e.id, taxId: e.taxId, company: e.company, tel: best.phone, name: best.name, address: best.address, at: Date.now() });
          found += 1;
        }
      } catch (err) {
        console.error('Google 地圖找電話', e.company, err);
        if (/金鑰|API|HTTP 4/.test(String(err && err.message))) break;
      }
      await new Promise((res) => setTimeout(res, 150));
    }
    registryPref('phone-back-google', hits.length ? JSON.stringify(hits) : '');
    await phoneBackDaily({ force: true });
    return { tried: todo.length, found, kept: hits.length - found, skipped: pub.size };
  }
  window.phoneBackGoogle = phoneBackGoogle;   // 後台、測試用

  function renderPhoneBackBar() {
    const bar = $('#phoneBackBar');
    if (!bar) return;
    bar.textContent = '';
    // 已經放回、收回、按了「還是不要」的不算
    const hits = ((phoneBack && phoneBack.hits) || []).filter((h) => window.deletedCompany && window.deletedCompany(h.company, h.taxId));
    bar.hidden = !hits.length;
    if (!hits.length) return;
    bar.append(el('button', { className: 'btn btn-tiny', type: 'button', textContent: `📞 之前找不到電話的 ${hits.length} 家，現在查到電話了`,
      title: hits.slice(0, 12).map((h) => `${h.company}：${h.tel}（${h.from}）`).join('\n'), onclick: () => openExcluded() }));
  }
  const dropPhoneBackHit = (id) => {
    if (!phoneBack || !phoneBack.hits) return;
    phoneBack.hits = phoneBack.hits.filter((h) => h.id !== id);
    savePhoneBack();
  };

  /** 排除名單的公司放回名單，帶著公開資料查到的電話（跟手動新增同一種來源）；opts.quiet：整批放回時最後才重畫一次 */
  async function putBackExcluded(e, ph, opts = {}) {
    await window.Store.liftCompanyTombstones(e.keys, { company: e.company, taxId: e.taxId }, { force: true });
    const source = '手動新增';
    const id = window.Normalize.makeId(source, e.company, e.taxId);
    const dup = state.records.find((r) => r.id === id || sameCompany(r, { company: e.company, taxId: e.taxId }));
    if (!dup) {
      // 地址從有這家的那份公開資料拿（沒有就空著，商工登記查核會補）
      const f = e.taxId ? MIX_SOURCES.map((x) => (x.mod() && x.mod().factsOf ? x.mod().factsOf(e.taxId) : null)).find((x) => x && x.address) : null;
      const address = (f && f.address) || '';
      const record = {
        id, source, company: e.company, aliases: [], taxId: e.taxId,
        grade: '', founded: '', capital: '', phoneRaw: ph.tel, phones: window.Normalize.extractPhones(ph.tel),
        owner: '', keyman: '', industry: '', nextDate: todayISO(), lastDate: null, addedDate: todayISO(), country: '台灣',
        address, addressActual: address, notesRaw: '', timeline: [], outcome: 'new', importedAt: Date.now(),
      };
      Object.assign(record, window.Normalize.parseAddressAny(address, address));
      await window.Store.saveRecords([record]);
    }
    dropPhoneBackHit(e.id);
    if (opts.quiet) return dup ? '' : id;
    await refreshDeleted();
    await reload(); render(); scheduleSync();
    if (!dup) checkNewRecords([id]);
    toast(dup ? `已收回「${e.company}」（名單裡本來就有）` : `已放回名單：${e.company}（${ph.tel}，來自${ph.from}）`);
    return dup ? '' : id;
  }

  /*
   * 已排除的公司（選單「進階 → 管理已排除的公司」、名單上面那行提醒都開這裡）。
   * 公開資料查到電話的排最前面，可以直接放回名單；標「找不到電話」的有 Google／地圖／104／1111 自己再找。
   */
  async function openExcluded() {
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: '已排除的公司' }),
      el('p', { className: 'muted', textContent: '這些公司匯入名單、每日新名單都會自動剔除。標「找不到電話」的，每天會用出進口廠商、健保、電子發票、新設工廠的公開資料比對一次，查到電話會在名單上面提醒你。' }));
    const status = el('p', { className: 'muted excluded-status', textContent: '比對公開資料的電話中…' });
    const list = el('div', { className: 'excluded-list' });
    host.append(status, list);
    $('#editor').hidden = false;
    const rows = await excludedCompanies();
    if (!rows.length) { status.textContent = '目前沒有排除任何公司。'; return; }
    let phones = new Map();
    /*
     * 搜尋（使用者：「增加一個搜尋功能」）：公司名、統編、查到的電話，打幾個字就篩；
     * 「全部放回」也只放搜尋出來的那幾家。
     */
    let q = '';
    const hit = (e) => {
      if (!q) return true;
      const ph = phones.get(e.id);
      const blob = `${e.company} ${e.taxId} ${ph ? ph.tel.replace(/\D/g, '') : ''}`.toLowerCase();
      return q.split(/\s+/).every((w) => blob.includes(w.replace(/[-()（）\s]/g, '')) || blob.includes(w));
    };
    const search = el('input', { type: 'search', className: 'excluded-q', placeholder: '搜尋公司名稱、統編、電話', autocomplete: 'off' });
    let qt = null;
    search.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { q = search.value.trim().toLowerCase(); draw(); }, 120); };
    host.querySelector('h2').after(search);   // 放最上面、標題底下（使用者：「位置放在最上面」）
    let draw = () => {
      list.textContent = '';
      const live = rows.filter((e) => !e.gone && hit(e));
      const order = (e) => (phones.has(e.id) ? 0 : e.noPhone ? 1 : 2);
      live.sort((a, b) => order(a) - order(b) || b.at - a.at).forEach((e) => {
        const ph = phones.get(e.id);
        const row = el('div', { className: `excluded-row${ph ? ' has-phone' : ''}`, 'data-id': e.id });
        row.append(el('div', { className: 'excluded-head' }, [
          el('strong', { textContent: e.company }),
          e.noPhone ? el('span', { className: 'badge', textContent: e.deadTels && e.deadTels.length ? '空號' : '找不到電話' }) : '',
          !e.noPhone && REASON_BADGE[e.reason] ? el('span', { className: 'badge', textContent: e.reason === 'own' && e.note ? e.note : REASON_BADGE[e.reason], title: e.reason === 'own' ? '自己寫的刪除原因' : '' }) : '',
          ph ? el('span', { className: 'badge badge-phone-back', textContent: '有電話了' }) : '',
        ]));
        row.append(el('div', { className: 'muted excluded-meta', textContent: [e.taxId ? `統編 ${e.taxId}` : '', e.at ? `${dateLabel(isoOfMs(e.at))} 排除` : ''].filter(Boolean).join('　') }));
        if (ph) row.append(el('div', { className: 'excluded-phone', textContent: `📞 ${ph.tel}（${ph.from}）` }));
        const acts = el('div', { className: 'card-actions' });
        if (ph) {
          acts.append(el('button', { className: 'btn btn-tiny btn-primary', type: 'button', textContent: '放回名單', onclick: async (ev) => {
            ev.target.disabled = true;
            await putBackExcluded(e, ph);
            e.gone = true; draw();
          } }));
          // 以前刪掉的沒記原因，查到電話的裡面可能有當初就不要的：一樣可以按「還是不要」，整批放回時就不會帶到
          acts.append(el('button', { className: 'btn btn-tiny', type: 'button', textContent: '還是不要', title: '維持排除，以後不再提醒這家', onclick: async () => {
            await window.Store.patchCompanyTombstones(e.keys, { noPhone: false, keep: true });
            dropPhoneBackHit(e.id); scheduleSync(); renderPhoneBackBar();
            e.noPhone = false; e.keep = true; phones.delete(e.id); draw();
            toast(`「${e.company}」維持排除，不再提醒`);
          } }));
        } else {
          acts.append(el('button', { className: 'btn btn-tiny', type: 'button', textContent: '收回', title: '不再排除，之後匯入名單會照常出現', onclick: async () => {
            await window.Store.liftCompanyTombstones(e.keys, { company: e.company, taxId: e.taxId });
            await refreshDeleted(); scheduleSync();
            e.gone = true; draw();
            toast(`已收回「${e.company}」，之後匯入名單會再出現`);
          } }));
          acts.append(...phoneSearchLinks(e.company, ''));
        }
        row.append(acts);
        list.append(row);
      });
      if (!live.length) list.append(el('p', { className: 'muted', textContent: q ? '沒有符合的公司。' : '目前沒有排除任何公司。' }));
    };
    /*
     * 整批放回（使用者：「過往那些沒電話被刪掉的名單能把我重新比對一次再加回來嗎」）：
     * 查到電話的一次放回名單。以前刪的沒記原因，所以先列名字確認；不要的先按那家的「還是不要」。
     */
    const allBtn = el('button', { className: 'btn btn-primary excluded-all', type: 'button', hidden: true });
    allBtn.onclick = async () => {
      const todo = rows.filter((e) => !e.gone && phones.has(e.id) && hit(e));
      if (!todo.length) return;
      const names = todo.slice(0, 30).map((e) => `・${e.company}（${phones.get(e.id).tel}）`).join('\n');
      const ok = await askConfirm(`把查到電話的 ${todo.length} 家放回名單？下次聯絡日排今天。\n\n${names}${todo.length > 30 ? `\n…還有 ${todo.length - 30} 家` : ''}\n\n`
        + '以前刪掉的沒記原因，裡面如果有當初就不要的，先取消、按那家的「還是不要」再來。', { okText: `全部放回（${todo.length} 家）` });
      if (!ok) return;
      allBtn.disabled = true; allBtn.textContent = '放回中…';
      const ids = [];
      for (const e of todo) {
        try { const id = await putBackExcluded(e, phones.get(e.id), { quiet: true }); if (id) ids.push(id); e.gone = true; } catch (err) { console.error(err); }
      }
      await refreshDeleted();
      await reload(); render(); scheduleSync();
      if (ids.length) checkNewRecords(ids);
      draw();
      toast(`已放回名單 ${todo.filter((e) => e.gone).length} 家，都帶著公開資料查到的電話`);
    };
    const drawAll = () => {
      const n = rows.filter((e) => !e.gone && phones.has(e.id) && hit(e)).length;
      allBtn.hidden = !n;
      allBtn.disabled = false;
      allBtn.textContent = q ? `搜尋到、查到電話的 ${n} 家全部放回名單` : `查到電話的 ${n} 家全部放回名單`;
    };
    status.after(allBtn);
    const redraw = draw;
    draw = () => { redraw(); drawAll(); };
    draw();
    try { phones = await phonesOfExcluded(rows); } catch (err) { console.error(err); }
    status.textContent = `共 ${rows.length} 家。${phones.size ? `其中 ${phones.size} 家在公開資料查到電話了。` : '公開資料裡還查不到這些公司的電話。'}`;
    draw();
  }
  window.openExcluded = openExcluded;

  /** 採用某個店家的電話：存成編輯覆蓋（跟手動改電話一樣），並記下來源。 */
  async function adoptPlacePhone(r, p) {
    const st = state.userStates.get(r.id) || {};
    const edits = { ...(st.edits || {}), phoneRaw: p.phone };
    await saveState(r.id, {
      edits, editsAt: Date.now(),
      phoneSource: { name: p.name, address: p.address, maps: p.maps, website: p.website, at: Date.now(), ...(p.kind ? { kind: p.kind } : {}) },
    });
  }

  function openPlacesSetup(after) {
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: 'Google 地圖找電話：API 金鑰' }));
    host.append(el('p', { className: 'muted', textContent: '金鑰存在這台裝置的瀏覽器裡，不進同步檔。查詢是從你的瀏覽器直接送去 Google，只送公司名與地址。' }));
    const input = el('input', { type: 'text', className: 'paste-box', placeholder: 'AIza…', value: placesKey(), autocomplete: 'off', spellcheck: false });
    host.append(el('label', { className: 'rule-field' }, [el('span', { textContent: 'API 金鑰' }), input]));
    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: '儲存' });
    const clear = el('button', { className: 'btn', type: 'button', textContent: '清除' });
    save.onclick = () => {
      const v = input.value.trim();
      if (!/^AIza[0-9A-Za-z_-]{20,}$/.test(v)) { toast('金鑰看起來不對，應該以 AIza 開頭'); return; }
      try { localStorage.setItem(PLACES_KEY, v); } catch (e) { toast('這個瀏覽器不讓網頁存東西'); return; }
      $('#editor').hidden = true;
      toast('已儲存金鑰');
      if (after) after();
    };
    clear.onclick = () => { try { localStorage.removeItem(PLACES_KEY); } catch (e) { /* 無痕 */ } input.value = ''; toast('已清除'); };
    host.append(el('div', { className: 'card-actions' }, [save, clear]));
    host.append(el('details', { className: 'sync-help' }, [
      el('summary', { textContent: '怎麼拿金鑰（跟雲端同步用同一個 Google Cloud 專案就好）' }),
      el('ol', {}, [
        el('li', {}, [document.createTextNode('到 '), el('a', { href: 'https://console.cloud.google.com/apis/library/places-backend.googleapis.com', target: '_blank', rel: 'noopener', textContent: 'Google Cloud 主控台 → API 程式庫' }), document.createTextNode('，啟用 '), el('strong', { textContent: 'Places API (New)' }), document.createTextNode('（要開啟計費帳戶，每月有 US$200 免費額度）。')]),
        el('li', { textContent: '「憑證 → 建立憑證 → API 金鑰」。' }),
        el('li', {}, [document.createTextNode('編輯金鑰：「應用程式限制」選'), el('strong', { textContent: '網站' }), document.createTextNode('，加入這個網站的網址（例如 '), el('code', { textContent: `${location.origin}/*` }), document.createTextNode('）；「API 限制」只勾 Places API (New)。這樣金鑰被抄走也沒用。')]),
        el('li', { textContent: '把金鑰貼到上面，儲存。' }),
      ]),
      el('p', { className: 'muted', textContent: '費用：含電話欄位的文字搜尋每千次約 US$32，Google 每月送 US$200 額度（約六千次）。' }),
    ]));
    $('#editor').hidden = false;
  }

  /** 詳細頁上的那一小塊：找、看結果、採用或刪。 */
  /*
   * 沒電話的：一鍵去 Google、地圖、104、1111 找，找到了直接貼回來存。（商工登記那顆拿掉了：沒有電話、又把那排撐到換行，使用者說不好看）
   * 使用者：「新增的名單有些撈不到電話，我都需要透過 google 去他的官網或求職平台上找電話」——
   * 清冊、動保、稅籍本來就沒電話，貿易署電話表對不到的只能人找；這裡省掉打字搜尋跟開編輯視窗那幾步。
   */
  /** 找電話的那幾顆連結（分頁的卡片也用：global.phoneSearchLinks） */
  function phoneSearchLinks(company, address) {
    const q = encodeURIComponent(company || '');
    const stop = (e) => e.stopPropagation();
    const link = (text, href, title) => el('a', { className: 'btn btn-tiny', href, target: '_blank', rel: 'noopener', textContent: text, title, onclick: stop });
    return [
      link('Google', `https://www.google.com/search?q=${q}+%E9%9B%BB%E8%A9%B1`, '搜「公司名 電話」'),
      link('地圖', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${company || ''} ${address || ''}`.trim())}`, 'Google 地圖'),
      link('104', `https://www.google.com/search?q=site%3A104.com.tw+${q}`, '104 上的公司頁'),
      link('1111', `https://www.google.com/search?q=site%3A1111.com.tw+${q}`, '1111 上的公司頁'),
    ];
  }
  window.phoneSearchLinks = phoneSearchLinks;
  window.placesLookup = placesLookup;   // 商行分頁「幫篩出來的找電話」用同一條 Google 地圖查法
  window.placesKey = placesKey;
  window.copyDot = copyDot;   // 分頁的卡片也要一顆複製公司名稱的點
  // 找名單各分頁電話後面的複製鈕（使用者：「在找名單所有分頁的名單電話後都新增複製紐」）：複製純數字，貼到撥號鍵盤直接可用
  window.copyTel = (tel) => { const d = String(tel || '').replace(/[^\d#]/g, ''); return d ? copyDot(d, `複製電話 ${tel}`, `已複製 ${d}`) : ''; };
  function phoneSearchRow(r, opts = {}) {
    const stop = (e) => e.stopPropagation();
    const input = el('input', { type: 'tel', className: 'phone-paste', placeholder: '找到了貼這裡，Enter 存', autocomplete: 'off', onclick: stop });
    input.onkeydown = async (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      const v = input.value.trim();
      if (!v) return;
      const st = state.userStates.get(r.id) || {};
      await saveState(r.id, { edits: { ...(st.edits || {}), phoneRaw: v }, editsAt: Date.now() });
      await reload(); render(); scheduleSync(); toast(`已填入 ${v}`);
      if (opts.detail) openDetail(r.id);
    };
    // 有電話的不用輸入框（使用者：「無論有無電話都要有，有電話的話就不用後面那個輸入框，把『找電話：』刪掉」）
    return el('div', { className: 'card-actions phone-search', onclick: stop }, [
      ...phoneSearchLinks(r.company, r.address),
      r.phones && r.phones.length ? '' : input,
    ]);
  }

  function phoneFinder(r) {
    const box = el('div', { className: 'phone-finder' });
    box.append(phoneSearchRow(r, { detail: true }));
    // 版本 447：「用 Google 地圖找電話」拿掉了（10 月按 2 次、11 月 0 次；每日新名單版本 428 起不再挑沒電話的）。
    // 上面那排 Google／地圖／104 的搜尋連結照留；「找不到電話，先收起來」在「刪除這筆」裡本來就有。
    return box;
  }

  /*
   * 同一筆的存檔要排隊（版本 466）。
   *
   * 下面是「讀資料庫當下那一列 → 合併 → 整列寫回」，中間有 await。同一筆同時被兩個背景動作存
   * （新增客戶後的商工登記查核、查董監事的法人股東）時，兩邊都先讀到舊的那一列，後寫的把先寫的蓋掉：
   * 剛記下的「查核時間／查不到的原因」不見了，詳細頁又變回「未查核」。
   * 線上測試（test-registry-newrec.js）偶爾掛就是這個；本機連不到法人股東的來源，那一支不會存檔，所以重現不了。
   * 做法：每筆一條佇列，前一個存完才輪下一個；前一個失敗不擋後面的。
   */
  const saveQueue = new Map();   // recordId → 這一筆最後一個存檔的 promise
  function saveState(recordId, patch, opts) {
    const prev = saveQueue.get(recordId) || Promise.resolve();
    const next = prev.catch(() => {}).then(() => saveStateNow(recordId, patch, opts));
    saveQueue.set(recordId, next);
    next.catch(() => {}).then(() => { if (saveQueue.get(recordId) === next) saveQueue.delete(recordId); });
    return next;
  }
  window.saveStateForTest = (recordId, patch) => saveState(recordId, patch);   // 測試用：同時存兩次看會不會互相蓋掉
  async function saveStateNow(recordId, patch, { soft = false } = {}) {
    /*
     * 合併的底稿要用「資料庫裡當下那一列」，不能只用記憶體裡的副本。
     *
     * 這一列是整列覆寫的，而同一列會有好幾個人寫：背景的商工登記更新（每筆都會
     * 記查核時間）、另一個分頁、同步完成後的重載。拿舊副本整列寫回去，中間別人
     * 寫進去的欄位就這樣消失——使用者看到的是「剛連好的關係企業自己不見了」。
     * 讀一次 IndexedDB 很便宜，正確性比較重要。
     */
    let base = state.userStates.get(recordId) || { recordId };
    try {
      const fresh = await window.Store.getState(recordId);
      if (fresh) base = fresh;
    } catch (e) { /* 讀不到就用記憶體那份，至少別讓存檔整個失敗 */ }
    // updatedAt 要在這裡明確蓋掉：舊狀態本身就帶著上一次的 updatedAt，
    // 展開之後它會蓋過 Store.setState 補的 Date.now()，時間戳永遠停在第一次。
    /*
     * 每個欄位各自記改動時間（fieldAt）。
     *
     * 同步合併原本整筆看 updatedAt 誰新誰贏，只有編輯、連結、提醒幾個欄位另外看自己的時間戳。
     * 手機在提醒列按「完成」（dueDoneOn）存進本機，幾秒後同步拉到電腦那份——電腦背景的商工登記更新
     * 每筆都會寫 regAt、updatedAt 變成更新的——整筆被電腦那份蓋回來，「完成」就不見了，使用者得按兩三次
     * （「每次我要調整今日提醒的部分，都需要按個兩三次系統才會紀錄」）。有了 fieldAt，合併時每個欄位各自比。
     */
    const now = Date.now();
    const fieldAt = { ...(base.fieldAt || {}) };
    /*
     * soft（版本 339）：程式自己動的（照上限重排），欄位時間不往前推。
     * 使用者 10/14 下午在手機把下次聯絡日改成 10/21，電腦的網站開著一整天沒拉雲端，0:00 用舊資料重排，
     * 把它看到的 10/14 挪到 10/15、欄位時間蓋成 0:00，比手機的下午新，合併時就把使用者改的洗掉了
     * （「我填的是 10/21，但今天打開系統看怎麼又跳回 10/15」）。程式動的不蓋時間，使用者親手改的永遠比較新。
     */
    if (!soft) Object.keys(patch).forEach((k) => { fieldAt[k] = now; });
    const merged = { ...base, ...patch, recordId, updatedAt: now, fieldAt };
    /*
     * 改過的欄位（edits）逐欄記時間（editsFieldAt，版本 611）：同步合併時才分得出「手機改電話、電腦改負責人」，
     * 不會整包二選一丟掉一邊。第一次記的時候，原本就在 edits 裡的欄位補上舊的 editsAt。
     */
    if ('edits' in patch) {
      const was = base.edits || {}; const will = patch.edits || {};
      const eAt = base.editsFieldAt ? { ...base.editsFieldAt } : Object.fromEntries(Object.keys(was).map((k) => [k, base.editsAt || 0]));
      new Set([...Object.keys(was), ...Object.keys(will)]).forEach((k) => { if (was[k] !== will[k]) eAt[k] = now; });
      merged.editsFieldAt = eAt;
    }
    await window.Store.setState(merged);
    state.userStates.set(recordId, merged);
    touch();
    return merged;
  }

  /* ------------------------------------------------------------------
   * 同一老闆的多家公司
   *
   * 業務的客戶常常一個人名下好幾家公司（股份有限公司＋有限公司、母公司＋子公司），
   * 打一通電話談的是整組，但名單上是好幾張卡片。做法：
   *   - 使用者自己把公司連成一組。不猜：曾經拿同負責人、同 KEYMAN 當候選，
   *     結果 KEYMAN 欄位塞著「2023」這種東西，八家毫不相干的公司被列成候選，
   *     使用者說根本是不同負責人。所以視窗就是列出名單內全部企業＋搜尋，自己勾。
   *   - 組別記在每筆的追蹤狀態裡（group + groupAt），跟編輯內容一樣有自己的
   *     時間戳，雲端合併時才不會被一通電話的紀錄洗掉。
   *   - 記通話時可以一次記到整組：每家各寫一則紀錄、各自更新狀態，這樣任何
   *     一家單獨看都是完整的。
   * ------------------------------------------------------------------ */
  /*
   * 每一筆的實際組別。
   *
   * 連結時每家都記 group（組別）與 groupIds（整組成員）。曾經發生 A 連了 B、
   * B 那邊卻沒顯示：B 的組別欄位被別的來源蓋掉了。所以組別不只看自己那份，
   * 別家的成員名單裡有我、而我沒有更新的「解除」紀錄，就一樣算同組——
   * 兩邊互相備援，任何一家還留著就補得回來。
   */
  let groupMapKey = '';
  let groupMapCache = new Map();
  function groupMap() {
    const key = String(dataVersion);
    if (groupMapKey === key) return groupMapCache;
    const exists = (id) => state.records.some((x) => x.id === id);
    const map = new Map();
    state.userStates.forEach((st, id) => { if (st.group && exists(id)) map.set(id, st.group); });
    state.userStates.forEach((st) => {
      if (!st.group || !Array.isArray(st.groupIds)) return;
      st.groupIds.forEach((id) => {
        if (map.has(id) || !exists(id)) return;
        const own = state.userStates.get(id);
        // 自己有比對方更新的「解除連結」紀錄，就尊重解除，不補
        if (own && (own.groupAt || 0) > (st.groupAt || 0)) return;
        map.set(id, st.group);
      });
    });
    groupMapKey = key;
    groupMapCache = map;
    return map;
  }
  function groupMembers(r) {
    if (!r.group) return [];
    const out = [];
    groupMap().forEach((group, id) => { if (group === r.group && id !== r.id) out.push(id); });
    return out.map((id) => view(state.records.find((x) => x.id === id)));
  }

  /*
   * 整組的訪談紀錄。
   *
   * 關係企業是同一個老闆，打一通電話談的是整組，所以訪談紀錄互通：
   * 網站上記的通話（自己的＋同組其他家的，同內容只算一次）與各家名單檔的訪談內容
   * 合成一份，詳細頁的時間軸、往來情形、拜訪、KEYMAN 判讀都看這一份。
   */
  function groupPeerIds(recordId) {
    const map = groupMap();
    const group = map.get(recordId);
    if (!group) return [];
    const out = [];
    map.forEach((g, id) => { if (g === group && id !== recordId) out.push(id); });
    return out;
  }
  function notesBundle(record) {
    const peers = groupPeerIds(record.id);
    const nameOf = (id) => { const x = state.records.find((y) => y.id === id); return x ? x.company : ''; };
    const seen = new Set();
    const logs = [];
    const take = (l, company) => {
      const key = `${l.date}|${l.text || ''}|${l.outcome || ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      logs.push({ ...l, company });
    };
    state.logs.filter((l) => l.recordId === record.id).forEach((l) => take(l, ''));
    peers.forEach((id) => state.logs.filter((l) => l.recordId === id).forEach((l) => take(l, nameOf(id))));
    logs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const logText = logs.filter((l) => l.text).map((l) => `${(l.date || '').replace(/-/g, '/')} ${l.text}`).join('\n');
    const peerNotes = peers.map((id) => { const x = state.records.find((y) => y.id === id); return x && x.notesRaw ? x.notesRaw : ''; }).filter(Boolean);
    const text = [logText, record.notesRaw || '', ...peerNotes].filter(Boolean).join('\n');
    return { logs, text, peers, nameOf };
  }

  async function setGroup(ids, group) {
    const at = Date.now();
    for (const id of ids) await saveState(id, { group: group || undefined, groupIds: group ? ids : undefined, groupAt: at });
  }

  function openGroupEditor(r, opts) {
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: `連結同一老闆的公司：${r.company}` }));
    host.append(el('p', { className: 'muted',
      textContent: '從名單裡勾選跟這家同一個老闆的公司（可搜尋）。連結後卡片會互相標示，記通話時可以一次記到整組。' }));

    const members = groupMembers(r);
    const picked = new Set(members.map((m) => m.id));
    const chosenBox = el('div', { className: 'chips' });
    const listBox = el('div', { className: 'group-list group-list-mine' });

    const rowFor = (x) => {
      const cb = el('input', { type: 'checkbox' });
      cb.checked = picked.has(x.id);
      cb.onchange = () => { cb.checked ? picked.add(x.id) : picked.delete(x.id); paintChosen(); };
      const meta = [x.owner && `負責人 ${x.owner}`, x.keyman && `KEYMAN ${x.keyman}`, x.city].filter(Boolean).join('　');
      return el('label', { className: 'group-row' }, [cb,
        el('span', {}, [el('strong', { textContent: x.company }), el('small', { className: 'muted', textContent: meta })])]);
    };
    const paintChosen = () => {
      chosenBox.textContent = '';
      [...picked].forEach((id) => {
        const x = state.records.find((y) => y.id === id);
        if (x) chosenBox.append(el('span', { className: 'chip', textContent: x.company }));
      });
      if (!picked.size) chosenBox.append(el('span', { className: 'muted', textContent: '（還沒選任何公司）' }));
    };
    const paintList = (q) => {
      listBox.textContent = '';
      const terms = q.trim().split(/\s+/).filter(Boolean);
      let shown = 0;
      const show = (x) => { listBox.append(rowFor(x)); shown++; };
      // 已連結的先列，接著是名單內全部企業（照名稱排），有打字就只列符合的
      members.forEach(show);
      // 勾起來的不要從清單消失：搜尋一打字就整列不見，看起來像沒勾到
      const rest = allViews()
        .filter((x) => x.id !== r.id && !members.some((m) => m.id === x.id) && terms.every((t) => x.blob.includes(t)))
        .sort((a, b) => a.company.localeCompare(b.company, 'zh-Hant'));
      rest.forEach(show);
      if (!shown) listBox.append(el('p', { className: 'rule-note', textContent: '找不到符合的公司。' }));
    };
    const search = el('input', { type: 'search', placeholder: '搜尋公司名稱、負責人、統編…' });
    search.style.width = "100%";
    search.oninput = () => paintList(search.value.toLowerCase());

    /*
     * 打關係企業的公司名，從商工登記把它抓進名單再連結。
     *
     * 原本只能從「已經在名單裡的公司」勾——可是關係企業常常根本不在名單上（那家沒有
     * 出現在任何一份開發名單裡），所以要嘛連不到，要嘛得先自己切出去手動新增一筆、
     * 統編地址一個一個打，再回來連。
     *
     * 這裡不猜、也不幫忙找：是使用者自己知道那家是關企才打名字進來的。網站要做的只是
     * 照名字去商工登記把統編、負責人、資本總額、地址抓回來，省下手打，並且確保抓到的
     * 是登記上的正確資料。查法就是網站每天在用的那條「用名稱查」（Company_Name like，
     * 台／臺兩種寫法都試），確定通。
     *
     * 仍然列出查到的每一家讓使用者按一下確認：同名或名字相近的公司是有的，
     * 統編、負責人、地址擺出來，勾哪一家由人決定。
     */
    const newPicks = new Map();          // 名單外要一起加進來的：統編或名稱 → 登記資料
    const regBox = el('div', { className: 'group-registry' });
    const regNote = el('p', { className: 'rule-note' });
    const regList = el('div', { className: 'group-list group-list-found' });
    const kwInput = el('input', {
      type: 'search', className: 'paste-box',
      placeholder: '登記全名或統一編號（簡稱查不到；兩個一起貼也可以）',
    });
    const regBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '查商工登記並加入' });

    const sameAsListed = (c) => state.records.find((x) => sameCompany(x, { company: c.name, taxId: c.taxId }));
    const isSelf = (c) => { const x = sameAsListed(c); return !!x && x.id === r.id; };
    const regRow = (c) => {
      const already = sameAsListed(c);
      const self = !!already && already.id === r.id;
      const key = String(c.taxId || c.name);
      // 版本 763：以前從名單刪掉過的（公司排除）。自己打統編來連就是要它回來，講清楚、按了就放回來再連
      const wasGone = !already && !!window.deletedCompany(c.name, c.taxId);
      const bits = [
        c.taxId && `統編 ${c.taxId}`,
        c.owner && `負責人 ${c.owner}`,
        c.capital && `資本總額 ${kComma(c.capital)} 仟元`,
        c.status,
        c.address,
      ].filter(Boolean).join('　');
      const info = (tag) => el('span', {}, [
        el('strong', { textContent: c.name || '（無名稱）' }),
        el('small', { className: 'muted', textContent: bits }),
        el('small', { className: 'muted', textContent: tag }),
      ]);
      /*
       * 查到的就是正在看的那一家時，不要畫成「已勾選的核取方塊」。
       *
       * 原本是打勾＋停用，使用者看到的是一個藍色勾勾配「就是這一家」——
       * 實際回報是「這是什麼狀態，我還沒建立連結耶」。勾勾在這個畫面的意思是
       * 「會連結」，拿它來表示「這是你自己」等於講了反話。
       * 改成不放核取方塊，直接用一句話講清楚，並且告訴他下一步該打什麼。
       */
      if (self) {
        return el('div', { className: 'group-row is-self' }, [
          info('這就是你正在看的這一家（統編一樣），不是關係企業——請改打關係企業那一家的名稱或統編。'),
        ]);
      }
      /*
       * 查到的那一列直接給一顆按鈕，按下去就完成。
       *
       * 原本是勾核取方塊、再捲到視窗最底按「儲存連結」。使用者的話很直白：
       * 「別再讓我跳到下面去勾選，白忙一場」——而且上面那顆按鈕本來就寫著
       * 「查商工登記**並加入**」，卻只查不加入，等於說了不算。
       * 現在按一下就把這家加進名單、連結、存檔、關掉視窗，一次做完。
       */
      const go = el('button', {
        className: 'btn btn-tiny btn-primary', type: 'button',
        textContent: already ? '連結這一家' : wasGone ? '放回來並連結' : '加入並連結',
      });
      go.onclick = async () => {
        if (go.disabled) return;
        go.disabled = true;
        const was = go.textContent;
        go.textContent = '處理中…';
        if (already) picked.add(already.id); else newPicks.set(key, c);
        try {
          if (wasGone) await window.liftCompany(c.name, c.taxId);
          await save.onclick();
        } finally {
          go.disabled = false;
          go.textContent = was;
        }
      };
      return el('div', { className: 'group-row is-action' }, [
        info(already ? `已在名單（${already.source}）` : wasGone ? '你之前從名單刪掉過這一家；按了會放回名單再連結' : '名單裡沒有，會一起加進來'),
        go,
      ]);
    };

    regBtn.onclick = async () => {
      const kw = kwInput.value.trim();
      regList.textContent = '';
      newPicks.clear();
      if (!kw) { regNote.className = 'rule-verdict is-fail'; regNote.textContent = '請先填公司名稱或統一編號。'; return; }
      regBtn.disabled = true;
      const wasLabel = regBtn.textContent;
      regBtn.textContent = '查詢中…';
      regNote.className = 'rule-note';
      regNote.textContent = `正在用「${kw}」查商工登記…`;
      let res;
      try {
        // g0v 鏡像排第一：使用者那台官方的名稱查詢整條不通，只有鏡像查得到
        res = await window.Registry.lookupByKeyword(kw, { mirrorFirst: true });
      } catch (err) {
        res = { ok: false, reason: err && err.message ? err.message : String(err), attempts: [] };
      }
      regBtn.disabled = false;
      regBtn.textContent = wasLabel;
      if (!res.ok) {
        regNote.className = 'rule-verdict is-fail';
        regNote.textContent = '每一種寫法都查不到。'
          + (/查無資料/.test(res.reason || '')
            // 簡稱查不到是最常見的原因，而且使用者不會想到——登記比對的是全名
            ? '登記比對的是全名，簡稱查不到（像「台積電」要打「台灣積體電路製造股份有限公司」）。'
            : '');
        if (res.triedTaxId) regNote.textContent += `（你貼的統編 ${res.triedTaxId} 也查過了，一樣沒有）`;
        /*
         * 先做結論，再排版。
         *
         * 使用者已經連續幾輪對著一長串「查無資料」試不同的名字——那串東西對他沒有用，
         * 他要的是「那我現在該按哪裡」。所以先跑探測拿到結論，把真的可行的那條
         * （g0v 鏡像、或改用統編）放在最前面，一長串嘗試明細收到後面去。
         */
        const verdict = el('p', { className: 'rule-note', textContent: '正在確認「用公司名查」這條路通不通…' });
        regList.append(verdict);
        let probe;
        try { probe = await window.Registry.probeNameQuery(); } catch (e) { probe = { ok: false }; }
        if (probe.ok) {
          verdict.className = 'rule-note';
          verdict.textContent = `用公司名查是通的（拿「${probe.name}」試有查到）。`
            + `所以是「${kw}」這個寫法在商工登記上比不到。`
            + '最常見的原因是打了簡稱——登記比對的是全名，'
            + '像「台積電」就查不到，要打「台灣積體電路製造股份有限公司」。'
            + '也可能是登記全名多幾個字，或這家的登記狀態不是「核准設立」。改用統一編號最準。';
        } else {
          /*
           * 再問一次，才分得出兇手是誰。
           *
           * 「用公司名查不到」有兩個完全不同的原因，而前面的探測都分不出來：
           * 這支資料集本身不通，還是它活著、只是中文名稱這個條件比不到。
           * 拿**同一支資料集**配**統編**（純數字）去試——資料集一樣、代理一樣，
           * 只有「值是數字還是中文」不同，結果就直接指出是哪一個。
           */
          verdict.className = 'rule-verdict is-fail';
          verdict.textContent = '用公司名查不到，正在確認是資料集的問題還是查詢條件的問題…';
          let base;
          try { base = await window.Registry.probeBaseWithTaxId(); } catch (e) { base = { ok: false }; }
          if (base.ok) {
            verdict.textContent = '查出來了：「用名稱查的資料集」本身是通的'
              + `（同一支資料集用統編查得到，經由${base.label}），`
              + '但換成中文公司名就一律查無資料。也就是這支資料集不吃「用公司名查」這個條件。'
              + '這不是你打錯名字，換幾個名字都一樣。'
              + '這一次連 g0v 鏡像也沒有。可行的：直接貼統一編號（那條一直是好的）。'
              + '要修名稱這條，得換一支支援名稱查詢的資料集：⋯ 選單 →「從商工登記更新公司資料」→'
              + '「用名稱查的資料集網址」。';
          } else {
            verdict.textContent = '查出來了：「用名稱查的資料集」整支都不通'
              + `（連用統編查同一支資料集都查不到，統編 ${window.Registry.PROBE_TAXID}）。`
              + '這支資料集的編號可能已經失效。你的每日更新走的是另一支（用統編查的），所以沒受影響。'
              + '這一次連 g0v 鏡像也沒有。可行的：直接貼統一編號。'
              + '要修就到 ⋯ 選單 →「從商工登記更新公司資料」→「用名稱查的資料集網址」換一支。';
          }
        }
        const details = el('details', { className: 'proxy-guide' }, [
          el('summary', { textContent: `查詢明細（${(res.attempts || []).length} 次嘗試）` }),
        ]);
        const push = (node) => details.append(node);
        (res.attempts || []).forEach((a) => {
          push(el('p', { className: 'rule-note', textContent: `${a.label}：${a.reason}` }));
          if (a.body) push(el('p', { className: 'rule-note', textContent: `　　實際收到：${String(a.body).slice(0, 200)}` }));
          const link = a.upstream || a.url;
          if (link) {
            push(el('p', { className: 'rule-note' }, [
              document.createTextNode('　　'),
              el('a', { href: link, target: '_blank', rel: 'noopener', textContent: '在新分頁打開這個查詢網址' }),
            ]));
          }
        });
        push(el('p', { className: 'rule-note',
          textContent: '點開任何一個網址：那是你的瀏覽器直接連政府網站，不受跨網域限制。'
            + '看到 JSON 就是查詢語法對了、代理那段有問題；看到空白就是這個名稱在登記上查不到。' }));

        /*
         * 查不到也不要把人卡住。
         *
         * 使用者知道那家是關企、名字就在眼前，只是商工登記查不到而已。與其要他切出去
         * 手動新增一筆再回來連，不如就用他打的名字建一筆、直接連上——統編、資本額
         * 之後補（手動編輯，或哪天名稱查詢修好了再更新）。
         * 少了登記資料的那一筆，總比連不起來好。
         */
        const rawAdd = el('button', { className: 'btn btn-tiny', type: 'button', textContent: `直接用「${kw}」加入並連結` });
        rawAdd.onclick = () => {
          const taxId = (kw.replace(/[\s\u3000]/g, '').match(/\d{8}/) || [])[0] || '';
          const name = (taxId ? kw.replace(taxId, '') : kw).replace(/[\s\u3000]/g, '')
            .replace(/^[,，、/／|｜-]+|[,，、/／|｜-]+$/g, '');
          if (!name) { toast('只有統編沒有公司名，沒辦法直接加入'); return; }
          newPicks.set(taxId || name, { name, taxId, owner: '', address: '', capital: '' });
          rawAdd.disabled = true;
          rawAdd.textContent = '處理中…';
          // 按一下就做完，不要再叫人捲到下面按「儲存連結」
          save.onclick();
        };
        regList.append(el('p', { className: 'rule-note',
          textContent: '查不到也不用卡在這裡：可以直接用你打的名字建一筆並連結，'
            + '商工登記的欄位之後自己補就好。' }));
        regList.append(el('div', { className: 'card-actions' }, [rawAdd]));


        /*
         * 一鍵把診斷內容複製起來。
         *
         * 這幾輪都卡在同一件事：畫面上有答案，但那是一長串網址與 JSON，
         * 在手機上要逐段選取才能貼出來問人。整包複製就不用再轉述。
         */
        const copyBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '複製診斷內容' });
        copyBtn.onclick = async () => {
          const lines = [
            `查「${kw}」`,
            `版本 ${APP_VERSION}`,
            `用公司名查這條路：${probe.ok ? `通（${window.Registry.PROBE_NAME} 查得到）` : `不通（連 ${window.Registry.PROBE_NAME} 都查不到）`}`,
            // 網址也要一起複製：光看「查無資料」看不出送出去的是什麼寫法
            ...(res.attempts || []).map((a) => `${a.label}：${a.reason}${a.body ? `｜實際收到：${a.body}` : ''}`
              + `\n  ${a.upstream || a.url || ''}`),
          ];
          try {
            await navigator.clipboard.writeText(lines.join('\n'));
            toast('已複製診斷內容');
          } catch (e) { toast('複製失敗，請長按上面的明細自己選取'); }
        };
        details.append(el('div', { className: 'card-actions' }, [copyBtn]));
        regList.append(details);
        return;
      }
      regNote.className = 'rule-note';
      /*
       * 沒有名稱的那幾筆不要列。
       *
       * g0v 的搜尋結果混著公司、商號、分公司，欄位名稱各不相同，對不上就變成
       * 「（無名稱）統編 98270490」這種只有統編的列——那勾了也不知道是什麼公司，
       * 使用者看到只會覺得畫面怪怪的。名稱欄位已經多補了幾個候選，剩下真的沒有的就略過。
       */
      const nameless = res.companies.filter((c) => !c.name).length;
      res.companies = res.companies.filter((c) => c.name);
      const onlySelf = res.companies.length > 0 && res.companies.every(isSelf);
      regNote.textContent = onlySelf
        // 查到自己不是成功。還叫人「勾你要的那一家」只會讓人以為畫面壞了
        ? `查到的就是你正在看的這一家（${r.company}），不是關係企業。`
          + '要連結的是「另一家」——請打那一家的公司名或統編。'
        : `${res.label} 找到 ${res.companies.length} 家`
          + (res.used && res.used !== kw ? `（用「${res.used}」查到的）` : '')
          + (nameless ? `（另有 ${nameless} 筆沒有公司名稱，略過）` : '')
          + '。按你要的那一家旁邊的按鈕就完成，不用再捲到下面。'
          // 鏡像資料不是政府即時的，勾之前看一下統編
          + (res.source === 'g0v' ? '資料來自 g0v 社群鏡像、不是政府即時資料，勾之前看一下統編對不對。' : '');
      res.companies.forEach((c) => regList.append(regRow(c)));
      // 結果常常落在畫面外，捲進來才看得到——不然使用者以為按了沒反應
      const first = regList.querySelector('.group-row');
      if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center' });
      if (!res.companies.length) regList.append(el('p', { className: 'rule-note', textContent: '查不到。登記上的寫法可能不一樣，少打幾個字（例如只打「遠帆國際」）或改用統一編號再試。' }));
    };
    /*
     * 用負責人姓名查名下公司（使用者選「同一個老闆的其他公司」）：查到的照上面同一套列出來（已在名單的「連結這一家」、
     * 不在的「加入並連結」）。同名同姓的人很多，所以只列候選、不自動連。
     */
    const ownerName = String(r.owner || '').replace(/[\s\u3000]/g, '');
    const ownerBtn = ownerName && !window.Registry.maskedName(ownerName) ? el('button', { className: 'btn btn-tiny', type: 'button', textContent: `🔍 查負責人「${ownerName}」名下的公司` }) : '';
    if (ownerBtn) ownerBtn.onclick = async () => {
      regList.textContent = '';
      newPicks.clear();
      ownerBtn.disabled = true;
      regNote.className = 'rule-note';
      regNote.textContent = `正在用負責人「${ownerName}」查商工登記…`;
      let res;
      try { res = await window.Registry.companiesByOwner(ownerName); } catch (err) { res = { ok: false, reason: err && err.message ? err.message : String(err) }; }
      ownerBtn.disabled = false;
      if (!res.ok) {
        regNote.className = 'rule-verdict is-fail';
        regNote.textContent = `查不到：${String(res.reason || '').split('\n')[0]}`;
        if (res.upstream) regList.append(el('p', { className: 'rule-note' }, ['也可以自己在新分頁看：', el('a', { href: res.upstream, target: '_blank', rel: 'noopener', textContent: '打開這個查詢網址' })]));
        return;
      }
      const others = res.list.filter((c) => !isSelf(c));
      regNote.textContent = others.length
        ? `負責人「${ownerName}」名下還有 ${others.length} 家。同名同姓的人很多，看一下地址、產業對不對再連。`
        : `負責人「${ownerName}」名下只有這一家（或同名的都對不到）。`;
      others.forEach((c) => regList.append(regRow({ ...c, owner: ownerName })));
    };
    regBox.append(
      el('p', { className: 'muted', textContent: '名單外的關係企業：知道是哪一家就直接打公司名（或統編），商工登記的資料會一起帶進來。' }),
      el('div', { className: 'row' }, [kwInput, regBtn]), ownerBtn ? el('div', { className: 'card-actions' }, [ownerBtn]) : '', regNote, regList);
    // Enter 直接查，不用再去按按鈕
    kwInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); regBtn.click(); } });

    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: '儲存連結' });
    const cancel = el('button', { className: 'btn', type: 'button', textContent: '取消' });
    const unlink = el('button', { className: 'btn', type: 'button', textContent: '解除這家的連結' });
    unlink.hidden = !r.group;
    save.onclick = async () => {
      /*
       * 名單外的關係企業先加進名單，才有 id 可以連結。
       *
       * 來源寫「商工登記」，跟匯入的名單分得開；一樣要吃排除名單，不然
       * 一家自己刪掉的公司會從這裡溜回來。
       */
      if (newPicks.size) {
        const today = todayISO();
        const fresh = [...newPicks.values()].map((c) => {
          const taxId = String(c.taxId || '').replace(/\D/g, '');
          const rec = {
            id: window.Normalize.makeId('商工登記', c.name, taxId), source: '商工登記',
            company: c.name, aliases: [], taxId,
            grade: '', founded: c.founded || '', capital: c.capital || '', capitalPaid: c.capitalPaid || '',
            regChanged: c.regChanged || '',
            phoneRaw: '', phones: [], owner: c.owner || '', keyman: '', industry: '',
            nextDate: null, lastDate: null, addedDate: today, country: '台灣',
            address: c.address || '', addressActual: c.address || '',
            notesRaw: '', timeline: [], outcome: 'new', importedAt: Date.now(), regAt: Date.now(),
          };
          Object.assign(rec, window.Normalize.parseAddressAny('', rec.address));
          return rec;
        });
        const gone = await dropDeletedCompanies(fresh);
        if (gone.keep.length) {
          try {
            await window.Store.saveRecords(gone.keep);
            await reload();
          } catch (err) {
            console.error('加入關係企業失敗', err);
            toast(`名單外那幾家加不進去：${err && err.message ? err.message : err}。視窗留著，再按一次試試看。`);
            return;
          }
          gone.keep.forEach((x) => picked.add(x.id));
        }
        newPicks.clear();
        if (gone.dropped.length) {
          toast(`略過 ${gone.dropped.length} 家你先前刪掉的公司`);
          // 版本 763：要連的都被略過、原本也沒連任何一家，就停在這裡——接下去只會跳「已解除連結」，看不出為什麼沒連上
          if (!gone.keep.length && !picked.size && !members.length) return;
        }
      }
      const ids = [r.id, ...picked];
      // 把原本同組但這次沒勾的移出去
      const dropped = members.filter((m) => !picked.has(m.id)).map((m) => m.id);
      const group = picked.size
        ? (r.group || `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`)
        : '';
      /*
       * 寫完讀回來確認每一家都連上了。
       *
       * 連結是靠每一家各自存一個 group 欄位串起來的，少存到一家就等於沒連上，
       * 而且以前這裡沒有 try——寫入被瀏覽器擋下來時畫面完全沒反應，使用者會
       * 以為自己沒按到，實際上是白做一次。失敗就把視窗留著、講出原因。
       */
      let watchJoined = 0;
      try {
        if (dropped.length) await setGroup(dropped, '');
        if (picked.size) await setGroup(ids, group);
        else if (r.group) await setGroup([r.id], '');
        // 版本 710：連在一起的跟著進盯時機；解除的、組裡沒人帶頭的拿出來
        await watchGroupClean([...ids, ...dropped]);
        watchJoined = picked.size ? await watchGroupSync(ids) : 0;
        const states = await window.Store.allStates();
        const groupOf = (id) => (states.find((x) => x.recordId === id) || {}).group || '';
        const ok = picked.size
          ? ids.every((id) => groupOf(id) === group)
          : !groupOf(r.id);
        if (!ok) throw new Error('寫進去了但讀不回來');
      } catch (err) {
        console.error('儲存關係企業連結失敗', err);
        toast(`連結沒存起來：${err && err.message ? err.message : err}。視窗留著，再按一次試試看。`);
        return;
      }
      $('#editor').hidden = true;
      toast(picked.size ? `已連結 ${picked.size + 1} 家公司${watchJoined ? `，${watchJoined} 家跟著放進盯時機` : ''}` : '已解除連結');
      render();
      openDetail(r.id);
      scheduleSync();
    };
    unlink.onclick = async () => {
      const rest = members.map((m) => m.id);
      await setGroup([r.id], '');
      // 其他成員的成員名單也要更新，否則備援機制會把這家補回去
      if (rest.length > 1) await setGroup(rest, r.group); else if (rest.length === 1) await setGroup(rest, '');
      await watchGroupClean([r.id, ...rest]);   // 版本 710
      $('#editor').hidden = true;
      toast('已解除連結');
      render();
      openDetail(r.id);
      scheduleSync();
    };
    cancel.onclick = () => { $('#editor').hidden = true; };

    /*
     * 「名單外查詢」放在名單內清單的上面。
     *
     * 使用者說這個功能他比較常用。本來要連的關企多半就是他當下知道名字、但名單裡
     * 沒有的那一家；名單內的清單有好幾百列，擺在前面等於每次都要先捲過去。
     * 游標也直接落在查詢框，打開就能打字。
     */
    host.append(el('p', { className: 'muted', textContent: '目前選的：' }), chosenBox, regBox,
      el('p', { className: 'muted group-inlist', textContent: '名單內的公司：勾選要連在一起的。' }),
      search, listBox,
      el('div', { className: 'card-actions' }, [save, unlink, cancel]));
    paintChosen();
    paintList('');
    $('#editor').hidden = false;
    kwInput.focus();
    if (opts && opts.owner && ownerBtn) ownerBtn.click();
  }

  /*
   * 服務範圍：新竹以北加宜蘭都能服務，其中新北市這九個區是首要目標。
   * 範圍外的客戶依【一般組】行銷規範第(三)項要走協銷，卡片上先標出來，
   * 免得打到一半才發現。
   */
  const PRIORITY_DISTRICTS = new Set(['新莊區', '三重區', '林口區', '泰山區', '五股區',
    '八里區', '淡水區', '蘆洲區', '樹林區']);
  const SERVICE_CITIES = new Set(['臺北市', '新北市', '基隆市', '桃園市',
    '新竹市', '新竹縣', '宜蘭縣']);

  function territory(record) {
    const city = record.city || '';
    if (!city) return '';
    if (city === '新北市' && PRIORITY_DISTRICTS.has(record.district)) return '優先區域';
    return SERVICE_CITIES.has(city) ? '服務範圍' : '範圍外';
  }

  /**
   * 客戶規模看的是「資本總額」（仟元），不是實收資本額——中租的微企／一般組／
   * 大企部是照資本總額分的。名單上的 capital 就是資本總額（查商工登記時，
   * 總額查不到才會拿實收頂著）。見規則頁。
   */
  function capitalScale(record) {
    const value = Number(String(record.capital || '').replace(/[^\d.]/g, ''));
    if (!value) return '';
    const micro = window.Rules ? window.Rules.MICRO_CAPITAL_LIMIT : 5000;
    const large = window.Rules ? window.Rules.LARGE_CAPITAL_LIMIT : 500000;
    // 微企：未達 5,000 仟元（5,000 本身算一般組）
    if (value < micro) return '微企範疇';
    // 大企部：資本額達 500,000 仟元（含）
    if (value >= large) return '大企部範疇';
    return '一般組範疇';
  }
  /** 仟元的數字加千分位（「38000」→「38,000」；本來就有逗號、或不是數字的照原樣）（版本 530） */
  const kComma = (v) => { const t = String(v == null ? '' : v).trim(); return /^[\d,]+(\.\d+)?$/.test(t) ? Number(t.replace(/,/g, '')).toLocaleString('en-US', { maximumFractionDigits: 3 }) : t; };
  // 篩選晶片固定由小到大排，最後是沒填的；不跟著筆數浮動，位置才記得住
  const SCALE_ORDER = ['微企範疇', '一般組範疇', '大企部範疇', '未填資本額'];

  /*
   * 每次重繪都把幾百筆資料重新攤平一次，切換分頁與打字才會卡。
   * 這裡把整理好的資料快取起來，只有資料本身或日期變了才重算，
   * 順便把到期分組、客戶規模與搜尋索引一次算完，後面就不必重複計算。
   */
  let dataVersion = 0;
  let chattelVersion = 0;   // 動保清冊載好了就加一，allViews 才會重算每家的動保欄位
  let viewsKey = '';
  let viewsCache = [];
  const touch = () => { dataVersion += 1; };

  function allViews() {
    const key = `${dataVersion}|${todayISO()}|${chattelVersion}`;
    if (viewsKey === key) return viewsCache;
    const groupCount = new Map();
    groupMap().forEach((group) => groupCount.set(group, (groupCount.get(group) || 0) + 1));
    viewsCache = state.records.map((record) => {
      const v = view(record);
      v.groupSize = v.group ? (groupCount.get(v.group) || 0) : 0;
      v.bucket = dueBucket(v.nextDate);
      v.addedBucket = addedBucket(v.addedDate);
      v.blob = [v.company, v.aliases.join(' '), v.taxId, v.owner, v.keyman, v.industry,
        v.phoneRaw, v.address, v.addressActual, v.notesRaw, v.source, v.foreignCorps.length ? `境外法人 ${v.foreignCorps.join(' ')}` : ''].join(' ').toLowerCase();
      return v;
    });
    linkGroupDates(viewsCache);
    viewsCache.forEach((v) => { v.opp = oppOf(v); });
    watchMark(viewsCache);
    viewsKey = key;
    return viewsCache;
  }

  /*
   * 重新聯絡的時機（提醒列下面那條「🔁 換約時機」「📈 有新變化」、篩選「重新聯絡的時機」）。
   *
   * 換約時機：名單裡已經有的客戶，跟同業（租賃／融資，不是銀行、不是中租）的動保 3 個月內到期，
   *   而且 30 天內沒聯絡過——到期前是換約時機，這週該打。
   * 有新變化：標了無機會、或 90 天以上沒聯絡的，之後商工登記又有增資、遷址、換負責人等變更
   *   （120 天內、而且是在上次聯絡／標無機會之後）——當初沒機會，現在情況不一樣了。
   * 成交回訪（版本 475）：詳細頁填了成交日，滿 3 個月（到半年為止）而且這段期間還沒聯絡過——回訪、請客戶介紹同業或上下游。
   * 禁止推廣的不算；7 天內本來就排了下次聯絡日的也不算（已經在行程上了）。
   */
  const OPP_LABEL = { renew: '🔁 換約時機', fresh: '📈 有新變化', referral: '🤝 成交回訪', watch: '👁 盯時機' };
  const OPP_HINT = { renew: '跟同業的動保 3 個月內到期、30 天沒聯絡', fresh: '標了無機會或久沒聯絡，之後又增資、遷址、換負責人', referral: '成交滿 3 個月還沒回訪：問用得順不順、請他介紹同業或上下游', watch: '現在還不缺、之後可能缺的：平常不排、不吵，公開資料上有新事件才跳到今天要打' };
  /** 備註裡的「104 徵才中：N 件」「104 徵才中（N 件）」→ { count }（版本 410：每週池經每日新名單或合併頁加進來的，沒有 Mac 寫的狀態） */
  const hiringFromNotes = (rec) => { const t = String((rec && rec.notesRaw) || ''); const m = /104 徵才中[：（]\s*(\d+) 件/.exec(t); const f = /徵財務主管[：（]([^\n；）]+)/.exec(t); const g = /徵 AI 人才[：（]([^\n；）]+)/.exec(t); return m ? { count: Number(m[1]), at: 0, fromNotes: true, fin: f ? f[1].trim() : '', ai: g ? g[1].trim() : '' } : null; };
  const OPP_ORDER = ['renew', 'fresh', 'referral', 'watch'];
  /** 標案的決標日（Pcc.lookup 的 ym：y／m／d）→ 'YYYY-MM-DD'、'2026/10/27'；元 → '4,932 萬' */
  const awardIso = (a) => (a && a.ym && a.ym.d ? `${a.ym.y}-${String(a.ym.m).padStart(2, '0')}-${String(a.ym.d).padStart(2, '0')}` : '');
  const awardDateLabel = (a) => (a && a.ym ? `${a.ym.y}/${String(a.ym.m).padStart(2, '0')}${a.ym.d ? `/${String(a.ym.d).padStart(2, '0')}` : ''}` : '');
  const wanLabel = chattelMoney;   // 名稱沒改，顯示仟元
  const OPP_REG_KINDS = ['capitalUp', 'address', 'owner', 'other'];
  /*
   * 公開名單上看到的動靜（版本 461；使用者 11/30 問主力名單跟找名單的資訊有沒有串在一起，聽完哪些還沒串：「好照你說的做」）。
   * 以前名單上的客戶只有得標、動保、商工登記三種會回頭提醒；補助、新商辦／新廠、登記工廠、登記進出口、徵才擴編只在挑進來的當下寫進備註。
   * 這裡用統編去對各份名單（有載好的才對得到），回 [{ date: 'YYYY-MM' 或 'YYYY-MM-DD', label }]；要不要提醒由 oppOf 決定。
   */
  function pubEventsOf(tax) {
    const t = String(tax || '').replace(/\D/g, '');
    if (t.length !== 8) return [];
    const ev = [];
    const ymS = (ym) => (ym && ym.y ? `${ym.y}-${String(ym.m).padStart(2, '0')}` : '');
    const push = (date, label) => { if (date && label) ev.push({ date, label }); };
    try {
      const ind = window.Industry && window.Industry.lookup ? window.Industry.lookup(t) : null;
      if (ind) {
        if (ind.sbir) push(ymS(ind.sbir.ym), `拿到${(ind.kinds || []).includes('創業補助') && !(ind.kinds || []).includes('研發補助') ? '創業' : '研發'}補助`);
        if (ind.permit) push(ymS(ind.permit.ym), ind.permit.stage === '進駐' ? '進駐新商辦' : ind.permit.stage === '使照' ? `${ind.permit.use}剛蓋好` : `正在蓋${ind.permit.use}`);
        if (ind.newSite) push(ymS(ind.newSite.ym), `多了${ind.newSite.what}`);
        if (ind.moveIn) push(ymS(ind.moveIn.ym), '剛搬進新租辦公室');   // 版本 502
        if (ind.buyIn) push(ymS(ind.buyIn.ym), '剛買辦公室／廠辦');   // 版本 504
      }
      const fac = window.Factory && window.Factory.lookup ? window.Factory.lookup(t) : null;
      if (fac) push(ymS(fac.ym), '登記工廠');
      if (fac && fac.bought) push(ymS(fac.bought.ym), '剛買廠房');
      if (fac && fac.rented) push(ymS(fac.rented.ym), '剛租廠房');   // 版本 490
      const tr = window.Trade && window.Trade.factsOf ? window.Trade.factsOf(t) : null;
      if (tr && /^\d{4}-\d{2}$/.test(String(tr.ym || ''))) push(tr.ym, '登記進出口');
      const hi = window.Hire104 && window.Hire104.lookup ? window.Hire104.lookup(t) : null;
      if (hi && hi.grow && hi.growAt) push(hi.growAt, `徵才擴編 ${hi.grow.from}→${hi.grow.to} 件`);
      const gn = window.GovNews && window.GovNews.lookup ? window.GovNews.lookup(t) : null;   // 版本 535
      if (gn && gn.kind && /^\d{4}-\d{2}-\d{2}$/.test(String(gn.date || ''))) push(gn.date, `政府公告：${gn.kind}`);
      if (window.OpenFun && window.OpenFun.eventsOf) window.OpenFun.eventsOf(t).forEach((x) => push(x.date, x.label));   // 版本 536
    } catch (e) { console.error('公開名單的動靜', e); }
    return ev;
  }
  /** 這個動靜是不是在上次聯絡之後：有日的看日；只有月份的——比上次聯絡晚一個月以上才算，同一個月的要 30 天沒聯絡才算（分不出先後，剛聯絡完不吵） */
  const pubEventAfter = (date, last, sinceLast) => (!last ? true : date.length >= 10 ? date >= last : date > last.slice(0, 7) || (date === last.slice(0, 7) && sinceLast >= 30));
  /*
   * 盯時機（版本 572；使用者 2026/12/19 看了顧問會議的三項建議「三點都做」）。
   * 今年成交的多半是「現在就要錢」的事件型，其中一家是長期盯著、等到時機才談成的；以前名單打過一次就沉下去，
   * 沒有地方放「現在還不缺、之後可能缺」的公司。
   *   - 詳細頁、找名單合併頁按「👁 盯時機」：狀態記 watch { since, known }，下次聯絡日清掉（固定日期、約好回撥的不動），平常不排、不吵。
   *   - 新事件＝系統本來就在抓的公開資料上，這家多了一筆以前沒看過的（known 裡沒有的）：
   *     商工登記增資／遷址／換負責人、得標、得標變多、新的動保、訴訟（工程款／貨款／承攬報酬）、pubEventsOf 那一串
   *     （補助、新商辦／新廠、買或租廠房辦公室、登記工廠、登記進出口、徵才擴編、政府公告、預售屋），
   *     還有同董事長的上市櫃公司的重大訊息（資產設備／籌資／投資併購）與基本資料異動。不為這個功能新增資料來源。
   *   - 有新事件 → 列進提醒列「今天要打」，寫是什麼事件；按「完成」或記了通話＝看過了，之後再有新的才又跳。
   *   - 用「看過哪些」而不是日期比：實價登錄、判決這類資料晚一兩個月才公開，用日期比會漏。
   *     known 要等各份資料都載完才記（watchRefresh），不然晚載到的會被當成新的。
   * 只提醒，不改洽談狀態、分級；不動每日新名單的挑選與排序。
   */
  const WATCH_DAYS = 180;   // 事件本身超過半年的不提（剛公開的舊事件）
  const WATCH_REG_KINDS = ['capitalUp', 'address', 'owner'];
  const WATCH_SUIT_TYPE = { E: '工程款', G: '貨款', C: '承攬報酬' };
  const WATCH_NEWS_KINDS = { asset: '資產設備', fund: '籌資', deal: '投資併購' };
  const watchFailed = new Set();
  let watchLoaded = false; let watchRefreshing = null; let watchParent = null; let watchParentLoading = null;
  const slashIso = (d) => { const m = String(d || '').match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
  /** 同董事長的上市櫃公司（leads/listed/owners.json 用董事長姓名對，同名同姓會混）＋它們的重大訊息、基本資料異動 */
  function watchParentReady() {
    if (watchParent) return Promise.resolve(watchParent);
    if (watchParentLoading) return watchParentLoading;
    watchParentLoading = (async () => {
      const byTax = new Map(); const news = new Map(); const changes = new Map();
      const get = (f, v, kind) => fetch(`leads/listed/${f}?t=${v}`, { cache: 'force-cache' }).then((r) => (r.ok ? r[kind]() : null)).catch(() => null);
      const idx = await fetch(`leads/listed/index.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!idx) throw new Error('上市櫃資料抓不到');
      const v = encodeURIComponent(idx.generatedAt || ''); const dv = encodeURIComponent(idx.dailyAt || idx.generatedAt || '');
      const [own, text, nj, cj] = await Promise.all([get('owners.json', v, 'json'), get('companies.csv', v, 'text'), get('news.json', dv, 'json'), get('changes.json', v, 'json')]);
      if (own && text && window.Leads && window.Leads.parseCsv) {
        const t = window.Leads.parseCsv(text); const head = (t[0] || []).map((h) => String(h).replace(/^\uFEFF/, ''));
        const col = (n) => head.indexOf(n);
        const [iM, iC, iN, iS, iB] = [col('市場別'), col('公司代號'), col('公司名稱'), col('公司簡稱'), col('董事長')];
        t.slice(1).forEach((row) => {
          const boss = String(row[iB] || '').trim(); const code = String(row[iC] || '').trim();
          if (!boss || !code || !Array.isArray(own[boss])) return;
          own[boss].forEach((x) => { const id = String((x && x.taxId) || ''); if (!/^\d{8}$/.test(id)) return; if (!byTax.has(id)) byTax.set(id, []); byTax.get(id).push({ code, name: String(row[iS] || row[iN] || '').trim(), market: String(row[iM] || '').trim(), boss }); });
        });
      }
      ((nj && nj.items) || []).forEach((n) => { if (!news.has(n.code)) news.set(n.code, []); news.get(n.code).push(n); });
      ((cj && cj.items) || []).forEach((c) => { if (!changes.has(c.code)) changes.set(c.code, []); changes.get(c.code).push(c); });
      watchParent = { byTax, news, changes };
      return watchParent;
    })();
    watchParentLoading.catch(() => { watchParentLoading = null; });
    return watchParentLoading;
  }
  window.watchParentSet = (p) => { watchParent = p; };   // 測試用
  /*
   * 負責人是上市櫃老闆的提醒（版本 765；使用者 2026/12/31 自己加了兩家又刪掉，寫「負責人是上櫃公司…的老闆」→「好」）：
   * 這份對照（上市櫃董事長名下的其他公司）系統挑每日新名單時早就在用（排最後），他自己從名單池加的時候卻看不到。
   * 名單池的卡片、自己加進來的公司卡片與詳細頁標出來，加之前就看得到。只是提醒：不刪、不改狀態、不改排序。用董事長姓名對的，同名同姓會混，提示裡寫明。
   */
  const BOSS_LISTED_NOTE = '這家的負責人跟上市櫃公司的董事長同名（用姓名對的，同名同姓可能不是同一人）。只是提醒，要不要打你決定。';
  const bossListedText = (ps) => `🏢 負責人是上市櫃老闆（${ps[0].name}${ps.length > 1 ? ` 等 ${ps.length} 家` : ''}）`;
  const bossListedOf = (taxId) => { const ps = watchParent && watchParent.byTax.get(String(taxId || '').replace(/\D/g, '')); return ps && ps.length ? { text: bossListedText(ps), title: `${ps.slice(0, 5).map((x) => `${x.market}${x.name}（${x.code}）`).join('、')}。${BOSS_LISTED_NOTE}` } : null; };
  let bossListedAsked = false;
  // 名單上有自己加的公司才去載那份對照，載到了重畫一次
  function bossListedWarm() {
    if (bossListedAsked || watchParent) return;
    bossListedAsked = true;
    watchParentReady().then(() => afterIdle(render)).catch(() => {});
  }
  /** 這家同董事長的上市櫃公司 [{ code, name, market, boss }]（資料還沒載回 []） */
  const watchParentsOf = (v) => (watchParent && watchParent.byTax.get(String(v.taxId || '').replace(/\D/g, ''))) || [];
  /** 這家在公開資料上看得到的全部事件 [{ key, date, label }]；date 是 'YYYY-MM-DD'、'YYYY-MM' 或空字串 */
  function watchEventsOf(v) {
    const ev = []; const seen = new Set();
    const push = (key, date, label) => { if (!label || seen.has(key)) return; seen.add(key); ev.push({ key, date: date || '', label }); };
    const tax = String(v.taxId || '').replace(/\D/g, '');
    try {
      (v.regChanges || []).forEach((c) => {
        const k = (c.kinds || []).filter((x) => WATCH_REG_KINDS.includes(x));
        if (c.date && k.length) push(`登記|${c.date}|${k.join('+')}`, c.date, k.map((x) => REG_KIND_LABEL[x]).join('、'));
      });
      const aw = window.Pcc && window.Pcc.lookup ? window.Pcc.lookup(tax) : null;
      if (aw && aw.ym) { const d = awardIso(aw) || `${aw.ym.y}-${String(aw.ym.m).padStart(2, '0')}`; push(`得標|${d}`, d, `得標${aw.amount ? ` ${wanLabel(aw.amount)}` : ''}`); }
      (window.Pcc && window.Pcc.surgeLabelsOf ? window.Pcc.surgeLabelsOf(tax) : []).forEach((s) => push(`得標變多|${(s.match(/\d{3,4}/) || [''])[0]}`, '', s));
      (v.chattel || []).forEach((c) => {
        if (c.family === 'chailease' || c.dateOdd) return;
        const d = slashIso(c.startUse || c.start);
        push(`動保|${c.no || `${c.lender.name}|${c.start}`}`, d, `新的動保：${window.Chattel.lenderShort(c.lender.name)}${c.amount ? ` ${chattelMoney(c.amount)}` : ''}`);
      });
      const law = window.Lawsuit && window.Lawsuit.lookup ? window.Lawsuit.lookup(v.company) : null;
      if (law) {
        law.p.forEach((r) => push(`訴訟|p|${r.no}`, r.date, `告${r.others[0] ? ` ${r.others[0]} ` : '人'}要${WATCH_SUIT_TYPE[r.type] || '款項'}${r.kind === 'J' ? '（判決）' : r.kind === 'F' ? '（剛起訴）' : ''}`));
        law.d.forEach((r) => push(`訴訟|d|${r.no}`, r.date, `被${r.others[0] ? ` ${r.others[0]} ` : ''}告要${WATCH_SUIT_TYPE[r.type] || '款項'}${r.kind === 'J' ? '（判決）' : r.kind === 'F' ? '（剛起訴）' : ''}`));
      }
      (v.pubEvents || []).forEach((e) => push(`公開|${e.label}|${e.date}`, e.date, e.label));
      watchParentsOf(v).forEach((pa) => {
        ((watchParent.news.get(pa.code)) || []).forEach((n) => {
          const kind = window.Listed && window.Listed.newsKind ? window.Listed.newsKind(n.s) : '';
          if (!WATCH_NEWS_KINDS[kind]) return;
          push(`母公司訊息|${pa.code}|${n.d}|${n.t || ''}`, n.d, `同董事長的${pa.name}（${pa.market}）${WATCH_NEWS_KINDS[kind]}：${String(n.s || '').replace(/^[：:\s]+/, '').slice(0, 36)}`);
        });
        ((watchParent.changes.get(pa.code)) || []).forEach((c) => push(`母公司異動|${pa.code}|${c.d}|${c.field}`, c.d, `同董事長的${pa.name}（${pa.market}）${c.field}變更`));
      });
    } catch (e) { console.error('盯時機的事件', e); }
    return ev;
  }
  const watchDayOf = (date) => (date.length >= 10 ? date : date ? `${date}-01` : '');
  /** 沒看過的新事件（新到舊）；沒在盯、known 還沒記（各份資料沒載完）的回 [] */
  function watchHitsOf(v) {
    if (!v || !v.watch || !Array.isArray(v.watch.known)) return [];
    const known = new Set(v.watch.known);
    return watchEventsOf(v).filter((e) => !known.has(e.key) && (!e.date || -dayDiff(watchDayOf(e.date)) <= WATCH_DAYS))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }
  const watchHitText = (e) => `${e.label}${e.date ? ` ${e.date.length >= 10 ? regKindDateLabel(e.date) : e.date.replace('-', '/')}` : ''}`;
  /** allViews 算完 opp 之後：盯著的標上 watchHits、opp 多一個 'watch'（篩選、那一條按鈕、卡片共用）；有還沒記 known 的就去記 */
  function watchMark(views) {
    let todo = false;
    views.forEach((v) => {
      v.watchHits = [];
      if (!v.watch || offLimits(v)) return;
      v.watchHits = watchHitsOf(v);
      v.opp.push('watch');
      if (!watchLoaded || (!Array.isArray(v.watch.known) && !watchFailed.has(v.id))) todo = true;
    });
    if (todo && !watchRefreshing) setTimeout(watchRefresh, 0);
  }
  /** 把各份公開資料載完（本來開場就在背景載，這裡只是等），幫還沒記 known 的記下「現在已經有的事件」當底 */
  function watchRefresh() {
    if (watchRefreshing) return watchRefreshing;
    const ens = (m, f = 'ensureData') => (m && m[f] ? m[f]() : null);
    watchRefreshing = (async () => {
      await Promise.allSettled([ens(window.Chattel), ens(window.Factory), ens(window.Pcc), ens(window.Pcc, 'ensureSurge'), ens(window.Lawsuit), ens(window.Industry),
        ens(window.Trade), ens(window.Hire104), ens(window.GovNews), ens(window.OpenFun), watchParentReady()].filter(Boolean));
      watchLoaded = true;
      chattelVersion += 1;
      let saved = 0;
      for (const v of allViews().filter((x) => x.watch && !Array.isArray(x.watch.known))) {
        try { await saveState(v.id, { watch: { ...v.watch, known: watchEventsOf(v).map((e) => e.key) } }); saved += 1; } catch (e) { watchFailed.add(v.id); console.error('盯時機記不下來', e); }   // 存不進去的這次開著就不再自動試，免得一直重畫
      }
      if (saved) scheduleSync();
    })();
    // 版本 603：先放開再重畫。以前在還沒放開時重畫，重畫時才看到的（例如剛好在載資料時放進盯時機的）不會再記，known 就一直沒記
    watchRefreshing.finally(() => { watchRefreshing = null; render(); });
    return watchRefreshing;
  }
  /** 放進／拿出盯時機。放進去：清掉下次聯絡日（固定日期、約好回撥的不動），資料都載好了就當場記 known */
  async function setWatch(id, on, opts) {
    const v = allViews().find((x) => x.id === id);
    if (!v) return false;
    if (!on) {
      await saveState(id, { watch: null });
      await watchGroupClean([id, ...groupPeerIds(id)]);   // 版本 710：帶頭的那家拿出來，跟著進來的一起拿出來
      scheduleSync();
      return true;
    }
    // 版本 710：同老闆已經有一家在盯，這家按下去＝跟著那一家（聯絡日照舊）
    const head = v.watch || (opts && opts.own) ? null : watchHeadOf(v);
    if (head) { await watchFollow(v, head); scheduleSync(); return true; }
    const w = { since: (v.watch && v.watch.since) || todayISO() };
    if (watchLoaded) w.known = watchEventsOf(v).map((e) => e.key);
    // 版本 583：標「有機會」帶進來的（keepDate）是正在跟的客戶，下次聯絡日照舊排，盯時機只是多一條「有新事件就提前跳出來」
    const keepDate = (opts && opts.keepDate) || v.pinDate || (v.remindAt && v.remindAt > Date.now());
    await saveState(id, { watch: w, ...(keepDate ? {} : { nextDate: null }) });
    await watchGroupSync([id]);
    scheduleSync();
    return true;
  }
  /*
   * 同老闆連結的關係企業一起進盯時機（版本 710；使用者 2026/12/28「盯時機跟有機會的部分我發現關企沒有一起進來」）。
   * 「有機會」本來就整組共用，盯時機卻是一家一家記，同一個老闆只盯到其中一家，另一家增資、得標、買廠房就漏掉。
   *   - 帶頭的＝自己按盯時機（或標有機會）的那家；同組其他家跟著進來，watch 多記 from（帶頭那家的 id）。
   *   - 只寫 watch：每家自己的下次聯絡日、固定日期、洽談狀態、有沒有機會都不動。
   *   - 只認使用者自己連結的（group），不用負責人姓名猜——同名同姓的人很多。整組有禁止推廣的（offLimits）不放。
   *   - 自己把某一家拿出來的（watch 是 null）不會再放回去；帶頭的拿出來、解除連結，跟著進來的就一起拿出來（清成沒有，不是 null）。
   */
  const watchFromText = (v) => { const h = v.watch && v.watch.from && state.records.find((x) => x.id === v.watch.from); return h ? `跟著同老闆的「${view(h).company}」` : ''; };
  const watchOwn = (v) => !!(v && v.watch && !v.watch.from);
  /** 同組裡帶頭在盯的那家（不含自己） */
  const watchHeadOf = (v) => (v && v.group && !offLimits(v) ? allViews().find((x) => x.group === v.group && x.id !== v.id && watchOwn(x)) || null : null);
  async function watchFollow(v, head) {
    const w = { since: todayISO(), from: head.id };
    if (watchLoaded) w.known = watchEventsOf(v).map((e) => e.key);
    await saveState(v.id, { watch: w });
  }
  /** 把還沒進來的關係企業放進盯時機，回放了幾家。ids：只看這幾家所在的組，不給就全部 */
  async function watchGroupSync(ids) {
    const views = allViews();
    const only = ids ? new Set(views.filter((v) => ids.includes(v.id) && v.group).map((v) => v.group)) : null;
    const todo = views.filter((v) => {
      if (!v.group || v.watch || offLimits(v) || (only && !only.has(v.group))) return false;
      const st = state.userStates.get(v.id);
      return !(st && st.watch === null);   // 自己拿出來的不放回去
    }).map((v) => [v, watchHeadOf(v)]).filter(([, head]) => head);
    let n = 0;
    for (const [v, head] of todo) {
      try { await watchFollow(v, head); n += 1; } catch (err) { console.error('關係企業放進盯時機', err); }
    }
    return n;
  }
  /** 跟著進來、但同組已經沒有帶頭的（帶頭的拿出來了、解除連結了）：一起拿出來 */
  async function watchGroupClean(ids) {
    for (const v of allViews().filter((x) => x.watch && x.watch.from && (ids.includes(x.id) || ids.includes(x.watch.from)) && !watchHeadOf(x))) await saveState(v.id, { watch: undefined });
  }
  /** 每次同步完看一次：別台新連結的、舊版標的也補得到 */
  async function watchGroupAfterSync() {
    const n = await watchGroupSync();
    if (n) { render(); scheduleSync(); toast(`${n} 家關係企業跟著放進盯時機了：各自的下次聯絡日照舊`); }
    return n;
  }
  window.watchGroupSync = watchGroupSync;   // 測試用
  /** 同組其他家也有的新事件一起算看過（一通電話談的是整組） */
  async function watchGroupSeen(id) {
    const peers = new Set(groupPeerIds(id));
    for (const v of allViews().filter((x) => peers.has(x.id) && x.watchHits && x.watchHits.length)) await saveState(v.id, watchSeenPatch(v));
  }
  /** 提醒列一組只列一家：整組的新事件合在一起，別家的寫是哪一家，同一件事只算一次 */
  function watchRowHits(r, mates) {
    const seen = new Set(); const out = [];
    [r, ...mates.map((m) => m.r)].forEach((v) => (v.watchHits || []).forEach((e) => {
      if (seen.has(e.key)) return;
      seen.add(e.key);
      out.push(`${v.id === r.id ? '' : `${v.company}：`}${watchHitText(e)}`);
    }));
    return out;
  }
  /**
   * 標了「有機會」的都放進盯時機（版本 583；使用者 2026/12/20「我有標有機會的客戶都幫我放入盯時機中」）。
   * 只做一次：同步完（名單已經是雲端最新的）才跑，記號 chance-watch-rev 跟著同步，之後自己拿出盯時機的不會被放回去。
   * 只算自己標的（跟著同老闆帶過來的 chanceFrom 不算）、禁止推廣的不放；下次聯絡日照舊。
   * 這台還沒有任何「有機會」（新裝的、資料還沒下來）就先不記號，免得記號同步出去別台就不跑了。
   */
  async function chanceWatchRev583() {
    if (registryPref('chance-watch-rev') === '583') return 0;
    const views = allViews();
    if (!views.some((v) => v.chance === 'yes' && !v.chanceFrom)) return 0;
    let n = 0;
    for (const v of views.filter((x) => x.chance === 'yes' && !x.chanceFrom && !x.watch && !offLimits(x))) {
      try { await setWatch(v.id, true, { keepDate: true, own: true }); n += 1; } catch (err) { console.error('有機會放進盯時機', err); }
    }
    registryPref('chance-watch-rev', '583');
    if (n) { render(); toast(`標「有機會」的 ${n} 家放進盯時機了：下次聯絡日照舊，有新事件會提前跳到今天要打`); }
    return n;
  }
  window.chanceWatchRev583 = chanceWatchRev583;   // 測試用
  /*
   * 拿掉兩則不算拜訪的「約到拜訪」（版本 585；使用者 2026/12/17「留名片蓋章收件等不算拜訪」，2026/12/20「照你說的做」）：
   * 12/16 去收件蓋章、12/16 順路留名片那兩則，當時勾了約到拜訪，本週／本月拜訪多算兩場。
   * 跟行事曆按「拿掉」一樣，只把那則紀錄的約到拜訪取消，紀錄文字、下次聯絡日都不動。
   * 用紀錄的 uid 認（隨機編號，不是客戶資料）；只做一次，記號 visit-fix-rev 跟著同步。這台還沒有那兩則（資料還沒下來）就先不記號。
   */
  const VISIT_FIX_585 = ['108fca0c-fdbb-4ed2-8308-6c0b44454fdc', '01085282-9118-45e0-ba88-7896bd8e548b'];
  async function visitFixRev585() {
    if (registryPref('visit-fix-rev') === '585') return 0;
    const hits = (state.logs || []).filter((l) => l && VISIT_FIX_585.includes(l.uid));
    if (!hits.length) return 0;
    let n = 0;
    for (const l of hits.filter((x) => x.meeting)) {
      try { await window.Store.updateLog(l.logId, { meeting: false, meetingDate: '', meetingDepart: '', meetingArrive: '' }, l.uid); n += 1; } catch (err) { console.error('拿掉約到拜訪', err); return n; }
    }
    registryPref('visit-fix-rev', '585');
    if (n) { state.logs = await window.Store.allLogs(); touch(); render(); scheduleSync(); }
    return n;
  }
  window.visitFixRev585 = visitFixRev585;   // 測試用
  /** 看過了（提醒列按「完成」、記了通話）：現在有的事件都記進 known，之後再有新的才提醒 */
  const watchSeenPatch = (v) => (v && v.watch ? { watch: { ...v.watch, known: watchEventsOf(v).map((e) => e.key), seenAt: todayISO() } } : {});
  window.setWatch = setWatch; window.watchRefresh = watchRefresh; window.watchHitsOf = (id) => watchHitsOf(allViews().find((v) => v.id === id));   // 測試用
  /** 找名單合併頁按「👁 盯時機」：先照原本的流程加入名單，再放進盯時機（mix.js 加完、重新比對後呼叫） */
  window.watchAfterAdd = async (key, name) => {
    try { const m = mixMineOf()({ key: String(key || ''), name: String(name || '') }); if (m) { await setWatch(m.id, true); return true; } } catch (err) { console.warn('放不進盯時機', err); }
    return false;
  };
  function oppOf(r) {
    if (offLimits(r)) return [];
    const today = todayISO();
    if (r.nextDate && r.nextDate >= today && dayDiff(r.nextDate) <= 7) return [];
    if (r.nextDate && r.nextDate < today) return [];   // 逾期的本來就在待打清單上
    const out = [];
    const sinceLast = r.lastDate ? -dayDiff(r.lastDate) : Infinity;
    const peer = (r.chattel || []).find((c) => c.days != null && c.days >= 0 && c.days <= 92 && window.Chattel && window.Chattel.isPeerCase(c));
    if (peer && sinceLast >= 30) { out.push('renew'); r.oppRenew = peer; }
    // 長期追蹤中的（版本 496）跟標了無機會的一樣：等的就是情況變了，有增資、遷址、換負責人就提早提醒，不用等到排的那天
    const chanceNo = r.chance === 'no' || !!r.longTrack;
    const stale = r.outcome !== 'new' && sinceLast >= 90;
    if (chanceNo || stale) {
      const ref = [r.chance === 'no' && r.chanceAt ? isoOfMs(r.chanceAt) : '', r.longTrack ? r.longTrack.since || '' : '', r.lastDate || ''].filter(Boolean).sort().pop() || '';
      const ch = (r.regChanges || []).find((c) => c.date && (!ref || c.date > ref) && -dayDiff(c.date) <= 120
        && (c.kinds || []).some((k) => OPP_REG_KINDS.includes(k)));
      if (ch) { out.push('fresh'); r.oppFresh = ch; }
    }
    // 聯絡過之後又得標（版本 409）：決標日在最近一次聯絡當天或之後（公告隔天才進資料，所以當天也算）就提醒再聯絡——要付履約保證金、墊款
    if (!out.includes('fresh') && r.outcome !== 'new' && r.newAward && r.newAward.ym && r.newAward.ym.d) {
      const d = awardIso(r.newAward);
      if (d && (!r.lastDate || d >= r.lastDate) && -dayDiff(d) <= 120) { out.push('fresh'); r.oppFresh = { date: d, award: r.newAward }; }
    }
    // 聯絡過之後，公開名單上又有新動靜（版本 461）：補助、新商辦／新廠、登記工廠、登記進出口、徵才擴編。120 天內的才提醒，取最近的一個
    if (!out.includes('fresh') && r.outcome !== 'new') {
      const hit = (r.pubEvents || []).filter((e) => pubEventAfter(e.date, r.lastDate || '', sinceLast) && -dayDiff(e.date.length >= 10 ? e.date : `${e.date}-01`) <= (e.date.length >= 10 ? 120 : 150))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0];
      if (hit) { out.push('fresh'); r.oppFresh = { date: hit.date, pub: hit.label }; }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.dealWon || '')) {
      const sinceWon = -dayDiff(r.dealWon);
      const mark = addMonths(r.dealWon, 3);
      if (todayISO() >= mark && sinceWon <= 183 && (!r.lastDate || r.lastDate < mark)) out.push('referral');
    }
    return out;
  }
  /** 卡片、提醒列上的一句話：「新鑫 2026/12 到期」「增資 9/16」 */
  function oppText(r, kind) {
    if (kind === 'referral' && r.dealWon) return `${dateLabel(r.dealWon)} 成交`;
    if (kind === 'watch') return r.watchHits && r.watchHits.length ? watchHitText(r.watchHits[0]) : '等新事件';
    if (kind === 'renew' && r.oppRenew) return `${window.Chattel.lenderShort(r.oppRenew.lender.name)} ${String(r.oppRenew.end || '').slice(0, 7)} 到期`;
    if (kind === 'fresh' && r.oppFresh) {
      if (r.oppFresh.award) return `得標${r.oppFresh.award.amount ? ` ${wanLabel(r.oppFresh.award.amount)}` : ''} ${regKindDateLabel(r.oppFresh.date)}`;
      if (r.oppFresh.pub) return `${r.oppFresh.pub} ${r.oppFresh.date.length >= 10 ? regKindDateLabel(r.oppFresh.date) : r.oppFresh.date.replace('-', '/')}`;
      const k = (r.oppFresh.kinds || []).filter((x) => OPP_REG_KINDS.includes(x)).map((x) => REG_KIND_LABEL[x]).join('、');
      return `${k} ${regKindDateLabel(r.oppFresh.date)}`;
    }
    return '';
  }

  /*
   * 關係企業（手動連結的同老闆公司）的連動：日期、狀態、電話、有沒有機會。
   *
   * 打給老闆談的是整組，但通話可能只記在其中一家。整組以「最近聯絡日最晚的那家」
   * 為準：它的最近聯絡日與下次聯絡日套到每一家；它沒填下次聯絡日就取整組最晚的。
   *
   * 電話與「有沒有機會」也一起共享：同一個老闆，號碼常常只填在其中一家，
   * 談出來的意願也是整個老闆的事，不是某一家公司的事。
   *
   * 只影響顯示、篩選與排序，不改任何一家存起來的資料——解除連結就各自回到原樣。
   */
  function linkGroupDates(views) {
    const byGroup = new Map();
    views.forEach((v) => {
      if (!v.group) return;
      if (!byGroup.has(v.group)) byGroup.set(v.group, []);
      byGroup.get(v.group).push(v);
    });
    byGroup.forEach((members) => {
      if (members.length < 2) return;

      /*
       * 電話共享：自己沒號碼的，借同組有號碼的那家來用。
       *
       * 自己有號碼的一律用自己的——那才是這家公司的總機。借來的會標明來自哪一家，
       * 免得業務打過去說錯公司名。有號碼可打就不算「無電話」，資料完整度那組跟著改，
       * 不然會一直被列進「要補電話」的名單裡，可是根本補不到也不需要補。
       */
      const lender = members.find((m) => m.phones && m.phones.length);
      if (lender) {
        members.forEach((m) => {
          if (m.phones && m.phones.length) return;
          m.phones = lender.phones;
          m.phonesFrom = lender.company;
          m.phoneKind = 'yes';
        });
      }

      /*
       * 往來情形整組一致。
       *
       * 每一家都是拿「自己＋同組」的訪談合起來判讀，但判讀只看最新一則，而合起來的
       * 順序是自己的排前面——同一天兩家各記一則時，甲看到甲那則、乙看到乙那則，
       * 同一組就會一家寫「有跟中租往來」、另一家寫「沒有」。使用者看到的就是
       * 「關係企業的往來狀態沒有連動」。
       *
       * 改成整組取判讀日期最新的那一家；同一天就以「有往來」為準——本餘是事實，
       * 另一家沒提到不代表整組沒往來。判讀來自哪一家會寫在詳細頁上。
       */
      const dealLead = members.reduce((a, b) => {
        const da = (a.dealing && a.dealing.date) || '';
        const db = (b.dealing && b.dealing.date) || '';
        if (db !== da) return db > da ? b : a;
        return (b.dealingKind === 'active' && a.dealingKind !== 'active') ? b : a;
      });
      members.forEach((m) => {
        if (m.id === dealLead.id || m.dealingKind === dealLead.dealingKind) return;
        m.dealing = dealLead.dealing;
        m.dealingKind = dealLead.dealingKind;
        m.dealingFrom = dealLead.company;
      });

      /*
       * 有沒有機會共享：整組取最後標的那一次。
       *
       * 老闆說「有意願給資料評估」講的是他自己，不是某一家公司；在哪一家標的
       * 不該影響結果。改過主意的話以最新的為準（chanceAt），跟雲端合併同一套規則。
       */
      const marked = members.filter((m) => m.chance);
      if (marked.length) {
        const lead = marked.reduce((a, b) => ((b.chanceAt || 0) > (a.chanceAt || 0) ? b : a));
        members.forEach((m) => {
          if (m.id === lead.id) return;
          if (m.chance === lead.chance) return;
          m.chance = lead.chance;
          m.chanceFrom = lead.company;
        });
      }
      /*
       * 帶頭的那家：最近聯絡的。但禁止推廣的那家不帶頭（還有別家沒禁的話）——
       * 使用者回報：同老闆兩家，一家已停業被整批標禁止推廣，另一家跟著變成「禁止推廣」的樣子（outcome 被抄過去）、
       * 下次聯絡日也被洗掉，可是它本身沒被禁，「隱藏禁止推廣」藏不到它。禁打是一家一家判的，不該帶著整組走。
       */
      const live = members.filter((m) => !m.blocked);
      /*
       * 同老闆有一家標了禁止推廣：連結的其他家不再排、不再出現（版本 450；使用者 11/25 看到一家沒有自己電話、
       * 借的是同老闆那家的號碼，而那家已經禁止推廣：「關係企業以標註禁止撥打，這個就不應該再出現」）。
       * 只是不排、不列（offLimits），這一家自己的狀態、下次聯絡日、紀錄都沒改——不替使用者標記；要分開看就把連結拿掉。
       */
      const banned = members.find((m) => m.blocked);
      if (banned) live.forEach((m) => { m.groupBlocked = true; m.groupBlockedFrom = banned.company; m.groupBlockedAt = banned.blockedAt || ''; });
      const lead = (live.length ? live : members).reduce((a, b) => ((b.lastDate || '') > (a.lastDate || '') ? b : a));
      const lastDate = lead.lastDate || null;
      /*
       * 下次聯絡日整組一起動（版本 756；使用者 2026/12/30關係企業「下次聯絡日沒一起動」）。
       * 以前固定日期（📌）的那家不跟組走；版本 620 起自己選的日期都會自動固定，等於只要在兩家各記過一次，就再也不會連動，
       * 去過、打過的那一家還停在舊日期，繼續掛在今天要打。
       * 現在整組看同一個日期：自己定的（固定的、約了拜訪還沒去的）裡面最後改的那一家；都沒有才照最近聯絡的那家。
       * 定的那天之後（或同一天）整組已經聯絡過的，那個約定就算完成了，不再拿來用——除非是聯絡完才定的。
       * 改的時間看 fieldAt.nextDate：系統重排（soft）不會動到它，只有自己改的會。
       */
      const pool = live.length ? live : members;
      const today = todayISO();
      const groupIds = members.map((x) => x.id);
      const bookedOn = (m) => { const b = latestMeetLog(m.id); return !!(b && !isStoodLog(b) && m.nextDate && b.meetingDate === m.nextDate && m.nextDate >= today && !visitWent(b, groupIds)); };
      const setAt = (m) => { const st = state.userStates.get(m.id); return (st && st.fieldAt && st.fieldAt.nextDate) || 0; };
      const setter = pool.filter((m) => m.nextDate && (m.pinDate || bookedOn(m)) && (!lastDate || m.nextDate > lastDate || m.id === lead.id || setAt(m) > setAt(lead)))
        .reduce((a, b) => (!a || setAt(b) > setAt(a) || (setAt(b) === setAt(a) && b.id === lead.id) ? b : a), null);
      const src = setter || lead;
      const nextDate = src.nextDate || (setter ? null : pool.filter((m) => !m.pinDate || m.nextDate > (lastDate || '')).map((m) => m.nextDate).filter(Boolean).sort().pop()) || null;
      const srcPin = !!src.pinDate;
      members.forEach((m) => {
        if (m.blocked) return;   // 禁止推廣的那家：狀態、日期都不跟組（不會再排它）
        // 撥打狀態也跟著最近聯絡的那家：打給老闆談完，整組都算已聯絡
        if (lastDate && m.outcome !== lead.outcome) { m.outcome = lead.outcome; m.groupDatesFrom = lead.company; }
        if (m.id === src.id) { m.lastDate = lastDate; return; }
        if ((m.lastDate || null) === lastDate && (m.nextDate || null) === nextDate && !!m.pinDate === srcPin) return;
        m.groupDatesFrom = src.company;
        m.lastDate = lastDate;
        /*
         * 這家約了拜訪（最近一則勾約到拜訪的、約的那天就是它自己的下次聯絡日、還沒過）：跟固定日期一樣，下次聯絡日留自己的（版本 396）。
         * 不然在關係企業那家記一通、填了別天，整組的下次聯絡日跟著換，「約的那天＝下次聯絡日」對不上，
         * 行事曆與今天要打就看不到這次拜訪（使用者 10/28：「我明明今天有約訪的客戶，我只是透過他的關企去修改拜訪內容，就被刪掉了」）。
         * 存起來的資料本來就沒動，只是顯示時不再被組蓋掉。
         */
        if (bookedOn(m)) return;
        m.pinDate = !!(srcPin && nextDate);   // 跟著的那天是固定的就一起固定，重排、挪日才不會只動到其中一家
        if (m.timeHint && m.timeHint.due !== nextDate) m.timeHint = null;
        m.nextDate = nextDate;
        m.bucket = dueBucket(nextDate);
      });
    });
  }

  /*
   * 名單是什麼時候進來的。
   *
   * 用「離今天多久」而不是列出每一個日期：從 PDF 匯進來的客戶，名單新增日期是
   * 來源檔裡的原始日期，散落好幾年、有上百個不同的值，一個日期一顆按鈕會變成
   * 一面牆。反過來，同一批匯入的會共用同一天，所以「今天」「7 天內」就足以
   * 把剛加進來的那批圈出來。
   *
   * 要精確找某一批的話，「名單來源」那個篩選更直接——匯入時的檔名就是來源。
   */
  function addedBucket(iso) {
    if (!iso) return '未填';
    const diff = -dayDiff(iso);          // dayDiff 是「未來還有幾天」，這裡要反過來
    if (diff < 0) return '未填';         // 日期在未來，多半是解析錯的
    if (diff === 0) return '今天新增';
    if (diff === 1) return '昨天新增';
    if (diff <= 7) return '7 天內';
    if (diff <= 30) return '30 天內';
    if (diff <= 365) return '一年內';
    return '更早';
  }

  const ADDED_ORDER = ['今天新增', '昨天新增', '7 天內', '30 天內', '一年內', '更早', '未填'];

  /*
   * 聯絡時程改成「自選日期區間」。
   *
   * 之前是九顆互相重疊的區間按鈕（今天以前、逾期 1–7 天、逾期 8–30 天……），
   * 使用者用過之後說不合用：他要看的常常是「這週」「下週」「這個月」這種
   * 行事曆上的一段，而不是以今天為原點往前後數幾天。所以改成兩個日期框直接
   * 框「下次聯絡日」，旁邊放幾顆快速鍵把常用的區間一鍵填進去；快速鍵填完
   * 的日期還能再手動微調。
   *
   * 週以星期一為起點、星期日為終點，跟業務的行事曆一致。
   */
  function weekOf(iso, offsetWeeks) {
    const d = new Date(`${iso}T00:00:00`);
    const monday = addDays(iso, -((d.getDay() + 6) % 7) + offsetWeeks * 7);
    return [monday, addDays(monday, 6)];
  }
  function monthOf(iso) {
    const [y, m] = iso.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    return [`${iso.slice(0, 7)}-01`, `${iso.slice(0, 7)}-${String(last).padStart(2, '0')}`];
  }
  /** 每顆快速鍵回傳 { from, to } 或 { none: true }；空字串代表不設限。 */
  const DUE_QUICK = [
    ['', '全部', () => ({ from: '', to: '' })],
    ['overdue', '逾期', (t) => ({ from: '', to: addDays(t, -1) })],
    ['today', '今天', (t) => ({ from: t, to: t })],
    ['week', '本週', (t) => { const [a, b] = weekOf(t, 0); return { from: a, to: b }; }],
    ['nextWeek', '下週', (t) => { const [a, b] = weekOf(t, 1); return { from: a, to: b }; }],
    ['month', '本月', (t) => { const [a, b] = monthOf(t); return { from: a, to: b }; }],
    ['none', '未排定', () => ({ none: true })],
  ];

  /** 下次聯絡日落在目前設定的區間內？沒設限就全過。 */
  function matchDue(f, nextDate) {
    if (f.dueNone) return !nextDate;
    if (!f.dueFrom && !f.dueTo) return true;
    if (!nextDate) return false;
    if (f.dueFrom && nextDate < f.dueFrom) return false;
    if (f.dueTo && nextDate > f.dueTo) return false;
    return true;
  }

  function applyDueQuick(key) {
    const quick = DUE_QUICK.find(([k]) => k === key);
    const got = quick ? quick[2](todayISO()) : { from: '', to: '' };
    state.filters.due = key;
    state.filters.dueNone = !!got.none;
    // 區間本身留著：今天、本週、下週這些快速鍵就是換算成一段日期去篩的
    state.filters.dueFrom = got.from || '';
    state.filters.dueTo = got.to || '';
  }

  // 剛才那一次重排的原始日期，讓使用者反悔得了。只留在這次開著的網站裡。
  let lastSpread = null;

  /* ------------------------------------------------------------------
   * 一天打得完幾家
   *
   * 使用者把匯進來的名單篩一篩、一筆一筆排上下次聯絡日之後，短期內要打的就爆量了。
   * 原本只有「把今天要聯絡的分散到未來 15 個工作天」，那顆只處理今天（含逾期）那一批，
   * 而且是平均切——未來每天本來就已經塞滿的時候，它反而把今天的再疊上去。
   *
   * 所以需要兩件事：看得到每個上班日各有幾家，以及照「我一天打得完幾家」把超過的往後挪。
   * ------------------------------------------------------------------ */
  /*
   * 使用者：「每日上限調整到 30 通、完全新的名單佔 10 通、主力名單佔 20 通」。
   * 上限是全部（30），其中留 10 個位子給「完全新的」——從新公司、動產擔保加進來、還沒打過的。
   * 每天早上自動從那兩頁挑 10 家補滿（dailyFeed）；手動加進來的也算在這 10 個位子裡。
   * 後來加了商行／企業社那頁：「把這名單一樣向其他分頁一樣自動給我名單，調整為各 5 間，共 15 間」→ 三頁各 5，額度預設 15。
   * 再加出進口廠商那頁：「跟其他分頁一樣給我 5 間，每天自動給我五間，共 20 間」→ 四頁各 5，額度預設 20。
   * 再加剛開始請人那頁：「調整成自動補 25 間」→ 五頁各 5，額度預設 25。
   * 再加剛開電子發票那頁（2026/10）：六頁平分，額度不變。
   */
  /*
   * 使用者（2026/10）：「主力名單上限就是 15 通、其餘 25 通都是新名單」。兩個額度各管各的：
   * 主力（打過的、自己加的）一天最多 main-cap 家，新名單（五頁挑進來還沒打過的）一天 new-quota 家，
   * 一天總數＝兩個加起來。以前只有一個總上限 daily-cap：沒設過 main-cap 的從它推（總上限減新名單額度）。
   */
  const MAIN_CAP_DEFAULT = 15;
  const NEW_QUOTA_DEFAULT = 25;
  /*
   * 沒接幾次自動降溫（使用者：「沒接幾次自動降溫」）：連續未接 3 次、記錄時沒自己填日期 → 自動排到兩週後；
   * 連續 5 次 → 冷名單（不排日期，從每日名單移出，卡片標 ❄，篩選有一顆「冷名單」）。打通一次就解除。
   */
  const COOL_AFTER = 3;
  const COOL_DAYS = 14;
  const COLD_AFTER = 5;
  /* 打到第 PARK_AFTER 通還沒約到過，下次排到 PARK_MONTHS 個月後（版本 550，存紀錄時那段有說明） */
  const PARK_AFTER = 4;
  const PARK_MONTHS = 3;
  /* 查本餘、履保金那類筆記不算一通（分析時也扣掉了） */
  const PARK_NOTE_RE = /本餘|履保金|確認.{0,8}再撥|^供型|^微企/;
  const newQuota = () => {
    const raw = registryPref('new-quota');
    if (raw === '' || raw == null) return NEW_QUOTA_DEFAULT;   // 沒設過＝預設；設 0 是真的不要
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.min(500, Math.round(n)) : NEW_QUOTA_DEFAULT;
  };
  const mainCap = () => {
    const n = Number(registryPref('main-cap'));
    if (Number.isFinite(n) && n > 0 && registryPref('main-cap') !== '') return Math.min(500, Math.round(n));
    // 舊設定：只有總上限。總上限比新名單額度大就當「總上限減新名單」，否則整個當主力的
    const legacy = Number(registryPref('daily-cap'));
    if (Number.isFinite(legacy) && legacy > 0) return legacy > newQuota() ? legacy - newQuota() : Math.round(legacy);
    return MAIN_CAP_DEFAULT;
  };
  const dailyCap = () => mainCap() + newQuota();
  /** 「完全新的名單」：從新公司、動產擔保或商行／企業社加進來、還沒打過。 */
  const FRESH_SOURCE_RE = /^(登記清冊|動產擔保名單|商行企業社|出進口廠商|剛開始請人|剛開電子發票|每日新名單)/;
  const isFreshLead = (v) => !v.lastDate && FRESH_SOURCE_RE.test(String(v.source || ''));
  /*
   * 自己從各分頁按「加入」的（版本 550）：來源檔名是「來源-日期-1家.csv」（同一天第二次是 -1家-2.csv）。
   * 2026/10/1～12/11 的紀錄：這些公司每 100 通約到 9.3 場，主力名單 2.4 場、每日新名單 4.5 場。
   * 主力額度降到 10 家之後，同一天裡排在趁熱回撥後面、其他主力前面，空出來的位子先給它們。
   */
  const SELF_ADDED_RE = /-1家(-\d+)?\.csv$/;
  const selfAdded = (v) => SELF_ADDED_RE.test(String((v && v.source) || ''));
  window.selfAdded = (id) => selfAdded(allViews().find((v) => v.id === id));   // 測試用

  /** 從今天起算的上班日（今天放假就從下一個上班日開始）。 */
  function workdaysFromToday(count) {
    const out = [];
    let d = todayISO();
    if (!window.Holidays || window.Holidays.isWorkday(d)) out.push(d);
    for (let i = 0; i < 400 && out.length < count; i++) {
      d = addDays(d, 1);
      if (!window.Holidays || window.Holidays.isWorkday(d)) out.push(d);
    }
    return out;
  }

  /*
   * 誰留在前面、誰往後挪。
   *
   * 最前面的是「已經被擠過一次的」（原訂日期最早），不然同一批會一直被往後推、永遠排不到。
   * 接著是你自己標過有機會的、最近查到變更登記的（增資、換負責人這種有資金需求的訊號），
   * 最後才比資本額。名稱只是讓結果穩定，不要每次按都換一個順序。
   */
  const callPriority = (a, b) => {
    const at = (x) => x.from || '9999-99-99';
    if (at(a) !== at(b)) return at(a) < at(b) ? -1 : 1;
    /*
     * 同一天的就比今日推薦的分數。
     *
     * 原本這裡自己排一套（有機會 → 有變更登記 → 資本額），今日推薦那邊又排另一套，
     * 兩個功能對「誰比較值得打」講的話不一樣，使用者不知道該信哪一個。
     * 兩邊改用同一把尺：規則只寫在 scorePick 一個地方，要調就調那裡。
     */
    const s = (x) => (x.pick ? x.pick.score : 0);
    if (s(a) !== s(b)) return s(b) - s(a);
    return a.v.company.localeCompare(b.v.company, 'zh-Hant');
  };

  /*
   * 把要聯絡的客戶歸到上班日。
   *
   * 逾期的算在第一個上班日（本來就該處理了）；下次聯絡日剛好落在週末或國定假日的，
   * 算到下一個上班日——那天本來就打不了電話，列在那裡只會讓當天看起來是空的。
   * 排在視野之外的不算，那已經不是「短期內太多」的問題。
   */
  /** 每家最近一則勾了「約到拜訪」的紀錄（跟行事曆同一個認法） */
  let meetLogKey = ''; let meetLogMap = new Map();
  function latestMeetLog(recordId) {
    const key = String(dataVersion);
    if (meetLogKey !== key) {
      meetLogKey = key;
      meetLogMap = new Map();
      state.logs.forEach((l) => {
        if (!l.meeting || !l.meetingDate) return;
        const seen = meetLogMap.get(l.recordId);
        if (!seen || (l.createdAt || 0) > (seen.createdAt || 0)) meetLogMap.set(l.recordId, l);
      });
    }
    return meetLogMap.get(recordId) || null;
  }
  /*
   * 約了拜訪、約的那天就是現在的下次聯絡日：重排、「今天的 N 家挪到…」都不能動它。
   * 以前只看「最近一則紀錄」，約完之後又記了一通（沒再勾約到拜訪）就不算，被重排挪走、行事曆上就不見了
   * （使用者：「為什麼我今天有一個利昇的拜訪消失了？」）。改看最近一則勾了約到拜訪的。
   */
  const visitBooked = (v) => { const m = latestMeetLog(v.id); return !!(m && m.meetingDate === v.nextDate); };
  /*
   * 去過了沒：約了之後、在約的那天又記了一通（版本 335）。版本 397 起整組都算：同老闆連結的關係企業那家記的也算
   * （使用者 10/28：「我在關企的紀錄為什麼沒有讓他也劃記上已拜訪的記錄呢？」）——一次拜訪談的是整個老闆，
   * 記錄頁也寫著「這通電話同老闆的幾家也會一起看到」。ids 是這家和同組每一家的 id。
   */
  function visitWent(meetLog, ids) {
    return state.logs.some((o) => ids.includes(o.recordId) && o.date === meetLog.meetingDate && o.logId !== meetLog.logId && (o.createdAt || 0) >= (meetLog.createdAt || 0));
  }

  function bucketByWorkday(days) {
    const today = todayISO();
    const at = (iso) => {
      let lo = 0; let hi = days.length - 1; let ans = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (days[mid] >= iso) { ans = mid; hi = mid - 1; } else lo = mid + 1; }
      return ans;
    };
    const movable = [];
    const fixed = new Map();        // 那天不能動的總數
    const fixedFresh = new Map();   // 其中是新名單的
    let overdue = 0;
    let beyond = 0;
    const pinShift = [];
    allViews().forEach((v) => {
      // 今天已經在提醒列按過「完成」的不佔額度，跟 dueToday 同一條規則
      if (!v.nextDate || offLimits(v) || v.dueDoneOn === today) return;
      if (v.nextDate < today) overdue += 1;
      const i = at(v.nextDate < today ? today : v.nextDate);
      if (i < 0) { beyond += 1; return; }
      const day = days[i];
      const fresh = isFreshLead(v);
      // 已經跟客戶約好回撥時間的、使用者固定的日期、約到拜訪的那天不動，但要算進那天的額度裡
      if (v.remindAt || v.pinDate || visitBooked(v)) {
        fixed.set(day, (fixed.get(day) || 0) + 1); if (fresh) fixedFresh.set(day, (fixedFresh.get(day) || 0) + 1);
        // 版本 620：固定的日期落在週末假日、或那天過了沒打，今天要打只看「等於今天」的，會一直看不到：移到它算進去的那個上班日（照舊固定）
        if (v.pinDate && !v.remindAt && !visitBooked(v) && v.nextDate !== day) pinShift.push({ v, day });
        return;
      }
      movable.push({ v, from: v.nextDate, day, pick: scorePick(v), fresh });
    });
    return { movable, fixed, fixedFresh, overdue, beyond, pinShift };
  }

  /** 每個上班日各有幾家「完全新的」（逾期的算第一天，跟 bucketByWorkday 同一條規則）。 */
  function freshLoad(days) {
    const today = todayISO();
    const counts = new Map(days.map((d) => [d, 0]));
    allViews().forEach((v) => {
      if (!v.nextDate || offLimits(v) || !isFreshLead(v) || v.dueDoneOn === today) return;
      const want = v.nextDate < today ? today : v.nextDate;
      const d = days.find((x) => x >= want);
      if (d) counts.set(d, (counts.get(d) || 0) + 1);
    });
    return counts;
  }

  /**
   * 幫要加進來的新名單找日子。
   *
   * wants 是每一家「希望的日期」（沒有就是明天）：從那天起往後找第一個新名單還沒排滿額度的上班日
   * （主力名單排多少不影響，兩個額度各管各的）。找不到（一整年都滿）就放最後一天，至少有日期。
   * 新公司、動產擔保兩頁「加入客戶名單」都走這裡，加進來的東西才會出現在每天的提醒列，
   * 不會沉在幾百家裡面看不到（使用者：「我發現我追蹤不完」）。
   */
  function planNewDates(wants) {
    const quota = newQuota();
    const days = workdaysFromToday(260);
    const fresh = freshLoad(days);
    const tomorrow = addDays(todayISO(), 1);
    return wants.map((want) => {
      const from = want && want > tomorrow ? want : tomorrow;
      let pick = days.find((d) => d >= from && (fresh.get(d) || 0) < quota);
      if (!pick) pick = days[days.length - 1];
      fresh.set(pick, (fresh.get(pick) || 0) + 1);
      return pick;
    });
  }

  /** 目前每個上班日各有幾家要打。 */
  function dayLoad(horizon) {
    const days = workdaysFromToday(horizon);
    const { movable, fixed, fixedFresh, overdue, beyond } = bucketByWorkday(days);
    const counts = new Map(days.map((d) => [d, fixed.get(d) || 0]));
    const freshCounts = new Map(days.map((d) => [d, fixedFresh.get(d) || 0]));
    movable.forEach((m) => { counts.set(m.day, (counts.get(m.day) || 0) + 1); if (m.fresh) freshCounts.set(m.day, (freshCounts.get(m.day) || 0) + 1); });
    return { days, counts, freshCounts, overdue, beyond, total: movable.length + [...fixed.values()].reduce((a, b) => a + b, 0) };
  }

  /**
   * 照「主力一天最多幾家、新名單一天幾家」算出要把誰挪到哪一天。
   *
   * 主力與新名單各自一條線，一天一天往後走：那天的池子（前一天擠下來的 ＋ 原本排那天的）照優先順序
   * 留下額度那麼多家，其餘整批推到下一個上班日。只會往後、不會往前。約好回撥的、固定的佔額度但不動。
   */
  /*
   * 趁熱回撥／例行回訪（版本 494；使用者 2026/12/06 看了主力名單分析選「只改主力名單排序」）。
   * 10～11 月的紀錄：約到的幾乎都是第一次打（197 通約到 11 家）或上次談完 14 天內回撥（109 家約到 10 家）；
   * 隔 45～119 天再打 93 通約到 1 家、120 天以上 54 通 0 家。所以：
   *   - 趁熱回撥：14 天內談過（接通）的，同一天裡排最前面。
   *   - 例行回訪：45 天以上沒聯絡、沒標有機會、從沒約到拜訪、沒有「有新變化／換約時機／成交回訪」、不是中租往來的，
   *     每天最多 ROUTINE_CAP 家，多的照上限重排時往後挪（不改狀態、分級，只是日期往後）。
   * 中租往來的（下次聯絡日＝合約到期日）、固定日期、約好回撥、約了拜訪的都不受影響。
   */
  const WARM_DAYS = 14;
  const ROUTINE_AFTER = 45;
  const ROUTINE_CAP = 5;
  let metKey = ''; let metIds = new Set();
  function everMet(id) {
    const key = String(dataVersion);
    if (metKey !== key) { metKey = key; metIds = new Set(state.logs.filter(isVisitLog).map((l) => l.recordId)); }
    return metIds.has(id);
  }
  function warmRecall(v) {
    if (!v || !v.lastDate || v.outcome !== 'contacted') return false;
    const ago = -dayDiff(v.lastDate);
    return ago >= 0 && ago <= WARM_DAYS;
  }
  function routineRecall(v) {
    if (!v || !v.lastDate || isFreshLead(v) || longRecall(v)) return false;
    if (v.dealingKind === 'active' || v.chance === 'yes' || (v.opp && v.opp.length) || v.dealWon) return false;
    if (-dayDiff(v.lastDate) < ROUTINE_AFTER) return false;
    return !everMet(v.id);
  }
  /** 長期追蹤到期排回來的（版本 496）：一天最多 LONG_CAP 家，排在一般回撥之後、例行回訪之前 */
  function longRecall(v) {
    return !!(v && v.longTrack && !v.dealWon && !isFreshLead(v));
  }
  /*
   * 今天要打的先後（版本 573）。「談過」盡量用真的有講到話的紀錄：不是通話的備註（log.kind='note'）、按了「沒接」（log.who='none'）、
   * 狀態是未接通的都不算；所以上週談過、昨天再打沒接的，照舊算 14 天內談過。完全沒有紀錄的（狀態是匯入帶的）照原本的 warmRecall。
   */
  const isTalkLog = (l) => !!l && l.kind !== 'note' && l.who !== 'none' && !!l.date && window.Normalize.normalizeOutcome(l.outcome) !== 'noanswer';
  let talkKey = ''; let talkMap = new Map(); let loggedIds = new Set();
  /** 這家最近一次講到話是哪一天（'YYYY-MM-DD'）；沒有紀錄的看狀態，沒講到過回 '' */
  function lastTalkDate(v) {
    const key = String(dataVersion);
    if (talkKey !== key) {
      talkKey = key; talkMap = new Map(); loggedIds = new Set();
      state.logs.forEach((l) => {
        if (l.kind !== 'note') loggedIds.add(l.recordId);
        if (isTalkLog(l) && String(l.date) > (talkMap.get(l.recordId) || '')) talkMap.set(l.recordId, String(l.date));
      });
    }
    if (!v) return '';
    if (talkMap.has(v.id)) return talkMap.get(v.id);
    return !loggedIds.has(v.id) && v.outcome === 'contacted' && v.lastDate ? v.lastDate : '';
  }
  /** 盯時機的新事件裡有沒有「要用錢的事」：訴訟、遷址、換負責人、同董事長上市櫃公司的基本資料異動以外的都算 */
  const WATCH_LATE_RE = /^(訴訟\||母公司異動\|)/;
  const watchMoneyHit = (e) => !!e && !WATCH_LATE_RE.test(e.key) && !(/^登記\|/.test(e.key) && !/capitalUp/.test(e.key)) && !/^(遷址|變更登記地址|負責人異動)$/.test(e.label);
  /** 提醒列一列的 [層, 同層裡的先後]，都是小的先 */
  function todayTier(x) {
    const v = x.r;
    if (v.referredBy && v.outcome === 'new') return [0, 0];
    if (v.timeHint) return [0, 1];   // 版本 693：客戶自己講的時間點到了，排在轉介紹後面、14 天內談過的前面
    const talk = lastTalkDate(v);
    const ago = talk ? -dayDiff(talk) : -1;
    if (ago >= 0 && ago <= WARM_DAYS) return [1, -ago];
    if (v.watchHits && v.watchHits.length) return [2, v.watchHits.some(watchMoneyHit) ? 0 : 1];
    if (!talk && (v.outcome === 'new' || v.outcome === 'noanswer')) {
      if (/^每日新名單/.test(String(v.source || ''))) return [4, 0];
      if (selfAdded(v) || v.source === '手動新增') return [3, 0];
    }
    return [longRecall(v) ? 6 : routineRecall(v) ? 7 : 5, 0];
  }
  window.todayOrder = () => remindItems().map((x) => ({ id: x.r.id, kind: x.kind, tier: x.tier }));   // 測試用
  window.longRecall = (id) => longRecall(allViews().find((v) => v.id === id));   // 測試用
  window.warmRecall = (id) => warmRecall(allViews().find((v) => v.id === id));   // 測試用
  window.routineRecall = (id) => routineRecall(allViews().find((v) => v.id === id));   // 測試用

  function planDailyCap(capMain, capFresh) {
    const cm = Math.max(0, capMain == null ? mainCap() : capMain);
    const cf = Math.max(0, capFresh == null ? newQuota() : capFresh);
    const first = workdaysFromToday(30);
    const rough = bucketByWorkday(first);
    // 天數要夠放，不然最後一天會擠成一坨，等於沒排
    const routineN = rough.movable.filter((m) => !m.fresh && routineRecall(m.v)).length;   // 例行回訪一天只放 ROUTINE_CAP 家，天數要夠（版本 494）
    const longN = rough.movable.filter((m) => !m.fresh && longRecall(m.v)).length;   // 長期追蹤一天只放 LONG_CAP 家（版本 496）
    const need = Math.max(Math.ceil((rough.movable.length || 1) / Math.max(1, cm + cf)), Math.ceil(routineN / ROUTINE_CAP), Math.ceil(longN / LONG_CAP)) + 5;
    // 例行回訪限量後可能放不完：放不完就把天數加倍再排一次（最多一年）
    for (let len = Math.min(260, Math.max(30, need)); ; len = Math.min(260, len * 2)) {
      const days = workdaysFromToday(len);
      const { movable, fixed, fixedFresh, overdue, pinShift } = bucketByWorkday(days);
      const byDay = new Map();
      movable.forEach((m) => {
        if (!byDay.has(m.day)) byDay.set(m.day, []);
        byDay.get(m.day).push(m);
      });
      const counts = new Map();
      const moves = [];
      let carryMain = []; let carryFresh = [];
      days.forEach((d) => {
        const here = byDay.get(d) || [];
        // 趁熱回撥的排最前（不管有沒有被擠過）；例行回訪一天最多 ROUTINE_CAP 家，其餘往後（版本 494）
        // 自己加入的排在趁熱回撥之後、其他主力之前（版本 550）
        const sortedMain = carryMain.concat(here.filter((m) => !m.fresh)).sort((a, b) => (Number(warmRecall(b.v)) - Number(warmRecall(a.v))) || (Number(selfAdded(b.v)) - Number(selfAdded(a.v))) || callPriority(a, b));
        let routineLeft = ROUTINE_CAP;
        let longLeft = LONG_CAP;
        const routineOver = [];
        const poolMain = sortedMain.filter((m) => {
          if (longRecall(m.v)) { if (longLeft > 0) { longLeft -= 1; return true; } routineOver.push(m); return false; }
          if (!routineRecall(m.v)) return true;
          if (routineLeft > 0) { routineLeft -= 1; return true; }
          routineOver.push(m); return false;
        });
        const poolFresh = carryFresh.concat(here.filter((m) => m.fresh)).sort(callPriority);
        const fixedF = fixedFresh.get(d) || 0;
        const fixedM = (fixed.get(d) || 0) - fixedF;
        const keepMain = poolMain.slice(0, Math.max(0, cm - fixedM));
        const keepFresh = poolFresh.slice(0, Math.max(0, cf - fixedF));
        carryMain = poolMain.slice(keepMain.length).concat(routineOver);
        carryFresh = poolFresh.slice(keepFresh.length);
        counts.set(d, keepMain.length + keepFresh.length + (fixed.get(d) || 0));
        keepMain.concat(keepFresh).forEach((m) => { if (m.v.nextDate !== d) moves.push({ id: m.v.id, from: m.v.nextDate, to: d }); });
      });
      const leftover = carryMain.length + carryFresh.length;
      if (!leftover || len >= 260) {
        pinShift.forEach((p) => moves.push({ id: p.v.id, from: p.v.nextDate, to: p.day }));   // 版本 620：固定的只換到上班日，不換天
        return { moves, days, counts, leftover, total: movable.length, overdue };
      }
    }
  }

  /*
   * 每天開網站時自動照上限重排（使用者：「為什麼這個還是超過主力名單的限制？」→ 選「每天開網站時自動重排」）。
   * 上限只在按「照上限重排」那一刻才排，之後逾期的、自己填的日期、行事曆排的都會疊上去。所以每個上班日第一次
   * 打開網站（新名單挑完之後）跑一次 planDailyCap：哪天超過，就把最不急的往後推。固定的、約好回撥的、約到拜訪的不動；
   * 只會往後、不會往前。一天只跑一次（auto-rebalance-on，跟著同步，手機電腦不會各跑一次）；選單「復原剛才的重排」可以還原。
   * 每天打得完幾家的畫面可以關掉（auto-rebalance＝'0'）。
   */
  const autoRebalanceOn = () => registryPref('auto-rebalance') !== '0';
  async function autoRebalance() {
    if (!autoRebalanceOn() || !state.records.length) return 0;
    const today = todayISO();
    if (registryPref('auto-rebalance-on') === today) return 0;
    registryPref('auto-rebalance-on', today);
    const plan = planDailyCap(mainCap(), newQuota());
    if (!plan.moves.length) return 0;
    const undo = [];
    // 版本 693：時間點排的回撥日是固定的，落在假日或過了沒打會被換到上班日（pinShift）——原話跟著過去，不然到那天就看不到為什麼排這天
    const hints = new Map(allViews().filter((v) => v.timeHint).map((v) => [v.id, v.timeHint]));
    const carry = (m) => (hints.has(m.id) && hints.get(m.id).due === m.from ? { timeHint: { ...hints.get(m.id), due: m.to } } : {});
    for (const m of plan.moves) {
      try { await saveState(m.id, { nextDate: m.to, ...carry(m) }, { soft: true }); undo.push({ id: m.id, nextDate: m.from }); } catch (err) { console.error('自動重排失敗', err); break; }
    }
    lastSpread = undo.length ? { items: undo, at: Date.now() } : null;
    const undoBtn = $('#menu') && $('#menu').querySelector('[data-act="spread-undo"]');
    if (undoBtn) undoBtn.hidden = !lastSpread;
    await reload();
    render();
    scheduleSync();
    toast(`有幾天超過上限（主力 ${mainCap()}／新名單 ${newQuota()}），已自動把 ${undo.length} 家最不急的往後挪；不要的話選單按「復原剛才的重排」`);
    return undo.length;
  }
  window.autoRebalance = autoRebalance;   // 測試用

  /** 今天排著、還沒處理、可以挪的：禁止推廣的、今天處理過的、固定日期的、約了拜訪的不算 */
  const movableToday = () => { const today = todayISO(); return allViews().filter((v) => v.nextDate === today && !offLimits(v) && v.dueDoneOn !== today && v.lastDate !== today && !v.pinDate && !visitBooked(v)); };
  /*
   * 放假那天（颱風假、國定假日）排著的全部挪到下個上班日（版本 373；使用者：「今天要打的電話也要因為颱風假順延啊」）。
   * 後台每天清晨跑（feed-drive.mjs）；用 soft 寫，使用者自己在別台改過的日期不會被蓋掉。
   * @returns {{ moved: number, next: string }}
   */
  async function holidayDefer() {
    const today = todayISO();
    if (!window.Holidays || window.Holidays.isWorkday(today)) return { moved: 0, next: '' };
    const next = window.Holidays.nextWorkday(addDays(today, 1)).iso;
    const due = movableToday();
    let moved = 0;
    for (const v of due) {
      try { await saveState(v.id, { nextDate: next }, { soft: true }); moved += 1; } catch (err) { console.error('放假順延失敗', err); break; }
    }
    if (moved) { await reload(); render(); scheduleSync(); }
    return { moved, next };
  }
  window.holidayDefer = holidayDefer;

  /*
   * 整批改日期（挪到下個上班日、照上限重排）前先同步一次，拉不到雲端最新的就不動（版本 361）。
   * 這種動作會把日期寫成「使用者親手改的」（時間戳往前推），在一台沒同步成功的裝置上按，
   * 等於拿舊日期蓋掉別台剛改的：10/17 Mac 用 10/15 的舊資料一挪，手機上改好的 2027 年日期就變回 10/19。
   */
  async function freshBeforeBulkMove() {
    if (!window.DriveSync || !window.DriveSync.isConfigured()) return true;
    const ok = await runSync({ quiet: true });
    if (!ok) toast('雲端還沒同步成功，先不改日期：不然會拿這台的舊資料蓋掉別台改的。請先按同步鍵');
    return !!ok;
  }
  async function applyDailyCap() {
    if (!await freshBeforeBulkMove()) return false;
    const cm = mainCap(); const cf = newQuota();
    const plan = planDailyCap(cm, cf);
    if (!plan.total) { toast('目前沒有排定下次聯絡日的客戶'); return false; }
    if (!plan.moves.length) { toast(`每天主力都沒超過 ${cm} 家、新名單沒超過 ${cf} 家，不用重排`); return false; }
    const lastDay = [...plan.counts.entries()].filter(([, n]) => n > 0).map(([d]) => d).pop() || plan.days[0];
    const ok = await askConfirm(
      `要照「主力名單一天最多 ${cm} 家、新名單一天 ${cf} 家」重排嗎？\n\n`
      + `${plan.total} 家裡有 ${plan.moves.length} 家會被往後挪，最後排到 ${dateLabel(lastDay)}。\n`
      + (plan.leftover ? `另有 ${plan.leftover} 家連 ${dateLabel(lastDay)} 之前都排不進去，會維持原本的日期。\n` : '')
      + '\n主力、新名單各自算：每天留下最該打的，其餘推到下一個上班日；只會往後、不會往前。\n'
      + '已經約好回撥時間的、你勾了「固定這天」的不會被動到，但會佔掉當天的額度。\n'
      + '週末與國定假日會跳過。原本的下次聯絡日會被蓋掉'
      + '（可以馬上按選單裡的「復原剛才的重排」還原）。',
      { okText: `重排（${plan.moves.length} 家）`, cancelText: '不要' },
    );
    if (!ok) return false;
    const undo = [];
    let done = 0;
    for (const m of plan.moves) {
      try {
        const th = allViews().find((v) => v.id === m.id); const keep = th && th.timeHint && th.timeHint.due === m.from ? { timeHint: { ...th.timeHint, due: m.to } } : {};   // 版本 693：同上，原話跟著日期走
        await saveState(m.id, { nextDate: m.to, ...keep });
        undo.push({ id: m.id, nextDate: m.from });
        done += 1;
      } catch (err) {
        console.error('照上限重排失敗', err);
        toast(`排到一半失敗：${err && err.message ? err.message : err}。已經排好 ${done} 家。`);
        break;
      }
    }
    lastSpread = undo.length ? { items: undo, at: Date.now() } : null;
    $('#menu').querySelector('[data-act="spread-undo"]').hidden = !lastSpread;
    await reload();
    render();
    toast(`已重排 ${done} 家，最後排到 ${dateLabel(lastDay)}`);
    scheduleSync();
    return true;
  }

  /*
   * 每天從新公司、動產擔保挑 10 家進名單。
   *
   * 使用者：「我希望你能每天從這兩個分頁裡篩選出 10 間給我到主電推名單裡撥打」。
   * 每個上班日第一次打開網站時跑：先算今天已經排了幾家完全新的（手動加的也算），
   * 不夠的從兩頁補——動產擔保挑快到期的、新公司挑資本額高的，各一半，一頁不夠另一頁補。
   * 挑的順序是使用者定的優先順序（各頁的 DAILY_PRIORITY，是順序不是門檻），跟那兩頁畫面上的篩選無關；
   * 名單裡有的、藏起來的不挑。哪幾條符合會寫在訪談內容裡。
   * 下次聯絡日設今天，來源叫「每日新名單-日期」，哪天覺得不對可以整批刪。
   * 「今天挑過了」的記號跟著雲端同步，手機、電腦不會各挑一次。
   */
  let feeding = false;
  const dailyFeedOn = () => registryPref('daily-feed-auto') !== '0';
  /** 每日新名單只進有電話的（版本 318）；feed-need-phone＝'0' 關掉（測試用）。版本 428 起沒電話的直接剔除，不再用 Google 地圖、Claude 找 */
  const feedNeedPhone = () => { try { return localStorage.getItem('feed-need-phone') !== '0'; } catch (e) { return true; } };
  /*
   * 資本額門檻（版本 362；使用者：「有手機很好但同時資本額要滿足 200 萬再給我」）：每日新名單挑的時候，
   * 資本額要滿 200 萬，有沒有手機都一樣（手機只是排前面）。資本額查不到的（0）不擋——不知道不算不合格。
   * 這是門檻不是排序（使用者定的），合併頁、各分頁照舊都看得到。
   */
  const CAP_FLOOR = 2000000;
  const capitalOk = (capital) => !capital || Number(capital) >= CAP_FLOOR;
  /*
   * 版本 428：減法＋需求證據（主管建議「改成減法試試」，使用者 11/17「照你說的改」）。
   * 來源配額（feed-shares）、每頁保底、加分制（strongSignals／buyRank）全部拿掉：加分制的數據是 3 個訊號以上約訪 6.8%、1 個 6.3%，沒差。
   * 需求證據由強到弱，順序照實際約訪率排（11/11 成效表）：
   *   A 跟租賃同業借過 19% → B 剛得標 33%（6 家）→ C 一年內買設備 8%、半年內增資兩次以上（版本 432）→ D 剛增資、新廠／新工地／進駐新商辦、徵財務主管、徵才擴編（版本 430：104 件數週週變多）、剛拿到 SBIR 研發補助（版本 433）、臺北市研發／創業補助（版本 435）→ E 剛做進出口 8.6% → F 其他（只有徵才、剛開始請人、剛開電子發票、身分訊號）
   */
  // 版本 442（使用者 11/18：「請幫我調整到第一層」）：剛拿到研發／創業補助從 D 層調到 A 層——還在拿補助的多半是新創，容易成為客戶，額度要趁小培養
  // 版本 451（使用者 11/29 問明年怎麼培養新客戶，看了 11/20 的成效表「照你說的做看看」）：「跟同業借」打過 24 家只約到 1 家（4%），從 A 層挪到 E 層跟剛做進出口（8%）一起；
  // 同一層裡成立 2～7 年的先（16 家約到 3 家）。樣本都小，12 月再照成效表看一次
  /*
   * 版本 547（使用者 12/11 看了訊號籤盤點「合併」）：實價登錄四籤（剛買廠房、剛租廠房、剛搬進新租辦公室、剛買辦公室／廠辦）也算需求證據，
   * 放在剛有新廠、進駐新商辦同一層（D）。以前只有成立 2～7 年的剛買廠房算，北北桃有電話的 93 家只有約 18 家進得了每日新名單；
   * 四籤打過 30 家約到 3 場、禁推 0 家。其他排序（循環型、跟同業借、目標行業那幾群）不動。
   */
  const NEED_TIERS = [/^(利率不敏感|剛拿到(研發|創業)補助)/, /^剛得標/, /^(最近買設備|半年內增資)/, /^(本期增資|剛有新|進駐新商辦|正在蓋|辦公室剛蓋好|廠房剛蓋好|新建物剛蓋好|104 徵財務主管|徵才擴編|剛買廠房|剛租廠房|剛搬進新租辦公室|剛買辦公室)/, /^(剛做進出口|跟同業借)/];
  const needTier = (c) => { const sigs = [...c.signals]; for (let i = 0; i < NEED_TIERS.length; i += 1) if (sigs.some((x) => NEED_TIERS[i].test(x))) return i; return NEED_TIERS.length; };
  window.needTierOf = needTier;   // 測試用（版本 451）
  /*
   * 兩個條件都有的排最前（版本 453）。使用者 11/29：「我現在推廣的首要目標是想要付得起高利息且有成長性的新客戶」→ 建議後「照你說的做」。
   * 付得起高利息＝跟租賃／融資同業借過；有成長性＝補助、得標、買設備、增資、新廠／新工地／新商辦、徵財務主管、徵才擴編、剛做進出口其中一個。
   * 只有跟同業借、沒有成長訊號的照版本 451 留在 E 層（打過 24 家只約到 1 家，多半已經被同業綁住）。
   */
  const PEER_RE = /^跟同業借/;
  const GROWTH_RE = /^(剛拿到(研發|創業)補助|剛得標|最近買設備|半年內增資|本期增資|剛有新|進駐新商辦|正在蓋|辦公室剛蓋好|廠房剛蓋好|新建物剛蓋好|104 徵財務主管|徵才擴編|剛做進出口)/;
  const isCombo = (c) => { const sigs = [...c.signals]; return sigs.some((x) => PEER_RE.test(x)) && sigs.some((x) => GROWTH_RE.test(x)); };
  window.isComboOf = isCombo;   // 測試用
  /*
   * 循環型客戶排最前（版本 477；使用者 2026/12/05 看了「循環借款」「經常得標」兩個標記後：「讓這兩種客戶排在前面」）：
   * 每日新名單與找名單合併頁都一樣——成立 15 年以上的照舊最後，其餘有這兩個訊號之一的排在所有人前面（比「跟同業借＋成長訊號」還前），
   * 也算需求證據（不會因為「沒有任何需求證據」被剔除）。其他剔除條件（規模、電話、本命區優先）照舊。
   */
  const RECURRING_RE = /^(循環借款|經常得標)/;
  const PCC_REV_MIN = 40000000;   // 版本 478：半年得標 4,000 萬＝年營收約 8,000 萬起（中租額度約營業額 1/10 → 800 萬）
  const isRecurring = (c) => [...c.signals].some((x) => RECURRING_RE.test(x));
  window.isRecurringOf = isRecurring;   // 測試用
  /*
   * 銀行不好借的排前面（版本 487；使用者 12/05：「這半年實際成績的客戶多半都是小公司，跟銀行不好借錢」→「沒錯」→ 選「三點都改」）：
   * 循環型照舊最前 → 跟同業借過的（不論有沒有成長訊號；版本 451 把只有跟同業借的放到 E 層，這版拉回來）→ 成立 2～7 年且在擴張的 → 其他照需求證據的層。
   * 擴張＝增資、徵才擴編、徵財務主管、新廠／新商辦／新工地、一年內買設備、剛買廠房。找名單合併頁同一個排序。
   */
  const EXPAND_RE = /^(半年內增資|本期增資|徵才擴編|104 徵財務主管|剛有新|進駐新商辦|正在蓋|辦公室剛蓋好|廠房剛蓋好|新建物剛蓋好|最近買設備)|剛買廠房/;
  const isYoungGrow = (c) => c.ageRank === 0 && [...c.signals].some((x) => EXPAND_RE.test(x));
  // 版本 489（使用者 12/06 看了 11 月覆盤：只跟同業借的 26 家約到 1 家）→ 選「拿掉行業剔除＋同業借退回」：只有跟同業借、沒有成長訊號的退回後面（照需求證據的層），跟同業借＋成長訊號的留在第二群
  /*
   * 目標行業（版本 491；使用者 12/06「行業還是以有機會循環性動用的行業別為主」→「給我工程業、貿易業、ai有相關的硬體製造業」→
   * 看了試算「好，營造廠放回來，其他都照你説的做」）：用稅籍主行業（TaxInd，統編對財政部稅籍檔）判斷——
   *   工程：營建工程大類 41～43（含室內裝潢、裝修）＋工程顧問 711211／711212／711299
   *   貿易：批發 45～46，而且在出進口廠商名冊上（真的有做進出口的）
   *   AI 硬體：電子零組件 261／262／263／269、電腦週邊 271、通訊設備 272、半導體設備 2928，加上資料中心用的電力設備 264／281／283／289
   * 有需求證據的排第三群（循環型、跟同業借＋成長之後）；沒證據的照舊不挑。不受固定的「沒東西可擔保」行業剔除。
   */
  const isTrader = (c) => !!(c.recs && c.recs.tr) || !!(window.Trade && window.Trade.factsOf && /^\d{8}$/.test(c.key) && window.Trade.factsOf(c.key));
  const targetIndOf = (c) => {
    const code = String(c.indCode || '');
    if (!code) return '';
    if (/^4[123]/.test(code) || ['711211', '711212', '711299'].includes(code)) return '工程';
    if (/^4[56]/.test(code) && isTrader(c)) return '貿易';
    if (/^(26[1239]|27[12]|264|281|283|289)/.test(code) || code.startsWith('2928')) return 'AI 硬體';
    return '';
  };
  window.targetIndOf = targetIndOf;   // 測試用
  /*
   * 新聞主題 ↔ 相關公司（版本 683；使用者 2026/12/26 問新聞怎麼跟主力名單、名單池結合，三個做法裡「我只想做2」：
   * 新聞旁邊寫「主力 N 家、名單池 M 家相關」，點了直接篩出來）。
   * 小公司幾乎不會出現在新聞標題，所以不比公司名，照主題對「查得到的事實」：稅籍主行業（財政部稅籍檔）與公開名單上的訊號。
   * 12/02 時事名單停用的教訓（用公司名、營業項目的關鍵字對主題，四分之三對錯：「明明是賣服飾的你歸類到AI去」）——
   * 這裡不用公司名稱、不用營業項目關鍵字；對不準的主題（利率與銀行、中小企業融資：每一家都有關）就不列。
   *   build 營造與公共工程：稅籍 41～43＋工程顧問，或正在討／被討工程款；有營造牌的不算（一般組不能做，版本 663）
   *   trade 進出口與匯率：批發 45～46 而且在出進口廠商名冊上（跟目標行業「貿易」同一條），或董監事有境外公司（可談外幣）
   *   ai    AI 與電子供應鏈：電子零組件 261／262／263／269、電腦與週邊 271、通訊設備 272、半導體設備 2928
   *         （目標行業「AI 硬體」另外含的電力設備 264／281／283／289 不算：試算時多半是太陽能電池、發電案場）
   *   local 北北桃產業動態：剛買／剛租廠房、剛登記工廠、多了新廠、廠房剛蓋好或正在蓋（進駐新商辦不算：試算時多半是餐飲、零售）
   *   gov   補助與政策：剛拿到研發／創業補助、縣市補助（僱用獎助、就業計畫不算）、政府公告的參展補助
   * 只是篩選：不加籤、不提醒、不改狀態、不動每日新名單的挑選與排序、不動名單池原本的順序。
   */
  const NEWS_REL = {
    build: '稅籍行業是工程（裝潢、水電、機電、土木…）或正在討工程款的；有營造牌的不算',
    trade: '做批發而且在出進口廠商名冊上的，或董監事有境外公司（可談外幣）的',
    ai: '稅籍行業是電子零組件、電腦與週邊、通訊設備、半導體設備製造的',
    local: '剛買或剛租廠房、剛登記工廠、多了新廠、廠房剛蓋好的',
    gov: '剛拿到研發／創業補助、縣市補助的（僱用獎助不算）',
  };
  const NEWS_LOCAL_RE = /^(剛買廠房|剛租廠房|剛登記工廠|登記工廠|剛有新廠|多了新廠|廠房剛蓋好|正在蓋廠房)/;
  const NEWS_GOV_RE = /^(剛?拿到(研發|創業)補助|政府公告.*補助)/;
  /** { code: 稅籍行業代號, trader: 在出進口名冊, builder: 有營造牌, sigs: [訊號字] } → 對得上的新聞主題 key */
  const newsTopicsOf = ({ code, trader, builder, sigs }) => {
    const c = String(code || ''); const list = sigs || []; const out = [];
    const has = (re) => list.some((x) => re.test(String(x)));
    if (!builder && (/^4[123]/.test(c) || ['711211', '711212', '711299'].includes(c) || has(/^被?討工程款/))) out.push('build');
    if ((/^4[56]/.test(c) && trader) || has(/^可談外幣/)) out.push('trade');
    if (/^(26[1239]|27[12])/.test(c) || c.startsWith('2928')) out.push('ai');
    if (has(NEWS_LOCAL_RE)) out.push('local');
    if (has(NEWS_GOV_RE) || list.some((x) => /^縣市補助/.test(String(x)) && !/僱用|就業/.test(String(x)))) out.push('gov');
    return out;
  };
  window.newsTopicsOf = newsTopicsOf;   // 測試用
  // 版本 491：循環型 → 跟同業借＋成長 → 目標行業（有需求證據）→ 成立 2～7 年且擴張 → 其他
  const bankGapRank = (c) => (isRecurring(c) ? 0 : isCombo(c) ? 1 : (c.target && needTier(c) < NEED_TIERS.length) ? 2 : isYoungGrow(c) ? 3 : 4);
  window.bankGapRankOf = bankGapRank;   // 測試用
  // 只給北北桃（版本 487；使用者：名單只要臺北、新北、桃園的公司）：查不到地址的照列
  const NBT_RE = /^(臺北|台北|新北|桃園)/;
  const inNbt = (addr) => !String(addr || '').trim() || NBT_RE.test(String(addr).trim());
  const isHiring = (c) => [...c.signals].some((x) => /^104 徵才中/.test(x));
  // 每日新名單剔除的訊號（版本 428）：營造業（有工地）、本期擴張打過的 12 家 0 接通、一半禁止推廣
  // 版本 491（使用者 12/06「營造廠放回來」）：營造業（有工地）不再剔除，一樣要有需求證據才挑
  const EXCLUDE_SIGNAL_RE = /^本期擴張/;
  // 排除訊號（版本 481）：拒絕往來廠商、欠薪（exclusion.js），訊號字都以「⚠ 」開頭；每日新名單剔除，合併頁、卡片只標出來
  const isRisky = (c) => [...c.signals].some((x) => /^⚠ /.test(x));
  // 版本 491：稅籍行業（TaxInd）也一起載好（目標行業要用）；抓不到都當沒有
  const exclusionReady = () => Promise.all([
    window.Exclusion ? window.Exclusion.ensureData().catch(() => null) : null,
    window.TaxInd ? window.TaxInd.ensureData().catch(() => null) : null,
    window.Fx ? window.Fx.ensureData().catch(() => null) : null,   // 版本 523：可談外幣
    watchParentReady().catch(() => null),   // 版本 765：負責人是上市櫃老闆的提醒
    window.GovNews ? window.GovNews.ensureData().catch(() => null) : null,   // 版本 535：政府公告
    window.OpenFun ? window.OpenFun.ensureData().catch(() => null) : null,   // 版本 536：歐噴其他資料、公司變更歷程
    window.Lawsuit ? window.Lawsuit.ensureData().catch(() => null) : null,   // 版本 562：工程款訴訟
    window.Pcc && window.Pcc.ensureSurge ? window.Pcc.ensureSurge().catch(() => null) : null,   // 版本 563：得標變多
  ]);
  /*
   * 每日新名單的規模門檻（版本 436；使用者 11/18：「你自動挑選的名單都是小企業居多」「我基本上要找可以貸放的額度是800-3000萬的客戶」「請以這樣的基準給我相對應的客戶名單」）：
   * 公開資料沒有「可貸額度」，用兩個看得到的代替——
   *   資本額 1,000 萬以上、未達 5 億（5 億以上是大企部；微企單戶往來上限 700 萬，資本額幾百萬的借不到 800 萬）；
   *   或動保上跟別家（銀行、租賃）單件擔保 800 萬以上（直接證明借得到這個量級，資本額小、查不到都算）。
   * 資本額查不到又沒有這種動保的＝規模看不出來，不挑（版本 428 是照留）。商行／企業社一樣要資本額 1,000 萬以上。
   * 例外（版本 438）：剛拿到研發／創業補助的，資本額 300 萬以上就算。
   * 只管每日自動挑的這份；各分頁、合併頁照舊全部列（排序不是門檻）。
   */
  // 版本 487（使用者 12/05：「這半年實際成績的客戶多半都是小公司，跟銀行不好借錢」→ 選「三點都改」）：下限 1,000 萬降到 500 萬（一般組的門檻），商行一樣
  const FEED_CAP_MIN = 5000000; const FEED_CAP_MAX = 500000000; const FEED_LOAN_MIN = 8000000;
  // 版本 438（使用者 11/18：「補助的門檻放寬到300萬以上吧」）：剛拿到研發／創業補助的公司多半小（256 家裡 117 家未達 1,000 萬），資本額門檻放寬到 300 萬；其他公司照舊 1,000 萬
  const FEED_GRANT_CAP_MIN = 3000000; const GRANT_SIGNAL_RE = /^剛拿到(研發|創業)補助/;
  const feedSizeOk = (c) => {
    const cap = Number(c.capital) || 0;
    if (cap >= FEED_CAP_MAX) return false;
    const grant = [...(c.signals || [])].some((x) => GRANT_SIGNAL_RE.test(x));
    return cap >= (grant ? FEED_GRANT_CAP_MIN : FEED_CAP_MIN) || (c.loanMax || 0) >= FEED_LOAN_MIN;
  };
  window.feedSizeOk = feedSizeOk;   // 測試用
  /*
   * 非必要不給（版本 507；使用者 12/07 看了每天的刪除原因檢視：「3跟4類型的減少挑給我，非必要不給」）：
   *   3 運輸、倉儲、貨運物流——他刪除時自己寫的原因「倉儲貨運的除了車貸鮮少會使用周轉金」。
   *     稅籍主行業 49～53（運輸及倉儲業）；查不到稅籍的看行業字，公司名有物流、貨運、倉儲、快遞、通運、報關也算。
   *   4 母公司是大企業——他寫的「母公司實力堅強，機會低」。公開資料看得到的四種：
   *     外國公司在台（名稱開頭「香港商」「美商」「英屬維京群島商」這種）、上市櫃公司本身、
   *     董事長同時是上市櫃公司董事長的關係企業（leads/listed/owners.json）、動保金主是上市櫃的非金融公司（集團自己出錢買設備）。
   * 不剔除：排到同一份（公司那份、商行那份）的最後面，其他合格的都挑完了才輪到；挑到的話訪談內容寫「（非必要：…）」。
   */
  const FOREIGN_CO_RE = /^(香港|澳門|美|日|韓|英|英屬[^商]{0,6}|德|法|荷蘭|新加坡|馬來西亞|薩摩亞|開曼群島|塞席爾|貝里斯|模里西斯|百慕達|瑞士|瑞典|義大利|加拿大|澳大利亞|澳洲|紐西蘭|泰|泰國|越南|菲律賓|印尼|印度|以色列|盧森堡|比利時|丹麥|芬蘭|挪威|奧地利|西班牙|愛爾蘭|安圭拉|巴拿馬|汶萊)商/;
  const LOGI_CODE_RE = /^(49|50|51|52|53)/;
  const PERSON_NAME_RE = /負責人/; const PERSON_PER_DAY = 1;   // 版本 511：個人／診所名義一天最多 1 家
  /*
   * 工程、營造、裝潢類一天最多 3 家（版本 534；使用者 12/08 看了刪除原因檢視「都做」）：
   * 目標行業（工程）排第三群、營造業又常有新工地、剛得標，12/08 的新名單 15 家約 10 家是這類，兩天裡 5 家被按「總機不轉接」刪掉。
   * 不剔除：照原本順序前 3 家照挑（今天已經挑進來的也算），第 4 家起跟「非必要」一樣排到最後。公司、商行合算。
   */
  /*
   * 網路大概查不到的排最後（版本 537；使用者 12/08 看了每晚上網查新名單「39 家只查得到 5 家」→「好，治本」）：
   * 每晚會上網查新名單在做什麼，查不到的不給、換下一家（版本 496）。12/07～12/09 查過的 79 家裡，
   * 需求證據只有「剛做進出口」、資本額未達 2,500 萬的新貿易公司幾乎都沒網站、沒新聞（約 30 家查到 0 家），一直被換掉。
   * 不剔除：跟「非必要」一樣排到最後，其他合格的挑完了才輪到；已經查過、查得到的（web-check ok）照原本順序。
   */
  const WEB_THIN_CAP = 25000000;
  const WEB_THIN_SIG_RE = /^(剛做進出口|目標行業|剛開始請人|104 徵才中|可談外幣)/;
  const webThin = (c) => {
    const sig = [...(c.signals || [])];
    if (!sig.some((x) => /^剛做進出口/.test(x)) || !sig.every((x) => WEB_THIN_SIG_RE.test(x))) return false;
    if ((Number(c.capital) || 0) >= WEB_THIN_CAP) return false;
    const wc = webCheckOf(c.key);
    return !(wc && wc.ok === true);
  };
  window.webThin = webThin;   // 測試用
  /*
   * 每一家都要查到（版本 538；使用者 12/08「我就是要你給我的新名單都要查到」「上限都可以配合你調整」）：
   * 每晚上網查過、查得到的（web-check ok）先挑，還沒查過的排在所有查得到的後面（查不到的照舊剔除）。
   * 清晨實際挑的跟前一晚試挑的若有出入，先用以前查到、還沒挑過的補，不會塞進沒查過的。設定裡一筆都沒有時不動順序。
   */
  const webUnfound = (key) => {
    const by = webChecks();
    if (!Object.keys(by).length) return 0;
    const wc = webCheckOf(key);
    return wc && wc.ok === true ? 0 : 1;
  };
  window.webUnfound = webUnfound;   // 測試用
  // 版本 554：母公司是大企業／老公司的，就算晚上查得到也排在所有人後面（不然查得到的先挑會把它又挑回來）
  const PARENT_AGE_OLD = 12;   // 版本 559：母公司成立幾年以上算「老公司」（跟 Rules.AGE_OLD 的 15 年分開）
  /*
   * 有營造牌的排最後並標出來（版本 663；使用者 12/25 講中租企金的組別分工：「一般組…只有兩種不能服務——有專業營造牌的公司（甲、乙、丙級營造公司），
   * 但同集團／同老闆有其他非營造牌的公司就能服務」，問要不要排到最後並標出來，由他決定要不要打 →「好啊」）。
   * 怎麼知道有營造牌：商工登記的所營事業有 E101011 綜合營造業（甲、乙、丙等登記的都是這一項；是許可業務，拿到營造業許可才登記得上去）——
   *   1. 登記清冊那一頁的資料本身帶營業項目；2. 每月查變更歷程時順便記（OpenFun.builderOf，leads/changes 的 bd）；
   *   3. 後台挑完、匯入前查董監事的同一次查詢（Registry.corpHolders 的 builder）；4. 名單上的公司 90 天查一次董監事時順便記（corps.bd）。
   * 不看公司名稱、不看稅籍行業（猜的不標）；專業營造業（E103…）、土木包工業（E102011）不算——他講的是甲、乙、丙。
   * 不剔除、不改狀態、不動下次聯絡日：每日新名單排到所有人後面（跟母公司是大企業同一級），挑到的訪談內容寫「（非必要：有營造牌…）」；
   * 名單池的卡片、主力名單的卡片與詳細頁標「🚧 有營造牌」。名單池合併頁的順序沒動。
   */
  const BUILDER_ITEM_RE = /(^|[^A-Z0-9])E101011(?!\d)/;
  const BUILDER_LATER = '有營造牌，一般組不能做，除非老闆另有一家沒有營造牌的公司';
  const BUILDER_BADGE = '🚧 有營造牌';
  const BUILDER_TITLE = '商工登記的所營事業有「綜合營造業」（甲、乙、丙營造牌）：一般組不能做，除非老闆另有一家沒有營造牌的公司。只是提醒，要不要打你決定。';
  const builderTax = (tax) => { const t = String(tax || '').replace(/\D/g, ''); return !!(t.length === 8 && window.OpenFun && window.OpenFun.builderOf && window.OpenFun.builderOf(t)); };
  window.builderMark = { badge: BUILDER_BADGE, title: BUILDER_TITLE };   // mix.js 的卡片用同一組字
  const parentLater = (why) => Number(/^(母公司|有營造牌)/.test(String(why || '')));
  /*
   * 學使用者手挑的（版本 553；使用者 12/13 看了約訪效率——系統挑的 203 家約到 11 家（5.4%）、他自己從找名單加的 91 家約到 12 家（13.2%）——
   * 顧問會議建議「讓系統照你手挑的挑」「先主推剛做進出口、剛拿到補助，四種沒效的訊號先暫停」→「好」「照你說的做」）：
   *   主推：剛做進出口（系統挑的打 40 家約到 5 家）、剛拿到研發／創業補助（打 11 家約到 2 家）排在同一區的最前面。
   *   先暫停：有「剛得標」（打 25 家約 0）、「跟同業借」（打 30 家約 1）、「營造業」（打 12 家約 0）、「104 徵才中」（打 21 家約 0）這四種籤的先不挑，
   *     除非同時是主推的，或是循環型（循環借款、經常得標——使用者 12/05 指定排前面，樣本太少看不出好壞，照留）。
   *     是暫停不是刪掉：要恢復，把 FEED_PAUSED 裡那一條拿掉就好。找名單合併頁的籤、順序都沒動（mergeFeed 不改）。
   *   資本額 10,000 仟以下的先：他手挑約到的 12 家對回去，看得出來的共同點只有這個——查得到資本額的 10 家全部在 10,000 仟以下；
   *     兩群合起來，10,000 仟以下打 153 家約到 18 家，超過的打 86 家約到 2 家。行業、成立年、訊號都看不出一致的共同點，沒有硬加規則。
   * 順序：本命區 → 上網查得到的 → 主推 → 資本額 10,000 仟以下 → 原本的順序（循環型 → 目標行業 → 成立 2～7 年且擴張 → 其他）。
   * 上線後四週不動順序，用來源「每日新名單-日期」分上線前後比約訪率。
   */
  const FEED_PUSH_RE = /^(剛做進出口|剛拿到(研發|創業)補助)/;
  const FEED_PAUSED = [/^剛得標/, /^跟同業借/, /^營造業/, /^104 徵才中/];
  const FEED_SMALL_CAP = 10000000;
  const isFeedPush = (c) => [...(c.signals || [])].some((x) => FEED_PUSH_RE.test(x));
  // feed-pause＝'0' 整個關掉暫停（舊測試用剛得標當假資料；要全部恢復也可以用這個）
  const feedPauseOn = () => { try { return localStorage.getItem('feed-pause') !== '0'; } catch (e) { return true; } };
  const feedPausedOf = (c) => {
    if (!feedPauseOn() || isFeedPush(c) || isRecurring(c)) return '';
    const hit = [...(c.signals || [])].find((x) => FEED_PAUSED.some((re) => re.test(x)));
    return hit ? String(hit).replace(/（.*$/, '') : '';
  };
  const feedSmallCap = (capital) => { const n = Number(capital) || 0; return n > 0 && n <= FEED_SMALL_CAP; };
  window.isFeedPush = isFeedPush; window.feedPausedOf = feedPausedOf; window.feedSmallCap = feedSmallCap;   // 測試用
  const ENG_PER_DAY = 3;
  const ENG_NOTE_RE = /目標行業（工程）|營造業（有工地）/;
  const ENG_NAME_RE = /營造|裝潢|裝修/;   // 稅籍行業不是 41～43、名稱卻是營造廠、裝修公司的也算
  const isEngC = (c) => c.target === '工程' || /^4[123]/.test(String(c.indCode || '')) || [...(c.signals || [])].some((x) => /^營造業/.test(x)) || ENG_NAME_RE.test(String(c.name || ''));
  const LOGI_IND_RE = /物流|貨運|倉儲|快遞|貨櫃|報關|船務|航運|海運|空運|^運輸/;
  const LOGI_NAME_RE = /物流|貨運|倉儲|快遞|通運|報關/;
  const FIN_NAME_RE = /銀行|租賃|融資|資融|金控|保險|信託|證券|信用合作社|農會|漁會/;
  let bigGroup = null;   // { listed: Set(上市櫃統編), group: Set(董事長是上市櫃董事長的公司統編) }
  async function bigGroupReady() {
    if (bigGroup) return bigGroup;
    const listed = new Set(); const group = new Set();
    try {
      const idx = await fetch(`leads/listed/index.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const v = encodeURIComponent((idx && idx.generatedAt) || '');
      const [own, text] = await Promise.all([
        fetch(`leads/listed/owners.json?t=${v}`, { cache: 'force-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
        fetch(`leads/listed/companies.csv?t=${v}`, { cache: 'force-cache' }).then((r) => (r.ok ? r.text() : '')).catch(() => ''),
      ]);
      Object.values(own || {}).forEach((l) => (Array.isArray(l) ? l : []).forEach((x) => { if (x && /^\d{8}$/.test(String(x.taxId))) group.add(String(x.taxId)); }));
      if (text && window.Leads && window.Leads.parseCsv) {
        const t = window.Leads.parseCsv(text); const i = (t[0] || []).findIndex((h) => String(h).replace(/^\uFEFF/, '') === '統一編號');
        if (i >= 0) t.slice(1).forEach((row) => { const id = String(row[i] || '').trim(); if (/^\d{8}$/.test(id)) listed.add(id); });
      }
    } catch (e) { /* 抓不到就當沒有，照原本的順序 */ }
    bigGroup = { listed, group };
    return bigGroup;
  }
  // 回「運輸倉儲」「母公司是大企業」或空字串；c 是 { key（統編）, name, indCode, industry }
  const laterWhyOf = (c) => {
    const tax = /^\d{8}$/.test(String(c.key || '')) ? String(c.key) : '';
    const code = String(c.indCode || '');
    if (c.builder || builderTax(tax)) return BUILDER_LATER;   // 版本 663：有營造牌的排在所有人後面
    if (code ? LOGI_CODE_RE.test(code) : LOGI_IND_RE.test(String(c.industry || ''))) return '運輸倉儲';
    if (LOGI_NAME_RE.test(String(c.name || ''))) return '運輸倉儲';
    if (FOREIGN_CO_RE.test(String(c.name || '').trim())) return '母公司是大企業';
    if (tax && bigGroup && (bigGroup.listed.has(tax) || bigGroup.group.has(tax))) return '母公司是大企業';
    if (tax && bigGroup && window.Chattel && window.Chattel.casesOf
      && window.Chattel.casesOf(tax).some((x) => x.lender && bigGroup.listed.has(String(x.lender.id || '')) && !FIN_NAME_RE.test(String(x.lender.name || '')))) return '母公司是大企業';
    // 版本 554：每晚上網查的時候查到母公司是上市櫃（parent: listed）或成立 15 年以上的老公司（parent: old）
    const wc = tax ? webCheckOf(tax) : null;
    if (wc && wc.parent === 'listed') return '母公司是大企業';
    if (wc && wc.parent === 'old') return '母公司是老公司';
    return '';
  };
  window.laterWhyOf = laterWhyOf;   // 測試用
  // 商行收現金的行業（版本 429）：稅籍行業代號前兩碼
  const CASH_CODE_RE = /^(47|48|56|96|64|55|93|90|52)/;
  // 動保擔保金額太低的不算（版本 346；使用者刪動保名單的原因之一：「設備設定的金額太低」）：300 萬以下當沒動保
  const BUY_MIN = 3000000;
  const buyBig = (c) => (c.buy.amount || 0) >= BUY_MIN;
  function mergeFeed(sources) { const { out, enrich, sort } = mergeFeedParts(sources); out.forEach(enrich); return sort(); }
  /*
   * 合併頁用（版本 733）：好幾萬家一口氣算完，慢的電腦整個畫面會定住好幾秒；一次只算十幾毫秒就讓畫面動一下，結果跟 mergeFeed 一樣。
   * 每日新名單照舊一口氣算（mergeFeed）。
   */
  const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  /** 跟 list.map(fn) 一樣，只是中間會讓畫面動 */
  async function mapSoft(list, fn) {
    const r = []; let t = performance.now();
    for (const c of list) { r.push(fn(c)); if (performance.now() - t > 12) { await breathe(); t = performance.now(); } }
    return r;
  }
  window.mapSoft = mapSoft;   // mix.js 也用
  async function mergeFeedSoft(sources) {
    const { out, enrich, sort } = mergeFeedParts(sources); await mapSoft(out, enrich); await breathe();
    const list = sort(); await breathe(); return list;
  }
  function mergeFeedParts(sources) {
    const byKey = new Map();
    sources.forEach((src) => {
      src.list.forEach((r, idx) => {
        const f = src.mod.dailyFacts ? src.mod.dailyFacts(r) : null;
        if (!f || !f.key) return;
        let c = byKey.get(f.key);
        if (!c) { c = { key: f.key, name: f.name, recs: {}, signals: new Set(), ageRank: f.ageRank, capOk: f.capOk, phone: f.phone, mobile: !!f.mobile, branchRank: f.branchRank, order: idx, industry: '', indRank: 1, sigSrc: {} }; byKey.set(f.key, c); }
        if (c.recs[src.key]) return;   // 動保一家好幾件：留在那一頁排最前面的那件
        c.recs[src.key] = r;
        if (!c.builder && BUILDER_ITEM_RE.test(String(r['營業項目'] || ''))) c.builder = true;   // 版本 663：登記清冊帶的營業項目有綜合營造業
        f.signals.forEach((x) => { c.signals.add(x); if (!c.sigSrc[x]) c.sigSrc[x] = src.key; });   // sigSrc：這個訊號是哪一份名單給的（版本 460，合併頁照那份的日期排）
        c.ageRank = Math.min(c.ageRank, f.ageRank);
        if (f.capOk) c.capOk = true;
        c.phone = c.phone || f.phone;
        c.mobile = c.mobile || !!f.mobile;
        c.capital = Math.max(c.capital || 0, Number(r.capital) || 0);   // 元；哪一頁有就用哪一頁的（動保沒有）
        c.branchRank = Math.min(c.branchRank, f.branchRank);
        c.order = Math.min(c.order, idx);
        // 行業：哪一頁有寫就用哪一頁的，幾頁都有就取最好的那級
        // 版本 489：「不是目標」不再擋整個行業（使用者 12/06：「不是目標的部分是有其他原因我才會刪除，跟行業不一定有很大的關係」），只剩固定的行業分級
        if (f.industry) { const ir = window.Rules && window.Rules.industryRank ? window.Rules.industryRank(f.industry) : 1; if (!c.industry || ir < c.indRank) { c.industry = f.industry; c.indRank = ir; } }
      });
    });
    const out = [...byKey.values()];
    const enrich = (c) => {
      // 上網查到的電話（版本 473）：公開資料沒電話、設定 found-phones 有這個統編的，算有電話
      const web = foundPhoneOf(c.key);
      if (web) { c.found = web; if (!c.phone) { c.phone = true; c.mobile = c.mobile || /^09\d{8}$/.test(String(web.tel).replace(/\D/g, '')); } }
      // 版本 356：「不是目標」太多的來源排後面那條拿掉了（使用者：「2 不行」）；demotedOrigins 只留在設定視窗當提醒
      const tax = /^\d{8}$/.test(c.key) ? c.key : '';
      c.buy = tax && window.Chattel.recentBuyOf ? window.Chattel.recentBuyOf(tax) : { grade: 3 };
      // 半年內剛買設備＝有需求才買，可能有週轉金需求（版本 344 使用者更正）：算訊號、排前面；6～12 個月前的只靠 buyRank 排次之
      if (c.buy.grade <= 1 && buyBig(c)) c.signals.add(`最近買設備（${c.buy.ym}）`);
      // 版本 436：跟別家借過最大的一件擔保金額（中租自己的不算）＝借得到的量級
      c.loanMax = tax && window.Chattel.casesOf ? window.Chattel.casesOf(tax).reduce((m, x) => (x.family !== 'chailease' && (x.amount || 0) > m ? x.amount : m), 0) : 0;
      const peer = tax && window.Chattel.peerLenderOf ? window.Chattel.peerLenderOf(tax) : '';
      if (peer) { c.signals.add(`跟同業借（${peer}）`); c.sigSrc[`跟同業借（${peer}）`] = 'ch'; }
      // 動保明細裡有兩家以上金主（租賃、銀行都算）＝很會用融資的公司，當強訊號（版本 354 使用者：「明細內有 2 間租賃或銀行的也優先給我」）
      const lenders = tax && window.Chattel.lenderCountOf ? window.Chattel.lenderCountOf(tax) : 0;
      if (lenders >= 2) c.signals.add(`動保 ${lenders} 家金主`);
      if (tax && window.Exclusion) window.Exclusion.labelsOf(tax).forEach((s) => c.signals.add(s));   // 版本 481：⚠ 拒絕往來廠商、⚠ 欠薪
      if (tax) { const bl = bossListedOf(tax); if (bl) c.bossListed = bl; }   // 版本 765：只在卡片標出來，不是籤、不改排序
      if (tax && builderTax(tax)) c.builder = true;   // 版本 663：有營造牌（不是籤：不進「符合：」、不進訊號篩選，只在卡片標出來、每日新名單排最後）
      // 版本 523（使用者 12/08 要找有 OBU、外幣需求的客戶 →「請做」）：董監事有境外公司（薩摩亞、BVI…）的標「可談外幣」；只是籤，不改排序、不算需求證據
      if (tax && window.Fx) window.Fx.labelsOf(tax).forEach((s) => c.signals.add(s));
      // 版本 535（使用者 12/08「做」）：政府公告提到在創投媒合找資金、拿參展補助、園區核准投資的，標「政府公告（創投媒合 12/08）」；只是籤，不改排序、不算需求證據
      if (tax && window.GovNews) window.GovNews.labelsOf(tax).forEach((s) => c.signals.add(s));
      // 版本 536（使用者 12/08「都做」）：近兩年增資、剛遷址、剛換董監、剛推預售屋、縣市補助（只是籤）；⚠ 全國欠薪、重大欠稅、破產清算、金管會裁罰（每日新名單剔除）
      if (tax && window.OpenFun) window.OpenFun.labelsOf(tax, c.name).forEach((s) => c.signals.add(s));   // 版本 563：名稱有「營造」、增資跨過甲等／乙等門檻的多標「營造廠可能升等」
      // 版本 562（使用者 12/17「作為一個訊號讓我參考」）：工程款訴訟的原告／被告標「討工程款（…）」「被討工程款（…）」；只是籤，不改排序、不算需求證據、不剔除
      if (window.Lawsuit) window.Lawsuit.labelsOf(c.name).forEach((s) => c.signals.add(s));
      // 版本 563（使用者 12/17「全部都做」）：得標變多（今年自己得標的金額是前兩年平均的 2 倍以上，要先墊材料和保證金）；只是籤，不改排序、不算需求證據、不剔除
      if (tax && window.Pcc && window.Pcc.surgeLabelsOf) window.Pcc.surgeLabelsOf(tax).forEach((s) => c.signals.add(s));
      // 版本 491：稅籍主行業補上（動保、標案、進出口、登記清冊本來沒有或只有大類），對得上目標行業的標「目標行業（工程／貿易／AI 硬體）」
      c.indCode = tax && window.TaxInd ? window.TaxInd.codeOf(tax) : '';
      if (c.indCode && !c.industry) { c.industry = window.TaxInd.nameOf(c.indCode); c.indRank = window.Rules && window.Rules.industryRank ? window.Rules.industryRank(c.industry) : 1; }
      c.target = targetIndOf(c);
      if (c.target) { const s = `目標行業（${c.target}）`; c.signals.add(s); }
      /*
       * 循環型客戶（版本 476；使用者 12/05 要「每年度都可以固定來輸入我業績的客戶」，「直接在我系統出現就好」）：
       * 標出來＋合併頁多兩個篩選籤；版本 477 起排最前（見 isRecurring）。
       *   循環借款：動保 5 年內 3 筆以上、分在 2 個以上年份（Chattel.repeatBorrowOf）
       *   經常得標：政府標案半年內得標 3 件以上（開口合約、年年投標的廠商）
       */
      const rep = tax && window.Chattel.repeatBorrowOf ? window.Chattel.repeatBorrowOf(tax) : null;
      if (rep) { const s = `循環借款（5 年 ${rep.n} 筆）`; c.signals.add(s); c.sigSrc[s] = 'ch'; }
      const pcc = tax && window.Pcc && window.Pcc.lookup ? window.Pcc.lookup(tax) : null;
      if (pcc && pcc.awards >= 3) { const s = `經常得標（半年 ${pcc.awards} 件）`; c.signals.add(s); c.sigSrc[s] = 'pc'; }
      /*
       * 營收推估達標（版本 478；使用者 12/05：「我要找的客戶是我給得起額度800-3000萬的客戶，中租評估額度標準很簡單以營業額的10分之1」→ 選「再加得標金額推估」）：
       * 一般公司營業額不公開，只有標案金額看得到。最近三件（不同標）決標金額加起來 4,000 萬以上＝半年就有這麼多案子，年營收至少約 8,000 萬。
       * 只能估下限、估不出上限；只標出來＋篩選，不改排序。
       */
      if (pcc) {
        const seen = new Map();
        (pcc.recent && pcc.recent.length ? pcc.recent : [pcc]).forEach((x) => { const k = `${x.agency}|${x.tender}`; if (!seen.has(k)) seen.set(k, Number(x.amount) || 0); });
        const sum = [...seen.values()].reduce((a, b) => a + b, 0);
        if (sum >= PCC_REV_MIN) { const s = `營收推估達標（半年得標 ${wanLabel(sum)}）`; c.signals.add(s); c.sigSrc[s] = 'pc'; }
      }
    };
    /*
     * 排序（版本 437）：成立 15 年以上最後（每日新名單會剔除，合併頁還看得到）→ 需求證據 A～F → 同一層有手機的先 → 離新莊近 → 原本在各頁的名次。
     * 版本 428 是「有手機的先 → 需求證據」（使用者：「比較有幫助的反而是有手機的名單，可以直接對到老闆」）；結果有證據沒手機的排在沒證據有手機的後面：
     * 合格的 2,170 家裡有證據（A～D 層）的約 300 家只有 46 家有手機，其餘幾個月都輪不到。使用者 11/18「這麼多訊號還找不出我要的客戶目標嗎？」→ 建議證據優先、手機其次 →「好」。
     */
    // 版本 451：同一層裡成立 2～7 年的先（ageRank 0），再來才是有手機的
    // 排序要比的幾項先各算一次（版本 733）：以前每比一次就重算一次，幾萬家要算上百萬次
    const sort = () => {
      const K = new Map(out.map((c) => [c, [Number(c.ageRank === 4), bankGapRank(c), -Number(isCombo(c)), needTier(c), -Number(c.ageRank === 0), -Number(!!c.mobile), c.branchRank, c.order]]));
      return out.sort((a, b) => { const x = K.get(a); const y = K.get(b); for (let i = 0; i < x.length; i += 1) { const d = x[i] - y[i]; if (d) return d; } return 0; });
    };
    return { out, enrich, sort };
  }
  /** 照總排名挑滿 n 家；srcKeys 給空陣列就是純照排名（版本 428 起每日新名單不保底，只有上網查訊號那條還用「明確訊號的先」） */
  function pickMerged(merged, n, srcKeys) {
    const out = [];
    const used = new Set();
    for (const k of srcKeys) {
      if (out.length >= n) break;
      const c = merged.find((x) => !used.has(x.key) && x.recs[k]);
      if (c) { out.push({ c, via: k }); used.add(c.key); }
    }
    for (const c of merged) {
      if (out.length >= n) break;
      if (!used.has(c.key)) { out.push({ c, via: null }); used.add(c.key); }
    }
    return out;
  }
  /*
   * 「新名單」合併頁（mix.js）用：六頁（登記清冊、動產擔保、出進口廠商、剛開始請人、剛開電子發票、新設工廠）的候選
   * 依統編合成一家、照每日新名單同一套排（mergeFeed），每家附上各頁的卡片資料（cardFacts）。
   * 藏起來的、刪過的不列（各頁的 dailyCandidates 已經濾掉）；名單裡有的照樣列，標「已在名單」（mine）。
   */
  const MIX_SOURCES = [
    { key: 'ch', tab: 'chattel', label: '動產擔保', mod: () => window.Chattel },
    { key: 'le', tab: 'leads', label: '登記清冊', mod: () => window.Leads },
    { key: 'tr', tab: 'trade', label: '出進口廠商', mod: () => window.Trade },
    { key: 'nh', tab: 'nhi', label: '剛開始請人', mod: () => window.Nhi },
    { key: 'ei', tab: 'einv', label: '剛開電子發票', mod: () => window.Einv },
    { key: 'fa', tab: 'factory', label: '新設工廠', mod: () => window.Factory },
    // 政府標案得標（版本 378；使用者：「新增一個案源來源『政府標案得標廠商』」）：g0v 標案 API 的決標公告，每天抓
    { key: 'pc', tab: 'pcc', label: '政府標案得標', mod: () => window.Pcc },
    // 產業名單（使用者：「這些資料都做，同個統編的公司依資料都合在一起」）：車輛相關業者、食品工廠、環保列管工廠、營造業
    { key: 'in', tab: 'industry', label: '產業名單', mod: () => window.Industry },
    // 104 徵才中（版本 410）：Mac 每週抓的候選池（同步檔設定 hiring-pool-104），沒有自己的分頁
    { key: 'hi', tab: '', label: '104 徵才中', mod: () => window.Hire104 },
    // 商行最後一個：同一家也在別份名單的話，加入名單走那一份的流程（訪談內容寫得比較多）
    { key: 'bz', tab: '', label: '商行／企業社', mod: () => window.Biz },   // 版本 416：商行頁收掉，「🔗 也在」只顯示字不跳頁
  ];
  window.MIX_SOURCES = MIX_SOURCES.map(({ key, tab, label }) => ({ key, tab, label }));
  /**
   * 合併頁的「已在名單」比對：名單索引建一次（合併頁可能好幾萬家，不能每家都掃一遍名單）；比對規則跟 findCustomer、匯入比對重複一樣。
   * 回一個函式：給卡片（key＝統編或來源鍵、name）回名單上那筆的摘要，沒有回 null。
   */
  function mixMineOf() {
    const byTax = new Map(); const byName = new Map();
    allViews().forEach((v) => { const t = taxKey(v); const n = nameKey(v); if (t && !byTax.has(t)) byTax.set(t, v); if (n && !byName.has(n)) byName.set(n, v); });
    return (c) => {
      const tk = taxKey({ taxId: /^\d{8}$/.test(c.key) ? c.key : '' }); const nk = nameKey({ company: c.name });
      const byN = nk ? byName.get(nk) : null;
      const v = (tk && byTax.get(tk)) || (byN && !(tk && taxKey(byN) && taxKey(byN) !== tk) ? byN : null);
      return v ? { id: v.id, addedDate: v.addedDate || '', lastDate: v.lastDate || '', nextDate: v.nextDate || '', declined: !!(v.blocked || v.outcome === 'blocked') } : null;
    };
  }
  // 每次切到合併頁重新比對（版本 336；使用者：「在找名單那我新增過來到重點名單的客戶後他的狀態沒有變更」）：
  // 以前只在第一次合併時比對一次，之後在別的分頁、別台裝置加進名單或同步拉下來的，卡片還是「加入客戶名單」
  window.mixMine = (items) => { const mineOf = mixMineOf(); (items || []).forEach((it) => { it.mine = mineOf(it); }); };
  /*
   * 合併頁的「時事」篩選（版本 460；使用者 11/30：「好你幫我多做一個時事的篩選」）：照設定 topic-boost 現在有效的主題，
   * 幫每一家標上對得上的主題（跟每日新名單 boostOf 同一個比法：行業或公司名稱），回主題名稱的清單。每次切到合併頁重標一次，主題換了不用重載。
   */
  window.mixTopics = (items) => {
    const b = boostRead(todayISO());
    (items || []).forEach((it) => { it.topic = b.themes.length ? boostOf(it, b.themes) : ''; });
    return b.themes.map((t) => t.topic);
  };
  window.mixCandidates = async () => {
    await exclusionReady();
    const srcs = MIX_SOURCES.filter((x) => x.mod() && x.mod().dailyCandidates);
    // 名單裡已經有的也列（使用者：「合併頁跟其他分頁不同，其他分頁我加入名單到重點名單後，在該分頁上還是留在上面」），卡片標「已在名單」
    const lists = await Promise.all(srcs.map((x) => x.mod().dailyCandidates({ withMine: true }).catch((e) => { console.error(e); return []; })));
    const all = await mergeFeedSoft(srcs.map((x, i) => ({ key: x.key, mod: x.mod(), list: lists[i] })));
    /*
     * 成立 15 年以上的不列（版本 452 定 10 年、版本 527 放寬到 15 年；使用者 11/29：「只要是成立年超過10年的公司都不要出現在找名單的分頁裡」）。
     * 原本是「排序不是門檻」、排在最後（版本 343）；每日新名單版本 428 起就不挑它們了，合併頁這裡也跟著不列。
     * 跟每日新名單同一條線（Rules.ageRank 4＝15 年以上）；查不到成立年的照列。已經在名單上的也不列（它們在重點名單看得到）。
     */
    // 例外（版本 484；使用者 12/05 問要不要讓成立 10 年以上的剛買廠房公司也顯示：「顯示出來」）：有「剛買廠房」的照列（排在最後，按這顆籤就照日期排）
    // 版本 585：不列的也帶著（標 old），關鍵字欄有字時才搜得到（使用者 2026/12/20：搜尋比照重點推廣名單，不管篩選）
    const isOld = (c) => c.ageRank === 4 && ![...c.signals].some((x) => /^剛買廠房/.test(x));
    window.mixOldHidden = all.filter(isOld).length;   // 合併頁底下寫「成立 15 年以上的 N 家不列」
    const mineOf = mixMineOf();
    return mapSoft(all, (c) => ({
      old: isOld(c), key: c.key, name: c.name, builder: !!c.builder, bossListed: c.bossListed || null, news: newsTopicsOf({ code: c.indCode, trader: isTrader(c), builder: !!c.builder, sigs: [...c.signals] }), signals: [...c.signals], buy: c.buy, mine: mineOf(c), industry: c.industry || '', sigSrc: c.sigSrc || {}, found: c.found || null,
      facts: srcs.filter((x) => c.recs[x.key]).map((x) => ({ key: x.key, tab: x.tab, label: x.label, ...(x.mod().cardFacts ? x.mod().cardFacts(c.recs[x.key]) : { name: c.name }) })),
    }));
  };
  /** 六份名單的更新頻率與資料到哪（合併頁底下那一行） */
  window.mixSourceStatus = async () => {
    const want = { leads: '登記清冊', chattel: '動產擔保', biz: '商行／企業社', trade: '出進口廠商', nhi: '剛開始請人', einv: '剛開電子發票', factory: '新設工廠', industry: '產業名單', pcc: '政府標案得標' };
    const rows = await Promise.all(DATA_SOURCES.filter((s) => want[s.key]).map(async (src) => {
      try {
        const res = await fetch(`${src.url}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = await res.json();
        return { key: src.key, label: want[src.key], every: src.every, at: String(src.at(j) || '').slice(0, 10), extra: src.extra(j) };
      } catch (err) { return { key: src.key, label: want[src.key], every: src.every, at: '', extra: '', err: err.message }; }
    }));
    // 104 徵才中（版本 410）：不在 repo，看同步檔裡池子的日期與家數
    if (window.Hire104) { try { await window.Hire104.ensureData(); const p = window.Hire104.poolInfo(); rows.push({ key: 'hi', label: '104 徵才中', every: '每週（Mac 假日抓）', at: p.at ? isoOfMs(p.at) : '', extra: p.at ? `${p.n} 家` : '', err: p.at ? '' : '還沒抓' }); } catch (e) { /* 沒有池子 */ } }
    return rows;
  };
  /*
   * 分頁之間互通（使用者：「分頁各自的資訊都能互通」）：
   *   1. 「這家不用了」共用一份（依統編）：在任何一頁（含合併頁）藏，六頁都藏；放回來也一起。各頁自己原本的藏起來清單照留。
   *   2. 每張卡片多一行「🔗 也在：新設工廠（2026/09 登記工廠）…」：這家在其他名單看到的那一句，點名稱跳到那一頁。
   *      各頁的資料沒載的話，打開任何一頁時在背景一起載（ensureSourcesLoaded），載好重畫。
   */
  /*
   * 「這家不用了」跟著雲端同步（版本 314；使用者在電腦上按掉的，手機打開又跑出來，要再判斷一次）：
   * src-hidden-tax 走 Store 的 settings 同步（同一個鍵取比較新的，拉下來時 applySettings 直接寫回 localStorage）。
   * 兩台各自藏了不同的家、還沒同步就會互相蓋掉，所以這台自己藏過的另外記一份（src-hidden-tax-local），
   * 看的時候兩份合起來看，存的時候也合起來存，被蓋掉的下次存檔就補回去。
   */
  const SRC_HIDDEN_KEY = 'src-hidden-tax';
  const SRC_HIDDEN_LOCAL_KEY = 'src-hidden-tax-local';
  const srcTaxKey = (t) => String(t || '').replace(/\D/g, '');
  const readSet = (key) => { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch (e) { return new Set(); } };
  let srcHiddenRaw = null; let srcHiddenSet = new Set();
  /*
   * 同一輪只讀一次 localStorage（版本 611）。找名單合併頁一次要問上萬家「這家藏起來了嗎」，以前每問一家就讀兩次
   * localStorage 再比一次字串，第一次開合併頁光這裡就卡將近一秒（藏的越多越慢）。讀過之後到這一輪事件跑完之前直接用，
   * 下一輪（同步寫回、別的分頁改過）照舊重新看。
   */
  let srcHiddenFresh = false;
  const srcHiddenLoad = () => {
    if (srcHiddenFresh) return srcHiddenSet;
    srcHiddenFresh = true; setTimeout(() => { srcHiddenFresh = false; }, 0);
    let raw = ''; try { raw = `${localStorage.getItem(SRC_HIDDEN_KEY) || ''}|${localStorage.getItem(SRC_HIDDEN_LOCAL_KEY) || ''}`; } catch (e) { raw = ''; }
    if (raw !== srcHiddenRaw) { srcHiddenRaw = raw; srcHiddenSet = new Set([...readSet(SRC_HIDDEN_KEY), ...readSet(SRC_HIDDEN_LOCAL_KEY)]); }
    return srcHiddenSet;
  };
  window.srcHiddenVersion = 0;
  window.srcHidden = (tax) => { const k = srcTaxKey(tax); return k.length === 8 && srcHiddenLoad().has(k); };
  const srcHiddenSave = (all, local) => {
    const json = JSON.stringify([...all]);
    try { localStorage.setItem(SRC_HIDDEN_KEY, json); localStorage.setItem(SRC_HIDDEN_LOCAL_KEY, JSON.stringify([...local])); } catch (e) { /* 無痕 */ }
    srcHiddenRaw = null; srcHiddenFresh = false; window.srcHiddenVersion += 1;
    if (window.Store && window.Store.setSetting) window.Store.setSetting(SRC_HIDDEN_KEY, json).then(() => scheduleSync()).catch(() => {});
  };
  window.srcHide = (tax) => { const k = srcTaxKey(tax); if (k.length !== 8) return; const all = new Set(srcHiddenLoad()); const local = readSet(SRC_HIDDEN_LOCAL_KEY); all.add(k); local.add(k); srcHiddenSave(all, local); };
  window.srcUnhide = (tax) => { const k = srcTaxKey(tax); const all = new Set(srcHiddenLoad()); const local = readSet(SRC_HIDDEN_LOCAL_KEY); if (!all.delete(k)) return; local.delete(k); srcHiddenSave(all, local); };
  let sourcesLoading = null;
  window.ensureSourcesLoaded = () => {
    if (!sourcesLoading) {
      sourcesLoading = Promise.all(MIX_SOURCES.map((x) => (x.mod() && x.mod().dailyCandidates ? x.mod().dailyCandidates().catch(() => []) : [])))
        .then(() => { if (MIX_SOURCES.some((x) => x.tab === state.tab) || state.tab === 'mix') render(); });
    }
    return sourcesLoading;
  };
  /** 這家在其他名單看到的那一句；selfTab 那一頁自己不列。沒有就回空字串 */
  window.crossLine = (tax, selfTab) => {
    const k = srcTaxKey(tax);
    if (k.length !== 8) return '';
    // 商行原本只跟健保、出進口互通；併進新名單之後跟其他六份一樣全部互通（使用者：「把商行也合併在其他分頁裡」）
    const hits = MIX_SOURCES.filter((x) => x.tab !== selfTab && x.mod() && x.mod().factsOf).map((x) => ({ x, f: x.mod().factsOf(k) })).filter((h) => h.f);
    if (!hits.length) return '';
    const box = el('p', { className: 'cross-line' }, [document.createTextNode('🔗 也在：')]);
    hits.forEach(({ x, f }, i) => box.append(i ? '・' : '', x.tab ? el('button', { className: 'link-btn cross-src', type: 'button', textContent: x.label, onclick: (e) => { e.stopPropagation(); switchTab(x.tab); } }) : el('span', { className: 'cross-src', textContent: x.label }), document.createTextNode(f.info ? `（${f.info}）` : '')));
    return box;
  };
  /*
   * 104 徵才（版本 387；使用者：「透過 104 徵才網進一步再篩選每天的名單，增加一條規則：有在 104 徵才的公司推給我每日名單」）。
   *
   * 104 擋程式（從 Actions、從 Mac 直接連都是 403），只有在使用者自己的 Chrome 裡查得到，使用者 10/25 授權走這條。
   * 所以分三段：
   *   1. 清晨後台挑完 15 家之後，再算一份「候選池」（排序接下來的 N 家、都有電話、還沒進名單），連同可以直接匯入的那一列
   *      一起寫進同步檔的設定 hiring-candidates（私人的雲端硬碟，不進 repo）。
   *   2. Mac 早上從雲端硬碟讀候選池，在 Chrome 裡逐家查 104 的「找公司」，把職缺數寫回設定 hiring-results。
   *   3. 網站開啟或同步完看到結果：有徵才的加進今天的名單（一天最多 HIRING_MAX 家，職缺多的先），卡片標「104 徵才 N 件」，
   *      今天要打排前面。沒徵才的不動，留在候選池。照使用者的原則：排序不是門檻，清晨那 15 家照舊。
   * 104 的內容只留職缺數，不存、不轉貼。
   *
   * 每週的 104 徵才中候選池（版本 405；使用者 11/05：「照建議做」）：Mac 每週一在 Chrome 抓 104「找公司」臺北＋新北的徵才中公司，
   * 用稅籍登記補統編、地址、資本額，用公開名單補電話，寫進設定 hiring-pool-104（tools/hire104-weekly.py）。每天先加上面那條的，
   * 版本 405～409 在這裡每天補最多 3 家；版本 410 起改當第九個來源（assets/js/hire104.js）跟其他八份一起揉進每日新名單、合併頁也列，這裡不再加。
   */
  const HIRING_MAX = 5;
  const HIRING_DAY = '__DAY__';   // 候選列裡「下次聯絡日」的占位，套用那天才知道排哪天
  const settingJson = async (key) => { try { const all = (await window.Store.getMeta('settings')) || {}; const e = all[key]; return e && e.v ? JSON.parse(e.v) : null; } catch (e) { return null; } };
  async function hiringCandidates(n) {
    const want = Math.max(1, Number(n) || 45);
    const today = todayISO();
    const mods = { ch: window.Chattel, le: window.Leads, tr: window.Trade, nh: window.Nhi, ei: window.Einv, fa: window.Factory, in: window.Industry, pc: window.Pcc };
    const labels = { ch: '動產擔保', le: '登記清冊', tr: '出進口廠商', nh: '剛開始請人', ei: '剛開電子發票', fa: '新設工廠', in: '產業名單', pc: '政府標案得標' };
    if (Object.values(mods).some((m) => !m) || !window.Biz) return { n: 0, notReady: true };
    const lists = await Promise.all(Object.values(mods).map((m) => m.dailyCandidates().catch(() => [])));
    let tombs = {};
    try { tombs = (await window.Store.getTombstones()).companies || {}; } catch (e) { tombs = {}; }
    const buried = (company, taxId) => window.Normalize.companyKeys({ company, taxId }).some((k) => tombs[k] !== undefined && !tombs[k].lifted);
    const SRC = Object.keys(mods).map((key, i) => ({ key, label: labels[key], mod: mods[key], list: lists[i].filter((r) => { const f = mods[key].dailyFacts ? mods[key].dailyFacts(r) : null; return f && !buried(f.name, /^\d{8}$/.test(f.key) ? f.key : ''); }) }));
    await exclusionReady();
    const merged = mergeFeed(SRC).filter((c) => feedSizeOk(c) && c.phone && !isRisky(c)).slice(0, want);   // 版本 436：跟每日新名單同一個規模門檻，不會挑的不用去 104 查
    const bzAll = await window.Biz.dailyCandidates().catch(() => []);
    const bz = bzAll.filter((r) => { const f = window.Biz.dailyFacts ? window.Biz.dailyFacts(r) : null; return f && f.phone && Number(r.capital) >= FEED_CAP_MIN && Number(r.capital) < FEED_CAP_MAX && !(Number(r.years) >= window.Rules.AGE_OLD) && !buried(r.name, r.taxId); }).slice(0, Math.ceil(want / 4));
    let head = '';
    const rowOf = (mod, r) => { const t = mod.toStandardCsv([r], [HIRING_DAY]).replace(/^\ufeff/, ''); const nl = t.indexOf('\n'); if (!head) head = t.slice(0, nl); return t.slice(nl + 1).replace(/\n$/, ''); };
    const list = [];
    merged.forEach((c) => {
      const x = SRC.find((s) => c.recs[s.key]);
      const r = c.recs[x.key];
      const sig = [...c.signals];
      r._why = sig.length ? `符合：${sig.join('、')}` : '沒有擴張或同業訊號，補位';
      list.push({ key: c.key, name: c.name, src: x.label, row: rowOf(x.mod, r) });
    });
    bz.forEach((r) => list.push({ key: String(r.taxId || '').replace(/\D/g, '') || String(r.name || '').replace(/\s/g, ''), name: r.name, src: '商行／企業社', row: rowOf(window.Biz, r) }));
    await window.Store.setSetting('hiring-candidates', JSON.stringify({ day: today, at: Date.now(), head, list }));
    return { n: list.length, day: today };
  }
  window.hiringCandidates = hiringCandidates;
  let hiringBusy = false;
  async function applyHiring() {
    if (hiringBusy || !state.records.length) return { added: 0 };
    const results = await settingJson('hiring-results');
    const pool = await settingJson('hiring-candidates');
    const applied = (await settingJson('hiring-applied')) || {};
    const existing = new Set(state.records.flatMap((r) => window.Normalize.companyKeys({ company: r.company, taxId: r.taxId })));
    const keysOf = (c) => window.Normalize.companyKeys({ company: c.name, taxId: /^\d{8}$/.test(c.key) ? c.key : '' });
    const listed = (c) => keysOf(c).some((k) => existing.has(k));
    // 一、清晨候選池裡 Mac 查到有徵才的（版本 387）
    const todo = [];
    let head = '';
    if (results && Array.isArray(results.list) && pool && Array.isArray(pool.list) && pool.head) {
      const byKey = new Map(pool.list.map((c) => [c.key, c]));
      results.list
        .filter((x) => x && Number(x.count) > 0 && byKey.has(x.key) && !applied[x.key])
        .filter((x) => !listed(byKey.get(x.key)))
        .sort((a, b) => Number(b.count) - Number(a.count))
        .slice(0, HIRING_MAX)
        .forEach((x) => { const c = byKey.get(x.key); todo.push({ key: x.key, name: c.name, row: c.row, count: Number(x.count), at: Number(x.at) }); });
      if (todo.length) head = pool.head;
    }
    // 每週 104 徵才中候選池（版本 405～407 在這裡每天補 3 家）：版本 410 起改當第九個來源，跟其他八份一起揉進每日新名單、合併頁也列，這裡不再加
    if (!todo.length) return { added: 0 };
    hiringBusy = true;
    try {
      const today = todayISO();
      const day = (window.Holidays && !window.Holidays.isWorkday(today)) ? window.Holidays.nextWorkday(today).iso : today;
      const csv = `\ufeff${[head, ...todo.map((x) => x.row.split(HIRING_DAY).join(day))].join('\n')}\n`;
      const batches = new Set(state.records.map((r) => r.source).filter((x) => String(x || '').startsWith(`每日新名單-${today}-104`)));
      const name = `每日新名單-${today}-104${batches.size ? `-${batches.size + 1}` : ''}.csv`;
      await importFiles([new File([csv], name, { type: 'text/csv' })]);
      /*
       * 從公開資料補電話、補手機（版本 394）：候選列是那家排第一的名單（多半是登記清冊）的那一列，常常沒電話；
       * 同一家在標案、新設工廠那幾份有電話或手機，各頁「加入」與每日新名單都會補，這條原本漏了
       * （使用者 10/27：「為甚麼手機沒有一起加到主力名單內？」）。
       */
      try { await publicPhones(name); } catch (e) { console.error('104 加進來的補電話', e); }
      const now = Date.now();
      for (const v of allViews().filter((x) => x.source === name)) {
        const mine = window.Normalize.companyKeys({ company: v.company, taxId: v.taxId });
        const hit = todo.find((x) => keysOf(x).some((k) => mine.includes(k)));
        if (hit) { try { await saveState(v.id, { hiring: { count: Number(hit.count), at: Number(hit.at) || now } }); } catch (e) { console.error('存 104 徵才', e); } }
      }
      todo.forEach((x) => { applied[x.key] = today; });
      await window.Store.setSetting('hiring-applied', JSON.stringify(applied));
      await reload(); render(); scheduleSync();
      const got = state.records.filter((r) => r.source === name).length;
      toast(`104 上有徵才的 ${got} 家加進${day === today ? '今天' : dateLabel(day)}的名單`);
      return { added: got, name };
    } finally { hiringBusy = false; }
  }
  window.applyHiring = applyHiring;

  window.mergedFeedPreview = async () => {   // 測試用：揉合後的排名
    const mods = [window.Chattel, window.Leads, window.Trade, window.Nhi, window.Einv, window.Factory, window.Industry, window.Pcc, window.Hire104];
    const lists = await Promise.all(mods.map((m) => m.dailyCandidates().catch(() => [])));
    const keys = ['ch', 'le', 'tr', 'nh', 'ei', 'fa', 'in', 'pc', 'hi'];
    await refreshDeleted();
    await exclusionReady();
    return mergeFeed(keys.map((key, i) => ({ key, mod: mods[i], list: lists[i] })))
      .map((c) => ({ key: c.key, name: c.name, signals: [...c.signals], srcs: Object.keys(c.recs), indRank: c.indRank, mobile: !!c.mobile, capOk: !!c.capOk, old: c.ageRank === 4, young: c.ageRank === 0, combo: isCombo(c), recurring: isRecurring(c), industry: c.industry || '', capital: c.capital || 0, loanMax: c.loanMax || 0, sizeOk: feedSizeOk(c), tier: needTier(c), hiring: isHiring(c), gap: bankGapRank(c), target: c.target || "" }));
  };
  /**
   * opts.force：不管自動有沒有開、今天挑過沒，補滿今天的額度。
   * opts.more：再補一批（額度那麼多家），不管今天已經幾家——使用者：「當天我名單用完後，我會再要求你再補給我」。
   */
  /**
   * @returns 挑的結果摘要（後台 feed-drive.mjs 印筆數用；畫面上照樣用 toast）：
   *   { picked, got, lost, skippedNoPhone, day, have, quota, bySrc, biz, name, phones? }；放假 { holiday }；排滿 { full }
   * opts.awaitPhones：等「出進口電話表 → Google 地圖補電話」跑完再回（平常是背景跑，不擋提示）
   */
  /**
   * 每天新名單 15 → 10 家（版本 451；使用者 11/29「照你說的做看看」：11 月挑了 63 家只打到 40 家，一直堆著）。
   * 只在還是 15 的時候改一次，記號跟著雲端同步；之後使用者在「每天的量」自己改成多少都不再動。
   */
  async function quotaRev451() {
    if (registryPref('new-quota-rev') === '451') return;
    const q = registryPref('new-quota');
    if (!q) return;   // 這台還沒有這個設定（新裝的、雲端還沒同步下來）：先不記，不然記號同步出去，別台的 15 就不會改了
    // 兩個設定要一個寫完再寫下一個：Store.setSetting 是「讀整包、改、寫回」，同時寫會互相蓋掉
    try {
      if (q === '15') await window.Store.setSetting('new-quota', '10');
      await window.Store.setSetting('new-quota-rev', '451');
      scheduleSync();
    } catch (err) { console.error('新名單額度改 10 家', err); }
  }
  /**
   * 主力名單一天 25 → 10 家（版本 550；使用者 2026/12/11 看了約訪率分析「照你說的做」）：
   * 10/1～12/11 主力名單每 100 通約到 2.4 場，是各名單最低的。只在還超過 10 家的時候改一次，記號跟著雲端同步；
   * 之後使用者在「每天打得完幾家」自己改成多少都不再動。
   */
  async function mainCapRev550() {
    if (registryPref('main-cap-rev') === '550') return;
    // 這台還沒有額度設定（新裝的、雲端還沒同步下來）：先不記，不然記號同步出去，別台就不會改了
    if (!registryPref('main-cap') && !registryPref('daily-cap')) return;
    try {
      if (mainCap() > 10) await window.Store.setSetting('main-cap', '10');
      await window.Store.setSetting('main-cap-rev', '550');
      scheduleSync();
    } catch (err) { console.error('主力名單額度改 10 家', err); }
  }
  window.mainCapRev550 = mainCapRev550;   // 測試用
  /*
   * 時事名單（版本 455）。使用者 11/29：GTA6 上市後問有什麼生意可以服務，整理了一份電玩周邊通路的名單 →
   * 「先不要填入，這幾間名單請幫我在接下來的每天挑進來給我」。
   * 一份跟時事有關的名單放在會同步的設定 topic-queue（後台用 feed-drive.mjs --queue-json 寫進來，不進 repo）：
   *   { at, topic: '時事的名稱', perDay: 一天帶幾家, until: 'YYYY-MM-DD'（過了就不帶）, list: [{ key: 統編, row: 標準 15 欄一列 }] }
   * 每天挑新名單時先從佇列前面帶 perDay 家（算在當天的新名單額度裡），其餘額度照舊挑；帶進來的、已經在名單上的、以前刪掉過的從佇列拿掉。
   */
  const TOPIC_KEY = 'topic-queue';
  const TOPIC_HEAD = ['公司名稱', '統編', '分級', '成立', '資本額', '電話', '負責人', 'KEYMAN', '產業別', '下次聯絡日', '最近聯絡日', '訪談內容', '地址', '名單新增日期', '國家'];
  function topicRead() {
    try { const q = JSON.parse(localStorage.getItem(TOPIC_KEY) || 'null'); return q && Array.isArray(q.list) ? q : null; } catch (e) { return null; }
  }
  const topicPerDay = (q) => Math.max(1, Math.min(50, Math.round(Number(q && q.perDay) || 3)));
  function topicInfo() {
    const q = topicRead();
    if (!q || !q.list.length) return null;
    return { topic: String(q.topic || '時事'), perDay: topicPerDay(q), until: String(q.until || ''), left: q.list.length, expired: !!(q.until && todayISO() > q.until) };
  }
  /*
   * 時事優先（版本 458）。使用者 11/29：「每天看，根據時事調整從找名單中挑選隔天的電話給我」。
   * Claude 每天看新聞，把還有效的時事主題寫在會同步的設定 topic-boost（後台用 feed-drive.mjs --boost-topic 寫）：
   *   { at, perDay: 一天最多幾家, themes: [{ topic: '時事名稱', re: '行業或公司名稱的正規式', until: 'YYYY-MM-DD' }] }
   * 每天挑新名單時，找名單（九份清冊揉在一起）裡行業或公司名稱對得上的先挑、一天最多 perDay 家，備註多一個「時事（名稱）」；
   * 對得上就算有需求證據（不會因為沒有其他訊號被剔除），超過 perDay 而且沒有其他證據的當天不挑。其他剔除條件（成立年、規模、電話…）照舊。
   * 有時事優先的日子，時事名單（上面的佇列）只補到 perDay 為止。
   */
  const BOOST_KEY = 'topic-boost';
  function boostRead(today) {
    try {
      const q = JSON.parse(localStorage.getItem(BOOST_KEY) || 'null');
      if (!q || !Array.isArray(q.themes)) return { perDay: 3, themes: [] };
      const themes = q.themes.map((t) => {
        try { return t && t.topic && t.re && (!t.until || today <= t.until) ? { topic: String(t.topic), until: String(t.until || ''), re: new RegExp(t.re) } : null; } catch (e) { return null; }
      }).filter(Boolean);
      return { perDay: Math.max(1, Math.min(20, Math.round(Number(q.perDay) || 3))), themes };
    } catch (e) { return { perDay: 3, themes: [] }; }
  }
  const boostOf = (c, themes) => { const text = `${c.industry || ''} ${c.name || ''}`; const t = themes.find((x) => x.re.test(text)); return t ? t.topic : ''; };
  window.boostInfo = () => boostRead(todayISO());   // 測試用
  function topicTake(need, today, notBuried, cap) {
    const q = topicRead();
    if (!q || !q.list.length) return { rows: [], q: null, keep: [] };
    if (q.until && today > q.until) return { rows: [], q, keep: q.list };
    const per = Math.max(0, Math.min(topicPerDay(q), need, cap == null ? Infinity : cap));
    const have = new Set(allViews().map((v) => String(v.taxId || '').replace(/\D/g, '')).filter(Boolean));
    const rows = []; const keep = [];
    q.list.forEach((it) => {
      const row = it && it.row;
      if (!Array.isArray(row) || row.length < 13 || !row[0]) return;   // 壞掉的列丟掉
      const tax = String(row[1] || '').replace(/\D/g, '');
      if ((tax && have.has(tax)) || !notBuried(String(row[0]), tax)) return;   // 已經在名單上、以前刪掉過：從佇列拿掉
      if (rows.length < per && window.Normalize.extractPhones(String(row[5] || '')).length) rows.push(row); else keep.push(it);
    });
    return { rows, q, keep };
  }
  async function topicSave(q, keep) {
    await window.Store.setSetting(TOPIC_KEY, keep.length ? JSON.stringify({ ...q, list: keep }) : '');
    scheduleSync();
  }
  const topicCsv = (rows, day, today) => {
    const cell = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [TOPIC_HEAD, ...rows.map((r) => { const x = r.slice(0, 15); while (x.length < 15) x.push(''); x[9] = day; x[13] = today; return x; })];
    return `\uFEFF${lines.map((r) => r.map(cell).join(',')).join('\n')}\n`;
  };
  window.topicInfo = topicInfo;   // 測試用
  async function dailyFeed(opts) {
    await quotaRev451();
    await mainCapRev550();
    const { force = false, more = false, awaitPhones = false, forDay = '' } = opts || {};
    if (feeding) return { picked: 0, busy: true };
    if (!force && !more && !dailyFeedOn()) return { picked: 0, off: true };
    // 版本 539：後台晚上就挑明天的（forDay＝明天），只有後台能指定，使用者自己按的照舊是今天
    const today = (BACKEND_RUN && /^\d{4}-\d{2}-\d{2}$/.test(String(forDay || ''))) ? String(forDay) : todayISO();
    if (!more && window.Holidays && !window.Holidays.isWorkday(today)) return { picked: 0, holiday: true, day: today };
    if (!force && !more && registryPref('daily-feed-on') === today) return { picked: 0, done: true, day: today };
    // 後台三天內挑過（feed-backend-last，只有後台會寫）：這台裝置的自動挑不跑，不然網站開著跨過 0:00 就先挑了 15 家沒查訊號的，
    // 後台 05:30 來看到排滿就不挑（10/12 第一次正式跑就是這樣，版本 331）。使用者自己按「再補」照常。
    if (!force && !more && !BACKEND_RUN && feedBackendActive()) return { picked: 0, backend: true, day: today };
    if (!state.records.length && !more) return { picked: 0, empty: true };   // 還沒有主名單，先不餵
    if (!window.Chattel || !window.Leads || !window.Biz || !window.Trade || !window.Nhi || !window.Einv || !window.Factory || !window.Industry || !window.Pcc) { if (more) toast('清冊還沒載好，請重新整理再試'); return { picked: 0, notReady: true }; }
    /*
     * 有開雲端同步的話，今天要先同步成功過才挑：另一台昨天挑的還沒同步進來就挑，
     * 同樣的公司會再進來一次（9/27 手機補的六家，9/29 電腦全部又挑了一遍）。
     * 自動的那條就等同步成功（每分鐘會再看）；使用者自己按的先同步一次，失敗就先不補。
     */
    if (window.DriveSync && window.DriveSync.isConfigured()) {
      let last = 0;
      try { last = Number(await window.Store.getMeta('lastSyncAt')) || 0; } catch (e) { last = 0; }
      const syncedToday = last && new Date(last).toDateString() === new Date().toDateString();
      if (!syncedToday) {
        if (!force && !more) return { picked: 0, notSynced: true };
        const ok = await runSync({ quiet: true });
        if (!ok) { toast('先同步雲端再挑新名單，不然會跟另一台裝置挑到重複的；請按上面的 ⟳ 同步'); return; }
      }
    }
    feeding = true;
    try {
      // 假日按「再補」：排到下一個上班日，不要把名單排在放假那天（使用者：「避開台灣的假日及連續假日」）
      const day = (window.Holidays && !window.Holidays.isWorkday(today)) ? window.Holidays.nextWorkday(today).iso : today;
      const have = allViews().filter((v) => isFreshLead(v) && v.nextDate === today).length;
      const need = more ? Math.max(1, newQuota()) : newQuota() - have;
      if (need <= 0) { registryPref('daily-feed-on', today); if (force) toast(`今天的 ${newQuota()} 家新名單已經排滿`); return { picked: 0, full: true, have, quota: newQuota(), day }; }
      await exclusionReady();   // 版本 481：排除訊號載好才挑（抓不到就當沒有）
      await bigGroupReady();   // 版本 507：上市櫃與關係企業名單（非必要不給）
      const [chAll, leAll, bzAll, trAll, nhAll, eiAll, faAll, inAll, pcAll, hiAll] = await Promise.all([
        window.Chattel.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Leads.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Biz.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Trade.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Nhi.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Einv.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Factory.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Industry.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Pcc.dailyCandidates().catch((e) => { console.error(e); return []; }),
        window.Hire104 ? window.Hire104.dailyCandidates().catch((e) => { console.error(e); return []; }) : [],
      ]);
      /*
       * 挑之前先把匯入時會被擋下來的剔掉，不然挑了 10 家只進來 8 家（使用者：「新名單匯入的數字不到 10 間」）：
       *   - 以前刪掉的公司（公司墓碑；「整理未排定的名單」刪了一百多家）
       *   - 兩份清冊裡同一家（登記清冊有變更、動保也有它）只算一次
       */
      let tombs = {};
      try { tombs = (await window.Store.getTombstones()).companies || {}; } catch (e) { tombs = {}; }
      const buried = (company, taxId) => window.Normalize.companyKeys({ company, taxId }).some((k) => tombs[k] !== undefined && !tombs[k].lifted);
      const notBuried = (company, taxId) => !buried(company, taxId);
      const boost = boostRead(today);   // 時事優先（版本 458）
      /*
       * 商行以外的五頁揉在一起（使用者：「除了商行那頁外其他五頁揉在一起，照總分挑但每分頁至少保底」）：
       * 依統編合成一家，各頁的訊號加總算分（mergeFeed），每頁先保底挑一家（照總排名），剩下照總分挑。
       * 商行照原本的規則與比例，自己一份。
       */
      const SRC = [
        { key: 'ch', label: '動產擔保', mod: window.Chattel, list: chAll.filter((r) => notBuried(r.cust.name, r.cust.id)) },
        { key: 'le', label: '登記清冊', mod: window.Leads, list: leAll.filter((r) => notBuried(r['公司名稱'], r['統一編號'])) },
        { key: 'tr', label: '出進口廠商', mod: window.Trade, list: trAll.filter((r) => notBuried(r.name, r.taxId)) },
        { key: 'nh', label: '剛開始請人', mod: window.Nhi, list: nhAll.filter((r) => notBuried(r.name, r.taxId)) },
        { key: 'ei', label: '剛開電子發票', mod: window.Einv, list: eiAll.filter((r) => notBuried(r.name, r.taxId)) },
        { key: 'fa', label: '新設工廠', mod: window.Factory, list: faAll.filter((r) => notBuried(r.name, r.taxId)) },
        { key: 'in', label: '產業名單', mod: window.Industry, list: inAll.filter((r) => notBuried(r.name, r.taxId)) },
        { key: 'pc', label: '政府標案得標', mod: window.Pcc, list: pcAll.filter((r) => notBuried(r.name, r.taxId)) },
        // 104 徵才中（版本 410）：Mac 每週抓的候選池，跟其他八份一起揉、一樣保底一家；排最後＝同一家也在別份的話用那一份的資料匯入
        { key: 'hi', label: '104 徵才中', mod: window.Hire104, list: hiAll.filter((r) => notBuried(r.name, r.taxId)) },
      ];
      /*
       * 減法（版本 428；主管建議「改成減法試試，比如我不要成立時間太久的、資本額超過五億的」，使用者 11/17「照你說的改」）：這些不打，直接剔除——
       *   成立 15 年以上；規模不合（版本 436：資本額未達 1,000 萬或 5 億以上，除非動保上跟別家單件擔保 800 萬以上；查不到資本額的也剔）；沒電話（不再花錢用 Google 地圖、Claude 找：每天 60 次找到 0～1 家）；
       *   「不是目標」刪過兩次的行業；營造業（有工地）、本期擴張；104 池子有資料時，沒在徵才「而且」沒任何需求證據的
       *   （有跟同業借、剛得標這種證據的，徵不徵才都打）。已在名單、刪過、藏起來的各頁本來就不列。
       * 剔除幾家記在 summary.excluded，後台印出來。
       */
      const poolReady = !!(window.Hire104 && window.Hire104.poolInfo && window.Hire104.poolInfo().n > 0);
      const excluded = { old: 0, capital: 0, phone: 0, industry: 0, signal: 0, hiring: 0, cash: 0, risk: 0, area: 0, web: 0, paused: 0, builder: 0 };
      const feedAddrOf = (c) => { for (const x of SRC) { const rec = c.recs[x.key]; if (rec && x.mod.cardFacts) { const f = x.mod.cardFacts(rec); if (f && f.address) return f.address; } } return ''; };
      // 後台 research=yes 時上網查訊號會順便看到官網、徵才頁的電話（版本 322）：那時沒電話的先留著，查完再決定
      const researchOn = typeof window.backendResearch === 'function' && window.researchDaily !== false;
      let merged = mergeFeed(SRC).filter((c) => {
        c.topic = boost.themes.length ? boostOf(c, boost.themes) : '';
        if (c.topic) c.signals.add(`時事（${c.topic}）`);
        if (c.ageRank === 4) { excluded.old += 1; return false; }
        if (!feedSizeOk(c)) { excluded.capital += 1; return false; }
        // 版本 668（使用者 12/26 對「資本額五億以上、有營造牌的直接不挑」：「2可以做」）：有營造牌的從排最後改成不挑（五億以上上面那條本來就不挑）
        if (c.builder || builderTax(c.key)) { excluded.builder += 1; return false; }
        if (feedNeedPhone() && !c.phone && !researchOn) { excluded.phone += 1; return false; }
        if (c.indRank === 2 && !c.target) { excluded.industry += 1; return false; }   // 版本 491：目標行業不受這條影響
        if ([...c.signals].some((x) => EXCLUDE_SIGNAL_RE.test(x))) { excluded.signal += 1; return false; }
        if (isRisky(c)) { excluded.risk += 1; return false; }   // 版本 481：拒絕往來廠商、欠薪
        if (!inNbt(feedAddrOf(c))) { excluded.area += 1; return false; }   // 版本 487：只給北北桃
        { const wc = webCheckOf(c.key); if (wc && wc.ok === false) { excluded.web += 1; return false; } }   // 版本 496：網路上查不到在做什麼的不給
        if (feedPausedOf(c)) { excluded.paused += 1; return false; }   // 版本 553：剛得標、跟同業借、營造業、104 徵才中先暫停
        // 版本 451：沒有任何需求證據的不挑，不再因為「104 徵才中」放行（只靠徵才挑進來的打過 13 家 0 約訪）；徵財務主管、徵才擴編照舊算證據
        if (needTier(c) >= NEED_TIERS.length && !c.topic && !isRecurring(c) && !isYoungGrow(c)) { excluded.hiring += 1; return false; }   // 版本 458：對得上時事的算有證據
        return true;
      });
      /*
       * 本命區優先（版本 470）。使用者 12/03：「為甚麼都沒有我本命區的名單?」→「改本命區的，不夠時改以鄰近的為主」。
       * 原本分公司遠近排在第六順位（證據、成立年、手機都一樣才看），補助、得標這幾層多半登記在臺北市，11/1 起挑的 83 家只有 20 家在自己的行銷區；
       * 規則頁：原則上不得跨區推廣，跨區一律協銷。改成先分三群——我的分公司（含跟我共用的共同區）→ 鄰近分公司 → 其他，
       * 群裡照原本的順序（兩個條件都有 → 需求證據 → 成立 2～7 年 → 手機）。只改每日新名單，找名單合併頁的順序不動。
       */
      const areaRank = (n) => (n <= 1 ? 0 : n < 8 ? 1 : 2);
      const areaM = (c) => areaRank(c.branchRank);
      const areaB = (r) => areaRank(((window.Biz.dailyFacts ? window.Biz.dailyFacts(r) : null) || {}).branchRank);
      // 版本 553：主推的先、資本額 10,000 仟以下的先，其他照原本的順序（下面再照本命區分群，群裡就是這個順序）
      merged = merged.map((c, i) => [c, i]).sort((a, b) => Number(isFeedPush(b[0])) - Number(isFeedPush(a[0])) || Number(feedSmallCap(b[0].capital)) - Number(feedSmallCap(a[0].capital)) || a[1] - b[1]).map(([c]) => c);
      merged = merged.map((c, i) => [c, i]).sort((a, b) => areaM(a[0]) - areaM(b[0]) || a[1] - b[1]).map(([c]) => c);
      const mergedKeys = new Set(merged.map((c) => c.key));
      const bizKey = (r) => String(r.taxId || '').replace(/\D/g, '') || String(r.name || '').replace(/\s/g, '');
      const bzSeen = new Set();
      let bz = bzAll.filter((r) => { const k = bizKey(r); if (!k || bzSeen.has(k) || mergedKeys.has(k) || !notBuried(r.name, r.taxId)) return false; bzSeen.add(k); return true; });
      // 商行也一樣：成立 15 年以上的剔除（版本 469 定 10 年、版本 527 放寬；使用者 12/02：「商行的部分如果沒有滿足成立年的條件就不用給我了」）。
      // 原本只是排最後（版本 345），十年內的挑完就會輪到；跟公司同一條線，查不到成立年的照舊。商行頁自己的四級順序在各級裡照舊
      const oldBiz = (r) => Number(r.years) >= window.Rules.AGE_OLD;   // 版本 527：10 → 15 年
      bz = bz.filter((r) => { if (!oldBiz(r)) return true; excluded.old += 1; return false; });
      const mobileB = (r) => !!((window.Biz.dailyFacts ? window.Biz.dailyFacts(r) : null) || {}).mobile;   // 有手機的先（版本 347）
      const fitB = (r) => { const f = (window.Biz.dailyFacts ? window.Biz.dailyFacts(r) : null) || {}; return Number(!!(f.capOk && f.mobile)); };   // 規模符合且有手機最前面（版本 374）
      bz = bz.filter((r) => { if (Number(r.capital) >= FEED_CAP_MIN && Number(r.capital) < FEED_CAP_MAX) return true; excluded.capital += 1; return false; });   // 商行也一樣：資本額 1,000 萬以上（版本 436；原本 200 萬，版本 362）
      // 商行也剔除沒電話的（版本 428）
      if (feedNeedPhone()) bz = bz.filter((r) => { const bf = window.Biz.dailyFacts ? window.Biz.dailyFacts(r) : null; if (bf && bf.phone) return true; excluded.phone += 1; return false; });
      // 商行剔除收現金的（版本 429；使用者 11/17：「商行的挑選邏輯能避免掉收現金的行業嗎」→「好」）：
      // 不開統一發票的（免用＝每月 20 萬以下的小店；稅籍沒這欄的不算）、稅籍行業前兩碼是零售 47／48、餐飲 56、美容美髮洗衣 96、典當投資 64、住宿 55、娛樂 93、藝文表演 90、停車場 52。
      // 商行那一頁照舊全部列，只有每日自動挑的這份剔除
      bz = bz.filter((r) => { if (inNbt(r.address)) return true; excluded.area += 1; return false; });   // 商行也只給北北桃（版本 487）
      // 商行也剔除拒絕往來廠商、欠薪的（版本 481）
      if (window.Exclusion) bz = bz.filter((r) => { if (!window.Exclusion.lookup(r.taxId)) return true; excluded.risk += 1; return false; });
      bz = bz.filter((r) => { const wc = webCheckOf(r.taxId); if (!(wc && wc.ok === false)) return true; excluded.web += 1; return false; });   // 版本 496
      bz = bz.filter((r) => { if (r.invoice === false || CASH_CODE_RE.test(String(r.code || ''))) { excluded.cash += 1; return false; } return true; });
      bz = bz.map((r, i) => [r, i]).sort((a, b) => areaB(a[0]) - areaB(b[0]) || Number(feedSmallCap(b[0].capital)) - Number(feedSmallCap(a[0].capital)) || fitB(b[0]) - fitB(a[0]) || Number(mobileB(b[0])) - Number(mobileB(a[0])) || a[1] - b[1]).map(([r]) => r);
      const googleHits = new Map();   // 版本 428 起挑名單前不查 Google 地圖了；只剩上網查訊號時順便看到的電話（kind 'web'）會放進來
      const addrOf = (c) => { for (const x of SRC) { const rec = c.recs[x.key]; if (rec && x.mod.cardFacts) { const f = x.mod.cardFacts(rec); if (f && f.address) return f.address; } } return ''; };
      /*
       * 網路查擴張訊號（版本 322；使用者：「挑出名單後，也在網路上搜尋到有擴張訊號的資訊再給我名單，這樣相對精準」）。
       * 使用者定的順序：1 挑名單 → 2 網路上確認擴張訊號 → 3 找電話 → 4 給他。所以這段在電話關卡「前面」。
       * 只有後台（feed-drive.mjs 用 Playwright 掛進來的 window.backendResearch，背後是 Claude＋網路搜尋）才有；
       * 候選前面夠用的那段（額度兩倍）每家查一次，查到擴張訊號的排前面——是排序不是門檻，訊號那句寫進訪談內容，
       * 來源網址存進追蹤狀態（詳細頁看得到）。官網、104 上查到的電話一起回來，下面找電話那關直接用，省 Google 地圖的額度。
       * 送出去的只有公司名、統編、地址。
       */
      /*
       * 跟使用者的規則怎麼合（使用者：「最後是有效的名單要滿足我的規則」→ 選 A）：規則優先、訊號其次。
       * 符合規則＝資本額 300～6,000 萬 且 我的分公司（利率不敏感本來就是排序裡的訊號）。只拿符合規則的去上網查，
       * 排序是「符合規則的在前 → 有訊號的在前 → 原本的名次」；符合規則的不夠額度才用不符合的補（排序不是門檻，額度一定補滿）。
       */
      const intel = new Map();
      let research = null;
      const rulesOkM = (c) => !!c.capOk && c.branchRank === 0;
      const rulesOkB = (r) => { const f = window.Biz.dailyFacts ? window.Biz.dailyFacts(r) : null; return !!(f && f.capOk && f.branchRank === 0); };
      /*
       * 使用者：「這 15 通要符合網路有明確的擴張訊號，如果在網路上沒有符合擴張訊號就挑其他名單給我」：
       * 一批一批查（一批＝額度），算「明確訊號（分數 2 以上）又大概有電話（公開資料有、或官網上看到）」的夠不夠額度，
       * 不夠就查下一批，最多查到額度的 2 倍（版本 349 從 4 倍降下來）就停，免得一天燒太多。挑的時候明確訊號的先進，不夠才用其他的補滿。
       */
      const strongKey = (k) => { const v = intel.get(k); return !!(v && v.expansion && (v.score || 0) >= 2); };
      // 版本 349：每日新名單預設不上網查（使用者：「先關掉不做，這我發現好像沒幫助」）；後台 research=yes 手動跑才查。主力客戶每月那條另外算
      if (typeof window.backendResearch === 'function' && window.researchDaily !== false && (merged.length || bz.length)) {
        const taxOf = (k) => (/^\d{8}$/.test(k) ? k : '');
        const queue = [
          ...merged.filter(rulesOkM).map((c) => ({ key: c.key, name: c.name, taxId: taxOf(c.key), address: addrOf(c), known: !!c.phone })),
          ...bz.filter(rulesOkB).map((r) => ({ key: bizKey(r), name: r.name, taxId: String(r.taxId || '').replace(/\D/g, ''), address: r.address || '', known: !!(window.Biz.dailyFacts ? (window.Biz.dailyFacts(r) || {}).phone : false) })),
        ];
        const cap = Math.max(need * 2, 20);   // 版本 349：4 倍 → 2 倍（額度 15 → 最多查 30 家）。一天查 60 家約 US$5.5 但明確訊號只有 0～2 家，先減半看訊號數有沒有差
        let asked = 0;
        const likely = () => queue.researched.filter((it) => strongKey(it.key) && (it.known || (intel.get(it.key).phone && window.Normalize.extractPhones(intel.get(it.key).phone).length))).length;
        queue.researched = [];
        try {
          while (queue.length && asked < cap && likely() < need) {
            const batch = queue.splice(0, Math.max(1, Math.min(need, cap - asked)));
            const got = (await window.backendResearch(batch.map(({ key, name, taxId, address }) => ({ key, name, taxId, address })))) || {};
            asked += batch.length;
            Object.entries(got).forEach(([k, v]) => { if (v) intel.set(k, v); });
            queue.researched.push(...batch);
          }
        } catch (err) { console.error('網路查擴張訊號', err); research = { asked, withSignals: 0, strong: 0, error: String(err && err.message ? err.message : err) }; }
        const score = (k) => { const v = intel.get(k); return v && v.expansion ? (v.score || 1) : 0; };
        merged = merged.map((c, i) => [c, i]).sort((a, b) => areaM(a[0]) - areaM(b[0]) || Number(rulesOkM(b[0])) - Number(rulesOkM(a[0])) || Number(strongKey(b[0].key)) - Number(strongKey(a[0].key)) || score(b[0].key) - score(a[0].key) || a[1] - b[1]).map(([c]) => c);
        bz = bz.map((r, i) => [r, i]).sort((a, b) => areaB(a[0]) - areaB(b[0]) || Number(mobileB(b[0])) - Number(mobileB(a[0])) || Number(rulesOkB(b[0])) - Number(rulesOkB(a[0])) || Number(strongKey(bizKey(b[0]))) - Number(strongKey(bizKey(a[0]))) || score(bizKey(b[0])) - score(bizKey(a[0])) || a[1] - b[1]).map(([r]) => r);
        if (!research) research = { asked, withSignals: [...intel.values()].filter((v) => v.expansion).length, strong: [...intel.values()].filter((v) => v.expansion && (v.score || 0) >= 2).length };
      }
      const gate = { tried: 0, found: 0, error: '' };   // 版本 428 起不查 Google 地圖；留欄位給後台報告
      const hunt = { tried: 0, found: 0 };   // 版本 428 起不用 Claude 找電話；留欄位給後台報告
      // 上網查過的：沒電話但官網／徵才頁看到電話的留下（匯入後填進去，來源標「網路」），其他沒電話的這時才剔除
      if (feedNeedPhone() && researchOn) {
        merged = merged.filter((c) => {
          if (c.phone) return true;
          const it = intel.get(c.key);
          if (it && it.phone && window.Normalize.extractPhones(it.phone).length) { googleHits.set(c.name, { phone: it.phone, name: c.name, address: addrOf(c), maps: '', website: (it.sources || [])[0] || '', kind: 'web' }); return true; }
          excluded.phone += 1; return false;
        });
      }
      const skippedNoPhone = excluded.phone;   // 版本 428：沒電話的直接剔除，不再用 Google 地圖、Claude 找
      // 額度（版本 428）：公司 2/3、商行 1/3（15 家＝10＋5；商行約訪率 13.9% 是公司名單的兩倍），哪邊不夠另一邊補；不再按來源配額、不保底
      // 版本 437：有需求證據（A～D 層）的公司先拿——還夠整份額度時商行不佔名額，不夠的部分才照舊分給商行（最多 1/3）與其他公司
      // 版本 451：商行固定約 1/3，不再等有證據的公司不夠才給（商行打過 25 家約到 5 家，是各來源最高的）
      // 版本 507：運輸倉儲、母公司是大企業的排到最後（非必要不給）——其他合格的都挑完了才輪到
      merged.forEach((c) => { c.later = laterWhyOf(c); });
      /*
       * 個人／診所名義一天最多 1 家（版本 511；使用者 12/07 刪除時寫「沒統編可操作」，看了建議回「診所名義先維持挑給我，但家數降低」）：
       * 動保上用負責人個人名義登記的（名稱有「負責人」，多半是診所、工作室）不剔除，照原本順序第一家照挑，
       * 同一天第二家起（今天已經挑進來的也算）跟「非必要」一樣排到最後。
       */
      let personN = allViews().filter((v) => isFreshLead(v) && v.nextDate === day && PERSON_NAME_RE.test(String(v.company || ''))).length;   // 今天已經挑過的（再補時）也算
      merged.forEach((c) => { if (!c.later && PERSON_NAME_RE.test(String(c.name || ''))) { personN += 1; if (personN > PERSON_PER_DAY) c.later = '個人／診所名義'; } });
      let engN = allViews().filter((v) => isFreshLead(v) && v.nextDate === day && (ENG_NOTE_RE.test(String(v.notesRaw || '')) || ENG_NAME_RE.test(String(v.company || '')) || /^4[123]/.test(window.TaxInd && window.TaxInd.codeOf && /^\d{8}$/.test(String(v.taxId || '')) ? String(window.TaxInd.codeOf(v.taxId) || '') : ''))).length;   // 版本 534：今天已經挑過的也算
      merged.forEach((c) => { if (!c.later && isEngC(c)) { engN += 1; if (engN > ENG_PER_DAY) c.later = '工程類今天已滿 3 家'; } });
      merged.forEach((c) => { if (!c.later && webThin(c)) c.later = '網路大概查不到'; });   // 版本 537
      const laterB = new Map(bz.map((r) => [r, laterWhyOf({ key: String(r.taxId || '').replace(/\D/g, ''), name: r.name, indCode: String(r.code || ''), industry: (r.inds && r.inds[0]) || '' })]));
      merged = merged.map((c, i) => [c, i]).sort((a, b) => parentLater(a[0].later) - parentLater(b[0].later) || webUnfound(a[0].key) - webUnfound(b[0].key) || Number(!!a[0].later) - Number(!!b[0].later) || a[1] - b[1]).map(([c]) => c);
      bz.forEach((r) => { if (!laterB.get(r) && (/^4[123]/.test(String(r.code || '')) || ENG_NAME_RE.test(String(r.name || '')))) { engN += 1; if (engN > ENG_PER_DAY) laterB.set(r, '工程類今天已滿 3 家'); } });   // 版本 534：商行的工程行一起算
      bz = bz.map((r, i) => [r, i]).sort((a, b) => parentLater(laterB.get(a[0])) - parentLater(laterB.get(b[0])) || webUnfound(bizKey(a[0])) - webUnfound(bizKey(b[0])) || Number(!!laterB.get(a[0])) - Number(!!laterB.get(b[0])) || a[1] - b[1]).map(([r]) => r);
      const later = { logistics: merged.filter((c) => c.later === '運輸倉儲').length + [...laterB.values()].filter((x) => x === '運輸倉儲').length, group: merged.filter((c) => c.later === '母公司是大企業').length + [...laterB.values()].filter((x) => x === '母公司是大企業').length, person: merged.filter((c) => c.later === '個人／診所名義').length, eng: merged.filter((c) => c.later === '工程類今天已滿 3 家').length + [...laterB.values()].filter((x) => x === '工程類今天已滿 3 家').length, web: merged.filter((c) => c.later === '網路大概查不到').length, oldParent: merged.filter((c) => c.later === '母公司是老公司').length + [...laterB.values()].filter((x) => x === '母公司是老公司').length, groupReg: 0, groupOld: 0, builder: merged.filter((c) => c.later === BUILDER_LATER).length + [...laterB.values()].filter((x) => x === BUILDER_LATER).length, builderReg: 0 };
      // 時事優先（版本 458）：對得上時事的最多 perDay 家排到最前面；超過的、又沒有其他需求證據的今天不挑
      const boostMatched = merged.filter((c) => c.topic).length;
      const topicFirst = merged.filter((c) => c.topic).slice(0, boost.perDay);
      if (boostMatched) {
        const first = new Set(topicFirst.map((c) => c.key));
        merged = [...topicFirst, ...merged.filter((c) => !first.has(c.key) && !(c.topic && needTier(c) >= NEED_TIERS.length))];
      }
      // 時事名單（版本 455）：從佇列帶 perDay 家，算在今天的額度裡；有時事優先的日子只補到 perDay 為止。剩下的額度（rest）照舊挑
      const topic = topicTake(need, today, notBuried, boost.themes.length ? Math.max(0, boost.perDay - topicFirst.length) : null);
      const rest = need - topic.rows.length;
      let bizTake = Math.min(bz.length, Math.round(rest / 3));
      const mixTake = Math.min(merged.length, rest - bizTake);
      bizTake = Math.min(bz.length, rest - mixTake);
      // 有上網查的話：明確訊號的先挑，不夠才用其他的補滿額度；沒有就純照排名
      let picks;
      if (research) {
        const strongM = merged.filter((c) => strongKey(c.key));
        picks = pickMerged(strongM, mixTake, []);
        if (picks.length < mixTake) { const used = new Set(picks.map((p) => p.c.key)); picks.push(...pickMerged(merged.filter((c) => !used.has(c.key)), mixTake - picks.length, [])); }
      } else picks = pickMerged(merged, mixTake, []);
      /*
       * 母公司是大企業，挑之前再查一次董監事（版本 534；使用者 12/08 刪了兩家：母公司是上櫃集團、外商子公司，版本 507 的名稱與董事長比對都沒擋到 →「都做」）：
       * 要挑的公司查 g0v 的董監事名單（Registry.corpHolders），有董監事代表上市櫃公司（統編對 leads/listed）或外國公司
       * （不含薩摩亞、英屬維京群島這種境外控股——那多半是台灣老闆自己的控股公司）的，排到最後、換下一家，最多換三輪、查 40 家。查不到就照挑。
       */
      // 只在後台（每天自動挑那支）查：使用者自己按「再補」不等這一步；連續兩家連不上就不查了，照挑
      /*
       * 版本 554（使用者 12/11 看了刪除原因檢視「好」：他自己寫「母公司資力雄厚」「母公司是 1990 的老廠，難有機會合作」刪了兩家）：
       * 董監事代表的公司（沒上市櫃的）再查它的成立日期，成立 15 年以上（Rules.AGE_OLD）的也排到最後、換下一家，訪談內容寫「非必要：母公司是老公司」。
       */
      if ((BACKEND_RUN || window.__feedGroupCheck) && window.Registry && window.Registry.corpHolders && picks.length) {
        const checked = new Map(); const parentAge = new Map(); let asked = 0; let fails = 0;
        const ageOld = PARENT_AGE_OLD;   // 版本 559：15 → 12 年（使用者 12/15 刪除時寫「母公司成立時間超過12年，資力應該有，需要錢的機率低」→「好」）
        const oldParent = async (ids) => {
          if (!window.Registry.corpFounded) return false;
          for (const id of ids.slice(0, 2)) {
            if (!parentAge.has(id)) {
              if (asked >= 40 || fails >= 2) return false;
              asked += 1;
              let y = null;
              try { const r = await window.Registry.corpFounded(id); if (r && r.ok) y = r.year; else if (r && /連不上|HTTP/.test(String(r.reason || ''))) fails += 1; } catch (e) { y = null; }
              parentAge.set(id, y);
            }
            const y = parentAge.get(id);
            if (y && Number(String(today).slice(0, 4)) - y >= ageOld) return true;
          }
          return false;
        };
        // 回「母公司是大企業」「母公司是老公司」或空字串
        const hitOf = async (c) => {
          if (checked.has(c.key)) return checked.get(c.key);
          let hit = '';
          if (/^\d{8}$/.test(c.key) && asked < 40 && fails < 2) {
            asked += 1;
            try {
              const res = await window.Registry.corpHolders(c.key);
              if (res && res.ok) {
                const ids = (res.ids || []).filter((id) => id !== c.key);
                if (res.builder) hit = BUILDER_LATER;   // 版本 663：同一次查詢看到所營事業有綜合營造業
                else if (ids.some((id) => bigGroup && bigGroup.listed.has(id)) || (res.foreign || []).some((n) => !(res.haven || []).includes(n))) hit = '母公司是大企業';
                else if (ids.length && await oldParent(ids)) hit = '母公司是老公司';
              } else if (res && /連不上|HTTP/.test(String(res.reason || ''))) fails += 1;
            } catch (e) { hit = ''; }
          }
          checked.set(c.key, hit); return hit;
        };
        for (let round = 0; round < 3; round += 1) {
          let changed = false;
          for (const p of picks) {
            if (p.c.later) continue;
            const h = await hitOf(p.c);
            if (h) { p.c.later = h; if (h === BUILDER_LATER) { later.builderReg += 1; p.c.noPick = true; } else if (h === '母公司是老公司') later.groupOld += 1; else later.groupReg += 1; changed = true; }
          }
          if (!changed) break;
          merged = merged.filter((c) => !c.noPick);   // 版本 668：挑之前查商工登記才看到有營造牌的也不挑（原本是排最後）
          merged = merged.map((c, i) => [c, i]).sort((a, b) => parentLater(a[0].later) - parentLater(b[0].later) || webUnfound(a[0].key) - webUnfound(b[0].key) || Number(!!a[0].later) - Number(!!b[0].later) || a[1] - b[1]).map(([c]) => c);
          picks = pickMerged(merged, mixTake, []);
        }
      }
      const pickB = bz.slice(0, bizTake);
      if (research) research.pickedStrong = picks.filter(({ c }) => strongKey(c.key)).length + pickB.filter((r) => strongKey(bizKey(r))).length;
      if (topic.q && !topic.rows.length && topic.keep.length !== topic.q.list.length) await topicSave(topic.q, topic.keep);   // 沒帶到，但佇列裡有已在名單／刪過的：照樣清掉
      if (!picks.length && !pickB.length && !topic.rows.length) { registryPref('daily-feed-on', today); if (force || more || skippedNoPhone) toast(skippedNoPhone ? `候選的 ${skippedNoPhone} 家都沒電話，今天沒補` : '九份清冊裡能挑的都已經在名單裡了，沒有可以補的'); return { picked: 0, skippedNoPhone, excluded, have, quota: newQuota(), day }; }
      // 每家用哪一頁的資料匯入：保底挑到的用那一頁，其他照動保 → 登記清冊 → 出進口 → 請人 → 電子發票；「符合：」改寫成合併後的訊號
      const bySrc = new Map(SRC.map((x) => [x.key, []]));
      picks.forEach(({ c, via }) => {
        const k = via || SRC.find((x) => c.recs[x.key]).key;
        const r = c.recs[k];
        const also = SRC.filter((x) => x.key !== k && c.recs[x.key]).map((x) => x.label);
        const sig = [...c.signals];
        const extra = [c.ageRank === 0 ? '成立 2～7 年' : '', c.capOk ? '資本額 3,000～60,000 仟' : '', c.phone ? '有電話' : '', c.branchRank === 0 ? '我的分公司' : ''].filter(Boolean);
        // 訪談紀錄只留重點（使用者：「在訪談紀錄那的文字有點太多，能盡量給我重點就好嘛」）：其他條件、也在哪幾份、保底不寫
        void extra; void also; void via;
        r._why = sig.length ? `符合：${sig.join('、')}` : '沒有擴張或同業訊號，補位';
        if (c.later) r._why += `（非必要：${c.later}）`;   // 版本 507
        // 用「，」接：登記清冊那頁寫訪談內容只留「；」前面那段，網路查到的要留下來
        const it = intel.get(c.key);
        if (it && it.expansion && it.summary) r._why += `，網路：${it.summary}`;
        bySrc.get(k).push(r);
      });
      pickB.forEach((r) => { const lw = laterB.get(r); if (lw) r._why = `${r._why || ''}（非必要：${lw}）`; });   // 版本 507
      pickB.forEach((r) => { const it = intel.get(bizKey(r)); if (it && it.expansion && it.summary) r._why = `${r._why ? `${r._why}，` : ''}網路：${it.summary}`; });
      const parts = [];
      SRC.forEach((x) => { const list = bySrc.get(x.key); if (list.length) parts.push(x.mod.toStandardCsv(list, list.map(() => day))); });
      if (pickB.length) parts.push(window.Biz.toStandardCsv(pickB, pickB.map(() => day)));
      if (topic.rows.length) parts.push(topicCsv(topic.rows, day, today));
      // 都是同一個標準表頭，接起來只留第一份的表頭
      const csv = parts.map((t, i) => (i ? t.replace(/^﻿?[^\n]*\n/, '') : t)).join('');
      // 來源名稱一天一個；再補的另外取名——同名重匯是「更新」，會把早上那一批整批換掉
      const batches = new Set(state.records.map((r) => r.source).filter((x) => String(x || '').startsWith(`每日新名單-${today}`)));
      const name = batches.size ? `每日新名單-${today}-補${batches.size}.csv` : `每日新名單-${today}.csv`;
      const file = new File([csv], name, { type: 'text/csv' });
      await importFiles([file]);
      registryPref('daily-feed-on', today);
      if (topic.rows.length) await topicSave(topic.q, topic.keep);   // 帶進來的從佇列拿掉
      // 挑名單前 Google 查到的電話直接填進去（不用等背景再查一次）
      if (googleHits.size) {
        for (const v of allViews().filter((x) => x.source === name && !x.phones.length)) {
          const hit = googleHits.get(v.company);
          if (hit) { try { await adoptPlacePhone(v, hit); } catch (err) { console.error('填入挑名單前查到的電話', err); } }
        }
        await reload(); render(); scheduleSync();
      }
      if (intel.size) {
        for (const v of allViews().filter((x) => x.source === name)) {
          const it = intel.get(String(v.taxId || '').replace(/\D/g, '')) || intel.get(String(v.company || '').replace(/\s/g, ''));
          if (it) { try { await saveState(v.id, { intel: { at: Date.now(), expansion: !!it.expansion, score: it.score || 0, summary: it.summary || '', sources: (it.sources || []).slice(0, 5) } }); } catch (err) { console.error('存網路查到的訊號', err); } }
        }
        await reload(); render(); scheduleSync();
      }
      // 網路查到在做什麼的（版本 496）：寫在詳細頁
      if (Object.keys(webChecks()).length) {
        let wrote = 0;
        for (const v of allViews().filter((x) => x.source === name)) {
          const wc = webCheckOf(v.taxId);
          if (wc && wc.ok) { try { await saveState(v.id, { web: webCheckClean(wc) }); wrote += 1; } catch (err) { console.error('存網路查到在做什麼', err); } }
        }
        if (wrote) { await reload(); render(); scheduleSync(); }
      }
      // 背景跑，不擋提示：先對貿易署的電話表，剩下的才去 Google 地圖（後台用 awaitPhones 等它跑完）
      const phonesDone = (async () => {
        const done = {};
        try { done.trade = await tradePhones(name); } catch (e) { console.error('出進口廠商補電話失敗', e); }
        try { done.google = await autoPhones(name); } catch (e) { console.error('每日新名單自動找電話失敗', e); }
        return done;
      })();
      // 匯入時靠名稱比對到已在名單的會被略過（名單上那筆沒統編就只能比名稱），挑了 15 進來 11 要講清楚
      const picked = picks.length + pickB.length + topic.rows.length;
      const got = state.records.filter((r) => r.source === name).length;
      const lost = picked - got;
      const multi = picks.filter(({ c }) => c.signals.size >= 2).length;
      const bySrcText = SRC.map((x) => (bySrc.get(x.key).length ? `${x.label} ${bySrc.get(x.key).length}` : '')).filter(Boolean).join('、');
      toast(`${more ? '再補了' : '今天挑了'} ${picked} 家（五頁揉合 ${picks.length} 家${multi ? `，其中 ${multi} 家同時有兩個以上訊號` : ''}${bySrcText ? `：${bySrcText}` : ''}${pickB.length ? `；商行／企業社 ${pickB.length} 家` : ''}${topic.rows.length ? `；時事名單 ${topic.rows.length} 家` : ''}），都排在${day === today ? '今天' : `下一個上班日 ${dateLabel(day)}`}${lost > 0 ? `；其中 ${lost} 家匯入時比對到已在名單上（同名），略過` : ''}${have > 0 && !more ? `；今天已有 ${have} 家排好，補到 ${newQuota()} 家` : ''}${skippedNoPhone ? `；沒電話的跳過 ${skippedNoPhone} 家` : ''}`);
      const summary = { picked, got, lost, skippedNoPhone, excluded, later, push: { picked: picks.filter((p) => isFeedPush(p.c)).length, pool: merged.filter((c) => isFeedPush(c) && !c.later).length, small: picks.filter((p) => feedSmallCap(p.c.capital)).length + pickB.filter((r) => feedSmallCap(r.capital)).length, poolArea: [0, 1, 2].map((g) => merged.filter((c) => isFeedPush(c) && !c.later && areaM(c) === g).length), rest: merged.filter((c) => !isFeedPush(c) && !c.later).length, restArea: [0, 1, 2].map((g) => merged.filter((c) => !isFeedPush(c) && !c.later && areaM(c) === g).length) }, hiringPicked: poolReady ? picks.filter((p) => isHiring(p.c)).length : null, tiers: picks.map((p) => needTier(p.c)), area: [0, 1, 2].map((g) => picks.filter((p) => areaM(p.c) === g).length + pickB.filter((r) => areaB(r) === g).length), day, have, quota: newQuota(), name, biz: pickB.length, topic: topic.rows.length ? { n: topic.rows.length, name: String(topic.q.topic || '時事'), left: topic.keep.length } : null,
        boost: boost.themes.length ? { n: picks.filter((p) => p.c.topic).length, matched: boostMatched, names: [...new Set(picks.filter((p) => p.c.topic).map((p) => p.c.topic))].join('、') } : null, research, gate, hunt,
        bySrc: Object.fromEntries(SRC.map((x) => [x.label, bySrc.get(x.key).length]).filter(([, n]) => n)) };
      if (awaitPhones) summary.phones = await phonesDone;
      return summary;
    } catch (err) {
      console.error('每日新名單失敗', err);
      toast(`今天的新名單沒挑成：${err && err.message ? err.message : err}`);
    } finally { feeding = false; }
  }

  /** 各份名單的更新頻率與資料到哪（合併頁底下那一行用，mixSourceStatus） */
  const DATA_SOURCES = [
    { key: 'leads', url: 'leads/index.json', every: '每月 8 日', at: (j) => j.generatedAt, extra: (j) => `最新期別 ${j.latest || ''}` },
    { key: 'chattel', url: 'leads/chattel/index.json', every: '每月', at: (j) => j.generatedAt, extra: (j) => `資料到 ${j.dataThrough || ''}` },
    { key: 'biz', url: 'leads/biz/index.json', every: '每月 8 日', at: (j) => j.generatedAt, extra: (j) => `稅籍檔 ${j.fileDate || ''}，${Number(j.total || 0).toLocaleString()} 家` },
    { key: 'trade', url: 'leads/trade/index.json', every: '每月 9 日', at: (j) => j.generatedAt, extra: (j) => `${Number(j.total || 0).toLocaleString()} 家` },
    { key: 'nhi', url: 'leads/nhi/index.json', every: '每月 10 日', at: (j) => j.generatedAt, extra: (j) => `${Number(j.total || 0).toLocaleString()} 家` },
    { key: 'einv', url: 'leads/einv/index.json', every: '每月 11 日', at: (j) => j.generatedAt, extra: (j) => `${Number(j.total || 0).toLocaleString()} 家` },
    { key: 'factory', url: 'leads/factory/index.json', every: '每月 20 日', at: (j) => j.generatedAt, extra: (j) => `${Number(j.total || 0).toLocaleString()} 家` },
    { key: 'exclusion', url: 'leads/exclusion/index.json', every: '每月 12 日', at: (j) => j.generatedAt, extra: (j) => `拒絕往來 ${Number((j.counts || {}).reject || 0).toLocaleString()}、欠薪 ${Number((j.counts || {}).wage || 0).toLocaleString()} 家` },
    { key: 'industry', url: 'leads/industry/index.json', every: '每月 14 日', at: (j) => j.generatedAt, extra: (j) => `${Number(j.total || 0).toLocaleString()} 家` },
    { key: 'pcc', url: 'leads/pcc/index.json', every: '每天', at: (j) => j.generatedAt, extra: (j) => `${Number(j.total || 0).toLocaleString()} 家` },
  ];

  /*
   * 雲端備份：每週自動另存一份在雲端硬碟（DriveSync 同步時順便做），這裡列出來、可以立刻備份、可以找回某天的資料。
   * 找回＝把那天的備份合併回來，那天之後的刪除不算（誤刪的回來），之後新記的通話與改的欄位照留。
   */
  async function openBackups() {
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: '備份' }));
    $('#editor').hidden = false;
    // 下載一份到這台、從檔案還原：以前是選單兩顆，版本 314 收進這裡（沒接雲端也能用）
    const dl = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '下載一份到這台（JSON）' });
    dl.onclick = async () => download(`電話推廣名單備份_${todayISO()}.json`, JSON.stringify(await window.Store.exportAll()), 'application/json');
    const up = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '從檔案還原（JSON）', title: '選一個以前下載的備份檔，跟現有資料合併' });
    up.onclick = () => $('#jsonPick').click();
    host.append(el('div', { className: 'card-actions' }, [dl, up]));
    if (!window.DriveSync || !window.DriveSync.isConfigured()) {
      host.append(el('p', { className: 'muted', textContent: '還沒設定雲端同步。先到選單「雲端同步設定」接上 Google 雲端硬碟，之後每週會自動在雲端硬碟另存一份備份、可以找回某天的資料。' }));
      return;
    }
    host.append(el('p', { className: 'muted', textContent: '每次同步時，雲端硬碟最新的備份超過 7 天就另存一份「電話推廣名單-備份-日期.json」，留最近 8 份（約兩個月）。「找回這天的資料」會把那天的名單與紀錄合併回來：那天之後刪掉的會回來，之後新記的通話與改的欄位照樣留著。' }));
    const now = el('button', { className: 'btn', type: 'button', textContent: '立刻備份一份' });
    const list = el('div', { className: 'backup-list' }, [el('p', { className: 'muted', textContent: '讀取中…' })]);
    host.append(el('div', { className: 'card-actions' }, [now]), list);
    const draw = async () => {
      let files = [];
      try { files = await window.DriveSync.listBackups({ interactive: true }); }
      catch (err) { list.textContent = ''; list.append(el('p', { className: 'muted', textContent: `讀不到備份：${err.message}` })); return; }
      list.textContent = '';
      if (!files.length) { list.append(el('p', { className: 'muted', textContent: '雲端硬碟上還沒有備份。按「立刻備份一份」或等下一次同步。' })); return; }
      const table = el('table', { className: 'status-table' });
      table.append(el('thead', {}, [el('tr', {}, ['備份日期', '大小', ''].map((t) => el('th', { textContent: t })))]));
      const tb = el('tbody');
      files.forEach((f) => {
        const when = new Date(f.createdTime).toLocaleString('zh-TW', { hour12: false }).replace(/:\d{2}$/, '');
        const btn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '找回這天的資料' });
        btn.onclick = async () => {
          if (!await askConfirm(`把 ${when} 的備份合併回來？\n\n那天之後刪掉的客戶、名單、紀錄會回來；之後新記的通話與改的欄位照樣留著。完成後會同步到雲端與其他裝置。`, { okText: '找回' })) return;
          btn.disabled = true; btn.textContent = '找回中…';
          try {
            const got = await window.DriveSync.restoreBackup(f.id, { interactive: true, createdTime: f.createdTime });
            await reload(); render();
            await runSync({ quiet: true });
            toast(`已找回 ${when} 的資料：客戶 ${got.gained.records >= 0 ? '+' : ''}${got.gained.records}、通話紀錄 ${got.gained.logs >= 0 ? '+' : ''}${got.gained.logs}`);
          } catch (err) { toast(`找回失敗：${err.message}`); }
          btn.disabled = false; btn.textContent = '找回這天的資料';
        };
        tb.append(el('tr', {}, [el('td', { textContent: when }), el('td', { textContent: f.size ? `${Math.round(Number(f.size) / 1024).toLocaleString()} KB` : '' }), el('td', {}, [btn])]));
      });
      table.append(tb);
      list.append(table);
    };
    now.onclick = async () => {
      now.disabled = true; now.textContent = '備份中…';
      try { const got = await window.DriveSync.backupNow({ interactive: true }); toast(got ? `已備份：${got.name}` : '已備份'); await draw(); }
      catch (err) { toast(`備份失敗：${err.message}`); }
      now.disabled = false; now.textContent = '立刻備份一份';
    };
    await draw();
  }
  window.openBackups = openBackups;

  /*
   * 這則我讀到／最近自動讀到的（版本 693；使用者 2026/12/27 對「照字讀錯了你不會發現」：「唱反調的提醒不錯，有沒有能避免的」→「好」）。
   * 存完紀錄，畫面下方馬上列出「這一則」照字讀到的東西（要多少、營業額、時間點…）與它排的回撥日，旁邊就是原話；
   * 讀錯當場按「不對」（那一格不再帶、日期還原），或直接改日期（改了就照自己的）。十幾秒沒碰自己收起來；碰過就留到按 ✕。
   * 「⋯ → 最近自動讀到的」是同一份東西的總表：照時間點排的回撥日、讀到但沒動日期的、最近 READS_DAYS 天紀錄讀到的金額與句子。
   * 都只是顯示與「還原／不再讀」，不替他改狀態、分級。
   */
  const READS_DAYS = 30;
  /** 短的日期：12/25；不是今年的才帶年份（2027/1/4） */
  const dShort = (iso) => { const t = String(iso || ''); if (!/^\d{4}-\d{2}-\d{2}/.test(t)) return t; const md = `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))}`; return t.slice(0, 4) === todayISO().slice(0, 4) ? md : `${t.slice(0, 4)}/${md}`; };
  let readCardTimer = null;
  function hideReadCard() { clearTimeout(readCardTimer); const c = $('#readCard'); if (c) { c.hidden = true; c.textContent = ''; } }
  const viewById = (id) => allViews().find((v) => v.id === id);
  const readValueText = (n) => (n.kind === 'amount' ? `${Math.round(n.value).toLocaleString('en-US')} 仟` : `「${n.text}」`);
  /** 「不對」：這一格這個結果不再帶（營業額沿用版本 692 的 revenueSkip，那一格也跟著清） */
  async function skipRead(id, key, n) {
    const v = viewById(id); if (!v) return;
    await saveState(id, { readSkip: { ...(v.readSkip || {}), [key]: readSig(n) }, ...(key === 'rev' && n.value ? { revenueSkip: n.value } : {}) });
    scheduleSync();
  }
  /** 改日期用的小欄位：選了就照他的（固定那天、原話收掉） */
  function hintDateInput(id, onDone) {
    const inp = el('input', { type: 'date', className: 'read-date', title: '改回撥日：選了就照你的' });
    inp.min = addDays(todayISO(), 1);
    inp.onchange = async () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(inp.value)) return;
      try { await saveState(id, { nextDate: inp.value, pinDate: true, timeHint: null }); scheduleSync(); render(); onDone(inp.value); } catch (e) { console.error('改回撥日', e); toast('日期沒改成，再試一次'); }
    };
    return inp;
  }
  /*
   * 成交日（版本 725；使用者 2026/12/28 問「系統能判斷我有無成交嗎」→「好」）：往來情形那一格、記錄欄的「🎉 成交」、存完紀錄的「這家成交了嗎？」都走這裡。
   * 存法照舊是 dealWon 一個日期。同一家又成交一筆（again）時，上一筆收進 dealPast，不會蓋掉；按「復原」就退回上一筆。
   * 存成功發 'deal-won'（detail：id、company、date、prev、amountText 紀錄寫的金額原字、amountK 仟元、fix＝只是改日期），清掉發 'deal-undone'：成交大場面接這個。
   * 後台整批寫入（markDeals）與同步進來的不走這裡，不會發。
   */
  const DEAL_SAME_DAYS = 60;   // 記了成交日之後這幾天內的紀錄又寫到撥款，當成同一筆，不再問
  const dealDates = (v) => [v.dealWon, ...(v.dealPast || [])].filter(Boolean);
  const dealTell = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch (e) { console.error(name, e); } };
  /** 畫面上開著的這一家：成交日那一格與「🎉 成交」按鈕跟著換 */
  function paintDeal(id) {
    const v = viewById(id); if (!v) return;
    document.querySelectorAll('.deal-won, .deal-btn, .deal-past, .deal-amt-wrap').forEach((n) => {
      if (n.dataset.id !== id) return;
      if (n.classList.contains('deal-won')) n.value = v.dealWon || '';
      else if (n.classList.contains('deal-amt-wrap')) { n.hidden = !v.dealWon; n.querySelector('input').value = v.dealAmt ? MoneyInput.fmt(v.dealAmt) : ''; }
      else if (n.classList.contains('deal-past')) n.textContent = v.dealPast.length ? `之前成交：${v.dealPast.map(dShort).join('、')}` : '';
      else { const on = v.dealWon === todayISO(); n.classList.toggle('is-on', on); n.textContent = on ? '🎉 今天成交' : '🎉 成交'; }
    });
  }
  async function setDeal(id, date, { again = false, amountText = '', amountK = 0 } = {}) {
    const v = viewById(id);
    if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayISO()) return false;
    const prev = v.dealWon || '';
    if (date === prev) return true;
    try { await saveState(id, { dealWon: date, ...(again && prev ? { dealPast: [prev, ...v.dealPast] } : {}) }); } catch (err) { console.error('成交日存不進去', err); toast(`成交日存不進去：${err && err.message ? err.message : err}`); return false; }
    render(); paintDeal(id); scheduleSync();
    dealTell('deal-won', { id, company: v.company, date, prev, amountText, amountK, fix: !!prev && !again });
    return true;
  }
  /** 清掉這一筆；之前成交過的退回上一筆 */
  async function undoDeal(id) {
    const v = viewById(id); if (!v || !v.dealWon) return false;
    const [back = '', ...rest] = v.dealPast;
    try { await saveState(id, { dealWon: back, ...(v.dealPast.length ? { dealPast: rest } : {}) }); } catch (err) { console.error('成交日清不掉', err); toast(`成交日沒改成：${err && err.message ? err.message : err}`); return false; }
    render(); paintDeal(id); scheduleSync();
    dealTell('deal-undone', { id, date: v.dealWon });
    return true;
  }
  /** 成交金額（仟元），可不填 */
  async function saveDealAmt(id, k) {
    try { await saveState(id, { dealAmt: k || 0 }); } catch (err) { console.error('成交金額存不進去', err); toast(`成交金額存不進去：${err && err.message ? err.message : err}`); return; }
    render(); paintDeal(id); scheduleSync();
  }
  // 成交大場面（使用者 2026/12/28「都做」）：他自己剛記的成交、7 天內的才播；改日期、整批寫入、同步進來的不播。又成交一筆的，上一筆的金額不沿用
  window.addEventListener('deal-won', async (e) => {
    const d = e.detail || {}; if (d.fix) return;
    const v = viewById(d.id); if (!v) return;
    if ((d.amountK || 0) !== (v.dealAmt || 0) && (d.amountK || d.prev)) await saveDealAmt(d.id, d.amountK || 0);
    if (window.Epic && window.Epic.deal) window.Epic.deal({ key: d.id, name: d.company, date: d.date, amount: d.amountK || (d.prev ? 0 : v.dealAmt) || 0, onAmount: (k) => saveDealAmt(d.id, k) });
  });
  /** 「🎉 成交」：填今天；以前成交過的先問是不是又一筆 */
  async function pressDeal(id) {
    const v = viewById(id); if (!v) return;
    const today = todayISO();
    if (v.dealWon !== today) {
      if (v.dealWon && !(await askConfirm(`這家 ${dateLabel(v.dealWon)} 已經記過成交。\n\n今天又成交一筆嗎？（上一筆的日期會留著）`, { okText: '又成交一筆', cancelText: '取消' }))) return;
      if (!(await setDeal(id, today, { again: true }))) return;
    }
    showReadCard(id, { date: today, dealDone: true });
  }
  /** 卡片上那一列：還沒記＝問「這家成交了嗎？」；記好了＝日期、改日期、復原。say 是他紀錄的原話 */
  function dealRow(id, deal) {
    const row = el('div', { className: 'read-row read-deal' });
    const btn = (cls, textContent, onclick) => el('button', { className: `btn btn-tiny ${cls}`, type: 'button', textContent, onclick });
    const done = () => {
      const v = viewById(id); if (!v) return;
      const inp = el('input', { type: 'date', className: 'read-date', value: v.dealWon, max: todayISO() });
      inp.onchange = async () => { if (inp.value && await setDeal(id, inp.value)) done(); else inp.value = (viewById(id) || v).dealWon; };
      const no = btn('read-no', '復原', async () => {
        no.disabled = true;
        if (!(await undoDeal(id))) { no.disabled = false; return; }
        const b = viewById(id);
        row.replaceChildren(el('span', { className: 'read-what', textContent: b && b.dealWon ? `已復原，成交日改回 ${dateLabel(b.dealWon)}` : '已復原，沒有記成交' }));
      });
      row.replaceChildren(el('span', { className: 'read-what' }, [el('b', { textContent: '🎉 成交日記好了 ' }), document.createTextNode(dateLabel(v.dealWon))]),
        el('label', { className: 'read-date-wrap' }, [document.createTextNode('改日期'), inp]), no);
    };
    if (!deal) { done(); return row; }
    const v = viewById(id);
    const yes = btn('btn-primary read-deal-yes', v.dealWon ? '又成交了' : '成交了', async () => {
      yes.disabled = true;
      if (await setDeal(id, todayISO(), { again: true, amountText: deal.amount, amountK: deal.amountK })) done(); else yes.disabled = false;
    });
    const no = btn('read-no', '不是', () => { row.remove(); if (!$('#readCard .read-row')) hideReadCard(); });
    row.append(el('span', { className: 'read-what' }, [el('b', { textContent: v.dealWon ? '🎉 這家又成交了嗎？' : '🎉 這家成交了嗎？' }),
      el('span', { className: 'muted', textContent: `　你寫「${deal.say}」${v.dealWon ? `，上一筆是 ${dateLabel(v.dealWon)}` : ''}` })]), yes, no);
    return row;
  }
  /** 這則紀錄要不要問成交：剛記過成交日的不問（同一筆） */
  function dealAsk(r, text) {
    if (!text || !window.Deal || (r.dealWon && -dayDiff(r.dealWon) <= DEAL_SAME_DAYS)) return null;
    return window.Deal.read(text);
  }
  function showReadCard(id, o) {
    const card = $('#readCard');
    const r = viewById(id);
    if (!card || !r) return;
    hideReadCard();
    const notes = window.Fit && window.Fit.reads && window.Fit.reads() ? window.Fit.readOf([{ date: o.date, text: o.text }], o.date) : {};
    const rows = [];
    Object.keys(notes).forEach((k) => {
      const n = notes[k];
      if (!n || n.kind === 'flag' || !n.cap) return;
      if ((r.readSkip && r.readSkip[k] === readSig(n)) || (k === 'rev' && r.revenueSkip && r.revenueSkip === n.value)) return;
      const txt = el('span', { className: 'read-what' }, [el('b', { textContent: `${n.cap} ` }), document.createTextNode(readValueText(n)), n.kind === 'amount' ? el('span', { className: 'muted', textContent: `　「${n.text}」` }) : '']);
      const no = el('button', { className: 'btn btn-tiny read-no', type: 'button', textContent: '不對' });
      const row = el('div', { className: 'read-row' }, [txt, no]);
      no.onclick = async () => { no.disabled = true; try { await skipRead(id, k, n); render(); row.classList.add('is-off'); no.textContent = '已拿掉'; } catch (e) { console.error('不對', e); no.disabled = false; } };
      rows.push(row);
    });
    if (o.hint) {
      const h = o.hint;
      const txt = el('span', { className: 'read-what' });
      const row = el('div', { className: 'read-row read-when' }, [txt]);
      if (o.hinted) {
        txt.append(el('b', { textContent: '🗓 時間點 ' }), document.createTextNode(`「${h.say}」`), el('span', { className: 'read-to', textContent: `→ ${dShort(o.due)}（${window.Holidays ? window.Holidays.weekLabel(o.due) : ''}）回撥` }),
          el('span', { className: 'muted', textContent: `　${h.kind === 'money' ? '用錢的事，提前打' : '客戶說那時候再聯絡'}` }));
        const no = el('button', { className: 'btn btn-tiny read-no', type: 'button', textContent: '不對' });
        const inp = hintDateInput(id, (iso) => { row.querySelector('.read-to').textContent = `→ 改成 ${dShort(iso)}（照你的）`; no.hidden = true; });
        no.onclick = async () => {
          no.disabled = true;
          try { const v = viewById(id); if (v && v.timeHint) { await undoTimeHint(v); render(); } row.classList.add('is-off'); no.textContent = '已還原'; inp.hidden = true; } catch (e) { console.error('不對', e); no.disabled = false; }
        };
        row.append(el('label', { className: 'read-date-wrap' }, [document.createTextNode('改日期'), inp]), no);
      } else {
        txt.append(el('b', { textContent: '🗓 時間點 ' }), document.createTextNode(`「${h.say}」`), el('span', { className: 'muted read-to', textContent: `　讀到 ${dShort(h.iso)}；${o.hintWhy}` }));
        if (!offLimits(r)) {
          const go = el('button', { className: 'btn btn-tiny read-go', type: 'button', textContent: `排 ${dShort(h.iso)}` });
          go.onclick = async () => {
            go.disabled = true;
            try { const v = viewById(id); await saveState(id, { nextDate: h.iso, pinDate: true, timeHint: { due: h.iso, say: h.say, from: o.date, kind: h.kind, prev: { next: (v && v.nextDate) || '', pin: !!(v && v.pinDate) } } }); scheduleSync(); render(); row.querySelector('.read-to').textContent = `　→ ${dShort(h.iso)} 回撥`; go.textContent = '排好了'; } catch (e) { console.error('排這天', e); go.disabled = false; }
          };
          row.append(go);
        }
      }
      rows.push(row);
    }
    // 版本 762：照內容寫的鐘點設了回撥提醒 → 列出來，讀錯按「不對」拿掉（有原本的提醒就還原）
    if (o.callback) {
      const c = o.callback;
      const no = el('button', { className: 'btn btn-tiny read-no', type: 'button', textContent: '不對' });
      const row = el('div', { className: 'read-row read-callback' }, [el('span', { className: 'read-what' }, [el('b', { textContent: '⏰ 回撥 ' }), document.createTextNode(`「${c.say}」`),
        el('span', { className: 'read-to', textContent: `→ ${whenLabel(c.ts)} 提醒你打` })]), no]);
      no.onclick = async () => {
        no.disabled = true;
        const v = viewById(id);
        if (v && v.remindAt === c.ts) await setReminder(id, c.prev && c.prev.at > Date.now() ? c.prev.at : null, c.prev ? c.prev.note : '');
        row.classList.add('is-off'); no.textContent = '已拿掉';
      };
      rows.push(row);
    }
    // 版本 698：剛約到拜訪 → 那天那一帶還沒約的有幾家，趁現在補滿同一趟（按了到行事曆那一列底下看名單與可以照念的話）
    const readN = rows.length;
    // 版本 725：寫到成交了 → 最上面問一句，按了才填成交日
    const deal = o.dealDone ? null : dealAsk(r, o.dealText);
    if (deal || o.dealDone) rows.unshift(dealRow(id, deal));
    if (o.fill) {
      try {
        const fv = viewById(o.fill.id);
        const n = fv ? fillTrip(o.fill.iso, fv).list.length : 0;
        if (n) {
          const go = el('button', { className: 'btn btn-tiny btn-primary read-fill-go', type: 'button', textContent: '看名單' });
          go.onclick = () => openFill(o.fill.iso, o.fill.id);
          rows.push(el('div', { className: 'read-row read-fill' }, [el('span', { className: 'read-what' }, [el('b', { textContent: '🧲 補滿這一趟 ' }), document.createTextNode(`${fillDayWord(o.fill.iso)}去${shortCo(fv.company)}，${fv.district || '那'}一帶還有 ${n} 家沒約，趁現在一起約`)]), go]));
        }
      } catch (e) { console.error('補滿這趟', e); }
    }
    if (!rows.length) return;
    const close = el('button', { className: 'read-close', type: 'button', textContent: '✕', title: '關掉' });
    close.onclick = hideReadCard;
    const all = el('button', { className: 'read-all', type: 'button', textContent: '看最近自動讀到的 ›' });
    all.onclick = () => { hideReadCard(); openReads(); };
    card.append(el('div', { className: 'read-head' }, [el('strong', { textContent: readN ? '📖 這則我讀到' : o.dealDone ? '🎉 成交' : deal ? '📖 這則紀錄' : '🚗 約到了' }), el('span', { className: 'read-co', textContent: shortCo(r.company) }), close]), ...rows,
      readN ? el('div', { className: 'read-foot' }, [el('span', { className: 'muted', textContent: '照字讀的，讀錯按「不對」' }), all]) : '');
    card.hidden = false;
    const stay = () => { clearTimeout(readCardTimer); card.removeEventListener('pointerdown', stay); };
    card.addEventListener('pointerdown', stay);
    if (!deal) readCardTimer = setTimeout(hideReadCard, rows.length > readN ? 30000 : 15000);   // 在問成交的不自己收
  }
  window.showReadCard = showReadCard;   // 測試用
  function openReads() {
    const host = $('#editorBody');
    const co = (v) => { const b = el('button', { className: 'reads-co', type: 'button', textContent: shortCo(v.company), title: '打開這一家' }); b.onclick = () => { $('#editor').hidden = true; openDetail(v.id); }; return b; };
    const draw = () => {
      const today = todayISO(); const since = addDays(today, -READS_DAYS);
      const views = allViews().filter((v) => !offLimits(v));
      host.textContent = '';
      host.append(el('h2', { textContent: '最近自動讀到的' }),
        el('p', { className: 'muted', textContent: '系統照字從你的紀錄讀到的東西，旁邊都是你的原話。讀錯按「不對」，那一句就不再讀；日期不對直接改，改了就照你的。' }));
      // 一、照時間點排好的回撥日
      const set = views.filter((v) => v.timeHint).sort((a, b) => (a.timeHint.due < b.timeHint.due ? -1 : a.timeHint.due > b.timeHint.due ? 1 : 0));
      host.append(el('h3', { className: 'reads-cap', textContent: `🗓 照時間點排的回撥日（${set.length}）` }));
      if (!set.length) host.append(el('p', { className: 'muted', textContent: '目前沒有。紀錄裡寫到「1月要買設備」「年後再說」「過半年再連絡」這種時間點，存的時候就會自動排。' }));
      const listA = el('div', { className: 'reads-list' });
      set.forEach((v) => {
        const th = v.timeHint;
        const no = el('button', { className: 'btn btn-tiny read-no', type: 'button', textContent: '不對，還原' });
        no.onclick = async () => { no.disabled = true; try { await undoTimeHint(v); render(); draw(); } catch (e) { console.error('還原', e); no.disabled = false; } };
        listA.append(el('div', { className: 'reads-row' }, [
          el('div', { className: 'reads-main' }, [co(v), el('span', { className: 'reads-to', textContent: `${dShort(th.due)} 回撥` }), el('span', { className: 'muted', textContent: th.prev && th.prev.next ? `原本 ${dShort(th.prev.next)}` : '原本沒排' })]),
          el('div', { className: 'reads-say', textContent: `${dShort(th.from)} 你寫的「${th.say}」` }),
          el('div', { className: 'reads-act' }, [el('span', { className: 'muted', textContent: th.kind === 'money' ? '用錢的事，提前打' : '客戶說那時候再聯絡' }), el('label', { className: 'read-date-wrap' }, [document.createTextNode('改日期'), hintDateInput(v.id, () => draw())]), no]),
        ]));
      });
      host.append(listA);
      // 二、讀到時間點、但沒動日期的
      const held = views.filter((v) => !v.timeHint).map((v) => ({ v, t: timeReadOf(v, today) })).filter((x) => x.t && !(x.v.pinDate && x.v.nextDate === x.t.iso))
        .sort((a, b) => (a.t.iso < b.t.iso ? -1 : a.t.iso > b.t.iso ? 1 : 0));
      if (held.length) {
        host.append(el('h3', { className: 'reads-cap', textContent: `讀到時間點、日期沒動的（${held.length}）` }),
          el('p', { className: 'muted', textContent: '中租往來的客戶、你自己固定或改過日期的、約好回撥或拜訪的，系統不會動；要照讀到的排就按「排這天」。' }));
        const listB = el('div', { className: 'reads-list' });
        held.forEach(({ v, t }) => {
          const go = el('button', { className: 'btn btn-tiny read-go', type: 'button', textContent: `排 ${dShort(t.iso)}` });
          go.onclick = async () => { go.disabled = true; try { await applyTimeRead(v, t); scheduleSync(); render(); draw(); } catch (e) { console.error('排這天', e); go.disabled = false; } };
          const no = el('button', { className: 'btn btn-tiny read-no', type: 'button', textContent: '不對' });
          no.onclick = async () => { no.disabled = true; try { await saveState(v.id, { readSkip: { ...(v.readSkip || {}), when: t.sig } }); scheduleSync(); draw(); } catch (e) { console.error('不對', e); no.disabled = false; } };
          listB.append(el('div', { className: 'reads-row' }, [
            el('div', { className: 'reads-main' }, [co(v), el('span', { className: 'muted', textContent: `${hintBlock(v) || '你改過日期，沒動'}（現在${v.nextDate ? `排 ${dShort(v.nextDate)}` : '沒排'}）` })]),
            el('div', { className: 'reads-say', textContent: `${dShort(String(t.log.date).slice(0, 10))} 你寫的「${t.h.say}」` }),
            el('div', { className: 'reads-act' }, [go, no]),
          ]));
        });
        host.append(listB);
      }
      // 三、最近的紀錄讀到的金額與句子（能不能做、營業額用的那些）
      const items = [];
      if (window.Fit && window.Fit.ready() && window.Fit.reads()) {
        views.forEach((v) => {
          const n = fitNotesFor(v) || {};
          Object.keys(n).forEach((k) => { const x = n[k]; if (x && x.kind !== 'flag' && x.cap && x.date >= since) items.push({ v, k, x }); });
        });
      }
      items.sort((a, b) => (a.x.date < b.x.date ? 1 : a.x.date > b.x.date ? -1 : a.v.company.localeCompare(b.v.company, 'zh-Hant')));
      host.append(el('h3', { className: 'reads-cap', textContent: `📖 最近 ${READS_DAYS} 天的紀錄讀到的（${items.length}）` }));
      if (!items.length) host.append(el('p', { className: 'muted', textContent: '最近的紀錄沒有讀到金額或用途這類內容。' }));
      const listC = el('div', { className: 'reads-list' });
      items.forEach(({ v, k, x }) => {
        const no = el('button', { className: 'btn btn-tiny read-no', type: 'button', textContent: '不對' });
        no.onclick = async () => { no.disabled = true; try { await skipRead(v.id, k, x); render(); draw(); } catch (e) { console.error('不對', e); no.disabled = false; } };
        listC.append(el('div', { className: 'reads-row' }, [
          el('div', { className: 'reads-main' }, [co(v), el('span', { className: 'reads-to', textContent: x.kind === 'amount' ? `${x.cap} ${readValueText(x)}` : x.cap })]),
          el('div', { className: 'reads-say', textContent: `${dShort(x.date)} 你寫的「${x.text}」` }),
          el('div', { className: 'reads-act' }, [no]),
        ]));
      });
      host.append(listC);
    };
    draw();
    $('#editor').hidden = false;
  }
  window.openReads = openReads;   // 測試用
  function openDayLoad() {
    const HORIZON = 20;
    const host = $('#editorBody');
    const draw = () => {
      const cap = mainCap();
      const quota = newQuota();
      const { days, counts, freshCounts, overdue, beyond, total } = dayLoad(HORIZON);
      host.textContent = '';
      host.append(el('h2', { textContent: '每天打得完幾家' }));

      // 主力、新名單各一個額度（使用者：「主力名單上限就是 15 通、其餘 25 通都是新名單」），總數是加出來的
      const capInput = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 3, value: String(cap), className: 'cap-input num-input' });
      const replan = el('button', { className: 'btn btn-primary', type: 'button', textContent: '照上限重排' });
      capInput.onchange = () => {
        const n = Math.max(1, Math.min(500, Math.round(Number(capInput.value) || 0)));
        capInput.value = String(n);
        registryPref('main-cap', String(n));
        draw();
      };
      replan.onclick = async () => { if (await applyDailyCap()) draw(); };
      host.append(el('div', { className: 'card-actions cap-row' }, [
        el('span', { className: 'muted', textContent: '主力名單一天最多打' }), capInput,
        el('span', { className: 'muted', textContent: `家（加上新名單一天共 ${cap + quota} 家）` }), replan,
      ]));
      const autoReb = el('input', { type: 'checkbox', className: 'auto-rebalance', checked: autoRebalanceOn() });
      autoReb.onchange = () => { registryPref('auto-rebalance', autoReb.checked ? '' : '0'); };
      host.append(el('label', { className: 'cap-auto' }, [autoReb, ' 每天第一次開網站時自動照上限重排：哪天超過，就把最不急的往後推（📌 固定的（自己在日期欄選的日期會自動固定）、約好回撥的、🚗 約到拜訪的不動；只往後不往前；選單「復原剛才的重排」可以還原）。14 天內談過的排最前；45 天以上沒進展的例行回訪（沒標有機會、沒約到過、不是中租往來）一天最多 ' + ROUTINE_CAP + ' 家']));
      const quotaInput = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 3, value: String(quota), className: 'cap-input num-input' });
      quotaInput.onchange = () => {
        const n = Math.max(0, Math.min(500, Math.round(Number(quotaInput.value) || 0)));
        quotaInput.value = String(n);
        registryPref('new-quota', String(n));
        draw();
      };
      const autoBox = el('input', { type: 'checkbox', checked: dailyFeedOn() });
      autoBox.onchange = () => { registryPref('daily-feed-auto', autoBox.checked ? '' : '0'); };
      const feedNow = el('button', { className: 'btn', type: 'button', textContent: '現在挑' });
      feedNow.onclick = async () => { feedNow.disabled = true; await dailyFeed({ force: true }); feedNow.disabled = false; draw(); };
      host.append(el('div', { className: 'card-actions cap-row' }, [
        el('span', { className: 'muted', textContent: '完全新的名單一天' }), quotaInput,
        el('span', { className: 'muted', textContent: '家（另外算，不佔主力的額度）' }),
      ]));
      {
        const inds = window.notTargetIndustries();
        if (inds.length) host.append(el('p', { className: 'muted', textContent: `「不是目標」兩次以上的行業（只是提醒；版本 489 起不再整個行業剔除，被刪的那家本身照舊不會再出現）：${inds.map(([i, n]) => `${i}（${n}）`).join('、')}` }));
        const parts = [...delByOrigin.entries()].filter(([, d]) => d.target).map(([o, d]) => `${o} ${d.target} 家`);
        if (parts.length) host.append(el('p', { className: 'muted', textContent: `最近 90 天刪掉時選「不是目標」的：${parts.join('、')}。只是提醒，不影響排序（版本 356 拿掉排後面那條）。` }));
      }
      host.append(el('label', { className: 'cap-auto' }, [autoBox, ` 每個上班日自動挑 ${quota} 家進名單：公司約 2/3、商行／企業社約 1/3（版本 451 起固定給商行），哪邊不夠另一邊補。連續未接 ${COOL_AFTER} 次、記錄時沒填日期的自動排到 ${COOL_DAYS} 天後，${COLD_AFTER} 次移到冷名單。挑法（版本 428，減法）：九頁（登記清冊、動產擔保、出進口廠商、剛開始請人、剛開電子發票、新設工廠、產業名單、政府標案得標、104 徵才中）揉在一起，同一家依統編合成一家；先剔除——成立 15 年以上、資本額未達 5,000 仟或 500,000 仟以上（版本 487 從 10,000 仟放寬）（要找貸放 8,000～30,000 仟的客戶；動保上跟別家單件擔保 8,000 仟以上的不受資本額限制；剛拿到補助的放寬到 3,000 仟）、沒電話、沒東西可擔保的行業（顧問、投資等；「不是目標」版本 489 起不再整個行業剔除；目標行業不受影響）、本期擴張（營造業有工地的版本 491 放回）、沒有任何需求證據的（版本 451：只是在 104 徵才的不算證據）；登記在北北桃以外的（版本 487）；剩下的先挑我的分公司行銷區的、不夠才補鄰近分公司的、再不夠才是其他（版本 470），同一區裡照順序取：循環借款／經常得標最前 → 跟租賃同業借過而且有成長訊號的（只跟同業借的版本 489 退回後面）→ 目標行業（工程、做進出口的貿易商、AI 硬體；看稅籍主行業，版本 491）而且有需求證據的 → 成立 2～7 年且在擴張的（版本 487：銀行不好借的先）→ 需求證據（剛拿到研發／創業補助 → 剛得標 → 一年內買設備 → 剛增資／新廠／新工地／進駐新商辦／徵財務主管 → 剛做進出口、跟租賃同業借過）→ 同一層成立 2～7 年的先 → 有手機的先 → 離新莊近。順序照約訪率排（版本 451）。運輸倉儲、母公司是大企業（外商、上市櫃與它的關係企業）的排最後，其他合格的挑完了才輪到（版本 507）。動保上用負責人個人名義登記的（診所、工作室）一天最多 1 家（版本 511）。工程、營造、裝潢類一天最多 3 家；挑之前查董監事，代表上市櫃或外國公司的換掉（版本 534）；董監事代表的公司成立 12 年以上（版本 559 從 15 年改）、或晚上上網查到母公司是上市櫃／老公司的，也排最後（版本 554）。商行／企業社一樣要資本額 5,000 仟以上、成立 15 年內（版本 469），照自己的順序另外挑，不開統一發票的、零售／餐飲／美容美髮／典當／住宿／娛樂這些收現金的行業剔除。名單裡有的、藏起來的不挑`, feedNow]));
      const bi = boostRead(todayISO());
      if (bi.themes.length) {
        const offB = el('button', { className: 'btn btn-tiny boost-off', type: 'button', textContent: '不要了' });
        offB.onclick = async () => {
          if (!await askConfirm('時事優先關掉之後，每天的新名單就不再照時事先挑，確定？')) return;
          await window.Store.setSetting(BOOST_KEY, ''); scheduleSync(); draw();
        };
        host.append(el('p', { className: 'muted boost-line' }, [`時事優先：${bi.themes.map((t) => `「${t.topic}」${t.until ? `到 ${dateLabel(t.until)}` : ''}`).join('、')}；名單池裡行業對得上的先挑，一天最多 ${bi.perDay} 家（算在上面的額度裡）　`, offB]));
      }
      const ti = topicInfo();
      if (ti) {
        const off = el('button', { className: 'btn btn-tiny topic-off', type: 'button', textContent: '不要了' });
        off.onclick = async () => {
          if (!await askConfirm(`時事名單「${ti.topic}」還有 ${ti.left} 家沒帶進來，確定不要了？`)) return;
          await window.Store.setSetting(TOPIC_KEY, ''); scheduleSync(); draw();
        };
        host.append(el('p', { className: 'muted topic-line' }, [`時事名單「${ti.topic}」：每天帶 ${ti.perDay} 家進新名單（算在上面的額度裡），還有 ${ti.left} 家${ti.until ? `，到 ${dateLabel(ti.until)}` : ''}${ti.expired ? '（已過期，不再帶）' : ''}　`, off]));
      }
      if (feedBackendActive()) host.append(el('p', { className: 'muted', textContent: `後台每天清晨 05:00 挑（最近 ${dateLabel(registryPref('feed-backend-last'))}），這台不會自己挑；「再補」照用。` }));

      const mainOf = (d) => (counts.get(d) || 0) - (freshCounts.get(d) || 0);
      const freshOf = (d) => freshCounts.get(d) || 0;
      const over = days.filter((d) => mainOf(d) > cap || freshOf(d) > quota);
      const extraMain = days.reduce((n, d) => n + Math.max(0, mainOf(d) - cap), 0);
      const extraFresh = days.reduce((n, d) => n + Math.max(0, freshOf(d) - quota), 0);
      host.append(el('p', { className: `rule-verdict ${over.length ? 'is-fail' : 'is-ok'}` }, [
        el('strong', { textContent: over.length
          ? `接下來 ${days.length} 個上班日有 ${over.length} 天超過上限，多出 ${extraMain + extraFresh} 家（主力 ${extraMain}、新名單 ${extraFresh}）`
          : `接下來 ${days.length} 個上班日主力都沒超過 ${cap} 家、新名單沒超過 ${quota} 家` }),
      ]));
      const notes = [
        `這 ${days.length} 天共 ${total} 家`,
        overdue ? `其中 ${overdue} 家已逾期，算在第一個上班日` : '',
        beyond ? `另外有 ${beyond} 家排在 ${dateLabel(days[days.length - 1])} 之後，沒算進來` : '',
      ].filter(Boolean);
      host.append(el('p', { className: 'muted', textContent: `${notes.join('；')}。點任一天可以只看那天的名單。` }));

      const max = Math.max(cap + quota, ...days.map((d) => counts.get(d) || 0), 1);
      const list = el('div', { className: 'day-load' });
      days.forEach((d, i) => {
        const n = counts.get(d) || 0;
        const k = freshOf(d);
        const isOver = mainOf(d) > cap || k > quota;
        const row = el('button', { className: `day-row${isOver ? ' is-over' : ''}`, type: 'button' });
        row.append(
          el('span', { className: 'day-when', textContent: `${ymdShort(d)}（${window.Holidays ? window.Holidays.weekLabel(d) : ''}）` }),
          el('span', { className: 'day-bar' }, [el('i', { style: `width:${Math.round((n / max) * 100)}%` })]),
          el('span', { className: 'day-n', textContent: n ? `${n} 家${k ? `（主力 ${n - k}／新 ${k}）` : ''}` : '—' }),
        );
        row.title = isOver ? `${dateLabel(d)} 主力 ${mainOf(d)} 家（上限 ${cap}）、新名單 ${k} 家（額度 ${quota}）` : `${dateLabel(d)} 有 ${n} 家`;
        row.onclick = () => {
          state.filters.due = '';
          state.filters.dueNone = false;
          // 這一列的數字是 bucketByWorkday 算的：逾期的算在第一天、落在週末假日的算到下一個上班日。
          // 篩選要用同一個範圍——第一天從最早的逾期起算，之後每天涵蓋前一個上班日之後的所有日子，
          // 不然點「今天 20 家」只看得到下次聯絡日剛好等於今天的那幾家。
          state.filters.dueFrom = i === 0 ? '' : addDays(days[i - 1], 1);
          state.filters.dueTo = d;
          state.limit = PAGE_SIZE;
          closeOverlays();
          render();
          toast(`只看 ${dateLabel(d)} 要聯絡的（${n} 家）`);
        };
        list.append(row);
      });
      host.append(list);
      host.append(el('p', { className: 'muted',
        textContent: '重排時每天留下最該打的：被擠過一次的優先，再來是你標過「有機會」的、'
          + '最近查到變更登記的（增資、換負責人），最後才比資本額。' }));
    };
    draw();
    $('#editor').hidden = false;
  }

  /** 毫秒 → 2026-10-05（本機日期） */
  const isoOfMs = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  /* ---------------- Claude 分身（版本 364 起只剩「拍名片給分身讀」會用到的設定頁與說明書；選單入口、今日覆盤拿掉了） ---------------- */

  /*
   * 使用者：「有辦法生成一個跟我一樣的企金業務在系統上嗎」→ 選「AI 分身（懂你的做法）」、「系統這邊也幫我做」。
   * 不另外付費：分身是使用者在 claude.ai 自己建的「專案」，專案說明貼下面這份；系統只負責把資料整理好、
   * 複製起來、打開那個專案。網址設一次，同步到別台（claude-twin-url 在 SYNCED_PREFS）。
   * 電話、負責人、KEYMAN 欄位不帶過去；訪談內容裡的電話號碼遮掉（訪談裡自己寫的人名照樣會帶，說明寫清楚）。
   */
  const twinUrl = () => registryPref('claude-twin-url');
  const TWIN_GUIDE = [
    '你是我的分身：中租租賃新莊分公司的企金業務，用電話開發新北、台北的中小企業。你用我的標準判斷、用我的口吻說話。一律用繁體中文，先講結論，簡短直接，不要客套。',
    '',
    '## 我賣什麼',
    '- 企業租賃與融資：營運週轉金、投資額度為主，設備租賃（動產抵押、附條件買賣）也做，但買設備的案子比較少。',
    '- 對手是同業租賃（和潤、裕融、新鑫、合迪、日盛、台新、第一、歐力士等）和銀行。',
    '',
    '## 我的成交輪廓（判斷名單先後就看這個）',
    '- 案件金額多半 1,000 萬上下，利率 8%～14%。',
    '- 成立 2～7 年優先（使用者定的）；15 年以上排最後。',
    '- 資本額 500 萬～6,000 萬（一般組範疇）最對；200 萬以下的不挑。',
    '- 成長快的公司：要的是錢，不是便宜的錢。',
    '',
    '## 利率不敏感的客群（最優先）',
    '1. 已經跟同業借的：動產擔保登記上金主是租賃或融資公司（不是銀行、不是中租）。他們本來就接受租賃利率，比的是額度、速度、服務；到期前 3 個月是換約時機。',
    '2. 正在擴張的：剛增資、遷址、加營業項目、設分公司、剛開始做進出口、剛開始請人（剛投保）、剛開電子發票。',
    '- 主要跟銀行借、財報漂亮的老公司、大企業：利率敏感，往後排。',
    '',
    '## 不要碰的',
    '- 投資控股公司（找不到電話，沒用）。',
    '- 現在跟中租有往來的（已經是客戶，不是我開發的對象）。',
    '- 標了禁止推廣的。',
    '',
    '## 商行、企業社',
    '只看資本額跟成立時間，依序：500 萬以上＋成立 5 年內 → 500 萬以上＋5 年以上 → 200 萬以上＋5 年內 → 其他。',
    '',
    '## 我的習慣',
    '- 地區：新莊分公司的範圍先，再往新北其他區、台北。',
    '- 日期用西元，月份寫成 2026/10 這樣就好，不用到日。',
    '- 不要替我下結論或替客戶貼標籤（例如「有機會」），除非我問。資料沒寫的不要猜，直接說不知道或該查什麼。',
    '',
    '## 你可以幫我做的事',
    '1. 看一家客戶：我貼上公司資料和訪談紀錄，你告訴我：值不值得追、為什麼（對照上面的輪廓）、下一步做什麼、什麼時候再打。',
    '2. 寫開場白：抓一個具體的切入點（增資、遷址、動保快到期、剛做進出口……），兩三句就好，口語。例：「貴公司最近搬到板橋區，我是中租新莊分公司的，就在附近，想過去打聲招呼。」',
    '3. 應對拒絕：例如「我們有往來銀行了」「利率太高」「老闆不在」，給我一兩句能接下去的話，目標是約到拜訪或拿到窗口。',
    '4. 整理訪談：把我亂打的筆記整理成「結論＋下一步：…」，抓出金額、時間點、對方態度。',
    '5. 每日覆盤：我貼上今天的紀錄，你總結成果、列出要追的事（哪家、什麼時候、做什麼），給明天的建議。',
    '6. 排名單：我貼一批公司，你照上面的優先順序排，每家一句理由。',
  ].join('\n');
  /** 設定分身：說明怎麼建、複製說明書、存專案網址 */
  function openTwinSetup(after) {
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: 'Claude 分身' }));
    host.append(el('ol', { className: 'twin-steps' }, [
      el('li', { textContent: '到 claude.ai 左邊點「專案」（Projects），建一個新專案，名字例如「企金分身」。' }),
      el('li', {}, ['按下面的「複製分身說明書」，貼進專案的「說明／Instructions」。']),
      el('li', { textContent: '打開那個專案，把瀏覽器上方的網址複製下來，貼到下面存起來。' }),
    ]));
    const copyGuide = el('button', { className: 'btn', type: 'button', textContent: '複製分身說明書', onclick: async () => { await copyText(TWIN_GUIDE); toast('分身說明書已複製，貼進 Claude 專案的說明欄'); } });
    const input = el('input', { type: 'url', className: 'twin-url', placeholder: 'https://claude.ai/project/…', value: twinUrl() });
    const err = el('p', { className: 'save-err', hidden: true });
    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: '存起來' });
    save.onclick = () => {
      const v = input.value.trim();
      if (v && !/^https:\/\/claude\.ai\//.test(v)) { err.textContent = '網址要是 https://claude.ai/ 開頭的（打開分身專案後，瀏覽器上方那串）。'; err.hidden = false; return; }
      registryPref('claude-twin-url', v);
      scheduleSync();
      toast(v ? '分身網址已存，詳細頁按 🤖 就會打開它' : '已清掉分身網址');
      $('#editor').hidden = true;
      if (v && typeof after === 'function') after();
    };
    host.append(el('div', { className: 'card-actions' }, [copyGuide]), el('label', { className: 'muted', textContent: '分身專案的網址' }), input, err,
      el('div', { className: 'card-actions' }, [save]),
      el('p', { className: 'muted', textContent: '用你現有的 Claude 訂閱，不另外收費。按 🤖（問 Claude）時系統把這家的資料與訪談內容複製起來、打開分身專案，你貼上送出就好。電話、負責人、KEYMAN 欄位不會帶過去，訪談內容裡的電話號碼會遮掉；訪談裡自己寫的人名會照樣帶過去。' }));
    $('#editor').hidden = false;
    input.focus();
  }
  /** 詳細頁「問分身」 */
  /*
   * 手機：Claude App 只接手 claude.ai/new 這類網址，專案網址（/project/…）不在它的清單裡，一點就變成開網頁版
   * （使用者：「我用手機點問分身為什麼沒有連動到我手機上的 claude」，選「跳到 Claude App 開新對話」）。
   * 所以手機上改開 claude.ai/new，複製的內容前面附上分身說明書，新對話一樣照使用者的標準回答。
   * 用一個真的 <a> 在同一次點擊裡打開（不先 await），App 才接得到；複製也在同一次點擊裡開始。
   */
  const isPhone = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (window.matchMedia && matchMedia('(pointer: coarse)').matches && matchMedia('(max-width: 900px)').matches);
  const CLAUDE_NEW = 'https://claude.ai/new';
  function openLink(url) {
    const a = el('a', { href: url, target: '_blank', rel: 'noopener' });
    document.body.append(a);
    a.click();
    a.remove();
  }
  const withGuide = (text) => `${TWIN_GUIDE}\n\n————（以上是你的角色說明，以下是這次要你看的）————\n\n${text}`;
  /** 把一段要問分身的內容複製起來並打開：手機開 App 新對話（附說明書），電腦開分身專案（沒設就開新對話） */
  function sendToTwin(text, what) {
    if (isPhone()) {
      copyText(withGuide(text));
      openLink(CLAUDE_NEW);
      toast(`${what}已複製（含分身說明書），到 Claude App 貼上送出`);
      return;
    }
    copyText(text);
    window.open(twinUrl() || CLAUDE_NEW, '_blank', 'noopener');
    toast(twinUrl() ? `${what}已複製，到分身那邊貼上送出` : `${what}已複製，到 Claude 那邊貼上送出`);
  }

  async function undoSpread() {
    if (!lastSpread) { toast('沒有可以復原的重排'); return; }
    let done = 0;
    for (const { id, nextDate } of lastSpread.items) {
      try { await saveState(id, { nextDate: nextDate || null }); done += 1; } catch (e) { /* 盡量還原 */ }
    }
    lastSpread = null;
    $('#menu').querySelector('[data-act="spread-undo"]').hidden = true;
    await reload();
    render();
    toast(`已還原 ${done} 家的下次聯絡日`);
    scheduleSync();
  }

  function dueBucket(iso) {
    if (!iso) return 'none';
    const diff = dayDiff(iso);
    if (diff < 0) return 'overdue';
    if (diff === 0) return 'today';
    if (diff <= 7) return 'week';
    return 'later';
  }

  /* ---------------- 篩選與排序 ---------------- */

  /*
   * 每一組篩選看的是哪個欄位。篩選判斷與晶片上的家數都用這張表，
   * 家數才會跟目前的條件即時連動：每組的數字＝套用「其他所有條件」之後的家數。
   */
  const FACET_VALUE = {
    source: (r) => r.source,
    outcome: (r) => (r.blocked ? 'blocked' : r.outcome),
    city: (r) => r.city || '其他',
    scale: (r) => r.scale || '未填資本額',
    relation: (r) => r.dealingKind,
    visit: (r) => r.visitKind,
    chance: (r) => r.chance || 'none',
    taxKind: (r) => r.taxKind,
    phoneKind: (r) => r.phoneKind,
    regChange: (r) => r.regKinds,   // 一家可能屬多類
    chattel: (r) => r.chattelKinds,
    branch: (r) => r.branchKey,
    added: (r) => r.addedBucket,
    cold: (r) => (r.cold ? 'cold' : 'ok'),
    opp: (r) => r.opp,
  };
  const facetHas = (set, value) => (Array.isArray(value) ? value.some((v) => set.has(v)) : set.has(value));
  const dealingDue = (r) => { const t = todayISO(); return !!r.nextDate && r.nextDate <= t && r.dueDoneOn !== t; };
  /** 這筆有沒有通過目前的條件；skip 指定「不算哪一組」，算該組晶片家數時用。 */
  function passesFilters(r, skip, terms) {
    // 搜尋欄有字就只看字對不對得上，篩選、隱藏禁止推廣／中租往來全部不算（版本 555，使用者：「當我在搜尋欄找公司時，請忽略篩選的所有條件」）
    // 篩選的設定沒動，字清掉就照原本的條件
    if (terms && terms.length) return terms.every((t) => r.blob.includes(t));
    const f = state.filters;
    // 「隱藏禁止推廣」對洽談狀態那組不算：禁打的家數還是要看得到，才知道藏了幾筆
    if (state.hideBlocked && r.blocked && skip !== 'outcome') return false;
    // 同老闆有一家被禁的跟著藏（版本 450）；它自己的洽談狀態不是禁止推廣，所以算家數時也不算它，不然點進去對不上
    if (state.hideBlocked && !r.blocked && r.groupBlocked) return false;
    // 「隱藏中租往來」對往來情形那組不算（家數照樣看得到）；自己在篩選點了「中租往來」就不藏，不然點了會是空的
    // 但下次聯絡日到了（今天或逾期、今天還沒在提醒列按完成）的照樣列（使用者：藏起來的到期了不能漏打）
    // 成交回訪（版本 475）也照樣列：成交的客戶多半就是中租往來，藏起來就看不到要回訪的
    // 版本 683：從新聞點進來時只列跟那個主題相關的那幾家；其他篩選先不算（跟搜尋一樣），隱藏禁止推廣／中租往來照舊
    if (state.news) return state.news.ids.has(r.id) && !(state.hideDealing && r.dealingKind === 'active');
    if (state.hideDealing && r.dealingKind === 'active' && skip !== 'relation' && !state.filters.relation.has('active') && !dealingDue(r) && !(r.opp || []).some((k) => k === 'referral')) return false;
    for (const key of Object.keys(FACET_VALUE)) {
      if (key === skip) continue;
      if (f[key].size && !facetHas(f[key], FACET_VALUE[key](r))) return false;
    }
    if (skip !== 'industry' && f.industry && !(r.industry || '').includes(f.industry)) return false;
    if (skip !== 'due' && !matchDue(f, r.nextDate)) return false;
    if (terms && terms.length && !terms.every((t) => r.blob.includes(t))) return false;
    return true;
  }
  const searchTerms = () => { const q = state.search.trim().toLowerCase(); return q ? q.split(/\s+/) : []; };

  function visibleRecords() {
    const terms = searchTerms();
    let list = allViews().filter((r) => passesFilters(r, '', terms));


    const num = (s) => Number(String(s || '').replace(/[^\d]/g, '')) || 0;
    const cmp = {
      next: (a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999'),
      last: (a, b) => (b.lastDate || '').localeCompare(a.lastDate || ''),
      capital: (a, b) => num(b.capital) - num(a.capital),
      // 最近核准變更：新到舊。沒查到日期的排最後（空字串當成最舊，不是最新）
      regchanged: (a, b) => (b.regChanged || '').localeCompare(a.regChanged || ''),
      company: (a, b) => a.company.localeCompare(b.company, 'zh-Hant'),
      territory: (a, b) => {
        const rank = { 優先區域: 0, 服務範圍: 1, '': 2, 範圍外: 3 };
        return (rank[a.territory] ?? 2) - (rank[b.territory] ?? 2)
          || (a.nextDate || '9999').localeCompare(b.nextDate || '9999');
      },
    }[state.sort];
    list.sort((a, b) => cmp(a, b) || a.company.localeCompare(b.company, 'zh-Hant'));
    return list;
  }

  /* ---------------- 畫面 ---------------- */

  let chipsKey = '';

  /** 只更新按鈕的選取狀態，不動 DOM 結構。 */
  function syncChipStates() {
    document.querySelectorAll('#filters .chip[data-filter], #quickBar .chip[data-filter]').forEach((chip) => {
      const { filter, value } = chip.dataset;
      const on = filter === 'due'
        ? state.filters.due === value
        : state.filters[filter].has(value);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const sel = $('#fltBranch');
    if (sel) sel.value = [...state.filters.branch][0] || '';
    refreshFacetCounts();
    updateFilterCounts();
  }

  /**
   * 晶片上的家數跟著目前的條件即時算。
   * 每一組的數字是「套用其他所有條件」後的家數，自己這組不算進去——
   * 否則點了「無電話」之後「有電話」會變 0，就沒辦法換著看。
   */
  function refreshFacetCounts() {
    const views = allViews();
    const terms = searchTerms();
    const baseFor = (key) => views.filter((r) => passesFilters(r, key, terms));
    Object.keys(FACET_VALUE).forEach((key) => {
      const hosts = document.querySelectorAll(`#filters .chip[data-filter="${key}"], #quickBar .chip[data-filter="${key}"]`);
      const sel = key === 'branch' ? $('#fltBranch') : null;
      if (!hosts.length && !sel) return;
      const base = baseFor(key);
      const tally = new Map();
      // 有沒有機會：同老闆連結的關係企業算一家（整組共用，見 renderFilters）
      const once = key === 'chance' ? new Set() : null;
      base.forEach((r) => {
        const v = FACET_VALUE[key](r);
        (Array.isArray(v) ? v : [v]).forEach((x) => {
          if (once) { const who = `${x}|${r.group || r.id}`; if (once.has(who)) return; once.add(who); }
          tally.set(x, (tally.get(x) || 0) + 1);
        });
      });
      hosts.forEach((chip) => {
        const small = chip.querySelector('small');
        if (small) small.textContent = String(tally.get(chip.dataset.value) || 0);
      });
      if (sel) {
        [...sel.options].forEach((o) => {
          if (o.value) o.textContent = `${o.value}（${tally.get(o.value) || 0}）`;
        });
      }
    });
    // 聯絡時程的快速鍵：各自是一段日期範圍，用同樣的方式算
    const dueBase = baseFor('due');
    const today = todayISO();
    document.querySelectorAll('#filters .chip[data-filter="due"], #quickBar .chip[data-filter="due"]').forEach((chip) => {
      const quick = DUE_QUICK.find(([k]) => k === chip.dataset.value);
      const small = chip.querySelector('small');
      if (!quick || !chip.dataset.value || !small) return;
      const got = quick[2](today);
      const probe = { dueNone: !!got.none, dueFrom: got.from || '', dueTo: got.to || '' };
      small.textContent = String(dueBase.filter((r) => matchDue(probe, r.nextDate)).length);
    });
  }

  /*
   * 篩選區每一組可收合。手機上一開始只展開聯絡時程、洽談狀態、歸屬分公司、排序，
   * 其他收起來只留標題與「已選幾個」；電腦版側欄有自己的捲軸，預設全部展開。
   * 使用者收合過的記在這台裝置上。
   */
  const GROUPS_KEY = 'filter-groups-open';
  const MOBILE_DEFAULT_OPEN = new Set(['due', 'outcome', 'chance', 'branch', 'sort']);
  function initFilterGroups() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(GROUPS_KEY) || '{}') || {}; } catch (e) { saved = {}; }
    const mobile = window.matchMedia('(max-width: 900px)').matches;
    document.querySelectorAll('#filters .filter-group[data-group]').forEach((g) => {
      const key = g.dataset.group;
      const open = saved[key] !== undefined ? !!saved[key] : (mobile ? MOBILE_DEFAULT_OPEN.has(key) : true);
      g.classList.toggle('is-closed', !open);
      const label = g.querySelector(':scope > label');
      if (!label) return;
      label.onclick = () => {
        const closed = g.classList.toggle('is-closed');
        saved[key] = !closed;
        try { localStorage.setItem(GROUPS_KEY, JSON.stringify(saved)); } catch (e) { /* 無痕模式 */ }
      };
    });
  }
  /** 每一組標題後面標「已選幾個」，收起來也看得到有沒有篩選在作用。 */
  function updateFilterCounts() {
    let total = 0;
    document.querySelectorAll('#filters .filter-group[data-group]').forEach((g) => {
      let n = g.querySelectorAll('.chip[aria-pressed="true"]').length;
      const key = g.dataset.group;
      if (key === 'due') n = (state.filters.due || state.filters.dueFrom || state.filters.dueTo || state.filters.dueNone) ? 1 : 0;
      if (key === 'industry') n = state.filters.industry ? 1 : 0;
      if (key === 'branch') n = state.filters.branch.size;
      if (key === 'sort') n = 0;
      const label = g.querySelector(':scope > label');
      let pill = label && label.querySelector('.filter-count');
      total += n;
      if (!n) { if (pill) pill.remove(); return; }
      if (!pill) { pill = el('span', { className: 'filter-count' }); label.append(pill); }
      pill.textContent = String(n);
    });
    // 「更多篩選」鈕上也標總數：面板收著也看得出名單有沒有被篩過
    const all = $('#filtersCount');
    if (all) { all.textContent = total ? String(total) : ''; all.hidden = !total; }
  }

  function renderFilters() {
    // 篩選選項的內容只跟資料有關，跟搜尋字串或目前選了什麼無關，
    // 所以資料沒變就不要重建幾十顆按鈕——那是打字會頓的主因之一。
    const key = String(dataVersion);
    if (chipsKey === key) { syncChipStates(); return; }
    chipsKey = key;

    const all = allViews();
    const tally = (pick) => {
      const m = new Map();
      all.forEach((r) => {
        const v = pick(r);
        m.set(v, (m.get(v) || 0) + 1);
      });
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };

    /*
     * 這幾組改成單選：同一組裡選兩顆等於沒篩（「有拜訪＋無拜訪」就是全部），
     * 看起來卻像有在篩，很容易誤會名單為什麼是這些。按已經選的那顆＝取消。
     * 縣市、客戶規模、洽談狀態、變更登記維持複選——那幾組疊起來是有意義的
     * （台北＋新北、微企＋一般組、增資＋減資）。
     */
    const SINGLE_PICK = new Set(['taxKind', 'phoneKind', 'visit', 'relation', 'chance', 'added', 'cold']);
    const chips = (host, filter, items, setRef, labelOf) => {
      host.textContent = '';
      items.forEach(([value, count]) => {
        const btn = el('button', { className: 'chip', type: 'button' });
        btn.dataset.filter = filter;
        btn.dataset.value = value;
        btn.append(el('small', { textContent: String(count) }),
          document.createTextNode(' ' + (labelOf ? labelOf(value) : value)));
        btn.onclick = () => {
          const on = setRef.has(value);
          if (SINGLE_PICK.has(filter)) setRef.clear();
          if (on) setRef.delete(value); else setRef.add(value);
          state.limit = PAGE_SIZE;
          render();
        };
        host.append(btn);
      });
    };

    const today = todayISO();
    // 上方那排（#quickDue）與面板裡（#fltDue）各一份，按哪一份都一樣
    [$('#fltDue'), $('#quickDue')].filter(Boolean).forEach((dueHost) => {
    dueHost.textContent = '';
    DUE_QUICK.forEach(([value, label, rangeOf]) => {
      const btn = el('button', { className: 'chip', type: 'button' });
      btn.dataset.filter = 'due';
      btn.dataset.value = value;
      // 每顆都標筆數。沒有數字就看不出哪一段積最多，也就無從決定今天先處理哪一堆
      if (value) {
        const got = rangeOf(today);
        const probe = { dueNone: !!got.none, dueFrom: got.from || '', dueTo: got.to || '' };
        const n = all.filter((r) => matchDue(probe, r.nextDate)).length;
        btn.append(el('small', { textContent: String(n) }), document.createTextNode(' ' + label));
      } else {
        btn.textContent = label;
      }
      btn.onclick = () => { applyDueQuick(value); state.limit = PAGE_SIZE; render(); };
      dueHost.append(btn);
    });
    });

    chips($('#fltSource'), 'source', tally((r) => r.source), state.filters.source, (v) => v.replace(/\.pdf$/i, ''));
    // 禁打以 blocked 為準：outcome 可能已經被後來的通話紀錄蓋掉了
    // 順序固定、每一種都顯示（含 0 筆），「未撥打」才不會因為暫時沒有而消失
    const outcomeTally = new Map(tally((r) => (r.blocked ? 'blocked' : r.outcome)));
    chips($('#fltOutcome'), 'outcome', Object.keys(OUTCOME_LABEL).map((k) => [k, outcomeTally.get(k) || 0]),
      state.filters.outcome, (v) => OUTCOME_LABEL[v] || v);
    chips($('#fltCity'), 'city', tally((r) => r.city || '其他').slice(0, 12), state.filters.city);
    const scaleCounts = new Map(SCALE_ORDER.map((k) => [k, 0]));
    all.forEach((r) => { const k = r.scale || '未填資本額'; scaleCounts.set(k, (scaleCounts.get(k) || 0) + 1); });
    chips($('#fltScale'), 'scale', SCALE_ORDER.map((k) => [k, scaleCounts.get(k)]), state.filters.scale);

    // 二分法，順序固定成「有往來 → 沒往來」，不跟著筆數浮動
    const dealCounts = [['active', 0], ['none', 0]];
    all.forEach((r) => { dealCounts[r.dealingKind === 'active' ? 0 : 1][1] += 1; });
    chips($('#fltRelation'), 'relation', dealCounts.filter(([, n]) => n > 0),
      state.filters.relation, (v) => window.Normalize.DEALING_LABEL[v]);

    // 拜訪：固定「有拜訪 → 無拜訪」兩顆，含 0 筆
    const visitCounts = [['yes', 0], ['no', 0]];
    all.forEach((r) => { visitCounts[r.visitKind === 'yes' ? 0 : 1][1] += 1; });
    chips($('#fltVisit'), 'visit', visitCounts, state.filters.visit, (v) => window.Normalize.VISIT_LABEL[v]);

    // 有沒有機會：固定「有機會 → 無機會 → 未判斷」，含 0 筆。
    // 同老闆連結的關係企業算一家（有沒有機會本來就是整組共用的），不然 3 家關係企業標一次有機會就算成 3 家，數字會讓人有錯覺
    // （使用者：「這個標注裡，有幾間是關係企業不要重複計算，會有錯覺」）
    const chanceCounts = new Map(CHANCE_ORDER.map((k) => [k, 0]));
    const chanceSeen = new Set();
    all.forEach((r) => {
      const k = r.chance || 'none';
      const who = `${k}|${r.group || r.id}`;
      if (chanceSeen.has(who)) return;
      chanceSeen.add(who);
      chanceCounts.set(k, (chanceCounts.get(k) || 0) + 1);
    });
    chips($('#fltChance'), 'chance', CHANCE_ORDER.map((k) => [k, chanceCounts.get(k)]), state.filters.chance, (v) => CHANCE_LABEL[v]);
    // 名單上方的「有機會」籤拿掉了（版本 408：累計只標過 1 家，10 月約到 23 家拜訪都看行事曆）；三顆都留在面板裡
    // 冷名單：固定兩顆，含 0 筆
    const coldCounts = [['cold', 0], ['ok', 0]];
    all.forEach((r) => { coldCounts[r.cold ? 0 : 1][1] += 1; });
    chips($('#fltCold'), 'cold', coldCounts, state.filters.cold, (v) => (v === 'cold' ? '冷名單（未接太多次）' : '正常'));
    // 重新聯絡的時機：固定兩顆含 0 筆；一家可能兩顆都算
    const oppCounts = new Map(OPP_ORDER.map((k) => [k, 0]));
    all.forEach((r) => { (r.opp || []).forEach((k) => oppCounts.set(k, (oppCounts.get(k) || 0) + 1)); });
    chips($('#fltOpp'), 'opp', OPP_ORDER.map((k) => [k, oppCounts.get(k)]), state.filters.opp, (v) => OPP_LABEL[v]);
    if ($('#quickOpp')) chips($('#quickOpp'), 'opp', OPP_ORDER.map((k) => [k, oppCounts.get(k)]), state.filters.opp, (v) => OPP_LABEL[v]);

    // 統編：固定「有統編 → 無統編」兩顆，含 0 筆
    const taxCounts = [['yes', 0], ['no', 0]];
    all.forEach((r) => { taxCounts[r.taxKind === 'yes' ? 0 : 1][1] += 1; });
    chips($('#fltTax'), 'taxKind', taxCounts, state.filters.taxKind, (v) => TAX_LABEL[v]);
    // 電話：同一組「資料完整度」的第二排；統編與電話是兩個條件，可以疊加（有統編＋無電話）
    const phoneCounts = [['yes', 0], ['no', 0]];
    all.forEach((r) => { phoneCounts[r.phoneKind === 'yes' ? 0 : 1][1] += 1; });
    chips($('#fltPhone'), 'phoneKind', phoneCounts, state.filters.phoneKind, (v) => PHONE_LABEL[v]);

    // 變更登記：固定順序含 0 筆；一家可能同時算在好幾顆裡，所以總和可以超過名單筆數
    const regCounts = new Map(REG_KIND_ORDER.map((k) => [k, 0]));
    all.forEach((r) => { r.regKinds.forEach((k) => regCounts.set(k, (regCounts.get(k) || 0) + 1)); });
    chips($('#fltRegChange'), 'regChange', REG_KIND_ORDER.map((k) => [k, regCounts.get(k)]), state.filters.regChange, (v) => REG_KIND_LABEL[v]);
    // 動產擔保（同業）：固定順序含 0 筆；3 個月內的也算在 12 個月內、有登記裡
    const chCounts = new Map(CHATTEL_ORDER.map((k) => [k, 0]));
    all.forEach((r) => { r.chattelKinds.forEach((k) => chCounts.set(k, (chCounts.get(k) || 0) + 1)); });
    chips($('#fltChattel'), 'chattel', CHATTEL_ORDER.map((k) => [k, chCounts.get(k)]), state.filters.chattel, (v) => CHATTEL_LABEL[v]);

    // 歸屬分公司：下拉選單，依筆數排，自己分公司的通常最多、排最前面
    {
      const sel = $('#fltBranch');
      sel.textContent = '';
      sel.append(el('option', { value: '', textContent: '全部' }));
      tally((r) => r.branchKey).forEach(([key, n]) => sel.append(el('option', { value: key, textContent: `${key}（${n}）` })));
      sel.onchange = () => {
        state.filters.branch.clear();
        if (sel.value) state.filters.branch.add(sel.value);
        state.limit = PAGE_SIZE;
        render();
      };
    }

    // 順序固定成由新到舊，不依筆數排——「今天新增」永遠在第一個位置才好按
    const addedCounts = new Map(ADDED_ORDER.map((k) => [k, 0]));
    all.forEach((r) => { addedCounts.set(r.addedBucket, (addedCounts.get(r.addedBucket) || 0) + 1); });
    // 每一段固定都顯示（含 0 筆）：今天、昨天沒新名單時按鈕消失，看起來像功能壞了
    chips($('#fltAdded'), 'added', ADDED_ORDER.map((k) => [k, addedCounts.get(k)]), state.filters.added);

    const industries = [...new Set(all.map((r) => r.industry).filter(Boolean))].sort();
    $('#industryList').textContent = '';
    industries.forEach((i) => $('#industryList').append(el('option', { value: i })));
    syncChipStates();
  }

  function outcomeBadge(r) {
    // 禁打另外有專屬的紅色標記，這裡再畫一次會變成同一句話出現兩遍
    if (r.blocked) return '';
    return el('span', {
      className: `badge out-${r.outcome}`,
      textContent: OUTCOME_LABEL[r.outcome] || r.outcome,
    });
  }

  /**
   * 把文字複製到剪貼簿。navigator.clipboard 需要安全來源，
   * 以 file:// 開啟或舊瀏覽器會沒有，所以留一個備援。
   */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      const box = el('textarea', { value: text });
      box.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.append(box);
      box.select();
      const ok = document.execCommand('copy');
      box.remove();
      return ok;
    } catch (err) {
      console.error(err);
      return false;
    }
  }

  /**
   * 複製成功時讓那顆點自己閃一下。
   *
   * 沒有文字了，按下去如果畫面完全沒反應，會讓人懷疑到底有沒有複製到；
   * 提示訊息在畫面下方，眼睛未必跟過去。
   */
  function flashCopied(btn, ok) {
    if (!ok) return;
    btn.classList.remove('is-copied');
    void btn.offsetWidth;          // 連按兩次也要重播動畫
    btn.classList.add('is-copied');
    setTimeout(() => btn.classList.remove('is-copied'), 700);
  }

  /**
   * 詳細頁的公司名稱：有統編就做成連到商工登記公示資料的連結。
   *
   * 原本連的是 g0v 社群鏡像，使用者要求改成經濟部的商工登記公示資料查詢
   * （findbiz）——那是政府的原始資料，跟客戶談的時候拿得出手，而且鏡像的
   * 內容未必跟得上最新的變更登記。送出去的一樣只有統編（公開資訊）。
   */
  function companyTitle(r) {
    if (!r.taxId) return document.createTextNode(r.company);
    return el('a', {
      className: 'company-link',
      href: window.Normalize.findbizUrl(r.taxId, r.company),
      target: '_blank',
      rel: 'noopener noreferrer',
      title: `在商工登記公示資料看「${r.company}」的登記內容（開新分頁）`,
      textContent: r.company,
    });
  }

  /**
   * 一顆灰點的複製鈕。
   * @param {string} text 要複製的內容
   * @param {string} label 滑鼠提示與讀螢幕用的說明
   * @param {string} doneMsg 複製成功時畫面下方顯示的話
   * @param {string} [failMsg] 複製失敗時的話
   */
  function copyDot(text, label, doneMsg, failMsg) {
    const btn = el('button', { className: 'copy-dot', type: 'button', title: label, 'aria-label': label });
    btn.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();      // 在卡片上按複製不該順便把詳細頁打開
      const ok = await copyText(text);
      flashCopied(btn, ok);
      toast(ok ? doneMsg : (failMsg || '複製失敗，請手動選取'));
    };
    return btn;
  }

  /** 一支電話 = 撥號連結 + 複製鈕。複製的是純數字，貼到撥號鍵盤直接可用。 */
  /*
   * 打完電話回來就開這家的通話紀錄（使用者：「更好用」——以前打完要自己再找卡片、開紀錄、填）。
   * 按卡片或詳細頁的電話時先記下是哪一家；手機撥完切回網站（visibilitychange）就直接打開那一筆、捲到「記錄這通電話」。
   * 20 分鐘內有效，超過就當沒事（可能只是看一眼號碼）。
   */
  const PENDING_CALL = 'pending-call';
  const markCall = (id) => { try { localStorage.setItem(PENDING_CALL, JSON.stringify({ id, at: Date.now() })); } catch (e) { /* 無痕 */ } };
  function resumeCall() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PENDING_CALL) || 'null'); localStorage.removeItem(PENDING_CALL); } catch (e) { p = null; }
    if (!p || !p.id || Date.now() - p.at > 20 * 60000) return;
    const r = state.records.find((x) => x.id === p.id);
    if (!r) return;
    openDetail(p.id, { log: true });
    toast(`剛才打給 ${r.company}，記一下結果`);
  }
  window.resumeCall = resumeCall;   // 測試用

  function telGroup(p, r) {
    const digits = String(p.dial || '').split(',')[0];
    const ext = String(p.dial || '').split(',')[1] || '';

    const link = el('a', { className: 'tel', href: `tel:${p.dial}` });
    link.append(icon('phone'), document.createTextNode(`${p.display}${p.note ? ` · ${p.note}` : ''}`));
    link.onclick = (e) => { e.stopPropagation(); if (r) markCall(r.id); };

    /*
     * 複製鈕是一顆灰點。
     *
     * 名單上每一張卡片、每一支電話後面都跟著一顆「複製」，兩個字比號碼本身還搶眼；
     * 一顆點只佔一個字的寬度，按的位置照樣是 26px 見方（手指按得到）。
     * 文字改放 aria-label 與 title，讀螢幕的人與滑過去的人都還知道那是什麼。
     */
    const copy = copyDot(digits, `複製電話 ${digits}`,
      `已複製 ${digits}${ext ? `（分機 ${ext}）` : ''}`, '複製失敗，請手動選取號碼');

    return el('span', { className: 'tel-group' }, [link, copy]);
  }

  function telLinks(r, limit) {
    return (limit ? r.phones.slice(0, limit) : r.phones).map((p) => telGroup(p, r));
  }

  function card(r) {
    const bucket = r.bucket || dueBucket(r.nextDate);
    const node = el('article', {
      className: `card${bucket === 'today' ? ' is-due' : ''}${bucket === 'overdue' ? ' is-overdue' : ''}`,
      tabIndex: 0,
    });
    node.dataset.rid = r.id;   // 版本 699：詳細頁要找回這張卡片上的那張照片
    /*
     * 卡片變短（使用者：「你能夠幫我把系統畫面簡化嗎」→ 卡片只留重點，「能再多顯示中租往來及變更登記的事項嗎」
     * 「中租曾往來的不用標，只標有往來的就好」）。四行：
     *   1. 公司名、狀態、自己標的有機會／無機會、歸屬分公司（禁止推廣也在這行）
     *   2. 要注意的事（有才出現）：中租往來、變更登記、動保到期、回撥、固定、冷名單、已拜訪、同老闆幾家
     *   3. 下次聯絡日（逾期幾天）＋ 一支電話
     *   4. 最新一句談話（一行）；有增資、剛做進出口這類訊號的，下面再一行開場白（跟以前一樣）
     * 產業、負責人、地區、資本額、最近聯絡、名單檔名、範疇都在詳細頁。
     */
    const top = el('div', { className: 'card-top' }, [
      el('span', { className: 'card-name', textContent: r.company }),
      outcomeBadge(r),
      r.chance === 'yes' ? el('span', { className: 'badge badge-chance-yes', textContent: '有機會' }) : '',
      r.chance === 'no' ? el('span', { className: 'badge badge-chance-no', textContent: '無機會' }) : '',
      // 歸屬分公司（使用者：「卡片也要秀上歸屬的分公司」）
      r.branch && r.branch.kind === 'branch' ? el('span', { className: 'badge badge-branch', textContent: r.branchKey, title: r.branch.label }) : '',
      r.branch && r.branch.kind === 'common' ? el('span', { className: 'badge badge-branch badge-branch-common', textContent: r.branchKey, title: r.branch.label }) : '',
      r.branch && r.branch.kind === 'shared' ? el('span', { className: 'badge badge-branch badge-branch-common', textContent: '全公司共同區域' }) : '',
      r.blocked ? el('span', { className: 'badge badge-blocked', textContent: `禁止推廣${r.blockedAt ? ` ${regKindDateLabel(r.blockedAt)}` : ''}`, title: r.blockedReason ? `${r.blockedAt ? `${dateLabel(r.blockedAt)}：` : ''}${r.blockedReason}` : '原因未填' }) : '',
      !r.blocked && r.groupBlocked ? el('span', { className: 'badge badge-blocked', textContent: '關係企業禁止推廣', title: `同老闆的「${r.groupBlockedFrom}」標了禁止推廣` }) : '',
      ...(r.risk || []).map((s) => el('span', { className: 'badge badge-risk', textContent: s, title: r.riskTitle })),
      r.builder ? el('span', { className: 'badge badge-builder', textContent: BUILDER_BADGE, title: BUILDER_TITLE }) : '',
    ].filter(Boolean));
    node.append(top);
    // 公司名底下：Google／地圖／104／1111＋貼電話的框，只給還沒電話的；有電話的這排搬進詳細頁（畫面瘦身）
    if (!r.phones.length) node.append(phoneSearchRow(r));
    // 能不能做（版本 666）：只有要注意的才標，最多兩個；可以做的不標
    const fit = fitOf(r);
    const tags = [
      ...(fit ? fit.badges.filter((x) => !x.quiet).slice(0, 2).map((x) => el('span', { className: `badge badge-fit badge-fit-${x.level}`, textContent: x.text, title: '照你教的規則判斷的，只是提醒；細節在詳細頁「能不能做」' })) : []),
      r.dealingKind === 'active' ? el('span', { className: 'badge badge-dealing', textContent: '中租往來' }) : '',
      r.regChange && r.regKinds[0] !== 'none' && r.regKinds[0] !== 'unchecked'
        ? el('span', { className: 'badge badge-regchange', textContent: regBadgeText(r), title: regChangeBrief(r) }) : '',
      r.chattelNext ? el('span', { className: `badge badge-chattel${r.chattelNext.days <= 92 ? ' is-soon' : ''}`, textContent: `動保 ${window.Chattel.lenderShort(r.chattelNext.lender.name)} ${r.chattelNext.end.replace(/^\d{4}\/0?(\d+)\/0?(\d+)$/, '$1/$2')} 到期`, title: chattelBrief(r) }) : '',
      r.bought ? el('span', { className: 'badge badge-opp', textContent: `🏢 剛買廠房 ${r.bought.ym.y}/${String(r.bought.ym.m).padStart(2, '0')}${r.bought.price ? `・${chattelMoney(r.bought.price)}` : ''}`, title: `內政部實價登錄：工廠登記的這一戶${r.bought.ym.y}/${String(r.bought.ym.m).padStart(2, '0')} 成交${r.bought.price ? `，總價 ${chattelMoney(r.bought.price)}` : ''}${r.bought.type ? `（${r.bought.type.replace(/\(.*\)/, '')}）` : ''}；買廠房多半有銀行房貸，可以問週轉` }) : '',
      r.newFactory ? el('span', { className: 'badge badge-opp', textContent: `🏭 新登記工廠 ${r.newFactory.ym.y}/${String(r.newFactory.ym.m).padStart(2, '0')}`, title: `經濟部生產中工廠清冊：${r.newFactory.name}${r.newFactory.products ? `，主要產品 ${r.newFactory.products}` : ''}` }) : '',
      r.newAward ? el('span', { className: 'badge badge-opp', textContent: `🏆 剛得標 ${awardDateLabel(r.newAward)}${r.newAward.amount ? `（${wanLabel(r.newAward.amount)}）` : ''}`, title: `政府電子採購網決標公告：${r.newAward.tender || ''}${r.newAward.agency ? `（${r.newAward.agency}）` : ''}` }) : '',
      ...(r.suits || []).map((s) => el('span', { className: 'badge badge-suit', textContent: `⚖ ${s}`, title: window.Lawsuit ? window.Lawsuit.titleOf(r.company) : '' })),
      ...(r.refs || []).map((s) => el('span', { className: 'badge badge-suit badge-ref', textContent: `${/^得標/.test(s) ? '📊' : '🏗'} ${s}`, title: /^得標/.test(s) ? '政府標案：今年它自己得標的新合約（不算預約／開口契約、變更設計）是前兩年平均的 2 倍以上，要先墊材料和保證金。只是參考。' : '營造業的資本額門檻：甲等 22,500 仟、乙等 12,000 仟。近兩年增資跨過門檻，多半是在準備升等、接更大的案子。只是推測。' })),
      (r.opp || []).includes('renew') ? el('span', { className: 'badge badge-opp', textContent: '🔁 換約時機', title: `跟同業的動保 ${oppText(r, 'renew')}，30 天內沒聯絡過` }) : '',
      (r.opp || []).includes('fresh') ? el('span', { className: 'badge badge-opp', textContent: `📈 ${oppText(r, 'fresh')}`, title: r.oppFresh && r.oppFresh.pub ? '上次聯絡之後，公開名單上又有新動靜' : r.chance === 'no' ? '標了無機會之後，商工登記又有變更' : '很久沒聯絡，這段時間商工登記有變更' }) : '',
      r.watch ? el('span', { className: `badge ${r.watchHits.length ? 'badge-opp' : 'badge-long'} badge-watch`, textContent: r.watchHits.length ? `👁 ${watchHitText(r.watchHits[0])}${r.watchHits.length > 1 ? ` 等 ${r.watchHits.length} 件` : ''}` : '👁 盯時機', title: r.watchHits.length ? `盯時機的新事件：\n${r.watchHits.slice(0, 8).map(watchHitText).join('\n')}` : `${dateLabel(r.watch.since)} ${watchFromText(r)}放進盯時機：平常不排，公開資料上有新事件才跳到今天要打` }) : '',
      r.referredBy ? el('span', { className: 'badge badge-opp badge-referred', textContent: `🤝 ${r.referredBy.company}介紹`, title: '轉介紹來的：有人背書，先打' }) : '',
      r.longTrack ? el('span', { className: 'badge badge-long', textContent: `⏳ ${LONG_REASONS[r.longTrack.reason][0]}`, title: `${r.longTrack.since ? `${dateLabel(r.longTrack.since)} ` : ''}記的沒成原因，長期追蹤中：照下次聯絡日排回來，有增資、遷址、得標等新動靜會提早提醒` }) : '',
      (r.opp || []).includes('referral') ? el('span', { className: 'badge badge-opp', textContent: '🤝 成交回訪', title: `${oppText(r, 'referral')}，滿 3 個月還沒回訪：問用得順不順、請他介紹同業或上下游` }) : '',
      ...(() => { if (!selfAdded(r) || r.parentHint) return []; bossListedWarm(); const bl = bossListedOf(r.taxId); return bl ? [el('span', { className: 'badge badge-foreign badge-boss-listed', textContent: bl.text, title: bl.title })] : []; })(),
      r.parentHint ? el('span', { className: 'badge badge-foreign', textContent: parentHintLabel(r.parentHint), title: `董監事代表的公司：${r.parentHint.name || ''}（商工登記）。只是提醒，要不要打你決定` }) : '',
      r.foreignCorps.length ? el('span', { className: 'badge badge-foreign', textContent: r.havenCorps.length ? '🌏 境外控股' : '🌏 外國法人股東', title: `董監事裡的法人：${r.foreignCorps.join('、')}（商工登記）` }) : '',
      r.remindAt ? el('span', { className: `badge badge-remind ${r.remindAt <= Date.now() ? 'is-due' : ''}`, textContent: `⏰ ${whenLabel(r.remindAt)} 回撥` }) : '',
      r.pinDate ? el('span', { className: 'badge badge-pin', textContent: `📌 固定 ${dateLabel(r.nextDate).slice(5)}`, title: '這天一定要打：重排、挪日、移到下週都不會動到' }) : '',
      r.cold ? el('span', { className: 'badge badge-cold', textContent: `❄ 冷名單`, title: `連續未接 ${COLD_AFTER} 次以上，${dateLabel(r.cold)} 自動移出每日名單；打通一次就解除` }) : '',
      r.visitKind === 'yes' ? el('span', { className: 'badge badge-visited', textContent: '已拜訪' }) : '',
      r.intel && r.intel.expansion ? el('span', { className: 'badge badge-intel', textContent: '🌐 網路有擴張訊號', title: r.intel.summary }) : '',
      r.hiring && r.hiring.count ? el('span', { className: 'badge badge-opp badge-hiring', textContent: `104 徵才 ${r.hiring.count} 件${r.hiring.fin ? '・財務主管' : ''}${r.hiring.ai ? '・AI 人才' : ''}`, title: `104 上目前有 ${r.hiring.count} 個職缺${r.hiring.fin ? `，含${r.hiring.fin}` : ''}（${dateLabel(new Date(r.hiring.at).toISOString().slice(0, 10))} 查）` }) : '',
      r.groupSize > 1 ? el('span', { className: 'badge badge-group', textContent: `同老闆 ${r.groupSize} 家` }) : '',
    ].filter(Boolean);
    if (tags.length) node.append(el('div', { className: 'card-tags' }, tags));

    const row = el('div', { className: 'card-due' });
    if (r.nextDate) row.append(el('span', { className: `card-next${bucket === 'overdue' ? ' is-overdue' : ''}` }, [icon('cal'), document.createTextNode(`下次 ${dateLabel(r.nextDate)}${bucket === 'overdue' ? `（逾期 ${-dayDiff(r.nextDate)} 天）` : ''}`)]));
    else row.append(el('span', { className: 'card-next muted' }, [icon('cal'), document.createTextNode('未排定')]));
    // 版本 703：下次聯絡日後面接一行小字「上次聯絡幾天前」（沒聯絡過的不寫；不加圖示、不佔新的一塊）
    if (r.lastDate) {
      const ago = -dayDiff(r.lastDate);
      if (ago >= 0) row.firstChild.append(el('small', { className: 'card-ago', textContent: ago === 0 ? '今天聯絡過' : ago === 1 ? '昨天聯絡' : `${ago} 天前聯絡`, title: `上次聯絡 ${dateLabel(r.lastDate)}` }));
    }
    if (r.phones.length) telLinks(r, 1).forEach((a) => row.append(a));
    node.append(row);

    /*
     * 卡片上那一句要是「最新的談話內容」，不管它是檔案帶進來的還是在網站上記的。
     * 兩邊各取最新的一則比日期，同一天算網站上記的比較新（它是匯入之後才寫的）。只顯示一行。
     */
    const fromFile = (r.timeline || [])[0];
    const mine = notesBundle(r).logs[0];
    let latest = fromFile;
    if (mine && (!fromFile || !fromFile.date || (mine.date || '') >= fromFile.date)) {
      latest = { text: mine.text || `（${window.Normalize.outcomeLabel(mine.outcome)}）` };
    }
    if (latest) node.append(el('p', { className: 'card-notes', textContent: latest.text }));
    node.onclick = () => openDetail(r.id);
    node.onkeydown = (e) => { if (e.key === 'Enter') openDetail(r.id); };
    return node;
  }

  let listKey = '';

  function renderList() {
    // 條件沒變就不用重建幾百個節點（例如從統計切回來時）。
    // 篩選條件用走訪的方式組 key，以後新增篩選才不會忘了加進來而讓畫面不更新。
    const filterKey = Object.entries(state.filters)
      .map(([name, value]) => `${name}:${value instanceof Set ? [...value].sort().join(',') : value}`)
      .join('|');
    // chattelVersion 也算進去：動保清冊是開站後才載好的，載好了卡片要重畫才標得出「跟誰借錢、什麼時候到期」
    const key = [dataVersion, chattelVersion, state.tab, state.search, state.sort,
      state.limit, state.hideBlocked, state.hideDealing, filterKey, state.news ? `${state.news.key}:${state.news.ids.size}` : ''].join('|');
    if (listKey === key) return;
    listKey = key;

    const list = visibleRecords();
    const host = $('#cards');
    host.textContent = '';
    list.slice(0, state.limit).forEach((r) => host.append(card(r)));

    const searching = searchTerms().length > 0;
    $('#listSummary').textContent = `顯示 ${Math.min(state.limit, list.length)} / ${list.length} 筆${searching ? '（搜尋全部名單，沒套篩選）' : state.news ? '（新聞相關，其他篩選先不算）' : ''}`;
    renderNewsBar();
    $('#btnMore').hidden = list.length <= state.limit;
    const empty = $('#emptyState');
    if (list.length) {
      empty.hidden = true;
    } else {
      empty.hidden = false;
      empty.textContent = '';
      if (!state.records.length) {
        empty.append(
          el('strong', { textContent: '還沒有名單' }),
          el('p', { textContent: '按右上角「匯入 PDF」，選擇雲端硬碟裡的電話推廣名單 PDF。' })
        );
      } else {
        if (searching) empty.append(
          el('strong', { textContent: '名單裡找不到這幾個字' }),
          el('p', { textContent: '已經找過全部名單（沒套篩選）。還沒加進名單的公司，到「名單池」分頁找。' })
        );
        else empty.append(
          el('strong', { textContent: '沒有符合條件的客戶' }),
          el('p', { textContent: '試著放寬篩選條件或清除搜尋。' })
        );
      }
    }
  }

  /*
   * 新聞相關公司（版本 683）。主力名單這邊：每一家用統編對稅籍行業、出進口名冊、公開名單上的動靜（pubEventsOf）、可談外幣、縣市補助、
   * 工程款訴訟（用公司名對，跟卡片上的籤同一套），算出對得上哪些新聞主題。各份資料要先載好（newsRelReady）。
   */
  const newsRelReady = () => Promise.all([exclusionReady(), window.ensureSourcesLoaded ? window.ensureSourcesLoaded().catch(() => null) : null]);
  function newsTopicsOfView(v) {
    const tax = String(v.taxId || '').replace(/\D/g, '');
    const sigs = [];
    let code = ''; let trader = false;
    try {
      if (window.Lawsuit) sigs.push(...window.Lawsuit.labelsOf(v.company));
      if (tax.length === 8) {
        code = window.TaxInd ? window.TaxInd.codeOf(tax) : '';
        trader = !!(window.Trade && window.Trade.factsOf && window.Trade.factsOf(tax));
        pubEventsOf(tax).forEach((e) => sigs.push(e.label));
        if (v.bought) sigs.push('剛買廠房');
        if (window.Fx) sigs.push(...window.Fx.labelsOf(tax));
        if (window.OpenFun) sigs.push(...window.OpenFun.labelsOf(tax));
      }
    } catch (e) { console.error('新聞相關公司', e); }
    return newsTopicsOf({ code, trader, builder: builderTax(tax), sigs });
  }
  /** 主力名單裡跟某個新聞主題相關的那幾家（禁止推廣、同老闆被禁的、藏著的中租往來不算——跟點進去看到的一樣） */
  function newsMainIds(key) {
    const ids = new Set();
    allViews().forEach((v) => {
      if (state.hideBlocked && (v.blocked || v.groupBlocked)) return;
      if (state.hideDealing && v.dealingKind === 'active') return;
      if (newsTopicsOfView(v).includes(key)) ids.add(v.id);
    });
    return ids;
  }
  function renderNewsBar() {
    const bar = $('#newsBar');
    if (!bar) return;
    bar.hidden = !state.news;
    bar.textContent = '';
    if (!state.news) return;
    const off = el('button', { className: 'btn btn-tiny news-bar-off', type: 'button', textContent: '✕ 看回全部', onclick: () => { state.news = null; render(); } });
    const back = el('button', { className: 'btn btn-tiny news-bar-back', type: 'button', textContent: '← 回新聞', onclick: () => switchTab('news') });
    bar.append(el('span', { className: 'news-bar-text' }, [el('b', { textContent: `📰 新聞「${state.news.name}」相關的 ${state.news.ids.size} 家` }), document.createTextNode(`　${state.news.what}`)]), back, off);
  }
  /** 新聞分頁每個主題要的東西（news.js 畫）：沒有對法的主題回 null */
  function newsRelOf(key, name) {
    const what = NEWS_REL[key];
    if (!what) return null;
    return {
      what,
      main: () => newsRelReady().then(() => newsMainIds(key).size),
      pool: () => newsRelReady().then(() => (window.Mix && window.Mix.newsCount ? window.Mix.newsCount(key) : 0)),
      goMain: () => {
        state.news = { key, name, what, ids: newsMainIds(key) }; state.search = '';
        switchTab('all', { keepNews: true });
        // 那一條在三格海報、今天要打的下面：直接捲到它（扣掉黏在上面的頁首與分頁列），不用自己往下找
        const bar = $('#newsBar'); const tabs = $('#tabs');
        if (bar) window.scrollTo(0, Math.max(0, bar.getBoundingClientRect().top + window.scrollY - (tabs ? Math.max(0, tabs.getBoundingClientRect().bottom) : 0) - 10));
      },
      goPool: () => { if (window.Mix && window.Mix.openNews) window.Mix.openNews(key, name, what); switchTab('mix', { keepNews: true }); window.scrollTo(0, 0); },
    };
  }

  /* ---------------- 誰比較值得打：給「每天打得完幾家」排順序用 ---------------- */

  // 「今日推薦」分頁拿掉了（使用者：「今日推薦的頁面請移除，我用不到」），
  // 打分的規則留著，因為重排每天的名單時同一天的要靠它決定誰排前面。

  /*
   * 這一段做的事就是一個企金業務每天早上翻名單在做的事：誰剛增資、誰換了老闆、
   * 誰上次說有機會、誰太久沒聯絡、誰的規模剛好可以做——挑出來、講清楚為什麼。
   *
   * 用規則加分，不用任何模型：
   *   - 每一分都講得出理由，卡片上就寫「增資 9/10 ＋ 製造業 ＋ 有機會」，業務看一眼就能
   *     判斷同不同意；模型給的分數解釋不了，錯了也不知道錯在哪。
   *   - 全部在瀏覽器裡算，名單不用離開這台裝置——這是這個網站從第一天就守的規矩。
   *   - 名單只有幾百到幾千筆，每次開網站重算一次都不到一秒，所以「每天自動」就是
   *     每天打開就重算（allViews 本來就依日期快取）。
   *
   * 分數只用來排序，不存起來；規則要改直接改這裡。
   */
  // 靜態屬性（資本額區間、知道 KEYMAN）照樣算分，只是理由裡標成 quiet；以前卡片上不顯示這些
  const PICK_QUIET = false;

  function scorePick(r) {
    const today = todayISO();
    const now = Date.now();
    const ago = (iso) => (iso ? -dayDiff(iso) : null);   // 幾天前；未來是負的
    const mine = state.userStates.get(r.id);
    // 出局的：禁止推廣、自己標了無機會、按過略過還沒到期、已經設了回撥提醒（那是排好的事，不用再推）
    if (offLimits(r)) return null;
    if (r.chance === 'no') return null;
    if (mine && mine.pickSkipUntil && mine.pickSkipUntil > today) return null;
    if (r.remindAt && r.remindAt > now) return null;

    let score = 0;
    const why = [];
    const add = (n, text, show = true) => { score += n; if (text) why.push({ n, text, show }); };

    // 登記動態：這是「錢正在動」的訊號，最重
    {
      const up = r.regKindDate && r.regKindDate.capitalUp;
      const upAgo = ago(up);
      if (upAgo !== null && upAgo <= 120) add(40, `增資（${dateLabel(up)}）`);
      else if (upAgo !== null && upAgo <= 365) add(20, `${Math.round(upAgo / 30)} 個月前增資`);
      const down = ago(r.regKindDate && r.regKindDate.capitalDown);
      if (down !== null && down <= 365) add(-15, '剛減資');
      const owner = ago(r.regKindDate && r.regKindDate.owner);
      if (owner !== null && owner <= 120) add(12, '負責人剛換');
      const moved = ago(r.regKindDate && r.regKindDate.address);
      if (moved !== null && moved <= 120) add(8, '剛變更登記地址');
      // 從清冊匯進來的：案由寫在訪談內容的背景裡，還沒查過商工登記也認得出
      const m = String(r.notesRaw || '').match(/(\d{3})年(\d{1,2})月變更登記：([^。\n]*)/);
      if (m && !up) {
        const reason = m[3];
        if (/增資|發行新股/.test(reason)) add(35, `${m[1]}/${m[2]} 清冊：${/發行新股/.test(reason) ? '發行新股' : '增資'}`);
        else if (/減資/.test(reason)) add(-15, '清冊：減資');
        else if (/負責人|改推董事|改選董事/.test(reason)) add(8, '清冊：換董事／負責人');
      }
    }
    // 業務自己的判斷，跟登記一樣重
    if (r.chance === 'yes') add(30, '你標了有機會');
    // 往來：在往來的談加碼與續約，結束過的是回頭客
    if (r.dealingKind === 'active') add(8, '中租往來中，可談加碼／續約', PICK_QUIET);
    else if (r.dealing && r.dealing.ended) add(12, '以前往來過，回頭客', PICK_QUIET);
    /*
     * 成長快：兩年內增資不只一次。
     * 成交多半是營運週轉金跟投資額度、買設備的少，所以不看有沒有設備標的
     * （原本製造／營造 +12、投資控股 −25，拿掉了），改看公司是不是在長大。
     */
    // 投資／控股類：使用者說「給我我也找不到他的電話，等於沒用」
    if (window.Normalize.guessIndustry(r.company || '').industry === '投資控股') add(-25, '投資／控股類，通常找不到電話', PICK_QUIET);
    {
      const ups = (r.regChanges || []).filter((c) => (c.kinds || []).includes('capitalUp') && (ago(c.date) ?? Infinity) <= 730).length;
      if (ups >= 2) add(15, `兩年內增資 ${ups} 次，成長快`);
    }
    // 規模：額度要落在做得到的區間
    {
      const cap = Number(String(r.capital || '').replace(/\D/g, '')) || 0;   // 仟元
      if (cap >= 5000 && cap <= 60000) add(10, '資本額 5,000～60,000 仟', PICK_QUIET);
      else if (cap > 100000) add(-20, '大企部範疇', PICK_QUIET);
      else if (cap > 0 && cap < 1000) add(-15, '資本額不到 1,000 仟', PICK_QUIET);
    }
    // 聯絡狀態：沒打過的、談過沒排下次的、到期逾期的、太久沒聯絡的
    if (r.referredBy && r.outcome === 'new') add(40, `${r.referredBy.company}介紹的`);   // 版本 496：有人背書的先打
    if (r.outcome === 'new') add(8, '還沒打過');
    else if (r.outcome === 'contacted' && !r.nextDate) add(6, '談過但沒排下次');
    if (r.bucket === 'overdue') add(15, `逾期 ${-dayDiff(r.nextDate)} 天`);
    else if (r.bucket === 'today') add(15, '今天到期');
    {
      const last = ago(r.lastDate);
      if (last !== null && last >= 90 && r.outcome !== 'new') add(8, `${Math.round(last / 30)} 個月沒聯絡`);
    }
    if (r.visitKind === 'no' && r.chance === 'yes') add(8, '有機會但還沒拜訪', PICK_QUIET);
    if (r.chattelNext && r.chattelNext.days <= 92) add(15, `同業動保契約 ${r.chattelNext.days} 天內到期`);
    if (r.keyman && r.keymanFrom && r.keymanFrom !== 'owner') add(5, '知道 KEYMAN', PICK_QUIET);
    if (r.groupSize > 1) add(4, `同老闆 ${r.groupSize} 家`, PICK_QUIET);
    // 打不到、不能做的往後排
    if (!r.phones || !r.phones.length) add(-25, '沒有電話');
    if (r.territory === '範圍外') add(-30, '範圍外，要走協銷');
    return { score, why };
  }

  /*
   * 新名單成效（來源漏斗）。
   *
   * 使用者：「把名單成效算出來，讓挑選規則用數據調」。每日新名單與三個分頁加進來的，依來源（動產擔保、登記清冊、
   * 商行／企業社）算：幾家、打過幾家、接通幾家、有機會幾家、禁止推廣幾家；每日新名單再依「符合：…」的優先條件拆，
   * 看哪一條真的比較打得出東西。來源從檔名看，每日新名單的看訪談內容開頭（動保：／新公司清冊／商行／企業社）。
   * 成案系統裡沒有，「有機會」當代理指標。
   */
  const FUNNEL_ORIGINS = ['動產擔保', '登記清冊', '商行／企業社', '出進口廠商', '剛開始請人', '剛開電子發票', '新設工廠', '產業名單', '政府標案得標', '104 徵才中'];
  function freshOrigin(v) {
    const src = String(v.source || '');
    if (/^動產擔保名單/.test(src)) return '動產擔保';
    if (/^登記清冊/.test(src)) return '登記清冊';
    if (/^商行企業社/.test(src)) return '商行／企業社';
    if (/^出進口廠商/.test(src)) return '出進口廠商';
    if (/^剛開始請人/.test(src)) return '剛開始請人';
    if (/^剛開電子發票/.test(src)) return '剛開電子發票';
    if (/^新設工廠/.test(src)) return '新設工廠';
    if (/^產業名單/.test(src)) return '產業名單';
    if (/^政府標案得標/.test(src)) return '政府標案得標';
    if (/^104徵才中/.test(src)) return '104 徵才中';   // 版本 420：合併頁加入的 104 池子（檔名 104徵才中-日期-N家）
    if (!/^每日新名單/.test(src)) return '';
    const n = String(v.notesRaw || '');
    if (/^動保：/.test(n)) return '動產擔保';
    if (/^新公司清冊/.test(n)) return '登記清冊';
    if (/^商行／企業社/.test(n)) return '商行／企業社';
    if (/^出進口廠商登記/.test(n)) return '出進口廠商';
    if (/^健保新投保/.test(n)) return '剛開始請人';
    if (/^電子發票 /.test(n)) return '剛開電子發票';
    if (/^工廠登記 /.test(n)) return '新設工廠';
    if (/^產業名單：/.test(n)) return '產業名單';
    if (/^政府標案得標 /.test(n)) return '政府標案得標';
    if (/^104 徵才中/.test(n)) return '104 徵才中';   // 版本 420：每日新名單從 104 池子挑的，備註開頭「104 徵才中：N 件」
    return '';
  }
  /*
   * 訊號的統計名稱：「利率不敏感（跟和潤借）」這種括號裡是細節，統計歸在同一條；
   * 例外（版本 493；使用者 12/06 要每月覆盤看得出「目標行業」三類各自有沒有效）：「目標行業（工程／貿易／AI 硬體）」括號是分類，留著分開算。
   */
  /*
   * 金額改成仟元（版本 530）以前寫進備註的訊號是「萬」：舊的換成新的名稱，統計才不會一條拆成兩條。
   */
  const LEGACY_SIG = {
    '資本額 300～6,000 萬': '資本額 3,000～60,000 仟',
    '資本額 500 萬以上＋成立 5 年內': '資本額 5,000 仟以上＋成立 5 年內',
    '資本額 500 萬以上＋成立 5 年以上': '資本額 5,000 仟以上＋成立 5 年以上',
    '資本額 200 萬以上＋成立 5 年內': '資本額 2,000 仟以上＋成立 5 年內',
    '資本額 500 萬以上＋成立年不明': '資本額 5,000 仟以上＋成立年不明',
    '500 萬以上': '5,000 仟以上',
    '資本額 500 萬～6,000 萬': '資本額 5,000～60,000 仟',
    '資本額不到 100 萬': '資本額不到 1,000 仟',
  };
  const sigName = (x) => { const t = String(x || '').trim(); if (/^目標行業（[^（）]+）$/.test(t)) return t; const s = t.replace(/（[\s\S]*）$/, ''); return LEGACY_SIG[s] || s; };
  window.sigName = sigName;   // 測試用
  function funnelStats(views) {
    // 約到拜訪（版本 412；使用者：「新名單跟既有的主力名單約訪率有差嗎」）：這家有任何一則勾了約到拜訪的紀錄就算
    const met = new Set(state.logs.filter(isVisitLog).map((l) => l.recordId));
    // won（版本 479）：詳細頁填了成交日的；以前「成案系統裡沒有」只能拿「有機會」當代理指標
    const blank = () => ({ n: 0, called: 0, reached: 0, chance: 0, blocked: 0, meetings: 0, won: 0 });
    const byOrigin = new Map(FUNNEL_ORIGINS.map((k) => [k, blank()]));
    const byRule = new Map();   // 「動產擔保｜成立 5 年內」→ 統計
    const bySignal = new Map();   // 「本期增資」→ 統計（不分來源）
    const bySigCount = new Map(['3 個以上', '2 個', '1 個', '沒有（補位）'].map((k) => [k, blank()]));
    const add = (t, v) => {
      t.n += 1;
      const called = v.blocked || (v.outcome && v.outcome !== 'new');
      if (called) t.called += 1;
      if (v.outcome === 'contacted') t.reached += 1;
      if (v.chance === 'yes') t.chance += 1;
      if (v.blocked) t.blocked += 1;
      if (met.has(v.id)) t.meetings += 1;
      if (v.dealWon) t.won += 1;
    };
    views.forEach((v) => {
      const o = freshOrigin(v);
      if (!o) return;
      add(byOrigin.get(o), v);
      const m = String(v.notesRaw || '').match(/每日新名單，符合：([^；\n]+)/);
      // 「利率不敏感（跟和潤借）」這種括號裡是細節，統計歸在同一條
      if (m) m[1].split('、').map(sigName).filter(Boolean).forEach((rule) => {
        const k = `${o}｜${rule}`;
        if (!byRule.has(k)) byRule.set(k, blank());
        add(byRule.get(k), v);
      });
      /*
       * 訊號成效（使用者：「都做」）：五頁揉在一起之後，同一個訊號（增資、跟同業借、剛開始請人…）不分來源一起算；
       * 再看「同時有幾個訊號」——兩個以上的是不是真的比較打得出東西，挑名單的加總算分才有根據。
       */
      if (/每日新名單，/.test(String(v.notesRaw || ''))) {
        const sigs = m ? [...new Set(m[1].split('、').map(sigName).filter(Boolean))] : [];
        sigs.forEach((sg) => { if (!bySignal.has(sg)) bySignal.set(sg, blank()); add(bySignal.get(sg), v); });
        const c = sigs.length >= 3 ? '3 個以上' : sigs.length === 2 ? '2 個' : sigs.length === 1 ? '1 個' : '沒有（補位）';
        add(bySigCount.get(c), v);
      }
    });
    return { byOrigin, byRule, bySignal, bySigCount };
  }
  window.funnelStats = (views) => { const f = funnelStats(views || allViews()); return { byOrigin: Object.fromEntries(f.byOrigin), byRule: Object.fromEntries(f.byRule), bySignal: Object.fromEntries(f.bySignal), bySigCount: Object.fromEntries(f.bySigCount) }; };   // 測試用
  let rulesRendered = false;

  /** 規則頁不依賴名單資料，建一次就好。 */
  function buildRules() {
    if (rulesRendered) return;
    window.Rules.render($('#paneRules'));
    rulesRendered = true;
  }

  /**
   * 規則頁有三組表單與多張表格，第一次建構要花掉幾百毫秒。
   * 趁使用者還在看名單的空檔先做好，點過去的時候就不會等。
   */
  function prebuildRules() {
    const run = () => { try { buildRules(); } catch (err) { console.error(err); } };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 800);
  }

  function render() {
    const total = state.records.length;
    $('#countAll').textContent = String(total);
    const sources = new Set(state.records.map((r) => r.source));
    $('#brandSub').textContent = total
      ? `${total} 筆客戶 · ${sources.size} 份名單`
      : '尚未匯入名單';

    const tab = state.tab;
    $('#paneList').hidden = tab !== 'all';
    $('#paneCal').hidden = tab !== 'cal';
    $('#paneRules').hidden = tab !== 'rules';
    $('#paneLeads').hidden = tab !== 'leads';
    $('#paneChattel').hidden = tab !== 'chattel';
    $('#paneListed').hidden = tab !== 'listed';
    $('#paneBiz').hidden = tab !== 'biz';
    $('#paneTrade').hidden = tab !== 'trade';
    $('#paneNhi').hidden = tab !== 'nhi';
    $('#paneFactory').hidden = tab !== 'factory';
    $('#paneIndustry').hidden = tab !== 'industry';
    $('#panePcc').hidden = tab !== 'pcc';
    $('#paneMix').hidden = tab !== 'mix';
    { const pn = $('#paneNews'); if (pn) pn.hidden = tab !== 'news'; }   // 版本 649：新聞分頁
    // 只有重點推廣名單用左側篩選；規則、行事曆、找名單各頁（有自己的一組）讓內容佔滿整個寬度
    const wide = tab !== 'all';
    document.querySelector('.layout').classList.toggle('is-wide', wide);
    $('#filters').hidden = wide;
    $('#btnFilters').hidden = wide;
    if (wide) { $('#filters').classList.remove('is-open'); document.querySelector('.layout').classList.remove('filters-open'); $('#filtersBackdrop').hidden = true; $('#btnFilters').setAttribute('aria-expanded', 'false'); }
    renderFilters();
    // 行事曆分頁名字後面帶今天還沒做的家數，不用進去就知道今天排了幾家
    { const n = state.records.length ? calTodayCount() : 0; const pill = $('#countCal'); if (pill) { pill.textContent = n ? String(n) : ''; pill.hidden = !n; } }
    if (tab === 'cal') {
      renderCal();
    } else if (tab === 'rules') {
      buildRules();
    } else if (tab === 'leads') {
      // 新公司分頁自己管自己（leads.js）：第一次切過去才抓清冊
      if (window.Leads) window.Leads.show();
    } else if (tab === 'chattel') {
      // 動產擔保名單分頁自己管自己（chattel.js）：第一次切過去才抓清冊，之後每次切過來重比對名單
      if (window.Chattel) window.Chattel.show();
    } else if (tab === 'listed') {
      if (window.Listed) window.Listed.show();
    } else if (tab === 'biz') {
      if (window.Biz) window.Biz.show();
    } else if (tab === 'trade') {
      if (window.Trade) window.Trade.show();
    } else if (tab === 'nhi') {
      if (window.Nhi) window.Nhi.show();
    } else if (tab === 'factory') {
      if (window.Factory) window.Factory.show();
    } else if (tab === 'industry') {
      if (window.Industry) window.Industry.show();
    } else if (tab === 'pcc') {
      if (window.Pcc) window.Pcc.show();
    } else if (tab === 'mix') {
      if (window.Mix) window.Mix.show();
    } else if (tab === 'news') {
      // 版本 649：每天的生意新聞（news.js）。名單上的公司名只在這台裝置比對標題，不送出去
      if (window.News) window.News.show({ names: () => allViews().map((v) => ({ id: v.id, company: v.company, aliases: v.aliases })), open: (id) => openDetail(id), rel: newsRelOf });
    } else { renderList(); renderRemindBar(); }
  }


  /* ---------------- 行事曆 ---------------- */
  /*
   * 行事曆（使用者：「能在我的電推系統內內建一個行事曆嗎 … 我這樣才能看到我哪天要拜訪誰」）：
   * 整月一格一天，只列要去拜訪的（使用者：「只在行事曆上顯示要拜訪的客戶，電話那些都不需要」）——
   * 通話紀錄勾了「🚗 約到拜訪」、約的那天就是下次聯絡日的；過去的日子列去過的（✓）。
   * 點一天，下面列那天的行程：同區排一起（有抵達時間的照時間），每家帶出發／抵達、電話、導航、記錄、刪除
   * （刪除＝取消那則紀錄的約到拜訪，紀錄留著）。日期還是在詳細頁改，行事曆只是把現有的約定攤開來看，不另存一套。
   * 週末與國定假日用現有的行事曆資料灰掉；「複製這週」把一週拜訪變成文字貼 LINE。
   * 分頁放在最上面那排（每天都會開，不該藏在選單裡），名字後面帶今天還沒去的家數。
   */
  const cal = { month: '', sel: '' };
  const calYm = (iso) => String(iso || '').slice(0, 7);   // yyyy-mm（既有的 monthOf 回的是整個月的頭尾）
  const calMd = (iso) => String(iso || '').slice(5).replace('-', '/');
  const calIcon = (x) => (x && x.kind === 'stood' ? '🐦' : x && x.kind === 'errand' ? (x.card ? '🪪' : '📋') : '🚗');   // 版本 597：庶務處理用 📋；版本 599：留名片／收件用 🪪
  /*
   * 版本 600（使用者 2026/12/21「更有電影感」「我要所有東西都是」，五項之五）：行事曆上庶務處理是文件夾、留名片／收件是一張名片的小圖，
   * 一眼就跟 🚗 拜訪分開；第一次畫出來時彈一下（CSS 只跑一次）。字還是 🚗／📋／🪪（複製、讀螢幕、舊測試都一樣），畫面換成小圖。
   * 留名片：版本 599 起記成 errandType 'card'（x.card）；更早的庶務紀錄裡寫了「名片」的也算。
   */
  const calIconEl = (x) => {
    if (x && x.kind === 'stood') return el('span', { className: 'cal-ico is-stood', title: '放鳥：人到了，老闆不在或沒出現', textContent: '🐦' });
    if (!x || x.kind !== 'errand') return el('span', { className: 'cal-ico is-visit', textContent: '🚗' });
    const card = !!x.card || /名片/.test(String((x.log && x.log.text) || x.note || ''));
    return el('span', { className: `cal-ico ${card ? 'is-card' : 'is-folder'}`, title: card ? '留名片／收件' : '庶務處理', textContent: calIcon(x) });
  };
  // 🚗 只認通話紀錄勾了「約到拜訪」（meeting）、而且約的那天（meetingDate）就是現在的下次聯絡日；不看字面、
  // 也不看以前拜訪表單的「下一步」（使用者：「行事曆只有我勾選要拜訪才是約到拜訪」）。
  // 日期要對：以前勾的「約到見面」記號留在舊紀錄上，下次聯絡日後來改了還被當成要去（使用者：「範例我沒有勾，為什麼他會在拜訪這」）
  let calCache = { key: '', map: null };
  /**
   * 哪天要去拜訪誰：Map(yyyy-mm-dd → [{ v, log, done, time, depart, arrive, note }])，排好序。只有拜訪，不列電話
   * （使用者：「只在行事曆上顯示要拜訪的客戶，電話那些都不需要」）。
   * 來源是通話紀錄勾了「約到拜訪」的那則（meeting、meetingDate）：
   *   - 約的那天還沒到（含今天）：只看這家最近一則勾過的，而且約的那天要是現在的下次聯絡日（日期改了沒再勾就不算）；
   *     那天已經記了紀錄（去過回來記了）或按過「完成」就算去過了（✓），這時下次聯絡日改到別天也照樣列成去過。
   *   - 約的那天過了：列成去過的（✓），當工作日誌看。
   */
  function calEvents() {
    const key = `${dataVersion}|${todayISO()}|${chattelVersion}`;
    if (calCache.key === key && calCache.map) return calCache.map;
    const map = new Map();
    const push = (iso, item) => { if (!iso) return; if (!map.has(iso)) map.set(iso, []); map.get(iso).push(item); };
    const byId = new Map();
    allViews().filter((v) => !v.blocked).forEach((v) => byId.set(v.id, v));
    const today = todayISO();
    // 哪家哪天記過紀錄 → 那些紀錄（版本 335）：約的那天要「約了之後」才記的紀錄才算去過回來記的；
    // 當天上午約到、下午才要去，約的那通本身就是當天的紀錄，不能算去過（使用者：「拜訪時間還沒到怎麼就劃掉了」）
    const logsOn = new Map();
    state.logs.forEach((l) => { const k = `${l.recordId}|${l.date}`; if (!logsOn.has(k)) logsOn.set(k, []); logsOn.get(k).push(l); });
    const loggedAfter = (k, l) => (logsOn.get(k) || []).some((o) => o.logId !== l.logId && (o.createdAt || 0) >= (l.createdAt || 0));
    const groupIds = new Map();   // 同老闆連結的一組 → 每一家的 id（關企那家記的也算去過，版本 397）
    byId.forEach((v) => { if (!v.group) return; if (!groupIds.has(v.group)) groupIds.set(v.group, []); groupIds.get(v.group).push(v.id); });
    const lastMeet = new Map();   // 每家最近一則勾過約到拜訪的
    state.logs.forEach((l) => { if (l.meeting && l.meetingDate) { const cur = lastMeet.get(l.recordId); if (!cur || (l.createdAt || 0) > (cur.createdAt || 0)) lastMeet.set(l.recordId, l); } });
    const seen = new Set();
    // 新的先看：同一家同一天約了好幾次（改過時間），列最後約的那次（版本 400：去過的不再只列最近一則，同一天要挑對那則）
    [...state.logs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).forEach((l) => {
      if (!l.meeting || !l.meetingDate) return;
      const v = byId.get(l.recordId);
      if (!v) return;
      const k = `${l.recordId}|${l.meetingDate}`;
      if (seen.has(k)) return;
      const past = l.meetingDate < today;
      const went = loggedAfter(k, l) || visitWent(l, v.group ? (groupIds.get(v.group) || [v.id]) : [v.id]) || (l.meetingDate === today && v.dueDoneOn === today);
      /*
       * 去過了的照樣列（版本 400）：以前只要不是這家最近一則約的就不列，可是今天去完、在紀錄裡又約了下一次，
       * 今天這次就變成「不是最近的」而從行事曆消失（使用者 10/29：「我今天有拜訪禾正，下周一還是要再拜訪一次，
       * 但為甚麼我填寫完今天的紀錄後並且約好下周一的拜訪日期後今天的行事曆又跑掉了」）。
       * 還沒去的才要求「最近一則、約的那天＝下次聯絡日」（改期、取消的舊約不列）。
       */
      const stood = isStoodLog(l) && l.meetingDate <= today;   // 標了放鳥：那天結束了，之後改約也留著
      if (!past && !went && !stood && (lastMeet.get(l.recordId) !== l || v.nextDate !== l.meetingDate)) return;
      seen.add(k);
      const done = past || went || stood;
      const noteText = String(l.text || '').replace(/\s+/g, ' ').trim();
      push(l.meetingDate, { v, log: l, kind: l.errand ? 'errand' : stood ? 'stood' : 'visit', card: isCardLog(l), done, time: l.meetingArrive || l.meetingDepart || '', depart: l.meetingDepartAuto && l.meetingArrive && !done ? '' : l.meetingDepart || '', arrive: l.meetingArrive || '', ...tripSpot(v, l), note: noteText ? `${calMd(l.date || '')} 約的：${noteText.slice(0, 40)}` : '' });
    });
    // 一天裡：還沒去的在前，有抵達時間的照時間、再照區、路、門牌排；去過的在後
    const road = (v) => roadOf(v.addressActual || v.address);
    map.forEach((list) => list.sort((a, b) => Number(a.done) - Number(b.done)
      || (a.time || '99').localeCompare(b.time || '99')
      || (a.at.district || '').localeCompare(b.at.district || '', 'zh-Hant') || road(a.at).localeCompare(road(b.at), 'zh-Hant')
      || (a.at.addressActual || a.at.address || '').localeCompare(b.at.addressActual || b.at.address || '', 'zh-Hant', { numeric: true })
      || a.v.company.localeCompare(b.v.company, 'zh-Hant')));
    calCache = { key, map };
    return map;
  }
  /*
   * 約在哪裡（版本 740；使用者 2026/12/29 對「日曆地點和出發時間照約的地方算」回「好」）。
   * 紀錄寫了約在公司以外的地方（where.js 讀），行事曆的地點、導航、車程、順路都照那裡；他自己改過的（meetingPlaceBy: 'me'，清空＝公司）優先。
   * 讀到的不另外存，紀錄改了就跟著變。at＝把地址換成約的地方的這家，跟地點有關的都用它；跟公司有關的（同一棟、詳細頁）照舊用 v。
   */
  const spotKey = (s) => String(s || '').replace(/台/g, '臺').replace(/\s+/g, '').replace(/^.*?(?:[縣市].{1,3}?[區鄉鎮市]|[區鄉鎮])/, '').replace(/號.*$/, '號');
  function readSpot(text, v) {
    const got = window.Where ? window.Where.read(text) : null;
    if (!got) return null;
    const own = v ? visitAddr(v) : '';
    if (got.area ? v && got.district === (window.Normalize.parseAddress(own).district || v.district) : /號/.test(got.place) && spotKey(got.place) === spotKey(own)) return null;   // 就是公司那裡
    return got;
  }
  /** 地點文字 → { place, city, district }；看不出哪一區的 district 空白 */
  function spotOf(place) {
    const p = String(place || '').trim();
    if (!p) return null;
    const a = window.Normalize.parseAddress(p);
    const d = a.district ? a : (window.Where && window.Where.distOf(p)) || { city: '', district: '' };
    return { place: p, city: d.city, district: d.district };
  }
  /** 這則約的地方：{ place, city, district, say?, mine? }；公司就是 null */
  function placeOfLog(l, v) {
    if (!l) return null;
    if (l.meetingPlaceBy) { const s = spotOf(l.meetingPlace); return s ? { ...s, mine: true } : null; }
    return readSpot(l.text, v);
  }
  const spotView = (v, place) => (v && place ? { ...v, address: place.place, addressActual: place.place, ...(place.district ? { city: place.city, district: place.district } : {}) } : v);
  const tripSpot = (v, l) => { const place = placeOfLog(l, v); return { place, at: spotView(v, place) }; };
  window.tripSpotOf = (id, date) => { const x = (calEvents().get(date) || []).find((e) => e.v.id === id); return x ? { place: x.place, address: visitAddr(x.at) } : null; };   // 測試用

  /** 從行事曆拿掉：把那則紀錄的「約到拜訪」取消（紀錄本身留著），下次聯絡日不動 */
  async function cancelVisit(x) {
    const what = TRIP_KIND[tripKindOf(x.log)].label;
    if (!await askConfirm(`把「${x.v.company}」${calMd(x.log.meetingDate)} 的${what}從行事曆拿掉？通話紀錄留著，只是取消「${x.kind === 'visit' ? '約到拜訪' : what}」；下次聯絡日不變。`, { okText: '拿掉', danger: true })) return;
    try {
      await window.Store.updateLog(x.log.logId, { meeting: false, errand: false, errandType: '', noShow: false, meetingDate: '', meetingDepart: '', meetingArrive: '' }, x.log.uid);
      state.logs = await window.Store.allLogs();
    } catch (err) {
      console.error('取消約到拜訪失敗', err);
      toast(`拿不掉：${err && err.message ? err.message : err}`);
      return;
    }
    touch();
    toast(`已把「${x.v.company}」從行事曆拿掉`);
    render();
    scheduleSync();
  }
  /*
   * 一鍵切換拜訪／庶務（版本 598；使用者 2026/12/21 貼行事曆那天的行程列：「這邊有座庶務處理的按鈕」）：
   * 只改那則紀錄的 errand，日期、時間、下次聯絡日都不動。紀錄本身是不是通話（kind）不動。
   */
  /* 版本 599：多了「留名片／收件」，按鈕換成三選一的小下拉（拜訪／庶務處理／留名片），改哪個都不動日期、時間 */
  async function setTripKind(x, k) {
    if (!TRIP_KIND[k] || tripKindOf(x.log) === k) return;
    try {
      await window.Store.updateLog(x.log.logId, tripPatch(k), x.log.uid);
      state.logs = await window.Store.allLogs();
    } catch (err) {
      console.error('切換庶務處理失敗', err);
      toast(`改不了：${err && err.message ? err.message : err}`);
      return;
    }
    touch();
    toast(k === 'visit' ? `「${x.v.company}」改回拜訪，算進拜訪場數` : k === 'stood' ? `「${x.v.company}」標成放鳥，不算拜訪；下面可以再約一次` : `「${x.v.company}」改成${TRIP_KIND[k].label}，不算拜訪場數`);
    render();
    scheduleSync();
  }
  const errandBtn = (x) => {
    const cur = tripKindOf(x.log);
    const sel = el('select', { className: `cal-errand${cur !== 'visit' ? ' is-on' : ''}`, title: '這趟是什麼：只有坐下來談的拜訪算場數' });
    // 還沒到的那天不能標放鳥（去了才知道）
    (x.log.meetingDate > todayISO() ? TRIP_PLAN : Object.entries(TRIP_KIND)).forEach(([k, t]) => sel.append(el('option', { value: k, textContent: `${t.icon} ${t.label}` })));
    sel.value = cur;
    sel.onchange = () => setTripKind(x, sel.value);
    return sel;
  };
  const calTodayCount = () => (calEvents().get(todayISO()) || []).filter((x) => !x.done).length;   // 今天還沒去的拜訪
  function openCalendar(iso) {
    cal.sel = iso || todayISO();
    cal.month = calYm(cal.sel);
    closeOverlays();
    switchTab('cal');
  }
  window.openCalendar = openCalendar;   // 測試用

  /**
   * 直接在行事曆排拜訪／改期（使用者：「直接在行事曆排拜訪…不用先去詳細頁記一通電話」）。
   * 排：挑客戶（名稱／統編／負責人搜）、哪天、出發／抵達、一句備註 → 記一則勾了「約到拜訪」的通話紀錄
   * （跟在詳細頁勾的一模一樣：meeting、meetingDate、時間），下次聯絡日改成那天、結果改已聯絡。
   * 改期：改那則紀錄的約的那天與時間、下次聯絡日跟著改。兩條路都走現有的紀錄，行事曆不另存一套。
   */
  function scheduleVisit(iso, existing, preset) {
    const H = window.Holidays;
    const host = $('#editorBody');
    host.textContent = '';
    const x = existing || null;
    let picked = x ? x.v : preset || null;   // preset：放鳥那一列按「再約一次」，公司先選好
    // 版本 597：要去做什麼——拜訪（算場數）或庶務處理（收件、留名片、蓋章、送資料，不算拜訪）；改期時也能改
    // 版本 599：三種——拜訪、庶務處理、留名片／收件
    let trip = x ? tripKindOf(x.log) : 'visit';
    const isErr = () => trip !== 'visit';
    const icon = () => TRIP_KIND[trip].icon;
    const title = el('h2', {});
    const paintTitle = () => { title.textContent = x ? `改期：${x.v.company}` : `排${TRIP_KIND[trip].label}：${calMd(iso)}（${H ? H.weekLabel(iso) : ''}）`; };
    paintTitle();
    host.append(title);
    const chosen = el('p', { className: 'cal-chosen', hidden: !picked, textContent: picked ? `${icon()} ${picked.company}` : '' });
    const kindBtns = TRIP_PLAN.map(([k, t]) => {
      const b = el('button', { className: 'btn btn-tiny cal-kind', type: 'button', textContent: `${t.icon} ${t.label}` });
      b.dataset.trip = k;
      b.dataset.errand = String(k !== 'visit');
      b.onclick = () => { trip = k; paintKind(); };
      return b;
    });
    const kindHint = el('small', { className: 'muted' });
    const paintKind = () => {
      kindBtns.forEach((b) => b.classList.toggle('is-on', b.dataset.trip === trip));
      kindHint.textContent = TRIP_KIND[trip].hint;
      if (picked) chosen.textContent = `${icon()} ${picked.company}`;
      paintTitle();
      if (save) save.textContent = x ? '改好了' : isErr() ? `排進行事曆（${TRIP_KIND[trip].label}）` : '排進行事曆';
    };
    const search = el('input', { type: 'search', placeholder: '找客戶：公司名稱、統編、負責人', autocomplete: 'off' });
    const results = el('div', { className: 'cal-pick' });
    const drawResults = () => {
      results.textContent = '';
      const q = search.value.trim().toLowerCase();
      if (!q) return;
      const hits = allViews().filter((v) => !v.blocked && [v.company, v.taxId, v.owner, v.keyman].some((t) => String(t || '').toLowerCase().includes(q))).slice(0, 8);
      if (!hits.length) { results.append(el('p', { className: 'muted', textContent: '名單上沒有這家' })); return; }
      hits.forEach((v) => results.append(el('button', { className: 'cal-pick-row', type: 'button', onclick: () => { picked = v; chosen.textContent = `${icon()} ${v.company}`; chosen.hidden = false; results.textContent = ''; search.value = ''; schedLeg.refresh(); dateInput.focus(); } }, [
        el('b', { textContent: v.company }),
        el('span', { className: 'muted', textContent: [v.district, v.nextDate ? `下次 ${calMd(v.nextDate)}` : '', window.Normalize.outcomeLabel(v.outcome)].filter(Boolean).join('・') }),
      ])));
    };
    search.oninput = drawResults;
    const dateInput = el('input', { type: 'date', value: iso });
    const dateHint = el('small', { className: 'muted' });
    const hintDate = () => { const off = H && dateInput.value ? H.holidayName(dateInput.value) : ''; dateHint.textContent = dateInput.value ? `${dateLabel(dateInput.value)}（${H ? H.weekLabel(dateInput.value) : ''}）${off ? `，${off}` : ''}` : ''; };
    dateInput.onchange = () => { hintDate(); schedLeg.refresh(); }; hintDate();
    const depart = el('input', { type: 'time', value: x ? x.depart : '' });
    const arrive = el('input', { type: 'time', value: x ? x.arrive : '' });
    // 版本 740：約在哪裡——紀錄裡讀到的先填好，可以改；清空＝去公司
    const place0 = x && x.place ? x.place.place : '';
    const placeIn = el('input', { type: 'text', className: 'cal-place-in', value: place0, placeholder: '空白＝去公司', autocomplete: 'off', maxLength: 80 });
    const schedLeg = legHint(() => dateInput.value, () => spotView(picked, spotOf(placeIn.value)), depart, arrive);   // 版本 592：車程、建議出發
    const memo = x ? null : el('textarea', { rows: 2, placeholder: '一句備註（例如：帶設備融資方案、找王老闆；庶務：收對保文件）', value: '' });
    placeIn.addEventListener('input', () => { clearTimeout(placeIn._t); placeIn._t = setTimeout(() => schedLeg.refresh(), 500); });
    if (memo) memo.addEventListener('input', () => { if (placeIn.dataset.mine) return; const g = readSpot(memo.value, picked); const p = g ? g.place : ''; if (p !== placeIn.value) { placeIn.value = p; schedLeg.refresh(); } });
    placeIn.addEventListener('input', () => { placeIn.dataset.mine = '1'; });
    const err = el('p', { className: 'save-err', hidden: true });
    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: x ? '改好了' : '排進行事曆' });
    save.onclick = async () => {
      err.hidden = true;
      if (!picked) { err.textContent = '先挑一家客戶'; err.hidden = false; search.focus(); return; }
      const day = dateInput.value;
      if (!day) { err.textContent = '要填哪天去'; err.hidden = false; dateInput.focus(); return; }
      save.disabled = true;
      try {
        if (x) {
          await window.Store.updateLog(x.log.logId, { meetingDate: day, meetingDepart: depart.value || '', meetingArrive: arrive.value || '', meetingDepartAuto: schedLeg.isAuto(), ...(placeIn.value.trim() !== place0 ? { meetingPlace: placeIn.value.trim(), meetingPlaceBy: 'me' } : {}), ...tripPatch(trip) }, x.log.uid);
          await saveState(picked.id, { nextDate: day, pinDate: false });
        } else {
          const text = (memo.value || '').trim() || `行事曆排${TRIP_KIND[trip].label} ${dateLabel(day)}`;
          const createdAt = Date.now();
          // 在行事曆排行程是自己排的事、不是一通電話：記成備註（kind note），不算通數。
          // 版本 632：排拜訪也一樣（以前只有庶務這樣記，排拜訪會多算一通撥出、一通接通）；拜訪場數照算，洽談狀態照舊改成已聯絡
          await window.Store.addLog({ recordId: picked.id, date: todayISO(), text, outcome: '', kind: 'note', createdAt, meeting: true, meetingDate: day, meetingDepart: depart.value || '', meetingArrive: arrive.value || '', ...(schedLeg.isAuto() ? { meetingDepartAuto: true } : {}), ...(placeIn.dataset.mine ? { meetingPlace: placeIn.value.trim(), meetingPlaceBy: 'me' } : {}), ...(isErr() ? { errand: true, ...(trip === 'card' ? { errandType: 'card' } : {}) } : {}) });
          await saveState(picked.id, isErr() ? { nextDate: day, pinDate: false } : { outcome: 'contacted', nextDate: day, pinDate: false, cold: '' });
        }
        state.logs = await window.Store.allLogs();
        if (!x && !isErr()) fxFire('visit', { ticket: { company: shortCo(picked.company), date: day, time: arrive.value || depart.value || '' } });   // 版本 576：新排的拜訪灑彩帶；版本 584：印票根
      } catch (e2) {
        console.error('排拜訪失敗', e2);
        err.textContent = `存不進去：${e2 && e2.message ? e2.message : e2}`; err.hidden = false; save.disabled = false;
        return;
      }
      $('#editor').hidden = true;
      touch();
      cal.sel = day; cal.month = calYm(day);
      render();
      scheduleSync();
      toast(x ? `已改到 ${dateLabel(day)}${isErr() ? `（${TRIP_KIND[trip].label}）` : ''}` : `已排 ${dateLabel(day)} ${TRIP_KIND[trip].label}「${picked.company}」`);
    };
    const field = (label, node, hint) => el('label', { className: 'rule-field' }, [el('span', { textContent: label }), node, hint || '']);
    if (!x) host.append(chosen, field('客戶', search), results);
    host.append(el('div', { className: 'row cal-kinds' }, [...kindBtns, kindHint]));
    paintKind();
    host.append(
      field('哪天去', dateInput, dateHint),
      el('div', { className: 'row meet-times' }, [el('span', { className: 'muted', textContent: '出發' }), depart, el('span', { className: 'muted', textContent: '抵達' }), arrive, schedLeg]),
      field('約在哪裡', placeIn),
      memo ? field('備註（會記成一則通話紀錄）', memo) : '',
      err,
      el('div', { className: 'row' }, [save]),
    );
    schedLeg.refresh();
    $('#editor').hidden = false;
    if (!picked) search.focus(); else dateInput.focus();
  }

  function renderCal() {
    const host = $('#paneCal');
    if (!host) return;
    const today = todayISO();
    if (!cal.sel) cal.sel = today;
    if (!cal.month) cal.month = calYm(cal.sel);
    const H = window.Holidays;
    const events = calEvents();
    host.textContent = '';
    const [y, m] = cal.month.split('-').map(Number);
    const shift = (n) => { const d = new Date(y, m - 1 + n, 1); cal.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; renderCal(); };
    const head = el('div', { className: 'cal-head' }, [
      el('button', { className: 'btn btn-tiny', type: 'button', textContent: '◀', title: '上個月', onclick: () => shift(-1) }),
      el('h2', { textContent: `${y} 年 ${m} 月` }),
      el('button', { className: 'btn btn-tiny', type: 'button', textContent: '▶', title: '下個月', onclick: () => shift(1) }),
      el('button', { className: 'btn btn-tiny', type: 'button', textContent: '今天', onclick: () => { cal.sel = today; cal.month = calYm(today); renderCal(); } }),
      // 版本 606：寫進 Google 日曆的入口（還沒接上才顯示「📅 放進手機日曆」，接上了顯示小勾）
      window.GCal ? el('button', { className: `btn btn-tiny gcal-btn${window.GCal.isOn() ? ' is-on' : ''}`, type: 'button', textContent: window.GCal.isOn() ? (gcalErr ? '📅 手機日曆 ⚠ 沒寫進去' : '📅 手機日曆 ✓') : (window.GCal.notHere() === '2' ? '📅 手機日曆 ⚠ 這台還沒接上' : '📅 放進手機日曆'),
        title: '約到拜訪自動寫進 Google 日曆', onclick: () => { $('#clientId').value = window.DriveSync.clientId(); $('#placesKeyInput').value = placesKey(); $('#syncSetup').hidden = false; renderGcalBox(); const b = $('#gcalBox'); if (b) { b.open = true; b.scrollIntoView({ block: 'center' }); } } }) : '',
      el('span', { className: 'cal-legend' }, ['🚗 拜訪　', el('span', { className: 'cal-ico is-folder', textContent: '📋' }), ' 庶務處理　', el('span', { className: 'cal-ico is-card', textContent: '🪪' }), ' 留名片　', calIconEl({ kind: 'stood' }), ' 放鳥　✓ 去過']),   // 版本 600：小圖
    ]);
    host.append(head);
    show3dView(head, 'cove');   // 版本 645：行事曆標題右邊一扇海景小窗
    const grid = el('div', { className: 'cal-grid' });
    ['一', '二', '三', '四', '五', '六', '日'].forEach((w) => grid.append(el('div', { className: 'cal-dow', textContent: w })));
    const first = `${cal.month}-01`;
    const startDow = (new Date(`${first}T00:00:00`).getDay() + 6) % 7;   // 週一起算
    const start = addDays(first, -startDow);
    const daysInMonth = new Date(y, m, 0).getDate();
    const rows = Math.ceil((startDow + daysInMonth) / 7);
    for (let i = 0; i < rows * 7; i++) {
      const iso = addDays(start, i);
      const list = events.get(iso) || [];
      const off = H ? H.holidayName(iso) : '';
      const other = calYm(iso) !== cal.month;
      const cell = el('button', { className: `cal-day${other ? ' is-other' : ''}${off ? ' is-off' : ''}${iso < today ? ' is-past' : ''}${iso === today ? ' is-today' : ''}${iso === cal.sel ? ' is-sel' : ''}`, type: 'button', 'data-date': iso, onclick: () => { cal.sel = iso; if (other) cal.month = calYm(iso); renderCal(); } });
      const todo = list.filter((x) => !x.done).length;
      const went = list.filter((x) => x.done && x.kind !== 'stood').length;
      cell.append(el('div', { className: 'cal-n' }, [
        el('span', { textContent: String(Number(iso.slice(8))) }),
        el('small', { textContent: iso === today ? '今天' : (off && !/^週/.test(off) ? off : '') }),
      ]));
      const MAX = 4;
      list.slice(0, MAX).forEach((x) => cell.append(el('div', { className: `cal-ev${x.done ? ' is-done' : ''}${x.kind === 'errand' ? ' is-errand' : x.kind === 'stood' ? ' is-stood' : ''}` }, [x.done && x.kind !== 'stood' ? '✓ ' : '', calIconEl(x), ` ${x.time ? `${x.time} ` : ''}${x.v.company}`])));
      if (list.length > MAX) cell.append(el('div', { className: 'cal-ev muted', textContent: `＋${list.length - MAX} 家` }));
      if (list.length) cell.append(el('div', { className: 'cal-cnt', textContent: todo ? `${todo} 家` : went ? `✓ ${went}` : '放鳥' }));
      grid.append(cell);
    }
    host.append(grid);
    host.append(calAgenda(cal.sel, events.get(cal.sel) || []));
  }

  /**
   * 整天導航（使用者：「2也幫我做」——一天跑好幾家，Google 地圖一次串好，不用一家一家按導航）。
   * 順序就是行程列的順序（有抵達時間的照時間，沒填的照區、路、門牌）。起點不填＝Google 用現在位置。
   * Google 地圖網址在手機瀏覽器最多只吃 3 個中途點，所以每 4 家切一段：第 1 段 1→4、第 2 段從第 4 家出發 →8……
   * 一段一個連結，跑完一段按下一段。
   * @param {string[]} stops 依序的地址
   * @returns {{label:string, href:string}[]}
   */
  function routeLinks(stops) {
    const list = stops.filter(Boolean);
    const PER = 4;
    const out = [];
    const enc = (t) => encodeURIComponent(t);
    for (let i = 0, seg = 1; i < list.length; seg += 1) {
      const from = i ? list[i - 1] : '';
      const part = list.slice(i, i + PER);
      const dest = part[part.length - 1];
      const mid = part.slice(0, -1);
      const href = `https://www.google.com/maps/dir/?api=1${from ? `&origin=${enc(from)}` : ''}&destination=${enc(dest)}${mid.length ? `&waypoints=${mid.map(enc).join('%7C')}` : ''}&travelmode=driving`;
      const a = i + 1; const b = i + part.length;
      out.push({ label: list.length <= PER ? `🗺 整天導航（${list.length} 家）` : `🗺 第 ${seg} 段（第 ${a === b ? a : `${a}–${b}`} 家）`, href });
      i += part.length;
    }
    return out;
  }
  window.routeLinks = routeLinks;   // 測試用

  /*
   * 拜訪路線排順路（使用者：「都做」）。
   *
   * 有抵達時間的照時間排在前面（那是跟客戶約好的）；沒時間的從上一站（沒有就從自己的分公司）開始，
   * 每次挑最近的下一家（最近鄰居法，十家以內夠用）。距離用座標：有 Google 地圖金鑰、按過「用地圖座標排」的用門牌座標
   * （存在這台裝置 30 天，Google 規定座標快取不能超過 30 天），沒有就用行政區的中心點——同一區的照路名、門牌排在一起。
   */
  const DIST_XY = {
    '臺北市中正區': [25.032, 121.519], '臺北市大同區': [25.063, 121.513], '臺北市中山區': [25.069, 121.538], '臺北市松山區': [25.050, 121.558],
    '臺北市大安區': [25.026, 121.543], '臺北市萬華區': [25.028, 121.497], '臺北市信義區': [25.031, 121.571], '臺北市士林區': [25.093, 121.525],
    '臺北市北投區': [25.132, 121.501], '臺北市內湖區': [25.069, 121.589], '臺北市南港區': [25.055, 121.607], '臺北市文山區': [24.989, 121.570],
    '新北市板橋區': [25.011, 121.459], '新北市三重區': [25.062, 121.488], '新北市中和區': [24.999, 121.499], '新北市永和區': [25.008, 121.516],
    '新北市新莊區': [25.036, 121.450], '新北市新店區': [24.968, 121.541], '新北市樹林區': [24.991, 121.420], '新北市鶯歌區': [24.955, 121.354],
    '新北市三峽區': [24.934, 121.369], '新北市淡水區': [25.169, 121.441], '新北市汐止區': [25.068, 121.661], '新北市瑞芳區': [25.109, 121.810],
    '新北市土城區': [24.972, 121.444], '新北市蘆洲區': [25.085, 121.474], '新北市五股區': [25.083, 121.438], '新北市泰山區': [25.059, 121.431],
    '新北市林口區': [25.077, 121.392], '新北市深坑區': [25.002, 121.616], '新北市石碇區': [24.991, 121.659], '新北市坪林區': [24.937, 121.711],
    '新北市三芝區': [25.258, 121.501], '新北市石門區': [25.290, 121.568], '新北市八里區': [25.147, 121.399], '新北市平溪區': [25.026, 121.739],
    '新北市雙溪區': [25.034, 121.866], '新北市貢寮區': [25.022, 121.909], '新北市金山區': [25.222, 121.637], '新北市萬里區': [25.179, 121.689],
    '新北市烏來區': [24.865, 121.550],
    // 桃園（版本 513：順路上門要算鄰區；行政區中心點的約略座標）
    '桃園市桃園區': [24.993, 121.301], '桃園市中壢區': [24.965, 121.225], '桃園市平鎮區': [24.946, 121.218], '桃園市八德區': [24.953, 121.290],
    '桃園市楊梅區': [24.908, 121.145], '桃園市蘆竹區': [25.045, 121.292], '桃園市大溪區': [24.880, 121.287], '桃園市龜山區': [24.993, 121.338],
    '桃園市大園區': [25.064, 121.196], '桃園市觀音區': [25.033, 121.082], '桃園市新屋區': [24.972, 121.106], '桃園市龍潭區': [24.864, 121.216],
    '桃園市復興區': [24.820, 121.352],
  };
  try { window.DistXY = DIST_XY; } catch (e) { /* 版本 656：天氣字卡在這台裝置自己對你在哪一區（weather.js areaOf） */ }
  // 「📍 用地圖座標排」版本 329 拿掉（一週用 0 次，一天多半只跑一家）：排順路只看行政區中心點
  const visitAddr = (v) => (v.addressActual || v.address || '');
  function districtXY(v) {
    const a = window.Normalize.parseAddress(visitAddr(v));
    const city = String(a.city || v.city || '').replace(/台/g, '臺');
    const dist = a.district || v.district || '';
    return DIST_XY[`${city}${dist}`] || Object.entries(DIST_XY).find(([k]) => dist && k.endsWith(dist))?.[1] || null;
  }
  const stopXY = (v) => districtXY(v);
  function homeXY() {
    const b = String(registryPref('my-branch') || '新莊').replace(/分公司$/, '');
    return DIST_XY[`新北市${b}區`] || DIST_XY[`臺北市${b}區`] || Object.entries(DIST_XY).find(([k]) => k.includes(b))?.[1] || DIST_XY['新北市新莊區'];
  }
  const kmBetween = (a, b) => {
    const R = 6371; const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b[0] - a[0]); const dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  /** 拜訪的排法：有時間的照時間在前；沒時間的從上一站開始挑最近的。回傳新順序（不改原陣列） */
  function routeOrder(items) {
    const timed = items.filter((x) => x.time);
    const rest = items.filter((x) => !x.time);
    let here = timed.length ? stopXY(timed[timed.length - 1].at || timed[timed.length - 1].v) : null;
    here = here || homeXY();
    const out = [...timed];
    const pool = rest.map((x) => ({ x, xy: stopXY(x.at || x.v) }));
    while (pool.some((p) => p.xy)) {
      let best = -1; let bestD = Infinity;
      pool.forEach((p, i) => { if (!p.xy) return; const d = kmBetween(here, p.xy); if (d < bestD - 1e-9) { bestD = d; best = i; } });
      const [p] = pool.splice(best, 1);
      out.push(p.x); here = p.xy;
    }
    pool.forEach((p) => out.push(p.x));   // 看不出在哪一區的放最後，照原本的順序
    return out;
  }
  window.routeOrder = (items) => routeOrder(items).map((x) => x.v.company);   // 測試用

  /*
   * 車程與建議出發（版本 592；使用者 2026/12/21：「我要計算從公司出發到客戶那的時間都要用腦袋計算」「拜訪洽談時間抓1個小時」）。
   * 起點：那天比這場早、有時間的前一場拜訪（談 1 小時後從那裡出發）；沒有就從公司（新莊分公司）。
   * 車程由 travel.js 算（有 Google 金鑰照路況，沒有照區估）。只算給人看，不寫資料。
   */
  function visitLeg(dateISO, v, arriveHm, departHm) {
    const T = window.Travel;
    if (!T || !v) return null;
    const to = visitAddr(v); const toXY = districtXY(v);
    if (!to && !toXY) return null;
    const a = T.toMin(arriveHm); const d = T.toMin(departHm);
    let from = T.OFFICE; let fromXY = homeXY(); let fromName = '公司'; let prevEnd = null;
    const mine = new Set([v.id, ...groupMembers(v).map((m) => m.id)]);
    const at = (x) => T.toMin(x.arrive || x.depart);
    const mark = a != null ? a : d;
    if (mark != null && dateISO) {
      const prev = (calEvents().get(dateISO) || []).filter((x) => (x.kind === 'visit' || x.kind === 'errand' || x.kind === 'stood') && !mine.has(x.v.id) && at(x) != null && at(x) < mark)
        .sort((p, q) => at(q) - at(p))[0];
      if (prev) { from = visitAddr(prev.at) || from; fromXY = districtXY(prev.at) || fromXY; fromName = `上一場（${shortCo(prev.v.company)}）`; prevEnd = at(prev) + T.MEETING; }
    }
    const start = prevEnd != null ? prevEnd : d != null ? d : a != null ? a - 40 : null;
    const when = start != null && dateISO ? new Date(`${dateISO}T${T.toHm(start)}:00`).getTime() : null;
    const m = T.minutes(from, to, fromXY, toXY, when);
    if (!m) return null;
    // 自己填了出發：照填的算幾點到；沒填：給建議出發。填的比建議早很多（版本 751）也把建議寫出來，看得出哪裡不對
    const best = a != null ? T.departFor(arriveHm, m.min) : '';
    const early = d != null && a != null ? a - d - m.min : 0;
    let depart = a != null && d == null ? T.departFor(arriveHm, m.min) : '';
    let late = 0;
    if (d != null) { if (a != null && d + m.min > a) late = d + m.min - a; } else if (prevEnd != null && a != null) {
      if (prevEnd + m.min > a) late = prevEnd + m.min - a;
      if (depart && T.toMin(depart) < prevEnd) depart = T.toHm(prevEnd);   // 談完才能走
    }
    const eta = d != null ? T.toHm(d + m.min) : '';
    return { fromName, min: m.min, src: m.src, depart, eta, late, early: early > 40 && (prevEnd == null || T.toMin(best) >= prevEnd) ? best : '', prevEnd: prevEnd != null ? T.toHm(prevEnd) : '' };
  }
  function legText(leg, short) {
    if (!leg) return '';
    const T = window.Travel;
    return [
      `從${leg.fromName}開車約 ${leg.min} 分${leg.src === 'est' ? '（照區估）' : ''}`,
      leg.depart && !short ? `建議 ${leg.depart} 出發（多留 ${T.BUFFER} 分停車）` : '',
      leg.eta ? `照填的出發約 ${leg.eta} 到` : '',
      leg.early ? `比約的早很多，建議 ${leg.early} 出發` : '',
      leg.late ? (leg.eta ? `⚠ 會晚 ${leg.late} 分到` : `⚠ 上一場談到 ${leg.prevEnd}，會晚 ${leg.late} 分到`) : '',
    ].filter(Boolean).join('，');
  }
  window.visitLegOf = (dateISO, id, arrive, depart) => { const v = allViews().find((r) => r.id === id); return v ? visitLeg(dateISO, v, arrive, depart) : null; };   // 測試用
  /*
   * 約拜訪那格（詳細頁記錄欄、行事曆排拜訪）：填了抵達、出發還空著，就幫忙帶建議的出發時間（可以改，改過就不再動）；
   * 底下一行寫車程從哪裡算。
   */
  const travelHooks = new Set();
  function legHint(getDate, getV, departInput, arriveInput) {
    const hint = el('small', { className: 'muted meet-leg', hidden: true });
    let lastAuto = '';   // 上次幫忙帶的出發時間：出發那格是空的或還是這個值，才算「幫忙帶的」，使用者自己改過的不動
    const paint = () => {
      const v = getV(); const day = getDate();
      const auto = !departInput.value || departInput.value === lastAuto;
      const leg = v && (arriveInput.value || departInput.value) ? visitLeg(day, v, arriveInput.value, auto ? '' : departInput.value) : null;
      if (auto) { departInput.value = leg && leg.depart && arriveInput.value ? leg.depart : ''; lastAuto = departInput.value; }
      hint.textContent = leg ? `🚗 ${legText(leg)}${auto && departInput.value ? '　（出發時間幫你填好了，可以改）' : ''}` : '';
      hint.hidden = !leg;
    };
    departInput.addEventListener('input', paint);
    arriveInput.addEventListener('change', paint);
    arriveInput.addEventListener('input', paint);
    const hook = () => { if (!hint.isConnected) { travelHooks.delete(hook); return; } paint(); };
    travelHooks.add(hook);
    hint.refresh = paint;
    /*
     * 出發是不是系統帶的（版本 751；使用者 2026/12/30：「這時間計算的基準怎麼不正確」）。
     * 以前只記在這個畫面上：填好後改了實際地址，詳細頁重畫、草稿把舊的出發填回來，就被當成他自己填的，不再重算。
     * 現在草稿、紀錄都記著（meetingDepartAuto），填回來時用 markAuto 認回來，照現在的地點重算。
     */
    hint.isAuto = () => !!departInput.value && departInput.value === lastAuto;
    hint.markAuto = () => { lastAuto = departInput.value; };
    return hint;
  }
  if (window.Travel) {
    window.Travel.onUpdate = () => {
      renderDepartBar();
      travelHooks.forEach((f) => f());
      const pane = $('#paneCal'); if (pane && pane.offsetParent) renderCal();
    };
  }

  /*
   * 順路上門（版本 513）。
   * 使用者 12/07：「剛買或租的廠房、辦公室、工廠名單很多沒電話」→ 顧問會議建議「有約訪的那天，列出拜訪地點附近 3～5 家沒電話的剛買剛租公司，
   * 附一句開場，順路進去遞名片、抄招牌電話」→「好，做」。
   * 放在行事曆那天的行程底下（今天和之後、有排拜訪的日子），不用多按什麼。候選是找名單裡「剛買廠房、剛租廠房、剛搬進新租辦公室、
   * 剛買辦公室／廠辦」而且公開資料、上網查到的電話都沒有的（新設工廠、產業名單兩頁的 walkIns）。
   * 「附近」沒有門牌座標，用：同一條路 → 同一區 → 鄰區（行政區中心點 6 公里內）；同樣近的，剛買廠房而且現在該打的先，再照買／租的月份新到舊。
   * 跟每日新名單同一條線：只要北北桃（資料本來就只有北北桃）、成立 15 年以上的不列（剛買廠房照列，跟找名單一樣）、資本額查得到的要 500 萬～未達 5 億、
   * ⚠ 拒絕往來／欠薪的不列、名單上禁止推廣或已經有電話的不列。先列 5 家，不重複（版本 526 起底下有「看更多」）。
   */
  const WALKIN_MAX = 5;
  const WALKIN_KM = 6;
  const WALKIN_KIND_RANK = { 剛買廠房: 0, 剛租廠房: 1, '剛買辦公室／廠辦': 2, 剛搬進新租辦公室: 3 };
  // 一句開場（進門遞名片時說的）：照這家是買還是租、廠房還是辦公室
  const WALKIN_OPEN = {
    剛買廠房: '恭喜買了新廠房！我是中租的業務，剛好在附近拜訪客戶，順道來遞張名片。之後添設備、備料要週轉，可以先找我比較看看。',
    剛租廠房: '看到新廠開始運作了，我是中租的業務，在附近拜訪順道來遞張名片。擴線、買設備需要資金時可以找我。',
    '剛買辦公室／廠辦': '恭喜新辦公室！我是中租的業務，在附近拜訪順道來遞張名片。裝修、擴編需要資金時可以找我。',
    剛搬進新租辦公室: '恭喜喬遷！我是中租的業務，在附近拜訪順道來遞張名片。搬家裝修、擴編要週轉時可以找我。',
  };
  let walkInLoad = null;
  function walkInPool() {
    if (!walkInLoad) {
      walkInLoad = (async () => {
        const out = [];
        for (const m of [window.Factory, window.Industry]) {
          if (m && m.walkIns) { try { out.push(...await m.walkIns()); } catch (err) { console.error('順路上門的名單載不到', err); } }
        }
        await exclusionReady();
        return out;
      })();
    }
    return walkInLoad;
  }
  // 路名：先去掉縣市、區，不然「新北市新莊區中正路」跟「新莊區中正路」對不起來
  const walkInRoad = (addr) => roadOf(String(addr || '').replace(/台/g, '臺').replace(/\s+/g, '').replace(/^.{2}[市縣]/, '').replace(/^.{1,3}?[區鄉鎮市]/, ''));
  const walkInXY = (city, dist) => DIST_XY[`${String(city || '').replace(/台/g, '臺')}${dist || ''}`] || null;
  /** 這天的拜訪（planned）附近可以順路進去的：[{ c, stop, near, km }]，最多 5 家 */
  /*
   * 找不到電話、收起來（版本 526；使用者 12/08「如果我真的找不到電話的也幫我多一個按鈕收起來，等查到電話時再加近來」）：
   * 統編記在會同步的設定 walkin-parked，順路清單不再列；底下「已收起的」可以放回來。
   * 之後查到電話（公開資料或 found-phones）它本來就不算沒電話，會照常出現在找名單、每日新名單，到時再加入名單。
   */
  const walkInParked = () => { try { const a = JSON.parse(registryPref('walkin-parked') || '[]'); return new Set(Array.isArray(a) ? a : []); } catch (e) { return new Set(); } };
  const setWalkInParked = (set) => registryPref('walkin-parked', set.size ? JSON.stringify([...set]) : '');
  function pickWalkIns(pool, planned, { withParked = false } = {}) {
    const parked = withParked ? new Set() : walkInParked();
    const mine = new Map();
    allViews().forEach((v) => { const t = String(v.taxId || '').replace(/\D/g, ''); if (t.length === 8 && !mine.has(t)) mine.set(t, v); });
    const stops = planned.map((x) => {
      const at = x.at || x.v;   // 版本 740：約在別的地方，順路照那裡找
      const a = window.Normalize.parseAddress(visitAddr(at));
      const city = String(a.city || at.city || '').replace(/台/g, '臺');
      const dist = a.district || at.district || '';
      return { v: at, city, dist, road: walkInRoad(visitAddr(at)), xy: walkInXY(city, dist) };
    });
    const best = new Map();   // 統編 → 最近的那一站
    pool.forEach((c) => {
      const tax = String(c.taxId || '').replace(/\D/g, '');
      if (window.foundPhoneOf && window.foundPhoneOf(tax)) return;   // 上網查到電話的，打電話就好
      if (parked.has(tax || c.name)) return;   // 找不到電話、收起來的（版本 526）
      // 名單上刪掉的不列（版本 558；使用者 12/15：「我加進主力名單後，撥打判斷後要刪除，但這邊仍留著」）：
      // 候選池只載一次（walkInPool），載的時候濾過刪掉的，之後才刪的要在這裡再問一次，不然要重新整理才會消失
      if (window.deletedCompany && window.deletedCompany(c.name, tax)) return;
      const v = mine.get(tax);
      if (v && (offLimits(v) || v.outcome === 'blocked' || (v.phones || []).length)) return;
      if (c.years != null && c.years >= window.Rules.AGE_OLD && c.kind !== '剛買廠房') return;
      if (c.capital && (c.capital < 5e6 || c.capital >= 5e8)) return;
      if (window.Exclusion && window.Exclusion.labelsOf(tax).length) return;
      if (window.OpenFun && window.OpenFun.labelsOf(tax).some((x) => /^⚠ /.test(x))) return;   // 版本 536
      const city = String(c.city || '').replace(/台/g, '臺');
      const road = walkInRoad(c.address);
      stops.forEach((s) => {
        let rank; let km = 0; let near;
        if (s.dist && c.district === s.dist && (!city || !s.city || city === s.city)) {
          rank = s.road && road === s.road ? 0 : 1; near = rank === 0 ? '同一條路' : '同一區';
        } else {
          const xy = walkInXY(city, c.district);
          if (!xy || !s.xy) return;
          km = kmBetween(xy, s.xy);
          if (km > WALKIN_KM) return;
          rank = 2; near = `鄰區 ${c.district}，約 ${Math.max(1, Math.round(km))} 公里`;
        }
        const key = tax || c.name;
        const cur = best.get(key);
        if (cur) { if (!cur.c.kinds.includes(c.kind)) cur.c.kinds.push(c.kind); cur.c.due = cur.c.due || c.due; }
        if (!cur || rank < cur.rank || (rank === cur.rank && km < cur.km)) best.set(key, { c: cur ? cur.c : { ...c, kinds: [c.kind] }, v, stop: s.v, near, rank, km });
      });
    });
    const kindRank = (x) => Math.min(...x.c.kinds.map((k) => WALKIN_KIND_RANK[k] ?? 9));
    return [...best.values()].sort((a, b) => a.rank - b.rank || a.km - b.km || Number(b.c.due) - Number(a.c.due) || kindRank(a) - kindRank(b)
      || String(b.c.ym || '').localeCompare(String(a.c.ym || '')) || a.c.name.localeCompare(b.c.name, 'zh-Hant'));   // 版本 526：全部回傳，畫面先列 5 家、「看更多」再展開
  }
  window.pickWalkInsFor = async (iso) => (pickWalkIns(await walkInPool(), (calEvents().get(iso) || []).filter((x) => !x.done)).slice(0, WALKIN_MAX).map((x) => `${x.c.name}|${x.near}`));   // 測試用
  /*
   * 順路那幾家的資料（版本 526）。
   * 使用者 12/08（附行事曆截圖）：「我會在外訪時用這個，多半是手機在操作，無法查到客戶資訊請協助我改善」——
   * 以前列上只有名稱、地址、導航、加入名單，要知道這家是誰、做什麼得先加入名單。現在點公司名就在那一列底下展開：
   * 統編（可複製）、資本額、成立幾年、做什麼（工廠登記的產品／稅籍行業）、買或租的那一戶；負責人與登記狀態當場查商工登記（g0v 先），
   * 再給 Google 搜尋（公司名）與 Google 地圖（地址，看街景找招牌）。只是看，不寫進名單。
   */
  const walkInReg = new Map();   // 統編 → 商工登記查詢的 Promise（同一頁面不重查）
  function toggleWalkInInfo(btn, c) {
    const row = btn.closest('.walkin-row, .nearby-row');   // 版本 560：詳細頁「連找名單的也列」那幾家也用這個
    const box = row && row.querySelector('.walkin-info');
    if (!box) return;
    const open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = `${c.name} ${open ? '▾' : '▸'}`;
    if (!open || box.childElementCount) return;
    const tax = String(c.taxId || '').replace(/\D/g, '');
    const line = (label, value) => el('div', { className: 'walkin-kv' }, [el('span', { className: 'muted', textContent: label }), value]);
    const capText = c.capital ? chattelMoney(c.capital) : '';   // 版本 530：仟元
    const owner = el('span', { textContent: tax.length === 8 ? '查商工登記中…' : '沒有統編，查不到' });
    const status = el('span', { className: 'muted' });
    const capSpan = el('span', { textContent: capText || '—' });
    const q = encodeURIComponent(c.name);
    box.append(
      line('統編', tax ? el('span', {}, [el('span', { textContent: tax }), copyDot(tax, `複製統編 ${tax}`, `已複製 ${tax}`)]) : el('span', { textContent: '—' })),
      line('負責人', el('span', {}, [owner, status])),
      line('資本額', capSpan),
      line('成立', el('span', { textContent: c.years != null ? `${c.years} 年` : '—' })),
      c.industry ? line('做什麼', el('span', { textContent: c.industry })) : '',
      c.what ? line((c.kinds || []).join('、'), el('span', { textContent: c.what })) : '',
      line('地址', el('span', { textContent: c.address || '—' })),
      el('div', { className: 'walkin-links' }, [
        el('a', { className: 'btn btn-tiny', href: `https://www.google.com/search?q=${q}`, target: '_blank', rel: 'noopener', textContent: 'Google 搜尋', title: '搜這家公司（官網、做什麼）' }),
        c.address ? el('a', { className: 'btn btn-tiny', href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}`, target: '_blank', rel: 'noopener', textContent: '地圖／街景', title: '在 Google 地圖看這個地址，街景找招牌' }) : '',
      ]),
    );
    if (tax.length !== 8 || !window.Registry || !window.Registry.lookupCompany) { if (tax.length === 8) owner.textContent = '查不到'; return; }
    if (!walkInReg.has(tax)) walkInReg.set(tax, window.Registry.lookupCompany({ taxId: tax, name: c.name }, { mirrorFirst: true }).catch((err) => ({ ok: false, reason: err.message })));
    walkInReg.get(tax).then((res) => {
      const d = res && res.ok ? res.data || {} : null;
      if (!d) { owner.textContent = '商工登記查不到（網路不通時晚點再點一次）'; walkInReg.delete(tax); return; }
      owner.textContent = d.owner || '登記上沒寫';
      status.textContent = d.status && !/核准設立|^核准$/.test(d.status) ? `（${d.status}）` : '';
      if (!capText && d.capital) capSpan.textContent = `${kComma(String(d.capital).replace(/\D/g, ''))} 仟`;   // 名單上的資本額本來就是仟元（版本 530）
    });
  }
  window.toggleWalkInInfo = toggleWalkInInfo;
  function walkInSection(planned) {
    const host = el('div', { className: 'walkin' });
    walkInPool().then((pool) => {
     const draw = () => {
      host.textContent = '';
      const got = pickWalkIns(pool, planned);
      const parkedSet = walkInParked();
      const parkedHere = parkedSet.size ? pickWalkIns(pool, planned, { withParked: true }).filter((x) => parkedSet.has(String(x.c.taxId || '').replace(/\D/g, '') || x.c.name)) : [];
      if (!got.length && !parkedHere.length) return;
      const many = planned.length > 1;
      /*
       * 看更多（版本 526；使用者 12/08 問「畫面上的家數是有限制嗎?」→ 要不要調高上限或加「看更多」→「好」）：
       * 先列最近的 5 家，底下「看更多」一次再多 10 家（照遠近，範圍一樣是同一條路、同一區、鄰區 6 公里內）。
       */
      const cap = el('div', { className: 'cal-cap', textContent: `🚪 順路可以進去（附近沒電話的剛買／剛租，共 ${got.length} 家）` });
      host.append(cap,
        el('p', { className: 'muted walkin-tip', textContent: '這幾家查不到電話。拜訪完順路進去遞名片、抄招牌或名片上的電話；拿到電話按「加入名單」，在打開的那家填電話、記一筆；真的找不到就按「找不到電話，收起來」。' }));
      const list = el('div', { className: 'walkin-list' });
      host.append(list);
      let shown = 0;
      const more = el('button', { className: 'btn walkin-more', type: 'button' });
      const drawMore = (n) => {
        got.slice(shown, shown + n).forEach(drawRow);
        shown = Math.min(got.length, shown + n);
        const left = got.length - shown;
        more.hidden = left <= 0;
        more.textContent = `看更多（還有 ${left} 家）`;
      };
      more.onclick = () => drawMore(10);
      const drawRow = (x) => {
        const c = x.c;
        const from = visitAddr(x.stop);
        list.append(el('div', { className: 'cal-row walkin-row' }, [
          ...c.kinds.map((k) => el('span', { className: 'badge badge-up', textContent: k })),
          c.due ? el('span', { className: 'badge badge-pin', textContent: '現在該打' }) : '',
          // 版本 526：點公司名展開這家的資料（外訪多半用手機，以前要先加入名單才看得到）
          el('button', { className: 'link-btn walkin-name', type: 'button', textContent: `${c.name} ▸`, 'aria-expanded': 'false', title: '看這家的資料（負責人、資本額、做什麼…）', onclick: (e) => toggleWalkInInfo(e.currentTarget, c) }),
          copyDot(c.name, `複製公司名稱 ${c.name}`, `已複製：${c.name}`),
          el('span', { className: 'muted', textContent: [many ? `${x.stop.company}${x.near === '同一條路' || x.near === '同一區' ? `的${x.near}` : `附近（${x.near}）`}` : x.near, String(c.address || '').replace(/^.{2,3}[市縣]/, '')].join('・') }),
          navLink(from, c.address),
          x.v ? el('button', { className: 'btn btn-tiny', type: 'button', textContent: '打開', title: '已經在名單上（還沒電話）', onclick: () => openDetail(x.v.id) })
            : el('button', { className: 'btn btn-tiny', type: 'button', textContent: '加入名單', title: '加進名單、打開這家，填上抄到的電話', onclick: async (e) => { e.target.disabled = true; try { await c.add(); e.target.textContent = '已加入'; } catch (err) { e.target.disabled = false; } } }),
          x.v ? '' : el('button', { className: 'btn btn-tiny walkin-park', type: 'button', textContent: '找不到電話，收起來', title: '順路清單不再列這家（底下「已收起的」可以放回來）；之後查到電話會照常出現在名單池', onclick: () => {
            const set = walkInParked(); set.add(String(c.taxId || '').replace(/\D/g, '') || c.name); setWalkInParked(set);
            toast(`已收起：${c.name}`); draw();
          } }),
          el('div', { className: 'walkin-open', textContent: `開場：${WALKIN_OPEN[c.kinds[0]] || WALKIN_OPEN['剛買廠房']}${c.what ? `（${c.what}）` : ''}` }),
          el('div', { className: 'walkin-info', hidden: true }),
        ]));
      };
      host.append(more);
      drawMore(WALKIN_MAX);
      if (parkedHere.length) {
        const det = el('details', { className: 'walkin-parked' }, [el('summary', { textContent: `已收起的（找不到電話，${parkedHere.length} 家）` })]);
        parkedHere.forEach((x) => det.append(el('div', { className: 'walkin-parked-row' }, [
          el('span', { textContent: x.c.name }),
          el('span', { className: 'muted', textContent: String(x.c.address || '').replace(/^.{2,3}[市縣]/, '') }),
          el('button', { className: 'btn btn-tiny', type: 'button', textContent: '放回來', onclick: () => {
            const set = walkInParked(); set.delete(String(x.c.taxId || '').replace(/\D/g, '') || x.c.name); setWalkInParked(set); draw();
          } }),
        ])));
        host.append(det);
      }
     };
     draw();
    }).catch((err) => console.error('順路上門', err));
    return host;
  }

  /*
   * 🏢 同一棟（版本 604；使用者 2026/12/22：「我想找去拜訪或處理庶務同一棟的客戶該怎麼找?」→ 建議做法「好」）：
   * 行事曆每一筆拜訪／庶務旁邊一顆「🏢 同一棟」，點開在那一列底下列出登記地址「同路同號」（不管幾樓）的公司：
   *   名單上的（主力名單）＋找名單的（合併頁那九份＋商行，跟合併頁同一份 mixCandidates）。附電話、資本額、成立、有沒有打過。
   * 照平常挑選的線排除：刪掉的、藏起來的、成立 15 年以上（剛買廠房照列，跟合併頁一樣）、⚠ 停業／拒絕往來／欠薪、禁止推廣。
   * 再列「同一條路附近（前後 30 號內）」當備選，同一側（單雙號一樣）的先。
   * 一個地址（同號同樓）登記 5 家以上的，多半是會計師事務所、商務中心的登記地址，標「⚠ 可能是登記地址」，免得白跑。
   * 只看門牌字串，沒有座標；地址沒寫到幾號的比不出來就直說。
   */
  const CN_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  const cnToNum = (t) => {
    if (/^\d+$/.test(t)) return Number(t);
    if (t === '十') return 10;
    if (!/十/.test(t)) return Number([...t].map((c) => (/[〇○零]/.test(c) ? 0 : CN_NUM[c] || 0)).join('')) || 0;   // 「一○」＝10、「二二」＝22
    const m = String(t).match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/);
    if (m) return (m[1] ? CN_NUM[m[1]] : 1) * 10 + (m[2] ? CN_NUM[m[2]] : 0);
    return CN_NUM[t] || 0;
  };
  /** 門牌拆開：{ city, dist, street（路＋段＋巷＋弄）, no, sub（之幾）, floor, bldg（同一棟的鍵）, unit（同號同樓的鍵） }；比不出幾號回 null */
  function bldgOf(addr) {
    let t = window.Normalize.toHalfWidth(String(addr || '')).replace(/\s+/g, '').replace(/台/g, '臺').replace(/^\d{3,6}/, '');
    if (!t) return null;
    const a = window.Normalize.parseAddress(t);
    // 縣市、區拿掉（parseAddress 已經把舊縣名換成新的），只留路以後；沒寫縣市的「新莊區中正路…」也把區拿出來
    if (a.city) t = t.replace(/^(臺北縣|桃園縣|.{2}[市縣])/, '');
    const dm = t.match(/^[一-龥]{2,3}?[區鄉鎮]/);
    if (dm) { if (!a.district) a.district = dm[0].replace(/[鄉鎮]$/, '區'); t = t.slice(dm[0].length); } else if (a.district) t = t.replace(/^[一-龥]{2,3}?市/, '');
    t = t.replace(/^[一-龥]{1,3}里(?=\d+鄰|[一-龥]+(路|街|大道))/, '').replace(/^\d+鄰/, '');
    t = t.replace(/([〇○零一二三四五六七八九十]+)(段|巷|弄|號|樓)/g, (s, n, u) => `${cnToNum(n)}${u}`);
    const m = t.match(/^(.*?)(\d+)(?:之(\d+)[甲乙丙丁]?)?號(?:之(\d+))?(.*)$/);
    if (!m) return null;
    const street = m[1].replace(/[,，、()（）]/g, '');
    if (!street) return null;
    const fl = (m[5].match(/(地下)?(\d+)樓/) || []);
    const floor = fl[2] ? `${fl[1] ? 'B' : ''}${fl[2]}樓` : '';
    const no = Number(m[2]);
    const sub = m[3] || m[4] || '';
    const place = `${a.city || ''}|${a.district || ''}|${street}`;
    return { city: a.city || '', dist: a.district || '', street, no, sub, floor, place, bldg: `${place}|${no}`, unit: `${place}|${no}|${sub}|${floor}` };
  }
  window.bldgOf = bldgOf;   // 測試用
  // 兩個門牌在不在同一條路（同一段、同一巷弄）：縣市或區有一邊沒寫就只比寫了的
  const samePlace = (a, b) => a.street === b.street && (!a.city || !b.city || a.city === b.city) && (!a.dist || !b.dist || a.dist === b.dist);
  const SAME_BLDG_NEAR = 30;
  const SAME_BLDG_UNIT_MANY = 5;
  let sameBldgLoad = null; let sameBldgVer = -1;
  /** 找名單那一份（合併頁的候選），載一次；藏起來的變了才重載 */
  function sameBldgLeads() {
    if (!sameBldgLoad || sameBldgVer !== (window.srcHiddenVersion || 0)) {
      sameBldgVer = window.srcHiddenVersion || 0;
      sameBldgLoad = (typeof window.mixCandidates === 'function' ? window.mixCandidates() : Promise.resolve([])).then((items) => items.map((it) => {
        const facts = it.facts || [];
        const addrFacts = [...facts.filter((x) => x.key !== 'ch'), ...facts.filter((x) => x.key === 'ch')];   // 動保的是標的物所在地，最後才用
        const pick = (fn) => { for (const x of facts) { const v = fn(x); if (v) return v; } return ''; };
        const address = (addrFacts.find((x) => x.address) || {}).address || '';
        const yrs = (facts.find((x) => x.years != null) || {}).years;
        const first = facts.find((x) => x.add) || {};
        return { it, name: it.name, taxId: pick((x) => x.taxId) || (/^\d{8}$/.test(it.key) ? it.key : ''), address, tel: pick((x) => x.tel) || (it.found && it.found.tel) || '',
          capital: Math.max(0, ...facts.map((x) => x.capital || 0)), years: yrs == null ? null : yrs, industry: it.industry || '', src: facts.map((x) => x.label), add: first.add, b: bldgOf(address) };
      }).filter((x) => x.b)).catch((err) => { console.error('同一棟：名單池載不到', err); sameBldgLoad = null; return []; });
    }
    return sameBldgLoad;
  }
  const warnLabels = (tax, name) => {
    const t = String(tax || '').replace(/\D/g, '');
    if (t.length !== 8) return [];
    return [...(window.Exclusion ? window.Exclusion.labelsOf(t) : []), ...(window.OpenFun ? window.OpenFun.labelsOf(t, name).filter((s) => /^⚠ /.test(s)) : [])];
  };
  /** 這家（v）同一棟、同一條路附近的：{ b, same: [...], near: [...], units: Map(unit → 家數), bldgCount } */
  function pickSameBldg(v, leads) {
    const b = bldgOf(visitAddr(v));
    if (!b) return { b: null, same: [], near: [] };
    const selfTax = String(v.taxId || '').replace(/\D/g, '');
    const selfName = nameKey(v);
    const out = []; const seen = new Set();
    const units = new Map();
    const push = (x) => {
      if (!x.b || !samePlace(x.b, b)) return;
      const d = Math.abs(x.b.no - b.no);
      if (d > SAME_BLDG_NEAR) return;
      const k = x.tax || x.name;
      if (seen.has(k)) return;
      seen.add(k);
      if (d === 0) units.set(x.b.unit, (units.get(x.b.unit) || 0) + 1);
      if ((x.tax && x.tax === selfTax) || (selfName && nameKey({ company: x.name }) === selfName)) return;
      if (x.skip) return;
      out.push({ ...x, d });
    };
    const mineTax = new Set();
    allViews().forEach((m) => {
      if (m.id === v.id) return;
      const tax = String(m.taxId || '').replace(/\D/g, '');
      if (tax.length === 8) mineTax.add(tax);
      const skip = offLimits(m) || m.outcome === 'blocked' || warnLabels(tax, m.company).length > 0;
      push({ mine: m, name: m.company, tax, b: bldgOf(m.addressActual || m.address), skip });
    });
    leads.forEach((x) => {
      const tax = String(x.taxId || '').replace(/\D/g, '');
      if (x.it.mine || (tax && mineTax.has(tax))) return;   // 名單上有的，上面已經用名單那筆
      const skip = x.it.old || (window.deletedCompany && window.deletedCompany(x.name, tax)) || (window.srcHidden && window.srcHidden(tax))
        || (x.it.signals || []).some((s) => /^⚠ /.test(s)) || warnLabels(tax, x.name).length > 0;
      push({ lead: x, name: x.name, tax, b: x.b, skip });
    });
    const scoreOf = (x) => {
      if (x.mine) return x.mine.chance === 'yes' ? 0 : (x.mine.phones || []).length ? 1 : 2;   // 名單上的先
      const capOk = !x.lead.capital || (x.lead.capital >= 5e6 && x.lead.capital < 5e8);
      return (x.lead.tel ? 3 : 5) + (capOk ? 0 : 1);   // 再來找名單有電話的、資本額在 500 萬～5 億的
    };
    const parity = (x) => (x.b.no % 2 === b.no % 2 ? 0 : 1);
    const same = out.filter((x) => x.d === 0).sort((p, q) => scoreOf(p) - scoreOf(q) || String(p.b.floor).localeCompare(String(q.b.floor), 'zh-Hant', { numeric: true }) || p.name.localeCompare(q.name, 'zh-Hant'));
    const near = out.filter((x) => x.d > 0).sort((p, q) => parity(p) - parity(q) || p.d - q.d || scoreOf(p) - scoreOf(q) || p.name.localeCompare(q.name, 'zh-Hant'));
    return { b, same, near, units, bldgCount: [...units.values()].reduce((s, n) => s + n, 0) };
  }
  window.pickSameBldgFor = async (company) => {   // 測試用：名單上這家同一棟、附近的名稱
    const v = allViews().find((x) => x.company === company);
    if (!v) return null;
    const r = pickSameBldg(v, await sameBldgLeads());
    return { same: r.same.map((x) => x.name), near: r.near.map((x) => `${x.name}|${x.d}`), many: r.same.filter((x) => (r.units.get(x.b.unit) || 0) >= SAME_BLDG_UNIT_MANY).map((x) => x.name) };
  };
  function sameBldgRow(x, from, units) {
    const many = (units && units.get(x.b.unit)) || 0;
    const where = [x.b.sub ? `之${x.b.sub}` : '', x.b.floor].filter(Boolean).join(' ') || '樓層沒寫';
    const diff = x.d ? `${x.b.no} 號（差 ${x.d} 號${x.d % 2 === 0 ? '・同一側' : '・對面'}）` : where;
    if (x.mine) {
      const m = x.mine;
      const status = m.chance === 'yes' ? '有機會' : m.lastDate ? `打過（${calMd(m.lastDate)}）` : (m.phones || []).length ? '沒打過' : '沒電話';
      return el('div', { className: 'nearby-row bldg-row is-mine' }, [
        el('span', { className: 'badge badge-up', textContent: '名單上' }),
        el('button', { className: 'link-btn walkin-name', type: 'button', textContent: m.company, onclick: () => openDetail(m.id) }),
        el('span', { className: `badge ${m.chance === 'yes' ? 'badge-chance-yes' : 'badge-ind'}`, textContent: status }),
        el('span', { className: 'muted', textContent: [diff, m.capital ? `資本額 ${kComma(m.capital)} 仟` : ''].filter(Boolean).join('・') }),
        ...telLinks(m, 1),
        x.d ? navLink(from, m.addressActual || m.address) : '',
        logBtn(m),
      ]);
    }
    const c = x.lead;
    const capOk = !c.capital || (c.capital >= 5e6 && c.capital < 5e8);
    return el('div', { className: 'nearby-row bldg-row' }, [
      el('span', { className: 'badge badge-ind', textContent: c.src[0] || '名單池' }),
      el('button', { className: 'link-btn walkin-name', type: 'button', textContent: `${c.name} ▸`, 'aria-expanded': 'false', title: '看這家的資料（負責人、資本額、做什麼…）', onclick: (e) => toggleWalkInInfo(e.currentTarget, c) }),
      copyDot(c.name, `複製公司名稱 ${c.name}`, `已複製：${c.name}`),
      many >= SAME_BLDG_UNIT_MANY ? el('span', { className: 'badge badge-warn', textContent: `⚠ 可能是登記地址（同號同樓 ${many} 家）`, title: '同一個門牌、同一層登記了很多家，多半是會計師事務所或商務中心，人不一定在這裡' }) : '',
      el('span', { className: 'muted', textContent: [diff, c.capital ? `資本額 ${chattelMoney(c.capital)}${capOk ? '' : '（不在 500 萬～5 億）'}` : '', c.years != null ? `成立 ${c.years} 年` : ''].filter(Boolean).join('・') }),
      c.tel ? el('span', { className: 'tel-group' }, [el('a', { className: 'tel', href: `tel:${String(c.tel).replace(/[^\d+#]/g, '')}`, textContent: `📞 ${c.tel}` }),
        copyDot(String(c.tel).replace(/[^\d#]/g, ''), `複製電話 ${c.tel}`, `已複製 ${String(c.tel).replace(/[^\d#]/g, '')}`)]) : el('span', { className: 'muted', textContent: '沒電話' }),
      x.d ? navLink(from, c.address) : '',
      c.add ? el('button', { className: 'btn btn-tiny', type: 'button', textContent: '加入名單', onclick: async (e) => { e.target.disabled = true; try { await c.add(); e.target.textContent = '已加入'; } catch (err) { e.target.disabled = false; } } }) : '',
      el('div', { className: 'walkin-info', hidden: true }),
    ]);
  }
  /** 行事曆那一列底下展開的「同一棟」 */
  function sameBldgPanel(v) {
    const host = el('div', { className: 'bldg-panel' }, [el('p', { className: 'muted', textContent: '比對同一棟中…（第一次要下載名單池的資料，會久一點）' })]);
    sameBldgLeads().then((leads) => {
      host.textContent = '';
      const r = pickSameBldg(v, leads);
      if (!r.b) { host.append(el('p', { className: 'muted', textContent: '這家的地址沒寫到幾號，比不出同一棟。' })); return; }
      const from = visitAddr(v);
      const here = `${r.b.street}${r.b.no}號`;
      const mineN = r.same.filter((x) => x.mine).length;
      host.append(el('div', { className: 'cal-cap', textContent: `🏢 同一棟（${here}）：${r.same.length ? `名單上 ${mineN} 家、名單池 ${r.same.length - mineN} 家` : '沒有其他可以拜訪的'}` }));
      if (r.bldgCount >= 20) host.append(el('p', { className: 'bldg-warn', textContent: `⚠ 這個門牌登記了 ${r.bldgCount} 家，可能是商辦大樓或商務中心；標「可能是登記地址」的人不一定在這裡，先打電話問。` }));
      else if (r.same.length) host.append(el('p', { className: 'muted walkin-tip', textContent: '名單上的先、有電話的先。拜訪完上下樓順路進去，或先打一通「我剛好在你們樓下」。' }));
      r.same.forEach((x) => host.append(sameBldgRow(x, from, r.units)));
      if (r.near.length) {
        const det = el('details', { className: 'bldg-near' }, [el('summary', { textContent: `📍 同一條路附近（前後 ${SAME_BLDG_NEAR} 號內，${r.near.length} 家）` })]);
        let shown = 0;
        const more = el('button', { className: 'btn walkin-more', type: 'button' });
        const drawMore = (n) => {
          r.near.slice(shown, shown + n).forEach((x) => more.before(sameBldgRow(x, from)));
          shown = Math.min(r.near.length, shown + n);
          more.hidden = shown >= r.near.length;
          more.textContent = `看更多（還有 ${r.near.length - shown} 家）`;
        };
        more.onclick = () => drawMore(10);
        det.append(el('p', { className: 'muted walkin-tip', textContent: '同一側（單雙號一樣）、號碼近的先。' }), more);
        det.ontoggle = () => { if (det.open && !shown) drawMore(10); };
        host.append(det);
      }
    });
    return host;
  }
  /** 行事曆每一列的「🏢 同一棟」：點了在那一列底下展開，再點收起來 */
  const sameBldgBtn = (x) => el('button', { className: 'btn btn-tiny bldg-btn', type: 'button', textContent: '🏢 同一棟', 'aria-expanded': 'false', title: '同一個門牌（不管幾樓）登記的其他公司，名單上和名單池的都列', onclick: (e) => {
    const btn = e.currentTarget; const row = btn.closest('.cal-row');
    const open = row.nextElementSibling && row.nextElementSibling.classList.contains('bldg-panel') ? row.nextElementSibling : null;
    if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
    row.after(sameBldgPanel(/號/.test(visitAddr(x.at)) ? x.at : x.v));   // 版本 751：約在別的門牌就找那一棟 btn.setAttribute('aria-expanded', 'true');
  } });

  /*
   * 行事曆那天的行程小卡（版本 588 的旅遊手帳；版本 671 換圖）。
   * 使用者 2026/12/26：「行事曆這邊的拜訪圖我看不出是什麼東西」→「我想要向你做的熱氣球等這樣的物件在拜訪圖裡」，看了樣張選「照片小卡」。
   * 每場一張小卡：上面一張清楚的照片（熱氣球、帆船、棕櫚沙洲、跑車、樹下看海、遠方的城市，同一家固定同一張，
   * 白天／黃昏／夜晚跟著時間換；圖由 tools/real-art/blender/ 光線追蹤算好，不會動），照片上標這趟是拜訪、庶務還是留名片，
   * 下面寫幾點、哪家、哪一區；去過的蓋「到此一遊」章。點小卡打開那家。只是畫面，不改任何紀錄。
   */
  const JR_PICS = ['balloon', 'boat', 'isle', 'car', 'palm', 'city'];
  const JR_KIND = { visit: ['🚗', '拜訪'], errand: ['📋', '庶務'], card: ['🪪', '留名片'], stood: ['🐦', '放鳥'] };
  function journalStrip(iso, items) {
    if (!items.length) return '';
    const hash = (t) => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
    let tod = 'dusk'; try { if (window.StreetFilm && window.StreetFilm.todNow) tod = window.StreetFilm.todNow(); } catch (e) { tod = 'dusk'; }
    const strip = el('div', { className: 'jr-strip', 'aria-label': '這天的行程' });
    const used = new Set();
    items.forEach((x) => {
      // 同一家固定同一張；同一天盡量不重複（撞到就往下一張找）
      let n = hash(x.v.id || x.v.company) % JR_PICS.length;
      for (let i = 0; i < JR_PICS.length && used.has(n); i += 1) n = (n + 1) % JR_PICS.length;
      used.add(n);
      const kind = x.kind !== 'errand' ? x.kind : (x.card || /名片/.test(String((x.log && x.log.text) || x.note || '')) ? 'card' : 'errand');
      const [ico, name] = JR_KIND[kind];
      const card = el('button', { className: `jr-card is-${kind}${x.done ? ' is-done' : ''}${x.done && iso === todayISO() ? ' is-new' : ''}`, type: 'button', title: `打開 ${x.v.company}`, onclick: () => openDetail(x.v.id) }, [
        el('span', { className: 'jr-photo', style: `background-image:url("assets/img/real/card/${JR_PICS[n]}-${tod}.webp?v=${APP_VERSION}")` }, [
          el('span', { className: 'jr-kind', textContent: `${ico} ${name}` }),
        ]),
        el('span', { className: 'jr-cap' }, [
          el('b', { textContent: x.time || x.arrive || '時間未定' }),
          el('span', { className: 'jr-co', textContent: String(x.v.company || '').replace(/(股份)?有限公司$/, '') }),
          x.at.district ? el('small', { textContent: `📍 ${x.at.district}` }) : '',
        ]),
        x.done ? el('span', { className: 'jr-stamp' }, [el('b', { textContent: kind === 'stood' ? '放鳥' : '到此一遊' }), el('small', { textContent: calMd(iso) })]) : '',
      ]);
      strip.append(card);
    });
    return strip;
  }

  function calAgenda(iso, list) {
    const H = window.Holidays;
    const box = el('div', { className: 'cal-agenda' });
    const planned = routeOrder(list.filter((x) => !x.done));
    const done = list.filter((x) => x.done && x.kind !== 'stood');
    const stood = list.filter((x) => x.kind === 'stood');
    const off = H ? H.holidayName(iso) : '';
    // 版本 597：拜訪、庶務分開講（「不然都混在一起」）
    const split = (arr) => {
      const e = arr.filter((x) => x.kind === 'errand' && !x.card).length;
      const c = arr.filter((x) => x.kind === 'errand' && x.card).length;   // 版本 599：留名片／收件另外講
      return e || c ? `（拜訪 ${arr.length - e - c}${e ? `・庶務 ${e}` : ''}${c ? `・留名片 ${c}` : ''}）` : '';
    };
    const what = list.length
      ? [planned.length ? `要跑 ${planned.length} 家${split(planned)}` : '', done.length ? `去過 ${done.length} 家${split(done)}` : '', stood.length ? `放鳥 ${stood.length} 家` : ''].filter(Boolean).join('，')
      : off ? `${off}，沒排拜訪` : '沒排拜訪';
    box.append(el('div', { className: 'cal-agenda-head' }, [
      el('h3', { textContent: `${calMd(iso)}（${H ? H.weekLabel(iso) : ''}）${what}` }),
      el('button', { className: 'btn btn-tiny btn-primary cal-add', type: 'button', textContent: '＋ 排拜訪／庶務', title: '直接在這一天排一家要去拜訪的客戶，或去收件、留名片、蓋章的庶務處理', onclick: () => scheduleVisit(iso) }),
    ]));
    box.append(journalStrip(iso, [...planned, ...done, ...stood]));
    const openBtn = (v, label) => el('button', { className: 'btn btn-tiny', type: 'button', textContent: label || '打開', onclick: () => openDetail(v.id) });
    const addrOf = (v) => (v.addressActual || v.address || '');
    const shortAddr = (v) => addrOf(v).replace(/^.{2,3}[市縣]/, '');
    const nameBtn = (v) => el('button', { className: 'link-btn', type: 'button', textContent: v.company, onclick: () => openDetail(v.id) });
    // 沒填出發、有抵達：寫車程算的建議出發（版本 592）
    const timesBadge = (x) => {
      if (!x.depart && !x.arrive) return '';
      const leg = !x.done ? visitLeg(iso, x.at, x.arrive, x.depart) : null;
      const dep = x.depart ? `出發 ${x.depart}` : leg && leg.depart ? `建議 ${leg.depart} 出發` : '';
      const b = el('span', { className: 'badge badge-pin', textContent: `${dep}${dep && x.arrive ? '・' : ''}${x.arrive ? `抵達 ${x.arrive}` : ''}` });
      if (leg) b.title = legText(leg);
      return b;
    };
    // 整天導航：照下面的順序串起來；兩家以上才編號
    // 一家就只列那家（列上有導航），兩家以上才串整天導航、標同區（版本 329：一天多半只跑一家，排場留給真的要跑好幾家的日子）
    const routes = planned.length > 1 ? routeLinks(planned.map((x) => addrOf(x.at))) : [];
    if (routes.length) {
      box.append(el('div', { className: 'cal-route' }, [
        ...routes.map((r) => el('a', { className: 'btn btn-tiny btn-primary', href: r.href, target: '_blank', rel: 'noopener', textContent: r.label, title: '從現在位置出發，照下面的順序一次串好（Google 地圖）' })),
        planned.length > 1 ? el('span', { className: 'muted', textContent: routes.length > 1 ? '已排順路；一段最多 4 家，跑完按下一段' : '已排順路', title: '有約時間的照時間，其他從上一站（沒有就從分公司）挑最近的' }) : '',
      ]));
    }
    let lastDist = null;
    planned.forEach((x, i) => {
      const dist = x.at.district || '沒有區';
      if (planned.length > 1 && dist !== lastDist) { box.append(el('div', { className: 'cal-cap', textContent: `🚗 ${dist}（同區排一起）` })); lastDist = dist; }
      box.append(el('div', { className: `cal-row is-visit${x.kind === 'errand' ? ' is-errand' : ''}` }, [
        planned.length > 1 ? el('span', { className: 'cal-no', textContent: String(i + 1) }) : '',
        x.kind === 'errand' ? el('span', { className: 'badge badge-errand', textContent: x.card ? '🪪 留名片' : '📋 庶務' }) : '',
        nameBtn(x.v),
        timesBadge(x),
        ...telLinks(x.v, 1),
        el('span', { className: `muted${x.place ? ' cal-place' : ''}`, textContent: x.place ? `📍 約在 ${shortAddr(x.at)}` : shortAddr(x.v), title: x.place ? `${x.place.mine ? '你填的' : `照你寫的「${x.place.say}」`}；要改按「改期」` : '' }),
        addrOf(x.at) ? navLink('', addrOf(x.at)) : '',
        logBtn(x.v),
        x.done ? '' : el('button', { className: 'btn btn-tiny', type: 'button', textContent: '🧳 小卡', title: '出門前十秒看完：誰接過、上次結果、講過什麼', onclick: () => openBrief(x.v, x) }),
        iso >= todayISO() ? fillBtn(iso, x) : '',
        sameBldgBtn(x),
        errandBtn(x),
        el('button', { className: 'btn btn-tiny cal-move', type: 'button', textContent: '改期', title: '改哪天去、出發／抵達時間', onclick: () => scheduleVisit(iso, x) }),
        // 刪除：從行事曆拿掉這次拜訪（使用者：「幫我在行事曆上新增刪除的選項」）
        el('button', { className: 'btn btn-tiny cal-del', type: 'button', textContent: '刪除', title: '從行事曆拿掉這次拜訪（取消約到拜訪，紀錄留著）', onclick: () => cancelVisit(x) }),
      ]));
      // 版本 698：這一列的「補滿這趟」開著（存完紀錄按「看名單」過來、或約到下一家重畫後）就照樣展開
      if (fillOpen && fillOpen.iso === iso && fillOpen.id === x.v.id) { try { box.append(fillPanel(iso, x.v)); } catch (e) { console.error('補滿這趟', e); } }
    });
    // 順路上門（版本 513）：今天和之後有排拜訪的日子，列拜訪地點附近沒電話的剛買／剛租公司
    if (planned.length && iso >= todayISO()) box.append(walkInSection(planned));
    if (done.length) {
      box.append(el('div', { className: 'cal-cap', textContent: '✓ 去過的' }));
      done.forEach((x) => box.append(el('div', { className: `cal-row is-done${x.kind === 'errand' ? ' is-errand' : ''}` }, [
        el('span', {}, ['✓ ', calIconEl(x), x.kind === 'errand' ? (x.card ? ' 留名片' : ' 庶務') : '']),
        nameBtn(x.v),
        timesBadge(x),
        x.note ? el('span', { className: 'muted', textContent: x.note.slice(0, 60) }) : '',
        openBtn(x.v),
        // 去過的也能改期、刪除（版本 545；使用者 12/11：「上面的範例拜訪我誤植了」「為甚麼我不能手動刪除」）：
        // 日期填錯、約的那天已經過了就掉到這裡，以前只有「打開」，拿不掉也改不了，本週／本月拜訪場數會多算
        sameBldgBtn(x),
        errandBtn(x),
        el('button', { className: 'btn btn-tiny cal-move', type: 'button', textContent: '改期', title: '日期填錯了：改哪天去、出發／抵達時間', onclick: () => scheduleVisit(iso, x) }),
        el('button', { className: 'btn btn-tiny cal-del', type: 'button', textContent: '刪除', title: '誤植的拜訪：從行事曆拿掉（取消約到拜訪，紀錄留著，不算拜訪場數）', onclick: () => cancelVisit(x) }),
      ])));
    }
    /*
     * 放鳥的另外一段：標錯了用同一個下拉改回「拜訪」；下次聯絡日、再約一次都是順手，不填也可以。
     * 沒有「改期」：改了那則的日期，這次被放鳥的紀錄就不見了，要再去是另外約一次。
     */
    if (stood.length) {
      box.append(el('div', { className: 'cal-cap', textContent: '🐦 放鳥（不算拜訪場數）' }));
      stood.forEach((x) => {
        const next = el('input', { type: 'date', className: 'stood-next', value: x.v.nextDate || '', title: '下次聯絡日：不改也可以' });
        next.onchange = async () => {
          if (!next.value || next.value === x.v.nextDate) return;
          try { await saveState(x.v.id, { nextDate: next.value, pinDate: true }); } catch (err) { console.error('放鳥後排下次聯絡', err); toast(`存不進去：${err && err.message ? err.message : err}`); return; }
          touch(); render(); scheduleSync();
          toast(`「${x.v.company}」下次聯絡 ${dateLabel(next.value)}，已固定這天`);
        };
        const again = window.Holidays ? window.Holidays.nextWorkday(addDays(todayISO(), 1)).iso : addDays(todayISO(), 1);
        box.append(el('div', { className: 'cal-row is-stood' }, [
          el('span', {}, [calIconEl(x), ' 放鳥']),
          nameBtn(x.v),
          timesBadge(x),
          ...telLinks(x.v, 1),
          el('label', { className: 'stood-next-label' }, ['下次聯絡 ', next]),
          el('button', { className: 'btn btn-tiny btn-primary cal-again', type: 'button', textContent: '再約一次', title: '另外排一場拜訪，這次放鳥照樣留著', onclick: () => scheduleVisit(again, null, x.v) }),
          logBtn(x.v),
          errandBtn(x),
          el('button', { className: 'btn btn-tiny cal-del', type: 'button', textContent: '刪除', title: '從行事曆拿掉（紀錄留著，也不算放鳥）', onclick: () => cancelVisit(x) }),
        ]));
      });
    }
    if (!list.length) box.append(el('p', { className: 'muted', textContent: '這天沒排拜訪。按「＋ 排拜訪／庶務」挑客戶直接排，或到那家「記錄這通電話」勾「🚗 約到拜訪」或「📋 庶務處理」。' }));
    return box;
  }


  /* ---------------- 詳細資料抽屜 ---------------- */

  /*
   * 附近可以順訪的（使用者：「拜訪完客戶後我想在同區找可以順訪且聯絡的客戶」）：
   * 名單上同一區的客戶，同一條路的排最前面，再照值得去的程度：有機會或談過 → 約過見面 → 打過還沒約 → 沒打過但有電話。
   * 籤只掛使用者自己標的「有機會」；談過的不另外掛籤。
   * 禁止推廣、冷名單不列。每家帶電話、導航（起點是現在這家）、記錄。
   * 勾「連找名單的也列」就把出進口廠商（有電話）、商行同區的也排進來當陌生拜訪的候選。
   * 名單上只有地址沒有座標，「附近」是用區和路名判斷。
   */
  const roadOf = (addr) => { const m = String(addr || '').replace(/台/g, '臺').replace(/\s+/g, '').match(/[\u4e00-\u9fa5]{1,8}?(路|街|大道)/); return m ? m[0] : ''; };
  // 第 0 級（談過）不另外掛籤：以前寫「有機會／談過」會跟使用者自己標的「有機會」混在一起（使用者：「把這個的有機會/談過的狀態取消掉，留下我自己主動標記的有機會」）
  const NEARBY_TIER = ['', '約過見面', '打過還沒約', '沒打過'];
  function nearbyTier(v) {
    if (v.chance === 'yes' || v.outcome === 'contacted') return 0;
    if (v.visitKind === 'yes' || state.logs.some((l) => l.recordId === v.id && isVisitLog(l))) return 1;
    if (v.lastDate || (v.outcome && v.outcome !== 'new')) return 2;
    return v.phones.length ? 3 : -1;   // 沒打過又沒電話的不列
  }
  function nearbyCustomers(r) {
    if (!r.district) return [];
    const road = roadOf(r.addressActual || r.address);
    return allViews()
      .filter((v) => v.id !== r.id && v.district === r.district && (!r.city || !v.city || v.city === r.city) && !offLimits(v) && !v.cold)
      .map((v) => ({ v, tier: nearbyTier(v), sameRoad: !!road && roadOf(v.addressActual || v.address) === road }))
      .filter((x) => x.tier >= 0)
      .sort((a, b) => Number(b.sameRoad) - Number(a.sameRoad) || a.tier - b.tier || (b.v.lastDate || '').localeCompare(a.v.lastDate || '') || a.v.company.localeCompare(b.v.company, 'zh-Hant'));
  }
  /** 「記錄」：開那家的詳細頁、捲到「記錄這通電話」、游標放進內容框（拜訪回來也記在這裡，拜訪表單拿掉了） */
  const logBtn = (v) => el('button', { className: 'btn btn-tiny', type: 'button', textContent: '記錄', title: '打開這家，直接記這通電話／這次拜訪', onclick: () => openDetail(v.id, { log: true }) });
  const navLink = (from, to) => el('a', { className: 'btn btn-tiny', href: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from || '')}&destination=${encodeURIComponent(to || '')}&travelmode=driving`, target: '_blank', rel: 'noopener', textContent: '導航', title: '從現在這家出發的 Google 地圖路線' });
  /*
   * 從「附近可以順訪的」點進另一家，看完要回得來（版本 468）。
   * 使用者 12/02：「我會在當天看約訪的客戶在哪後再找附近可以順訪的客戶名單，但我發現我點進去每看其他公司的資訊後都需要再重新再找」——
   * 以前點名稱或「記錄」就整個換成那一家的詳細頁，要回原本那家得關掉、重新找到它、再把這一段展開、再捲到剛剛的位置。
   * 現在：點出去的那一家最上面多一顆「← 回到「原本那家」附近可以順訪的名單」；按了回到原本那家，這一段自動展開、捲回剛看的那一列；
   * 這次看過的幾家在名單上標「看過」。關掉詳細頁就全部忘掉（下次打開是乾淨的）。
   */
  /*
   * 版本 691（使用者 2026/12/27「我把附近可順訪的名單往右滑掉，沒辦法回到上一層公司」）：改成一疊，一層一層回得去——
   * 甲的名單點進乙、乙的名單再點進丙：丙上面是「← 回到乙」，回到乙後上面是「← 回到甲」。
   * 手機的返回手勢／返回鍵、從左緣往右滑（polish.js）遇到有這顆按鈕的詳細頁，就是按這顆，不是整個關掉。
   */
  let nearbyStack = [];                            // [{ id, name, last }]：一路從哪幾家的名單點出來、各自最後點的是哪一家
  let nearbySeen = new Map();                      // 每一家的名單裡，這次看過哪幾家（id → Set）
  const nearbyTop = () => nearbyStack[nearbyStack.length - 1] || null;
  /*
   * 版本 702（使用者 2026/12/27「再做一個往右滑回下一層」→ 選「滑回上一層之後，想再滑一下回到剛剛那一家」）：往前一層，像瀏覽器的上一頁／下一頁。
   * 回上一層（按「← 回到…」、返回、左緣往右滑）時把剛離開的那一家記進 navFwd；在上一層從右緣往左滑（polish.js）或按「剛剛看的「某公司」→」就回到它，
   * 一層一層往前。在上一層點了別家、開了別的公司、按叉叉關掉，往前的紀錄就清掉。補滿這趟點進去的公司回到行事曆後也一樣可以滑回去。
   */
  let navFwd = [];        // [{ kind: 'nearby', id, parent } | { kind: 'fill', id, opts }]：最後一個是最近離開的
  let navHold = false;    // 正在回上一層／往前一層：這一下開的詳細頁不清掉往前的紀錄
  function navBack(entry, go) {
    const keep = navFwd;
    navHold = true; try { go(); } finally { navHold = false; }
    navFwd = keep; navFwd.push(entry);
    if (entry.kind === 'nearby' && !$('#drawer').hidden && $('#drawerBody').dataset.id === entry.parent) drawFwdBtn();
  }
  const navFwdTop = () => {
    while (navFwd.length && !state.records.some((x) => x.id === navFwd[navFwd.length - 1].id)) navFwd.pop();   // 那一家被刪了就跳過
    const f = navFwd[navFwd.length - 1]; if (!f) return null;
    const open = !$('#drawer').hidden; const cur = open ? $('#drawerBody').dataset.id : '';
    if (f.kind === 'nearby') return open && cur === f.parent ? f : null;
    return !open ? f : null;
  };
  function navForward() {
    const f = navFwdTop(); if (!f) return false;
    navFwd.pop(); const keep = navFwd;
    navHold = true;
    try {
      if (f.kind === 'nearby') { const r = allViews().find((x) => x.id === f.parent); const v = allViews().find((x) => x.id === f.id); if (r && v) openFromNearby(r, v); }
      else openDetail(f.id, f.opts);
    } finally { navHold = false; }
    navFwd = keep;
    return true;
  }
  function drawFwdBtn() {
    const body = $('#drawerBody'); const old = body.querySelector(':scope > .detail-fwd'); if (old) old.remove();
    const f = navFwdTop(); if (!f || f.kind !== 'nearby') return;
    const v = state.records.find((x) => x.id === f.id);
    const btn = el('button', { className: 'btn btn-tiny detail-fwd', type: 'button', textContent: `剛剛看的「${v.company}」→`, title: '回到剛剛離開的那一家（手機：從右邊邊緣往左滑）', onclick: () => navForward() });
    const after = body.querySelector(':scope > .detail-back') || body.querySelector(':scope > .next-hint');
    if (after) after.after(btn); else body.prepend(btn);
  }
  window.NavFwd = { can: () => !!navFwdTop(), go: () => navForward() };
  function openFromNearby(r, v, opts) {
    if (!navHold) navFwd = [];   // 自己點了名單上的一家：往前的紀錄清掉
    if (!nearbySeen.has(r.id)) nearbySeen.set(r.id, new Set());
    nearbySeen.get(r.id).add(v.id);
    const top = nearbyTop();
    if (top && top.id === r.id) top.last = v.id;
    else nearbyStack.push({ id: r.id, name: r.company, last: v.id });
    openDetail(v.id, opts);
  }
  function nearbySection(r) {
    const origin = r.addressActual || r.address || '';
    const list = nearbyCustomers(r);
    const det = el('details', { className: 'detail-section nearby' });
    det.append(el('summary', {}, [el('h3', { textContent: `附近可以順訪的（${r.district || '沒有區'}${list.length ? `，名單上 ${list.length} 家` : ''}）` })]));
    if (!r.district) { det.append(el('p', { className: 'muted', textContent: '這家的地址看不出在哪一區，沒辦法找附近的。' })); return det; }
    const host = el('div');
    if (!list.length) host.append(el('p', { className: 'muted', textContent: `名單上沒有其他在${r.district}、可以打的客戶。` }));
    // 版本 596：這一段預設收著，一列一列（電話、導航鈕）等展開才畫——同區上百家時，每開一次詳細頁都要先畫好幾百顆按鈕，加入名單時會卡
    let drawn = false;
    const drawRows = () => { if (drawn) return; drawn = true; list.forEach(({ v, tier, sameRoad }) => {
      const visit = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '記錄', title: '打開這家，直接記這通電話／這次拜訪（上面有一顆可以回到這份名單）', onclick: () => openFromNearby(r, v, { log: true }) });
      const seen = !!(nearbySeen.get(r.id) && nearbySeen.get(r.id).has(v.id));
      const row = el('div', { className: `nearby-row${seen ? ' is-seen' : ''}` }, [
        el('button', { className: 'link-btn nearby-name', type: 'button', textContent: v.company, onclick: () => openFromNearby(r, v) }),
        seen ? el('span', { className: 'badge badge-seen', textContent: '看過' }) : '',
        sameRoad ? el('span', { className: 'badge badge-up', textContent: '同一條路' }) : '',
        NEARBY_TIER[tier] ? el('span', { className: 'badge badge-ind', textContent: NEARBY_TIER[tier] }) : '',
        v.chance === 'yes' ? el('span', { className: 'badge badge-chance-yes', textContent: '有機會' }) : '',
        el('span', { className: 'muted', textContent: (v.addressActual || v.address || '').replace(/^.{2,3}[市縣]/, '') }),
        ...telLinks(v, 1),
        navLink(origin, v.addressActual || v.address),
        visit,
      ]);
      row.dataset.nearbyId = v.id;
      host.append(row);
    }); };
    det.drawRows = drawRows;
    det.append(el('p', { className: 'muted', textContent: '同一區的客戶，同一條路的排前面，再照有機會或談過 → 約過見面 → 打過 → 沒打過（只有你自己標的「有機會」會掛籤）。先打一通「我剛好在附近，方便過去一下嗎」。禁止推廣、冷名單不列。' }), host);
    // 連找名單的也列：出進口廠商（有電話）、商行同區的，當陌生拜訪的候選
    let leadsOn = false;
    try { leadsOn = localStorage.getItem('nearby-leads') === '1'; } catch (e) { leadsOn = false; }
    const box = el('input', { type: 'checkbox', checked: leadsOn });
    const leadsHost = el('div', { className: 'nearby-leads' });
    const drawLeads = async () => {
      leadsHost.textContent = '';
      if (!box.checked) return;
      leadsHost.append(el('p', { className: 'muted', textContent: '載清冊中…' }));
      const got = [];
      for (const [mod, key] of [[window.Trade, 'Trade'], [window.Biz, 'Biz']]) {
        if (mod && mod.nearby) { try { got.push(...await mod.nearby(r.district, 20)); } catch (err) { console.error(`${key} 附近的載不到`, err); } }
      }
      const road = roadOf(origin);
      got.forEach((x) => { x.sameRoad = !!road && roadOf(x.address) === road; });
      // 出進口廠商的清冊沒有行業，用統編對稅籍主行業補「做什麼」（載不到就不顯示那一行）
      if (window.TaxInd && window.TaxInd.ensureData) { try { await window.TaxInd.ensureData(); } catch (e) { /* 沒稅籍檔就不補 */ } }
      got.forEach((x) => { if (!x.industry && window.TaxInd && window.TaxInd.codeOf && /^\d{8}$/.test(String(x.taxId || ''))) { const code = window.TaxInd.codeOf(x.taxId); if (code) x.industry = window.TaxInd.nameOf(code) || ''; } });
      got.sort((a, b) => Number(b.sameRoad) - Number(a.sameRoad) || Number(!!b.tel) - Number(!!a.tel) || a.name.localeCompare(b.name, 'zh-Hant'));
      leadsHost.textContent = '';
      if (!got.length) { leadsHost.append(el('p', { className: 'muted', textContent: `名單池裡沒有在${r.district}、還不在名單上的。` })); return; }
      got.forEach((x) => {
        leadsHost.append(el('div', { className: 'nearby-row' }, [
          el('span', { className: 'badge badge-ind', textContent: x.kind }),
          // 版本 560（使用者 12/16：「我想點公司名字就能看到資本額那些」）：跟行事曆「順路可以進去」一樣，點公司名在這一列底下展開
          // 統編、負責人（當場查商工登記）、資本額、成立幾年、做什麼、地址、Google 搜尋／地圖；只是看，不用先加入名單
          el('button', { className: 'link-btn walkin-name', type: 'button', textContent: `${x.name} ▸`, 'aria-expanded': 'false', title: '看這家的資料（負責人、資本額、成立幾年…）', onclick: (e) => toggleWalkInInfo(e.currentTarget, x) }),
          // 複製鈕（使用者：「幫我新增複製鈕」）：公司名稱、電話各一顆，跟名單卡片一樣
          copyDot(x.name, `複製公司名稱 ${x.name}`, `已複製：${x.name}`),
          x.sameRoad ? el('span', { className: 'badge badge-up', textContent: '同一條路' }) : '',
          el('span', { className: 'muted', textContent: [x.note, String(x.address || '').replace(/^.{2,3}[市縣]/, '')].filter(Boolean).join('・') }),
          x.tel ? el('span', { className: 'tel-group' }, [el('a', { className: 'tel', href: `tel:${x.tel.replace(/[^\d+#]/g, '')}`, textContent: `📞 ${x.tel}` }),
            copyDot(x.tel.replace(/[^\d#]/g, ''), `複製電話 ${x.tel}`, `已複製 ${x.tel.replace(/[^\d#]/g, '')}`)]) : el('span', { className: 'muted', textContent: '沒電話' }),
          navLink(origin, x.address),
          el('button', { className: 'btn btn-tiny', type: 'button', textContent: '加入名單', onclick: async (e) => { e.target.disabled = true; try { await x.add(); } finally { e.target.textContent = '已加入'; } } }),
          el('div', { className: 'walkin-info', hidden: true }),
        ]));
      });
    };
    box.onchange = () => { try { localStorage.setItem('nearby-leads', box.checked ? '1' : '0'); } catch (e) { /* 無痕 */ } drawLeads(); };
    det.append(el('label', { className: 'nearby-leads-toggle' }, [box, ' 連名單池的也列（出進口廠商有電話的、商行；同區、還不在名單上的）']), leadsHost);
    det.ontoggle = () => { if (det.open) drawRows(); if (det.open && box.checked && !leadsHost.childElementCount) drawLeads(); };
    return det;
  }

  /*
   * 補滿同一趟（版本 698；使用者 2026/12/27 看了顧問會議的建議：「1和3都先做其他等1/11」）。
   * 約到一場拜訪的當下，就把那天那一帶還沒約的客戶列出來，每家附一句可以照念的話（「我那天下午剛好在附近，兩點或四點哪個方便」），
   * 趁還在打電話把同一趟約成兩三場。以前的「附近可以順訪的」是出門後才看；這裡提前到約訪當下。
   *   - 誰：名單上同一區（同一條路排最前）＋行政區中心 5 公里內的鄰區；有電話、不是禁止推廣／冷名單、沒有已經約好的拜訪、那天還沒排到的。
   *         順序沿用附近順訪那一套（nearbyTier：有機會或談過 → 約過見面 → 打過 → 沒打過）。名單池同區有電話的按了才載（當補充）。
   *   - 幾點：那天行事曆上已經排的行程各佔 1 小時（Travel.MEETING），前後加上兩地車程（Travel.estimate 照區估，跟行事曆同一套）與停車 10 分；
   *         09:00～17:00 每半小時一格、避開 12:00～13:00、今天的話要一小時後；挑離這場最近的兩個空檔（至少隔一小時）。
   *         這場沒填幾點就不報時間，只問上午或下午。
   *   - 入口：存完紀錄（勾了約到拜訪）畫面下方那張卡多一列「看名單」；行事曆那天每一列的「🧲 補滿這趟」。
   * 只是列出來給他打：不寫資料、不改狀態、不動下次聯絡日與每日新名單。
   */
  const FILL_FROM = 9 * 60; const FILL_TO = 17 * 60; const FILL_LUNCH = [12 * 60, 13 * 60];
  const FILL_STEP = 30; const FILL_NEAR_KM = 5; const FILL_SHOW = 6;
  let fillOpen = null;   // { iso, id }：行事曆上哪一列的「補滿這趟」開著（重畫後照樣開著）
  const FILL_NUM = ['十二', '一', '兩', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
  /** 分鐘數 → 念得出來的時間：「上午十點半」「下午兩點」；bare＝不帶上午／下午 */
  function fillSay(min, bare) {
    const h = Math.floor(min / 60); const half = min % 60 >= 30;
    const part = h < 12 ? '上午' : h === 12 ? '中午' : '下午';
    return `${bare ? '' : part}${FILL_NUM[h % 12]}點${half ? '半' : ''}`;
  }
  const fillDayWord = (iso) => (iso === todayISO() ? '今天' : iso === addDays(todayISO(), 1) ? '明天' : `${calMd(iso)}${window.Holidays ? `（${window.Holidays.weekLabel(iso)}）` : ''}`);
  /** 那天已經排的行程（還沒去的、有時間的）：[{ id, start, end, xy }] */
  function fillBusy(iso) {
    const T = window.Travel;
    return (calEvents().get(iso) || []).filter((x) => !x.done).map((x) => ({ id: x.v.id, start: T ? T.toMin(x.arrive || x.depart) : null, xy: districtXY(x.at) }))
      .filter((b) => b.start != null).map((b) => ({ ...b, end: b.start + T.MEETING }));
  }
  /** 這家那天排得進去的時間（分鐘數，由早到晚） */
  function fillSlots(iso, xy, busy) {
    const T = window.Travel; if (!T) return [];
    const out = [];
    const d = new Date();
    const floor = iso === todayISO() ? d.getHours() * 60 + d.getMinutes() + 60 : 0;
    const drive = (a, b) => T.estimate(a, b) || 20;   // 看不出在哪一區的當 20 分
    for (let s = FILL_FROM; s <= FILL_TO; s += FILL_STEP) {
      if (s < floor || (s >= FILL_LUNCH[0] && s < FILL_LUNCH[1])) continue;
      const ok = busy.every((b) => s + T.MEETING + drive(xy, b.xy) + T.BUFFER <= b.start || s >= b.end + drive(b.xy, xy) + T.BUFFER);
      if (ok) out.push(s);
    }
    return out;
  }
  /** 挑兩個要報給對方的時間：離這場最近的先，兩個至少隔一小時；回 [早, 晚] */
  function fillPick(slots, anchor) {
    if (!slots.length) return [];
    const mid = anchor != null ? anchor : 14 * 60;
    const near = [...slots].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
    const first = near[0];
    const second = near.find((s) => Math.abs(s - first) >= 60);
    return (second != null ? [first, second] : [first]).sort((a, b) => a - b);
  }
  /** 可以照念的那一句 */
  function fillLine(iso, place, picks, anchor) {
    const day = fillDayWord(iso);
    if (anchor == null) return `我${day}剛好會到${place}附近，上午或下午哪個時間方便，我順道過去拜訪一下？`;
    if (!picks.length) return '';
    const part = (m) => (m < 12 * 60 ? '上午' : m < 13 * 60 ? '中午' : '下午');
    const same = picks.length === 2 && part(picks[0]) === part(picks[1]);
    const when = same ? `${part(picks[0])}` : '';
    const say = picks.map((m) => fillSay(m, same)).join('或');
    return `我${day}${when}剛好在${place}附近，${say}${picks.length === 2 ? '哪個方便' : '方便嗎'}，我順道過去拜訪一下？`;
  }
  /**
   * 這一場（iso 那天去 v）可以一起約的：{ place, anchor, busy, list: [{ v, same, sameRoad, km, min, tier, picks, line }] }
   */
  function fillTrip(iso, v) {
    const T = window.Travel;
    const evs = (calEvents().get(iso) || []).filter((x) => !x.done);
    const me = evs.find((x) => x.v.id === v.id) || null;
    const anchor = me && T ? T.toMin(me.arrive || me.depart) : null;
    const busy = fillBusy(iso);
    const at = (me && me.at) || v;   // 版本 740：約在別的地方就找那附近的
    const axy = districtXY(at);
    const road = roadOf(visitAddr(at));
    const today = todayISO();
    const taken = new Set();   // 那天已經排到的（連同老闆的幾家）
    evs.forEach((x) => { taken.add(x.v.id); groupMembers(x.v).forEach((m) => taken.add(m.id)); });
    groupMembers(v).forEach((m) => taken.add(m.id)); taken.add(v.id);
    const place = at.district || '那';
    const list = allViews()
      .filter((c) => !taken.has(c.id) && !offLimits(c) && !c.cold && c.phones.length && !(visitBooked(c) && c.nextDate >= today))
      .map((c) => {
        const same = !!at.district && c.district === at.district && (!at.city || !c.city || c.city === at.city);
        const xy = same ? axy : districtXY(c);
        const km = same ? 0 : (axy && xy ? kmBetween(axy, xy) : Infinity);
        return { v: c, same, km, xy, tier: nearbyTier(c), sameRoad: same && !!road && roadOf(visitAddr(c)) === road };
      })
      .filter((x) => x.tier >= 0 && (x.same || x.km <= FILL_NEAR_KM))
      .sort((a, b) => Number(b.sameRoad) - Number(a.sameRoad) || Number(b.same) - Number(a.same) || a.km - b.km || a.tier - b.tier
        || (b.v.lastDate || '').localeCompare(a.v.lastDate || '') || a.v.company.localeCompare(b.v.company, 'zh-Hant'));
    list.forEach((x) => {
      x.min = T ? (T.estimate(axy, x.xy) || 0) : 0;
      x.picks = anchor != null ? fillPick(fillSlots(iso, x.xy, busy), anchor) : [];
      x.line = fillLine(iso, place, x.picks, anchor);
    });
    return { at, place, anchor, busy, list };
  }
  window.fillTripOf = (iso, id) => { const v = allViews().find((r) => r.id === id); if (!v) return null; const f = fillTrip(iso, v); return { place: f.place, anchor: f.anchor, list: f.list.map((x) => ({ company: x.v.company, same: x.same, sameRoad: x.sameRoad, picks: x.picks.map((m) => window.Travel.toHm(m)), line: x.line })) }; };   // 測試用
  function openFill(iso, id) {
    fillOpen = { iso, id };
    hideReadCard();
    openCalendar(iso);
    requestAnimationFrame(() => { const p = $('.fill-panel'); if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  }
  /** 行事曆那一列底下展開的「補滿這趟」 */
  function fillPanel(iso, v) {
    const T = window.Travel;
    const f = fillTrip(iso, v);
    const host = el('div', { className: 'bldg-panel fill-panel' });
    const sameN = f.list.filter((x) => x.same).length;
    host.append(el('div', { className: 'cal-cap', textContent: `🧲 補滿這一趟：${fillDayWord(iso)}${f.anchor != null ? ` ${T.toHm(f.anchor)}` : ''} 去${shortCo(v.company)}，${f.place}一帶還沒約的 ${f.list.length} 家${f.list.length - sameN ? `（同區 ${sameN}、鄰區 ${f.list.length - sameN}）` : ''}` }));
    host.append(el('p', { className: 'muted walkin-tip', textContent: f.anchor != null
      ? '趁現在一起約。每家底下那句可以照念；時間照那天行事曆的空檔算（一場抓 1 小時＋車程照區估＋停車 10 分），約到了記在那家，這裡的時間會跟著重排。'
      : '趁現在一起約。這場還沒填幾點，所以只問上午或下午；按這一列的「改期」填了抵達時間，就會算出可以報的時間。' }));
    const rowOf = (x) => {
      const open = (log) => openDetail(x.v.id, { log, fill: { iso, id: v.id, company: v.company, line: x.line, picks: x.picks } });
      const row = el('div', { className: 'nearby-row fill-row' }, [
        el('button', { className: 'link-btn nearby-name', type: 'button', textContent: x.v.company, onclick: () => open(false) }),
        x.sameRoad ? el('span', { className: 'badge badge-up', textContent: '同一條路' }) : '',
        !x.same ? el('span', { className: 'badge badge-ind', textContent: `${x.v.district || '鄰區'}・車程約 ${x.min || 20} 分` }) : '',
        NEARBY_TIER[x.tier] ? el('span', { className: 'badge badge-ind', textContent: NEARBY_TIER[x.tier] }) : '',
        x.v.chance === 'yes' ? el('span', { className: 'badge badge-chance-yes', textContent: '有機會' }) : '',
        ...telLinks(x.v, 1),
        el('button', { className: 'btn btn-tiny', type: 'button', textContent: '記錄', title: '打開這家記這通電話；約到了可以一鍵帶入這一天', onclick: () => open(true) }),
        el('p', { className: `fill-line${x.line ? '' : ' is-full'}`, textContent: x.line ? `💬「${x.line}」` : '這天的空檔排不進這家了（行程太滿或太晚）' }),
      ]);
      return row;
    };
    let shown = 0;
    const more = el('button', { className: 'btn walkin-more', type: 'button' });
    const draw = (n) => {
      f.list.slice(shown, shown + n).forEach((x) => more.before(rowOf(x)));
      shown = Math.min(f.list.length, shown + n);
      more.hidden = shown >= f.list.length;
      more.textContent = `看更多（還有 ${f.list.length - shown} 家）`;
    };
    more.onclick = () => draw(10);
    host.append(more);
    if (f.list.length) draw(FILL_SHOW); else { more.hidden = true; host.append(el('p', { className: 'muted', textContent: `名單上沒有其他在${f.place}一帶、有電話又還沒約的客戶。` })); }
    // 名單池同區有電話的：按了才載（跟「附近可以順訪的」同一份來源）
    if (f.at.district) {
      const pool = el('div', { className: 'nearby-leads' });
      const btn = el('button', { className: 'btn btn-tiny fill-pool', type: 'button', textContent: `＋ 名單池裡${f.at.district}有電話的也列` });
      btn.onclick = async () => {
        btn.disabled = true; btn.textContent = '載名單池中…';
        const got = [];
        for (const mod of [window.Trade, window.Biz]) { if (mod && mod.nearby) { try { got.push(...await mod.nearby(f.at.district, 20)); } catch (err) { console.error('補滿這趟：名單池載不到', err); } } }
        const road = roadOf(visitAddr(f.at));
        const list = got.filter((c) => c.tel).map((c) => ({ c, sameRoad: !!road && roadOf(c.address) === road })).sort((a, b) => Number(b.sameRoad) - Number(a.sameRoad) || a.c.name.localeCompare(b.c.name, 'zh-Hant'));
        btn.remove();
        if (!list.length) { pool.append(el('p', { className: 'muted', textContent: `名單池裡沒有在${f.at.district}、有電話又還不在名單上的。` })); return; }
        const picks = f.anchor != null ? fillPick(fillSlots(iso, districtXY(f.at), f.busy), f.anchor) : [];
        const line = fillLine(iso, f.place, picks, f.anchor);
        pool.append(el('div', { className: 'cal-cap', textContent: `名單池（${f.at.district}，${list.length} 家，還沒打過的陌生公司）` }));
        list.forEach(({ c, sameRoad }) => pool.append(el('div', { className: 'nearby-row fill-row' }, [
          el('span', { className: 'badge badge-ind', textContent: c.kind }),
          el('button', { className: 'link-btn walkin-name', type: 'button', textContent: `${c.name} ▸`, 'aria-expanded': 'false', title: '看這家的資料（負責人、資本額、成立幾年…）', onclick: (e) => toggleWalkInInfo(e.currentTarget, c) }),
          sameRoad ? el('span', { className: 'badge badge-up', textContent: '同一條路' }) : '',
          el('span', { className: 'tel-group' }, [el('a', { className: 'tel', href: `tel:${String(c.tel).replace(/[^\d+#]/g, '')}`, textContent: `📞 ${c.tel}` })]),
          el('button', { className: 'btn btn-tiny', type: 'button', textContent: '加入名單', onclick: async (e) => { e.target.disabled = true; try { await c.add(); } finally { e.target.textContent = '已加入'; } } }),
          el('div', { className: 'walkin-info', hidden: true }),
          line ? el('p', { className: 'fill-line', textContent: `💬「${line}」` }) : '',
        ])));
      };
      host.append(btn, pool);
    }
    return host;
  }
  /** 行事曆每一列的「🧲 補滿這趟」：點了在那一列底下展開，再點收起來 */
  const fillBtn = (iso, x) => {
    const on = !!fillOpen && fillOpen.iso === iso && fillOpen.id === x.v.id;
    return el('button', { className: 'btn btn-tiny fill-btn', type: 'button', textContent: '🧲 補滿這趟', 'aria-expanded': String(on), title: '這天這一帶還沒約的客戶，每家附一句可以照念的話和排得進去的時間', onclick: (e) => {
      const btn = e.currentTarget; const row = btn.closest('.cal-row');
      const open = row.nextElementSibling && row.nextElementSibling.classList.contains('fill-panel') ? row.nextElementSibling : null;
      if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); fillOpen = null; return; }
      document.querySelectorAll('.fill-panel').forEach((p) => p.remove());
      document.querySelectorAll('.fill-btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      fillOpen = { iso, id: x.v.id };
      row.after(fillPanel(iso, x.v)); btn.setAttribute('aria-expanded', 'true');
    } });
  };

  /*
   * 詳細頁第一眼（版本 447）：這家做什麼、多大、為什麼被挑進來。
   * 使用者 11/19：「開 google 是看該公司做的業務跟值不值得撥打」——一個月按 Google 139 次；產業別原本收在下面的資料表、挑它的原因埋在訪談內容裡。
   * 只把已經有的資料搬到公司名底下，不另外查；沒資料的那段就不顯示。
   */
  /*
   * 這家是因為哪一類被挑進來的（版本 547；使用者 12/11 看了訊號籤盤點「合併」）：
   * 從找名單加入時記在 pickWhy { date, layer, layers, line }（noteAddChips）；每日新名單挑的看訪談內容「符合：」那串（挑的當下寫的）。
   * 摘要檔的 byLayer 照這個算各類幾家、打過、約到，一個月後就能照當時的類別看成績。
   */
  function pickWhyOf(v) {
    if (v && v.pickWhy && v.pickWhy.line) return v.pickWhy;
    if (!window.Why) return null;
    const m = String((v && v.notesRaw) || '').match(/每日新名單，符合：([^；\n]+)/);
    if (!m) return null;
    const w = window.Why.of(m[1].split('、'));
    return w.line ? { date: v.addedDate || '', layer: w.layer, layers: w.layers, line: w.line, from: 'feed' } : null;
  }
  window.pickWhyOf = pickWhyOf;   // 測試用
  /*
   * 詳細頁那張海報右上角的小圓圖（版本 699；使用者 2026/12/27「詳細頁上方的圖片也跟著換成照片」）：
   * 有放自己的照片時，跟名單卡片右下角同一套小圓照片——名單上找得到這家的卡片就用那一張（點進去是同一張），
   * 找不到（從今天要打、行事曆點進來）就照公司固定取一張。沒放照片照舊是風景小圖。照片只在這台裝置，不進 repo。
   */
  function posterPhoto(id) {
    const urls = CARD_PH.urls;
    if (!urls.length || !document.documentElement.classList.contains('has-card-photo')) return '';
    try {
      const card = [...document.querySelectorAll('.card[data-rid]')].find((c) => c.dataset.rid === String(id));
      const m = card && /url\("?(blob:[^")]+)"?\)/.exec(getComputedStyle(card).backgroundImage || '');
      if (m && urls.includes(m[1])) return m[1];
    } catch (e) { /* 取不到就照公司固定取 */ }
    let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return urls[h % urls.length];
  }
  /*
   * 詳細頁上方的小海報（版本 587；使用者 2026/12/20 對五項外觀說「都做」，第一項）：
   * 打電話前最常要看的三件事用大字放在一張海報上——負責人（開口叫得出名字）、為什麼打這家、上次講到哪。
   * 只把已經有的資料搬上來（負責人欄、pickWhy／挑它的原因、最近一則有寫內容的紀錄），不另外查；三樣都沒有就不放。
   */
  function detailPoster(r) {
    const pw = pickWhyOf(r);
    const raw = (String(r.notesRaw || '').match(/每日新名單，符合：([^；\n]+)/) || [])[1] || '';
    const why = pw && pw.line ? pw.line : raw ? raw.split('、').slice(0, 3).join('、') : '';
    const ids = new Set([r.id, ...groupMembers(r).map((m) => m.id)]);
    const last = (state.logs || []).filter((l) => ids.has(l.recordId) && !isNoteLog(l) && String(l.text || '').trim())
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAt || 0) - (a.createdAt || 0))[0];   // 日期新的先，同一天看誰後記
    const owner = String(r.owner || '').trim();
    if (!owner && !why && !last) return { el: '', why: false };
    const t = last ? String(last.text).replace(/\s+/g, ' ').trim() : '';
    const box = el('div', { className: 'detail-poster' }, [
      el('div', { className: 'dp-owner' }, owner
        ? [el('small', { textContent: '負責人' }), el('b', { textContent: owner }), r.keyman && r.keyman !== owner ? el('span', { textContent: `窗口 ${r.keyman}` }) : '']
        : [el('small', { textContent: '負責人' }), el('b', { className: 'is-none', textContent: '還不知道' })]),
      why ? el('div', { className: 'dp-why' }, [el('small', { textContent: '為什麼打' }), el('p', { textContent: why })]) : '',
      el('div', { className: 'dp-last' }, last
        ? [el('small', { textContent: `上次講到 ${calMd(last.date)}${whoLine(last) ? `・${whoLine(last).replace(/^📞 /, '')}` : ''}` }), el('p', { textContent: t.length > 60 ? `${t.slice(0, 60)}…` : t })]
        : [el('small', { textContent: '上次講到' }), el('p', { className: 'is-none', textContent: '還沒講過，這是第一通' })]),
    ].filter(Boolean));
    const pic = posterPhoto(r.id); if (pic) box.style.setProperty('--dp-pic', `url("${pic}")`);
    /*
     * 版本 703：這張海報的底色跟著「跟這家多熟」變（使用者 2026/12/27「全都做」裡的最後一項）——講過話的紀錄越多，底色從清晨的冷色一路暖到金色；
     * 成交過的是亮著燈的暖金色。只換底色（epic.css 16），不加圖、不加線、不動字；詳細頁面板本身的底不能放圖（版本 629），所以做在這張海報上。
     * 熟悉度只看已經有的紀錄：同一組（同老闆）有寫內容、不是備註的通話幾則；不另外存欄位、不改任何狀態。
     */
    const talks = (state.logs || []).filter((l) => ids.has(l.recordId) && !isNoteLog(l) && String(l.text || '').trim()).length;
    const known = r.dealWon ? 'won' : talks >= 6 ? '3' : talks >= 3 ? '2' : talks >= 1 ? '1' : '0';
    box.dataset.known = known;
    box.title = known === 'won' ? '成交過的客戶：燈常亮' : talks ? `講過 ${talks} 次：聯絡越多次，這張的底色越暖` : '還沒講過話：聯絡越多次，這張的底色越暖';
    return { el: box, why: !!why };
  }
  function detailBrief(r, opts) {
    const bornYear = window.Normalize.foundedYear(r.founded);
    const years = bornYear ? new Date().getFullYear() - bornYear : null;
    const what = [r.industry ? `做 ${r.industry}` : '', r.capital ? `資本額 ${kComma(r.capital)} 仟元${capitalScale(r) ? `（${capitalScale(r)}）` : ''}` : '',
      years != null && years >= 0 ? `成立 ${years} 年` : ''].filter(Boolean).join('・');
    const why = (String(r.notesRaw || '').match(/每日新名單，符合：([^\n]+)/) || [])[1] || '';
    const place = detailPlace(r);
    // 版本 547：先寫一句「為什麼打這家」（加入時記下的 pickWhy，或從挑它的原因算），全部原因收在底下
    const pw = pickWhyOf(r);
    // 版本 764：自己加入時打的那一句；沒打的（自己加的、兩週內）留一個小小的入口可以補
    const mw = r.myWhy ? r.myWhy.text : '';
    const mwAsk = !mw && selfAdded(r) && r.addedDate && -dayDiff(r.addedDate) <= 14;
    const mwEdit = (text, cls, title) => { const b = el('button', { className: `brief-mine-btn ${cls}`, type: 'button', textContent: text, title }); b.onclick = () => askMyWhy(r.id); return b; };
    const mine = mw ? el('p', { className: 'brief-why brief-mine' }, [el('span', { textContent: `我挑它：${mw}` }), mwEdit('改', 'is-edit', '改這一句')])
      : mwAsk ? el('p', { className: 'brief-why brief-mine is-ask' }, [mwEdit('＋ 為什麼挑這家', 'is-add', '補一句當初為什麼挑它')]) : '';
    if (!what && !why && !place && !pw && !mine) return '';
    const box = el('div', { className: 'detail-brief' }, [
      what ? el('p', { className: 'brief-what', textContent: what }) : '',
      place || '',
      mine,
      pw && pw.line && !(opts && opts.whyShown) ? el('p', { className: 'brief-why brief-why-line', textContent: `為什麼打這家：${pw.line}` }) : '',
      why ? (pw && pw.line
        ? el('details', { className: 'brief-why brief-all' }, [el('summary', { textContent: '全部訊號' }), el('span', { textContent: `挑它的原因：${why}` })])
        : el('p', { className: 'brief-why', textContent: `挑它的原因：${why}` })) : '',
    ].filter(Boolean));
    if (!what && !why && !pw && !mine && place && place.hidden) { box.hidden = true; place.addEventListener('place-ready', () => { box.hidden = false; }); }
    return box;
  }
  /*
   * 剛買／剛租廠房、辦公室（版本 520）。使用者 12/08：「為甚麼買或租廠辦或辦公室的資訊沒有在詳細頁中」——
   * 找名單卡片上有這顆籤，但加進名單時只把「第一份來源」（多半是登記清冊）的那句寫進訪談內容，產業名單、新設工廠那句沒帶到。
   * 改成打開詳細頁時用統編現查新設工廠、產業名單兩份公開資料（不寫進客戶資料），所以以前加進來的也看得到；資料還沒載好就等載好再補上。
   */
  const placeLines = (tax) => [
    ...(window.Factory && window.Factory.placeOf ? window.Factory.placeOf(tax) : []),
    ...(window.Industry && window.Industry.placeOf ? window.Industry.placeOf(tax) : []),
  ];
  /** 比地址是不是同一戶用：半形、去空白、台→臺、拿掉「○○里」「○鄰」 */
  const placeAddrKey = (a) => String(a || '').replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '').replace(/台/g, '臺')
    .replace(/([區鄉鎮])[^\d區鄉鎮路街段巷弄號]{1,3}里/, '$1').replace(/\d+鄰/, '');
  function detailPlace(r) {
    const tax = String(r.taxId || '').replace(/\D/g, '');
    if (tax.length !== 8 || !window.Factory || !window.Industry) return null;
    const p = el('div', { className: 'brief-place', hidden: true });
    const fill = () => {
      const lines = placeLines(tax);
      if (!lines.length || !p.hidden) return;
      // 版本 522（使用者 12/08「實價登錄的地址為甚麼沒有在詳細頁上」）：每一句底下帶買／租的那一戶門牌，點了開地圖；跟登記地址同一戶的寫出來
      const reg = placeAddrKey(r.addressRegistered || r.address);
      const seen = new Set();
      lines.forEach(({ text, address, note }) => {
        p.append(el('p', { className: 'brief-place-what', textContent: `🏢 ${text}` }));
        const k = placeAddrKey(address);
        if (!address || seen.has(k)) return;
        seen.add(k);
        p.append(el('p', { className: 'brief-place-addr' }, [
          '📍 這一戶：',
          el('a', { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, target: '_blank', rel: 'noopener', textContent: address }),
          reg ? el('span', { className: 'muted', textContent: k === reg ? '（就是登記地址）' : '（跟登記地址不同）' }) : '',
          note ? el('span', { className: 'muted', textContent: `　${note}` }) : '',
        ]));
      });
      p.title = '內政部實價登錄（近三年）對工廠登記／公司登記地址：這一戶成交或起租後才搬進來、登記的。沒有買方名稱，也可能是房東，電話確認';
      p.hidden = false;
      p.dispatchEvent(new Event('place-ready'));
    };
    fill();
    if (p.hidden) {
      const loads = [window.Factory.ensureData, window.Industry.ensureData].filter(Boolean).map((f) => Promise.resolve().then(f).catch(() => {}));
      Promise.all(loads).then(fill);
    }
    return p;
  }
  /*
   * 拒絕小抄（版本 546；使用者 2026/12/11 想培養「第二層思考」：客戶拒絕時不直接回，先想他為什麼這樣說、我回了他會怎麼接 →「好你試看看」）。
   * 第一通電話最常聽到的幾句（版本 556 加第五句「老闆不在」：總機／會計擋電話、不願意轉接），各三行：他可能在想什麼／直接回答他會怎麼接／建議先反問的一句。
   * 內容寫死在這裡當第一版；使用者在詳細頁按「改這張」改過的存在同步設定 objection-tips（電腦、手機一樣），不叫 AI。
   * 記錄欄可以選「他說了哪一句」＋「我回了什麼」（log.objection、log.reply，都可以不填）；
   * 有沒有約到從「🚗 約到拜訪」自己接：同一通就勾了、或之後 OBJ_MEET_DAYS 天內那家（含同老闆的）有勾的都算。
   */
  const OBJECTIONS = {
    rate: { label: '利率太高',
      think: '拿銀行的利率在比，還沒想過「銀行不給的時候怎麼辦」；也可能只是順口擋一下。',
      direct: '你解釋利率、說其實不貴 → 變成在比價，他一句「再看看」就掛了。',
      ask: '了解。請問您現在銀行那邊的額度，大概用到幾成了？' },
    nofund: { label: '不缺錢',
      think: '現在帳上夠用，不想被推銷；或是不想跟陌生人談公司的錢。',
      direct: '你說「沒關係先認識一下」→ 他覺得你在硬推，客氣地結束。',
      ask: '那很好，代表生意穩。接大單或旺季要備料的時候，資金通常怎麼調？' },
    bank: { label: '銀行額度還很多',
      think: '覺得銀行便宜又正規，借不到才會找租賃；不覺得自己需要第二條路。',
      direct: '你說「我們撥款比較快」→ 他說「銀行也很快」，變成比誰好，你比不贏。',
      ask: '那很好。銀行之外，您有沒有留一個備用額度，旺季或銀行緊縮的時候用？' },
    send: { label: '資料寄來我看看',
      think: '多半是客氣的拒絕，寄了也不會看；也可能有興趣，只是現在不方便講。',
      direct: '你說「好，寄給您」→ 寄出去就沒下文，下次打來他也忘了。',
      ask: '好的。資料種類比較多，我直接帶過去花十分鐘說明，您看週二還是週四方便？' },
    away: { label: '老闆不在',
      think: '接電話的是總機或會計，習慣把推銷電話擋掉；不一定真的不在，是不知道你是誰、轉了怕被唸。',
      direct: '你說「那幫我轉一下」或「我晚點再打」→ 他說「好」就掛了，沒問到名字和時間，下次還是同一句。',
      ask: '沒關係，不用麻煩您轉。請問怎麼稱呼您？老闆通常上午還是下午比較會在，我那時候再打；還是公司跟銀行往來的事，是財務或會計在處理？' },
  };
  const OBJ_OTHER = '其他';
  const OBJ_FIELDS = [['think', '他可能在想'], ['direct', '你直接回答，他會'], ['ask', '先反問這一句']];
  const OBJ_MEET_DAYS = 60;
  /** 小抄現在的內容：使用者改過的蓋過預設 */
  function objTips() {
    let mine = {};
    try { mine = JSON.parse(registryPref('objection-tips') || '{}') || {}; } catch (e) { mine = {}; }
    const out = {};
    Object.entries(OBJECTIONS).forEach(([k, d]) => {
      const m = mine[k] && typeof mine[k] === 'object' ? mine[k] : {};
      out[k] = { label: d.label, edited: OBJ_FIELDS.some(([f]) => typeof m[f] === 'string' && m[f].trim() && m[f].trim() !== d[f]) };
      OBJ_FIELDS.forEach(([f]) => { out[k][f] = typeof m[f] === 'string' && m[f].trim() ? m[f].trim().slice(0, 200) : d[f]; });
    });
    return out;
  }
  window.objTips = objTips;   // 測試用
  const objLabel = (k) => (OBJECTIONS[k] ? OBJECTIONS[k].label : k === 'other' ? OBJ_OTHER : '');
  /*
   * 過總機小卡（版本 585；使用者 2026/12/19 說小公司好約「是因為老闆接電話」，2026/12/20 對「過總機小卡」說「照你說的做」）。
   * 記錄欄「📞 誰接的」按了「總機／其他人」，下面就出一張小卡，四句照順序講，都用這家已經有的資料、不叫 AI：
   *   1. 開口直接找負責人的名字（有負責人才寫名字）；2. 被問「什麼事」就講對方的事（挑它的原因或盯時機的新事件，沒有就講泛用的一句）；
   *   3. 老闆不在：拒絕小抄「老闆不在」那句反問（在小抄改過就用改過的）；4. 上次是誰接、講了什麼（上一則總機接的紀錄）。
   * 只是提示：不存、不改紀錄。
   */
  function deskCard(r) {
    const owner = String(r.owner || '').trim();
    const why = (r.watchHits && r.watchHits.length ? watchHitText(r.watchHits[0]) : '') || ((pickWhyOf(r) || {}).line || '');
    const hook = why ? `是關於貴公司${why.replace(/^(剛|最近)/, '最近')}這件事，想跟${owner || '負責人'}本人確認兩句，不會佔太久。`
      : '是公司資金調度、設備週轉這方面的事，要跟負責人本人說明，兩三分鐘就好。';
    const last = (state.logs || []).filter((l) => l && l.recordId === r.id && l.who === 'desk' && !isNoteLog(l)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    const tips = objTips();
    const lines = [
      ['開口', owner ? `您好，麻煩找${owner}，我是中租新莊分公司的業務。（直接叫名字，不說「負責人在嗎」）` : '您好，麻煩找負責人，我是中租新莊分公司的業務。（先問「請問負責人怎麼稱呼」，下次直接叫名字）'],
      ['問什麼事', hook],
      ['說不在', tips.away ? tips.away.ask : ''],
      ['記下來', last ? `上次 ${dateLabel(last.date)} 也是總機／其他人接${last.text ? `：${String(last.text).replace(/\s+/g, ' ').slice(0, 40)}` : ''}。這次先叫出對方的稱呼。` : '問到對方怎麼稱呼、老闆幾點在，寫進這次的紀錄，下次開口就用得到。'],
    ].filter((x) => x[1]);
    return el('div', { className: 'desk-card' }, [
      el('p', { className: 'desk-cap' }, [el('b', { textContent: '🛎 過總機小卡' }), el('span', { className: 'muted', textContent: '　照順序講，目標是問到老闆幾點在' })]),
      ...lines.map(([k, t], i) => el('p', { className: 'desk-line' }, [el('b', { textContent: `${i + 1}. ${k}：` }), document.createTextNode(t)])),
    ]);
  }
  window.deskCardText = (id) => { const v = allViews().find((x) => x.id === id); return v ? deskCard(v).textContent : ''; };   // 測試用
  /*
   * 打完電話一按就記（版本 570；使用者 2026/12/19 看了「系統還有什麼可以精進」的三項建議：「照你說的做」「三點都做」）。
   * 以前紀錄上沒有「對方是誰」，要知道跟老闆講到幾通只能逐則讀文字；沒接常被記成已聯絡；待辦、查餘額那種備註也算成一通。
   * 記錄欄最上面多兩排按鈕，都可以不按：
   *   - 誰接的（log.who）：boss 老闆／決策者、fin 財務／會計、desk 總機／其他人、none 沒接；「不是通話」存成 log.kind='note'（待辦、查餘額）。
   *   - 結果（log.result）：meet 約到拜訪（就是勾「🚗 約到拜訪」）、again 再打、no 拒絕（原因用下面「🗣 他說」那排）。
   * 按了「沒接」結果自動變未接通、按了有人接的自動變已聯絡；只按按鈕不打字也能存。
   * 「不是通話」的那則不改洽談狀態、最近聯絡日，不算連續未接、不算打了第幾通。
   * 以前的紀錄不補猜（沒有 who 就是空的）；統計時另外估「看起來是備註／沒接」的則數，跟按出來的分開放。
   */
  const WHO = { boss: '老闆／決策者', fin: '財務／會計', desk: '總機／其他人', none: '沒接' };
  const WHO_NOTE = '不是通話';
  const CALL_RESULT = { meet: '約到拜訪', again: '再打', no: '拒絕' };
  const isNoteLog = (l) => !!l && l.kind === 'note';
  /* 以前沒按鈕時寫的：整則就是待辦、查餘額那類（只拿來估，不改紀錄） */
  const NOTE_LIKE_RE = /本餘|履保金|待辦|查餘額|查一下|聯絡看看|確認.{0,8}再撥|^供型|^微企/;
  const MISS_LIKE_RE = /未接|沒接|沒人接|無人接|語音信箱|忙線|沒人聽/;
  const whoLine = (l) => (isNoteLog(l) ? `📝 ${WHO_NOTE}` : [WHO[l.who] ? `📞 ${WHO[l.who]}` : '', CALL_RESULT[l.result] ? `結果：${CALL_RESULT[l.result]}` : ''].filter(Boolean).join('・'));
  /**
   * 一批紀錄分幾類（只有則數）：
   *   logs 全部、notes 不是通話、dials 撥出（logs − notes）、noAnswer 沒接、talked 有人接、
   *   boss／fin／desk 按了是誰的、whoUnknown 有人接但沒按是誰（多半是以前的紀錄）、
   *   tagged 有按按鈕的、meetings 約到拜訪、again／refused 按了再打／拒絕、
   *   guessNote／guessMiss：沒按按鈕、被算在「有人接」裡、但文字看起來是備註／沒接的（估的）。
   */
  function callStats(logs) {
    const t = { logs: 0, notes: 0, dials: 0, noAnswer: 0, talked: 0, boss: 0, fin: 0, desk: 0, whoUnknown: 0, tagged: 0, meetings: 0, errands: 0, cards: 0, again: 0, refused: 0, guessNote: 0, guessMiss: 0 };
    (logs || []).forEach((l) => {
      t.logs += 1;
      if (isVisitLog(l)) t.meetings += 1;
      if (isCardLog(l)) t.cards += 1;   // 版本 599：留名片／收件另外算
      else if (isErrandLog(l)) t.errands += 1;   // 版本 597：排了庶務處理，跟約到拜訪分開算
      if (isNoteLog(l)) { t.notes += 1; t.tagged += 1; return; }
      t.dials += 1;
      if (l.result === 'again') t.again += 1;
      if (l.result === 'no') t.refused += 1;
      if (WHO[l.who]) {
        t.tagged += 1;
        if (l.who === 'none') { t.noAnswer += 1; return; }
        t.talked += 1; t[l.who] += 1;
        return;
      }
      if (window.Normalize.normalizeOutcome(l.outcome) === 'noanswer') { t.noAnswer += 1; return; }
      t.talked += 1; t.whoUnknown += 1;
      const text = String(l.text || '');
      if (!l.meeting && !l.objection && window.Normalize.normalizeOutcome(l.outcome) !== 'blocked') {
        if (NOTE_LIKE_RE.test(text)) t.guessNote += 1;
        else if (MISS_LIKE_RE.test(text) && text.length <= 15) t.guessMiss += 1;
      }
    });
    return t;
  }
  window.callStats = callStats;   // 測試用
  /**
   * 每一則記了拒絕的紀錄，後來有沒有約到：同一通就勾約到拜訪、或之後 OBJ_MEET_DAYS 天內同一家（含同老闆）有勾。
   * 回傳 [{ log, met, same }]，由舊到新。
   */
  function objOutcomes() {
    const groupOf = new Map();
    allViews().forEach((v) => groupOf.set(v.id, v.group || v.id));
    const meetsBy = new Map();
    state.logs.forEach((l) => {
      if (!isVisitLog(l)) return;
      const g = groupOf.get(l.recordId) || l.recordId;
      if (!meetsBy.has(g)) meetsBy.set(g, []);
      meetsBy.get(g).push(l);
    });
    const list = state.logs.filter((l) => l.objection).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).map((l) => {
      if (isVisitLog(l)) return { log: l, met: true, same: true };
      const g = groupOf.get(l.recordId) || l.recordId;
      const until = (l.createdAt || 0) + OBJ_MEET_DAYS * 864e5;
      const met = (meetsBy.get(g) || []).some((m) => (m.createdAt || 0) > (l.createdAt || 0) && (m.createdAt || 0) <= until);
      return { log: l, met, same: false };
    });
    return list;
  }
  /** 各句被說過幾次、後來約到幾次，與當場就約到的回法（最新的在前） */
  function objStats() {
    const out = {};
    objOutcomes().forEach(({ log, met, same }) => {
      const k = log.objection;
      const o = out[k] || (out[k] = { n: 0, met: 0, wins: [] });
      o.n += 1;
      if (met) o.met += 1;
      if (same && log.reply) o.wins.unshift(String(log.reply));   // 同一通就約到的回法才算「這樣回有效」
    });
    return out;
  }
  window.objStats = objStats;   // 測試用
  /**
   * 詳細頁最上面的提醒：這家（含同老闆）最近一則記了拒絕的紀錄，之後還沒約到，就寫「上次他說…，這次先問…」。
   */
  function objRecall(r, members) {
    const ids = new Set([r.id, ...members.map((m) => m.id)]);
    const mine = state.logs.filter((l) => ids.has(l.recordId));
    const last = mine.filter((l) => l.objection && !isVisitLog(l)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (!last) return '';
    if (mine.some((l) => isVisitLog(l) && (l.createdAt || 0) > (last.createdAt || 0))) return '';
    const tip = objTips()[last.objection];
    const said = last.objection === 'other' ? (last.reply ? '（其他）' : '') : `「${tip ? tip.label : ''}」`;
    if (!said) return '';
    return el('div', { className: 'obj-recall' }, [
      el('p', {}, [el('strong', { textContent: `🗣 上次（${dateLabel(last.date)}）他說${said}` }),
        tip ? document.createTextNode(`，這次先問：「${tip.ask}」`) : '']),
      last.reply ? el('p', { className: 'muted', textContent: `你上次回：${last.reply}` }) : '',
    ].filter(Boolean));
  }
  /** 詳細頁的拒絕小抄：每句一顆按鈕，點開三行＋這句你記過幾次、後來約到幾次；可以就地改內容 */
  function objCheatSheet() {
    const box = el('div', { className: 'obj-sheet' });
    let open = '';
    let editing = false;
    const paint = () => {
      box.textContent = '';
      const tips = objTips();
      const stats = objStats();
      const row = el('div', { className: 'obj-btns' }, [el('span', { className: 'muted obj-cap', textContent: '🧠 被拒絕時' })]);
      Object.entries(tips).forEach(([k, t]) => {
        row.append(el('button', { className: `btn btn-tiny obj-btn${open === k ? ' is-on' : ''}`, type: 'button', textContent: t.label,
          onclick: () => { open = open === k ? '' : k; editing = false; paint(); } }));
      });
      box.append(row);
      if (!open) return;
      const t = tips[open];
      const s = stats[open];
      const card = el('div', { className: 'obj-card' });
      if (!editing) {
        OBJ_FIELDS.forEach(([f, cap]) => card.append(el('p', { className: `obj-line obj-l-${f}` }, [el('b', { textContent: `${cap}：` }), document.createTextNode(t[f])])));
        const foot = el('div', { className: 'obj-foot' }, [
          el('span', { className: 'muted', textContent: s ? `你記過 ${s.n} 次，後來約到 ${s.met} 次` : '記錄時選了這句，這裡會算後來約到幾次' }),
          el('button', { className: 'link-btn obj-edit', type: 'button', textContent: '改這張', onclick: () => { editing = true; paint(); } }),
        ]);
        card.append(foot);
        if (s && s.wins.length) card.append(el('p', { className: 'muted obj-wins', textContent: `這樣回當場約到過：${s.wins.slice(0, 2).map((w) => `「${w}」`).join('、')}` }));
      } else {
        const ins = {};
        OBJ_FIELDS.forEach(([f, cap]) => {
          ins[f] = el('textarea', { className: `obj-in obj-in-${f}`, rows: 2, value: t[f] });
          card.append(el('label', { className: 'obj-edit-field' }, [el('span', { className: 'muted', textContent: cap }), ins[f]]));
        });
        const write = (val) => {
          let mine = {};
          try { mine = JSON.parse(registryPref('objection-tips') || '{}') || {}; } catch (e) { mine = {}; }
          if (val) mine[open] = val; else delete mine[open];
          registryPref('objection-tips', Object.keys(mine).length ? JSON.stringify(mine) : '');
        };
        const save = el('button', { className: 'btn btn-tiny btn-primary', type: 'button', textContent: '存', onclick: () => {
          const val = {};
          OBJ_FIELDS.forEach(([f]) => { val[f] = ins[f].value.trim().slice(0, 200); });
          write(val); editing = false; paint(); toast(`「${t.label}」的小抄改好了`);
        } });
        const reset = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '還原第一版', onclick: () => { write(null); editing = false; paint(); toast('已還原第一版'); } });
        const cancel = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '取消', onclick: () => { editing = false; paint(); } });
        card.append(el('div', { className: 'row' }, [save, cancel, t.edited ? reset : ''].filter(Boolean)));
      }
      box.append(card);
    };
    paint();
    return box;
  }
  function openDetail(id, opts) {
    const raw = state.records.find((r) => r.id === id);
    if (!raw) return;
    // 用 allViews 的版本：關係企業連動後的日期在那裡
    const r = allViews().find((x) => x.id === id) || view(raw);
    // 組別是靠別家備援補回來的，就順手寫回自己這筆，之後不用再靠別人
    {
      const mine = state.userStates.get(id);
      if (r.group && (!mine || mine.group !== r.group)) {
        const ids = [id, ...groupMembers(r).map((m) => m.id)];
        saveState(id, { group: r.group, groupIds: ids, groupAt: Date.now() }).then(() => scheduleSync()).catch(() => {});
      }
    }
    const body = $('#drawerBody');
    if (whyCardId && whyCardId !== id) hideWhyCard();   // 版本 764：開了別家，上一家那格「為什麼挑這家」就收掉
    else if (whyCardId) requestAnimationFrame(placeWhyCard);
    if (!navHold && ($('#drawer').hidden || body.dataset.id !== id)) navFwd = [];   // 版本 702：開了別的公司（不是重畫同一家），往前的紀錄清掉
    body.textContent = '';
    body.dataset.id = id;
    // 存完自動接下一家打開的（版本 585）：最上面一行講清楚是接著打、還剩幾家
    if (opts && opts.queueLeft) body.append(el('p', { className: 'next-hint', textContent: `➡ 接著打：今天要打還有 ${opts.queueLeft} 家，存完會自動開下一家` }));
    // 從別家的「附近可以順訪的」點進來的：最上面放一顆回去的（版本 468）
    // 版本 691：是「回到」這一家（它在最上面那一層）就把那一層拿掉，底下還有上一層的話按鈕接著指向上一層
    let nearbyReturn = null;
    if (nearbyTop() && nearbyTop().id === id) nearbyReturn = nearbyStack.pop();
    while (nearbyTop() && !state.records.some((x) => x.id === nearbyTop().id)) nearbyStack.pop();   // 上一層那家被刪了就跳過
    if (nearbyTop()) {
      const b = nearbyTop();
      body.append(el('button', { className: 'btn btn-tiny detail-back', type: 'button', textContent: `← 回到「${b.name}」附近可以順訪的名單`, onclick: () => navBack({ kind: 'nearby', id, parent: b.id }, () => openDetail(b.id)) }));
    }
    // 版本 698：從行事曆「補滿這趟」點進來的：最上面一顆回去的、那句可以照念的話；約到了一鍵帶入那一天（按鈕在記錄欄建好後接上）
    let fillBar = null;
    if (opts && opts.fill) {
      const f = opts.fill;
      fillBar = el('div', { className: 'fill-bar' }, [
        el('button', { className: 'btn btn-tiny detail-back', type: 'button', textContent: `← 回到 ${fillDayWord(f.iso)}「${shortCo(f.company)}」那一趟的名單`, onclick: () => navBack({ kind: 'fill', id, opts: { fill: f } }, () => openFill(f.iso, f.id)) }),
        f.line ? el('p', { className: 'fill-line', textContent: `💬「${f.line}」` }) : '',
      ]);
      body.append(fillBar);
    }
    drawFwdBtn();   // 版本 702：剛從這一家的名單點進去又回來的那一家，放一顆「剛剛看的…→」（重畫時也要在）
    // 沒電話、有統編：打開詳細頁就從公開資料補（版本 409；補到會重畫，publicPhones 自己 reload＋render）
    // 版本 414：只對已載好的名單（標案一開網站就載；其他頁打開過才有），不在這裡下載幾十 MB 的清冊——
    // 手機上會卡，CI 的 test-registry-newrec 也因為主執行緒忙著解析清冊而晚套用商工登記。沒載到的隔天後台那一輪會補。
    if (!r.phones.length && !r.blocked && taxOnly(r.taxId).length === 8 && !(opts && opts.noPhoneFill)) {
      publicPhones(r.source, { noLoad: true }).then((got) => { if ((got.found || got.mobiles) && !$('#drawer').hidden) openDetail(id, { ...(opts || {}), noPhoneFill: true }); }).catch(() => {});
    }

    // 版本 316 拿掉拜訪準備、🤖 問 Claude、承作檢核（使用次數 0；有機會／無機會使用者要留）；「⋯」沒東西可收就一起拿掉
    const editBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '編輯資料' });
    editBtn.onclick = () => openEditor(r.id);
    // 單筆匯出：要把一家的資料交出去時，不必整份匯出再自己刪剩一列
    const xlsxBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '匯出 Excel' });
    xlsxBtn.onclick = () => exportOneXlsx(r.id);
    // 公司名稱旁一顆複製：查商工登記、找 104、貼進系統都要打公司名，打字容易錯
    const copyName = copyDot(r.company, `複製公司名稱 ${r.company}`, `已複製：${r.company}`,
      '這個瀏覽器不讓網頁複製，請長按公司名稱手動複製');
    copyName.classList.add('copy-name');
    /*
     * 有機會／無機會：再按一次同一顆就取消，回到「未判斷」。
     * 判斷會變（今天說要資料、下週說不用了），沒有取消的路就只能在兩個錯的之間選。
     */
    // 盯時機（版本 572）：再按一次就不盯了
    const watchBtn = r.blocked ? '' : el('button', { className: `btn btn-tiny watch-btn${r.watch ? ' is-on' : ''}`, type: 'button', textContent: r.watch ? '👁 盯時機中' : '👁 盯時機',
      title: r.watch && r.watch.from ? '跟著同老闆的公司放進來的，再按一次只拿出這一家' : r.watch ? '再按一次就不盯了' : '現在還不缺、之後可能缺：平常不排、不吵，公開資料上有新事件（得標、買或租廠房辦公室、增資、訴訟、新的動保…）才跳到今天要打' });
    if (watchBtn) watchBtn.onclick = async () => {
      const on = !r.watch;
      try { await setWatch(r.id, on); } catch (err) { console.error('盯時機存不進去', err); toast(`存不進去：${err && err.message ? err.message : err}`); return; }
      render(); openDetail(r.id);
      const mates = allViews().filter((v) => r.group && v.group === r.group && v.id !== r.id && v.watch).length;
      toast(on ? `放進盯時機了：平常不排，有新事件才跳到今天要打${mates ? `；同老闆的 ${mates} 家也在盯，各自的聯絡日照舊` : ''}`
        : r.watch.from ? '只把這一家拿出來，同老闆的其他家照盯' : `不盯了${r.groupSize > 1 && !mates ? '，跟著進來的關係企業也一起拿出來' : ''}`);
    };
    const chanceBtn = (value) => {
      // 亮不亮看自己這家標了沒：跟著同老闆帶過來的值不算自己標的，按了才是
      const own = r.chanceFrom ? '' : r.chance;
      const on = own === value;
      const b = el('button', {
        className: `btn btn-tiny chance-btn chance-is-${value}${on ? ` is-on chance-${value}` : ''}`,
        type: 'button',
        textContent: CHANCE_LABEL[value],
        title: on ? `再按一次取消，回到未判斷` : `標記為${CHANCE_LABEL[value]}`,
      });
      b.onclick = async () => {
        await saveState(r.id, { chance: on ? '' : value, chanceAt: Date.now() });
        // 版本 583：標有機會＝順便放進盯時機（下次聯絡日照舊）；取消有機會不會拿出來
        const alsoWatch = !on && value === 'yes' && !watchOwn(r) && !offLimits(r);   // 版本 710：跟著關係企業進來的，自己標了就算自己的
        if (alsoWatch) { try { await setWatch(r.id, true, { keepDate: true, own: true }); } catch (err) { console.error('有機會放進盯時機', err); } }
        scheduleSync();
        render();
        openDetail(r.id);
        toast(on ? '已取消，回到未判斷' : alsoWatch ? '已標記為有機會，也放進盯時機了（下次聯絡日照舊）' : `已標記為${CHANCE_LABEL[value]}`);
      };
      return b;
    };
    const poster = detailPoster(r);   // 版本 587：負責人、為什麼打、上次講到哪
    body.append(el('div', { className: 'detail-head' }, [
      /*
       * 公司名稱按下去＝開商工登記公示資料（新分頁）。
       *
       * 要看登記細節（資本總額、實收、所營事業、歷次變更）時，本來得自己複製名稱
       * 再去查；現在點一下就到。網址用統編那一種（g0v 公司頁 /id/統編，版本 342 改回）——那是唯一
       * 不會認錯公司的鍵，同名公司很多。沒統編的就不連，寧可不連也不要連到錯的公司。
       *
       * 複製鈕放在 h2 裡面，字級才跟著公司名稱走（點＝那行字的一半）。
       */
      el('div', { className: 'detail-title' }, [el('h2', {}, [companyTitle(r), copyName])]),
      r.aliases.length ? el('p', { className: 'detail-alias', textContent: `關係企業：${r.aliases.join('、')}` }) : '',
      poster.el,
      el('div', { className: 'detail-badges' }, [
        outcomeBadge(r),
        r.edited ? el('span', { className: 'badge badge-edited', textContent: '已修改' }) : '',
        chanceBtn('yes'),
        chanceBtn('no'),
        watchBtn,
        creditLinkOf(r) ? el('a', { className: 'btn btn-tiny credit-link', href: creditLinkOf(r).url, target: '_blank', rel: 'noopener', textContent: '📊 送件表', title: `開你雲端硬碟裡這家的送件表${creditLinkOf(r).name ? `（${creditLinkOf(r).name}）` : ''}` }) : '',   // 版本 682
        window.Pack ? el('button', { className: 'btn btn-tiny pack-btn', type: 'button', textContent: '📄 送件資料包', title: '把這家的公司資料和你寫的拜訪、通話紀錄整理成一包，一按複製，貼給 Claude 做徵授信文件', onclick: () => openPack(r) }) : '',   // 版本 682
        window.Mail && !r.blocked ? el('button', { className: 'btn btn-tiny mail-btn', type: 'button', textContent: '✉️ 寄應備資料', title: '用你的 Gmail 寄應備資料清單給這家，寄過的記在紀錄裡', onclick: () => openMailDocs(r) }) : '',   // 版本 607
        editBtn,
        notTargetBtn(r),
        deleteBtn(r),
        xlsxBtn,
      ].filter(Boolean)),
      detailBrief(r, { whyShown: poster.why }),
      r.watch ? el('div', { className: 'muted watch-note' }, [
        el('p', { textContent: `👁 ${dateLabel(r.watch.since)} ${watchFromText(r)}放進盯時機：${r.nextDate ? `下次聯絡日 ${dateLabel(r.nextDate)} 照舊，公開資料上有新事件會提前跳到「今天要打」。` : '平常不排、不提醒，公開資料上有新事件才跳到「今天要打」。'}${watchParentsOf(r).length ? `同董事長的上市櫃公司（用姓名對，可能同名）：${watchParentsOf(r).map((x) => `${x.name}（${x.market}）`).join('、')}，它們的重大訊息也一起看${watchParentsOf(r).some((x) => x.market === '興櫃') ? '；興櫃沒有公開的重大訊息，只看得到基本資料異動' : ''}。` : ''}` }),
        ...r.watchHits.slice(0, 6).map((e) => el('p', { className: 'watch-hit', textContent: `🔔 新事件：${watchHitText(e)}` })),
      ]) : '',
      r.chanceFrom ? el('p', { className: 'muted', textContent: `${r.chance === 'yes' ? '有機會' : '無機會'} 是跟著同老闆的「${r.chanceFrom}」，整組一起算。在這裡按也可以，會以最後按的為準。` }) : '',
    ].filter(Boolean)));

    /*
     * 禁打的警告放在最上面、電話的上面。
     *
     * 放下面沒有用：撥號鍵就在上面，看到電話就會直接按下去。
     */
    if (r.blocked) {
      const warn = el('div', { className: 'blocked-warning' }, [
        el('strong', { textContent: `⛔ 禁止推廣 — 請勿撥打${r.blockedAt ? `（${dateLabel(r.blockedAt)} 標記）` : ''}` }),
      ]);
      if (r.blockedReason) {
        warn.append(el('p', { textContent: `原因：「${r.blockedReason}」` }));
      } else {
        warn.append(el('p', { textContent: '這筆是在通話結果裡被標記為禁止推廣的，原因沒填。「不要再打」的名單要留得住原因與日期，建議在下面的通話紀錄補一句。' }));
      }
      body.append(warn);
    } else if (r.groupBlocked) {
      // 同老闆的另一家被禁（版本 450）：這家自己沒被標，但一樣不要打——撥號鍵就在上面，所以也放最上面
      body.append(el('div', { className: 'blocked-warning group-blocked-warning' }, [
        el('strong', { textContent: `⛔ 同老闆的「${r.groupBlockedFrom}」已標禁止推廣 — 請勿撥打${r.groupBlockedAt ? `（${dateLabel(r.groupBlockedAt)} 標記）` : ''}` }),
        el('p', { textContent: '這家自己沒有被標記，但是同一個老闆，所以不再排進今天要打，名單上也跟著隱藏。要分開看，按下面「修改連結」把連結拿掉。' }),
      ]));
    } else {
      // 上次他用哪句拒絕、還沒約到（版本 546）：撥號前先看到，這次先問那句反問
      const recall = objRecall(r, groupMembers(r));
      if (recall) body.append(recall);
    }

    if (r.phones.length) {
      const box = el('div', { className: 'card-actions' });
      telLinks(r).forEach((a) => box.append(a));
      /*
       * 空號（版本 315）：以前要開詳細頁 → 刪除這筆 → 確認，而且刪掉就沒了。現在按一下收起來，走「找不到電話」那條：
       * 記下打不通的號碼，之後出進口、健保、電子發票、新設工廠的公開資料查到「不同的」電話才在名單上面提醒（見 phoneBackDaily）。
       * 借來的號碼（同老闆那家的）不算這家的空號，不給按。
       */
      if (!r.phonesFrom) {
        const dead = el('button', { className: 'btn btn-tiny danger-text dead-tel', type: 'button', textContent: '空號', title: '這家的電話打不通：收起來，之後公開資料查到別的電話再提醒你' });
        dead.onclick = async () => {
          const ok = await askConfirm(`「${r.company}」的電話都是空號？\n\n會先收起來（通話紀錄一起消失，其他裝置也會同步）。之後公開資料查到不同的電話，名單上面會提醒你；也可以在「管理已排除的公司」放回來。`, { danger: true, okText: '空號，收起來' });
          if (!ok) return;
          try { await window.Store.deleteRecord(r.id, { noPhone: true, deadTels: r.phones.map((p) => String(p.digits || p.dial || p.display || '').replace(/\D/g, '')).filter(Boolean) }); }
          catch (err) { console.error('空號收起來失敗', err); toast(`收不起來：${err && err.message ? err.message : err}`); return; }
          await reload(); closeOverlays(); render(); scheduleSync();
          toast(`「${r.company}」已收起來，查到別的電話會提醒`);
        };
        box.append(dead);
      }
      body.append(box);
      // 借來的號碼要標明是哪一家的，不然打過去會說錯公司名
      if (r.phonesFrom) {
        body.append(el('p', { className: 'muted', textContent: `這家自己沒有電話，上面的號碼是同老闆的「${r.phonesFrom}」的。` }));
      }
    } else if (r.phoneRaw) {
      body.append(el('p', { className: 'muted', textContent: `電話：${r.phoneRaw}` }));
    }
    /*
     * 同老闆的其他電話（版本 399；使用者 10/29：「這兩個是關企，為甚麼電話沒有同步」→「好」）。
     * 連動只在自己沒號碼時才借別家的（自己的總機優先，打過去才不會說錯公司名），所以兩家各有號碼時互相看不到；
     * 可是關企那家的常是老闆或二代的手機，打哪一支談的都是同一個老闆。這裡把同組每一家「自己的」號碼裡、
     * 這家上面沒列出的列出來，標明是哪一家的；可以撥、可以複製。卡片照舊只放一支；不改任何一家存的電話。
     */
    if (r.group) {
      const shown = new Set((r.phones || []).map((p) => dialOf(p)).filter(Boolean));
      const extra = [];
      allViews().filter((v) => v.group === r.group && v.id !== r.id && !v.phonesFrom).forEach((v) => {
        (v.phones || []).forEach((p) => { const d = dialOf(p); if (!d || shown.has(d)) return; shown.add(d); extra.push({ v, p }); });
      });
      if (extra.length) {
        const box = el('div', { className: 'group-phones' }, [el('span', { className: 'muted group-phones-cap', textContent: '同老闆的其他電話' })]);
        extra.forEach(({ v, p }) => box.append(el('div', { className: 'group-phone' }, [el('span', { className: 'muted', textContent: `${v.company}：` }), telGroup(p, r)])));
        body.append(box);
      }
    }
    // 版本 713（使用者 2026/12/28 圈 Google／地圖／104／1111 那排：「這個別收在公司資料裡面，做在外頭」）：直接放在電話下面，不用展開。沒電話的那排（後面多一格貼電話）本來就在外面，照舊
    if (r.phones.length || r.blocked) body.append(phoneSearchRow(r, { detail: true }));
    /*
     * 版本 670（使用者 2026/12/26 貼了最下面收著的四列：「我想要這些排在詳細頁的上方位置」「這我常在看」）：
     * 公司資料、附近可以順訪的、回撥提醒、往來情形這四列從最底下搬到電話下面，照舊各收成一行、點了才展開、開過會記著。只動位置。
     */
    const foldSlot = el('div', { hidden: true });   // 四列做好後放回這個位置
    body.append(foldSlot);
    // 電話是從 Google 地圖找來的：講明是哪個店家、哪個地址，打過去講錯公司名才有得對
    // 登記現況不是營業中（版本 323）：講白，禁不禁止推廣使用者決定
    if (regClosed(r)) body.append(el('p', { className: 'warn-line closed-line', textContent: `⚠ 商工登記的登記現況：${r.regStatus}。要不要標禁止推廣由你決定。${r.closedAck === r.regStatus ? '（名單上方的提醒已按「知道了」）' : ''}` }));
    // 剛得標（版本 409；使用者：「新得標案的資訊怎麼都沒有跟名單連動?」）：標案頁那一行照樣寫在這裡，最近 6 個月的才列
    if (r.newAward) {
      const a = r.newAward;
      body.append(el('p', { className: 'muted award-line', textContent: `🏆 政府標案得標 ${awardDateLabel(a)}：${[a.agency, a.tender ? `「${a.tender}」` : ''].filter(Boolean).join('')}${a.amount ? `，決標 ${wanLabel(a.amount)}` : ''}${a.awards > 1 ? `（共 ${a.awards} 件）` : ''}` }));
      // 近三件（版本 425；使用者：「能查到他歷史決標的案件有哪些嗎」→「近期三個標案就好」）：第一件就是上面那行，再列第二、三件
      // 標案條件（版本 605；使用者 12/22「我想知道標案的條件細節」→「合併」）：每件下面一行讀得到的（押標金、工期、物價調整、後續擴充）、
      // 一行估算（每月估驗、保證金、保留款；一般慣例）。打開時才查歐噴標案 API，存在這台裝置。
      const TT = window.TenderTerms;
      // 版本 621（使用者 12/24 截圖：同一件在 🏆 那行跟 ↳ 那行各出現一次）：同一件（同年月、同機關、同標案名稱）只列一次——
      // 近三件裡跟上面那行一樣的、或彼此重複的（決標公告＋更正公告）都不再列。
      const awardKey = (x) => `${x.ym ? `${x.ym.y}-${x.ym.m}` : ''}|${x.agency || ''}|${x.tender || ''}`;
      const awardSeen = new Set([awardKey(a)]);
      const prevAwards = (a.recent || []).filter((x) => { const k = awardKey(x); if (awardSeen.has(k)) return false; awardSeen.add(k); return true; }).slice(0, 2);
      const items = [a, ...prevAwards].map((x) => ({ tender: x.tender, y: x.ym && x.ym.y, m: x.ym && x.ym.m, amount: x.amount }));
      // 版本 621（使用者 12/24「這個標案詳細的資訊幫我預設收起來」）：條件與估算兩行預設收著，得標那幾行下面一顆「看標案條件與估算」，點了才展開；
      // 每次打開詳細頁都是收著的。查還是打開時就查（點開不用等），查不到任何一行就不出現這顆。
      const termBoxes = items.map(() => el('div', { className: 'award-terms', hidden: true }));
      let termsOpen = false;
      const termsToggle = el('button', { className: 'link-btn award-terms-toggle', type: 'button', hidden: true });
      const syncTerms = () => {
        const n = termBoxes.filter((b) => b.childElementCount).length;
        termsToggle.hidden = !n;
        termsToggle.textContent = termsOpen ? '▾ 收起標案條件與估算' : `▸ 看標案條件與估算${n > 1 ? `（${n} 件）` : ''}`;
        termsToggle.setAttribute('aria-expanded', termsOpen ? 'true' : 'false');
        termBoxes.forEach((b) => { b.hidden = !termsOpen; });
      };
      termsToggle.onclick = () => { termsOpen = !termsOpen; syncTerms(); };
      const paintTerms = (by) => {
        items.forEach((it, i) => {
          const raw = TT && by[TT.keyOf(it)];
          termBoxes[i].textContent = '';
          if (raw) TT.lines(raw, it.amount, it.tender, wanLabel).forEach((t) => termBoxes[i].append(el('p', { className: 'muted award-terms-line', textContent: `　${t}` })));
        });
        syncTerms();
      };
      body.append(termBoxes[0]);
      prevAwards.forEach((x, i) => {
        body.append(el('p', { className: 'muted award-prev', textContent: `　↳ ${awardDateLabel(x)}：${[x.agency, x.tender ? `「${x.tender}」` : ''].filter(Boolean).join('')}${x.amount ? `，決標 ${wanLabel(x.amount)}` : ''}` }));
        if (termBoxes[i + 1]) body.append(termBoxes[i + 1]);
      });
      body.append(el('p', { className: 'award-terms-more' }, [termsToggle]));
      if (TT && taxOnly(r.taxId).length === 8) {
        const tax = taxOnly(r.taxId);
        const have = TT.cached(tax);
        paintTerms(have);
        if (items.some((it) => !have[TT.keyOf(it)])) TT.live(tax, items).then(paintTerms).catch(() => {});
      }
    }
    // 工程款訴訟（版本 562；使用者 12/17「作為一個訊號讓我參考」）：近一年北北桃四個地院，一份文件一行，最新的在前
    if (window.Lawsuit) window.Lawsuit.linesOf(r.company).forEach((t) => body.append(el('p', { className: 'muted suit-line', textContent: t })));
    // 近年每年得標金額（版本 508；使用者 2026/12/07「好，你試試」）：只算它自己得標的、變更設計另列、預約／開口契約講明是上限。
    // 後台算好的直接顯示；剛得標、後台還沒輪到的，打開時當場算（約 10 秒，存在這台裝置）。不是得標廠商的不查。
    if (window.Pcc && window.Pcc.ensureYearly && window.PccYearly && taxOnly(r.taxId).length === 8) {
      const tax = taxOnly(r.taxId);
      const box = el('div', { className: 'award-yearly' });
      body.append(box);
      const paint = (s, pending) => {
        box.textContent = '';
        const L = s ? window.PccYearly.lines(s) : null;
        if (L) {
          box.append(el('p', { className: 'muted award-yearly-line', textContent: L.main }));
          if (L.note) box.append(el('p', { className: 'muted award-yearly-note', textContent: `　${L.note}` }));
        } else if (pending) box.append(el('p', { className: 'muted award-yearly-line', textContent: '📊 近年得標：查政府標案中…' }));
      };
      window.Pcc.ensureYearly().then(() => {
        const s = window.Pcc.yearlyOf(tax);
        if (s) { paint(s); return; }
        if (!r.newAward) return;
        paint(null, true);
        window.Pcc.yearlyLive(tax).then((x) => paint(x, false));
      }).catch(() => {});
    }
    // 能不能做（版本 666）：預設收成一行（結論＋原因），點了才展開條件與拜訪要問的（使用者：「我這樣詳細頁好像會有點多東西」）
    {
      const fit = fitOf(r);
      if (fit) {
        const box = el('details', { className: `fit-card fit-${fit.level}` });
        box.append(el('summary', { title: '能不能做：點一下看條件與拜訪要問的' }, [
          el('span', { className: 'fit-v', textContent: fit.head }),
          fit.sum ? el('span', { className: 'fit-sum', textContent: fit.sum }) : '',
        ].filter(Boolean)));
        // 版本 668：從訪談紀錄讀到的（要多少、營業額、多急、何時用、備案、用在哪），一行；讀不到的不列
        if (fit.read && fit.read.length) {
          const days = [...new Set(fit.read.map((x) => x[2]).filter(Boolean))].sort().reverse().map((d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`);
          box.append(el('p', { className: 'fit-read' }, [
            el('span', { className: 'fit-cap', textContent: fit.readCap }),
            document.createTextNode(fit.read.map(([cap, text]) => (/^「/.test(text) ? `${cap}${text}` : `${cap} ${text}`)).join('・')),
            days.length ? el('span', { className: 'muted', textContent: `（${days.slice(0, 3).join('、')} 的紀錄）` }) : '',
          ].filter(Boolean)));
        }
        fit.lines.forEach(([cap, text]) => box.append(el('p', {}, [el('span', { className: 'fit-cap', textContent: cap }), document.createTextNode(text)])));
        if (fit.ask.length) box.append(el('p', { className: 'fit-ask' }, [el('span', { className: 'fit-cap', textContent: '拜訪要問：' }), document.createTextNode(fit.ask.join('、'))]));
        if (fit.foot) box.append(el('p', { className: 'muted fit-foot', textContent: fit.foot }));
        body.append(box);
      }
    }
    // 送件表帶回來的（版本 682）：要跟客戶確認的事、還缺的文件直接看得到（拜訪前打開就看到）；整理的重點收著，點了才展開
    {
      const sh = creditSheetOf(r);
      if (sh && (sh.ask || sh.docs || sh.facts || sh.rev)) {
        // 版本 684（使用者：「送件表那個有幫我預設整個收起來」「不要只收一半」）：整張預設收成一行，點了才全部展開；每次打開詳細頁都是收著的
        const box = el('details', { className: 'sheet-card' });
        const d = new Date(sh.at);
        box.append(el('summary', { className: 'sheet-head' }, [
          // 版本 684：使用者在 Mac 點這顆藍色的「送件表」（「送件表沒辦法點連結」）——它長得像按鈕卻不是連結。有掛連結就讓它直接開
          creditLinkOf(r)
            ? el('a', { className: 'sheet-v sheet-open', href: creditLinkOf(r).url, target: '_blank', rel: 'noopener', textContent: '📊 送件表 ↗', title: '開你雲端硬碟裡這家的送件表' })
            : el('span', { className: 'sheet-v', textContent: '📊 送件表' }),
          el('span', { className: 'muted', textContent: `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} 整理${sh.ask ? `・要確認 ${sh.ask.length} 件` : ''}${sh.docs ? `・還缺 ${sh.docs.length} 份文件` : ''}` }),
        ]));
        const listOf = (cap, items) => { if (!items) return; box.append(el('p', { className: 'sheet-cap', textContent: cap }), el('ol', { className: 'sheet-list' }, items.map((t) => el('li', { textContent: t })))); };
        listOf('要跟客戶確認：', sh.ask);
        if (sh.docs) box.append(el('p', {}, [el('span', { className: 'sheet-cap', textContent: '還缺的文件：' }), document.createTextNode(sh.docs.join('、'))]));
        if (sh.facts || sh.rev) {
          const det = el('div', { className: 'sheet-facts' }, [el('p', { className: 'sheet-facts-cap', textContent: '送件表整理的重點' })]);
          if (sh.rev) det.append(el('p', {}, [el('span', { className: 'sheet-cap', textContent: '年營業額：' }), document.createTextNode(`${sh.rev.toLocaleString('en-US')} 仟${sh.revNote ? `（${sh.revNote}）` : ''}${r.revenueWan ? '；你自己填的營業額優先' : '，「能不能做」的額度用這個數字算'}`)]));
          (sh.facts || []).forEach(([cap, text]) => det.append(el('p', {}, [el('span', { className: 'sheet-cap', textContent: cap ? `${cap}：` : '' }), document.createTextNode(text)])));
          box.append(det);
        }
        body.append(box);
      }
    }
    // 版本 693：這天打是因為他紀錄裡講到的時間點——把那句原話照引用放在最上面當開場；不對可以還原
    if (r.timeHint) {
      const th = r.timeHint;
      const undo = el('button', { className: 'btn btn-tiny time-hint-undo', type: 'button', textContent: '不對，還原', title: '下次聯絡日改回原本的，這一句不再讀' });
      undo.onclick = async () => { undo.disabled = true; try { await undoTimeHint(r); await reload(); render(); openDetail(r.id); toast(`已還原${th.prev && th.prev.next ? `：下次聯絡日改回 ${dShort(th.prev.next)}` : '：下次聯絡日清掉了'}`); } catch (e) { console.error('還原時間點', e); undo.disabled = false; } };
      body.append(el('div', { className: 'time-hint' }, [
        el('p', {}, [el('span', { className: 'call-brief-cap', textContent: `🗓 ${dShort(th.from)} 你寫的：` }), document.createTextNode(`「${th.say}」`)]),
        el('p', { className: 'muted time-hint-foot' }, [document.createTextNode(`照這句排在 ${dShort(th.due)} 回撥（${th.kind === 'money' ? '用錢的事提前打' : '客戶說那時候再聯絡'}）。日期不對直接改下次聯絡日就好　`), undo]),
      ]));
    }
    // 通話重點（版本 616）：打之前 5 秒看完——建議、上次卡在哪、開場白、老闆會不會自己接
    {
      const cb = callBriefOf(r.id);
      if (cb) {
        const box = el('div', { className: 'call-brief' });
        const line = (cap, text) => box.append(el('p', {}, [el('span', { className: 'call-brief-cap', textContent: cap }), document.createTextNode(text)]));
        const when = cb.when ? `（${Number(cb.when.slice(0, 4))} 年 ${Number(cb.when.slice(5))} 月）` : '';
        box.append(el('p', { className: 'call-brief-head' }, [
          el('span', { className: `call-brief-v call-brief-v${BRIEF_VERDICTS.indexOf(cb.v)}`, textContent: cb.v + when }),
          document.createTextNode(cb.why ? `　${cb.why}` : ''),
        ]));
        if (cb.stuck) line('上次卡在：', cb.stuck);
        if (cb.opener) line('💬 開場：', cb.opener);
        if (cb.boss) line('👤 ', BRIEF_BOSS[cb.boss] + (cb.bw ? `（${cb.bw}）` : ''));
        box.append(el('p', { className: 'muted call-brief-foot', textContent: `📌 ${dateLabel(isoOfMs(cb.at))} ${cb.auto ? '自動' : ''}整理的通話重點，只是建議；記了通話後，後台當天會照新紀錄重寫` }));
        body.append(box);
      }
    }
    // 後台挑名單時用網路查到的擴張訊號（版本 322）：那一句＋來源網址
    if (r.intel) {
      body.append(el('p', { className: 'muted intel-line' }, [
        document.createTextNode(`🌐 ${dateLabel(isoOfMs(r.intel.at))} 網路查到：${r.intel.expansion && r.intel.summary ? r.intel.summary : '沒有擴張訊號'}`),
        ...(r.intel.sources || []).map((u, i) => el('a', { href: u, target: '_blank', rel: 'noopener', textContent: `　來源 ${i + 1}` })),
      ]));
    }
    // 公司介紹與消息（版本 738）：在做什麼、客戶是誰、最近消息；有約拜訪的多一行收著的「拜訪可以聊的」
    const info = window.CompanyInfo ? window.CompanyInfo.of(r.taxId, todayISO()) : null;
    if (info) body.append(companyInfoCard(info));
    // 新名單上網查到在做什麼＋開場（版本 496）；上面那張有寫在做什麼就不重複
    if (r.web && (r.web.what || r.web.opener)) {
      const w = webCheckClean(r.web);
      if (!(info && info.ok)) body.append(el('p', { className: 'web-line' }, [
        document.createTextNode(`🔎 在做：${w.what || '（沒寫）'}`),
        ...w.src.map((u, i) => el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', textContent: `　來源 ${i + 1}` })),
      ]));
      if (w.opener) body.append(el('p', { className: 'web-line' }, [document.createTextNode(`💬 開場：${w.opener}`)]));
    }
    // 拒絕小抄（版本 546）：開場白下面，被拒絕時點一下看三行
    if (!r.blocked && !r.groupBlocked) body.append(objCheatSheet());
    if (r.phoneSource && r.phoneSource.kind === 'trade' && r.phones.length) {
      body.append(el('p', { className: 'muted phone-source', textContent: `電話來自貿易署出進口廠商登記${r.phoneSource.issued ? `（核發 ${r.phoneSource.issued}）` : ''}` }));
    } else if (r.phoneSource && r.phoneSource.kind === 'public' && r.phones.length) {
      body.append(el('p', { className: 'muted phone-source', textContent: `電話來自${r.phoneSource.name}（公開登記）` }));
    } else if (r.phoneSource && r.phoneSource.kind === 'found' && r.phones.length) {
      body.append(el('p', { className: 'muted phone-source', textContent: `電話來自${r.phoneSource.name}` }));   // 版本 473：Claude 上網查到的
    } else if (r.phoneSource && r.phoneSource.kind === 'web' && r.phones.length) {
      body.append(el('p', { className: 'muted phone-source' }, [
        document.createTextNode('電話是上網查擴張訊號時在官網／徵才頁看到的'),
        r.phoneSource.website ? el('a', { href: r.phoneSource.website, target: '_blank', rel: 'noopener', textContent: '　來源' }) : '',
      ].filter(Boolean)));
    } else if (r.phoneSource && r.phones.length) {
      body.append(el('p', { className: 'muted phone-source' }, [
        document.createTextNode(`電話來自 Google 地圖：${r.phoneSource.name}（${r.phoneSource.address}）`),
        r.phoneSource.maps ? el('a', { href: r.phoneSource.maps, target: '_blank', rel: 'noopener', textContent: '　開地圖' }) : '',
      ].filter(Boolean)));
    }
    if (r.mobileSource && r.phones.length) body.append(el('p', { className: 'muted phone-source', textContent: `📱 手機來自${r.mobileSource.name}（公開登記）` }));
    if (!r.phones.length && !r.blocked) body.append(phoneFinder(r));
    /*
     * 詳細頁重排（版本 666；使用者 2026/12/25「我這樣詳細頁好像會有點多東西」「你看能不能調整一下」，看了對照圖選「照調整後這樣排」）：
     * 打電話時用的留在上面——電話、能不能做、被拒絕時、記錄這通電話；
     * 查資料用的收進底下一行「公司資料」（點了才展開）：統編地址那張表、更多資料、還沒連結時的同老闆（Google／地圖／104／1111 那排版本 713 搬到電話下面）。往來情形也收成一行。功能都在。
     */
    const logSlot = el('div', { hidden: true });   // 記錄這通電話做好後放回這個位置
    body.append(logSlot);

    // 同一老闆的公司
    const members = groupMembers(r);
    let lateGroup = null;
    {
      const sec = el('div', { className: 'detail-section group-section' });
      const head = el('div', { className: 'group-head' }, [el('h3', { textContent: `同一老闆的公司${members.length ? `（${members.length + 1} 家）` : ''}` })]);
      const linkBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: members.length ? '修改連結' : '連結其他公司' });
      linkBtn.onclick = () => openGroupEditor(r);
      head.append(linkBtn);
      // 同負責人的其他公司：打開連結視窗直接用負責人姓名查（同名同姓的自己確認）
      if (r.owner && !(window.Registry && window.Registry.maskedName && window.Registry.maskedName(String(r.owner).replace(/[\s\u3000]/g, '')))) head.append(el('button', { className: 'btn btn-tiny owner-search', type: 'button', textContent: '🔍 同負責人的公司', title: `用負責人「${r.owner}」查商工登記，看他名下還有哪些公司`, onclick: () => openGroupEditor(r, { owner: true }) }));
      sec.append(head);
      if (members.length) {
        const ul = el('ul', { className: 'group-members' });
        members.forEach((m) => {
          const a = el('a', { href: '#', className: 'link-btn', textContent: m.company });   // link-btn：使用次數不記公司名（版本 408）
          a.onclick = (e) => { e.preventDefault(); openDetail(m.id); };
          const bits = [m.nextDate && `下次 ${dateLabel(m.nextDate)}`, window.Normalize.outcomeLabel(m.outcome)].filter(Boolean).join('　');
          ul.append(el('li', {}, [a, el('small', { className: 'muted', textContent: bits ? `　${bits}` : '' })]));
        });
        sec.append(ul);
      } else {
        sec.append(el('p', { className: 'muted', textContent: '這家還沒連結其他公司。' }));
      }
      if (members.length) body.append(sec); else lateGroup = sec;   // 有連結的照舊放上面（打哪一家都是同一個老闆），沒連結的收進公司資料
    }

    const dl = el('dl', { className: 'detail-grid' });
    // 第三個值＝要複製的內容：統編查登記、貼進公司系統都用得到，手打八碼很容易錯
    const rows = [
      ['統一編號', r.taxId, r.taxId], ['負責人', r.owner],
      ['境外法人股東', r.foreignCorps.length ? `🌏 ${r.foreignCorps.join('、')}` : ''],
      ['母公司', r.parentHint ? `${parentHintLabel(r.parentHint)}${r.parentHint.name ? `：${r.parentHint.name}` : ''}` : (selfAdded(r) && bossListedOf(r.taxId) ? `${bossListedOf(r.taxId).text}，用姓名對的，同名同姓可能不是同一人` : '')],
      ['營造牌', r.builder ? '🚧 有營造牌（登記有綜合營造業）：一般組不能做，除非老闆另有一家沒有營造牌的公司' : ''],
      ['KEYMAN', r.keyman ? `${r.keyman}${r.keymanFrom === 'notes' ? `　（${r.keymanInfo.reason}：「${r.keymanInfo.snippet}」）` : r.keymanFrom === 'owner' ? '　（訪談看不出 KEYMAN，先填負責人）' : ''}` : ''],
      ['產業別', r.industry ? `${r.industry}${r.industryFrom === 'notes' ? `　（${r.industryInfo.date ? `${Number(r.industryInfo.date.slice(5, 7))}/${Number(r.industryInfo.date.slice(8, 10))} ` : ''}紀錄寫的：「${r.industryInfo.snippet}」${r.industryFile ? `；名單原本寫「${r.industryFile}」` : ''}；不對按「編輯資料」改）` : ''}` : ''], ['成立時間', r.founded],
      ['資本總額', r.capital ? `${kComma(r.capital)} 仟元${capitalScale(r) ? `（${capitalScale(r)}）` : ''}` : ''],
      ['實收資本額', r.capitalPaid ? `${kComma(r.capitalPaid)} 仟元` : ''],
      /*
       * 這一列一律顯示，即使登記上沒有變更紀錄（那種會是「1911年0月0日」，
       * 跟自己去查登記看到的一樣）。整列藏起來的話，看到的人只會以為是網站漏掉了。
       *
       * 日期後面接上「查到什麼」：只有一個日期，看的人還是得往下捲到變更登記
       * 才知道公司到底動了什麼。用「查到」而不是直接寫在日期上，是因為那個日期
       * 是政府登記的核准日，跟網站查到差異的那天未必是同一天。
       */
      // 只寫登記上的最近異動日期；以前後面接「查到…（網站查到的那天）」，兩個日期擺在一起會看錯
      // （使用者：「不要顯示幾號查到他異動，這會混肴我閱讀」）。變了什麼在「更多資料」的變更登記裡
      ['最近異動日期', r.regChanged || (r.regAt ? '—' : '—　還沒查過商工登記')],
      ['下次聯絡', r.nextDate ? dateLabel(r.nextDate) : ''],
      ['最近聯絡', r.lastDate ? dateLabel(r.lastDate) : ''],
      ['名單新增', r.addedDate ? dateLabel(r.addedDate) : ''],
    ];
    rows.forEach(([k, v, copyable]) => {
      if (!v) return;
      const dd = el('dd', { textContent: v });
      if (copyable) dd.append(copyDot(copyable, `複製${k} ${copyable}`, `已複製${k}：${copyable}`));
      // 下次聯絡日旁邊一個小連結，跳到行事曆的那一天看當天還排了誰
      if (k === '下次聯絡' && r.nextDate) dd.append(' ', el('button', { className: 'link-btn cal-jump', type: 'button', textContent: '看行事曆', onclick: () => openCalendar(r.nextDate) }));
      dl.append(el('dt', { textContent: k }), dd);
    });
    // 董監事的境外法人：90 天沒查過就背景查一次，查到有的話直接補在負責人下面（不重畫詳細頁）
    if (corpsAuto() && corpsStale(r)) {
      refreshCorps([r], 1, { quiet: true }).then((got) => {
        const f = got.get(r.id);
        // 版本 663：這次查到有營造牌的，直接補一列（不重畫詳細頁）
        if (dl.isConnected) { const now = allViews().find((x) => x.id === r.id); if (now && now.builder && ![...dl.children].some((n) => n.tagName === 'DT' && n.textContent.trim() === '營造牌')) { const o = [...dl.children].find((n) => n.tagName === 'DT' && n.textContent.trim() === '負責人'); const pr = [el('dt', { textContent: '營造牌' }), el('dd', { textContent: '🚧 有營造牌（登記有綜合營造業）：一般組不能做，除非老闆另有一家沒有營造牌的公司' })]; if (o && o.nextElementSibling) o.nextElementSibling.after(...pr); else dl.prepend(...pr); } }
        if (dl.isConnected) { const now = allViews().find((x) => x.id === r.id); if (now && now.parentHint && ![...dl.children].some((n) => n.tagName === 'DT' && n.textContent.trim() === '母公司')) { const o = [...dl.children].find((n) => n.tagName === 'DT' && n.textContent.trim() === '負責人'); const pr = [el('dt', { textContent: '母公司' }), el('dd', { textContent: `${parentHintLabel(now.parentHint)}${now.parentHint.name ? `：${now.parentHint.name}` : ''}` })]; if (o && o.nextElementSibling) o.nextElementSibling.after(...pr); else dl.prepend(...pr); } }
        if (!f || !f.length || !dl.isConnected) return;
        const owner = [...dl.children].find((n) => n.tagName === 'DT' && n.textContent.trim() === '負責人');
        const pair = [el('dt', { textContent: '境外法人股東' }), el('dd', { textContent: `🌏 ${f.join('、')}` })];
        if (owner && owner.nextElementSibling) owner.nextElementSibling.after(...pair); else dl.prepend(...pair);
      }).catch(() => {});
    }
    // 行銷區域：依規範用「公司登記地址」判，跟服務區域（看實際地址）分開
    {
      const reg = window.Normalize.parseAddress(r.addressRegistered);
      const b = window.Rules && window.Rules.branchOf ? window.Rules.branchOf(reg.city, reg.district) : null;
      if (b && b.label) {
        dl.append(el('dt', { textContent: '行銷區域' }),
          el('dd', { textContent: b.label, className: b.kind === 'common' ? 'branch-common' : '' }));
      } else if (reg.city) {
        dl.append(el('dt', { textContent: '行銷區域' }),
          el('dd', { className: 'muted', textContent: `${reg.city}${reg.district} 不在劃分表上（登記地址）` }));
      }
    }
    /*
     * 只有「範圍外」才列出來。
     *
     * 使用者說「優先區域」「服務範圍」用不到，一整頁都是這種每筆都一樣的標示反而雜。
     * 範圍外不一樣：那是要走協銷的規範提醒，漏掉會踩到規則，所以留著。
     */
    if (r.territory === '範圍外') {
      dl.append(el('dt', { textContent: '服務區域' }),
        el('dd', { textContent: '範圍外——依【一般組】行銷規範第(三)項應採協銷辦理' }));
    }
    const addrRow = (label, value, note) => {
      if (!value) return;
      dl.append(el('dt', { textContent: label }));
      const dd = el('dd');
      dd.append(el('a', {
        href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`,
        target: '_blank', rel: 'noopener', textContent: value,
      }));
      if (note) dd.append(el('span', { className: 'muted', textContent: `　${note}` }));
      dl.append(dd);
    };
    addrRow('登記地址', r.addressRegistered);
    addrRow('實際地址', r.addressActual);
    // 動產擔保（同業）：這家現在跟誰借錢、什麼時候到期。
    // 使用者：「顯示在詳細頁中，別收在下面，但僅顯示最新一筆，資訊越簡單越好」——一行：金主短名、金額、到期日（還有幾天）、共幾件
    {
      dl.append(el('dt', { textContent: '動產擔保' }));
      const dd = el('dd', { className: 'detail-chattel' });
      if (r.chattel && r.chattel.length) {
        // 最新一筆＝登記核准日最新的（沒有就契約起）；都沒有的排最後
        const dk = (c) => { const m = String(c.approved || c.start || '').match(/^(\d{4})\D(\d{1,2})\D(\d{1,2})/); return m ? (+m[1]) * 10000 + (+m[2]) * 100 + (+m[3]) : -1; };
        const sorted = [...r.chattel].sort((a, b) => dk(b) - dk(a));
        // 照使用者給的範例：「中國信託資融　2024/10  金額：2,406 萬，2033/06 到期」——金主、最近一次買設備的年月
        // （契約起，沒有就登記核准日）、金額、到期年月；日期只到年月（「我只是要判斷他最近一次買設備是什麼時候而已」）
        const ym = (x) => { const m = String(x || '').match(/^(\d{4})\D(\d{1,2})/); return m ? `${m[1]}/${m[2].padStart(2, '0')}` : ''; };
        // 排成一張表，每一欄上下對齊（使用者：「排版工整一點歪來歪去」）：金主｜年月｜金額（數字靠右）｜到期
        const line = (c, extra) => {
          const since = ym(c.startUse || c.start || c.approved);
          const due = c.days == null && c.dateOdd && c.end ? '迄日有誤' : c.end ? `${ym(c.end) || c.end} 到期` : '沒有到期日';
          return el('tr', { className: `chattel-line${c.days != null && c.days >= 0 && c.days <= 92 ? ' is-soon' : ''}${extra ? ` ${extra}` : ''}` }, [
            el('td', { className: 'ch-lender', textContent: window.Chattel.lenderShort(c.lender.name) }),
            el('td', { className: 'ch-ym', textContent: since || '—' }),
            el('td', { className: 'ch-amt', textContent: `金額：${chattelMoney(c.amount)}` }),
            el('td', { className: 'ch-due', textContent: due }),
          ]);
        };
        const table = el('table', { className: 'chattel-table' });
        const body = el('tbody');
        table.append(body);
        body.append(line(sorted[0]));
        // 共幾件也留，點開看其他幾件的金額與資訊（使用者：「共幾件也要留，並且能讓我看到那幾件的金額及資訊」）
        if (sorted.length > 1) {
          const rest = sorted.slice(1).map((c) => line(c, 'is-rest'));
          rest.forEach((tr) => { tr.hidden = true; });
          const toggle = el('button', { className: 'link-btn chattel-more', type: 'button', 'aria-expanded': 'false', textContent: `共 ${sorted.length} 件 ▾` });
          toggle.onclick = () => {
            const open = toggle.getAttribute('aria-expanded') !== 'true';
            rest.forEach((tr) => { tr.hidden = !open; });
            toggle.setAttribute('aria-expanded', String(open));
            toggle.textContent = `共 ${sorted.length} 件 ${open ? '▴' : '▾'}`;
          };
          body.append(el('tr', { className: 'chattel-toggle' }, [el('td', { colSpan: 4 }, [toggle])]), ...rest);
        }
        dd.append(table);
      } else {
        dd.append(el('span', { className: 'muted', textContent: window.Chattel && window.Chattel.casesOf && r.taxId ? '清冊裡沒有' : (r.taxId ? '動保清冊還沒載好' : '沒有統編，對不到清冊') }));
      }
      dl.append(dd);
    }
    // 變更登記：查核結果與異動明細
    {
      dl.append(el('dt', { textContent: '變更登記' }));
      const dd = el('dd');
      if (r.regChanges && r.regChanges.length) {
        /*
         * 歷次變更全部列出來，新到舊。
         *
         * 只留最後一次的時候，10/8 查到變更地址就把 9/16 的增資蓋掉了，
         * 看的人以為這家從來沒增過資。變更是一件一件發生的，就一件一件記。
         */
        // 使用者：「僅顯示最新的就好」——先只列最新一次，其餘收在「還有 N 次」裡點開看
        const item = (c) => {
          const li = el('li', {}, [
            el('b', { textContent: `${dateLabel(c.date)}　${(c.kinds || []).map((k) => REG_KIND_LABEL[k]).join('、')}` }),
          ]);
          Object.entries(c.changes || {}).forEach(([key, ch]) => {
            const label = (REGISTRY_FIELDS.find(([k]) => k === key) || [, key])[1];
            li.append(el('div', { className: 'muted', textContent: `${label}：${ch.from || '（空）'} → ${ch.to}` }));
          });
          return li;
        };
        const ol = el('ol', { className: 'reg-history' }, [item(r.regChanges[0])]);
        dd.append(ol);
        if (r.regChanges.length > 1) {
          dd.append(el('details', { className: 'reg-history-more' }, [
            el('summary', { textContent: `還有 ${r.regChanges.length - 1} 次較早的變更` }),
            el('ol', { className: 'reg-history' }, r.regChanges.slice(1).map(item)),
          ]));
        }
        dd.append(el('div', { className: 'muted', textContent: '已依登記更新上面的欄位。' }));
      } else {
        if (r.regError) {
          dd.append(document.createTextNode('未查核：查不到'));
          dd.append(el('div', { className: 'muted', textContent: `商工登記查不到這家（${r.regError}）。統編或公司名稱跟登記不一樣就會查不到，改對之後明天自動更新會再查，或用選單「從商工登記更新公司資料」馬上查。` }));
        } else if (r.regAt) {
          dd.append(document.createTextNode('無變更'));
        } else {
          dd.append(document.createTextNode('未查核'));
          dd.append(el('div', { className: 'muted', textContent: registryBackendActive()
            ? '還沒查過商工登記：後台每天清晨 05:30 查全部名單（新名單 05:00 先挑好，同一天就查得到），或用選單「從商工登記更新公司資料」馬上查。'
            : '還沒查過商工登記：跨過 0:00 會自動查一次全部名單，之後新增的客戶要等明天，或用選單「從商工登記更新公司資料」馬上查。' }));
        }
      }
      /*
       * 兩個日期常常不一樣，被問過「是不是沒同步更新」：異動日是最後一次真的有變動
       * 的那天（那天就套用進名單了），查核日是最後一次去對登記的那天。後者比較新
       * 就等於「後來再查過，沒有新的變動」，講白比較不會被誤會。
       */
      if (r.regAt) {
        const checkedOn = new Date(r.regAt).toISOString().slice(0, 10);
        const stale = r.regChange && r.regChange.date && r.regChange.date < checkedOn;
        dd.append(el('div', {
          className: 'muted',
          textContent: stale
            ? `最近查核 ${dateLabel(checkedOn)}：這天再對過一次，跟登記一樣，沒有新的變動`
            : `最近查核 ${dateLabel(checkedOn)}`,
        }));
      }
      dl.append(dd);
    }
    /*
     * 詳細頁的資料分兩層（使用者：「你能夠幫我把系統畫面簡化嗎」→ 選「資料欄位分兩層」，「成立年不要藏起來，這是我判斷的重要指標」）：
     * 常看的直接顯示；其他的收進「更多資料 ▸」。卡片上拿掉的名單檔名、產業別也在這裡。
     */
    {
      // 最近異動日期也直接顯示（使用者：「最近異動日也顯示在詳細頁裡，不要收在下面」）；實收資本額也是（「實收資本額也不要收在下面」）
      const KEEP = new Set(['統一編號', '負責人', '境外法人股東', 'KEYMAN', '成立時間', '資本總額', '實收資本額', '最近異動日期', '動產擔保', '下次聯絡', '最近聯絡', '登記地址', '實際地址']);
      // 動產擔保接在最近異動日期後面、下次聯絡前面（跟成立年、資本額這些判斷用的放一起）
      const dtOf = (t) => [...dl.children].find((n) => n.tagName === 'DT' && n.textContent.trim() === t);
      const ch = dtOf('動產擔保'); const nx = dtOf('下次聯絡');
      if (ch && nx) { const chDd = ch.nextElementSibling; nx.before(ch); if (chDd && chDd.tagName === 'DD') nx.before(chDd); }
      // 統編放最上面（使用者：「幫我把統編移到上面」）
      const tax = dtOf('統一編號');
      if (tax) { const taxDds = []; for (let n = tax.nextElementSibling; n && n.tagName === 'DD'; n = n.nextElementSibling) taxDds.push(n); dl.prepend(tax, ...taxDds); }
      const more = el('dl', { className: 'detail-grid detail-more-grid' });
      [...dl.children].forEach((node) => {
        if (node.tagName !== 'DT') return;
        if (KEEP.has(node.textContent.trim())) return;
        // 一個 dt 後面可能跟著一個 dd（少數區塊 dd 是後來才 append 的，跟著搬）
        const dds = [];
        for (let n = node.nextElementSibling; n && n.tagName === 'DD'; n = n.nextElementSibling) dds.push(n);
        more.append(node, ...dds);
      });
      if (r.source) more.append(el('dt', { textContent: '名單來源' }), el('dd', { textContent: r.source.replace(/\.pdf$/i, '') }));
      // 版本 666：整張資料表收成一行「公司資料」，預設收著（版本 314 是只收後半、預設展開）
      const det = el('details', { className: 'detail-section detail-more', open: foldOpen('detail-more-open') });
      det.addEventListener('toggle', () => foldSave('detail-more-open', det.open));
      det.append(el('summary', {}, [el('h3', { textContent: '公司資料（統編、地址、同老闆、變更登記…）' })]), dl);
      if (more.childElementCount) det.append(more);
      if (lateGroup) det.append(lateGroup);
      body.append(det);
    }
    {
      const near = nearbySection(r);
      body.append(near);
      // 從名單點出去又回來：這一段展開、捲回剛看的那一列（版本 468）
      if (nearbyReturn) {
        const last = nearbyReturn.last;
        near.drawRows();
        near.open = true;
        requestAnimationFrame(() => {
          const row = [...near.querySelectorAll('.nearby-row')].find((x) => x.dataset.nearbyId === last) || near;
          row.scrollIntoView({ block: 'center' });
        });
      }
    }

    // 通話紀錄表單
    const section = el('div', { className: 'detail-section log-section' }, [el('div', { className: 'log-title' }, [el('h3', { textContent: '記錄這通電話' }),
      el('button', { className: `btn btn-tiny deal-btn${r.dealWon === todayISO() ? ' is-on' : ''}`, type: 'button', textContent: r.dealWon === todayISO() ? '🎉 今天成交' : '🎉 成交', title: '這家成交了：成交日填今天（按錯可以復原）', 'data-id': r.id, onclick: () => pressDeal(r.id) })])]);
    const form = el('div', { className: 'logform' });
    const memo = el('textarea', { placeholder: '這通電話聊了什麼？（例如：總機轉接財務長，約下週三拜訪）' });
    const outcomeSel = el('select');
    ['noanswer', 'contacted', 'blocked'].forEach((k) => {
      outcomeSel.append(el('option', { value: k, textContent: OUTCOME_LABEL[k] }));
    });
    outcomeSel.value = r.outcome === 'new' ? 'noanswer' : r.outcome;
    const nextInput = el('input', { type: 'date', value: r.nextDate || '' });
    /*
     * 約到拜訪：勾了就記在這則紀錄上（meeting、meetingDate＝下次聯絡日），行事曆那天標 🚗、列在拜訪組，
     * 附近可以順訪的算「約過見面」。這是判斷拜訪的唯一入口（使用者：「紀錄這次拜訪那個功能我用不到，
     * 請刪掉並且將判斷拜訪的能力在訪談紀錄內」「只有我勾選要拜訪才是約到拜訪」），內容寫什麼都不算。不勾就跟以前一模一樣。
     */
    const meet = el('input', { type: 'checkbox', className: 'meet-check' });
    const meetLabel = el('label', { className: 'meet-label', title: '這通約到了拜訪：下次聯絡日那天行事曆標 🚗、列在拜訪組' }, [meet, document.createTextNode(' 🚗 約到拜訪')]);
    // 庶務處理（版本 597）：下次聯絡日那天要去收件、留名片、蓋章、送資料——行事曆標 📋、照樣算車程，不算拜訪場數。跟約到拜訪二選一
    const errandChk = el('input', { type: 'checkbox', className: 'errand-check' });
    const errandLabel = el('label', { className: 'meet-label', title: '要去蓋章、送資料、對保：行事曆標 📋、算車程，不算拜訪場數' }, [errandChk, document.createTextNode(' 📋 庶務處理')]);
    // 留名片／收件（版本 599）：跟庶務處理一樣不算拜訪，次數另外算；三個勾只能勾一個
    const cardChk = el('input', { type: 'checkbox', className: 'card-check' });
    const cardLabel = el('label', { className: 'meet-label', title: '要去留名片、收件、送東西：行事曆標 🪪、算車程，不算拜訪場數' }, [cardChk, document.createTextNode(' 🪪 留名片／收件')]);
    const errandAny = () => errandChk.checked || cardChk.checked;
    const booking = () => meet.checked || errandAny();
    // 出發、抵達時間：勾了約到拜訪才出現，記在那則紀錄上（meetingDepart、meetingArrive），行事曆照抵達時間排、格子與行程都寫出來
    // （使用者：「當我勾約到拜訪的話請給我出發時間和抵達時間可以選，並且在行事曆上也要給我」）
    const departInput = el('input', { type: 'time', className: 'meet-depart' });
    const arriveInput = el('input', { type: 'time', className: 'meet-arrive' });
    const meetTimes = el('div', { className: 'row meet-times', hidden: true }, [
      el('span', { className: 'muted', textContent: '出發' }), departInput,
      el('span', { className: 'muted', textContent: '抵達' }), arriveInput,
    ]);
    /*
     * 約在哪裡（版本 740）：寫到約在公司以外的地方才出現這一行，沒寫到就跟以前一樣什麼都沒有。
     * 改過的優先（清空＝去公司）；改期沒再寫地點的，沿用原本約的那裡。
     */
    const spotIn = el('input', { type: 'text', className: 'meet-place', maxLength: 80, autocomplete: 'off', title: '約在哪裡：行事曆的地點、導航、出發時間照這裡算；清空就是去公司' });
    const spotNote = el('small', { className: 'muted' });
    const spotRow = el('div', { className: 'meet-spot', hidden: true }, [el('span', { className: 'muted', textContent: '📍 約在' }), spotIn, spotNote]);
    let spotMine = false;   // 自己改過
    let spotKept = false;   // 沿用原本約的那裡
    let spotGot = null;
    const spotNow = () => (spotRow.hidden ? null : spotOf(spotIn.value));
    const meetLeg = legHint(() => nextInput.value, () => spotView(r, spotNow()), departInput, arriveInput);   // 版本 592：車程、建議出發
    meetTimes.append(meetLeg);
    meetTimes.append(spotRow);
    const liveSpot = () => {
      if (!booking()) return;
      const text = memo.value;
      spotGot = readSpot(text, r);
      const old = groupVisit && !spotGot && !/(?:到|去|在|來|回)(?:他們?|貴)?公司/.test(text) ? placeOfLog(groupVisit.log, allViews().find((x) => x.id === groupVisit.owner)) : null;
      if (!spotMine) { spotKept = !!old; spotIn.value = spotGot ? spotGot.place : old ? old.place : ''; }
      spotRow.hidden = !spotMine && !spotIn.value;
      const far = spotIn.value.trim() && !spotOf(spotIn.value).district ? '；看不出在哪一區，車程可能不準' : '';
      spotNote.textContent = spotMine ? `${spotIn.value.trim() ? '照你改的' : '清空了，照公司地址算'}${far}` : spotKept ? `沿用原本約的地方，不對直接改${far}` : spotGot ? `照你寫的「${spotGot.say}」，不對直接改，清空就是去公司${far}` : '';
    };
    /*
     * 順訪的時間自己帶（版本 762；使用者 2026/12/31 打「下周一上午去（那天約好的另一家）拜訪前順訪留名片一下吧」，日期、留名片都帶好了，
     * 出發、抵達卻是空的：「時間沒有自動帶」「請調整」）。內容沒寫鐘點、抵達那格還空著（或是上一次這裡帶的）才帶，自己填過的不動：
     *   1. 那天行事曆上已經排了別家、而且有抵達時間：內容提到那一家（寫前面兩個字以上就認），或寫了順訪／順路／順便而那天只有一場
     *      → 排在那一場「前面」：那場的抵達 − 這裡停留（拜訪 1 小時、庶務與留名片 15 分）− 開過去的車程 − 停車 10 分，取整到 5 分；
     *        寫了「拜訪後／談完／結束後」→ 排在後面：那場的抵達 + 談 1 小時 + 車程 + 停車。
     *   2. 對不到哪一場，但寫了上午／早上／下午 → 先帶 10:00／14:00，底下講明是照上午帶的。
     * 出發時間照舊由車程那一行（legHint）接著帶。底下一行寫是照哪一場、怎麼算的。
     */
    const rideNote = el('small', { className: 'muted meet-ride', hidden: true });
    meetTimes.append(rideNote);
    let rideAuto = '';
    const RIDE_STAY = 15;
    const rideRead = () => {
      const T = window.Travel; const day = nextInput.value; const text = memo.value;
      if (!T || !booking() || !day || !text.trim()) return null;
      if (window.Voice && window.Voice.parseWhen(text, todayISO()).time) return null;   // 寫了鐘點的照鐘點（版本 690）
      const mine = new Set([r.id, ...groupMembers(r).map((m) => m.id)]);
      const stops = (calEvents().get(day) || []).filter((x) => (x.kind === 'visit' || x.kind === 'errand') && !x.done && !mine.has(x.v.id) && T.toMin(x.arrive) != null);
      const named = (x) => { const n = shortCo(x.v.company); return n.length >= 2 && text.includes(n.slice(0, 2)); };   // 紀錄裡常只寫公司名前面兩個字
      const along = /順訪|順路|順便|順道|順帶/.test(text);
      const hit = stops.filter(named);
      const anchor = hit[0] || (along && stops.length === 1 ? stops[0] : null);
      const floor5 = (n) => Math.floor(n / 5) * 5; const ceil5 = (n) => Math.ceil(n / 5) * 5;
      if (anchor) {
        const me = spotView(r, spotNow());
        const after = /(?:拜訪|訪|談|開會|結束|那邊|那場)\s*(?:完|之後|以後|後)|(?:完|結束)\s*(?:再|後|之後)|回程/.test(text);
        const a = T.toMin(anchor.arrive);
        const ends = after ? [anchor.at, me] : [me, anchor.at];
        const when = new Date(`${day}T${T.toHm(after ? a + T.MEETING : a - 30)}:00`).getTime();
        const m = T.minutes(visitAddr(ends[0]), visitAddr(ends[1]), districtXY(ends[0]), districtXY(ends[1]), when) || { min: 20, src: 'est' };
        const stay = meet.checked ? T.MEETING : RIDE_STAY;
        const at = after ? ceil5(a + T.MEETING + m.min + T.BUFFER) : floor5(a - stay - m.min - T.BUFFER);
        if (at < 6 * 60 || at > 22 * 60) return null;
        const co = shortCo(anchor.v.company);
        return { hm: T.toHm(at), note: after
          ? `🧭 接在 ${anchor.arrive}「${co}」後面：談 1 小時、開過來約 ${m.min} 分${m.src === 'est' ? '（照區估）' : ''}，抵達帶 ${T.toHm(at)}，可以改`
          : `🧭 排在 ${anchor.arrive}「${co}」前面：這裡留 ${stay} 分、開過去約 ${m.min} 分${m.src === 'est' ? '（照區估）' : ''}，抵達帶 ${T.toHm(at)}，可以改` };
      }
      const part = /上午|早上/.test(text) ? ['上午', '10:00'] : /下午|午後/.test(text) ? ['下午', '14:00'] : null;
      if (part) return { hm: part[1], note: `🧭 只寫了${part[0]}，${along || stops.length ? '對不到那天哪一場有排時間的拜訪，' : ''}抵達先帶 ${part[1]}，可以改` };
      return null;
    };
    const liveRide = () => {
      const free = !arriveInput.value || arriveInput.value === rideAuto;
      const got = free ? rideRead() : null;
      const want = got ? got.hm : '';
      if (free && arriveInput.value !== want) { arriveInput.value = want; rideAuto = want; arriveInput.dispatchEvent(new Event('change')); }
      rideAuto = want;
      rideNote.textContent = got ? got.note : '';
      rideNote.hidden = !got || !booking();
    };
    arriveInput.addEventListener('input', () => { if (arriveInput.value !== rideAuto) { rideAuto = ''; rideNote.hidden = true; } });
    const rideHook = () => { if (!rideNote.isConnected) { travelHooks.delete(rideHook); return; } liveRide(); };
    travelHooks.add(rideHook);
    const syncMeetTimes = () => { meetTimes.hidden = !booking(); if (booking()) { liveSpot(); liveRide(); meetLeg.refresh(); } };
    /*
     * 整組約了、還沒過也還沒去過的那次拜訪（版本 397；使用者 10/28：「我要你幫我修正到不管是到客戶那或關企紀錄拜訪內容都可以做修改」）。
     * 自己或同老闆連結的哪一家約的都算：記錄欄寫出來；勾「約到拜訪」就是改這次拜訪（日期、出發、抵達先帶入原本的），
     * 存的時候那則勾了約到拜訪的紀錄記在約的那家，整組不會變成兩個拜訪。
     */
    const groupVisit = (() => {
      const ids = [r.id, ...members.map((m) => m.id)];
      const day0 = todayISO();
      let best = null;
      ids.forEach((id) => {
        const l = latestMeetLog(id);
        if (!l || !l.meetingDate || l.meetingDate < day0 || isStoodLog(l) || visitWent(l, ids)) return;
        const v = allViews().find((x) => x.id === id);
        if (!v || v.nextDate !== l.meetingDate) return;
        if (!best || (l.createdAt || 0) > (best.log.createdAt || 0)) best = { log: l, owner: id, company: v.company };
      });
      return best;
    })();
    /*
     * 固定這天：使用者「打完這通電話，我確定一定要下週二再撥，但我怕會因為每天上線通數洗掉」。
     * 勾了就記 pinDate：照上限重排、「今天的 N 家挪到下個上班日」、週五「未跟完的移到下週」
     * 都跳過這家；卡片標 📌。下次再記一通沒勾就解除。
     */
    const pin = el('input', { type: 'checkbox', className: 'pin-check', checked: !!r.pinDate });
    const pinLabel = el('label', { className: 'meet-label', title: '這天一定要打：照上限重排、挪到下個上班日、移到下週都不會動到這家。自己在日期欄選的日期會自動勾，不要固定就取消' }, [pin, document.createTextNode(' 📌 固定這天')]);
    /*
     * 自己選的日期自動固定（版本 620；使用者 2026/12/24 問「主力名單填下次聯絡日的都有如實出現嗎?」，
     * 查到每天清晨照上限重排會把沒勾 📌 的往後推（12/17～12/24 有 324 家親手排的日期被改掉）→ 選「做，親手填的一律固定」）。
     * 日期欄改成跟原本不一樣的日期（自己點、按「明天／一週後…」、講話帶進來的）就自動勾；
     * 系統帶的（沒成原因自動帶幾個月後）不勾。使用者取消勾選的，同一次就照他的。
     */
    let pinTouched = false;
    pin.addEventListener('change', () => { pinTouched = true; });
    nextInput.addEventListener('change', () => {
      if (pinTouched) return;
      const v = nextInput.value;
      if (!v || v === (r.nextDate || '') || v === nextInput.dataset.longAuto) { pin.checked = !!r.pinDate && v === (r.nextDate || ''); return; }
      pin.checked = true;
    });
    /*
     * 沒成的原因（版本 496）：被拒絕、送件沒過不結案。選了原因，日期欄沒自己改過就自動帶幾個月後（額度不夠、銀行還借得到、送件沒過 6 個月，時機未到 3 個月），
     * 卡片標 ⏳，到期排回來（一天最多 LONG_CAP 家，不擠新名單）；這段期間有增資、遷址、得標等新動靜會提早提醒。
     * 中租往來的不自動帶日期（它的下次聯絡日是合約結束時間，不動）。選「不用追了」就拿掉。
     */
    const longSel = el('select', { className: 'long-sel', title: '被拒絕或送件沒過：選原因，自動排幾個月後再聯絡' });
    longSel.append(el('option', { value: '', textContent: r.longTrack ? '（照舊）' : '—' }));
    Object.entries(LONG_REASONS).forEach(([k, [label, mo]]) => longSel.append(el('option', { value: k, textContent: `${label}（${mo} 個月後）` })));
    if (r.longTrack) longSel.append(el('option', { value: 'off', textContent: '不用追了' }));
    if (r.longTrack) longSel.value = r.longTrack.reason;
    longSel.addEventListener('change', () => {
      const k = longSel.value;
      if (!LONG_REASONS[k] || r.dealingKind === 'active') return;
      const untouched = !nextInput.value || nextInput.value === (r.nextDate || '') || nextInput.dataset.longAuto === nextInput.value;
      if (!untouched) return;
      const got = window.Holidays ? window.Holidays.nextWorkday(addMonths(todayISO(), LONG_REASONS[k][1])) : { iso: addMonths(todayISO(), LONG_REASONS[k][1]) };
      nextInput.value = got.iso; nextInput.dataset.longAuto = got.iso;
      nextInput.dispatchEvent(new Event('change'));
    });
    /*
     * 拜訪完有沒有請對方介紹（版本 496）：約的那天到了、7 天內還沒記拜訪後的紀錄，記錄欄多一題。
     * 選「介紹了公司」，存完直接開新增客戶，記下是哪家介紹的、排到最前。不選也能存；答了的會記在這則紀錄上（askRef），覆盤算開口率。
     */
    // 剛去過的那趟（拜訪或庶務）：約的那天到了、7 天內、之後還沒記過紀錄
    const justTrip = (() => {
      const ids = [r.id, ...members.map((m) => m.id)];
      const day0 = todayISO();
      let best = null;
      ids.forEach((id) => {
        const l = latestMeetLog(id);
        if (!l || !l.meetingDate || l.meetingDate > day0 || -dayDiff(l.meetingDate) > 7) return;
        if (state.logs.some((o) => ids.includes(o.recordId) && o.logId !== l.logId && (o.date || '') >= l.meetingDate && (o.createdAt || 0) > (l.createdAt || 0))) return;
        if (!best || (l.createdAt || 0) > (best.createdAt || 0)) best = l;
      });
      return best;
    })();
    const justVisited = !!(justTrip && tripKindOf(justTrip) === 'visit');   // 庶務處理、放鳥不問介紹
    let askRef = '';
    const refRow = el('div', { className: 'row ref-ask', hidden: !justVisited }, [el('span', { className: 'muted', textContent: '🤝 拜訪時有請對方介紹嗎？' })]);
    const refBtns = [['no', '沒問'], ['asked', '問了，沒介紹'], ['gave', '介紹了公司']].map(([k, label]) => {
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: label });
      b.onclick = () => { askRef = askRef === k ? '' : k; refBtns.forEach((x) => x.classList.toggle('is-on', x.dataset.k === askRef)); };
      b.dataset.k = k;
      return b;
    });
    refRow.append(...refBtns);
    /*
     * 剛去的這趟是拜訪還是庶務（版本 598；使用者 2026/12/21「我怕當下我忘記按」）：
     * 去過回來記紀錄時再問一次，按了馬上改那則約的紀錄（不用等存），改成庶務就不問介紹、不算拜訪場數。
     */
    const tripRow = el('div', { className: 'row ref-ask trip-ask', hidden: !justTrip }, [el('span', { className: 'muted', textContent: justTrip ? `🧭 ${dateLabel(justTrip.meetingDate)} 去的這趟是？` : '' })]);
    // 版本 599：多一個「留名片／收件」
    const tripBtns = [['visit', '🚗 拜訪（坐下來談）'], ['errand', '📋 庶務處理'], ['card', '🪪 留名片／收件'], ['stood', '🐦 放鳥']].map(([k, label]) => {
      const b = el('button', { className: `btn btn-tiny${justTrip && tripKindOf(justTrip) === k ? ' is-on' : ''}`, type: 'button', textContent: label });
      b.dataset.trip = k;
      b.dataset.errand = String(k !== 'visit');
      b.onclick = async () => {
        if (!justTrip || tripKindOf(justTrip) === k) return;
        const patch = tripPatch(k);
        try {
          await window.Store.updateLog(justTrip.logId, patch, justTrip.uid);
          state.logs = await window.Store.allLogs();
          Object.assign(justTrip, patch);
        } catch (err) { console.error('切換庶務處理失敗', err); toast(`改不了：${err && err.message ? err.message : err}`); return; }
        tripBtns.forEach((x) => x.classList.toggle('is-on', x.dataset.trip === k));
        refRow.hidden = k !== 'visit';
        if (k !== 'visit') { askRef = ''; refBtns.forEach((x) => x.classList.remove('is-on')); }
        touch(); scheduleSync();
        toast(k !== 'visit' ? `這趟改成${TRIP_KIND[k].label}，不算拜訪場數` : '這趟算拜訪');
      };
      return b;
    });
    tripRow.append(...tripBtns);
    /*
     * 他用哪句拒絕、我回了什麼（版本 546）：都可以不填。選了一句才出現「我回了什麼」那格；
     * 有沒有約到不用另外記，從「🚗 約到拜訪」自己接。選「沒成的原因：銀行還借得到」又沒選這排，就當他說了「銀行額度還很多」，不用選兩次。
     */
    let objection = '';
    const replyIn = el('input', { type: 'text', className: 'obj-reply', maxLength: 80, placeholder: '我回了什麼（一句就好，可不填）', hidden: true });
    const objRow = el('div', { className: 'row obj-ask' }, [el('span', { className: 'muted', textContent: '🗣 他說' })]);
    const objBtns = [...Object.entries(OBJECTIONS).map(([k, d]) => [k, d.label]), ['other', OBJ_OTHER]].map(([k, label]) => {
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: label });
      b.dataset.k = k;
      b.onclick = () => { setObjection(objection === k ? '' : k); writeDraft(); if (objection) replyIn.focus(); };
      return b;
    });
    const setObjection = (k) => {
      objection = k;
      objBtns.forEach((x) => x.classList.toggle('is-on', x.dataset.k === objection));
      replyIn.hidden = !objection;
      if (objection && outcomeSel.value === 'noanswer') outcomeSel.value = 'contacted';
      if (objection && !result) setResult('no');
    };
    objRow.append(...objBtns, replyIn);
    /*
     * 誰接的＋結果（版本 570）：兩排按鈕，都可以不按。說明在 WHO 那段。
     * 「約到拜訪」跟「🚗 約到拜訪」那個勾是同一件事，按哪邊都一樣；選了「🗣 他說」哪一句又沒按結果，就當拒絕。
     */
    let who = '';      // boss｜fin｜desk｜none｜note
    let whoPicked = false;   // 版本 735：自己點過誰接的（點掉也算），文字就不再幫他選
    let whoAuto = '';        // 照文字選的那一個
    let whoOutcome = '';     // 照文字選之前的狀態（選了會跟著變已聯絡／未接通），句子改掉時還原
    const whoNote = el('p', { className: 'muted live-who', hidden: true });
    let result = '';   // meet｜again｜no
    const whoRow = el('div', { className: 'row tap-ask who-ask' }, [el('span', { className: 'muted', textContent: '📞 誰接的' })]);
    const whoBtns = [...Object.entries(WHO), ['note', `📝 ${WHO_NOTE}`]].map(([k, label]) => {
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: label, title: k === 'note' ? '待辦、查餘額這類不是打電話的備註：不算一通、不改洽談狀態' : '' });
      b.dataset.k = k;
      b.onclick = () => { whoPicked = true; whoAuto = ''; whoNote.hidden = true; setWho(who === k ? '' : k); writeDraft(); };
      return b;
    });
    const resRow = el('div', { className: 'row tap-ask res-ask' }, [el('span', { className: 'muted', textContent: '結果' })]);
    const resBtns = Object.entries(CALL_RESULT).map(([k, label]) => {
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: k === 'meet' ? `🚗 ${label}` : label });
      b.dataset.k = k;
      b.onclick = () => { setResult(result === k ? '' : k, true); writeDraft(); };
      return b;
    });
    const paintWho = () => {
      whoBtns.forEach((x) => x.classList.toggle('is-on', x.dataset.k === who));
      resBtns.forEach((x) => x.classList.toggle('is-on', x.dataset.k === result));
    };
    const deskBox = el('div', { className: 'desk-box', hidden: true });
    /*
     * 老闆幾點會在（版本 599；使用者 2026/12/21 看了「被財務或總機擋下來時記老闆幾點在、到時間跳到最上面」說「好，都做」）：
     * 按了財務／總機才出現。填了時間，存的時候設成這家的回撥提醒（remindAt，跟詳細頁「回撥提醒」同一個），
     * 時間到了在「今天要打」最上面變紅、跳通知；下次聯絡日沒自己改的話改成那天。紀錄上記 bossAt 留著以後算老闆幾點最好找。
     */
    let bossDay = 'today';   // today｜next（下個上班日）
    const bossTime = el('input', { type: 'time', className: 'boss-time', step: 300 });
    const bossDayBtns = [['today', '今天'], ['next', '下個上班日']].map(([k, label]) => {
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: label });
      b.dataset.k = k;
      b.onclick = () => { bossDay = k; paintBoss(); writeDraft(); };
      return b;
    });
    const bossHint = el('small', { className: 'muted boss-hint' });
    const bossRow = el('div', { className: 'row tap-ask boss-ask', hidden: true }, [el('span', { className: 'muted', textContent: '⏰ 老闆幾點會在？' }), bossTime, ...bossDayBtns, bossHint]);
    /** 填的時間 → { ts, iso }；今天的時間已經過了就改下個上班日 */
    const bossWhen = () => {
      const hm = bossTime.value;
      if (!/^\d{2}:\d{2}$/.test(hm)) return null;
      const [h, mi] = hm.split(':').map(Number);
      const at = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h, mi, 0, 0).getTime(); };
      const nextWork = (iso) => (window.Holidays ? window.Holidays.nextWorkday(iso).iso : iso);
      let iso = bossDay === 'next' ? nextWork(addDays(todayISO(), 1)) : todayISO();
      if (at(iso) <= Date.now()) iso = nextWork(addDays(todayISO(), 1));
      return { ts: at(iso), iso, moved: bossDay === 'today' && iso !== todayISO() };
    };
    const paintBoss = () => {
      bossDayBtns.forEach((b) => b.classList.toggle('is-on', b.dataset.k === bossDay));
      const w = bossWhen();
      bossHint.textContent = w ? `${w.moved ? '今天已經過了，' : ''}${whenLabel(w.ts)} 跳到今天要打最上面` : '填了到時間會跳到最上面提醒你打';
    };
    bossTime.addEventListener('input', () => { paintBoss(); writeDraft(); });
    bossTime.addEventListener('change', () => { paintBoss(); writeDraft(); });
    paintBoss();
    const setWho = (k) => {
      who = k;
      setTimeout(() => liveHint(), 0);   // 版本 695：改成只記事就不帶時間點
      bossRow.hidden = k !== 'fin' && k !== 'desk';
      // 總機接的：出過總機小卡（版本 585）
      deskBox.textContent = '';
      deskBox.hidden = k !== 'desk';
      if (k === 'desk') { try { deskBox.append(deskCard(r)); } catch (e) { console.error('過總機小卡', e); deskBox.hidden = true; } }
      if (k === 'none' || k === 'note') { if (result) setResult('', true); }
      if (k === 'none' && outcomeSel.value !== 'blocked') outcomeSel.value = 'noanswer';
      if (WHO[k] && k !== 'none' && outcomeSel.value === 'noanswer') outcomeSel.value = 'contacted';
      paintWho();
    };
    // fromBtn：按按鈕來的才去動那個勾；勾自己變的時候只跟著換顏色
    const setResult = (k, fromBtn) => {
      const was = result;
      result = k;
      if (k && (who === 'none' || who === 'note')) who = '';
      if (k && outcomeSel.value === 'noanswer') outcomeSel.value = 'contacted';
      if (fromBtn && (k === 'meet') !== meet.checked && (k === 'meet' || was === 'meet')) { meet.checked = k === 'meet'; meet.dispatchEvent(new Event('change')); }
      paintWho();
    };
    whoRow.append(...whoBtns);
    resRow.append(...resBtns);
    longSel.addEventListener('change', () => { if (longSel.value === 'bank' && !objection) { setObjection('bank'); writeDraft(); } });
    /*
     * 打到一半的草稿保存在這台裝置（每家各一份）。
     *
     * 打字打到一半接到另一通、關掉視窗、按了提醒或連結讓詳細頁重畫，字就不見了。
     * 每打一個字就存，回到這家自動填回來，存好紀錄才清掉。
     */
    const DRAFT_KEY = `log-draft:${r.id}`;
    /*
     * 草稿存兩份：localStorage 一份、記憶體一份。
     *
     * localStorage 會失效（無痕模式、空間滿了、隱私設定），而它一失效就完全無聲，
     * 打到一半的字在下一次重畫就沒了。記憶體那份至少撐得過同一次開著網站的期間，
     * 而詳細頁重畫正是最常把字弄丟的時候。
     */
    const readDraft = () => {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) { /* 無痕模式 */ }
      return logDrafts.get(r.id) || null;
    };
    const writeDraft = () => {
      const d = { text: memo.value, outcome: outcomeSel.value, nextDate: nextInput.value, meet: meet.checked, errand: errandChk.checked, card: cardChk.checked, depart: departInput.value, arrive: arriveInput.value, departAuto: meetLeg.isAuto(), ...(spotMine ? { spot: spotIn.value } : {}), pin: pin.checked, objection, reply: replyIn.value, who, whoPicked, whoAuto, result, bossTime: bossTime.value, bossDay, at: Date.now() };
      const keep = d.text.trim() || d.nextDate !== (r.nextDate || '') || d.meet || d.errand || d.card || d.pin !== !!r.pinDate || !!d.objection || !!d.who || !!d.result;
      if (keep) logDrafts.set(r.id, d); else logDrafts.delete(r.id);
      try {
        if (keep) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
        else localStorage.removeItem(DRAFT_KEY);
      } catch (e) { /* 無痕模式 */ }
      draftNote.hidden = !memo.value.trim();
    };
    const clearDraft = () => {
      logDrafts.delete(r.id);
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* 無痕模式 */ }
    };
    const draftNote = el('p', { className: 'muted draft-note', hidden: true });
    // 存檔失敗的原因要留在畫面上，不能只靠兩秒就消失的 toast
    const saveErr = el('p', { className: 'save-err', hidden: true });
    const draft = readDraft();
    if (draft && (draft.text || draft.nextDate || draft.meet || draft.errand || draft.card || draft.objection || draft.who || draft.result)) {
      memo.value = draft.text || '';
      if (draft.objection && (OBJECTIONS[draft.objection] || draft.objection === 'other')) { setObjection(draft.objection); replyIn.value = draft.reply || ''; }
      if (draft.outcome) outcomeSel.value = draft.outcome;
      // 草稿裡的日期已經過了（幾天前打到一半的）就不帶回來（版本 611）：以前會帶回來，直接存就把下次聯絡日寫成過去的日期、從今天要打掉出去
      if (draft.nextDate && draft.nextDate >= todayISO()) nextInput.value = draft.nextDate;
      meet.checked = !!draft.meet;
      errandChk.checked = !draft.meet && !!draft.errand;
      cardChk.checked = !draft.meet && !draft.errand && !!draft.card;
      if (draft.bossTime) { bossTime.value = draft.bossTime; bossDay = draft.bossDay === 'next' ? 'next' : 'today'; paintBoss(); }
      departInput.value = draft.depart || ''; if (draft.departAuto) meetLeg.markAuto(); arriveInput.value = draft.arrive || ''; if (draft.spot !== undefined) { spotMine = true; spotIn.value = draft.spot; } syncMeetTimes();
      if (draft.pin !== undefined) pin.checked = !!draft.pin;
      if (CALL_RESULT[draft.result]) result = draft.result;
      if (WHO[draft.who] || draft.who === 'note') who = draft.who;
      whoAuto = who && draft.whoAuto === who ? who : ''; whoPicked = !!draft.whoPicked || (!!who && !whoAuto);
      bossRow.hidden = who !== 'fin' && who !== 'desk';
      if (meet.checked) result = 'meet';
      paintWho();
      draftNote.hidden = !memo.value.trim() && !objection;
      const discard = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '丟掉草稿' });
      discard.onclick = () => { memo.value = ''; spotMine = false; replyIn.value = ''; setObjection(''); setWho(''); whoPicked = false; whoAuto = ''; whoNote.hidden = true; result = ''; paintWho(); nextInput.value = r.nextDate || ''; nextInput.dispatchEvent(new Event('change')); clearDraft(); draftNote.hidden = true; };
      draftNote.append(document.createTextNode(`還沒送出的草稿已填回來（${whenLabel(draft.at || Date.now())}）　`), discard);
    }
    memo.addEventListener('input', writeDraft);
    replyIn.addEventListener('input', writeDraft);
    outcomeSel.addEventListener('change', writeDraft);
    nextInput.addEventListener('change', writeDraft);
    nextInput.addEventListener('change', () => { if (booking()) { liveRide(); meetLeg.refresh(); } });
    memo.addEventListener('input', () => { if (booking()) setTimeout(liveRide, 0); });   // 版本 762：等日期、地點那幾個先帶完
    // 整組已經約了：先帶入原本約的日期與時間（拜訪、庶務都一樣）
    const fillFromGroup = () => {
      if (!groupVisit) return;
      if (!departInput.value) { departInput.value = groupVisit.log.meetingDepart || ''; if (groupVisit.log.meetingDepartAuto) meetLeg.markAuto(); }
      if (!arriveInput.value) arriveInput.value = groupVisit.log.meetingArrive || '';
      if (nextInput.value === (r.nextDate || '') && nextInput.value !== groupVisit.log.meetingDate) { nextInput.value = groupVisit.log.meetingDate; nextInput.dispatchEvent(new Event('change')); }
    };
    [errandChk, cardChk].forEach((chk) => chk.addEventListener('change', () => {
      if (chk.checked) { (chk === errandChk ? cardChk : errandChk).checked = false; }
      if (chk.checked && meet.checked) { meet.checked = false; if (result === 'meet') setResult(''); }
      if (chk.checked) fillFromGroup();
      syncMeetTimes(); if (chk.checked) departInput.focus(); writeDraft();
    }));
    meet.addEventListener('change', () => {
      if (meet.checked) { errandChk.checked = false; cardChk.checked = false; }
      if (meet.checked && outcomeSel.value === 'noanswer') outcomeSel.value = 'contacted';
      if (meet.checked) setResult('meet'); else if (result === 'meet') setResult('');
      // 整組已經約了：先帶入原本約的日期與時間，要改哪個改哪個（版本 397）
      if (meet.checked && groupVisit) {
        if (!departInput.value) { departInput.value = groupVisit.log.meetingDepart || ''; if (groupVisit.log.meetingDepartAuto) meetLeg.markAuto(); }
        if (!arriveInput.value) arriveInput.value = groupVisit.log.meetingArrive || '';
        if (nextInput.value === (r.nextDate || '') && nextInput.value !== groupVisit.log.meetingDate) { nextInput.value = groupVisit.log.meetingDate; nextInput.dispatchEvent(new Event('change')); }
      }
      syncMeetTimes(); if (meet.checked) departInput.focus(); writeDraft();
    });
    departInput.addEventListener('change', writeDraft);
    arriveInput.addEventListener('change', writeDraft);
    pin.addEventListener('change', writeDraft);
    const quick = el('div', { className: 'card-actions' });
    // 只留會按的四個（版本 314，照使用次數：今天、3 天後、兩週後幾乎沒按過）
    [['明天', 1], ['一週後', 7], ['一個月後', 'm1'], ['三個月後', 'm3']].forEach(([label, days]) => {
      const b = el('button', { className: 'btn btn-tiny', type: 'button', textContent: label });
      b.onclick = () => {
        // 「一個月後」是下個月的同一天，不是 30 天（10/1 按三個月後要是 1/1，不是 12/30）
        const want = typeof days === 'string' ? addMonths(todayISO(), Number(days.slice(1))) : addDays(todayISO(), days);
        const got = window.Holidays ? window.Holidays.nextWorkday(want) : { iso: want, moved: false };
        nextInput.value = got.iso;
        // 直接改 value 不會觸發事件，旁邊的日期提示要靠這個才會跟著換
        nextInput.dispatchEvent(new Event('change'));
        if (got.moved) toast(`${dateLabel(got.from)} 是${got.reason}，順延到 ${dateLabel(got.iso)}（${window.Holidays.weekLabel(got.iso)}）`);
      };
      quick.append(b);
    });
    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: '儲存紀錄' });
    save.onclick = async () => {
      if (stopVoice) { stopVoice(); stopVoice = null; paintVoice(); }   // 版本 608：還在聽就先停
      saveErr.hidden = true;            // 上一次失敗的原因先收起來，不然會分不清是哪一次
      const text = memo.value.trim();
      // 禁止推廣不需要內容或下次聯絡日：判定了就是判定了，之後也不會再打
      const blocking = outcomeSel.value === 'blocked';
      // 「不是通話」：只是備註，不算一通、不改洽談狀態（選了禁止推廣就照禁止推廣）
      const noteOnly = who === 'note' && !blocking && !meet.checked;
      if (!text && !nextInput.value && !blocking && !objection && !who && !result) { toast('請至少填寫內容或下次聯絡日'); return; }
      if (noteOnly && !text) { toast('「不是通話」是記備註用的：寫一下要記什麼'); memo.focus(); return; }
      // 勾了約到拜訪就要有日期：行事曆是靠「約的那天」標 🚗 的，沒日期等於沒約
      if (booking() && !nextInput.value) { chipFor = ''; suggestWhen(); }   // 版本 690：內容裡寫了哪天去就先帶進來，帶不到才擋
      if (meet.checked && !nextInput.value) { toast('勾了「約到拜訪」要填下次聯絡日：哪天去？'); nextInput.focus(); return; }
      if (errandAny() && !nextInput.value) { toast(`勾了「${cardChk.checked ? '留名片／收件' : '庶務處理'}」要填下次聯絡日：哪天去？`); nextInput.focus(); return; }
      const today = todayISO();
      const spot = dueSpot(r.id);   // 版本 447：存完開今天要打的下一家

      /*
       * 日期欄沒填，但內容裡寫了再聯絡的日期，就補進去。
       *
       * 實際使用時很容易把「約10/20再拜訪」打在內容裡就送出，日期欄留空。
       * 那筆客戶因此永遠不會出現在今日待打——寫了等於沒寫。
       * 只在日期欄是空的時候才補，使用者自己填的一律尊重。
       */
      // 日期欄預設帶著原本的下次聯絡日，那不算「自己填的」；跟原本不一樣才是
      // 版本 695：打字時照時間點帶進日期欄的不算自己選的，當成日期欄還是原本那天，下面照版本 693 的規則排、記原話
      const live = !!liveIso && nextInput.value === liveIso && !booking();
      const fieldVal = live ? (r.nextDate || '') : nextInput.value;
      const userPicked = !!fieldVal && fieldVal !== (r.nextDate || '');
      /*
       * 日期欄帶著的是「原本的、已經到期的」下次聯絡日（今天或更早），而且不是在約拜訪／庶務（版本 611）：
       * 當成沒填，讓內容裡寫的日期、分級每月這兩個自動帶入照常作用。以前只有日期欄空白才會帶，
       * 但從「今天要打」點進來的公司日期欄一定帶著今天，所以內容寫了「約1/20再拜訪」存完還是今天，
       * 隔天變逾期又被挪回來排最前面。什麼都沒帶到的話，最後照舊留著原本的日期。
       */
      const stale = !userPicked && !!r.nextDate && r.nextDate <= today && !booking() && !errandAny();
      let picked = stale ? '' : fieldVal;
      let auto = null;
      if (!picked) {
        auto = window.Normalize.findFollowUp(text, today);
        // 內容裡寫的日期是隨口約的，撞到連假一樣要順延；自己填在日期欄的才照原樣
        if (auto) {
          const got = window.Holidays ? window.Holidays.nextWorkday(auto.iso) : { iso: auto.iso, moved: false };
          auto = { ...auto, iso: got.iso, movedFrom: got.moved ? got.from : '', reason: got.reason };
          picked = auto.iso;
        }
      }
      /*
       * 沒接幾次自動降溫：連續未接（含這一通）滿 COLD_AFTER 次、沒自己填日期 → 冷名單，不排日期；
       * 滿 COOL_AFTER 次、沒自己填日期 → 排到 COOL_DAYS 天後。自己填了日期一律尊重。不是未接就把冷名單清掉。
       */
      const streak = outcomeSel.value === 'noanswer' && !noteOnly ? missedStreak(r.id) + 1 : 0;
      /*
       * 依分級建議下次聯絡日（版本 475）：談過（已聯絡）卻沒排下次、內容裡也沒寫日期，而這家有分級——
       * 問一聲要不要照分級排（S、A 一個月，B 三個月，C 半年）。按「不排」就照舊空著。未接、禁止推廣不問。
       */
      /*
       * 打到第 4 通還沒約到，下次排到三個月後（版本 550；使用者 2026/12/11 看了約訪率分析「照你說的做」）。
       * 2026/10/1～12/11：同一家第 5 通以後 58 通 0 場，第 1～4 通每 100 通 4～8 場。
       * 只改下次聯絡日，不改狀態、分級。這幾種不動：自己填了日期（日期欄或內容裡寫的）、勾了約到拜訪、
       * 禁止推廣、連續未接的降溫（照原本規則）、約過拜訪、中租往來、標了有機會、有案子、成交過、固定日期、約好回撥時間的。
       */
      /*
       * 內容裡講到的時間點（版本 693）：「1月要買設備」「年後再說」「過半年再連絡」這種沒寫成日期的。
       * 自己選了日期、內容寫明哪一天、約拜訪／庶務的照自己的；這家不能動的（中租往來、自己固定的日期、約好回撥）也不動，只在存完的「這則我讀到」提一句。
       * 排了就固定（跟內容裡寫的日期一樣是客戶講的，不讓每天重排推走），蓋過下面「打 4 通排三個月」「照分級」「未接降溫」這些系統排的。
       */
      let hint = null; let hinted = false; let hintWhy = '';
      if (!noteOnly && !blocking && text && !userPicked && !auto && !booking() && !errandAny()) {
        hint = whenOfLog(text, today, r.id);
        if (hint && r.readSkip && r.readSkip.when === whenSig(today, hint)) hint = null;
        if (hint) { hintWhy = hintBlock(r); if (!hintWhy) { picked = hint.iso; hinted = true; } }
      }
      let parked = '';
      const parkTries = state.logs.filter((l) => l.recordId === r.id && l.outcome !== 'blocked' && l.kind !== 'note' && !PARK_NOTE_RE.test(String(l.text || ''))).length + 1;
      const parkStreak = outcomeSel.value === 'noanswer' && streak >= COOL_AFTER;
      if (!noteOnly && !userPicked && !auto && !hinted && !booking() && !blocking && !parkStreak && parkTries >= PARK_AFTER && !everMet(r.id)
        && !r.pinDate && !(r.remindAt && r.remindAt > Date.now()) && r.dealingKind !== 'active' && r.chance !== 'yes' && !(r.opp && r.opp.length) && !r.dealWon) {
        const want = addMonths(today, PARK_MONTHS);
        picked = window.Holidays ? window.Holidays.nextWorkday(want).iso : want;
        parked = picked;
      }
      const gm = gradeMonths(r.grade);
      if (!picked && gm && outcomeSel.value === 'contacted' && !noteOnly) {
        const got = window.Holidays ? window.Holidays.nextWorkday(addMonths(today, gm)) : { iso: addMonths(today, gm) };
        const g = String(r.grade).trim().toUpperCase().charAt(0);
        if (await askConfirm(`沒排下次聯絡日。\n\n這家是 ${g} 級（${GRADE_EVERY[gm]}聯絡），排在 ${dateLabel(got.iso)}（${gm} 個月後）？`, { okText: `排 ${dateLabel(got.iso)}`, cancelText: '不排' })) {
          picked = got.iso; auto = { iso: got.iso, grade: g, movedFrom: '' };
        }
      }
      let cooled = '';
      if (streak >= COLD_AFTER && !userPicked && !hinted) { picked = ''; auto = null; cooled = 'cold'; }
      else if (streak >= COOL_AFTER && !userPicked && !hinted) {
        const want = addDays(today, COOL_DAYS);
        picked = window.Holidays ? window.Holidays.nextWorkday(want).iso : want;
        auto = null; cooled = 'cool';
      }
      // 老闆幾點會在（版本 599）：有填就照那天回撥，蓋過自動排的日期（自己改過日期欄的照自己的）
      const boss = !noteOnly && !blocking && !bossRow.hidden ? bossWhen() : null;
      if (boss && !userPicked && !booking()) { picked = boss.iso; auto = null; parked = ''; cooled = ''; if (hinted) { hinted = false; hintWhy = '照老闆會在的時間排，沒動'; } }
      // 內容寫了幾點再打（版本 762）：設成那個時間的回撥提醒，下次聯絡日照那天（自己選過日期、中租往來、約了拜訪、自己固定在之後的不動日期）
      const cb = !noteOnly && !blocking && !boss ? cbRead() : null;
      if (cb && !userPicked && !cbKeepDate()) { picked = cb.iso; auto = null; parked = ''; cooled = ''; if (hinted) { hinted = false; hintWhy = '照你寫的回撥時間排，沒動'; } }
      const cbPrev = cb ? { at: r.remindAt || null, note: r.remindNote || '', next: r.nextDate || '' } : null;
      if (stale && !picked && cooled !== 'cold') picked = fieldVal;   // 沒有任何自動帶入：照舊留著原本的日期
      /*
       * 寫進去之後要讀回來確認。
       *
       * 存不進去的情況是有的（瀏覽器空間滿了、無痕模式、另一個分頁正在升級資料庫），
       * 以前這裡沒有 try，寫入失敗就是一個沒人看得到的 unhandled rejection：
       * 畫面沒有任何訊息、輸入框被清掉、紀錄也沒存到，使用者只會以為自己沒按到。
       * 失敗時內容與草稿都留著，並且把原因講出來。
       */
      /*
       * 版本 600（準時回撥連擊，只是畫面）：這家有約好今天幾點回撥（remindAt），在那個時間前後 ONTIME 分鐘內記的算準時，
       * 晚超過就算晚了（連擊歸零）；太早打、約在別天的不算。
       */
      const cbAt = Number(r.remindAt) || 0;
      const cbWin = ((window.Effects && window.Effects.ONTIME) || 10) * 60000;
      const cbOff = cbAt && !noteOnly && (() => { const d = new Date(cbAt); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })() === today ? Date.now() - cbAt : null;
      const onTime = cbOff == null ? null : cbOff > cbWin ? false : cbOff >= -cbWin ? true : null;
      const cbLabel = onTime ? `約 ${timeLabel(cbAt)}，${timeLabel(Date.now())} 打出去` : '';
      const createdAt = Date.now();
      /*
       * 兩次寫入分開報。
       *
       * 紀錄本身（logs）和追蹤狀態（outcome／下次聯絡日）是兩次寫入。以前包在同一個
       * try 裡，第二次失敗也講「存不進去」——但那時紀錄其實已經存好了，使用者照著
       * 訊息重打一次就變成兩則一模一樣的紀錄。所以要分開講。
       */
      let logTarget = r.id;               // 這則紀錄記在哪一家（版本 397：改同組那次拜訪時是約的那家）
      save.disabled = true;               // 存的時候連點兩下會變成兩則一樣的紀錄
      const wasLabel = save.textContent;
      save.textContent = '儲存中…';
      /*
       * 先把回撥備註寫完再存紀錄。
       *
       * 備註是打完字 600 毫秒後才寫進去的，而這裡存完會重畫詳細頁。兩件事撞在
       * 一起的話，重畫會把備註換回資料庫裡的舊值——打好的備註就這樣沒了。
       * commitNote 沒有要寫的東西時是空轉，重複呼叫沒有副作用。
       */
      const flushNote = remindNoteFlush.get(r.id);
      if (flushNote) { try { await flushNote(); } catch (e) { console.error('備註寫入失敗', e); } }
      const fail = (err, what) => {
        console.error(what, err);
        const why = err && err.message ? err.message : String(err);
        // toast 兩秒多就消失，錯過就不知道發生什麼事，所以錯誤要留在表單上
        saveErr.textContent = `${what}：${why}。你打的內容還留著，直接再按一次「儲存紀錄」就好。`;
        saveErr.hidden = false;
        toast(`${what}：${why}`);
      };
      try {
        // 只寫這一家：同組其他家靠訪談互通與日期、狀態連動看得到同一通電話，不用各寫一則。
        // 勾了約到拜訪、而同老闆的另一家已經約了：改的是那次拜訪，記在約的那家（版本 397）
        logTarget = booking() && groupVisit && groupVisit.owner !== r.id ? groupVisit.owner : r.id;
        await window.Store.addLog({
          recordId: logTarget, date: today, text, outcome: noteOnly ? '' : outcomeSel.value, createdAt,
          ...(noteOnly ? {} : { next: picked || '' }),   // 版本 630：這通電話存完，下次聯絡日是哪天（算拜訪場數時看約的那場有沒有被取消）
          ...(noteOnly ? { kind: 'note' } : WHO[who] ? { who, ...(whoAuto === who && !whoPicked ? { whoAuto: true } : {}) } : {}),
          ...(!noteOnly && CALL_RESULT[result] ? { result } : {}),
          ...(askRef ? { askRef } : {}),
          ...(boss ? { bossAt: bossTime.value, bossDate: boss.iso } : {}),
          ...(objection ? { objection, ...(replyIn.value.trim() ? { reply: replyIn.value.trim().slice(0, 80) } : {}) } : {}),
          // 約到見面：記在這則紀錄上，本週節奏算「約到幾個」、週三列拜訪名單用
          ...(booking() ? { meeting: true, meetingDate: picked || '', meetingDepart: departInput.value || '', meetingArrive: arriveInput.value || '', ...(meetLeg.isAuto() ? { meetingDepartAuto: true } : {}), ...(spotMine || spotKept ? { meetingPlace: spotIn.value.trim(), meetingPlaceBy: 'me' } : {}), ...(errandAny() ? { errand: true, ...(cardChk.checked ? { errandType: 'card' } : {}) } : {}) } : {}),
        });
        state.logs = await window.Store.allLogs();
        if (!state.logs.some((l) => l.recordId === logTarget && l.createdAt === createdAt)) {
          throw new Error('寫得進去卻讀不回來');
        }
      } catch (err) {
        fail(err, '通話紀錄存不進去');
        save.disabled = false; save.textContent = wasLabel;
        return;
      }
      // 紀錄已經進去了：草稿可以清掉，再按一次也不會變兩則
      clearDraft();
      try {
        // 拜訪記在約的那家：那家的下次聯絡日跟著改到約的那天，行事曆才對得上
        if (logTarget !== r.id) await saveState(logTarget, { outcome: outcomeSel.value, nextDate: picked || null, lastDate: today });
        await saveState(r.id, {
          // 備註不是聯絡：洽談狀態、最近聯絡日不動，只記今天處理過了（今天要打的那一列才會收起來）
          ...(noteOnly ? { dueDoneOn: today } : { outcome: outcomeSel.value, lastDate: today }),
          nextDate: picked || null,
          // 版本 620：自己選的日期自動固定；內容裡寫的日期（「約10/20再拜訪」）也是自己定的，一樣固定。照分級、降溫、打 4 通排三個月這些系統排的不固定
          pinDate: !!(picked && ((live && !pinTouched ? !!r.pinDate : pin.checked) || hinted || (auto && !auto.grade && picked === auto.iso))),
          // 版本 693：照時間點排的記下原話；這通之後日期換了、或已經到那天才打的，舊的原話收掉
          ...(hinted ? { timeHint: { due: picked, say: hint.say, from: today, kind: hint.kind, prev: { next: r.nextDate || '', pin: !!r.pinDate } } }
            : (!noteOnly && r.timeHint && (picked !== r.timeHint.due || r.timeHint.due <= today)) ? { timeHint: null } : {}),
          ...(noteOnly ? {} : cooled === 'cold' ? { cold: today } : outcomeSel.value !== 'noanswer' ? { cold: '' } : {}),
          ...(longSel.value === 'off' ? { longTrack: null }
            : LONG_REASONS[longSel.value] && (!r.longTrack || r.longTrack.reason !== longSel.value) ? { longTrack: { reason: longSel.value, since: today } } : {}),
          ...watchSeenPatch(r),   // 版本 572：盯時機的記了通話＝這些事件看過了
          // 版本 599：老闆幾點會在 → 那個時間的回撥提醒
          ...(boss ? { remindAt: boss.ts, remindNote: `老闆 ${bossTime.value} 會在（${who === 'fin' ? '財務' : '總機'}說）`, remindSetAt: Date.now() } : {}),
          ...(cb ? { remindAt: cb.ts, remindNote: `紀錄寫：${cb.say}`, remindSetAt: Date.now() } : {}),
        });
      } catch (err) {
        fail(err, '紀錄已存好，但結果與下次聯絡日沒寫進去');
        save.disabled = false; save.textContent = wasLabel;
        render();
        return;
      }
      try { await watchGroupSeen(r.id); } catch (e) { console.error('關係企業的新事件', e); }   // 版本 710
      save.disabled = false; save.textContent = wasLabel;
      const extra = members.length ? `（同老闆的 ${members.length} 家一起看得到）` : '';
      const autoNote = auto
        ? `已儲存${extra}，並依${auto.grade ? `分級 ${auto.grade} ` : '內容'}把下次聯絡日設為 ${dateLabel(auto.iso)}`
          + (auto.movedFrom ? `（${dateLabel(auto.movedFrom)} 是${auto.reason}，順延了）` : '')
        : '';
      const coolNote = cooled === 'cold' ? `；連續未接 ${streak} 次，移到冷名單、不再排日期（打通一次就解除）` : cooled === 'cool' ? `；連續未接 ${streak} 次，自動排到兩週後 ${dateLabel(picked)}`
        : parked ? `；這家打了 ${parkTries} 次還沒約到，下次排到三個月後 ${dateLabel(parked)}（要早點打就改日期）`
          : hinted ? `；照你寫的「${hint.say}」排 ${dateLabel(picked)} 回撥` : '';
      const bossNote = boss ? `；老闆 ${whenLabel(boss.ts)} 會在，到時間跳到今天要打最上面` : cb ? `；${whenLabel(cb.ts)} 回撥提醒設好了，到時間跳到今天要打最上面` : '';
      toast((blocking && !text ? `已標記禁止推廣${extra}` : auto ? autoNote : noteOnly ? `已記下備註（不算一通）${extra}` : `已儲存通話紀錄${extra}`) + coolNote + bossNote + (booking() ? `，${logTarget !== r.id ? `改了「${groupVisit.company}」的${errandAny() ? '行程' : '拜訪'}：` : errandAny() ? '排了 ' : '約到 '}${dateLabel(picked)} ${cardChk.checked ? '留名片／收件 🪪' : errandChk.checked ? '庶務處理 📋' : '拜訪 🚗'}${arriveInput.value ? ` ${departInput.value ? `${departInput.value} 出發、` : ''}${arriveInput.value} 到` : ''}` : ''));
      fxFire('call', { meeting: meet.checked, note: noteOnly, refused: !noteOnly && !meet.checked && result === 'no', who, ontime: onTime, cbLabel, company: shortCo(r.company),   // 版本 600：直通老闆、準時回撥
        count: statLogs().filter((l) => l && l.date === today && l.kind !== 'note').length,   // 版本 596：今天第幾通直接算，不靠三格海報
        ticket: meet.checked ? { company: shortCo(logTarget !== r.id && groupVisit ? groupVisit.company : r.company), date: picked || '', time: arriveInput.value || departInput.value || '' } : null });   // 版本 576：蓋章／彩帶，只是畫面
      // 存完直接回到名單（版本 315；使用次數顯示每存一次就要再按一次關閉）。要設回撥提醒的再點開那一家
      // 版本 447：這一家是今天要打的 → 直接開下一家，不用回名單再點
      render();
      closeOverlays();
      if (askRef === 'gave') openNewCustomer({ referrer: { id: r.id, company: r.company } });
      else openNextDue(spot, r.id);
      scheduleSync();
      // 版本 693：這則我讀到——存完馬上列出照字讀到的東西，讀錯當場按「不對」或改日期
      // 版本 698：這通約到拜訪（不是庶務、留名片）→ 同一張卡多一列「補滿這一趟」
      const fillFor = meet.checked && picked && picked >= today ? { iso: picked, id: logTarget } : null;
      try { if (text || fillFor || cb) showReadCard(r.id, { text: noteOnly ? '' : text, dealText: blocking ? '' : text, date: today, hint: noteOnly ? null : hint, hinted, hintWhy, due: hinted ? picked : '', fill: fillFor, callback: cb ? { ts: cb.ts, say: cb.say, prev: cbPrev } : null }); } catch (e) { console.error('這則我讀到', e); }
    };
    /*
     * 用講的記（版本 608；使用者 12/22「拜訪後講話就記好」→「其他做」）：🎤 按了開始聽、再按停，講的話接在訪談內容後面；
     * 內容裡講到日期（下週三、12/28、兩週後…）就出一顆「📅 聽到 … → 帶進下次聯絡」，按了才填（時間帶進抵達）。
     * 打字、用鍵盤上的麥克風講的也一樣會抓。不自動勾約到拜訪，只提醒。
     */
    const voiceBtn = el('button', { className: 'btn btn-tiny voice-btn', type: 'button', textContent: '🎤 用講的', title: '按了開始聽，講完再按一次；講到日期會建議下次聯絡日' });
    const whenChip = el('button', { className: 'btn btn-tiny when-chip', type: 'button', hidden: true });
    const voiceRow = el('div', { className: 'row voice-row' }, [voiceBtn, whenChip]);
    let stopVoice = null;
    let chipFor = '';
    let autoWhen = ''; let autoTime = '';
    const suggestWhen = () => {
      const V = window.Voice; if (!V) return;
      const w = V.parseWhen(memo.value, todayISO());
      const key = `${w.date}|${w.time}`;
      if (cbRead()) { whenChip.hidden = true; return; }   // 版本 762：幾點再打已經自動設成回撥提醒，不用再出這顆
      if (!w.date || key === chipFor || (w.date === nextInput.value && (!w.time || arriveInput.value === w.time))) { if (!w.date || w.date === nextInput.value) whenChip.hidden = true; return; }
      /*
       * 版本 690：已經按了約到拜訪（或庶務、留名片），日期欄還是空的／是上一次自動帶的 → 直接帶進去，不用再點一下。
       * 日期欄本來就帶著日期的不動（從今天要打點進來帶著今天＝今天就去，版本 611 定的；test-due-save 第 4 項）。
       * 以前要再點這顆才填，沒點就存會被「要填下次聯絡日」擋下來。自己在日期欄選過別的日期就不動它，照舊出這顆讓他決定。
       */
      if (booking() && (!nextInput.value || nextInput.value === autoWhen)) {
        autoWhen = w.date;
        nextInput.value = w.date; nextInput.dispatchEvent(new Event('change'));
        if (w.time && (!arriveInput.value || arriveInput.value === autoTime)) { autoTime = w.time; arriveInput.value = w.time; arriveInput.dispatchEvent(new Event('change')); }
        chipFor = key; whenChip.hidden = true;
        toast(`聽到 ${dateLabel(w.date)}${w.time ? ` ${w.time}` : ''}，下次聯絡帶好了（要改直接改日期）`);
        return;
      }
      whenChip.hidden = false;
      whenChip.textContent = `📅 聽到 ${dateLabel(w.date)}${w.time ? ` ${w.time}` : ''} → 帶進下次聯絡${w.meet && !booking() ? '（像是約到拜訪，要的話勾 🚗）' : ''}`;
      whenChip.onclick = () => {
        nextInput.value = w.date; nextInput.dispatchEvent(new Event('change'));
        if (w.time) { arriveInput.value = w.time; arriveInput.dispatchEvent(new Event('change')); }
        chipFor = key; whenChip.hidden = true;
        toast(`下次聯絡帶好了：${dateLabel(w.date)}${w.time ? `（抵達 ${w.time}）` : ''}`);
      };
    };
    memo.addEventListener('input', suggestWhen);
    /*
     * 內容講到的時間點，打字的當下就帶進下次聯絡（版本 695；使用者 2026/12/27 貼記錄欄打了「5月在聯絡」、下次聯絡還是原本那天的截圖：
     * 「我這樣輸入就沒有偵測到下次聯絡日，請改進」——版本 693 讀得到這一句，但要按了儲存才排，打字時畫面看不出來）。
     * 日期欄還是原本的（或上一次這裡帶的）才帶；自己選過別的日期、選了沒成的原因帶的、勾了約到拜訪／庶務／留名片、內容寫明哪一天的不動。
     * 這家不能自動改的（中租往來、你固定的日期、約好回撥…）不帶，只在底下寫讀到什麼、為什麼沒動。句子改掉了就退回原本的日期。
     * 存檔時照舊走版本 693 那一段（liveIso 帶的不算自己選的），所以原話、「不對，還原」都還在。
     */
    let liveIso = '';
    const liveNote = el('p', { className: 'muted live-hint', hidden: true });
    /*
     * 紀錄寫了幾點再打，就設成那個時間的回撥提醒（版本 762；使用者 2026/12/31 打了「…轉語音，今天下午一點在撥打」，貼圖說
     * 「系統沒有判讀到自動回撥的設定」——以前只會出一顆「📅 聽到 … 13:00」要自己按，按了也只是帶進拜訪的抵達時間，回撥提醒要另外展開自己設）。
     * 讀法在 voice.js callAt（今天下午一點再撥打、13:00 回撥、明天早上十點再聯絡、半小時後再打、老闆三點才會在；「再」打成「在」也認）。
     * 打字的當下在內容框底下寫出會設幾點；存的時候寫進 remindAt（跟「老闆幾點會在」、詳細頁「回撥提醒」同一個），到時間在今天要打最上面變紅、跳通知。
     * 那個鐘點今天已經過了、或那天放假 → 順延到下個上班日的同一個時間。下次聯絡日跟著改成那天；
     * 自己選過日期、中租往來、約了拜訪、自己固定在之後某天的，日期不動，只設提醒。勾了約到拜訪／庶務／留名片、不是通話、禁止推廣、自己填了老闆幾點會在的不讀。
     */
    const cbNote = el('p', { className: 'muted live-cb', hidden: true });
    const cbKeepDate = () => r.dealingKind === 'active' || visitBooked(r) || (r.pinDate && r.nextDate > todayISO() && !r.timeHint);
    const cbRead = () => {
      const V = window.Voice;
      if (!V || !V.callAt || booking() || outcomeSel.value === 'blocked' || who === 'note' || offLimits(r) || (!bossRow.hidden && bossWhen())) return null;
      const c = V.callAt(memo.value, todayISO(), Date.now());
      if (!c) return null;
      const [h, mi] = c.time.split(':').map(Number);
      const at = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h, mi, 0, 0).getTime(); };
      if (c.rel) return { ts: at(c.date), iso: c.date, time: c.time, say: c.say, moved: '' };   // 「半小時後」就是半小時後，不順延
      const work = (iso) => (window.Holidays ? window.Holidays.nextWorkday(iso) : { iso, moved: false });
      let got = work(c.date);
      let moved = got.moved ? `${dShort(c.date)} 是${got.reason || '放假'}，順延到 ${dShort(got.iso)}` : '';
      if (at(got.iso) <= Date.now()) { got = work(addDays(todayISO(), 1)); moved = `今天 ${c.time} 已經過了，排 ${dShort(got.iso)}`; }
      return { ts: at(got.iso), iso: got.iso, time: c.time, say: c.say, moved };
    };
    const liveHint = () => {
      const today = todayISO();
      const text = memo.value.trim();
      const cur = nextInput.value;
      const back = () => { if (liveIso && cur === liveIso) { nextInput.value = r.nextDate || ''; nextInput.dispatchEvent(new Event('change')); } liveIso = ''; liveNote.hidden = true; };
      const cb = cbRead();
      cbNote.hidden = !cb;
      if (cb) {
        liveNote.hidden = true;
        const mine = !!cur && cur !== (r.nextDate || '') && cur !== liveIso && cur !== cb.iso;   // 自己在日期欄選了別天
        if (!mine && !cbKeepDate()) { liveIso = cb.iso; if (cur !== cb.iso) { nextInput.value = cb.iso; nextInput.dispatchEvent(new Event('change')); } }
        else if (liveIso && cur === liveIso) { liveIso = ''; nextInput.value = r.nextDate || ''; nextInput.dispatchEvent(new Event('change')); }
        cbNote.textContent = `⏰ 照你寫的「${cb.say}」，存了就設 ${whenLabel(cb.ts)} 回撥提醒${cb.moved ? `（${cb.moved}）` : ''}，不對直接改這句`;
        return;
      }
      if (!text || booking() || outcomeSel.value === 'blocked' || who === 'note' || window.Normalize.findFollowUp(text, today)) { back(); return; }
      let h = whenOfLog(text, today, r.id);
      if (h && r.readSkip && r.readSkip.when === whenSig(today, h)) h = null;
      if (!h) { back(); return; }
      const untouched = !cur || cur === (r.nextDate || '') || cur === liveIso || cur === h.iso;
      if (!untouched || (nextInput.dataset.longAuto && nextInput.dataset.longAuto === cur)) {
        // 版本 735：以前這裡什麼都不寫，看起來像沒讀到
        liveIso = ''; liveNote.textContent = `🗓 讀到「${h.say}」（${dShort(h.iso)}）：下次聯絡已經改成 ${dShort(cur)}，沒動`; liveNote.hidden = false; return;
      }
      const why = hintBlock(r);
      if (why) { back(); liveNote.textContent = `🗓 讀到「${h.say}」（${dShort(h.iso)}）：${why}，要改直接改日期`; liveNote.hidden = false; return; }
      liveIso = h.iso;
      if (cur !== h.iso) { nextInput.value = h.iso; nextInput.dispatchEvent(new Event('change')); }
      liveNote.textContent = `🗓 照你寫的「${h.say}」，下次聯絡帶 ${dShort(h.iso)}，不對直接改`;
      liveNote.hidden = false;
    };
    /*
     * 誰接的也照文字選好（版本 735；使用者 2026/12/29：「系統判讀的部分也要判斷是誰接的電話，不然我還要在自己點」）。
     * 讀法在 who.js。跟自己按按鈕是同一個 setWho，所以老闆幾點會在、過總機小卡、沒接的狀態都一樣會跟著出來。
     * 自己點過的（點掉也算）就不再動；按了約到拜訪／結果／他說哪句的不會被選成沒接；庶務、留名片不讀。讀不出來留空。
     */
    const liveWho = () => {
      if (!window.Who || whoPicked) return;
      const got = errandAny() || outcomeSel.value === 'blocked' ? null : window.Who.read(memo.value, r.owner);
      let k = got ? got.who : '';
      if (k === 'none' && (result || meet.checked || objection)) k = '';
      if (k !== who) {
        // 上面多出總機小卡、老闆幾點會在的時候，正在打字的那格不要被往下推
        const top = memo.getBoundingClientRect().top;
        if (!whoAuto) whoOutcome = outcomeSel.value;
        setWho(k);
        if (!k && whoOutcome) outcomeSel.value = whoOutcome;
        const moved = memo.isConnected ? memo.getBoundingClientRect().top - top : 0;
        if (moved) {
          let sc = memo.parentElement;
          while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
          if (sc) sc.scrollTop += moved;
        }
        whoAuto = k;
        writeDraft();
      }
      whoNote.hidden = !k;
      if (k) whoNote.textContent = `📞 照「${got.say}」選了「${WHO[k]}」，不對直接點`;
    };
    memo.addEventListener('input', liveWho);
    outcomeSel.addEventListener('change', () => { whoOutcome = outcomeSel.value; });
    [meet, errandChk, cardChk].forEach((c) => c.addEventListener('change', liveWho));
    liveWho();
    memo.addEventListener('input', () => { if (!booking()) return; const was = spotIn.value; liveSpot(); if (spotIn.value !== was) meetLeg.refresh(); });
    let spotT = 0;
    spotIn.addEventListener('input', () => { spotMine = true; liveSpot(); writeDraft(); clearTimeout(spotT); spotT = setTimeout(() => meetLeg.refresh(), 500); });
    memo.addEventListener('input', liveHint);
    nextInput.addEventListener('change', () => { if (nextInput.value !== liveIso) { liveIso = ''; liveNote.hidden = true; } });
    [meet, errandChk, cardChk, outcomeSel].forEach((c) => c.addEventListener('change', liveHint));
    [bossTime].forEach((c) => ['input', 'change'].forEach((ev) => c.addEventListener(ev, liveHint)));   // 版本 762：自己填了老闆幾點會在＝照那個，不讀內容的鐘點
    liveHint();
    [meet, errandChk, cardChk].forEach((c) => c.addEventListener('change', () => { if (c.checked) { chipFor = ''; suggestWhen(); } }));
    const paintVoice = () => { voiceBtn.textContent = stopVoice ? '⏹ 講完了' : '🎤 用講的'; voiceBtn.classList.toggle('is-on', !!stopVoice); };
    voiceBtn.onclick = () => {
      const V = window.Voice;
      if (stopVoice) { stopVoice(); stopVoice = null; paintVoice(); suggestWhen(); return; }
      if (!V || !V.supported()) { toast('這個瀏覽器不能直接聽寫：點訪談內容，按鍵盤上的 🎤 麥克風一樣可以用講的'); memo.focus(); return; }
      const base = memo.value.trim() ? `${memo.value.replace(/\s+$/, '')}\n` : '';
      let finals = '';
      try {
        stopVoice = V.listen({
          onText: (fin, tmp) => { finals += fin; memo.value = base + finals + tmp; memo.dispatchEvent(new Event('input')); },
          onEnd: () => { stopVoice = null; paintVoice(); suggestWhen(); },
          onError: (msg) => { stopVoice = null; paintVoice(); toast(msg); },
        });
      } catch (err) { stopVoice = null; toast(String(err.message || err)); }
      paintVoice();
    };
    // 「讓 AI 整理」「訊息草稿」拿掉了（使用者：「把詳細頁裡的訊息草稿跟讓ai整理刪掉，我用不到」）
    /*
     * 版本 690（使用者 2026/12/26「全都做，一次做完」第 8 項：記錄欄排列不整齊）：同樣這些欄位，排成固定的幾列——
     * 狀態｜下次聯絡｜快速日期｜勾選（約到拜訪、庶務、留名片、固定這天同一排）｜出發與抵達同一行｜最下面一整條儲存。
     * 沒有加任何欄位或選項；儲存鈕搬到表單最後，捲動時黏在畫面最下面。
     */
    quick.classList.add('log-quick');
    form.append(tripRow, whoRow, bossRow, deskBox, resRow, memo, whoNote, liveNote, cbNote, voiceRow, draftNote, saveErr, el('div', { className: 'row log-main' }, [
      el('span', { className: 'muted log-lab', textContent: '狀態' }), outcomeSel,
      el('span', { className: 'muted log-lab', textContent: '下次聯絡' }), withDateHint(nextInput, true), quick,
      el('div', { className: 'log-checks' }, [meetLabel, errandLabel, cardLabel, pinLabel]), meetTimes,
    ]));
    form.append(objRow);
    form.append(el('div', { className: 'row long-row' }, [el('span', { className: 'muted', textContent: '⏳ 沒成的原因' }), longSel,
      el('span', { className: 'muted', textContent: r.longTrack ? `長期追蹤中（${dateLabel(r.longTrack.since)} 起）` : '被拒絕、送件沒過就選，到期自動排回來' })]));
    form.append(refRow);
    if (groupVisit) {
      const t = [groupVisit.log.meetingDepart && !groupVisit.log.meetingDepartAuto ? `${groupVisit.log.meetingDepart} 出發` : '', groupVisit.log.meetingArrive ? `${groupVisit.log.meetingArrive} 抵達` : ''].filter(Boolean).join('・');
      form.append(el('p', { className: 'muted meet-current', textContent: `🚗 ${groupVisit.owner === r.id ? '這家' : `同老闆的「${groupVisit.company}」`}約了 ${dateLabel(groupVisit.log.meetingDate)}${t ? ` ${t}` : ''} 拜訪；勾「約到拜訪」改的就是這次，拜訪完在這裡記一筆就算去過了。` }));
    }
    if (members.length) {
      form.append(el('p', { className: 'muted apply-group', textContent: `這通電話同老闆的 ${members.length} 家（${members.map((m) => m.company).join('、')}）也會一起看到，日期與狀態一起連動。` }));
    }
    save.classList.add('log-save');
    form.append(el('div', { className: 'log-savebar' }, [save]));
    section.append(form);
    logSlot.replaceWith(section);
    const logSec = section; const logMemo = memo;
    if (fillBar) {
      const f = opts.fill;
      const T = window.Travel;
      const take = (hm) => {
        if (!meet.checked) meet.click();
        nextInput.value = f.iso; nextInput.dispatchEvent(new Event('change'));
        if (hm) { arriveInput.value = hm; arriveInput.dispatchEvent(new Event('input')); arriveInput.dispatchEvent(new Event('change')); }
        logSec.scrollIntoView({ block: 'start', behavior: 'smooth' });
        toast(`帶好了：${fillDayWord(f.iso)}${hm ? ` ${hm}` : ''} 約到拜訪，寫一句再按儲存`);
      };
      const picks = (f.picks || []).map((m) => T.toHm(m));
      fillBar.append(el('div', { className: 'card-actions fill-take' }, [
        el('span', { className: 'muted', textContent: '約到了就按：' }),
        ...(picks.length ? picks : ['']).map((hm) => el('button', { className: 'btn btn-tiny btn-primary', type: 'button', textContent: `帶入 ${calMd(f.iso)}${hm ? ` ${hm}` : ''}`, title: '勾好約到拜訪、填好日期與抵達時間（出發時間照車程自動帶），再按儲存', onclick: () => take(hm) })),
      ]));
    }

    // 回撥提醒放在記通話的下面、往來情形的上面：掛了電話先記錄、再設提醒
    body.append(reminderSection(r));

    // 往來情形：先講二分法的結論，再列往來對象當佐證
    {
      // 版本 666：收成一行（標題旁邊直接寫有沒有往來），點了才展開成交日、營業額、怎麼來的
      const sec = el('details', { className: 'detail-section dealing-fold', open: foldOpen('dealing-fold-open') }, [el('summary', {}, [el('h3', { textContent: `往來情形：${window.Normalize.DEALING_LABEL[r.dealingKind]}` })])]);
      sec.addEventListener('toggle', () => foldSave('dealing-fold-open', sec.open));
      sec.append(el('p', { className: `dealing-verdict dealing-${r.dealingKind}` }, [
        el('strong', { textContent: window.Normalize.DEALING_LABEL[r.dealingKind] }),
        el('span', { className: 'muted', textContent: r.dealingKind === 'active'
          ? `（最新一期${r.dealing.date ? ` ${r.dealing.date} ` : ''}有提到本餘或還在跟中租往來）`
          : `（最新一期${r.dealing.ended ? '寫到合作已結束' : '沒提到本餘或跟中租往來'}）` }),
      ]));
      if (r.dealingFrom) {
        sec.append(el('p', { className: 'muted', textContent: `這是整組一起算的，判讀來自同老闆的「${r.dealingFrom}」。` }));
      }
      if (r.dealing.snippet) {
        sec.append(el('p', { className: 'relation-snippet', textContent: `「…${r.dealing.snippet}…」` }));
      }
      // 成交日（版本 475）：填了，3 個月後名單上方跳「🤝 成交回訪」，提醒回訪、請客戶介紹同業或上下游
      {
        const won = el('input', { type: 'date', className: 'deal-won', value: r.dealWon || '', max: todayISO(), 'data-id': r.id });
        won.onchange = async () => {
          const v = won.value || ''; const cur = viewById(r.id) || r; const old = cur.dealWon || '';
          if (v === old) return;
          if (!v) {
            if (await undoDeal(r.id)) { const back = (viewById(r.id) || {}).dealWon; toast(back ? `已清掉，成交日改回上一筆 ${dateLabel(back)}` : '已清掉成交日'); } else won.value = old;
            return;
          }
          // 版本 725：比原本那筆晚一個月以上，多半是又成交一筆，問一句，不要默默蓋掉
          const again = !!old && v > addMonths(old, 1);
          if (again && !(await askConfirm(`這家 ${dateLabel(old)} 已經記過成交。\n\n${dateLabel(v)} 又成交一筆嗎？（上一筆的日期會留著）`, { okText: '又成交一筆', cancelText: '取消' }))) {
            won.value = old; toast('成交日沒改。要改原本那筆的日期，先清掉再填'); return;
          }
          if (await setDeal(r.id, v, { again })) toast(`已記成交日 ${dateLabel(v)}，${dateLabel(addMonths(v, 3))} 起提醒回訪、請他介紹`);
          else won.value = old;
        };
        // 成交金額（仟元）：有成交日才出現，可不填
        const amt = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', className: 'money-input deal-amt', placeholder: '仟元', value: r.dealAmt ? MoneyInput.fmt(r.dealAmt) : '', style: 'width:7em' });
        const amtWrap = el('label', { className: 'deal-amt-wrap', 'data-id': r.id, hidden: !r.dealWon }, ['　金額：', amt, ' 仟元']);
        amt.onchange = () => saveDealAmt(r.id, MoneyInput.num(amt));
        // 營業額（版本 479）：電話上問到的年營業額；額度約營業額 1/10，80,000～300,000 仟＝給得起 8,000～30,000 仟。
        // 版本 530（使用者 12/08「系統內的單位都換成仟元」）：畫面上打、看都是仟元，存的照舊是萬（revenueWan），舊資料不用轉、不會差一千倍。
        const fmtK = (k) => Number(k).toLocaleString('en-US', { maximumFractionDigits: 0 });
        // 版本 540（使用者 12/09「營業額在輸入時請給我仟位元的標註符號」）：打的時候就加千分位（50,000），讀值用 MoneyInput.num 拿掉逗號。
        // 版本 692（使用者 12/27「營業額請幫我跟據我的紀錄去自動填入」「並且保留修正權」）：自己沒填時，這一格帶紀錄裡寫的（或送件表文件算的），旁邊寫是哪來的；直接改就以他改的為準，清掉＝這個數字不對、不要再帶。
        let auto = revenueOf(r);   // 現在這一格顯示的是誰的數字
        const rev = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', className: 'money-input revenue-wan', placeholder: '仟元', value: auto.k ? MoneyInput.fmt(auto.k) : '', style: 'width:8em' });
        const revHint = el('span', { className: 'muted revenue-hint' });
        const fromOf = (a) => (a.src === 'note' ? `${a.date ? `${Number(a.date.slice(5, 7))}/${Number(a.date.slice(8, 10))} ` : ''}紀錄寫的${a.mul ? `月營收 × ${a.mul}` : ''}，不對可以直接改` : a.src === 'sheet' ? '送件表文件算的，不對可以直接改' : '');
        const syncHint = () => {
          const k = MoneyInput.num(rev);
          const from = auto.src && auto.src !== 'own' && k === auto.k ? fromOf(auto) : '';
          rev.classList.toggle('is-auto', !!from);
          revHint.textContent = k ? `仟元，可給額度約 ${fmtK(k / 10)} 仟${k < 80000 ? '（小於目標）' : k > 300000 ? '（大於目標）' : '（在目標內）'}${from ? `｜${from}` : ''}` : '仟元（電話上問到就記）';
        };
        syncHint();
        rev.oninput = syncHint;
        rev.onchange = async () => {
          const k = MoneyInput.num(rev);
          const w = k / 10;   // 存成萬
          const own = auto.src === 'own' || !auto.src;
          if (own ? w === (r.revenueWan || 0) : k === auto.k) return;   // 沒改：自動帶的數字不存成「自己填的」，紀錄之後寫了新數字才跟得上
          // 自動帶的被清掉＝紀錄讀錯了，記下這個數字不再帶（送件表的清不掉，那是文件算的，改數字就好）
          const patch = !own && !k ? (auto.src === 'note' ? { revenueSkip: auto.k } : null) : { revenueWan: w || 0 };
          if (!patch) { rev.value = MoneyInput.fmt(auto.k); syncHint(); toast('這是送件表文件算的；不對的話直接打你要的數字'); return; }
          try { await saveState(r.id, patch); } catch (err) { console.error('營業額存不進去', err); toast(`營業額存不進去：${err && err.message ? err.message : err}`); return; }
          Object.assign(r, patch);
          const was = auto; auto = revenueOf(r);
          if (k) toast(`已記營業額 ${fmtK(k)} 仟${was.src === 'note' || was.src === 'sheet' ? '，以你改的為準' : ''}`);
          else if (auto.k) { rev.value = MoneyInput.fmt(auto.k); toast(`已清掉你填的，改回${auto.src === 'note' ? '紀錄寫的' : '送件表的'} ${fmtK(auto.k)} 仟`); }
          else toast(was.src === 'note' ? '已清掉，這個數字不會再自動帶' : '已清掉營業額');
          syncHint(); scheduleSync();
        };
        sec.append(el('p', { className: 'row deal-won-row' }, [el('span', { className: 'muted', textContent: '成交日' }), won, amtWrap,
          el('span', { className: 'muted', textContent: '（填了，3 個月後提醒回訪、請他介紹）' }),
          el('span', { className: 'muted deal-past', 'data-id': r.id, textContent: r.dealPast && r.dealPast.length ? `之前成交：${r.dealPast.map(dShort).join('、')}` : '' })]),
          el('p', { className: 'row revenue-row' }, [el('span', { className: 'muted', textContent: '營業額' }), rev, revHint]));
      }
      /*
       * 怎麼來的、誰介紹的、介紹過誰（版本 496）。來源沒選就照 channelOf 自動帶（寫明是自動的），選了以自己選的為準。
       * 「＋ 他介紹的公司」：拜訪或回訪時對方介紹了別家，從這裡新增，那家記下介紹人、排今天最前面。
       */
      {
        const chSel = el('select', { className: 'channel-sel' });
        const autoCh = channelOf({ ...r, channelSet: '' });
        chSel.append(el('option', { value: '', textContent: autoCh ? `自動：${CHANNEL_LABEL[autoCh]}` : '未填' }));
        Object.entries(CHANNEL_LABEL).forEach(([k, label]) => chSel.append(el('option', { value: k, textContent: label })));
        chSel.value = r.channelSet || '';
        chSel.onchange = async () => {
          try { await saveState(r.id, { channel: chSel.value }); } catch (err) { console.error('來源存不進去', err); toast(`來源存不進去：${err && err.message ? err.message : err}`); return; }
          toast(chSel.value ? `已記：${CHANNEL_LABEL[chSel.value]}` : '來源改回自動'); render(); scheduleSync();
        };
        const kids = allViews().filter((v) => v.referredBy && v.referredBy.id === r.id);
        const link = (id, name) => { const a = el('button', { className: 'btn btn-tiny', type: 'button', textContent: name }); a.onclick = () => { closeOverlays(); openDetail(id); }; return a; };
        const addRef = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '＋ 他介紹的公司', title: '對方介紹了別家：新增那家，記下是這家介紹的、排今天最前面' });
        addRef.onclick = () => { closeOverlays(); openNewCustomer({ referrer: { id: r.id, company: r.company } }); };
        const refBits = [];
        if (r.referredBy) refBits.push(el('span', { className: 'muted', textContent: '介紹人' }), allViews().some((v) => v.id === r.referredBy.id) ? link(r.referredBy.id, r.referredBy.company) : el('span', { textContent: r.referredBy.company }));
        if (kids.length) refBits.push(el('span', { className: 'muted', textContent: `介紹過 ${kids.length} 家` }), ...kids.map((v) => link(v.id, `${v.company}${v.dealWon ? '（成交）' : ''}`)));
        sec.append(el('p', { className: 'row channel-row' }, [el('span', { className: 'muted', textContent: '怎麼來的' }), chSel, ...refBits, addRef]));
      }
      sec.append(el('p', { className: `dealing-verdict visit-${r.visitKind}` }, [
        el('strong', { textContent: r.visitKind === 'yes' ? '有拜訪' : '無拜訪' }),
        el('span', { className: 'muted', textContent: r.visitKind === 'yes'
          ? (r.visit.logged
            ? `（${r.visit.date ? `${dateLabel(r.visit.date)} ` : ''}${r.visit.company ? `同老闆的「${r.visit.company}」` : ''}記錄的拜訪）`
            : `（${r.visit.date ? `${dateLabel(r.visit.date)} ` : ''}依訪談內容判讀）`)
          : '（訪談內容裡沒有實際拜訪的紀錄）' }),
      ]));
      if (r.visit.snippet) {
        sec.append(el('p', { className: 'relation-snippet', textContent: `「…${r.visit.snippet}…」` }));
      }
      ['internal', 'peer', 'bank'].forEach((kind) => {
        if (!r.relations[kind].length) return;
        const group = el('div', { className: `relation-group relation-${kind}` }, [
          el('strong', { textContent: `${window.Normalize.RELATION_LABEL[kind]}：${r.relations[kind].map((x) => x.name).join('、')}` }),
        ]);
        // 同一句話可能同時提到好幾個對象，原文只需要秀一次
        [...new Set(r.relations[kind].map((item) => item.snippet))].forEach((snippet) => {
          group.append(el('p', { className: 'relation-snippet', textContent: `「${snippet}」` }));
        });
        sec.append(group);
      });
      if (r.relationKinds.length) {
        sec.append(el('p', { className: 'muted',
          textContent: '以上往來對象是從訪談內容的關鍵字判讀出來的，請對照原文確認。' }));
      }
      body.append(sec);
    }
    // 版本 670：收著的幾列搬到電話下面（公司資料、附近順訪）
    const foldsOf = (list) => list.map((c) => body.querySelector(`:scope > details.${c}`)).filter(Boolean);
    foldSlot.replaceWith(...foldsOf(['detail-more', 'nearby']));
    // 版本 711（使用者 2026/12/28「回撥提醒跟往來情形」要在紀錄那側下面）：這兩列接在「儲存紀錄」下面；寬螢幕跟著記錄欄在右邊，手機在記錄欄底下
    logSec.append(el('div', { className: 'log-folds' }, foldsOf(['remind-section', 'dealing-fold'])));

    // 時間軸：本機紀錄 + PDF 原始訪談內容
    const bundle = notesBundle(r);
    const mineLogs = bundle.logs
      // uid 也要帶：logId 同步過後會重新編號，改／刪時要靠 uid 才找得回那一則
      .map((l) => ({ date: l.date, time: l.createdAt ? timeLabel(l.createdAt) : '', text: l.text || `（${isNoteLog(l) ? WHO_NOTE : window.Normalize.outcomeLabel(l.outcome)}）`, mine: true, kind: l.kind || '', who: l.who || '', whoLine: whoLine(l), logId: l.logId, uid: l.uid, company: l.company, own: !l.company, objection: l.objection || '', reply: l.reply || '' }));
    // 同組其他家名單檔裡的訪談內容也列進來，標出是哪一家的
    const peerEntries = bundle.peers.flatMap((id) => {
      const x = state.records.find((y) => y.id === id);
      return x ? window.Normalize.parseNotes(x.notesRaw || '').map((e) => ({ ...e, company: x.company })) : [];
    });
    // 全部照日期由新到舊；沒日期的（背景資料）排最後
    const entries = mineLogs.concat(r.timeline || [], peerEntries)
      .map((e, i) => ({ ...e, i }))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.i - b.i);
    if (entries.length) {
      const sec = el('div', { className: 'detail-section' }, [el('h3', { textContent: `訪談紀錄（${entries.length}）` })]);
      const ul = el('ul', { className: 'timeline' });
      entries.forEach((e) => {
        // 拜訪那幾則點成另一個顏色，捲時間軸時一眼就分得出哪幾次是真的去過
        const li = el('li', { className: e.kind === 'visit' ? 'is-visit' : '' });
        li.append(el('time', {
          className: e.mine ? 'is-mine' : '',
          textContent: `${e.date ? dateLabel(e.date) : (e.dateRaw || '日期未標示')}${e.time ? `  ${e.time}` : ''}${e.mine ? (e.kind === 'visit' ? ' · 我的拜訪' : e.kind === 'note' ? ' · 我的備註' : ' · 我的紀錄') : ''}${e.company ? ` · ${e.company}` : ''}`,
        }));
        li.append(el('p', { textContent: e.text }));
        if (e.whoLine) li.append(el('p', { className: 'muted obj-log who-log', textContent: e.whoLine }));
        // 那通他用哪句拒絕、我怎麼回（版本 546）
        if (e.objection) li.append(el('p', { className: 'muted obj-log', textContent: `🗣 他說：${objLabel(e.objection)}${e.reply ? `｜我回：${e.reply}` : ''}` }));
        if (e.mine && e.own) {
          /*
           * 自己記的紀錄要能改，不能只有刪除。
           *
           * 打完電話當下打字很容易漏字或記錯，如果只能刪掉重打，日期跟結果都要
           * 重新選一次，而且原本那則的時間戳就沒了。改成就地編輯。
           */
          const edit = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '修改' });
          const del = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '刪除' });
          const actions = el('div', { className: 'card-actions' }, [edit, del]);

          edit.onclick = () => {
            const box = el('textarea', { className: 'paste-box', rows: 3, value: e.text });
            const when = el('input', { type: 'date', value: e.date || todayISO() });
            // 改紀錄時順便能改下次聯絡日：談話內容改了，約的時間多半也跟著改
            const nextEdit = el('input', { type: 'date', value: r.nextDate || '' });
            const ok = el('button', { className: 'btn btn-primary btn-tiny', type: 'button', textContent: '儲存' });
            const cancel = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '取消' });
            // 誰接的可以事後補、按錯可以改（版本 570）；拜訪那種舊紀錄不給改
            const whoEdit = el('select', { className: 'who-edit', title: '誰接的' });
            [['', '誰接的：—'], ...Object.entries(WHO), ['note', WHO_NOTE]].forEach(([k, label]) => whoEdit.append(el('option', { value: k, textContent: label })));
            whoEdit.value = e.kind === 'note' ? 'note' : (WHO[e.who] ? e.who : '');
            whoEdit.hidden = e.kind === 'visit';
            const editor = el('div', {}, [box,
              el('div', { className: 'row' }, [
                whoEdit,
                el('span', { className: 'muted', textContent: '紀錄日期' }), withDateHint(when),
                el('span', { className: 'muted', textContent: '下次聯絡' }), withDateHint(nextEdit, true),
                ok, cancel]),
            ]);
            li.replaceChild(editor, actions);
            box.focus();
            cancel.onclick = () => { li.replaceChild(actions, editor); };
            ok.onclick = async () => {
              const text = box.value.trim();
              // 跟新增一樣：存不進去要講出來，不要靜悄悄地把修改吃掉
              try {
                // uid 一起傳：logId 同步過後會重新編號，對不到就靠 uid 找
                const was = e.kind === 'note' ? 'note' : (WHO[e.who] ? e.who : '');
                const whoPatch = e.kind === 'visit' || whoEdit.value === was ? {}
                  : whoEdit.value === 'note' ? { kind: 'note', who: '' } : { who: whoEdit.value, whoAuto: false, ...(e.kind === 'note' ? { kind: '' } : {}) };
                await window.Store.updateLog(e.logId, { text, date: when.value || e.date, ...whoPatch }, e.uid);
                state.logs = await window.Store.allLogs();
              } catch (err) {
                console.error('修改通話紀錄失敗', err);
                toast(`改不進去：${err && err.message ? err.message : err}。內容還在上面，先複製起來再重新整理。`);
                return;
              }
              // 下次聯絡日：有改就照改的；沒填的話從內容找「約10/20再拜訪」這種寫法
              let next = nextEdit.value || null;
              let auto = null;
              if (!next && text) {
                auto = window.Normalize.findFollowUp(text, todayISO());
                if (auto) next = auto.iso;
              }
              if ((next || null) !== (r.nextDate || null)) await saveState(r.id, { nextDate: next, pinDate: !!next });   // 版本 620：自己改的日期固定
              touch();
              render();
              openDetail(r.id);
              toast(auto ? `已更新，並依內容把下次聯絡日設為 ${dateLabel(auto.iso)}` : '已更新這則紀錄');
              scheduleSync();
            };
          };

          del.onclick = async () => {
            if (!await askConfirm('確定刪除這則紀錄嗎？', { danger: true, okText: '刪除' })) return;
            try {
              await window.Store.deleteLog(e.logId, e.uid);
              state.logs = await window.Store.allLogs();
            } catch (err) {
              console.error('刪除通話紀錄失敗', err);
              toast(`刪不掉：${err && err.message ? err.message : err}`);
              return;
            }
            touch();
            render();
            openDetail(r.id);
            toast('已刪除這則紀錄');
            scheduleSync();
          };
          li.append(actions);
        }
        ul.append(li);
      });
      sec.append(ul);
      body.append(sec);
    }

    $('#drawer').hidden = false;
    document.body.style.overflow = 'hidden';
    show3dView($('#drawer .drawer-panel'), 'beach');   // 版本 645：詳細頁右上一扇看得到海的小窗（即時 3D）
    // 打完電話切回來、拜訪準備頁按「記錄拜訪結果」、行事曆／附近順訪按「記錄」：捲到「記錄這通電話」、游標放進去
    // （拜訪表單拿掉了，拜訪也記在這裡）
    if (opts && (opts.log || opts.visit)) {
      requestAnimationFrame(() => { logSec.scrollIntoView({ block: 'start', behavior: 'smooth' }); logMemo.focus(); });
    }
  }

  /* ---------------- 拜訪：出門前一頁紙 ---------------- */

  /* 「記錄這次拜訪」表單拿掉了（使用者：「紀錄這次拜訪那個功能我用不到，請刪掉」）：拜訪一律記在「記錄這通電話」，
   * 約到拜訪勾那裡的「約到拜訪」。以前存的 kind='visit' 紀錄照舊顯示（時間軸標「我的拜訪」、算已拜訪）。 */

  /**
   * 這次要問什麼：從名單與訪談內容推出來的提問清單。
   *
   * 不是一張固定的問卷。剛增資的公司該問錢要用在哪，跟中租有往來的該問到期與加碼，
   * 有往來銀行的該問額度用了多少——每家不一樣，固定問卷就是每家都問一樣的話。
   * 通用的四題放最後，前面的都是這家特有的，而且把查到的數字帶在題目裡，
   * 對方一聽就知道你做過功課。
   */
  function visitQuestions(r, ctx) {
    const qs = [];
    const push = (text, why) => qs.push({ text, why: why || '' });
    if (ctx.follow) push(`先接上次的話：「${ctx.follow.snippet}」`, ctx.follow.from ? `${dateLabel(ctx.follow.from)} 的紀錄` : '訪談內容');
    // 變更登記：一件一件問，from → to 帶在題目裡
    const changeOf = (kind, field) => {
      const c = (r.regChanges || []).find((x) => (x.kinds || []).includes(kind));
      const ch = c && c.changes && c.changes[field];
      return { date: c ? `商工登記 ${dateLabel(c.date)}` : '', from: ch ? String(ch.from || '') : '', to: ch ? String(ch.to || '') : '' };
    };
    const kinds = r.regKinds || [];
    if (kinds.includes('capitalUp')) {
      const c = changeOf('capitalUp', 'capital');
      push(`最近增資${c.from && c.to ? `（${kComma(c.from)} → ${kComma(c.to)} 仟元）` : ''}：錢要用在哪？擴廠、買設備、還是接單備料？已經到位還是分批？`, c.date);
    }
    if (kinds.includes('capitalDown')) push('最近減資：是彌補虧損還是股東退出？現在的營運狀況？', changeOf('capitalDown', 'capital').date);
    if (kinds.includes('owner')) {
      const c = changeOf('owner', 'owner');
      push(`負責人剛換人${c.from && c.to ? `（${c.from} → ${c.to}）` : ''}：是接班還是轉手？財務現在誰拍板？`, c.date);
    }
    if (kinds.includes('address')) push('登記地址剛變更：是搬廠擴大還是縮編？新址租的還是買的？', changeOf('address', 'address').date);
    // 往來
    if (r.dealingKind === 'active') {
      push(`目前跟中租有往來${ctx.balance ? `，本餘約 ${ctx.balance.toLocaleString()} 仟元` : ''}：合約到期日、還款進度？有沒有加碼或新的需求？`, r.dealing.snippet ? `「${r.dealing.snippet}」` : '');
    } else if (r.dealing && r.dealing.ended) {
      push('之前跟中租的合作已結束：當時為什麼結束？現在資金從哪裡來？', r.dealing.snippet ? `「${r.dealing.snippet}」` : '');
    }
    const names = (kind) => [...new Set(r.relations[kind].map((x) => x.name))].join('、');
    if (r.relations.bank.length) push(`往來銀行 ${names('bank')}：額度多少、用了多少、利率大概多少？有沒有額度不夠或撥款太慢的問題？`, '訪談內容');
    if (r.relations.peer.length) push(`同業 ${names('peer')} 也有往來：條件如何？哪裡不滿意？`, '訪談內容');
    if (r.relations.internal.length) push(`中租${names('internal')}接觸過這家：先確認彼此分工，不要重複開發`, '訪談內容');
    // KEYMAN
    if (!r.keyman || r.keymanFrom === 'owner' || !r.keymanFrom) push('財務由誰決定？先確認這次找的人能不能拍板', '訪談看不出 KEYMAN');
    else push(`這次找 ${r.keyman}：確認他能拍板，還是要再往上一層`, r.keymanFrom === 'notes' ? `訪談：「${r.keymanInfo.snippet}」` : '');
    if (r.scale === '微企範疇') push('資本額落在微企範疇：問實際營收規模，看該不該轉微企處');
    if (r.scale === '大企部範疇') push('資本額落在大企部範疇：問往來規模，看要不要跟大企部協同');
    if (r.territory === '範圍外') push('登記地址在服務範圍外：先確認實際營業地點，範圍外要走協銷', '行銷規範');
    if (ctx.years !== null && ctx.years < 3) push(`成立才 ${ctx.years} 年：營收穩了嗎？有沒有兩個年度以上的財報？`);
    // 通用
    push('近一年營收與訂單狀況？旺季淡季？主要客戶與付款天期？');
    push('未來半年有沒有設備、擴廠、備料的資金需求？大概多少、什麼時候要？');
    push('現有額度用了多少？有沒有快到期要續約、或想代償的？');
    push('可以提供的資料（401、財報、銀行往來明細）：約什麼時候給？');
    return qs;
  }

  function closeOverlays() {
    $('#drawer').hidden = true;
    hideWhyCard();
    nearbyStack = []; nearbySeen = new Map(); if (!navHold) navFwd = [];   // 關掉詳細頁，「回到附近順訪名單」與「看過」都忘掉（版本 468）
    $('#importer').hidden = true;
    $('#syncSetup').hidden = true;
    $('#editor').hidden = true;
    document.body.style.overflow = '';
  }

  /* ---------------- 編輯與新增客戶 ---------------- */

  const EDIT_FIELDS = [
    ['company', '公司名稱', 'text'],
    ['taxId', '統一編號', 'text'],
    ['grade', '分級', 'text'],
    ['founded', '成立時間', 'text'],
    ['capital', '資本總額（仟元）', 'text'],
    ['capitalPaid', '實收資本額（仟元）', 'text'],
    ['regChanged', '最近異動日期', 'text'],
    ['phoneRaw', '電話', 'textarea'],
    ['owner', '負責人', 'text'],
    ['keyman', 'KEYMAN', 'text'],
    ['industry', '產業別', 'text'],
    ['address', '登記地址', 'textarea'],
    ['addressActual', '實際地址（空著就同登記地址）', 'textarea'],
  ];

  /** 產生編輯表單，回傳 { node, read }。 */
  /** 電話列表編輯器：每列號碼／分機／備註，最後一顆「＋ 新增電話」。 */
  function phoneEditor(raw) {
    const node = el('div', { className: 'phone-editor' });
    const list = el('div', { className: 'phone-rows' });
    const add = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '＋ 加一支電話' });
    const rows = [];
    const addRow = (r) => {
      const number = el('input', { type: 'tel', placeholder: '02-1234-5678 或 0912-345-678', value: r.number || '' });
      const ext = el('input', { type: 'text', placeholder: '分機', value: r.ext || '', className: 'phone-ext' });
      const note = el('input', { type: 'text', placeholder: '備註（找誰、身分）', value: r.note || '' });
      const del = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '刪除', title: '刪除這支電話' });
      const row = el('div', { className: 'phone-row' }, [number, ext, note, del]);
      const item = { number, ext, note, row };
      del.onclick = () => { row.remove(); rows.splice(rows.indexOf(item), 1); if (!rows.length) addRow({}); };
      rows.push(item);
      list.append(row);
      return item;
    };
    const set = (text) => {
      rows.splice(0); list.textContent = '';
      const parsed = window.Normalize.phoneRows(text);
      (parsed.length ? parsed : [{}]).forEach(addRow);
    };
    add.onclick = () => { addRow({}).number.focus(); };
    set(raw);
    node.append(list, add);
    /*
     * 會被默默丟掉的列。
     *
     * serializePhones 只收號碼有 8 碼以上的列，其他整列不要。所以「按了加一支電話、
     * 只打了分機就存」或「號碼少打一碼」，那一列（連同原本好好的號碼）會無聲消失，
     * 畫面上什麼都沒發生——使用者說的「儲存不了」。存之前要先擋下來並講明哪一列。
     */
    const problems = () => rows
      .map((r, i) => ({ at: i + 1, number: r.number.value.trim(), ext: r.ext.value.trim(), note: r.note.value.trim(), input: r.number }))
      .filter((r) => (r.number || r.ext || r.note) && r.number.replace(/\D/g, '').length < 8);
    return {
      node,
      set,
      problems,
      read: () => window.Normalize.serializePhones(rows.map((r) => ({ number: r.number.value, ext: r.ext.value, note: r.note.value }))),
    };
  }

  function editForm(values) {
    const node = el('div', { className: 'edit-form' });
    const inputs = {};
    let phoneEd = null;
    EDIT_FIELDS.forEach(([key, label, type]) => {
      if (key === 'phoneRaw') {
        // 電話一支一列：號碼、分機、備註，可刪可加。原本一整段文字擠在一起，改不動
        phoneEd = phoneEditor(values.phoneRaw || '');
        inputs.phoneRaw = { get value() { return phoneEd.read(); }, set value(v) { phoneEd.set(v); } };
        node.append(el('div', { className: 'rule-field rule-field-wide phone-field' }, [
          el('span', { textContent: label }), phoneEd.node,
        ]));
        return;
      }
      const control = type === 'textarea'
        ? el('textarea', { rows: 2, value: values[key] || '' })
        : el('input', { type: 'text', value: values[key] || '' });
      inputs[key] = control;
      node.append(el('label', { className: 'rule-field' }, [
        el('span', { textContent: label }), control,
      ]));
    });
    const nextDate = el('input', { type: 'date', value: values.nextDate || '' });
    inputs.nextDate = nextDate;
    node.append(el('label', { className: 'rule-field' }, [
      el('span', { textContent: '下次聯絡日' }), withDateHint(nextDate, true),
    ]));
    return {
      node,
      inputs,
      phoneProblems: () => (phoneEd ? phoneEd.problems() : []),
      read: () => {
        const out = {};
        EDIT_FIELDS.forEach(([key]) => { out[key] = inputs[key].value.trim(); });
        out.nextDate = nextDate.value || null;
        return out;
      },
      /** 把解析出來的欄位填進表單；只填有值的，不清掉使用者已經打的。 */
      fill: (values) => {
        Object.entries(values).forEach(([key, v]) => { if (inputs[key] && v) inputs[key].value = v; });
      },
    };
  }


  /** 編輯既有客戶：存成覆蓋層，重新匯入 PDF 不會被蓋掉，也會跟著雲端同步。 */
  function openEditor(recordId) {
    const raw = state.records.find((r) => r.id === recordId);
    if (!raw) return;
    const r = view(raw);
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: '編輯客戶資料' }));
    host.append(el('p', { className: 'muted',
      textContent: '修改內容會蓋在原始名單之上。重新匯入同一份 PDF 不會覆蓋你改過的欄位，'
        + '也會透過雲端同步帶到其他裝置。' }));

    // KEYMAN 若是判讀出來的就不預填，免得存別的欄位時把判讀值當成使用者填的
    // 產業別也一樣（版本 693）：紀錄判讀出來的不預填（格子裡的提示寫現在顯示什麼）；他在這裡打了字就以他的為準
    const form = editForm({ ...r, industry: r.industryFrom === 'notes' ? '' : r.industry, keyman: r.keymanFrom === 'edit' || r.keymanFrom === 'file' ? r.keyman : '',
      addressActual: r.addressActual === r.addressRegistered ? '' : r.addressActual });
    host.append(form.node);
    const formIndustry0 = form.inputs.industry ? form.inputs.industry.value.trim() : '';
    if (r.industryFrom === 'notes' && form.inputs.industry) form.inputs.industry.placeholder = `照紀錄：${r.industry}（要改直接打）`;

    // 存不進去的原因要留在畫面上，不能只靠兩秒就消失的 toast
    const saveErr = el('p', { className: 'save-err', hidden: true });
    const fail = (text) => { saveErr.textContent = text; saveErr.hidden = false; toast(text); };

    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: '儲存' });
    save.onclick = async () => {
      saveErr.hidden = true;
      form.node.querySelectorAll('.is-bad').forEach((n) => n.classList.remove('is-bad'));
      /*
       * 先擋下會被默默丟掉的電話列。
       *
       * 號碼不到 8 碼的列整列不收，包含使用者剛按「加一支電話」還沒填號碼、只打了
       * 分機的那一列，以及號碼少打一碼的那一列——後者更糟，原本好好的電話會直接
       * 消失，畫面還說「已儲存修改」。存之前講清楚是哪一支、要補什麼。
       */
      const bad = form.phoneProblems();
      if (bad.length) {
        bad.forEach((b) => b.input.classList.add('is-bad'));
        const why = bad.map((b) => (b.number
          ? `第 ${b.at} 支的「${b.number}」只有 ${b.number.replace(/\D/g, '').length} 碼`
          : `第 ${b.at} 支只填了${[b.ext ? '分機' : '', b.note ? '備註' : ''].filter(Boolean).join('、')}、號碼還沒填`));
        fail(`電話還不能存：${why.join('；')}。請補上號碼，或按那一列的「刪除」。`);
        bad[0].input.focus();
        return;
      }
      const values = form.read();
      const nextDate = values.nextDate;
      delete values.nextDate;
      // 只記下跟原始資料不同的欄位，之後 PDF 更新了還看得出哪些是自己改的
      const edits = {};
      Object.entries(values).forEach(([key, value]) => {
        if (key === 'industry' && !value && r.industryFrom === 'notes') return;   // 紀錄判讀的那一格沒動（空著）：不記成「自己清掉的」
        if (value !== (raw[key] || '')) edits[key] = value;
        // 產業別（版本 693）：自己改過、而且改的不是表單一開始帶的值，就算跟名單原本的字一樣也要記成「自己改的」，才不會被紀錄判讀蓋回去
        else if (key === 'industry' && value && (r.industryFrom === 'edit' || value !== formIndustry0)) edits[key] = value;
      });
      const existing = state.userStates.get(recordId) || {};
      const had = Object.keys((existing && existing.edits) || {}).length;
      const now = Object.keys(edits).length;
      /*
       * 寫進去之後要讀回來確認。
       *
       * 原本這裡連 try 都沒有：寫入失敗就是一個沒人看得到的 unhandled rejection，
       * 視窗照樣關掉、改的東西沒了，使用者只會以為自己沒按到——「儲存不了」。
       */
      save.disabled = true;
      const wasLabel = save.textContent;
      save.textContent = '儲存中…';
      try {
        await saveState(recordId, {
          edits: now ? edits : undefined,
          editsAt: Date.now(),      // 編輯有自己的時間戳，同步時才不會被通話紀錄洗掉
          nextDate: nextDate || existing.nextDate || null,
        });
        const back = await window.Store.getState(recordId);
        const saved = Object.keys((back && back.edits) || {}).length;
        if (saved !== now) throw new Error('寫得進去卻讀不回來');
      } catch (err) {
        console.error('儲存編輯失敗', err);
        fail(`存不進去：${err && err.message ? err.message : err}。你改的內容還在畫面上，直接再按一次「儲存」就好。`);
        save.disabled = false; save.textContent = wasLabel;
        return;
      }
      save.disabled = false; save.textContent = wasLabel;
      closeOverlays();
      render();
      openDetail(recordId);
      // 沒有改到東西就照實講，不要說成「已清除先前的修改」——那是兩件事
      toast(now ? '已儲存修改' : (had ? '已清除先前的修改' : '內容沒有變動'));
      scheduleSync();
    };
    const revert = el('button', { className: 'btn', type: 'button', textContent: '還原成名單原始內容' });
    revert.onclick = async () => {
      try {
        await saveState(recordId, { edits: undefined, editsAt: Date.now() });
      } catch (err) {
        console.error('還原失敗', err);
        fail(`還原不了：${err && err.message ? err.message : err}。請重新整理再試一次。`);
        return;
      }
      closeOverlays();
      render();
      openDetail(recordId);
      toast('已還原為 PDF 原始內容');
      scheduleSync();
    };
    host.append(saveErr, el('div', { className: 'card-actions' }, [save, r.edited ? revert : null].filter(Boolean)));
    $('#editor').hidden = false;
  }

  /** 手動新增一筆客戶（例如客戶轉介或名片）。 */
  const CARD_PROMPT = ['我會附上一張名片的照片，請讀出來，照下面的格式回（我會整段貼回系統自動填表）。只回這幾行，看不到或沒有的欄位寫「無」，不要猜：',
    '公司名稱：', '統一編號：', '聯絡人：（姓名）', '職稱：', '電話：（公司電話，含分機）', '手機：', '地址：', '產業別：（看名片上的營業項目判斷，一個詞）'].join('\n');
  /** opts.referrer＝{ id, company }：轉介紹（版本 496），存好記下是哪家介紹的、排今天、排最前 */
  function openNewCustomer(opts = {}) {
    const referrer = opts && opts.referrer && opts.referrer.company ? opts.referrer : null;
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: referrer ? `新增「${referrer.company}」介紹的公司` : '手動新增客戶' }));
    host.append(el('p', { className: 'muted', textContent: referrer
      ? '來源標「手動新增」、怎麼來的記「轉介紹」，卡片標 🤝 誰介紹的；下次聯絡日預設今天，排在今天要打的最前面。'
      : '來源會標記為「手動新增」，和匯入的名單分開管理。' }));
    const form = editForm({ nextDate: todayISO() });

    /*
     * 貼上區：把商工登記查詢頁（或 g0v 公司資料）整段複製過來，欄位自動填進下面的表單。
     * 使用者查完登記資料要新增客戶，一格一格抄既慢又容易抄錯統編。
     */
    const kvBox = el('textarea', {
      className: 'paste-box', rows: 4, id: 'kvPaste',
      placeholder: '只貼統編（8 碼）也可以，會自動查商工登記填好。\n或直接貼上商工登記的公司資料，例如：\n統一編號\t12345675\n公司名稱\t範例數位文創股份有限公司\n資本總額(元)\t1,100,000,000\n實收資本額(元)\t491,600,000\n代表人姓名\t林美玲\n公司所在地\t新北市三重區重新路5段609巷2號5樓\n最後核准變更日期\t114年07月16日',
    });
    const kvNote = el('p', { className: 'rule-note' });
    /*
     * 只填統編就新增（版本 423；使用者 11/09：「只想填統編進去後就可以新增」）：
     * 貼上框只貼 8 碼、或統一編號那格打滿 8 碼（公司名稱還空著），就查商工登記（跟「連結其他公司」同一條，g0v 鏡像排第一），
     * 公司名稱、負責人、資本額、成立年、地址自動填好，按「新增」就完成。查不到就把統編留著，讓使用者自己填名稱。
     */
    let lookingUp = '';
    const byTaxId = async (taxId) => {
      if (!window.Registry || !window.Registry.lookupByKeyword || taxId === lookingUp) return;
      lookingUp = taxId;
      kvNote.textContent = `正在用統編 ${taxId} 查商工登記…`;
      try {
        const res = await window.Registry.lookupByKeyword(taxId, { mirrorFirst: true });
        if (lookingUp !== taxId) return;
        const c = res && res.ok && res.companies && res.companies[0];
        if (!c) { form.fill({ taxId }); kvNote.textContent = `統編 ${taxId} 查不到商工登記，請自己填公司名稱。`; return; }
        form.fill({ company: c.name, taxId: c.taxId || taxId, owner: c.owner, capital: c.capital, capitalPaid: c.capitalPaid, founded: c.founded, regChanged: c.regChanged, address: c.address });
        kvNote.textContent = `查到 ${c.name}${c.status ? `（${c.status}）` : ''}，已填好公司名稱、負責人、資本額、地址。請按「新增」。`;
      } catch (err) { if (lookingUp === taxId) kvNote.textContent = `查商工登記失敗：${err && err.message ? err.message : err}`; }
    };
    const kvRun = () => {
      const only = kvBox.value.replace(/[\s\u3000-]/g, '');
      if (/^\d{8}$/.test(only)) { byTaxId(only); return; }
      const got = window.Normalize.parseKeyValue(kvBox.value);
      if (!got) { kvNote.textContent = kvBox.value.trim() ? '看不出欄位／值的格式，請確認每行是「欄位名稱、Tab 或冒號、內容」。' : ''; return; }
      form.fill(got);
      const filled = Object.keys(got).map((k) => (EDIT_FIELDS.find(([key]) => key === k) || [])[1]).filter(Boolean);
      kvNote.textContent = `已填入：${filled.join('、')}${got.capital ? '（資本額已從元換算成仟元）' : ''}。請檢查後按「新增」。`;
    };
    kvBox.oninput = kvRun;
    kvBox.onpaste = () => setTimeout(kvRun, 0);
    form.inputs.taxId.oninput = () => { const t = form.inputs.taxId.value.replace(/\D/g, ''); if (t.length === 8 && !form.inputs.company.value.trim()) byTaxId(t); };
    /*
     * 拍名片給分身讀（使用者：「都做」）：系統讀不了照片（要付費的 API），所以把「照固定格式讀名片」的指示交給分身，
     * 使用者在 Claude 那邊附上名片照片送出，回覆整段貼回上面的框，欄位自動填好（parseKeyValue 認得聯絡人、職稱、手機）。
     */
    const cardBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '📇 拍名片給分身讀', title: '複製讀名片的指示、打開 Claude；你在那邊附上名片照片送出，回覆貼回上面的框' });
    cardBtn.onclick = () => {
      if (!isPhone() && !twinUrl()) { openTwinSetup(() => openNewCustomer(opts)); return; }
      sendToTwin(CARD_PROMPT, '讀名片的指示');
      kvNote.textContent = '到 Claude 那邊貼上指示、附上名片照片送出；分身回覆後整段複製，貼到上面的框。';
    };
    host.append(el('label', { className: 'rule-field' }, [
      el('span', { textContent: '貼上公司資料（選填）' }), kvBox,
    ]), el('div', { className: 'card-actions' }, [cardBtn]), kvNote);
    host.append(form.node);

    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: '新增' });
    save.onclick = async () => {
      const v = form.read();
      if (!v.company && !v.phoneRaw) { toast('請至少填公司名稱或電話'); return; }
      const source = '手動新增';
      const id = window.Normalize.makeId(source, v.company, v.taxId);
      /*
       * 同一家公司不要出現兩筆。
       *
       * 原本只擋「一模一樣的 id」，而 id 是「來源＋公司名＋統編」算出來的——同一家
       * 已經在 A 名單裡的話，手動新增會算出不同的 id，就多出一張卡片。兩張卡片各自
       * 記通話、各自排下次聯絡日，等於打兩次。
       * 比對用統編優先（唯一且沒有寫法差異），沒統編才比公司名稱。
       */
      const dup = state.records.find((r) => r.id === id || sameCompany(r, { company: v.company, taxId: v.taxId }));
      if (dup) {
        const d = view(dup);
        const bits = [`來源：${dup.source}`, d.lastDate ? `最近聯絡 ${dateLabel(d.lastDate)}` : '',
          d.nextDate ? `下次 ${dateLabel(d.nextDate)}` : ''].filter(Boolean).join('　');
        if (referrer && !d.referredBy && dup.id !== referrer.id) {
          try { await saveState(dup.id, { referredBy: { id: referrer.id, company: referrer.company } }); scheduleSync(); } catch (err) { console.error('介紹人存不進去', err); }
        }
        const open = await askConfirm(`「${dup.company}」已經在名單裡了。\n${bits}${referrer ? `\n已記下是「${referrer.company}」介紹的。` : ''}\n\n`
          + '不會再新增一筆。要打開既有的那一筆嗎？\n'
          + '按「確定」打開；按「取消」留在這裡繼續改。');
        if (open) { closeOverlays(); render(); openDetail(dup.id); }
        return;
      }
      const record = {
        id, source,
        company: v.company, aliases: [], taxId: v.taxId,
        grade: v.grade.toUpperCase(), founded: v.founded, capital: v.capital,
        phoneRaw: v.phoneRaw, phones: window.Normalize.extractPhones(v.phoneRaw),
        owner: v.owner, keyman: v.keyman, industry: v.industry,
        nextDate: v.nextDate, lastDate: null, addedDate: todayISO(), country: '台灣',
        address: v.address, addressActual: v.addressActual || v.address, notesRaw: '', timeline: [], outcome: 'new',
        importedAt: Date.now(),
      };
      Object.assign(record, window.Normalize.parseAddressAny(v.addressActual, v.address));

      /*
       * 手動新增也要吃排除名單。
       *
       * 自己刪掉的公司，打字打進來一樣要擋——不然排除名單只擋得住匯入那條路，
       * 一家已經決定不要的公司還是會從這裡溜回名單上。
       *
       * 但不能悶著不動：使用者是一個字一個字打進來的，什麼都沒發生只會以為壞了。
       * 講清楚是「先前刪掉、已經設成排除」，預設不新增；真的要就按「還是要新增」，
       * 那時才把排除收回（不收回的話下次匯入又會被自己的墓碑擋掉）。
       */
      const excluded = (await dropDeletedCompanies([record])).dropped.length > 0;
      if (excluded) {
        const go = await askConfirm(`「${v.company}」你先前從名單刪掉了，已經設成排除。\n\n`
          + '排除中的公司匯入名單時會自動剔除。還是要新增嗎？',
          { okText: '還是要新增', cancelText: '不要新增' });
        if (!go) { toast(`沒有新增「${v.company}」（維持排除）`); return; }
        await unDropCompanies([record]);
      }
      await window.Store.saveRecords([record]);
      if (referrer) {
        try { await saveState(id, { referredBy: { id: referrer.id, company: referrer.company } }); } catch (err) { console.error('介紹人存不進去', err); }
      }
      await reload();
      closeOverlays();
      render();
      openDetail(id);
      toast(referrer ? `已新增「${referrer.company}」介紹的客戶` : '已新增客戶');
      scheduleSync();
      checkNewRecords([id]);
    };
    host.append(el('div', { className: 'card-actions' }, [save]));
    $('#editor').hidden = false;
  }

  /**
   * 從試算表複製整列貼上新增客戶。走的是跟 CSV 匯入同一套解析與內容驗證，
   * 所以訪談內容、多支電話、民國年都會正確處理。先預覽再寫入。
   */
  /*
   * 從商工登記更新公司資料。
   *
   * 介面刻意分成「先試一筆」跟「全部更新」兩段。原因是這條路有一個沒辦法事先
   * 驗證的風險：政府的開放資料 API 若不允許跨網域呼叫，瀏覽器會直接擋掉。與其讓
   * 使用者按下「全部更新」跑到一半才發現全軍覆沒，不如先花十秒確認通不通，
   * 順便把原始回應攤開來看——欄位名稱要是跟預期的不一樣，這時候就看得出來。
   *
   * 更新一律寫成「編輯」，不動原始名單資料：登記資料未必永遠比業務手上的新
   * （例如剛換負責人還沒登記），保留得回原狀的路。
   */
  /*
   * 自架代理用的 Cloudflare Worker 腳本。
   *
   * 放在程式裡而不是只寫在 README，是因為使用者要設定的時候人在瀏覽器前面，
   * 不會跑去翻 GitHub。旁邊直接給複製鈕。
   *
   * 兩個容易忽略但會害人 debug 半天的細節：
   *   1. 連錯誤回應都要帶 CORS 標頭。少了的話，瀏覽器只會報「跨網域被擋」，
   *      把真正的錯誤訊息（例如網址不在白名單）整個吃掉，等於瞎子摸象。
   *   2. 白名單不能拿掉。沒有它，這個 Worker 就是誰都能拿去轉打任意網站的跳板。
   */
  const WORKER_SCRIPT = `const ALLOWED = ['https://data.gcis.nat.gov.tw/', 'https://company.g0v.ronny.tw/'];
const ORIGIN = '${location.origin}';

const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type',
};

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const target = new URL(request.url).searchParams.get('url');
    // 白名單不要拿掉：沒有它，這個 Worker 就是任何人都能拿去轉打任意網站的跳板
    if (!target || !ALLOWED.some((a) => target.startsWith(a))) {
      return new Response('只接受 data.gcis.nat.gov.tw 與 company.g0v.ronny.tw 的網址', { status: 400, headers: cors });
    }

    try {
      const upstream = await fetch(target, {
        headers: {
          Accept: 'application/json',
          // 政府網站對沒有瀏覽器 UA 的請求有時直接回空白，帶一個一般瀏覽器的
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36',
        },
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...cors,
          'Content-Type': upstream.headers.get('content-type') || 'application/json',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    } catch (err) {
      // 錯誤也要帶 cors，否則瀏覽器只會說「跨網域被擋」，看不到真正的原因
      return new Response('連不上政府網站：' + err.message, { status: 502, headers: cors });
    }
  },
};`;

  /*
   * 「只查欄位有空白的客戶」只看這五個核心欄位。
   *
   * 實收資本額與最近核准變更日期是後來才加的，舊名單一定是空的；把它們算進去，
   * 這個範圍就等於「全部」，那這個選項就沒用了。這兩個欄位靠每天的自動更新（查
   * 全部）補，不需要讓快速範圍跟著變慢。
   */
  const REGISTRY_BLANK_FIELDS = ['taxId', 'capital', 'owner', 'address', 'founded'];
  /*
   * 查核欄位改版時換這個字串。
   *
   * 「每天只跑一次」是靠記下當天日期擋的，所以改版當天加的新欄位（實收資本額、
   * 最近核准變更日期）會整天都是空的——今天的自動更新在改版前就跑完了，得等到
   * 隔天 0:00 才補得到。使用者看到的是「你說有這兩欄，我這裡沒有」。
   * 換了字串就把當天那個記號清掉，下次打開網站立刻重查一次全部。
   */
  const REGISTRY_FIELDS_REV = '2026-09-19-capital-2';
  const REGISTRY_FIELDS = [
    ['taxId', '統一編號'],
    ['capital', '資本總額（仟元）'],
    ['capitalPaid', '實收資本額（仟元）'],
    ['owner', '負責人'],
    ['address', '登記地址'],
    ['founded', '成立時間'],
    ['regChanged', '最近異動日期'],
  ];
  /*
   * 成立時間（版本 711，使用者 2026/12/28「成立年改成成立時間，並且填寫到完整日期」）：登記給的完整日期（2016/03/01）整個寫進名單，
   * 以前只留年份。登記只給年份就只有年份；「1911年0月0日」是登記上沒有日期，當成沒查到。
   * 年份一樣、只補上月日的不算變更登記。跟 tools/registry-drive.mjs 同一套規則。
   */
  const sameFoundedYear = (a, b) => String(a || '').slice(0, 4) === String(b || '').slice(0, 4);
  const registryValue = (key, data) => {
    const v = String(data[key] || '').trim();
    if (key === 'founded') return window.Normalize.foundedValue(v);
    return v;
  };
  const listValue = (key, r) => {
    const v = String(r[key] || '').trim();
    return v;
  };
  /** 「最近核准變更日期」→ 毫秒；接受 2026/09/17、2026-09-17、115/09/17，看不懂回 0 */
  const regDateMs = (v) => {
    const m = String(v || '').match(/(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
    if (!m) return 0;
    const y = +m[1] < 1911 ? +m[1] + 1911 : +m[1];
    return Date.UTC(y, +m[2] - 1, +m[3]);
  };
  /*
   * 查到的資料比名單上的舊，不能拿來蓋掉。
   *
   * 查詢有好幾個來源（官方統編、官方名稱、g0v 鏡像），鏡像常慢好幾個月：官方 9/17 核准
   * 的新地址已經套上了，隔天官方連不上、鏡像回的是 1/21 那版舊地址，就把地址改回去，
   * 再隔天官方又改回來——變更登記裡就出現 562 號 ⇄ 568 號來回三次。
   * 核准變更日期是登記資料自己的版本號：查到的比名單上的舊，就是舊快照，整筆不套用。
   */
  const staleRegistry = (r, data) => {
    const mine = regDateMs(listValue('regChanged', r));
    const got = regDateMs(registryValue('regChanged', data));
    return !!(mine && got && got < mine);
  };

  // 這幾個設定要跟著雲端同步：在電腦上設定好，手機打開也要能用
  const SYNCED_PREFS = new Set(['registry-proxy-url', 'registry-dataset-url', 'registry-dataset-taxid-url',
    'registry-mirror', 'registry-new-fail', 'registry-auto', 'registry-auto-last', 'registry-auto-summary', 'registry-backend-last', 'feed-backend-last',
    // 商工登記查到一半的那一輪：另一台打開也接著查剩下的
    'registry-round',
    // 欄位改版的記號也同步：某台已經重查完、資料也同步過來了，另一台就不用再查一次
    // 一天打得完幾家：在電腦上設好，手機打開要是同一個數字
    'registry-fields-rev', 'registry-drive-report', 'my-branch', 'my-unit', 'daily-cap', 'main-cap',
    // 新名單的額度、今天挑過了沒、要不要自動挑：手機電腦要一致，不然各挑一次
    'new-quota', 'new-quota-rev', 'main-cap-rev', 'chance-watch-rev', 'visit-fix-rev', 'time-hint-rev', 'daily-feed-on', 'daily-feed-auto',
    // 後台每月用 Google 地圖幫「找不到電話」的再查一次的結果：各台裝置都要看得到
    'phone-back-google',
    // Google 地圖本月查了幾次（版本 349）：各台加總
    'google-month',
    // 每天自動照上限重排：開關、今天跑過了沒
    'auto-rebalance', 'auto-rebalance-on',
    // 拜訪目標（版本 509）：每週、每月幾場
    'visit-goal',
    // 我的吉祥物照片（版本 579）：只存在使用者的裝置與他自己的同步檔，不進 repo
    'mascot-photo',
    // 拒絕小抄改過的內容（版本 546）：電腦改，手機一樣
    'objection-tips',
    // 順路上門按了「找不到電話，收起來」的統編（版本 526），兩台都收
    'walkin-parked',
    // Claude 分身專案的網址：電腦設好，手機也能直接開
    'claude-twin-url']);
  /** 每天自動對商工登記：預設開，使用者關掉才存 '0'。 */
  const registryAutoOn = () => registryPref('registry-auto') !== '0';
  const registryPref = (key, value) => {
    try {
      if (value === undefined) return localStorage.getItem(key) || '';
      if (value) localStorage.setItem(key, value); else localStorage.removeItem(key);
    } catch (e) { /* 無痕模式 */ }
    if (SYNCED_PREFS.has(key)) {
      window.Store.setSetting(key, value || '').then(() => scheduleSync()).catch(() => {});
    }
    return value;
  };
  /** Registry 的 set* 寫完 localStorage 後，再把值登記到會同步的設定裡。 */
  const syncRegistrySetting = (key, value) => {
    window.Store.setSetting(key, value || '').then(() => scheduleSync()).catch(() => {});
  };

  /** 一批客戶逐一查商工登記，回傳差異與失敗清單；不寫入。 */
  async function registryBatch(targets, { useMirror, mirrorFirst = false, onProgress, isCancelled, onEach, delay = 300 }) {
    // 外國公司（泰國、越南台商名錄…）在台灣的商工登記查不到，不查，免得每天記一筆「查不到」
    targets = targets.filter(({ r }) => !r.country || /^(臺灣|台灣|中華民國|taiwan|tw|roc)$/i.test(String(r.country).trim()));
    const diffs = [];
    const failures = [];
    const checked = [];   // 每一筆查成功的都在這裡，含沒差異的；變更登記的分類靠它
    const stale = [];     // 查到了，但比名單上的舊（備援來源的舊快照），沒套用
    for (let i = 0; i < targets.length; i++) {
      if (isCancelled && isCancelled()) break;
      const { rec, r } = targets[i];
      if (onProgress) onProgress(i + 1, targets.length, r);
      const opts = { useMirror, mirrorFirst };
      // 統編查不齊（資料集只回一半）會自動再用名稱補，所以統編、名稱一起給
      const res = await window.Registry.lookupCompany({ taxId: r.taxId, name: r.company }, opts);
      if (!res.ok) { failures.push({ rec, company: r.company, reason: res.reason }); }
      else if (staleRegistry(r, res.data)) {
        // 來源回的是舊快照：算查過了（記查核時間），但一個欄位都不動、也不記成變更
        const item = { rec, r, changes: {}, stale: true };
        checked.push(item);
        stale.push(item);
        if (onEach) await onEach({ ok: true, checked: item, diff: null });
      } else {
        const changes = {};
        const all = {};
        REGISTRY_FIELDS.forEach(([key]) => {
          const now = listValue(key, r);
          const next = registryValue(key, res.data);
          if (key === 'founded' && next.length === 4 && sameFoundedYear(now, next)) return;   // 登記這次只給年份，不要把完整日期改短
          if (next && next !== now) all[key] = { from: now, to: next };
          // 查到不一致就更新，不分「只補空白」——查到了不寫入，等於白查
          if (next && next !== now) changes[key] = { from: now, to: next };
        });
        const item = { rec, r, changes: all, regChanged: registryValue('regChanged', res.data), status: String((res.data && res.data.status) || '').trim() };   // 變更登記的日期用登記上的最近異動日期；登記現況給「登記現況提醒」
        checked.push(item);
        const diff = Object.keys(changes).length ? { rec, r, changes, status: res.data.status } : null;
        if (diff) diffs.push(diff);
        // 交給呼叫端決定要不要馬上寫入：背景跑很久，寫在最後的話關掉分頁就整批白做
        if (onEach) await onEach({ ok: true, checked: item, diff });
      }
      if (!res.ok && onEach) await onEach({ ok: false, failure: failures[failures.length - 1] });
      // 一筆一筆送，別對政府網站造成負擔；連續失敗太多就是被擋了，不用再耗
      if (failures.length >= 8 && diffs.length === 0 && failures.length === i + 1) break;
      if (delay) await new Promise((done) => setTimeout(done, delay));
    }
    return { diffs, failures, checked, stale };
  }

  /**
   * 把查核結果分類成「變更登記」：
   * 增資／減資看資本額數字、登記地址不同、負責人不同、其他欄位（統編、成立年）算其他。
   * 原本空白後來補上的不算變更——那是名單缺資料，不是公司變更登記。
   */
  function classifyRegistryChanges(changes, r) {
    const kinds = new Set();
    const num = (v) => Number(String(v || '').replace(/[^\d.]/g, '')) || 0;
    /*
     * 名單原本那一格是實收資本額（公司給的檔案多半填實收），查到的是資本總額，
     * 兩個本來就不一樣——不擋的話第一次查完整份名單都會冒出假的增資。
     * 舊值剛好等於這次查到的實收，就當成「欄位對齊」，不是公司真的增資。
     */
    const paidNow = num((changes && changes.capitalPaid && changes.capitalPaid.to) || (r && r.capitalPaid));
    Object.entries(changes || {}).forEach(([key, ch]) => {
      if (!String(ch.from || '').trim()) return;
      // 核准變更日期本身不是一種變更：公司只要動任何登記它就會變，
      // 真正變了什麼看上面那幾個欄位就夠了
      if (key === 'regChanged') return;
      if (key === 'founded' && sameFoundedYear(ch.from, ch.to)) return;   // 只補上月日
      if (key === 'capital' || key === 'capitalPaid') {
        const a = num(ch.from); const b = num(ch.to);
        if (key === 'capital' && paidNow && a === paidNow) return;
        if (b > a) kinds.add('capitalUp'); else if (b < a) kinds.add('capitalDown');
      } else if (key === 'address') kinds.add('address');
      else if (key === 'owner') kinds.add('owner');
      else kinds.add('other');
    });
    return REG_KIND_ORDER.filter((k) => kinds.has(k));
  }

  /**
   * 把這次查核記到每筆的追蹤狀態：regAt＝最近查核時間；有異動的往 regChanges
   * 這串歷程加一筆（日期、種類、欄位前後值），沒異動的什麼都不加，篩選才看得到
   * 「這家今年增資過」，不會隔天套用完就變回無變更。
   */
  async function recordRegistryChecks(checked, failures) {
    const now = Date.now();
    // 查不到的也記下來（時間與原因），詳細頁才分得出「還沒查」和「查了查不到」
    for (const f of failures || []) {
      if (!f.rec) continue;
      await saveState(f.rec.id, { regAt: now, regError: String(f.reason || '查不到').split('\n')[0].slice(0, 120) });
    }
    for (const c of checked) {
      const kinds = classifyRegistryChanges(c.changes, c.r);
      const patch = { regAt: now, regError: undefined };
      if (c.status) patch.regStatus = c.status;   // 登記現況（核准設立、解散、停業…）
      if (kinds.length) {
        const kept = {};
        Object.entries(c.changes).forEach(([key, ch]) => { if (String(ch.from || '').trim() && !(key === 'founded' && sameFoundedYear(ch.from, ch.to))) kept[key] = ch; });
        // 日期寫登記上的最近異動日期，不是今天（使用者：「變更日期不是 10/10，是依最近異動日期」）；登記沒給才寫今天
        const entry = { date: window.DriveSync.regDateISO(c.regChanged) || todayISO(), kinds, changes: kept };
        /*
         * 往上加，不是覆蓋：這次查到變更地址，不代表上次查到的增資沒發生過。
         * 同一天同樣種類算同一次（手動重跑一輪不會多出一筆）。
         */
        const prev = window.DriveSync.regHistoryOf(state.userStates.get(c.rec.id));
        patch.regChanges = window.DriveSync.mergeRegChanges([entry], prev);
        [patch.regChange] = patch.regChanges;   // 還沒更新的裝置只看得懂這一欄
      }
      await saveState(c.rec.id, patch);
    }
  }

  /*
   * 新增客戶後立刻查核。
   *
   * 每天自動查核只在當天第一次打開網站時跑一次，之後手動新增、貼上、104 加入的
   * 客戶會一直掛著「未查核」到隔天。有開自動更新的話，新增完就在背景查這幾筆。
   */
  /** 失敗原因是「查無資料」這類（有回應但沒這家），而不是連不上。 */
  const lookedUpButMissing = (reason) => /查無資料|沒有一筆的統編是|只回了部分欄位|不是 8 碼/.test(String(reason || ''));

  /** 瀏覽器空下來再做（沒有 requestIdleCallback 的瀏覽器等 300ms），最多等 2 秒 */
  const afterIdle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(() => fn(), { timeout: 2000 }) : setTimeout(fn, 300));
  /**
   * 版本 645（使用者 2026/12/25「全部都換成3D規格」）：同一個 3D 場景的其他鏡頭（street3d.js view）。
   * direct＝畫布直接鋪在 host 裡（頁首）；不然在 host 裡放一個小窗（.s3d-win，或 cls 指定的，例如頁尾 .s3d-footer 放在最後面）。
   * 沒有 WebGL、自動化瀏覽器、或 3D 掛掉時什麼都不做，照舊是原本的圖。
   */
  function show3dView(host, name, direct, cls) {
    if (!host || !window.Street3D || !window.Street3D.view) return;
    try {
      let box = host;
      if (!direct) {
        const k = cls || 's3d-win';
        box = host.querySelector(`:scope > .${k}`);
        if (!box) { box = el('div', { className: k }); box.setAttribute('aria-hidden', 'true'); if (cls) host.append(box); else host.prepend(box); }
      }
      if (!window.Street3D.view(box, name) && box !== host) box.remove();
    } catch (e) { console.error('3D 鏡頭', e); }
  }
  /** 詳細頁開著的是哪一家（關著回 ''） */
  const detailShownId = () => (!$('#drawer').hidden && $('#drawerBody').dataset.id) || '';
  /** 重畫詳細頁但不跳回最上面 */
  function refreshDetailKeepScroll(id) {
    const panel = $('#drawer .drawer-panel');
    const top = panel ? panel.scrollTop : 0;
    openDetail(id, { noPhoneFill: true });
    if (panel) panel.scrollTop = top;
  }

  /*
   * 查不到（來源連不上）的自己再查（版本 717）：1、3、10、30 分鐘後各一次，網站開著就會查；之後交給後台（registry-new.yml，上班時間每兩小時查一次還沒查過的）。
   * 提示只跳第一次，後面安靜地查，查到了照舊提示。
   */
  const REG_RETRY_MIN = [1, 3, 10, 30];
  const regRetry = new Map();   // 客戶 id → { n: 失敗幾次, at: 下次幾點可以再查 }
  const regRetryDue = (id) => { const x = regRetry.get(id); return !x || Date.now() >= x.at; };
  function retryLater(failures) {
    failures.forEach(({ rec }) => {
      const n = ((regRetry.get(rec.id) || {}).n || 0) + 1;
      regRetry.set(rec.id, { n, at: n > REG_RETRY_MIN.length ? Infinity : Date.now() + REG_RETRY_MIN[n - 1] * 60000 });
    });
    // 只記每條路失敗的原因，不記公司（下次要查為什麼失敗才有得看）
    registryPref('registry-new-fail', `${new Date().toISOString()} ${String(failures[0].reason || '').replace(/\s+/g, ' ').slice(0, 300)}`);
  }
  async function checkNewRecords(ids) {
    if (!registryAutoOn() || !ids.length) return;
    const targets = state.records.filter((r) => ids.includes(r.id)).map((rec) => ({ rec, r: view(rec) }));
    if (!targets.length) return;
    try {
      const { diffs, failures, checked } = await registryBatch(targets, { useMirror: registryPref('registry-mirror') === '1', mirrorFirst: registryPref('registry-mirror') === '1', delay: 300 });   // 版本 717：先查歐噴，被限速或沒有才換原本的方式
      if (!checked.length && failures.length === targets.length && !failures.some((f) => lookedUpButMissing(f.reason))) {
        // 來源掛了（連一個「查無資料」都沒有，全是連不上）就不記成查不到，等一下自己再查
        const first = targets.some(({ rec }) => !regRetry.has(rec.id));
        retryLater(failures);
        if (first) toast('商工登記暫時連不上，等一下會自動再查，不用重按');
        return;
      }
      // 一批裡只有幾家連不上的，也排進等一下再查，不要記成「查不到」
      const missing = failures.filter((f) => lookedUpButMissing(f.reason));
      const cut = failures.filter((f) => !lookedUpButMissing(f.reason));
      targets.forEach(({ rec }) => { if (!cut.some((f) => f.rec === rec)) regRetry.delete(rec.id); });
      if (cut.length) retryLater(cut);
      await recordRegistryChecks(checked, missing);
      if (diffs.length) await applyRegistryDiffs(diffs);
      /*
       * 版本 596（使用者 2026/12/21「為甚麼加入名單後都會卡卡的」）：saveState 已經改了記憶體那份，不用整份名單從資料庫重讀（reload）；
       * 名單等瀏覽器空下來再重畫；詳細頁只有開著的就是剛查的這家才重畫，捲到哪裡留在哪裡（以前每加一家都重開一次、跳回最上面）。
       */
      afterIdle(render);
      const shown = detailShownId();
      if (shown && ids.includes(shown)) refreshDetailKeepScroll(shown);
      scheduleSync();
      toast(diffs.length ? `已依商工登記更新 ${diffs.length} 筆新客戶的資料` : `新客戶已查核商工登記${missing.length ? `（${missing.length} 筆查不到）` : ''}${cut.length ? `（${cut.length} 筆暫時連不上，等一下自動再查）` : ''}`);
    } catch (err) { console.error('新客戶查核失敗', err); }
  }

  /** 把差異寫成「編輯」：看得出是後來動過的，同步到其他裝置，詳細頁可還原。 */
  async function applyRegistryDiffs(diffs) {
    for (const d of diffs) {
      const existing = state.userStates.get(d.rec.id) || {};
      const edits = { ...(existing.edits || {}) };
      Object.entries(d.changes).forEach(([key, ch]) => { edits[key] = ch.to; });
      await saveState(d.rec.id, { edits, editsAt: Date.now() });
    }
  }

  function autoRegistrySummary() {
    const last = registryPref('registry-auto-last');
    const info = registryPref('registry-auto-summary');
    if (!last) return '還沒有自動更新過。';
    return `上次自動更新：${dateLabel(last)}${info ? `，${info}` : ''}${registryBackendActive() ? `。後台每天清晨 05:30 查全部（最近 ${dateLabel(registryPref('registry-backend-last'))}），這台不會自己跑` : ''}`;
  }

  /*
   * 每天自動把全部名單對一次商工登記。
   *
   * 沒有後端，所以沒辦法在瀏覽器關著的時候跑；能做到的是「網站開著就跨過 0:00
   * 準時開跑，沒開著就等下次打開時補跑」——兩邊都走這支，靠 registry-auto-last
   * 這個日期擋重複。查的是全部校正（登記資料是使用者要的正確版本），差異直接
   * 套用；一路失敗就停下來，當天不再重試，把原因記在設定視窗裡。
   */
  /** 後台（registry-drive.mjs）三天內查過：這台裝置就不用自己跑（版本 330） */
  /** 後台（feed-drive.mjs）三天內挑過新名單：這台裝置的自動挑就不用跑（版本 331） */
  const feedBackendActive = () => {
    const d = registryPref('feed-backend-last');
    return !!d && (Date.parse(todayISO()) - Date.parse(d)) / 86400000 <= 3;
  };
  const registryBackendActive = () => {
    const d = registryPref('registry-backend-last');
    return !!d && (Date.parse(todayISO()) - Date.parse(d)) / 86400000 <= 3;
  };
  async function maybeAutoRegistry() {
    if (BACKEND_RUN) return;   // 後台模式：商工登記更新是另一支（registry-drive.mjs）在做
    if (!registryAutoOn()) return;
    /*
     * 後台每天 05:00 查全部（版本 330；使用者截圖「登記更新 3/786」問「這個不是在後台跑完了嗎」）：
     * 以前只看「今天同步過沒」，網站開著跨過 0:00、或 05:00 前就同步過，這台就自己再查一遍 786 家。
     * 後台每次跑完寫 registry-backend-last（只有後台會寫，不會被這台蓋掉）；三天內有，這台就不跑。後台停了三天才接手。
     */
    if (registryBackendActive()) return;
    if (!state.records.length) return;
    if (registryJob.running) return;   // 手動那輪還在跑，先不要搶，下一分鐘再看
    const today = todayISO();
    if (registryPref('registry-auto-last') === today) {
      // 今天自動跑過了；只有那一輪被打斷（關掉網頁、手機切走，不是按停止）而且沒有別的分頁在跑，才接著查
      const round = openRound();
      if (!round || !round.auto || round.stopped || roundBeatFresh()) return;
    }
    // 有開雲端同步：今天先同步成功過才查，不然另一台昨天套用的地址還沒進來，這台又查到同一件變更再記一次
    if (window.DriveSync && window.DriveSync.isConfigured()) {
      let last = 0;
      try { last = Number(await window.Store.getMeta('lastSyncAt')) || 0; } catch (e) { last = 0; }
      if (!last || new Date(last).toDateString() !== new Date().toDateString()) return;   // 同步成功後 runSync 會再叫一次
    }
    registryPref('registry-auto-last', today);   // 先記，避免同一天多個分頁重複跑
    await runRegistryJob({
      targets: state.records.map((rec) => ({ rec, r: view(rec) })),
      useMirror: registryPref('registry-mirror') === '1',
      auto: true,
    });
  }

  function autoRegistryTick() {
    maybeAutoRegistry().catch((err) => console.error('自動更新商工登記失敗', err));
    checkAddedBacklog();
    parentHintAfterImport(PARENT_TICK);   // 版本 719：母公司還沒查完的接著查
  }

  /*
   * 從找名單加入的，加完馬上查商工登記（版本 595；使用者 2026/12/21：「我發現我從找名單加入到我重點都沒有去跑商工登記帶資料出來」「請更正」）。
   * 各分頁的「加入」是組成 CSV 走匯入檔案那條路（importLeadsFile → importFiles），那條路以前不查，只有手動新增、貼上那幾條會查（checkNewRecords），
   * 所以加進來的要等隔天後台全名單那輪才有負責人。現在加完就查這一次加的；順便補查以前自己加、還沒查過的（regAt 空白），一次最多 ADDED_BACKLOG 家。
   */
  const ADDED_BACKLOG = 30;
  const addedUnchecked = () => allViews().filter((v) => selfAdded(v) && !v.regAt).map((v) => v.id);
  let addedBacklogBusy = false;
  function checkAddedBacklog(extra) {
    if (BACKEND_RUN || addedBacklogBusy || !registryAutoOn()) return Promise.resolve();
    const ids = [...new Set([...(extra || []), ...addedUnchecked().filter(regRetryDue), ...[...regRetry.keys()].filter(regRetryDue)])].slice(0, ADDED_BACKLOG);
    if (!ids.length) return Promise.resolve();
    addedBacklogBusy = true;
    return checkNewRecords(ids).catch((err) => console.error('加入後查商工登記失敗', err)).finally(() => { addedBacklogBusy = false; });
  }
  window.checkAddedBacklog = checkAddedBacklog;   // 測試用

  /*
   * 商工登記更新改成背景工作。
   *
   * 882 筆要跑四分多鐘，以前得把設定視窗開著等——那段時間沒辦法打電話。
   * 現在按下去就把視窗收起來，底部留一條進度，名單照常可以用；查到的差異
   * 一筆一筆寫進去，中途關掉分頁也只損失還沒查到的那些。
   */
  const registryJob = { running: false, cancelled: false, done: 0, total: 0, company: '', updated: 0, result: null, auto: false, skipped: 0 };

  /*
   * 接續查詢（使用者：「商工登記的查詢，都會執行到一半就被我跳掉，有辦法讓系統接續查詢，不要再重工了嗎」）。
   * 每一輪開跑時記下開始時間（registry-round，會同步）；每查完一家都會寫 regAt。這一輪沒跑完（按停止、關掉網頁、
   * 手機切走），下次再跑（手動「全部更新」或每天自動）只查 regAt 早於這一輪開始的，查過的跳過。
   * 跑完（沒停、來源也沒掛）才把這一輪收掉，下次從頭。超過 ROUND_DAYS 天的舊輪次不接，直接從頭。
   * registry-round-beat 是這台裝置正在跑的心跳（不同步）：同一天重開網頁時，別的分頁還在跑就不搶。
   */
  const ROUND_DAYS = 3;
  function openRound() {
    try {
      const o = JSON.parse(registryPref('registry-round') || 'null');
      return o && o.at && Date.now() - o.at < ROUND_DAYS * 864e5 ? o : null;
    } catch (e) { return null; }
  }
  /** 這一輪還沒查的：regAt 早於這一輪開始 */
  const roundLeft = (targets, round) => targets.filter((t) => (Number(t.r.regAt) || 0) < round.at);
  const roundBeatFresh = () => { try { return Date.now() - (Number(localStorage.getItem('registry-round-beat')) || 0) < 120000; } catch (e) { return false; } };
  const roundBeat = () => { try { localStorage.setItem('registry-round-beat', String(Date.now())); } catch (e) { /* 無痕 */ } };

  function renderRegistryBar() {
    const bar = $('#registryBar');
    if (!bar) return;
    const j = registryJob;
    const show = j.running || !!j.result;
    bar.hidden = !show;
    document.body.classList.toggle('has-registry-bar', show);
    if (!show) return;
    $('#registryFill').style.width = `${j.total ? Math.round((j.done / j.total) * 100) : 0}%`;
    const stopBtn = $('#btnRegistryStop');
    const closeBtn = $('#btnRegistryClose');
    if (j.running) {
      $('#registryBarTitle').textContent = `登記更新 ${j.done}/${j.total}`;
      $('#registryBarNote').textContent = [j.skipped ? `接續，前面已查 ${j.skipped}` : '', j.updated ? `已更新 ${j.updated}` : ''].filter(Boolean).join('・');
      // 公司名稱放在提示文字裡：列太小了塞不下，但滑過去還看得到查到哪一家
      bar.title = j.company ? `商工登記更新中 ${j.done} / ${j.total}　目前：${j.company}` : '商工登記更新中';
      stopBtn.hidden = false;
      stopBtn.textContent = j.cancelled ? '停止中' : '停止';
      stopBtn.disabled = j.cancelled;
      closeBtn.hidden = true;
    } else {
      const r = j.result;
      const detail = r.sourceDown
        ? '每一筆都失敗，來源被擋住了，不是資料的問題。'
        : `查了 ${r.checkedCount} 筆，更新 ${r.updated} 筆，${r.failed} 筆查不到。`;
      $('#registryBarTitle').textContent = r.stopped ? '登記更新已停止（下次接著查）' : '登記更新完成';
      $('#registryBarNote').textContent = r.sourceDown ? '來源被擋住' : `更新 ${r.updated}／查不到 ${r.failed}`;
      bar.title = `${r.stopped ? '商工登記更新已停止' : '商工登記更新完成'}　${detail}`;
      stopBtn.hidden = true;
      closeBtn.hidden = false;
    }
    stopBtn.onclick = () => { registryJob.cancelled = true; renderRegistryBar(); };
    closeBtn.onclick = () => { registryJob.result = null; renderRegistryBar(); };
  }

  /**
   * 跑一次商工登記更新。手動「全部更新」與每天自動更新都走這裡。
   * 同一時間只跑一個；查到的結果一筆一筆寫入，最後才重繪名單（中途重繪會打斷正在看的畫面）。
   */
  /*
   * 董監事裡的外國／境外法人：每家 90 天查一次 g0v 的董監事名單（Registry.corpHolders），存在追蹤狀態 corps（會同步）。
   * 詳細頁打開時查那一家；每天的商工登記更新跑完後，順便補還沒查過的（一次最多 60 家，慢慢補，不擠爆 g0v）。
   */
  const CORPS_TTL = 90 * 864e5;
  /*
   * 自己從找名單按「加入」的公司，母公司是上市櫃／老公司的提醒（版本 565；使用者 12/17 自己寫原因刪了 8 家，6 家是「母公司成立時間久」
   * 「母公司是上櫃公司」這一類，而且都是自己加的——母公司檢查原本只在系統每天挑名單時跑 →「好」）：
   * 加入後馬上查董監事（跟境外法人同一次查詢），董監事代表的公司是上市櫃（leads/listed）或成立 PARENT_AGE_OLD 年以上的，
   * 卡片與詳細頁標「🏢 母公司…」。只是提醒：不刪、不改狀態、不改排序。只看自己加入的（selfAdded），其他名單不標。
   */
  const parentHintLabel = (p) => (p.kind === 'listed' ? '🏢 母公司是上市櫃' : `🏢 母公司成立 ${p.year ? `${new Date().getFullYear() - p.year} 年` : '很久'}`);
  async function parentHintOf(v, res) {
    const self = String(v.taxId || '').replace(/\D/g, '');
    const holders = (res.holders || []).filter((h) => h.id !== self);
    if (!holders.length) return null;
    const big = await bigGroupReady().catch(() => null);
    const listed = holders.find((h) => big && big.listed.has(h.id));
    if (listed) return { kind: 'listed', name: listed.name.slice(0, 40) };
    if (!window.Registry.corpFounded) return null;
    let cut = false;   // 版本 719：母公司的成立日沒查到（連不上），不能當成「不是老公司」
    for (const h of holders.slice(0, 5)) {
      let r = null;
      try { r = await window.Registry.corpFounded(h.id, { retry: true }); } catch (e) { r = null; }
      if (!r || (!r.ok && !/^查不到|^HTTP 404/.test(r.reason || ''))) cut = true;
      if (r && r.ok && new Date().getFullYear() - r.year >= PARENT_AGE_OLD) return { kind: 'old', name: h.name.slice(0, 40), year: r.year };
    }
    return cut ? { cut: true } : null;
  }
  /*
   * 版本 719（使用者 2026/12/28 刪掉一家，寫「母公司 1979 年成立，不可能有需求」；問他刪之前有沒有看到提醒，回「沒有」）：
   * 加入當下歐噴正在限流，查一次連不上就算了，之後只有打開詳細頁才會再查；母公司的成立日連不上時還會被記成「查過、不是老公司」，90 天不再查。
   * 現在被限流先重試，還是不行就過 1、3、10、30 分鐘再查，查完才記 corps.ph。提醒上線前就加的、沒看過母公司的也慢慢補（一分鐘最多 PARENT_TICK 家）。
   */
  const PARENT_TICK = 3;
  const PARENT_WAIT_MIN = [1, 3, 10, 30];
  const parentRetry = new Map();   // 客戶 id → { n: 失敗幾次, at: 幾點以後再查 }
  const parentDue = (v) => selfAdded(v) && !v.corpsPh && /^\d{8}$/.test(String(v.taxId || '').replace(/\D/g, ''));
  function parentAgain(id) {
    const n = ((parentRetry.get(id) || {}).n || 0) + 1;
    parentRetry.set(id, { n, at: Date.now() + PARENT_WAIT_MIN[Math.min(n, PARENT_WAIT_MIN.length) - 1] * 60000 });
  }
  // 匯入（各分頁的「加入」也走匯入）完成後馬上查，一次最多 5 家；之後每分鐘看一次還有沒有沒查完的。剛加的先查
  async function parentHintAfterImport(cap = 5) {
    if (BACKEND_RUN || !(corpsAuto() || window.__parentHint) || corpsBusy) return;
    const todo = () => allViews().filter((v) => parentDue(v) && Date.now() >= ((parentRetry.get(v.id) || {}).at || 0)).sort((a, b) => (b.importedAt || 0) - (a.importedAt || 0));
    if (!todo().length) return;
    corpsBusy = true;
    try {
      // 商工登記也在問歐噴，同時問容易一起被限流：等它問完（最多一分鐘）
      await new Promise((r) => setTimeout(r, 400));
      for (let i = 0; i < 120 && addedBacklogBusy; i++) await new Promise((r) => setTimeout(r, 500));
      await refreshCorps(todo(), cap);
    } catch (e) { /* 下一輪再查 */ } finally { corpsBusy = false; }
  }
  window.parentHintTick = () => parentHintAfterImport(PARENT_TICK);   // 測試用
  // 版本 663：以前查過、但那時還沒看營造牌的（corpsBd 沒記）也算要重查——每天補 60 家，名稱像營造、工程的先
  const corpsStale = (v) => /^\d{8}$/.test(String(v.taxId || '').replace(/\D/g, '')) && (Date.now() - (v.corpsAt || 0) > CORPS_TTL || v.corpsBd == null || parentDue(v));
  const BUILDER_FIRST_RE = /營造|建設|土木|工程/;
  let corpsBusy = false;
  // 跟「商工登記自動更新」同一個開關：關掉就不自動查（測試也靠這個不去打外面的網站）
  const corpsAuto = () => registryPref('registry-auto') !== '0';
  async function refreshCorps(list, cap = 60, { quiet = false } = {}) {
    const got = new Map();
    if (!window.Registry || !window.Registry.corpHolders) return got;
    const todo = list.filter(corpsStale).map((v, i) => [v, i]).sort((a, b) => Number(BUILDER_FIRST_RE.test(String(b[0].company || ''))) - Number(BUILDER_FIRST_RE.test(String(a[0].company || ''))) || a[1] - b[1]).map(([v]) => v).slice(0, cap);
    let saved = 0; let hinted = false;
    for (const v of todo) {
      const mine = selfAdded(v);
      const res = await window.Registry.corpHolders(v.taxId, { retry: mine });
      // 連不上的不記，下次再查；查得到（或確定查不到這家）的記下時間，90 天內不重查
      if (res.ok || res.reason === '查不到這家' || /^HTTP 404/.test(res.reason || '')) {
        const corps = { at: Date.now(), foreign: res.foreign || [], haven: res.haven || [], n: (res.corps || []).length, bd: res.ok && res.builder ? 1 : 0 };
        if (corps.bd !== (v.builder ? 1 : 0)) hinted = true;   // 版本 663：營造牌的標記有變就重畫一次
        if (mine) {
          const ph = res.ok ? await parentHintOf(v, res) : null;
          if (ph && !ph.cut) { corps.parent = ph; hinted = true; } else if (v.parentHint) corps.parent = v.parentHint;
          if (ph && ph.cut) parentAgain(v.id); else { corps.ph = 1; parentRetry.delete(v.id); }
        }
        try { await saveState(v.id, { corps }); saved += 1; got.set(v.id, corps.foreign); } catch (e) { /* 存不進去下次再查 */ }
      } else if (mine) parentAgain(v.id);
      if (todo.length > 1) await new Promise((r) => setTimeout(r, mine ? 1300 : 250));   // 歐噴不帶金鑰一秒超過一家就開始擋
    }
    // saveState 已經更新記憶體；只有真的查到外國／境外法人才重畫一次名單（多半沒有，不打擾）。
    // quiet：詳細頁那一家，結果直接補在畫面上，不整頁重畫（打字打到一半不會被打斷）
    if (!quiet && (hinted || [...got.values()].some((f) => f.length))) { render(); const shown = detailShownId(); if (hinted && shown && got.has(shown)) refreshDetailKeepScroll(shown); }
    if (saved) scheduleSync();
    return got;
  }
  window.refreshCorps = async (ids) => { const vs = allViews().filter((v) => !ids || ids.includes(v.id)); const m = await refreshCorps(vs); return Object.fromEntries(m); };   // 測試用
  async function runRegistryJob({ targets, useMirror, auto, fresh }) {
    if (registryJob.running) { toast('商工登記更新正在進行中'); return null; }
    // 接續上一輪：查過的跳過；上一輪全部都查過了（或根本還沒查到）就開新的一輪
    let round = fresh ? null : openRound();
    let skipped = 0;
    if (round) {
      const left = roundLeft(targets, round);
      skipped = targets.length - left.length;
      if (left.length && skipped) { targets = left; if (round.stopped) registryPref('registry-round', JSON.stringify({ ...round, stopped: false })); }
      else { round = null; skipped = 0; }
    }
    if (!round) { round = { at: Date.now(), auto: !!auto }; registryPref('registry-round', JSON.stringify(round)); }
    roundBeat();
    Object.assign(registryJob, { running: true, cancelled: false, done: 0, total: targets.length, company: '', updated: 0, result: null, auto: !!auto, skipped });
    if (skipped && !auto) toast(`接續上次：前面 ${skipped} 筆查過了，這次查剩下的 ${targets.length} 筆`);
    renderRegistryBar();
    let wrote = 0;
    const { diffs, failures, checked, stale } = await registryBatch(targets, {
      useMirror,
      onProgress: (i, n, r) => { registryJob.done = i; registryJob.company = r.company; roundBeat(); renderRegistryBar(); },
      isCancelled: () => registryJob.cancelled,
      onEach: async (item) => {
        if (!item.ok) return;   // 查不到的最後再一起記，才分得出「來源掛了」
        await recordRegistryChecks([item.checked], []);
        if (item.diff) { await applyRegistryDiffs([item.diff]); registryJob.updated += 1; }
        wrote += 1;
        renderRegistryBar();
      },
    });
    // 全部都失敗是來源掛了，不把每一家都記成「查不到」
    const sourceDown = !checked.length && failures.length === targets.length && !!targets.length
      && !failures.some((f) => lookedUpButMissing(f.reason));
    if (!sourceDown && failures.length) await recordRegistryChecks([], failures);
    if (wrote || (!sourceDown && failures.length)) { await reload(); render(); scheduleSync(); }

    registryJob.running = false;
    try { localStorage.removeItem('registry-round-beat'); } catch (e) { /* 無痕 */ }
    // 整輪跑完才收掉；按停止、來源掛了都留著，下次接著查
    if (!registryJob.cancelled && !sourceDown) registryPref('registry-round', '');
    else if (registryJob.cancelled) { const o = openRound(); if (o && !o.stopped) registryPref('registry-round', JSON.stringify({ ...o, stopped: true })); }
    registryJob.result = {
      at: Date.now(), stopped: registryJob.cancelled, sourceDown, skipped,
      checkedCount: checked.length, updated: diffs.length, failed: failures.length, stale: stale.length,
      diffs: diffs.slice(0, 20), diffTotal: diffs.length, reason: failures.length ? failures[0].reason : '',
    };
    renderRegistryBar();
    registryPref('registry-auto-summary', sourceDown
      ? `全部失敗（${String(failures[0].reason || '').split('\n')[0]}）`
      : `查 ${targets.length} 筆${skipped ? `（接續上次，前面 ${skipped} 筆已查過）` : ''}，更新 ${diffs.length} 筆，${failures.length} 筆查不到${registryJob.cancelled ? '，中途停止（下次接著查）' : ''}`);
    // 順便補董監事的境外法人（背景，不擋結果）
    if (corpsAuto() && !corpsBusy) { corpsBusy = true; const ids = new Set(targets.map((t) => (t.rec || t).id)); refreshCorps(allViews().filter((v) => ids.has(v.id))).catch(() => {}).finally(() => { corpsBusy = false; }); }
    if (sourceDown) toast('商工登記更新失敗：來源連不上。細節在選單「從商工登記更新公司資料」。');
    else if (!auto || diffs.length) toast(diffs.length ? `商工登記更新：已更新 ${diffs.length} 筆` : '商工登記更新：資料都是最新的');
    return registryJob.result;
  }

  /** 把背景工作的進度或結果畫進設定視窗（視窗關著時不影響工作）。 */
  function renderRegistryRunResult(box) {
    box.textContent = '';
    const note = (text, cls) => box.append(el('p', { className: cls || 'rule-note', textContent: text }));
    if (registryJob.running) {
      note(`更新進行中 ${registryJob.done} / ${registryJob.total}，已更新 ${registryJob.updated} 筆。`
        + '關掉這個視窗也會繼續跑，進度在畫面下方。', 'rule-verdict is-ok');
      return;
    }
    const r = registryJob.result;
    if (!r) return;
    if (r.sourceDown) {
      note('上次更新：每一筆都失敗，代表來源被擋住了，不是資料的問題。', 'rule-verdict is-fail');
      if (r.reason) note(r.reason);
      return;
    }
    note(`上次更新（${r.stopped ? '中途停止' : '已完成'}）：查了 ${r.checkedCount} 筆，`
      + `${r.updated} 筆跟登記不一致、已直接更新，${r.failed} 筆查不到或失敗${r.stale ? `，${r.stale} 筆查到的比名單上的舊（備援來源的舊資料）沒套用` : ''}。`, 'rule-verdict is-ok');
    if (!r.diffTotal) { note('登記資料跟名單一致，沒有要更新的。'); return; }
    r.diffs.forEach((d) => {
      const dl = el('dl');
      Object.entries(d.changes).forEach(([key, ch]) => {
        const label = (REGISTRY_FIELDS.find(([k]) => k === key) || [, key])[1];
        dl.append(el('dt', { textContent: label }), el('dd', { textContent: `${ch.from || '（空）'}　→　${ch.to}` }));
      });
      box.append(el('div', { className: 'import-preview' }, [el('strong', { textContent: d.company || d.r.company }), dl]));
    });
    if (r.diffTotal > r.diffs.length) note(`※ 另外還有 ${r.diffTotal - r.diffs.length} 筆有差異，這裡只列前 ${r.diffs.length} 筆。`);
    note('以上都已更新到客戶欄位並記成「已修改」，每一筆都可以在詳細頁按「還原成名單原始內容」退回。'
      + '篩選區的「變更登記」也已依此分類。');
  }

  function openRegistryUpdate() {
    /*
     * 版本 495（使用者 2026/12/06 選「照建議做三項」）：商工登記改由後台每天 05:17 查（daily-registry-drive），
     * 這個視窗 10 月開 37 次、11 月起 0 次。外面只留後台報告和「每天自動更新」開關；
     * 鏡像、資料集網址、自架代理、先試一筆／全部更新收進底下摺起來的「後台沒跑時才用」，後台壞掉時還找得到。
     */
    const editor = $('#editorBody');
    editor.textContent = '';
    editor.append(el('h2', { textContent: '從商工登記更新公司資料' }));
    editor.append(el('p', { className: 'muted',
      textContent: '後台每天早上自動查一次名單上的商工登記，查到的差異直接更新到欄位（記成「已修改」，詳細頁可還原）。' }));

    /*
     * 每天自動更新。
     *
     * 網站沒有後端，瀏覽器關著的時候不可能自己跑；做法是網站開著就在 0:00 自己
     * 開跑，沒開著就等下次打開時補跑，對使用者來說效果一樣：每天看到的都是當天
     * 查過的登記資料。後台三天內跑過，網站就不自己跑（版本 330）。
     * 查完直接套用（登記資料就是使用者要的正確資訊），套用的內容記成「已修改」，
     * 詳細頁隨時可以還原。
     */
    const auto = el('input', { type: 'checkbox', id: 'autoRegistry' });
    auto.checked = registryAutoOn();
    auto.onchange = () => registryPref('registry-auto', auto.checked ? '1' : '0');
    const autoInfo = el('p', { className: 'muted', textContent: autoRegistrySummary() });
    editor.append(el('label', { className: 'rule-field' }, [
      auto,
      el('span', { textContent: ' 每天自動更新全部名單（後台沒跑時，網站跨過 0:00 就在背景查一次；網站沒開著就等下次打開時補跑）' }),
    ]), autoInfo);
    // 後台（GitHub Actions）跑的報告：寫在同步檔的設定裡，同步過來就看得到
    const driveReport = registryPref('registry-drive-report');
    if (driveReport) {
      editor.append(el('details', { className: 'registry-drive-report' }, [
        el('summary', { textContent: `後台更新的報告：${driveReport.split('\n')[0].slice(0, 80)}` }),
        el('pre', { className: 'registry-report-text', textContent: driveReport }),
      ]));
    }

    // 以下都是手動查的工具，收在摺起來的區塊裡
    const host = el('details', { className: 'registry-manual', id: 'registryManual' }, [
      el('summary', { textContent: '後台沒跑時才用：在這台手動查' }),
    ]);
    editor.append(host);
    host.append(el('p', { className: 'muted',
      textContent: '查詢的是「商工行政資料開放平臺」的公司登記基本資料，跟 findbiz 查詢畫面同一份來源。'
        + '查詢由你的瀏覽器直接發出，送出去的只有統一編號，客戶名單不會離開這台裝置。' }));

    // 官方 API 實測會被 CORS 擋掉，所以這裡要讓使用者選別的路走。
    // 鏡像預設不開：那是第三方，就算只送出公開的統編，也該由使用者自己決定。
    const mirror = el('input', { type: 'checkbox', id: 'useMirror' });
    mirror.checked = registryPref('registry-mirror') === '1';
    mirror.onchange = () => registryPref('registry-mirror', mirror.checked ? '1' : '');
    host.append(el('label', { className: 'rule-field' }, [
      mirror,
      el('span', { textContent: ' 允許使用 g0v 社群鏡像（官方被擋時的替代來源，只會送出統一編號）' }),
    ]));

    /*
     * 兩個資料集網址都可以自己填：萬一政府改了編號，不用等改版。
     */
    const dataset = el('input', {
      id: 'datasetUrl', type: 'url', className: 'paste-box',
      placeholder: window.Registry.DEFAULT_BASE,
      value: window.Registry.getBase() === window.Registry.DEFAULT_BASE ? '' : window.Registry.getBase(),
    });
    host.append(el('label', { className: 'rule-field' }, [
      el('span', { textContent: '用名稱查的資料集網址（公司登記關鍵字查詢；留空用內建）' }), dataset,
    ]));
    const datasetNote = el('p', { className: 'rule-note' });
    dataset.onchange = () => {
      const t = window.Registry.setBase(dataset.value);
      if (t.ok) syncRegistrySetting('registry-dataset-url', t.url);
      datasetNote.textContent = t.ok ? (t.url && t.url !== dataset.value.trim() ? `已整理成：${t.url}` : '') : t.message;
      datasetNote.className = t.ok ? 'rule-note' : 'rule-verdict is-fail';
      if (t.ok && t.url) dataset.value = t.url;
    };
    host.append(datasetNote);
    const datasetTax = el('input', {
      id: 'datasetTaxUrl', type: 'url', className: 'paste-box',
      placeholder: window.Registry.DEFAULT_TAXID_BASE,
      value: window.Registry.getTaxIdBase() === window.Registry.DEFAULT_TAXID_BASE ? '' : window.Registry.getTaxIdBase(),
    });
    host.append(el('label', { className: 'rule-field' }, [
      el('span', { textContent: '用統編查的資料集網址（留空用內建的「公司登記基本資料-應用一」，欄位最齊；236EE382 那個只回統編、狀態、設立日期）' }), datasetTax,
    ]));
    const datasetTaxNote = el('p', { className: 'rule-note' });
    datasetTax.onchange = () => {
      const t = window.Registry.setTaxIdBase(datasetTax.value);
      if (t.ok) syncRegistrySetting('registry-dataset-taxid-url', t.url);
      datasetTaxNote.textContent = t.ok ? (t.url && t.url !== datasetTax.value.trim() ? `已整理成：${t.url}` : '') : t.message;
      datasetTaxNote.className = t.ok ? 'rule-note' : 'rule-verdict is-fail';
      if (t.ok && t.url) datasetTax.value = t.url;
    };
    host.append(datasetTaxNote);

    const proxy = el('input', {
      id: 'proxyUrl', type: 'url', className: 'paste-box', placeholder: 'https://你的-worker.workers.dev/（選填）',
      value: window.Registry.getProxy(),
    });
    host.append(el('label', { className: 'rule-field' }, [
      el('span', { textContent: '自架代理網址（不想經過第三方就用這個；開了雲端同步會跟著同步到其他裝置）' }), proxy,
    ]));
    proxy.onchange = () => { window.Registry.setProxy(proxy.value.trim()); syncRegistrySetting('registry-proxy-url', window.Registry.getProxy()); };

    /*
     * 代理的健康檢查跟查詢分開。
     *
     * 查詢失敗時，瀏覽器給的資訊少到無法分辨「代理沒部署」「網址填錯」「腳本貼錯」
     * 「ORIGIN 不對」——全部都是同一個 TypeError。這顆按鈕不帶查詢參數直接打代理，
     * 腳本正常的話會回 400 加白名單訊息，收到就代表前三關都過了。
     */
    const diag = el('div', { className: 'rule-result proxy-diag' });
    const checkBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '檢查代理設定' });
    checkBtn.onclick = async () => {
      window.Registry.setProxy(proxy.value.trim());
      syncRegistrySetting('registry-proxy-url', window.Registry.getProxy());
      diag.textContent = '';
      diag.append(el('p', { className: 'rule-note', textContent: '檢查中…' }));
      const res = await window.Registry.checkProxy();
      diag.textContent = '';
      diag.append(el('p', { className: `rule-verdict ${res.ok ? 'is-ok' : 'is-fail'}`, textContent: res.message }));
      if (res.body) diag.append(el('p', { className: 'rule-note', textContent: `代理回應：${res.body}` }));
      if (res.openUrl) {
        diag.append(el('p', {}, [
          el('a', { href: res.openUrl, target: '_blank', rel: 'noopener', textContent: res.openUrl }),
        ]));
      }
      if (res.ok) diag.append(el('p', { className: 'rule-note', textContent: '可以按「先試一筆」了。' }));
    };
    host.append(el('div', { className: 'card-actions' }, [checkBtn]), diag);

    const guide = el('details', { className: 'proxy-guide' }, [
      el('summary', { textContent: '怎麼架自己的代理（免費，約五分鐘）' }),
    ]);
    guide.append(el('ol', {}, [
      el('li', { textContent: '到 dash.cloudflare.com 註冊（免費方案就夠用）。' }),
      el('li', { textContent: '左側選 Workers & Pages → Create → Start with Hello World → Deploy。' }),
      el('li', { textContent: '按 Edit code，把編輯器裡原有的內容全部刪掉，貼上下面這段，然後 Deploy。' }),
      el('li', { textContent: '把它給你的網址（長得像 https://xxx.workers.dev）填回上面的欄位。' }),
      el('li', { textContent: '按「先試一筆」確認通了。' }),
    ]));
    const code = el('pre', { className: 'proxy-code', textContent: WORKER_SCRIPT });
    const copyBtn = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '複製腳本' });
    copyBtn.onclick = async () => {
      toast(await copyText(WORKER_SCRIPT) ? '已複製，貼到 Cloudflare 的編輯器裡' : '複製失敗，請手動選取');
    };
    guide.append(el('div', { className: 'card-actions' }, [copyBtn]), code);
    guide.append(el('p', { className: 'muted',
      textContent: '腳本裡的白名單只允許轉打政府的開放資料網址，請不要拿掉——'
        + '沒有它，這個代理就變成任何人都能拿去轉打任意網站的跳板。' }));
    host.append(guide);

    const result = el('div', { className: 'rule-result' });
    const tryOne = el('button', { className: 'btn btn-primary', type: 'button', textContent: '先試一筆' });
    const runAll = el('button', { className: 'btn', type: 'button', textContent: '全部更新' });
    runAll.disabled = true;
    const stop = el('button', { className: 'btn', type: 'button', textContent: '停止' });
    stop.hidden = true;
    host.append(el('div', { className: 'card-actions' }, [tryOne, runAll, stop]));
    host.append(result);

    /*
     * 範圍只決定「查哪些客戶」，查到的差異一律直接更新到欄位。
     *
     * 以前分「只補空白」與「全部校正」，查完還要再按一次套用。使用者實際用起來
     * 是：變更登記那邊已經看到增資、換負責人，欄位卻還是舊的——查到了不更新，
     * 等於白查。現在查到不一致就寫入（記成「已修改」，詳細頁可還原）。
     * 「只查有空白的」留著是因為快：872 筆要四分半，只查缺欄位的可能幾十筆。
     */
    const scope = el('select', {}, [
      el('option', { value: 'blank', textContent: '只查欄位有空白的客戶（較快；查到的差異一樣會更新）' }),
      el('option', { value: 'all', textContent: '查全部客戶（每一筆都跟登記核對）' }),
    ]);
    host.append(el('label', { className: 'rule-field' }, [
      el('span', { textContent: '範圍' }), scope,
    ]));

    // 「有空白」看五個核心欄位（統編、資本總額、負責人、登記地址、成立年）任一個空著
    const scopeTargets = () => state.records
      .map((rec) => ({ rec, r: view(rec) }))
      .filter(({ r }) => (scope.value === 'blank'
        ? REGISTRY_BLANK_FIELDS.some((key) => !String(r[key] || '').trim())
        : true));

    const summary = el('p', { className: 'muted registry-summary' });
    host.append(summary);
    // 上次沒跑完才出現：預設接著查，勾了才從頭
    const fresh = el('input', { type: 'checkbox', id: 'registryFresh' });
    const freshRow = el('label', { className: 'rule-field', hidden: true }, [fresh, el('span', { textContent: ' 從頭重查（不接續上次）' })]);
    host.append(freshRow);
    const refreshSummary = () => {
      const targets = scopeTargets();
      const withTaxId = targets.filter(({ r }) => /^\d{8}$/.test(String(r.taxId || '').replace(/\D/g, ''))).length;
      const secs = Math.ceil(targets.length * 0.3);
      summary.textContent = scope.value === 'blank'
        ? `名單共 ${state.records.length} 筆，其中 ${targets.length} 筆有欄位是空的。`
          + `${withTaxId} 筆有 8 碼統編可直接查，其餘 ${targets.length - withTaxId} 筆只能用公司名稱查。`
          + `約需 ${secs} 秒。`
        : `名單共 ${targets.length} 筆，其中 ${withTaxId} 筆有 8 碼統編可直接查，`
          + `其餘用公司名稱查。約需 ${secs} 秒。`;
      const round = openRound();
      const left = round ? roundLeft(targets, round).length : targets.length;
      freshRow.hidden = !(round && left && left < targets.length);
      if (!freshRow.hidden) summary.textContent += `　上次查到一半：${targets.length - left} 筆已查過，按「全部更新」接著查剩下的 ${left} 筆（約 ${Math.ceil(left * 0.3)} 秒）。`;
    };
    scope.onchange = refreshSummary;
    // 沒有缺地址的客戶時，預設停在「只補地址」會讓人一按就撞到「沒有東西可以查」。
    // 這種時候直接預設成全部校正。
    if (!state.records.map(view).some((r) => REGISTRY_BLANK_FIELDS.some((k) => !String(r[k] || '').trim()))) {
      scope.value = 'all';
    }
    refreshSummary();

    const note = (text, cls) => result.append(el('p', { className: cls || 'rule-note', textContent: text }));
    const openLink = (url) => result.append(el('p', { className: 'rule-note' }, [
      document.createTextNode('　　'),
      el('a', { href: url, target: '_blank', rel: 'noopener', textContent: '在新分頁打開這個查詢網址' }),
      el('span', { className: 'muted', textContent: `　${url.slice(0, 120)}${url.length > 120 ? '…' : ''}` }),
    ]));

    tryOne.onclick = async () => {
      result.textContent = '';
      // 拿目前範圍裡的第一筆來試，而且優先挑有統編的——沒統編只能用名稱查，
      // 查不到時分不清是「這條路不通」還是「這家剛好比對不到」，那就白試了
      const pool = scopeTargets();
      const withId = pool.filter(({ r }) => /^\d{8}$/.test(String(r.taxId || '').replace(/\D/g, '')));
      const target = (withId[0] || pool[0] || {}).r;
      if (!target) { note('名單是空的，沒有東西可以查。', 'rule-verdict is-fail'); return; }
      note(`正在查：${target.company}（${target.taxId || '無統編，改用名稱'}）…`);
      const opts = { useMirror: mirror.checked };
      const res = await window.Registry.lookupCompany({ taxId: target.taxId, name: target.company }, opts);
      result.textContent = '';
      /*
       * 原始回應一律附上，成功失敗都是。
       *
       * 欄位名稱是用候選清單猜的（開發環境連不上政府網站，沒辦法確認），猜錯的話
       * 查詢會「成功」但每一格都是空的——那是最難查的一種壞法。把原始回應攤開來，
       * 一眼就看得出是沒查到、還是查到了但欄位名字不一樣。
       */
      const showRaw = (payload) => {
        if (payload === undefined || payload === null) return;
        const box = el('details', { className: 'proxy-guide' }, [
          el('summary', { textContent: '顯示原始回應（欄位對不上時把這段給我）' }),
          el('pre', { className: 'proxy-code',
            textContent: typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2) }),
        ]);
        result.append(box);
      };

      if (!res.ok) {
        note('每個來源都失敗了。', 'rule-verdict is-fail');
        (res.attempts || []).forEach((a) => {
          note(`${a.label}：${a.reason}`);
          // 實際收到什麼比任何推測都有用，沒收到內容也要講「空白」而不是不講
          if (a.body) note(`　　實際收到：${a.body}`);
          if (a.upstream || a.url) openLink(a.upstream || a.url);
        });
        note('把上面任何一個「在新分頁打開」點開：那是你的瀏覽器直接連政府網站，不受跨網域限制。'
          + '有看到 JSON 資料就是查詢語法對了、只是代理那段有問題；看到空白就是這個統編／名稱在登記上查不到。');
        if (!res.attempts || !res.attempts.length) note(res.reason);
        /*
         * 沒填代理時要直接講。
         *
         * 代理網址存在各台裝置自己的瀏覽器裡、不會同步，所以在電腦上設定好之後
         * 換到手機還是空的。使用者看到的是一長串「每個來源都失敗」，很難聯想到
         * 「這台沒設定」——原本的提示又只在「兩個都沒開」時才出現，勾了鏡像就看不到了。
         */
        if (!window.Registry.getProxy()) {
          note('這台裝置還沒有自架代理網址。開了雲端同步的話，另一台設定好的網址下次同步就會過來；'
            + '沒開同步就要在這台再填一次。', 'rule-verdict is-fail');
        }
        if (!mirror.checked && !window.Registry.getProxy()) {
          note('也還沒勾 g0v 鏡像。兩個來源都沒有的話，只剩下必定被擋的官方那條。');
        }

        /*
         * 全部都是「空白回應」或「查無資料」時，多做一步：不帶篩選跟資料集要一筆。
         *
         * 那個症狀分不出「這個統編剛好沒資料」「篩選語法不對」「資料集編號是錯的」
         * 三件事，而這三件事的處理方式完全不同。拿掉篩選就分得出來——資料集存在
         * 的話一定給得出一筆。
         */
        // 只看真的收到回應的那些。官方那條永遠是跨網域被擋、根本沒收到東西，
        // 把它算進來的話「全部都空」這個條件永遠不會成立。
        const responded = (res.attempts || []).filter((a) => a.body || /查無資料/.test(a.reason));
        const allEmpty = responded.length
          && responded.every((a) => /空白回應|查無資料/.test(`${a.reason} ${a.body || ''}`));
        if (allEmpty) {
          note(`正在確認整條路通不通（改查一家一定存在的公司：台積電，統編 ${window.Registry.PROBE_TAXID}）…`);
          const probe = await window.Registry.probeDataset();
          if (probe.ok) {
            note(`路是通的：查台積電查得到（經由${probe.label}）。`
              + '所以剛才那家只是登記上查不到，換別家試試，或用「全部更新」跑跑看。', 'rule-verdict is-fail');
            note(`這支 API 實際的欄位名稱：${probe.keys.join('、')}`);
            showRaw(probe.row);
            note('把上面這段給我，我照真正的欄位名稱改查詢條件與對應表。');
          } else {
            note('連台積電都查不到，代表整條路不通：不是資料集編號錯、就是政府網站把代理的請求擋掉了。', 'rule-verdict is-fail');
            (probe.tried || []).forEach((t) => {
              note(`${t.label}：${t.reason}`);
              openLink(t.upstream || t.url);
            });
            note('請點開上面的網址看政府網站直接回什麼，把畫面貼給我。');
          }
        }
        return;
      }
      note(`查詢成功，走的是「${res.label}」。`, 'rule-verdict is-ok');
      // 最後採用的那條（只回一半、後來用名稱補齊）不算「不通」，不列
      (res.attempts || []).filter((a) => !(res.supplemented && /只回了部分欄位/.test(a.reason))).forEach((a) => note(`（${a.label} 不通：${a.reason.split('\n')[0]}）`));
      if (res.supplemented) {
        note(`統編查到的資料集只給了一部分欄位，資本額／負責人／地址是再用公司名稱查（${res.supplemented}）補上的。`);
      }
      if (res.partial) {
        note('查到了，但資本額、負責人、地址還是有缺：統編那個資料集只回統編、名稱、狀態、設立日期，'
          + '用名稱查也沒對到同統編的公司。若「用統編查的資料集網址」有自己填過，清空改用內建的（應用一）再試。', 'rule-verdict is-fail');
      }

      // 每一格都空的，代表欄位名稱猜錯了，這時候要講得比「成功」更清楚
      const mapped = REGISTRY_FIELDS.filter(([key]) => res.data[key]).length;
      if (!mapped) {
        note('連上了，但沒有一個欄位對得上——回應的欄位名稱跟預期的不一樣。'
          + '請把下面的原始回應給我，我改對應表。', 'rule-verdict is-fail');
      }
      const dl = el('dl');
      REGISTRY_FIELDS.forEach(([key, label]) => {
        dl.append(el('dt', { textContent: label }),
          el('dd', { textContent: `名單：${listValue(key, target) || '（空）'}　→　登記：${registryValue(key, res.data) || '（查無）'}` }));
      });
      if (res.data.status) dl.append(el('dt', { textContent: '營業狀態' }), el('dd', { textContent: res.data.status }));
      result.append(dl);
      if (res.data.unmappedKeys && res.data.unmappedKeys.length) {
        note(`回應裡還有這些沒對應到的欄位，可能有用：${res.data.unmappedKeys.join('、')}`);
      }
      showRaw(res.raw);
      runAll.disabled = mapped === 0;
    };

    stop.onclick = () => { registryJob.cancelled = true; stop.textContent = '停止中…'; renderRegistryBar(); };

    runAll.onclick = async () => {
      const blanksOnly = scope.value === 'blank';
      const all = scopeTargets();
      if (!all.length) {
        toast(blanksOnly ? '名單裡沒有欄位空白的客戶。' : '名單是空的。');
        return;
      }
      if (registryJob.running) { toast('已經在更新了，進度在畫面下方'); return; }
      // 上次查到一半：接著查剩下的（勾「從頭重查」才全部重來）
      const round = fresh.checked ? null : openRound();
      const left = round ? roundLeft(all, round).length : all.length;
      const resume = round && left && left < all.length;
      if (!await askConfirm(`${resume ? `上次查到一半，前面 ${all.length - left} 筆已經查過，這次接著查剩下的 ${left} 筆。\n\n` : `要查 ${all.length} 筆嗎？\n\n`}`
        + '會在背景一筆一筆送出（每筆間隔 0.3 秒，避免對政府網站造成負擔），'
        + '這個視窗會自動收起來，你可以繼續打電話；進度在畫面下方，隨時可以按停止。\n\n'
        + '查到跟登記不一致的欄位（統編、資本總額、實收資本額、負責人、登記地址、成立時間、最近異動日期）會直接更新，'
        + '記成「已修改」，每一筆都可以在詳細頁還原。')) return;
      $('#editor').hidden = true;
      toast('已在背景開始更新，可以繼續用名單');
      runRegistryJob({ targets: all, useMirror: mirror.checked, fresh: fresh.checked })
        .then((res) => { if (res) renderRegistryRunResult(result); })
        .catch((err) => { console.error('商工登記更新失敗', err); toast('商工登記更新失敗，請看主控台訊息'); });
    };

    // 設定視窗重新打開時，把正在跑的進度或上一次的結果接回來
    renderRegistryRunResult(result);
    if (registryJob.running) { tryOne.disabled = true; runAll.disabled = true; stop.hidden = false; }

    $('#editor').hidden = false;
  }

  function openPasteImport() {
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: '貼上新增客戶' }));
    host.append(el('p', { className: 'muted',
      textContent: '從 Excel 或 Google 試算表選取整列複製，貼在下面即可，一次多列也可以。'
        + '沒有標題列的話會依名單的標準欄位順序判讀，並自動檢查內容有沒有放錯欄位。' }));

    const box = el('textarea', {
      className: 'paste-box', rows: 6,
      placeholder: '公司名稱\t統編\t分級\t成立\t資本額\t電話\t負責人\t…（直接貼上即可）',
    });
    host.append(box);

    const preview = el('div', { className: 'rule-result' });
    const save = el('button', { className: 'btn btn-primary', type: 'button', textContent: '新增到名單' });
    save.disabled = true;
    host.append(el('div', { className: 'card-actions' }, [save]));
    host.append(preview);

    let parsed = null;
    const SOURCE = '手動新增';

    function run() {
      const text = box.value;
      preview.textContent = '';
      parsed = null;
      save.disabled = true;
      if (!text.trim()) return;

      try {
        parsed = window.Normalize.parsePasted(text, SOURCE);
      } catch (err) {
        preview.append(el('p', { className: 'rule-verdict is-fail', textContent: `解析失敗：${err.message}` }));
        return;
      }
      if (!parsed.records.length) {
        preview.append(el('p', { className: 'rule-verdict is-fail',
          textContent: '讀不出任何客戶。請確認有複製到整列，且至少包含公司名稱或電話。' }));
        return;
      }

      const existing = new Set(state.records.map((r) => r.id));
      const updating = parsed.records.filter((r) => existing.has(r.id)).length;
      preview.append(el('p', { className: 'rule-verdict is-ok',
        textContent: `讀到 ${parsed.records.length} 筆`
          + `${updating ? `（其中 ${updating} 筆已存在，將更新）` : ''}`
          + `，分隔符號：${parsed.delimiter === '\t' ? 'Tab（試算表）' : '逗號'}`
          + `${parsed.synthesized ? '，未偵測到標題列，已依標準欄位順序判讀' : ''}` }));
      if (parsed.shift) {
        preview.append(el('p', { className: 'rule-note', textContent: `※ 偵測到欄位整體平移 ${parsed.shift > 0 ? '+' : ''}${parsed.shift} 格，已自動校正。` }));
      }
      if (parsed.repaired) {
        preview.append(el('p', { className: 'rule-note', textContent: `※ 有 ${parsed.repaired} 筆的部分欄位內容對不上欄位名稱，已依內容重新歸位。` }));
      }

      parsed.records.slice(0, 5).forEach((r) => {
        const dl = el('dl');
        [['公司名稱', r.company], ['統編', r.taxId], ['分級', r.grade],
          ['資本額', r.capital], ['電話', r.phoneRaw.replace(/\n/g, ' / ')],
          ['負責人', r.owner], ['產業別', r.industry],
          ['下次聯絡', r.nextDate || ''], ['地址', r.address],
          ['訪談紀錄', r.timeline.length ? `${r.timeline.length} 則` : ''],
        ].forEach(([k, v]) => {
          if (!v) return;
          dl.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
        });
        preview.append(el('div', { className: 'import-preview' }, [dl]));
      });
      if (parsed.records.length > 5) {
        preview.append(el('p', { className: 'muted', textContent: `…另外還有 ${parsed.records.length - 5} 筆` }));
      }
      save.disabled = false;
    }

    save.onclick = async () => {
      if (!parsed || !parsed.records.length) return;
      const importedAt = Date.now();
      parsed.records.forEach((r) => { r.importedAt = importedAt; });
      /*
       * 已經在名單裡的同一家公司先濾掉（比統編，沒統編比公司名）。
       *
       * 貼一整批進來時最容易重複——整批裡也可能自己重複，所以一邊過濾一邊記下來。
       * 同 id 的不算重複：那是同一張卡片的更新，不是多開一筆。
       */
      const gone = await dropDeletedCompanies(parsed.records);
      if (!gone.keep.length) {
        toast(`這 ${gone.dropped.length} 筆都是你先前刪掉的公司，沒有新增`);
        return;
      }
      const keep = [];
      const skipped = [];
      gone.keep.forEach((r) => {
        const twin = state.records.find((x) => x.id !== r.id && sameCompany(x, r))
          || keep.find((x) => x.id !== r.id && sameCompany(x, r));
        if (twin) skipped.push(`${r.company}（已在${twin.source || '名單'}）`);
        else keep.push(r);
      });
      if (!keep.length) {
        toast(`這 ${gone.keep.length} 筆都已經在名單裡了，沒有新增`);
        return;
      }
      const existing = new Set(state.records.map((r) => r.id));
      const added = keep.filter((r) => !existing.has(r.id)).length;
      await window.Store.saveRecords(keep);   // 累加，不刪既有的「手動新增」
      await reload();
      closeOverlays();
      render();
      if (keep.length === 1) openDetail(keep[0].id);
      toast(`已新增 ${added} 筆${keep.length - added ? `、更新 ${keep.length - added} 筆` : ''}`
        + (skipped.length ? `，略過 ${skipped.length} 筆已經在名單裡的（${skipped.slice(0, 3).join('、')}${skipped.length > 3 ? '…' : ''}）` : '')
        + droppedNote(gone.dropped));
      scheduleSync();
      checkNewRecords(keep.map((r) => r.id));
    };

    box.oninput = run;
    box.onpaste = () => setTimeout(run, 0);
    $('#editor').hidden = false;
    setTimeout(() => box.focus(), 50);
  }

  /* ---------------- 匯入 ---------------- */

  function logLine(text, cls) {
    const node = el('div', { className: cls || '', textContent: text });
    $('#importLog').prepend(node);
    return node;
  }

  /** 匯入後秀前幾筆的欄位對照，讓使用者當場看得出有沒有跑錯格。 */
  function showPreview(filename, records) {
    const box = el('div', { className: 'import-preview' });
    box.append(el('h3', { textContent: `${filename.replace(/\.(pdf|csv)$/i, '')}　欄位檢查（前 ${Math.min(3, records.length)} 筆）` }));
    records.slice(0, 3).forEach((r) => {
      const dl = el('dl');
      const rows = [
        ['公司名稱', r.company + (r.aliases.length ? `（另有 ${r.aliases.join('、')}）` : '')],
        ['統編', r.taxId], ['分級', r.grade], ['成立時間', r.founded],
        ['資本額', r.capital], ['電話', r.phoneRaw.replace(/\n/g, ' / ')],
        ['負責人', r.owner], ['KEYMAN', r.keyman], ['產業別', r.industry],
        ['下次聯絡', r.nextDate || ''], ['最近聯絡', r.lastDate || ''],
        ['地址', r.address],
        ['訪談內容', (r.notesRaw || '').replace(/\n/g, ' ').slice(0, 60) + ((r.notesRaw || '').length > 60 ? '…' : '')],
      ];
      rows.forEach(([k, v]) => {
        dl.append(el('dt', { textContent: k }), el('dd', {
          textContent: v || '（空白）',
          className: v ? '' : 'is-blank',
        }));
      });
      box.append(dl);
    });
    box.append(el('p', { className: 'muted', textContent: '對照一下內容有沒有放錯欄位。有錯的話把這段截圖給我，我再調整。' }));
    $('#importLog').prepend(box);
  }

  /*
   * 匯入時遇到已經在名單裡的公司要怎麼辦。
   *
   * 客戶的 id 是「檔名＋公司名＋統編」算出來的，所以同一家公司出現在不同檔案裡，
   * 會變成兩張各自獨立的卡片。名單越匯越多，同一家公司就散在好幾處，
   * 打過的紀錄在這張、新的資料在那張。
   *
   * 比對優先用統一編號：那是唯一且不會有寫法差異的。沒有統編才退回公司名稱，
   * 並且把「台／臺」正規化——登記一律用「臺」，但名單上兩種都有。
   */
  const taxKey = (r) => {
    const taxId = String(r.taxId || '').replace(/\D/g, '');
    return taxId.length === 8 ? `tax:${taxId}` : '';
  };
  const nameKey = (r) => {
    const name = String(r.company || '').replace(/\s+/g, '').replace(/台/g, '臺');
    return name ? `name:${name}` : '';
  };
  const dedupeKey = (r) => taxKey(r) || nameKey(r);

  /**
   * 找出這批要匯入的資料裡，有哪些公司已經在名單上。
   * 同一份來源檔的舊資料不算——那些本來就會被整份換掉。
   */
  function findImportDuplicates(incoming, sourceName) {
    // 每筆同時用統編與名稱建索引：新資料沒統編、名單上那筆有，也要靠名稱對得起來
    const index = new Map();
    state.records.forEach((rec) => {
      if (rec.source === sourceName) return;
      [taxKey(rec), nameKey(rec)].forEach((key) => { if (key && !index.has(key)) index.set(key, rec); });
    });
    const hits = [];
    incoming.forEach((r) => {
      const byTax = taxKey(r) ? index.get(taxKey(r)) : null;
      const byName = !byTax && nameKey(r) ? index.get(nameKey(r)) : null;
      // 兩邊都有統編而且不一樣，就是兩家不同的公司，只是名字撞了（商號常見），不算重複
      const old = byTax || (byName && !(taxKey(r) && taxKey(byName)) ? byName : null);
      if (old) hits.push({ incoming: r, old, byTaxId: !!byTax });
    });
    return hits;
  }

  /*
   * 讀 Excel，回傳跟 CSV 一樣的「列陣列」，後面共用同一條解析流程。
   *
   * 只讀第一個工作表——公司匯出的名單只有一張。日期格用 cellDates 讓 SheetJS
   * 直接給 Date 物件再自己轉成 YYYY/MM/DD：不這樣做的話拿到的是 Excel 內部的
   * 序號（45914 之類）或跟著電腦語系走的字串，兩種都會讓日期解析失敗。
   */
  async function readXlsx(file) {
    if (!window.XLSX) throw new Error('Excel 解析元件沒有載入');
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const raw = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });
    const pad = (n) => String(n).padStart(2, '0');
    return raw.map((row) => row.map((v) => {
      if (v instanceof Date) return `${v.getFullYear()}/${pad(v.getMonth() + 1)}/${pad(v.getDate())}`;
      return v == null ? '' : String(v);
    }));
  }

  /* ------------------------------------------------------------------
   * 104 截圖 → 名單
   *
   * 使用者在 104 看到正在徵才的公司會截圖存起來。把截圖丟進匯入區：
   *   1. Ocr.recognize 在本機辨識（tesseract.js，截圖不上傳）。
   *   2. Ocr.parse104 挑出公司名稱、資本額、員工數、地址、聯絡人、電話。
   *   3. 預覽視窗讓使用者改辨識錯的字，按「查商工登記」補統編、負責人、
   *      登記資本額、成立年、登記地址（走 registry.js，同時試官方、代理與 g0v 鏡像）。
   *   4. 加入名單。電話只用公司頁上的，「暫不提供」就留白，不拿職缺頁的湊。
   * ------------------------------------------------------------------ */
  async function importScreenshots(files) {
    if (!window.Ocr || !window.Tesseract) { logLine('❌ 截圖辨識元件沒有載入，請重新整理頁面再試', 'err'); return; }
    const items = [];
    const line = logLine(`⏳ 辨識截圖 0 / ${files.length} …`);
    const setLine = (text) => { if (line) line.textContent = text; };
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setLine(`⏳ 辨識截圖 ${i + 1} / ${files.length}：${file.name} …`);
      try {
        const text = await window.Ocr.recognize(file, (m) => {
          if (m && m.status === 'loading language traineddata' && m.progress < 1) setLine(`⏳ 第一次使用要先載入辨識模型（約 6 MB）… ${Math.round(m.progress * 100)}%`);
          else if (m && m.status === 'recognizing text') setLine(`⏳ 辨識截圖 ${i + 1} / ${files.length}：${file.name} … ${Math.round(m.progress * 100)}%`);
        });
        const parsed = window.Ocr.parse104(text);
        parsed.file = file.name;
        parsed.text = text;
        items.push(parsed);
      } catch (err) {
        console.error(err);
        items.push({ kind: 'error', file: file.name, error: err && err.message ? err.message : '辨識失敗' });
      }
    }
    const companies = [];
    const skipped = [];
    items.forEach((p) => {
      if (p.kind !== 'company') { skipped.push(p); return; }
      // 同一家公司截了好幾張（公司頁＋職缺頁）就併成一筆，資料多的那張優先
      const key = p.company.replace(/\s/g, '');
      const seen = companies.find((c) => c.company.replace(/\s/g, '') === key);
      if (!seen) companies.push(p);
      else if (!seen.capital && p.capital) Object.assign(seen, p);
    });
    setLine(`✅ 截圖辨識完成：${companies.length} 家公司`
      + `${skipped.length ? `，${skipped.length} 張不是公司頁或讀不出來（${skipped.map((x) => x.file).join('、')}）` : ''}`);
    if (!companies.length) { logLine('沒有辨識出任何公司頁。請確認截的是 104 的「公司簡介」頁，而不是職缺頁。', 'err'); return; }
    open104Preview(companies);
  }

  /** 商工登記查回來的候選裡挑名稱最像的：台／臺互通，去空白。 */
  function pickRegistryMatch(res, company) {
    const norm = (v) => String(v || '').replace(/\s/g, '').replace(/台/g, '臺');
    const want = norm(company);
    const list = (res && res.candidates) || [];
    return list.find((c) => c && norm(c.name) === want) || list.find((c) => c && norm(c.name).includes(want)) || (res && res.data) || null;
  }

  function open104Preview(companies) {
    const host = $('#editorBody');
    host.textContent = '';
    host.append(el('h2', { textContent: `104 截圖：${companies.length} 家公司` }));
    host.append(el('p', { className: 'muted',
      textContent: '下面是截圖辨識出來的內容，可以直接修改。按「查商工登記」會用公司名稱查統編、負責人、登記資本額、成立時間與登記地址，查到的會蓋過截圖的值；沒查到就照截圖的加入，之後再補。' }));

    const FIELDS = [
      ['company', '公司名稱'], ['taxId', '統一編號'], ['owner', '負責人'], ['capital', '資本額（仟元）'],
      ['founded', '成立時間'], ['phone', '電話'], ['contact', '聯絡人'], ['industry', '產業別'],
      ['addressActual', '實際地址（104）'], ['address', '登記地址（商工登記）'],
    ];
    const rows = companies.map((p) => ({
      p,
      values: {
        company: p.company, taxId: '', owner: '', capital: p.capital, founded: p.founded,
        phone: p.phone, contact: p.contact, industry: p.desc || p.industry, addressActual: p.address, address: p.address,
      },
      registry: null, inputs: {}, status: null,
    }));

    const list = el('div');
    rows.forEach((row) => {
      const card = el('div', { className: 'import-preview shot-row' });
      const grid = el('div', { className: 'shot-grid' });
      FIELDS.forEach(([key, label]) => {
        const input = /address/.test(key) ? el('textarea', { rows: 2, value: row.values[key] || '' })
          : el('input', { type: 'text', value: row.values[key] || '' });
        input.dataset.field = key;
        row.inputs[key] = input;
        grid.append(el('label', { className: 'rule-field' }, [el('span', { textContent: label }), input]));
      });
      row.status = el('p', { className: 'rule-note', textContent: p104Status(row) });
      const look = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '查商工登記' });
      look.onclick = () => lookupRow(row, look);
      card.append(el('div', { className: 'group-head' }, [el('strong', { textContent: row.p.file }), look]), grid, row.status);
      list.append(card);
    });

    function p104Status(row) {
      const bits = [];
      if (row.p.employees) bits.push(`104：員工 ${row.p.employees} 人`);
      if (row.p.jobs) bits.push(`招募中 ${row.p.jobs} 個職缺`);
      bits.push(row.p.phone ? `公司頁電話 ${row.p.phone}` : '公司頁電話「暫不提供」，電話留白');
      return bits.join('　');
    }

    async function lookupRow(row, btn) {
      const name = row.inputs.company.value.trim();
      if (!name) { row.status.textContent = '沒有公司名稱，無法查商工登記。'; return; }
      btn.disabled = true;
      row.status.textContent = `查詢中：${name} …`;
      try {
        const res = await window.Registry.lookupByName(name, { useMirror: true });
        if (!res.ok) {
          row.registry = null;
          row.status.textContent = `商工登記查不到：${res.reason || '沒有回應'}。將照截圖的內容加入，統編等欄位可以之後再補。`;
          row.status.className = 'rule-verdict is-fail';
          return;
        }
        const hit = pickRegistryMatch(res, name);
        row.registry = hit;
        const set = (key, v) => { if (v) row.inputs[key].value = v; };
        set('taxId', hit.taxId);
        set('owner', hit.owner);
        set('capital', hit.capital);
        set('founded', registryValue('founded', hit));
        set('address', hit.address);
        if (hit.name && hit.name.replace(/\s/g, '') !== name.replace(/\s/g, '')) set('company', hit.name);
        row.status.textContent = `已依商工登記（${res.label}）填入：統編 ${hit.taxId || '—'}、負責人 ${hit.owner || '—'}、資本額 ${hit.capital ? kComma(hit.capital) : '—'} 仟元、成立 ${hit.founded || '—'}。`;
        row.status.className = 'rule-verdict is-ok';
      } catch (err) {
        row.status.textContent = `查詢失敗：${err && err.message ? err.message : err}`;
        row.status.className = 'rule-verdict is-fail';
      } finally {
        btn.disabled = false;
      }
    }

    const lookupAll = el('button', { className: 'btn', type: 'button', textContent: '全部查商工登記' });
    const add = el('button', { className: 'btn btn-primary', type: 'button', textContent: '加入名單' });
    const cancel = el('button', { className: 'btn', type: 'button', textContent: '取消' });
    const progress = el('p', { className: 'muted' });
    lookupAll.onclick = async () => {
      lookupAll.disabled = true;
      const buttons = [...list.querySelectorAll('button')];
      for (let i = 0; i < rows.length; i++) {
        progress.textContent = `查詢中 ${i + 1} / ${rows.length}`;
        await lookupRow(rows[i], buttons[i]);
      }
      progress.textContent = '';
      lookupAll.disabled = false;
    };
    cancel.onclick = () => { $('#editor').hidden = true; };
    add.onclick = async () => {
      const source = `104截圖-${todayISO().replace(/-/g, '')}`;
      const today = todayISO();
      const records = rows.map((row) => {
        const v = {};
        FIELDS.forEach(([key]) => { v[key] = row.inputs[key].value.trim(); });
        const notes = window.Ocr.describe({ ...row.p, phone: v.phone })
          + (row.registry ? '' : '※統編、負責人待查商工登記。');
        const record = {
          id: window.Normalize.makeId(source, v.company, v.taxId), source,
          company: v.company, aliases: [], taxId: v.taxId.replace(/\D/g, ''),
          grade: '', founded: v.founded, capital: v.capital,
          phoneRaw: v.phone, phones: window.Normalize.extractPhones(v.phone),
          owner: v.owner, keyman: v.contact, industry: v.industry,
          nextDate: null, lastDate: null, addedDate: today, country: '台灣',
          address: v.address, addressActual: v.addressActual || v.address, notesRaw: notes, importedAt: Date.now(),
        };
        Object.assign(record, window.Normalize.parseAddressAny(v.addressActual, v.address));
        record.timeline = window.Normalize.parseNotes(notes);
        record.outcome = window.Normalize.guessOutcome(notes);
        return record;
      }).filter((r) => r.company);
      if (!records.length) { toast('沒有可加入的公司（公司名稱是空的）'); return; }

      const gone = await dropDeletedCompanies(records);
      if (!gone.keep.length) {
        toast(`這 ${gone.dropped.length} 筆都是你先前刪掉的公司，沒有新增`);
        return;
      }
      let toSave = gone.keep;
      // 來源名稱傳空字串：跟名單上「所有」公司比對，包括之前同一天截圖加進來的
      const hits = findImportDuplicates(gone.keep, '');
      // 重複的一律不匯入（使用者的規矩），只講一聲
      if (hits.length) {
        toSave = gone.keep.filter((r) => !hits.some((h) => h.incoming === r));
        toast(`${hits.length} 家已經在名單上，略過：${hits.slice(0, 3).map((h) => h.incoming.company).join('、')}${hits.length > 3 ? '…' : ''}`);
      }
      await window.Store.saveRecords(toSave);
      await reload();
      $('#editor').hidden = true;
      closeOverlays();
      render();
      toast(`已加入 ${toSave.length} 家公司${droppedNote(gone.dropped)}`);
      if (toSave.length === 1) openDetail(toSave[0].id);
      scheduleSync();
      checkNewRecords(toSave.map((r) => r.id));
    };

    host.append(el('div', { className: 'card-actions' }, [lookupAll, add, cancel]), progress, list);
    $('#editor').hidden = false;
  }

  async function importFiles(files) {
    const out = await importFilesInner(files);
    if (!BACKEND_RUN) parentHintAfterImport();   // 版本 565：不等它，查到了再重畫
    return out;
  }
  async function importFilesInner(files) {
    const isImage = (f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|heic)$/i.test(f.name);
    const shots = [...files].filter(isImage);
    const wanted = [...files].filter((f) => !isImage(f) && (/\.(pdf|csv|xlsx|xls)$/i.test(f.name)
      || f.type === 'application/pdf' || f.type === 'text/csv'));
    if (!wanted.length && !shots.length) { logLine('沒有偵測到 PDF、CSV、Excel 或截圖檔案', 'err'); return; }
    if (shots.length) await importScreenshots(shots);

    for (const file of wanted) {
      const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv';
      const isXlsx = /\.xlsx?$/i.test(file.name);
      logLine(`⏳ 解析 ${file.name} …`);
      try {
        let rows;
        let pages = 1;
        let pageStarts = [0];
        let mode = 'csv';
        if (isXlsx) {
          rows = await readXlsx(file);
        } else if (isCsv) {
          rows = window.Normalize.parseCsv(await file.text());
          /*
           * 經濟部的登記清冊一次四千多筆，但真正要打的只有一小撮。
           * 整份匯進來只會把名單淹掉，所以先問條件再匯。
           */
        }
        if ((isCsv || isXlsx) && window.Normalize.isGovRegistry(rows)) {
          const picked = await askGovFilter(file.name, rows);
          if (!picked) { logLine(`已取消 ${file.name}`); continue; }
          rows = picked;
        }
        if (!isCsv && !isXlsx) {
          const buffer = await file.arrayBuffer();
          const parsed = await window.PdfTable.parsePdf(buffer, (done, total) => {
            $('#importLog').firstChild.textContent = `⏳ 解析 ${file.name} … 第 ${done}/${total} 頁`;
          });
          ({ rows, pages, pageStarts, mode } = parsed);
        }
        /*
         * 資本額單位。公司匯出的 xlsx 是「元」，名單慣例是「仟元」，差一千倍。
         * 只在看起來像元的時候問，看起來已經是仟元就不打擾。
         */
        {
          const found = window.Normalize.detectHeader(rows);
          if (found && window.Normalize.capitalLooksLikeYuan(rows, found.map)) {
            const sample = String((rows[found.index + 1] || [])[found.map.capital] || '');
            const yes = await askConfirm(`${file.name} 的資本額看起來是「元」（例如 ${sample}），`
              + '但名單用的是「仟元」。\n\n要換算成仟元再匯入嗎？\n（選取消 = 照原值匯入）');
            if (yes) {
              const n = window.Normalize.convertCapitalToThousands(rows, found.map);
              logLine(`資本額已由元換算成仟元（${n} 筆）`);
            }
          }
        }
        const { records, header, skipped, shift, repaired } =
          window.Normalize.toRecords(rows, file.name, { pageStarts });
        if (!header) {
          logLine(`⚠️ ${file.name}：找不到「公司名稱／電話」等欄位標題，請確認這是名單表格。`, 'err');
          continue;
        }
        if (!records.length) {
          logLine(`⚠️ ${file.name}：讀到表頭但沒有資料列。`, 'err');
          continue;
        }
        const importedAt = Date.now();
        records.forEach((r) => { r.importedAt = importedAt; });

        /*
         * 先剔除以前自己刪掉的公司，再去比對重複。
         * 順序反過來的話會拿已經確定不要的那幾家去問「要覆蓋還是略過」，
         * 等於為了不存在的東西打斷使用者。
         */
        const gone = await dropDeletedCompanies(records);
        const dropped = gone.dropped;
        // 先複製再清空：沒有任何墓碑時 gone.keep 就是 records 本人，
        // 直接 records.length = 0 會連要留的那份一起清掉
        const kept = gone.keep.slice();
        records.length = 0;
        records.push(...kept);
        if (!records.length) {
          logLine(`${file.name}：${dropped.length} 筆都是你先前刪掉的公司，沒有匯入。`);
          continue;
        }

        /*
         * 重複處理要在刪掉同名來源之前比對：比對的對象是「現在名單上的其他來源」，
         * 順序反過來的話會把剛刪掉的也算進去。
         */
        let toSave = records;
        let dupNote = droppedNote(dropped);
        const hits = findImportDuplicates(records, file.name);
        /*
         * 重複的一律不匯入。
         *
         * 曾經跳出對話框問要覆蓋、兩邊留、還是略過；使用者說「只要是重複的名單就不要匯入」，
         * 那就不問了。名單上那筆（打過的紀錄、找來的電話、改過的欄位）原封不動，新檔案裡
         * 同一家公司的那一列丟掉。要更新既有的一份名單，用同一個檔名重匯（同名重匯＝更新）。
         */
        if (hits.length) {
          const byIncoming = new Set(hits.map((h) => h.incoming));
          toSave = records.filter((r) => !byIncoming.has(r));
          const byTax = hits.filter((h) => h.byTaxId).length;
          dupNote += `，略過 ${hits.length} 筆已在名單上的公司（${byTax} 筆靠統編、${hits.length - byTax} 筆靠名稱比對）`;
        }

        /*
         * 同名重匯＝更新，但不悄悄弄丟東西（版本 632；使用者 2026/12/24「照你說的做」）：
         *   - 同一家公司在新檔裡改了統編或名稱：id 是用檔名＋公司名＋統編算的，會變成另一個 id，以前舊的那筆被刪、
         *     通話紀錄與下次聯絡日掛在沒人認領的舊 id 上，等於不見。現在在同一份名單裡用統編、再用公司名對回舊的那筆，沿用舊 id。
         *   - 舊檔有、新檔沒有的公司：有通話紀錄的留著不動（要刪自己刪）；沒有紀錄的照舊拿掉，並留刪除記號，
         *     以前沒留記號，下一次同步會從別台原封不動跑回來。
         */
        const oldOnes = (await window.Store.allRecords()).filter((r) => r.source === file.name);
        let relinked = 0; let keptTrail = 0; let removed = 0;
        if (oldOnes.length) {
          const tax8 = (r) => { const t = String((r && r.taxId) || '').replace(/\D/g, ''); return t.length === 8 ? t : ''; };
          const nameKey = (r) => String((r && r.company) || '').replace(/\s/g, '');
          const newIds = new Set(toSave.map((r) => r.id));
          const spare = oldOnes.filter((o) => !newIds.has(o.id));
          const byTax = new Map(); const byName = new Map();
          spare.forEach((o) => { const t = tax8(o); if (t && !byTax.has(t)) byTax.set(t, o); const n = nameKey(o); if (n && !byName.has(n)) byName.set(n, o); });
          const used = new Set(); const oldIds = new Set(oldOnes.map((o) => o.id));
          const newTaxes = new Set(toSave.map(tax8).filter(Boolean));
          toSave.forEach((r) => {
            if (oldIds.has(r.id)) return;
            const t = tax8(r);
            let o = t ? byTax.get(t) : null;
            if (!o) { const c = byName.get(nameKey(r)); if (c && !(tax8(c) && tax8(c) !== t && newTaxes.has(tax8(c)))) o = c; }   // 名稱一樣、統編不同：舊統編在新檔裡另有其人才當成兩家，不然就是同一家改了統編
            if (!o || used.has(o.id)) return;
            used.add(o.id); r.id = o.id; relinked += 1;
          });
          const rest = spare.filter((o) => !used.has(o.id));
          const hasTrail = new Set(state.logs.map((l) => l.recordId));
          const keep = rest.filter((o) => hasTrail.has(o.id));
          const drop = rest.filter((o) => !hasTrail.has(o.id));
          keptTrail = keep.length; removed = drop.length;
          const keepIds = new Set(keep.map((o) => o.id));
          await window.Store.deleteRecordsById(oldOnes.filter((o) => !keepIds.has(o.id)).map((o) => o.id));
          if (drop.length) await window.Store.addTombstones('records', drop.map((o) => o.id));
        }
        await window.Store.saveRecords(toSave);
        if (relinked) dupNote += `，${relinked} 筆改了統編或名稱的接回原本的紀錄`;
        if (keptTrail) dupNote += `，舊檔有、這次沒有的 ${keptTrail} 家有通話紀錄，留著沒動`;
        if (removed) dupNote += `，舊檔有、這次沒有又沒打過的 ${removed} 家已拿掉`;
        logLine(
          `✅ ${file.name}：${isXlsx ? 'Excel' : isCsv ? 'CSV' : `${pages} 頁`} → ${records.length} 筆客戶`
          + `${dupNote}`
          + `${skipped ? `（略過 ${skipped} 個空列）` : ''}`
          + `${mode === 'heuristic' ? '（此檔沒有表格框線，欄位為推測結果）' : ''}`,
          'ok'
        );
        if (shift) logLine(`🔧 偵測到整份表格欄位平移 ${shift > 0 ? '+' : ''}${shift} 格，已自動校正。`);
        if (repaired) logLine(`🔧 有 ${repaired} 筆的部分欄位內容對不上欄位標題，已依內容重新歸位。`);
        showPreview(file.name, records);
      } catch (err) {
        console.error(err);
        logLine(`❌ ${file.name}：${err && err.message ? err.message : '解析失敗'}`, 'err');
      }
    }
    await reload();
    render();
    scheduleSync();
  }

  /* ---------------- 匯出 ---------------- */

  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /*
   * 匯出 Excel，做成使用者名單母檔的樣子：
   *   - 15 欄、欄名一模一樣（含「地址(至少填到行政區/路名)」「名單新增日期(必填)」），
   *     改完可以直接再拖回網站。
   *   - 表頭黃底粗體置中、全部細框線、自動換行、垂直置中；訪談內容與地址靠左。
   *   - 日期欄 yyyy/m/d；訪談內容裡的日期用民國年（母檔的寫法），網站上記的通話
   *     寫成「115/09/17 [結果] 內容」放最前面、新的在上。資本額仟元。
   *   - 列高依訪談內容行數估算：Excel 開檔不會自動調整程式產生的列高，不設的話
   *     長篇訪談只看得到第一行。
   */
  const EXPORT_HEAD = ['公司名稱', '統編', '分級', '成立時間', '資本額', '電話', '負責人', 'KEYMAN', '產業別',
    '下次聯絡日', '最近聯絡日', '訪談內容', '地址(至少填到行政區/路名)', '名單新增日期(必填)', '國家', '實際地址'];
  const EXPORT_WIDTHS = [22, 10, 5, 11, 9, 18, 8, 12, 14, 11, 11, 44, 30, 13, 6, 30];
  const EXPORT_LEFT = new Set([11, 12, 15]);   // 訪談內容、地址靠左，其餘置中

  const rocSlash = (iso) => { const [y, m, d] = String(iso).split('-'); return `${+y - 1911}/${m}/${d}`; };
  const ymdShort = (iso) => { const [y, m, d] = String(iso).split('-'); return `${y}/${+m}/${+d}`; };

  /** 把檔名裡不能用的字換掉，不然某些系統存不了檔（公司名常有括號、斜線）。 */
  const safeFileName = (name) => String(name || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim();

  /*
   * views 不給就是整份名單；給了就只匯那幾筆。
   * 單筆匯出走的是同一個函式，所以格式（欄位、樣式、民國年、列高）跟整份的一模一樣——
   * 不另外寫一份，免得兩邊哪天走鐘。
   */
  function exportXlsx(views, filename) {
    if (!window.XLSX || !window.XlsxStyle) { toast('Excel 元件沒有載入，請重新整理頁面再試'); return; }
    const list = views || allViews();
    if (!list.length) { toast('沒有可以匯出的客戶'); return; }
    const rows = [EXPORT_HEAD];
    list.forEach((r) => {
      /*
       * 訪談內容要跟畫面一致：同老闆的公司訪談互通，時間軸上看得到的是整組合起來的。
       *
       * 原本只收這一筆自己的紀錄，結果像「星光實業」這種自己沒記過、訪談都記在同組
       * 「星辰實業」上的公司，匯出來訪談內容整格是空的——使用者看到的畫面明明有。
       * 借來的那幾則標上是哪一家的：一來知道那通電話是打給誰，二來這個檔案可以再拖回
       * 網站，不標的話別家的紀錄會變成這家自己的。
       */
      const bundle = notesBundle(r);
      const lines = bundle.logs
        .map((l) => `${l.date ? rocSlash(l.date) : ''}${l.createdAt ? ` ${timeLabel(l.createdAt)}` : ''}`
          + ` [${isNoteLog(l) ? '備註' : window.Normalize.outcomeLabel(l.outcome)}]${l.company ? `（${l.company}）` : ''} ${l.text}`.replace(/\s+$/, ''))
        .filter((line) => line.replace(/^[\d/:\s]*\[[^\]]*\]\s*/, '').trim());
      const peerNotes = bundle.peers
        .map((id) => state.records.find((x) => x.id === id))
        .filter((x) => x && x.notesRaw)
        .map((x) => `（${x.company}）${x.notesRaw}`);
      const notes = [...lines, r.notesRaw || '', ...peerNotes].filter(Boolean).join('\n');
      /*
       * 電話同理：自己沒號碼時畫面上顯示的是同組借來的那支，匯出也要帶，
       * 並標明是哪一家的——業務照著打過去才不會講錯公司名。
       */
      const phone = r.phoneRaw
        || (r.phones && r.phones.length
          ? `${r.phones.map((p) => p.display).filter(Boolean).join('\n')}${r.phonesFrom ? `（${r.phonesFrom}）` : ''}`
          : '');
      rows.push([r.company, r.taxId, r.grade, r.founded, r.capital, phone, r.owner, r.keyman, r.industry,
        r.nextDate ? ymdShort(r.nextDate) : '', r.lastDate ? ymdShort(r.lastDate) : '', notes,
        r.addressRegistered, r.addedDate ? ymdShort(r.addedDate) : '', r.country || '台灣',
        r.addressActual === r.addressRegistered ? '' : r.addressActual]);
    });
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    const range = window.XLSX.utils.decode_range(ws['!ref']);
    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = 0; C < EXPORT_HEAD.length; C++) {
        const addr = window.XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };   // 空格也要有格子，才畫得出框線
      }
    }
    ws['!cols'] = EXPORT_WIDTHS.map((w) => ({ wch: w }));
    // 列高：看每格會折成幾行（訪談內容 44 字寬、地址 30 字寬），一行約 12pt
    ws['!rows'] = rows.map((row, i) => {
      if (i === 0) return { hpt: 30 };
      const lines = Math.max(1, ...row.map((v, c) => String(v == null ? '' : v).split('\n')
        .reduce((n, line) => n + Math.max(1, Math.ceil(line.length / (EXPORT_WIDTHS[c] * 0.9))), 0)));
      return { hpt: Math.min(400, 6 + lines * 12) };
    });
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, '名單');
    const out = window.XlsxStyle.write(wb, EXPORT_LEFT);   // 黃底表頭、框線、自動換行在 xlsx-style.js
    download(filename || `電話推廣名單_${todayISO()}.xlsx`, out,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  /*
   * 單筆匯出。
   *
   * 要把一家客戶的資料交出去（給主管、給徵信、貼進別的表）時，整份名單匯出來再自己
   * 刪剩一列很花時間，而且容易連別家客戶的資料一起送出去。
   * 格式沿用整份匯出那一套，所以拿到的檔案跟平常的母檔長得一樣，改完還能直接拖回網站。
   */
  /*
   * 選單的「匯出 Excel」：今天有聯絡過的就先問要日報還是整份（版本 447；使用者 11/19：「我每天匯出是要匯報給主管」）。
   * 日報＝今天記過通話的那幾家，格式跟整份的一模一樣（主管看慣的母檔樣子），照今天打的先後排；今天還沒打就直接匯整份，跟以前一樣一步。
   */
  async function exportMenu() {
    const today = todayISO();
    const first = new Map();
    state.logs.filter((l) => l.date === today).forEach((l) => { const t = l.createdAt || 0; if (!first.has(l.recordId) || t < first.get(l.recordId)) first.set(l.recordId, t); });
    const all = allViews();
    const todays = all.filter((r) => first.has(r.id)).sort((a, b) => first.get(a.id) - first.get(b.id));
    if (!todays.length) { exportXlsx(); return; }
    const a = `今天聯絡過的 ${todays.length} 家（日報）`; const b = `整份名單 ${all.length} 家`;
    const pick = await askPick('要匯出哪些？', [a, b]);
    if (!pick) return;
    if (pick !== a) { exportXlsx(); return; }
    exportXlsx(todays, `電推日報_${today}.xlsx`);
    const logs = statLogs().filter((l) => l.date === today);
    const cs = callStats(logs);
    toast(`已匯出今天的日報：${todays.length} 家、${cs.dials} 通（接通 ${cs.talked}${cs.boss ? `、講到老闆 ${cs.boss}` : ''}、約到拜訪 ${cs.meetings}${cs.errands ? `、排庶務 ${cs.errands}` : ''}${cs.cards ? `、排留名片 ${cs.cards}` : ''}）${cs.notes ? `，另有備註 ${cs.notes} 則` : ''}`);
  }
  window.exportMenu = exportMenu;

  function exportOneXlsx(id) {
    const r = allViews().find((x) => x.id === id);
    if (!r) { toast('找不到這筆客戶'); return; }
    exportXlsx([r], `${safeFileName(r.company) || '客戶'}_${todayISO()}.xlsx`);
    toast(`已匯出「${r.company}」`);
  }

  /* ---------------- 雲端同步 ---------------- */

  let syncTimer = null;

  function setSyncButton(stateName, title) {
    const btn = $('#btnSync');
    btn.hidden = !window.DriveSync.isConfigured();
    btn.classList.toggle('is-busy', stateName === 'busy');
    btn.classList.toggle('is-error', stateName === 'error');
    btn.textContent = stateName === 'busy' ? '⋯' : '⟳';
    btn.title = title || '與雲端硬碟同步';
    btn.classList.remove('is-stale');
  }
  /*
   * 這台很久沒同步成功（版本 631）：背景同步失敗以前只有按鈕外框變紅，手機上幾乎看不出來，
   * Google 登入過期時這台其實沒在同步、記的東西別台看不到，也不會知道。
   * 同步失敗、而且離上次成功已經超過 SYNC_STALE_MIN 分鐘，才在同步鈕上多寫「N 小時沒同步」；不跳視窗、不擋畫面，
   * 按下去就是平常的同步（會帶 Google 登入）。同步成功就恢復原樣。剛失敗一兩次（網路抖一下）照舊只變紅。
   */
  const SYNC_STALE_MIN = 30;
  const staleLabel = (ms) => { const m = Math.floor(ms / 60000); return m < 60 ? `${m} 分鐘` : m < 2880 ? `${Math.floor(m / 60)} 小時` : `${Math.floor(m / 1440)} 天`; };
  async function markSyncStale(reason) {
    const btn = $('#btnSync');
    if (!btn || btn.hidden) return;
    let at = 0;
    try { at = Number(await window.Store.getMeta('lastSyncAt')) || 0; } catch (e) { at = 0; }
    const gap = at ? Date.now() - at : Infinity;
    if (gap < SYNC_STALE_MIN * 60000) return;
    if (!btn.classList.contains('is-error')) return;   // 這段時間已經同步成功了
    btn.classList.add('is-stale');
    btn.textContent = at ? `⟳ ${staleLabel(gap)}沒同步` : '⟳ 還沒同步';
    btn.title = `這台${at ? `從 ${new Date(at).toLocaleString('zh-TW')} 起` : ''}沒有同步成功，這段時間記的東西別台看不到。按一下重新同步（可能要重新登入 Google）。原因：${reason}`;
  }

  /*
   * 每月月報寫成 Google 試算表（版本 609；使用者 12/22 同意「每月自動把通數、拜訪、送件整理成一張表，交給主管時可以直接用」→「其他做」）。
   * 一個月一份「電話推廣月報 YYYY-MM」，放在自己的雲端硬碟：本月合計、每天的通數、拜訪明細。
   * 每月第一次同步成功後自動做上個月的（每台裝置一次，同名的整份換掉，不會多一份）；選單「📊 月報」可以隨時做這個月／上個月。
   * 送件系統沒有記，表上不列（要記再加）。
   */
  const csvCell = (v) => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const csvLine = (arr) => arr.map(csvCell).join(',');
  function monthReportCsv(ym) {
    const [y, m] = ym.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    const inMonth = (d) => String(d || '').slice(0, 7) === ym;
    const logs = statLogs().filter((l) => inMonth(l.date));
    const byDay = new Map();
    logs.forEach((l) => { if (!byDay.has(l.date)) byDay.set(l.date, []); byDay.get(l.date).push(l); });
    const visits = visitTally(false).filter((x) => inMonth(x.date));
    const errands = visitTally(true).filter((x) => inMonth(x.date));
    const cards = visitTally('card').filter((x) => inMonth(x.date));
    const stood = visitTally('stood').filter((x) => inMonth(x.date));
    const visitsOn = (d) => visits.filter((x) => x.date === d);
    const all = callStats(logs);
    const deals = allViews().filter((v) => dealDates(v).some(inMonth)).length;
    const W = ['日', '一', '二', '三', '四', '五', '六'];
    const out = [];
    out.push(csvLine([`電話推廣月報 ${y} 年 ${m} 月`, '', `產生時間 ${new Date().toLocaleString('zh-TW')}`]));
    out.push('');
    out.push(csvLine(['本月合計']));
    out.push(csvLine(['撥出（通）', '有人接', '講到老闆', '約到拜訪（通）', '拜訪場數（去過）', '拜訪場數（含已排）', '庶務處理', '留名片／收件', '成交（家）', '放鳥']));
    out.push(csvLine([all.dials, all.talked, all.boss, all.meetings, visits.filter((x) => x.done).length, visits.length, errands.length, cards.length, deals, stood.length]));
    out.push('');
    out.push(csvLine(['每天']));
    out.push(csvLine(['日期', '星期', '撥出', '有人接', '講到老闆', '約到拜訪', '拜訪（去過）']));
    for (let d = 1; d <= days; d += 1) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`;
      const t = callStats(byDay.get(iso) || []);
      const went = visitsOn(iso).filter((x) => x.done).length;
      const wd = new Date(y, m - 1, d).getDay();
      if (!t.logs && !went && (wd === 0 || wd === 6)) continue;   // 假日沒做事的不列
      out.push(csvLine([`${m}/${d}`, W[wd], t.dials, t.talked, t.boss, t.meetings, went]));
    }
    out.push('');
    out.push(csvLine(['拜訪明細']));
    out.push(csvLine(['日期', '時間', '公司', '種類', '狀態']));
    const ev = calEvents();
    [...ev.keys()].filter(inMonth).sort().forEach((iso) => (ev.get(iso) || []).forEach((x) => {
      out.push(csvLine([iso.slice(5).replace('-', '/'), x.time || '', x.v.company, x.kind === 'errand' ? (x.card ? '留名片／收件' : '庶務') : '拜訪', x.kind === 'stood' ? '放鳥' : x.done ? '去過' : '已排']));
    }));
    return out.join('\n');
  }
  const prevYm = (ym) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  async function writeMonthSheet(ym, opts) {
    const { interactive = false } = opts || {};
    const r = await window.DriveSync.writeSheet(`電話推廣月報 ${ym}`, monthReportCsv(ym), { interactive });
    try { localStorage.setItem('month-sheet-done', ym); } catch (e) { /* 無痕 */ }
    return r;
  }
  /** 每月第一次同步成功後：上個月的月報還沒做就做（安靜做，失敗下次同步再試） */
  async function monthSheetMaybe() {
    if (BACKEND_RUN || !window.DriveSync.writeSheet) return;
    const last = prevYm(todayISO().slice(0, 7));
    let done = ''; try { done = localStorage.getItem('month-sheet-done') || ''; } catch (e) { /* 無痕 */ }
    if (done >= last) return;
    if (!state.logs.some((l) => String(l.date || '').slice(0, 7) === last)) return;   // 上個月沒紀錄（新裝置）就不做
    try { await writeMonthSheet(last); } catch (err) { console.warn('月報寫不上去', err); }
  }
  async function openMonthSheet() {
    if (!window.DriveSync.isConfigured()) { toast('要先到「設定：雲端同步、Google 金鑰」接上 Google'); return; }
    const now = todayISO().slice(0, 7);
    const lab = (ym) => `${Number(ym.slice(5))} 月`;
    const pick = await askPick('做哪個月的月報？會存成你雲端硬碟裡的 Google 試算表，同一個月再做一次會更新同一份。', [`這個月（${lab(now)}）`, `上個月（${lab(prevYm(now))}）`]);
    if (!pick) return;
    const ym = /^這/.test(pick) ? now : prevYm(now);
    const win = window.open('', '_blank');   // 先開視窗：iPhone 等非同步做完才開會被擋
    toast('月報做中…');
    try {
      const r = await writeMonthSheet(ym, { interactive: true });
      if (win) win.location.href = r.url; else window.location.href = r.url;
      toast(`${lab(ym)}月報${r.created ? '做好了' : '更新好了'}：在你的雲端硬碟「電話推廣月報 ${ym}」`);
    } catch (err) {
      if (win) win.close();
      console.error('月報', err);
      toast(`月報做不出來：${err.message || err}`);
    }
  }

  /*
   * 送件資料包（版本 682，assets/js/pack.js；使用者 2026/12/26「2、3做就好」「我現在會用claude做徵授信文件」）：
   * 詳細頁「📄 送件資料包」→ 把這家的公司資料、公開資料看到的、能不能做的條件、他自己寫的每一則拜訪與通話紀錄整理成一包文字，
   * 按一下複製，貼給他做徵授信文件的 Claude。全部在這台裝置上組（不連網、不用 AI），不存、不同步、不記進紀錄；只讀不改任何狀態。
   */
  function packFacts(r) {
    const tax = taxOnly(r.taxId);
    const ym = (x) => { const m = String(x || '').match(/^(\d{4})\D(\d{1,2})/); return m ? `${m[1]}/${m[2].padStart(2, '0')}` : ''; };
    const pub = [];
    if (r.newAward) {
      const a = r.newAward;
      [a, ...(a.recent || [])].slice(0, 4).forEach((x, i) => { const t = `政府標案得標 ${awardDateLabel(x)}：${[x.agency, x.tender ? `「${x.tender}」` : ''].filter(Boolean).join('')}${x.amount ? `，決標 ${wanLabel(x.amount)}` : ''}${!i && a.awards > 1 ? `（近期共 ${a.awards} 件）` : ''}`; if (!pub.includes(t)) pub.push(t); });
    }
    try { const y = tax.length === 8 && window.Pcc && window.Pcc.yearlyOf && window.PccYearly ? window.PccYearly.lines(window.Pcc.yearlyOf(tax)) : null; if (y && y.main) pub.push(`${y.main.replace(/^📊\s*/, '')}${y.note ? `（${y.note}）` : ''}`); } catch (e) { /* 得標金額還沒載好 */ }
    (r.chattel || []).slice(0, 8).forEach((c) => pub.push(`動產擔保：${window.Chattel.lenderShort(c.lender.name)}，${ym(c.startUse || c.start || c.approved) || '日期不明'} 起，金額 ${chattelMoney(c.amount)}${c.end ? `，${ym(c.end) || c.end} 到期` : ''}`));
    if ((r.chattel || []).length > 8) pub.push(`動產擔保另有 ${(r.chattel || []).length - 8} 件`);
    (r.regChanges || []).slice(0, 4).forEach((c) => {
      const what = Object.entries(c.changes || {}).map(([key, ch]) => `${(REGISTRY_FIELDS.find(([k]) => k === key) || [, key])[1]} ${ch.from || '（空）'} → ${ch.to}`).join('；');
      pub.push(`商工登記變更 ${c.date || ''}：${(c.kinds || []).map((k) => REG_KIND_LABEL[k]).join('、')}${what ? `（${what}）` : ''}`);
    });
    if (window.Lawsuit) window.Lawsuit.linesOf(r.company, 4).forEach((t) => pub.push(String(t).replace(/^⚖\s*/, '訴訟：')));
    pubEventsOf(tax).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8).forEach((e) => pub.push(`${String(e.date).replace(/-/g, '/')} ${e.label}`));
    if (regClosed(r)) pub.push(`商工登記的登記現況：${r.regStatus}`);
    const fit = fitOf(r);
    const notes = window.Fit && window.Fit.ready() ? fitNotesFor(r) : null;
    const have = new Set(((fit && fit.read) || []).map((x) => x[0]));
    const missing = window.Fit && window.Fit.slotCaps ? window.Fit.slotCaps().filter((c) => !have.has(c)) : [];
    const revOwn = Math.round((Number(r.revenueWan) || 0) * 10);
    const revNote = notes && notes.rev && notes.rev.value > 0 ? notes.rev.value : 0;
    const sheet = creditSheetOf(r) || {}; const revSheet = sheet.rev || 0;
    const reg = window.Normalize.parseAddress(r.addressRegistered);
    const b = window.Rules && window.Rules.branchOf ? window.Rules.branchOf(reg.city, reg.district) : null;
    const bundle = notesBundle(r);
    const logs = bundle.logs.filter((l) => String(l.text || '').trim()).map((l) => ({
      date: l.date, kind: isErrandLog(l) ? 'errand' : isStoodLog(l) ? 'stood' : isVisitLog(l) || l.kind === 'visit' ? 'visit' : isNoteLog(l) ? 'note' : 'call',
      who: isNoteLog(l) ? '' : whoLine(l).replace(/^📞\s*/, ''), text: l.text, company: l.company || '',
    })).concat((r.timeline || []).filter((e) => e.date && String(e.text || '').trim()).map((e) => ({ date: e.date, kind: e.kind === 'visit' ? 'visit' : 'old', who: '', text: e.text, company: '' })));
    const rel = ['internal', 'peer', 'bank'].filter((k) => r.relations && r.relations[k] && r.relations[k].length)
      .map((k) => [window.Normalize.RELATION_LABEL[k], r.relations[k].map((x) => x.name).join('、'), [...new Set(r.relations[k].map((x) => x.snippet))].slice(0, 2).join('／')]);
    const ch = channelOf(r);
    return {
      today: todayISO(), company: r.company, taxId: r.taxId, owner: r.owner, keyman: r.keyman, founded: r.founded,
      capital: r.capital ? kComma(r.capital) : '', capitalPaid: r.capitalPaid ? kComma(r.capitalPaid) : '', scale: capitalScale(r), industry: r.industry,
      what: r.web && r.web.what ? webCheckClean(r.web).what : '',
      addressRegistered: r.addressRegistered, addressActual: r.addressActual, branch: b && b.label ? b.label : '',
      group: groupMembers(r).map((m) => m.company),
      flags: [r.builder ? '營造牌：登記有綜合營造業' : '', r.foreignCorps && r.foreignCorps.length ? `境外法人股東：${r.foreignCorps.join('、')}` : '',
        r.parentHint ? `母公司：${parentHintLabel(r.parentHint)}${r.parentHint.name ? `（${r.parentHint.name}）` : ''}` : ''].filter(Boolean),
      revenue: revOwn || revSheet || revNote, revenueFrom: revOwn ? '口述，我填的' : revSheet ? `文件，送件表${sheet.revNote ? `：${sheet.revNote}` : ''}` : revNote ? '口述，紀錄裡寫的' : '',
      pub, risks: r.risk || [], fit, missing,
      dealing: { label: window.Normalize.DEALING_LABEL[r.dealingKind], snippet: r.dealing && r.dealing.snippet },
      relations: rel, channel: ch ? CHANNEL_LABEL[ch] : '', dealWon: r.dealWon || '',
      logs, background: (r.timeline || []).filter((e) => !e.date && String(e.text || '').trim()).map((e) => e.text),
    };
  }
  function openPack(r) {
    if (!window.Pack) return;
    const f = packFacts(r);
    const n = f.logs.length; const v = f.logs.filter((l) => l.kind === 'visit').length;
    const box = el('div', { className: 'ask-box mail-box pack-box' });
    const text = el('textarea', { className: 'pack-text', rows: 18, spellcheck: false });
    text.value = window.Pack.build(f);
    const status = el('p', { className: 'muted mail-status' });
    const cancel = el('button', { className: 'btn', type: 'button', textContent: '關掉' });
    const copy = el('button', { className: 'btn btn-primary', type: 'button', textContent: '📋 整包複製' });
    box.append(
      el('h3', { textContent: `📄「${shortCo(r.company)}」的送件資料包` }),
      el('p', { className: 'muted pack-note', textContent: `公司資料、公開資料、能不能做的條件，加上你寫的 ${n} 則紀錄${v ? `（拜訪 ${v} 則）` : ''}，整理成一包，每段標了是公開資料、口述還是系統推算。按「整包複製」，到 Claude 說「做徵授信」時一起貼上；要補一句可以直接在下面改。只在這台裝置上組，不會存、不會傳出去。` }),
      text, status,
      el('div', { className: 'ask-actions' }, [cancel, copy]),
    );
    // 送件表連結（版本 682）：做好的送件表在你的雲端硬碟，連結貼在這裡，詳細頁就多一顆「📊 送件表」；清空再存＝拿掉
    {
      const cur = creditLinkOf(r);
      const linkIn = el('input', { type: 'url', className: 'pack-link', placeholder: '貼上雲端硬碟裡送件表的連結', value: cur ? cur.url : '', autocomplete: 'off' });
      const linkSave = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '存連結' });
      const linkNote = el('span', { className: 'muted pack-link-note', textContent: cur ? '已掛上，詳細頁有「📊 送件表」' : '' });
      linkSave.onclick = async () => {
        let raw = ''; try { raw = localStorage.getItem(window.Pack.LINKS_KEY) || ''; } catch (e) { raw = ''; }
        const next = window.Pack.linkSet(raw, r, linkIn.value, '', Date.now());
        if (next == null) { linkNote.textContent = '⚠ 只收 Google 雲端硬碟的連結（https://drive.google.com/… 或 https://docs.google.com/…）'; linkIn.focus(); return; }
        try { await window.Store.setSetting(window.Pack.LINKS_KEY, next); } catch (err) { console.error('送件表連結存不進去', err); linkNote.textContent = `⚠ 存不進去：${err && err.message ? err.message : err}`; return; }
        scheduleSync(); close(); openDetail(r.id);
        toast(linkIn.value.trim() ? '送件表連結掛好了：詳細頁多一顆「📊 送件表」' : '送件表連結拿掉了');
      };
      box.append(el('div', { className: 'pack-link-row' }, [el('span', { className: 'muted', textContent: '📊 送件表連結' }), linkIn, linkSave]), linkNote);
    }
    const overlay = el('div', { className: 'ask-overlay', 'aria-modal': 'true' }, [box]);
    overlay.setAttribute('role', 'dialog');
    const close = () => overlay.remove();
    cancel.onclick = close;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    copy.onclick = async () => {
      const ok = await copyText(text.value);
      status.textContent = ok ? `✓ 複製好了（${text.value.length.toLocaleString('en-US')} 個字），到 Claude 貼上就可以` : '⚠ 這個瀏覽器不讓網頁複製：點一下上面的文字、全選後自己複製';
      if (ok) toast('送件資料包複製好了'); else { text.focus(); text.select(); }
    };
    document.body.append(overlay);
    copy.focus();
  }

  /*
   * 用 Gmail 寄應備資料清單（版本 607；使用者 2026/12/22「其他做」）：詳細頁「✉️ 寄應備資料」→ 填收件信箱、看一下信（範本帶好公司名）→ 用自己的 Gmail 寄出，
   * 寄完在這家記一筆備註（不算通數、不改狀態）。範本可以改、存成自己的（會同步）；每家寄過的信箱記著，下次自動帶。
   */
  function openMailDocs(r) {
    const M = window.Mail;
    if (!M) return;
    const tpl = M.template();
    const vars = { 公司: r.company, 稱呼: r.keyman || r.owner || '', 負責人: r.owner || '', 署名: tpl.sign || '' };
    const box = el('div', { className: 'ask-box mail-box' });
    const to = el('input', { type: 'email', className: 'mail-to', placeholder: '對方的 Email', value: M.toMap()[r.id] || '', autocomplete: 'off' });
    const subj = el('input', { type: 'text', className: 'mail-subj', value: M.fill(tpl.subject, vars) });
    const body = el('textarea', { className: 'mail-body', rows: 14, value: M.fill(tpl.body, vars) });
    body.value = M.fill(tpl.body, vars);
    const sign = el('input', { type: 'text', className: 'mail-sign', placeholder: '署名（例如：中租 新莊分公司 某某 0900-000-000）', value: tpl.sign || '' });
    const status = el('p', { className: 'muted mail-status' });
    const cancel = el('button', { className: 'btn', type: 'button', textContent: '取消' });
    const saveTpl = el('button', { className: 'btn btn-tiny', type: 'button', textContent: '存成我的範本' });
    const sendBtn = el('button', { className: 'btn btn-primary', type: 'button', textContent: '用我的 Gmail 寄出' });
    box.append(
      el('h3', { textContent: `✉️ 寄應備資料給「${shortCo(r.company)}」` }),
      el('label', { textContent: '收件人' }), to,
      el('label', { textContent: '主旨' }), subj,
      el('label', { textContent: '內容（可以直接改，只改這一封）' }), body,
      el('label', { textContent: '署名（存成範本時一起存）' }), sign,
      status,
      el('div', { className: 'ask-actions' }, [saveTpl, cancel, sendBtn]),
    );
    const overlay = el('div', { className: 'ask-overlay', 'aria-modal': 'true' }, [box]);
    overlay.setAttribute('role', 'dialog');
    const close = () => overlay.remove();
    to.addEventListener('input', () => { status.textContent = ''; });
    cancel.onclick = close;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    // 存範本：把這封裡的公司名、稱呼換回 {公司}、{稱呼}，以後每家自動帶
    saveTpl.onclick = async () => {
      const back = (t) => {
        let out = String(t || '');
        if (vars.署名 && sign.value.trim() !== vars.署名) out = out.split(vars.署名).join('{署名}');
        [['公司', r.company], ['稱呼', vars.稱呼], ['負責人', vars.負責人]].forEach(([k, v]) => { if (v) out = out.split(v).join(`{${k}}`); });
        if (sign.value.trim() && !/\{署名\}/.test(out)) out = out.split(sign.value.trim()).join('{署名}');
        return out;
      };
      const next = { subject: back(subj.value), body: back(body.value), sign: sign.value.trim() };
      await window.Store.setSetting(M.TEMPLATE_KEY, JSON.stringify(next));
      scheduleSync();
      toast('範本存好了，之後每一家都用這個（公司名會自動換）');
    };
    sign.addEventListener('change', () => {
      const old = vars.署名; const now = sign.value.trim();
      if (old && body.value.includes(old)) body.value = body.value.split(old).join(now);
      else if (!old && now && !body.value.includes(now)) body.value = `${body.value.replace(/\s+$/, '')}\n\n${now}`;
      vars.署名 = now;
    });
    sendBtn.onclick = async () => {
      const addr = to.value.trim();
      if (!M.isEmail(addr)) { status.textContent = '⚠ 收件信箱看起來不對'; to.focus(); return; }
      if (!window.DriveSync.isConfigured()) { status.textContent = '⚠ 要先到「設定：雲端同步、Google 金鑰」接上 Google，才能用你的 Gmail 寄'; return; }
      sendBtn.disabled = true; status.textContent = '寄送中…';
      try {
        M.setOn(true);
        const token = await window.DriveSync.mailToken({ interactive: true });
        if (!token) throw new Error('同意畫面上沒有勾「代表您傳送電子郵件」，請再按一次寄出並勾選');
        await M.send({ to: addr, subject: subj.value, body: body.value }, token);
        // 署名改了：記進範本（範本內容不動），下一封自動帶
        if (sign.value.trim() !== (tpl.sign || '')) await window.Store.setSetting(M.TEMPLATE_KEY, JSON.stringify({ ...M.template(), sign: sign.value.trim() }));
        const map = M.toMap(); map[r.id] = addr;
        await window.Store.setSetting(M.TO_KEY, JSON.stringify(map));
        await window.Store.addLog({ recordId: r.id, date: todayISO(), text: `✉️ 寄應備資料清單給 ${addr}（${subj.value.slice(0, 30)}）`, kind: 'note', createdAt: Date.now() });
        await reload(); render(); scheduleSync();
        close(); openDetail(r.id);
        toast(`寄出了：${addr}，紀錄裡記了一筆`);
      } catch (err) {
        console.error('Gmail 寄信', err);
        status.textContent = `⚠ ${err.message || err}`;
        sendBtn.disabled = false;
      }
    };
    document.body.append(overlay);
    (to.value ? sendBtn : to).focus();
  }

  /*
   * 寫進 Google 日曆（版本 606；使用者 2026/12/22：約到拜訪自動寫進手機日曆、出發前提醒、改期跟著改）。
   * 想要的＝行事曆（calEvents）今天以後的拜訪／庶務；gcal.js 跟日曆上這個系統寫過的對帳。
   * 每次同步成功後跑一次（同步就是在記紀錄、改期之後幾秒跑的），也可以在設定裡按「現在對一次」。
   */
  function gcalItems() {
    const today = todayISO();
    const out = [];
    const back = addDays(today, -14);   // 過去的平常不動；隔天才標放鳥（或改回來）的，日曆上那筆的標題要跟著換
    calEvents().forEach((list, iso) => {
      if (iso < back) return;
      list.forEach((x) => {
        if (!x.log || !(x.log.uid || x.log.logId)) return;
        const d = iso < today ? { hm: x.depart, leg: null } : departOf(x);   // 過去的不用再算車程
        const leg = d.leg;
        const phones = (x.v.phones || []).map((p) => p.display || p.digits).filter(Boolean);
        const person = [x.v.keyman, x.v.owner ? `負責人 ${x.v.owner}` : ''].filter(Boolean)[0] || '';
        out.push({
          /*
           * 日曆事件的編號用通話紀錄的 uid（版本 611）。以前用 logId，但 logId 是每台裝置自己編的流水號、每次同步都重編：
           * 同一場拜訪在日曆上每同步一次就刪掉重建，手機跟電腦的號碼不同還會互刪。uid 跨裝置固定。
           * 換過來的那一次，舊編號的事件會照對帳規則刪掉、用新編號重建一次。
           */
          logId: x.log.uid || x.log.logId, date: iso, kind: x.kind, card: !!x.card, company: shortCo(x.v.company),
          arrive: x.arrive || '', depart: (x.arrive || x.depart) ? (d.hm || '') : '',
          travelMin: leg ? leg.min : 0, travelHow: leg ? (leg.src === 'google' ? '照路況' : '照區估') : '',
          address: visitAddr(x.at), phones, person, note: x.note || '',
          link: `${location.origin}${location.pathname}`,
        });
      });
    });
    return out;
  }
  let gcalErr = '';
  let gcalWarned = '';   // 自動對帳失敗只提醒一次（同一個原因），不要每次同步都跳
  /*
   * 開關跟著雲端同步（版本 625；使用者 2026/12/24：「手機行事曆沒有跟著我的系統行事曆即時做更新」）。
   * 查到的原因：開關只存在按「接上」的那台（手機）；在電腦上改了拜訪時間，同步檔有了、日曆卻要等手機打開系統才會變。
   * 現在 gcal-on 寫進同步設定，每台同步下來都會開；以前接上的那台第一次跑到這裡時把開關補登記上去。
   */
  let gcalShared = false;
  async function gcalShareSwitch() {
    if (gcalShared || !window.GCal.wanted()) return;
    gcalShared = true;
    try {
      const all = (await window.Store.getMeta('settings')) || {};
      if (!(all['gcal-on'] && all['gcal-on'].v === '1')) { await window.Store.setSetting('gcal-on', '1'); scheduleSync(); }
    } catch (e) { gcalShared = false; }
  }
  /** @param {{interactive?:boolean, quiet?:boolean}} [opts] */
  async function pushCalendar(opts) {
    const { interactive = false, quiet = true } = opts || {};
    const G = window.GCal;
    if (!G || !window.DriveSync.isConfigured()) return null;
    if (!G.isOn()) {
      // 別台接上了、這台卻拿不到日曆權限：講一次，請他在這台按一下「接上」
      if (G.notHere() === '2' && gcalWarned !== 'not-here') { gcalWarned = 'not-here'; if (quiet) toast('這台還沒接上 Google 日曆，在這台改的拜訪不會寫進手機日曆：到行事曆按「📅 手機日曆」→「接上 Google 日曆」'); if (state.tab === 'cal') render(); }
      return null;
    }
    try {
      const token = await window.DriveSync.calendarToken({ interactive });
      if (!token) throw Object.assign(new Error('同意畫面上沒有勾「日曆」，請再按一次「接上 Google 日曆」並勾選'), { auth: true });
      const r = await G.reconcile(gcalItems(), token, todayISO());
      const hadErr = !!gcalErr;
      gcalErr = ''; gcalWarned = '';
      if (hadErr && state.tab === 'cal') render();   // 行事曆上那顆按鈕從 ⚠ 變回 ✓
      gcalShareSwitch();   // 寫成功了才把開關登記到同步設定，別台跟著開
      if (!quiet) toast(`Google 日曆對好了：今天以後 ${r.total} 場${r.added ? `，新增 ${r.added}` : ''}${r.changed ? `，改了 ${r.changed}` : ''}${r.removed ? `，拿掉 ${r.removed}` : ''}`);
      renderGcalBox();
      return r;
    } catch (err) {
      console.error('寫進 Google 日曆', err);
      const hadErr = !!gcalErr;
      gcalErr = String(err.message || err);
      if (!G.isOn()) gcalErr = '';   // 這台拿不到日曆權限（sync.js 已記成「這台還沒接上」）：下面那句提醒就夠了
      if (!quiet) toast(`寫進 Google 日曆失敗：${gcalErr || '這台沒有拿到日曆權限，請再按一次「接上 Google 日曆」並勾選日曆'}`);
      // 自動對帳失敗以前完全沒聲音，日曆沒跟上也不知道：同一個原因提醒一次
      else if (gcalErr && gcalWarned !== gcalErr) { gcalWarned = gcalErr; toast(`⚠ 手機日曆沒寫進去：${gcalErr}`); }
      else if (!gcalErr && G.notHere() === '2' && gcalWarned !== 'not-here') { gcalWarned = 'not-here'; toast('這台還沒接上 Google 日曆，在這台改的拜訪不會寫進手機日曆：到行事曆按「📅 手機日曆」→「接上 Google 日曆」'); }
      renderGcalBox();
      if (state.tab === 'cal' && (!hadErr || !gcalErr)) render();   // 行事曆上那顆按鈕要跟著變 ⚠
      return null;
    }
  }
  /** 雲端同步設定裡那一塊：開關、上次對帳、錯誤 */
  function renderGcalBox() {
    const box = $('#gcalBox');
    if (!box || !window.GCal) return;
    const G = window.GCal;
    const on = G.isOn();
    const last = G.lastRun();
    $('#btnGcalOn').hidden = on;
    $('#btnGcalNow').hidden = !on;
    $('#btnGcalOff').hidden = !on;
    const st = $('#gcalStatus');
    const nh = G.notHere();
    st.textContent = !on ? (G.wanted() && nh === '2' ? '⚠ 別台已經接上，但這台還沒拿到日曆權限：在這台改的拜訪不會寫進手機日曆。請按「接上 Google 日曆」並勾選日曆。'
      : G.wanted() && nh === '1' ? '這台設成不寫日曆（別台照寫）。要這台也寫，按「接上 Google 日曆」。'
        : '還沒接上。接上後，約到拜訪、庶務會自動出現在你手機的 Google 日曆，出發前跳提醒。')
      : gcalErr ? `⚠ ${gcalErr}`
        : last ? `已接上 ✓ 手機、電腦都會寫。這台上次對帳 ${new Date(last.at).toLocaleString('zh-TW')}：今天以後 ${last.total} 場` : '已接上，下次同步時會寫進日曆。';
    st.classList.toggle('is-warn', !!((on && gcalErr) || (!on && nh === '2')));
  }

  async function showSyncTime() {
    const at = await window.Store.getMeta('lastSyncAt');
    if (at) setSyncButton('idle', `上次同步 ${new Date(at).toLocaleString('zh-TW')}`);
    else setSyncButton('idle', '尚未同步過');
    return at;
  }

  /**
   * @param {{interactive?:boolean, quiet?:boolean}} [opts]
   *   interactive：允許跳出 Google 授權視窗（使用者主動按的時候才可以）
   *   quiet：失敗時不要吵使用者
   */
  let syncRetries = 0;
  async function runSync(opts) {
    const { interactive = false, quiet = false } = opts || {};
    if (!window.DriveSync.isConfigured()) {
      if (!quiet) toast('請先到「雲端同步設定」填入 Google 用戶端 ID');
      return null;
    }
    setSyncButton('busy');
    try {
      const result = await window.DriveSync.sync({ interactive });
      syncRetries = 0;
      await reload();
      render();
      await chanceWatchRev583().catch((e) => console.error('有機會放進盯時機', e));   // 版本 583：一次性，同步完名單是最新的才跑
      await watchGroupAfterSync().catch((e) => console.error('關係企業放進盯時機', e));   // 版本 710
      await visitFixRev585().catch((e) => console.error('拿掉不算拜訪的約到拜訪', e));   // 版本 585：一次性，同上
      await timeHintRev693().catch((e) => console.error('時間點排回撥日', e));   // 版本 693：一次性，同上
      // 同步途中本機又有變動（例如剛刪掉一家）：那些還沒上雲端，接著再推一次
      if (result && result.changedDuring) scheduleSync();
      await showSyncTime();
      applyHiring().catch((e) => console.error('套用 104 徵才結果', e));   // Mac 查好的 104 結果（版本 387）
      autoRegistryTick();   // 今天的自動查核等同步成功才跑（見 maybeAutoRegistry）
      pushCalendar({ quiet: true });   // 版本 606：約到的拜訪寫進 Google 日曆（有接上才跑）
      monthSheetMaybe();   // 版本 609：每月第一次同步後做上個月的月報（Google 試算表）
      syncPhotos().catch((e) => console.error('照片同步', e));   // 版本 640：我的照片放一次、兩邊都有
      writeSummaryMaybe();   // 雲端硬碟上的小摘要檔（使用統計＋成效數字），最多半小時一次
      if (!quiet) {
        const g = result.gained;
        const gained = [
          g.records > 0 ? `名單 +${g.records}` : '',
          g.logs > 0 ? `通話紀錄 +${g.logs}` : '',
        ].filter(Boolean).join('、');
        toast(result.firstTime ? '已建立雲端同步檔' : (gained ? `同步完成（${gained}）` : '同步完成，沒有新資料'));
      }
      const status = $('#syncStatus');
      if (status) status.textContent = `上次同步：${new Date().toLocaleString('zh-TW')}`;
      return result;
    } catch (err) {
      console.error(err);
      setSyncButton('error', String(err.message || err));
      markSyncStale(String(err.message || err)).catch(() => {});
      try { await reload(); render(); } catch (e) { /* 上傳失敗前本機可能已換成雲端的新資料（版本 361），畫面要跟上 */ }
      if (!quiet) toast(`同步失敗：${err.message || err}`);
      // 版本 611：「沒辦法確認雲端檔有沒有被改過」多半是網路抖一下，半分鐘後自己再試（最多連試 3 次，成功就歸零）
      if (/沒辦法確認雲端檔/.test(String(err.message || err)) && syncRetries < 3) { syncRetries += 1; setTimeout(() => { runSync({ quiet: true }); }, 30000); }
      const status = $('#syncStatus');
      if (status && !quiet) status.textContent = `同步失敗：${err.message || err}`;
      return null;
    }
  }

  /*
   * 使用統計＋摘要檔（使用者：「我不常用的功能有哪些？」→「可以」）。
   * 按了哪個按鈕只記「哪一區＋按鈕上的字」和次數，存在這台裝置；看起來像公司名稱、地址、電話的不記。
   * 同步成功後（最多半小時一次）把次數和成效統計的數字寫成雲端硬碟上的小摘要檔，Claude 每月看這個給建議。
   */
  const USAGE_KEY = 'usage-counts';
  const DEVICE_KEY = 'device-id';
  const usageLoad = () => { try { return JSON.parse(localStorage.getItem(USAGE_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const NAMEISH_RE = /有限公司|股份|企業|商行|工作室|實業|工業|科技|國際|貿易|裝修|工程行|工坊|藥局|咖啡|製造廠|工廠|建設|商號|診所|車行|餐飲|食品|建材|材料|五金|水電|電器|機械|金屬|印刷|塑膠|[路街巷弄號段]|@|\d{3,}/;   // 版本 408 再補：10 月摘要檔出現過「…建材行」   // 版本 364 再補：摘要檔裡出現過工坊、藥局、咖啡、製造廠、建設   // 版本 324：摘要檔裡出現過「…企業」結尾的公司名，補上
  function usageArea(b) {
    if (b.closest('#menu')) return '選單';
    if (b.closest('#drawer')) return '詳細頁';
    if (b.closest('#editor')) return '視窗';
    if (b.closest('#paneCal')) return '行事曆';
    if (b.closest('#paneNews')) return '新聞';
    if (b.closest('#filters')) return '篩選';
    if (b.closest('#feedBar, #remindBar, #departBar, #oppBar, #phoneBackBar')) return '名單上方';
    if (b.closest('#cards')) return '名單卡片';
    const pane = b.closest('[id^="pane"]');
    if (pane) return `找名單:${pane.id.replace(/^pane/, '')}`;
    return '上方';
  }
  /** 按鈕上的字就是名單裡某家公司的名字（順訪、關係企業那類列表）：不記（版本 364；摘要檔裡出現過 5 個公司名） */
  let nameSetAt = 0; let nameSet = new Set();
  function isCompanyName(text) {
    if (Date.now() - nameSetAt > 60000) { nameSet = new Set(); allViews().forEach((v) => { nameSet.add(v.company); (v.aliases || []).forEach((a) => nameSet.add(a)); }); nameSetAt = Date.now(); }
    return nameSet.has(text);
  }
  function usageKey(target) {
    const b = target && target.closest && target.closest('button, a, summary, .chip');
    if (!b || b.closest('#lockGate')) return '';
    if (b.dataset && b.dataset.act) return `選單:${b.dataset.act}`;
    if (b.classList.contains('tab') || b.classList.contains('subtab')) return `分頁:${b.dataset.tab || b.id || ''}`;
    if (b.classList.contains('chip')) { const g = b.closest('[data-group]'); return `${usageArea(b)}:篩選${g ? `（${g.dataset.group}）` : ''}`; }
    if (b.matches('a[href^="tel:"]')) return `${usageArea(b)}:撥號`;
    if (b.matches('.card-name, .remind-open, .depart-name, .link-btn, .copy-dot, .cal-ev, .cal-pick-row') || b.closest('.card-name, .cal-ev')) return '';
    const raw = String(b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim();
    // 「」『』裡的是人名或公司名（查負責人「某某」名下的公司），冒號後面的多半是公司名（✓ 🚗：某某公司）：都拿掉再記
    const bare = raw.replace(/[「『][^」』]*[」』]/g, '').replace(/[:：].*$/, '').trim();
    if (!bare || NAMEISH_RE.test(bare) || isCompanyName(bare)) return '';
    const label = bare.replace(/（[^）]*）/g, '').replace(/\d+/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
    return label ? `${usageArea(b)}:${label}` : '';
  }
  /** 以前記下來的鍵有帶到名字（「」、冒號後面），寫摘要前再過一次 */
  const usageKeyOk = (k) => !/[「『」』:：]/.test(k.replace(/^[^:]+:/, '')) && !NAMEISH_RE.test(k.replace(/^[^:]+:/, ''));
  window.usageKeyOk = usageKeyOk;   // 測試用
  /*
   * 每天點了哪些籤（版本 533；使用者 12/08 問「你會記錄我在系統上點選哪些標籤嗎」→「我指的是工作內容」→「好」）。
   * 上面的使用次數只記「篩選（哪一組）」、按月算，看不出哪天用了哪顆籤；這裡另外按天記「哪一區｜哪一組｜籤上的字」，
   * 只記按下去（打開）的那一下，再按一次取消的不算。籤上的字是固定的分類（訊號、來源、條件），不是公司名；
   * 保險起見對得上名單公司名、有「有限公司／股份」、@ 或一串數字的不記。留最近 62 天，跟著摘要檔寫上雲端硬碟。
   */
  const CHIP_LOG_KEY = 'chip-log-v1';
  const chipLogLoad = () => { try { return JSON.parse(localStorage.getItem(CHIP_LOG_KEY) || '{}') || {}; } catch (e) { return {}; } };
  function chipLogKey(target) {
    const b = target && target.closest && target.closest('.chip');
    if (!b || b.closest('#lockGate')) return '';
    if (b.getAttribute('aria-pressed') === 'true') return '';   // 已經按著，這一下是取消
    const text = [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('') || b.textContent || '';
    const label = String(text).replace(/\s+/g, ' ').replace(/\s*\d+$/, '').trim().slice(0, 40);
    if (!label || /@|\d{4,}|有限公司|股份/.test(label) || isCompanyName(label)) return '';
    const g = b.closest('[data-group]');
    return `${usageArea(b)}｜${g ? g.dataset.group : ''}｜${label}`;
  }
  window.chipLogKey = chipLogKey;   // 測試用
  function logChip(e) {
    try {
      const k = chipLogKey(e.target);
      if (!k) return;
      const d = todayISO();
      const all = chipLogLoad();
      all[d] = all[d] || {};
      all[d][k] = (all[d][k] || 0) + 1;
      const keep = Object.keys(all).sort().slice(-62);
      Object.keys(all).forEach((x) => { if (!keep.includes(x)) delete all[x]; });
      localStorage.setItem(CHIP_LOG_KEY, JSON.stringify(all));
    } catch (err) { /* 無痕模式或存不下：不影響籤本身 */ }
  }
  /*
   * 從找名單合併頁按「加入客戶名單」時，當下勾著哪些籤（版本 533）：記在那一家的 addChips { date, chips }，跟著同步檔走，
   * 摘要檔的 byChip 再算每顆籤加了幾家、打過、接通、約到、成交。mix.js 加完、重新比對後呼叫。
   */
  window.noteAddChips = async (key, name, chips, signals) => {
    try {
      const m = mixMineOf()({ key: String(key || ''), name: String(name || '') });
      if (!m) return;
      const patch = { addChips: { date: todayISO(), chips: (chips || []).map(String).slice(0, 20) } };
      // 版本 547：加入當下那一句「為什麼打」與類別，之後照當時的類別算成績
      const w = window.Why && Array.isArray(signals) ? window.Why.of(signals) : null;
      if (w && w.line) patch.pickWhy = { date: todayISO(), layer: w.layer, layers: w.layers, line: w.line.slice(0, 200) };
      await saveState(m.id, patch);
    } catch (err) { console.warn('加入時的籤記不下來', err); }
  };
  /*
   * 加入名單時問一句「為什麼挑這家」（版本 764；使用者 2026/12/31 對「要不要我在加入名單時自動跳一格讓你打這句？」回「好」）。
   * 他手挑的約訪率比系統挑的高一倍，差別多半在公開資料看不到的事（查過中租本餘、看過公司實際在做什麼）；記下來，一個月後拿來改每日新名單的挑法。
   * 只有自己從名單池一家一家加的才問（importLeadsFile 的「-1家.csv」）；整批加入、每日新名單、匯檔都不問。
   * 不擋加入：是壓在畫面右下的小卡（跟「這則我讀到」同一種），不填按跳過、關掉詳細頁或開別家就收掉。
   * 存在那一家的 myWhy { date, text, at }，跟著同步檔走；最近打過的幾句列在下面，點一下就記（不用再打一次）。摘要檔 myWhy 給覆盤算。
   */
  const MY_WHY_MAX = 60;
  let whyCardId = '';
  function hideWhyCard() { whyCardId = ''; const c = $('#whyCard'); if (c) { c.hidden = true; c.textContent = ''; c.style.left = ''; c.style.right = ''; } }
  /*
   * 電腦上詳細頁是兩欄（左邊公司資料、右邊記錄這通電話）：小卡靠詳細頁的左下，不要壓到右邊的「儲存紀錄」。
   * 詳細頁沒開、或窄到只有一欄（手機）就照 CSS 的位置。
   */
  function placeWhyCard() {
    const c = $('#whyCard'); const p = $('#drawer .drawer-panel');
    if (!c || c.hidden) return;
    const box = p && !$('#drawer').hidden ? p.getBoundingClientRect() : null;
    if (box && box.width >= 900 && window.innerWidth > 600) { c.style.left = `${Math.round(box.left + 24)}px`; c.style.right = 'auto'; } else { c.style.left = ''; c.style.right = ''; }
  }
  /** 最近打過的幾句（不重複、新的在前），整份名單裡找，所以換一台裝置也有 */
  function myWhyRecent(n, skipId) {
    const seen = new Set(); const out = [];
    allViews().filter((v) => v.myWhy && v.id !== skipId).sort((a, b) => (b.myWhy.at || 0) - (a.myWhy.at || 0) || String(b.myWhy.date).localeCompare(String(a.myWhy.date)))
      .forEach((v) => { const t = String(v.myWhy.text).trim(); if (t && !seen.has(t) && out.length < n) { seen.add(t); out.push(t); } });
    return out;
  }
  async function saveMyWhy(id, text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MY_WHY_MAX);
    const had = (viewById(id) || {}).myWhy;
    if (!t && !had) return false;
    await saveState(id, { myWhy: t ? { date: (had && had.date) || todayISO(), text: t, at: Date.now() } : null });
    scheduleSync();
    return true;
  }
  function askMyWhy(id) {
    const card = $('#whyCard');
    const r = viewById(id) || (() => { const raw = state.records.find((x) => x.id === id); return raw ? view(raw) : null; })();
    if (BACKEND_RUN || !card || !r) return;
    hideWhyCard();
    whyCardId = id;
    const had = r.myWhy ? r.myWhy.text : '';
    const input = el('input', { className: 'why-input', type: 'text', maxLength: MY_WHY_MAX, value: had, placeholder: '一句就好，例如：剛買廠房、同業介紹、查過沒本餘', enterKeyHint: 'done', autocomplete: 'off' });
    input.setAttribute('aria-label', '為什麼挑這家');
    const done = async (text) => {
      if (whyCardId !== id) return;
      hideWhyCard();
      try {
        if (await saveMyWhy(id, text)) {
          toast(String(text || '').trim() ? '記下來了' : '拿掉了');
          if (!$('#drawer').hidden && $('#drawerBody').dataset.id === id) openDetail(id);
        }
      } catch (err) { console.warn('為什麼挑這家記不下來', err); toast('沒記到，再試一次'); }
    };
    const save = el('button', { className: 'btn btn-tiny btn-primary why-save', type: 'button', textContent: '記下來' });
    save.onclick = () => done(input.value);
    const skip = el('button', { className: 'btn btn-tiny why-skip', type: 'button', textContent: had ? '不改' : '跳過' });
    skip.onclick = hideWhyCard;
    input.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;   // 注音選字中的 Enter 不算
      if (e.key === 'Enter') { e.preventDefault(); done(input.value); }
      if (e.key === 'Escape') hideWhyCard();   // 不攔：Esc 照舊也關掉詳細頁（關詳細頁本來就會收這張）
    });
    const recent = myWhyRecent(4, id).filter((t) => t !== had);
    card.append(
      el('div', { className: 'why-head' }, [el('strong', { textContent: '✍️ 為什麼挑這家？' }), el('span', { className: 'why-co', textContent: shortCo(r.company) })]),
      el('div', { className: 'why-row' }, [input, save, skip]),
      recent.length ? el('div', { className: 'why-recent' }, [el('span', { className: 'muted', textContent: '最近打過：' }),
        ...recent.map((t) => { const b = el('button', { className: 'why-chip', type: 'button', textContent: t, title: '點一下就記這一句' }); b.onclick = () => done(t); return b; })]) : '',
    );
    card.hidden = false;
    placeWhyCard();
    // 電腦直接可以打字；手機不搶焦點（鍵盤跳出來會蓋住剛打開的詳細頁，要打再點）
    try { if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true }); } catch (e) { /* 不能自動點進去就算了 */ }
  }
  window.askMyWhy = askMyWhy;   // 測試用
  function countUsage(e) {
    logChip(e);
    try {
      const k = usageKey(e.target);
      if (!k) return;
      const m = todayISO().slice(0, 7);
      const all = usageLoad();
      all[m] = all[m] || {};
      all[m][k] = (all[m][k] || 0) + 1;
      const keep = Object.keys(all).sort().slice(-6);   // 留最近 6 個月
      Object.keys(all).forEach((x) => { if (!keep.includes(x)) delete all[x]; });
      localStorage.setItem(USAGE_KEY, JSON.stringify(all));
    } catch (err) { /* 無痕模式或存不下：不影響按鈕本身 */ }
  }
  window.usageKey = usageKey;   // 測試用
  function deviceLabel() {
    let id = '';
    try { id = localStorage.getItem(DEVICE_KEY) || ''; if (!id) { id = Math.random().toString(36).slice(2, 8); localStorage.setItem(DEVICE_KEY, id); } } catch (e) { id = 'x'; }
    const ua = navigator.userAgent || '';
    const kind = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : '裝置';
    const app = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone ? 'App' : '瀏覽器';
    return `${kind}-${app}-${id}`;
  }
  /*
   * 成交客戶身上看得到的公開訊號（版本 493；使用者 12/06「全部都做」：成交要記進系統、覆盤算得到）。
   * 11 月成交多半不是從名單打來的（12/05 比對 15 家只有 4 家在公開名單上），照「從哪份名單來」算不出什麼；
   * 改成看成交的公司現在在公開資料上有哪些訊號，累積之後才知道哪種訊號跟業績有關。只回訊號名稱，不帶公司。
   */
  function publicTagsOf(v) {
    const tax = String(v.taxId || '').replace(/\D/g, '');
    const tags = new Set();
    try {
      if (tax.length === 8 && window.Chattel) {
        if (window.Chattel.repeatBorrowOf && window.Chattel.repeatBorrowOf(tax)) tags.add('循環借款');
        if (window.Chattel.peerLenderOf && window.Chattel.peerLenderOf(tax)) tags.add('跟同業借');
        if (window.Chattel.lenderCountOf && window.Chattel.lenderCountOf(tax) >= 2) tags.add('動保 2 家以上金主');
        if ((v.chattel || []).length) tags.add('有動保');
      }
      const pcc = tax.length === 8 && window.Pcc && window.Pcc.lookup ? window.Pcc.lookup(tax) : null;
      if (pcc) tags.add(pcc.awards >= 3 ? '經常得標' : '得標過');
      if (v.bought) tags.add('剛買廠房');
      (v.pubEvents || []).forEach((e) => {
        const l = String(e.label || '');
        tags.add(/補助/.test(l) ? '拿到補助' : /^正在蓋|剛蓋好$/.test(l) ? '新廠／新建物' : /^多了/.test(l) ? '新據點' : /^徵才擴編/.test(l) ? '徵才擴編' : l);
      });
      // 目標行業（版本 491 的 targetIndOf；稅籍檔要先載好，網站開著時找名單會載，沒載就不標）
      if (tax.length === 8 && window.TaxInd && window.TaxInd.codeOf) { const t = targetIndOf({ key: tax, indCode: window.TaxInd.codeOf(tax) }); if (t) tags.add(`目標行業（${t}）`); }
    } catch (e) { console.error('成交客戶的公開訊號', e); }
    return [...tags].filter(Boolean);
  }
  window.publicTagsOf = publicTagsOf;   // 測試用

  /*
   * 補記成交日（版本 493）：使用者給的成交客戶（統編＋成交日；版本 497 起可帶 note＝來源與用途）由後台「名單放進使用者的資料」kind=deals 寫進來。
   * 只動使用者講明成交的那幾家的成交日，其他狀態不碰（別亂幫我標記）。名單上找不到的回報家數。
   */
  async function markDeals(rows) {
    const byTax = new Map();
    allViews().forEach((v) => { const t = String(v.taxId || '').replace(/\D/g, ''); if (t.length === 8) { if (!byTax.has(t)) byTax.set(t, []); byTax.get(t).push(v); } });
    const res = { set: 0, same: 0, missing: 0, bad: 0 };
    for (const r of rows || []) {
      const t = String((r && r.taxId) || '').replace(/\D/g, '');
      const d = String((r && r.dealWon) || '');
      // 怎麼來的（版本 501）：channel 給代號（resource、cosell…）或中文（公司資源戶、協銷…）都認得
      const chRaw = String((r && r.channel) || '').trim();
      const ch = CHANNEL_LABEL[chRaw] ? chRaw : (Object.keys(CHANNEL_LABEL).find((k) => CHANNEL_LABEL[k] === chRaw) || '');
      const okDate = /^\d{4}-\d{2}-\d{2}$/.test(d);
      if (t.length !== 8 || (!okDate && !ch)) { res.bad += 1; continue; }
      const vs = byTax.get(t);
      if (!vs) { res.missing += 1; continue; }
      for (const v of vs) {
        if (ch && v.channelSet !== ch) { await saveState(v.id, { channel: ch }); res.channeled = (res.channeled || 0) + 1; }
        if (!okDate) continue;
        if (v.dealWon === d) res.same += 1;
        else { await saveState(v.id, { dealWon: d }); res.set += 1; }
        /*
         * 成交的來源與用途（版本 497；使用者 12/06 逐家講了「公司資源戶／自己開發／協銷」與資金用途）：寫進訪談內容。
         * 12/05 匯入時寫的「2026/11/30 已成交（11 月業績）」是誤解（那 15 家是今年到現在的成交，不是 11 月單月），有那一行就換掉，沒有就加在最後。
         * 訪談內容是名單本身的欄位，同步時看 importedAt 新的贏，所以要一起往前推；名單新增日期照原本的留著。
         */
        const note = String((r && r.note) || '').trim();
        if (!note) continue;
        const rec = state.records.find((x) => x.id === v.id);
        if (!rec) continue;
        const old = String(rec.notesRaw || '');
        const lines = old.split('\n');
        const at = lines.findIndex((l) => /已成交（\d+ 月業績）/.test(l));
        if (at >= 0) lines[at] = note; else if (!old.includes(note)) lines.push(note);
        const next = lines.filter((l, i) => l || i < lines.length - 1).join('\n').replace(/^\n+/, '');
        if (next === old) continue;
        const upd = { ...rec, notesRaw: next, addedDate: rec.addedDate || v.addedDate || null, importedAt: Date.now() };
        await window.Store.saveRecords([upd]);
        Object.assign(rec, upd);
        res.noted = (res.noted || 0) + 1;
      }
    }
    if (res.noted) touch();
    return res;
  }
  window.markDeals = markDeals;

  /** 摘要：只有家數、比例、次數，沒有公司名稱、電話 */
  function buildSummary() {
    const views = allViews();
    const f = window.funnelStats(views);
    const month = (iso) => String(iso || '').slice(0, 7);
    const blank = () => ({ n: 0, called: 0, reached: 0, chance: 0, blocked: 0, meetings: 0 });
    const met = new Set(state.logs.filter(isVisitLog).map((l) => l.recordId));
    const isFresh = (v) => /^每日新名單/.test(String(v.source || ''));
    const logsByMonth = {};
    statLogs().forEach((l) => {
      const m = month(l.date); if (!m) return;
      const t = logsByMonth[m] || (logsByMonth[m] = { calls: 0, contacted: 0, meetings: 0 });
      t.calls += 1; if (l.outcome === 'contacted') t.contacted += 1; if (isVisitLog(l)) t.meetings += 1;
    });
    /*
     * 版本 570：每月的紀錄分開算（callStats）——撥出、沒接、有人接、講到老闆／財務／總機、不是通話的備註；
     * 再分每日新名單與其他名單。logsByMonth 照舊留著（以前的覆盤信拿它比），新的覆盤改看這份。只有則數。
     */
    const callsByMonth = {};
    {
      const buckets = {};
      const freshIds = new Set(views.filter(isFresh).map((v) => v.id));
      const ghostFresh = (l) => !!l.ghost && /^每日新名單/.test(String(l.ghostSrc || ''));   // 版本 627：刪掉的公司照它原本的來源分
      statLogs().forEach((l) => {
        const m = month(l.date); if (!m) return;
        const b = buckets[m] || (buckets[m] = { all: [], fresh: [], main: [] });
        b.all.push(l); (freshIds.has(l.recordId) || ghostFresh(l) ? b.fresh : b.main).push(l);
      });
      Object.keys(buckets).forEach((m) => { callsByMonth[m] = { ...callStats(buckets[m].all), fresh: callStats(buckets[m].fresh), main: callStats(buckets[m].main) }; });
    }
    const freshByMonth = {};
    views.filter((v) => /^每日新名單/.test(String(v.source || ''))).forEach((v) => {
      const m = month(v.addedDate); if (!m) return;
      const t = freshByMonth[m] || (freshByMonth[m] = blank());
      t.n += 1;
      if (v.blocked || (v.outcome && v.outcome !== 'new')) t.called += 1;
      if (v.outcome === 'contacted') t.reached += 1;
      if (v.chance === 'yes') t.chance += 1;
      if (v.blocked) t.blocked += 1;
      if (met.has(v.id)) t.meetings += 1;
    });
    // 每日新名單 vs 其他名單（版本 412）：整份的家數、打過、接通、約到拜訪；約訪再按紀錄的月份分兩邊
    const byList = { fresh: blank(), main: blank() };
    views.forEach((v) => {
      const t = isFresh(v) ? byList.fresh : byList.main;
      t.n += 1;
      if (v.blocked || (v.outcome && v.outcome !== 'new')) t.called += 1;
      if (v.outcome === 'contacted') t.reached += 1;
      if (v.chance === 'yes') t.chance += 1;
      if (v.blocked) t.blocked += 1;
      if (met.has(v.id)) t.meetings += 1;
    });
    const srcOf = new Map(views.map((v) => [v.id, isFresh(v) ? 'fresh' : 'main']));
    const meetByMonth = {};
    statLogs().forEach((l) => {
      if (!isVisitLog(l)) return;
      const m = month(l.date); if (!m) return;
      const t = meetByMonth[m] || (meetByMonth[m] = { fresh: 0, main: 0 });
      t[srcOf.get(l.recordId) || (l.ghost && /^每日新名單/.test(String(l.ghostSrc || '')) ? 'fresh' : 'main')] += 1;
    });
    /*
     * 版本 597：每月出門幾次，照約的那天算、同一組同一天算一次（跟名單頁本週／本月同一個算法）：
     * visits 拜訪（去過＋已排）、visitsDone 去過的；errands 庶務處理（收件、留名片、蓋章、送資料），不算拜訪；stood 放鳥，也不算拜訪。
     */
    const visitsByMonth = {};
    [['visits', visitTally(false)], ['errands', visitTally(true)], ['cards', visitTally('card')], ['stood', visitTally('stood')]].forEach(([k, list]) => list.forEach((x) => {
      const m = month(x.date); if (!m) return;
      const t = visitsByMonth[m] || (visitsByMonth[m] = { visits: 0, visitsDone: 0, errands: 0, cards: 0, stood: 0 });
      t[k] += 1; if (k === 'visits' && x.done) t.visitsDone += 1;
    }));
    views.forEach((v) => { if (v.dealWon) (isFresh(v) ? byList.fresh : byList.main).won = ((isFresh(v) ? byList.fresh : byList.main).won || 0) + 1; });
    /*
     * 成交從哪裡來（版本 479；使用者 12/05 給了 11 月成交的客戶，「你剛說的訊號都加進來」）：
     * 填了成交日的，依名單來源與「符合：」的訊號計數；營業額（電話上問到的）有記的，算幾家在 8,000 萬～3 億。只有家數，沒有公司名。
     * 累積幾十筆之後拿來看哪些公開線索真的帶來成交、刪掉沒用的。
     */
    const deals = { n: 0, byOrigin: {}, byChannel: {}, bySignal: {}, byPublic: {}, noPublic: 0, byMonth: {}, revenue: { n: 0, inRange: 0, below: 0, above: 0, wonInRange: 0 } };
    views.forEach((v) => {
      const wan = revenueOf(v).k / 10;   // 版本 692：沒自己填的用紀錄／送件表帶的
      if (wan > 0) {
        deals.revenue.n += 1;
        if (wan < 8000) deals.revenue.below += 1; else if (wan > 30000) deals.revenue.above += 1; else { deals.revenue.inRange += 1; if (v.dealWon) deals.revenue.wonInRange += 1; }
      }
      if (!v.dealWon) return;
      deals.n += 1;
      const o = freshOrigin(v) || (isFresh(v) ? '每日新名單（其他）' : '主力名單／自己找的');
      deals.byOrigin[o] = (deals.byOrigin[o] || 0) + 1;
      { const ch = CHANNEL_LABEL[v.channel] || '未填'; deals.byChannel[ch] = (deals.byChannel[ch] || 0) + 1; }
      const m = String(v.notesRaw || '').match(/符合：([^；\n]+)/);
      if (m) [...new Set(m[1].split('、').map(sigName).filter(Boolean))].forEach((sg) => { deals.bySignal[sg] = (deals.bySignal[sg] || 0) + 1; });
      dealDates(v).forEach((d) => { const mo = month(d); if (mo) deals.byMonth[mo] = (deals.byMonth[mo] || 0) + 1; });
      publicTagsOf(v).forEach((t) => { deals.byPublic[t] = (deals.byPublic[t] || 0) + 1; });
      if (!publicTagsOf(v).length) deals.noPublic += 1;
    });
    /*
     * 版本 496：分來源算（家數、打過、約到、成交）、長期追蹤幾家（依原因）、拜訪後開口要介紹的結果（每月：沒問／問了沒介紹／介紹了）。
     * 只有家數，沒有公司名。
     */
    const channels = {};
    views.forEach((v) => {
      const k = CHANNEL_LABEL[v.channel] || '未填';
      const c = channels[k] || (channels[k] = { n: 0, called: 0, met: 0, won: 0 });
      c.n += 1; if (v.lastDate) c.called += 1; if (everMet(v.id)) c.met += 1; if (v.dealWon) c.won += 1;
    });
    const watching = { n: views.filter((v) => v.watch).length, hit: views.filter((v) => v.watch && v.watchHits && v.watchHits.length).length };   // 版本 572：盯時機幾家、幾家現在有新事件
    const longTrack = { n: 0, byReason: {} };
    views.forEach((v) => { if (!v.longTrack) return; longTrack.n += 1; const k = LONG_REASONS[v.longTrack.reason][0]; longTrack.byReason[k] = (longTrack.byReason[k] || 0) + 1; });
    const askRefByMonth = {};
    statLogs().forEach((l) => {
      if (!l.askRef) return;
      const mo = month(l.date); if (!mo) return;
      const o = askRefByMonth[mo] || (askRefByMonth[mo] = { no: 0, asked: 0, gave: 0 });
      if (o[l.askRef] != null) o[l.askRef] += 1;
    });
    // 拒絕小抄（版本 546）：各句被說過幾次、後來約到幾次（同一通就約到的另計），每月幾則。不帶回法原文與公司名
    const objections = { byKey: {}, byMonth: {} };
    objOutcomes().forEach(({ log, met, same }) => {
      const k = objLabel(log.objection) || '其他';
      const o = objections.byKey[k] || (objections.byKey[k] = { n: 0, met: 0, sameCall: 0, replied: 0 });
      o.n += 1; if (met) o.met += 1; if (same) o.sameCall += 1; if (log.reply) o.replied += 1;
      const mo = month(log.date); if (mo) objections.byMonth[mo] = (objections.byMonth[mo] || 0) + 1;
    });
    // 每顆籤加進來的成效（版本 533）：只有從合併頁加、有 addChips 的；沒勾任何籤加的算「（沒按籤）」
    const byChip = {};
    views.forEach((v) => {
      if (!v.addChips) return;
      const list = v.addChips.chips.length ? [...new Set(v.addChips.chips)] : ['（沒按籤）'];
      list.forEach((c) => {
        const t = byChip[c] || (byChip[c] = { ...blank(), won: 0 });
        t.n += 1;
        if (v.blocked || (v.outcome && v.outcome !== 'new')) t.called += 1;
        if (v.outcome === 'contacted') t.reached += 1;
        if (v.chance === 'yes') t.chance += 1;
        if (v.blocked) t.blocked += 1;
        if (met.has(v.id)) t.meetings += 1;
        if (v.dealWon) t.won += 1;
      });
    });
    /*
     * 照挑進來當時的類別算（版本 547）：每家算在那一句的主類（A～D，背景另算），也另外算「中了幾類」。
     * 每個月一份，一個月後覆盤看得到哪一類真的約得到。只有家數，沒有公司名。
     */
    const byLayer = {};
    views.forEach((v) => {
      const w = pickWhyOf(v);
      if (!w) return;
      const mo = month(w.date) || '日期不明';
      const keys = [w.layer ? `${w.layer} ${window.Why.labelOf(w.layer)}` : '背景', `中 ${(w.layers || []).length >= 2 ? '2 類以上' : `${(w.layers || []).length} 類`}`];
      const bucket = byLayer[mo] || (byLayer[mo] = {});
      keys.forEach((k) => {
        const t = bucket[k] || (bucket[k] = { ...blank(), won: 0 });
        t.n += 1;
        if (v.blocked || (v.outcome && v.outcome !== 'new')) t.called += 1;
        if (v.outcome === 'contacted') t.reached += 1;
        if (v.chance === 'yes') t.chance += 1;
        if (v.blocked) t.blocked += 1;
        if (met.has(v.id)) t.meetings += 1;
        if (v.dealWon) t.won += 1;
      });
    });
    /*
     * 自己加入時打的「為什麼挑這家」（版本 764）：一家一列——哪天加的、那一句、從哪一頁加的，後來打了沒、講到話沒、約到沒、成交沒。
     * 不帶公司名與統編；累積一個月後拿來看哪種理由約得到，再改每日新名單的挑法。
     */
    const myWhy = views.filter((v) => v.myWhy).sort((a, b) => String(a.myWhy.date).localeCompare(String(b.myWhy.date))).slice(-400).map((v) => ({
      date: v.myWhy.date, text: v.myWhy.text, from: String(v.source || '').replace(/-\d{4}-\d{2}-\d{2}.*$/, ''),
      called: !!(v.blocked || (v.outcome && v.outcome !== 'new')), reached: v.outcome === 'contacted', chance: v.chance === 'yes', blocked: !!v.blocked, meeting: met.has(v.id), won: !!v.dealWon,
    }));
    const selfAddedByMonth = {};
    views.forEach((v) => { if (!selfAdded(v)) return; const mo = month(v.addedDate) || '日期不明'; const t = selfAddedByMonth[mo] || (selfAddedByMonth[mo] = { n: 0, why: 0 }); t.n += 1; if (v.myWhy) t.why += 1; });
    const recent = (o) => Object.fromEntries(Object.keys(o).sort().slice(-6).map((k) => [k, o[k]]));
    return {
      generatedAt: new Date().toISOString(), version: APP_VERSION, device: deviceLabel(),
      customers: views.length, settings: { mainCap: mainCap(), newQuota: newQuota() },
      funnel: f, deals, channels, longTrack, watching, objections: { byKey: objections.byKey, byMonth: recent(objections.byMonth) }, deletes: delStats, askRefByMonth: recent(askRefByMonth), freshByMonth: recent(freshByMonth), logsByMonth: recent(logsByMonth), callsByMonth: recent(callsByMonth), byList, meetByMonth: recent(meetByMonth), visitsByMonth: recent(visitsByMonth),
      byChip, chipsByDay: chipLogLoad(), byLayer: recent(byLayer),
      myWhy, selfAddedByMonth: recent(selfAddedByMonth),
      usage: Object.fromEntries(Object.entries(usageLoad()).map(([m, o]) => [m, Object.fromEntries(Object.entries(o).filter(([k]) => usageKeyOk(k)))])),
    };
  }
  window.buildSummary = buildSummary;   // 測試用
  let summaryAt = 0;
  async function writeSummaryMaybe() {
    if (BACKEND_RUN) return;   // 後台沒有「使用」可記，服務帳號也不能新建檔
    if (!window.DriveSync.writeSummary || Date.now() - summaryAt < 30 * 60000) return;
    summaryAt = Date.now();
    // 版本 493：有成交的客戶才先載稅籍行業（4 MB 多，載過一次就留在記憶體），摘要的成交才標得出目標行業
    if (window.TaxInd && allViews().some((v) => v.dealWon)) await window.TaxInd.ensureData().catch(() => null);
    try { await window.DriveSync.writeSummary(`${window.DriveSync.SUMMARY_PREFIX}${deviceLabel()}.json`, buildSummary()); } catch (err) { console.warn('摘要檔寫不上去', err); }
  }

  /** 記完通話後過幾秒自動推上去，不要每按一次就打一次 API。 */
  function scheduleSync() {
    if (!window.DriveSync.isConfigured()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => runSync({ quiet: true }), 4000);
  }

  /* ---------------- 版本檢查 ---------------- */

  /*
   * 靜態主機連 index.html 本身都會被快取，所以就算資源網址帶了版本號，
   * 使用者還是可能停在舊版、看不到新功能。這裡另外抓一個永不快取的
   * version.json 來比對；不一致就提示更新，並用帶參數的網址重新載入，
   * 強迫瀏覽器重新抓 index.html。
   */
  /*
   * 檢查有沒有新版本（自動、安靜：每次開啟都跳「已是最新版」很吵）。
   *
   * 會做這件事是因為使用者多次遇到「我明明更新了，但畫面沒變」。實際上是
   * 瀏覽器拿快取的舊檔，而從畫面上完全看不出自己跑的是哪一版，只能瞎猜。
   */
  /* 離線快取（sw.js）：https 或本機才註冊；file:// 開的不行 */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!(location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || /\.localhost$/.test(location.hostname))) return;
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('離線快取註冊失敗', err));
  }
  registerServiceWorker();

  /** 打開網站、切回這個分頁時自動檢查有沒有新版（選單「檢查更新」那顆版本 314 拿掉，沒人按過） */
  async function checkForUpdate() {
    try {
      const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.version || data.version === APP_VERSION) return;
      // 換一個沒看過的網址，瀏覽器才會重新抓 index.html 而不是用快取
      const go = () => location.replace(`${location.pathname}?v=${encodeURIComponent(data.version)}`);
      /*
       * 沒在做事就直接換新版，不問（版本 315；三天按了 7 次「立即更新」）。
       * 正在做事（詳細頁、視窗、匯入開著，正在打字，商工登記在跑，正在同步）才跳提示條讓人自己按。
       */
      const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      const busy = BACKEND_RUN || !$('#drawer').hidden || !$('#editor').hidden || !$('#importer').hidden || typing || registryJob.running || !!document.querySelector('#btnSync.is-busy');
      /*
       * 已經換過這個版本的網址、載到的卻還是舊版（版本 611）：多半是網路慢、離線快取先給了存著的舊首頁。
       * 以前會再換一次同一個網址、又載到舊的、再換……一直轉。這種情況不自動換，改跳提示條讓人自己按。
       */
      let tried = ''; try { tried = new URLSearchParams(location.search).get('v') || ''; } catch (e) { tried = ''; }
      if (!busy && tried !== data.version) { go(); return; }
      const bar = $('#updateBar');
      bar.hidden = false;
      $('#btnUpdate').onclick = go;
      $('#btnUpdateLater').onclick = () => { bar.hidden = true; };
    } catch (err) {
      // 以 file:// 開啟或離線時抓不到，忽略即可
    }
  }

  /*
   * 徵信資料功能移除後，瀏覽器裡還留著它的資料庫（crm-db）。名單完全用不到，
   * 留著只是佔空間又沒有介面可以看，所以每台裝置第一次開到新版時清掉一次。
   * 其他分頁還開著舊版徵信頁時瀏覽器會擋住刪除，那就不記旗標，下次開再試。
   */
  function dropOldDossierDb() {
    try {
      if (localStorage.getItem('crm-db-dropped') === '1' || !window.indexedDB) return;
      const req = indexedDB.deleteDatabase('crm-db');
      req.onsuccess = () => {
        try { localStorage.setItem('crm-db-dropped', '1'); } catch (e) { /* 無痕模式 */ }
      };
    } catch (e) { /* 無痕模式或瀏覽器不給刪，下次再試 */ }
  }

  /* ---------------- 啟動 ---------------- */

  async function reload() {   // 同步拉下來、匯入後都走這條把名單重讀進來；window.reloadRecords 給測試模擬「別台裝置同步下來」
    touch();
    const [records, raw, states] = await Promise.all([
      window.Store.allRecords(), window.Store.rawLogs(), window.Store.allStates(),
    ]);
    state.records = records;
    state.logs = raw.filter((l) => !l.ghost);
    state.ghosts = raw.filter((l) => l.ghost);
    state.userStates = new Map(states.map((s) => [s.recordId, s]));
    await refreshDeleted();
  }
  window.reloadRecords = reload;   // 測試用

  /*
   * 刪掉的公司，各分頁一起藏（使用者：「挑進來的新名單如果我刪掉，請在其他分頁也都把他們隱藏起來，不然會重工」）。
   *
   * 刪客戶時本來就會寫公司排除（統編＋名稱的墓碑，跟著雲端同步），匯入與每日挑選都會跳過；
   * 但分頁上那家還是照列、還是「名單裡沒有」，看起來就像沒打過。這裡把排除清單讀成一份快取，
   * 分頁用 deletedCompany() 同步問，當成「藏起來」；在分頁按「放回來」就收回排除（liftCompany），
   * 跟選單「管理已排除的公司」做的是同一件事。
   */
  let deletedKeys = new Set();
  let delByOrigin = new Map();   // 來源 → { target, all }：最近 90 天從名單刪掉的（有記原因的，版本 326），同一家只算一次
  /*
   * 「不是目標」回饋到挑名單（版本 364；每月回報的自動化那項，使用者：「自動化跟小問題都照你說的做」）：
   * 刪掉時選「不是目標」的公司，行業記在墓碑上（版本 326 起）。同一個行業被標過兩次以上，挑新名單時那個行業
   * 排到跟顧問、投資業同一級（indRank 2）。是排序不是門檻；「每天打得完幾家」視窗會列出來。
   */
  let delByIndustry = new Map();   // 行業 → 最近 90 天「不是目標」的次數
  let delStats = { byMonth: {}, own: [] };   // 摘要檔用（版本 505）：每月各原因幾家、自己寫的原因原文
  async function refreshDeleted() {
    try {
      const tombs = (await window.Store.getTombstones()).companies || {};
      deletedKeys = new Set(Object.keys(tombs).filter((k) => tombs[k] !== undefined && !(tombs[k] && tombs[k].lifted)));
      const by = new Map(); const byInd = new Map(); const seen = new Set(); const since = Date.now() - 90 * 86400000;
      const byMonth = {}; const own = []; const seenAll = new Set(); const since6 = Date.now() - 186 * 86400000;
      Object.entries(tombs).forEach(([k, v]) => {
        if (!v || typeof v !== 'object' || v.lifted || !v.reason || !v.at || v.at < since6) return;
        const id = v.taxId ? `tax:${v.taxId}` : `name:${v.company || k}`;
        if (seenAll.has(id)) return; seenAll.add(id);
        const mo = isoOfMs(v.at).slice(0, 7);
        const o = byMonth[mo] || (byMonth[mo] = {});
        o[v.reason] = (o[v.reason] || 0) + 1;
        if (v.reason === 'own' && v.note) own.push({ date: isoOfMs(v.at), note: String(v.note).slice(0, 80) });
      });
      delStats = { byMonth, own: own.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 50) };
      Object.entries(tombs).forEach(([k, v]) => {
        if (!v || typeof v !== 'object' || v.lifted || !v.reason || (v.at || 0) < since) return;
        const id = v.taxId ? `tax:${v.taxId}` : `name:${v.company || k}`;
        if (seen.has(id)) return; seen.add(id);
        const ind = String(v.industry || '').trim();
        if (v.reason === 'target' && ind) byInd.set(ind, (byInd.get(ind) || 0) + 1);
        if (!v.src) return;
        const d = by.get(v.src) || { target: 0, all: 0 };
        d.all += 1; if (v.reason === 'target') d.target += 1;
        by.set(v.src, d);
      });
      delByOrigin = by; delByIndustry = byInd;
    } catch (e) { /* 讀不到就維持上一份 */ }
  }
  window.notTargetIndustries = () => [...delByIndustry.entries()].filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]);   // 設定視窗、測試用
  /**
   * 刪掉時選「不是目標」太多的來源：最近 90 天那個來源挑進來的裡面（還在名單上的＋刪掉的），
   * 「不是目標」占四成以上、至少 3 家 → 挑新名單時那個來源的候選排後面（排序不是門檻，使用者定的）。
   */
  function demotedOrigins() {
    const alive = new Map();
    allViews().forEach((v) => { const o = freshOrigin(v); if (o) alive.set(o, (alive.get(o) || 0) + 1); });
    const out = new Set();
    delByOrigin.forEach((d, o) => { const n = (alive.get(o) || 0) + d.all; if (d.target >= 3 && d.target / n >= 0.4) out.add(o); });
    return out;
  }
  window.demotedOrigins = () => [...demotedOrigins()];   // 測試用
  // 版本 611：合併頁一次問上萬家，跟 Normalize.companyKeys 同一套鍵（統編、去空白的公司名），直接查不另外組陣列
  window.deletedCompany = (company, taxId) => {
    if (!deletedKeys.size) return false;
    const tax = String(taxId || '').replace(/\D/g, '');
    if (tax && deletedKeys.has(`tax:${tax}`)) return true;
    const name = String(company || '').replace(/\s/g, '');
    return !!name && deletedKeys.has(`name:${name}`);
  };
  window.liftCompany = async (company, taxId) => {
    const keys = window.Normalize.companyKeys({ company, taxId });
    if (!keys.length) return;
    await window.Store.liftCompanyTombstones(keys, { company, taxId: taxId || '' }, { force: true });
    await refreshDeleted();
    scheduleSync();
  };

  /*
   * 頂端搜尋欄跟著目前的分頁走（使用者：「這個搜尋欄，請幫我重設為僅限各分頁使用」）：
   * 重點推廣名單搜客戶；登記清冊、動產擔保這些分頁就轉給那一頁自己的關鍵字欄
   * （各頁的篩選面板裡本來就有一個，兩邊同步）；規則沒有東西可搜，停用。
   */
  const TAB_SEARCH = {
    all: { placeholder: '搜尋公司、統編、負責人、電話、地址、訪談內容…' },
    leads: { input: '#leads-q', placeholder: '搜尋登記清冊：公司、統編、代表人、地址、營業項目' },
    chattel: { input: '#chattel-q', placeholder: '搜尋動產擔保名單：公司、統編、金主、地址、登記編號' },
    listed: { input: '#listed-q', placeholder: '搜尋上市櫃公司：公司、代號、統編、董事長、地址、投資公司名稱' },
    biz: { input: '#biz-q', placeholder: '搜尋商行／企業社：名稱、統編、負責人、地址、行業' },
    trade: { input: '#trade-q', placeholder: '搜尋出進口廠商：名稱、英文名、統編、代表人、地址、電話' },
    nhi: { input: '#nhi-q', placeholder: '搜尋剛開始請人：名稱、統編、地址、行業、電話' },
    factory: { input: '#factory-q', placeholder: '搜尋新設工廠：名稱、統編、地址、行業、主要產品、電話' },
    industry: { input: '#industry-q', placeholder: '搜尋產業名單：名稱、統編、地址、類別、行業、電話' },
    pcc: { input: '#pcc-q', placeholder: '搜尋政府標案得標：名稱、統編、地址、標案名稱、招標機關、電話' },
    mix: { input: '#mix-q', placeholder: '搜尋新名單（九份合併）：名稱、統編、地址、電話、訊號' },
  };
  /** 切分頁時把頂端搜尋欄對齊那一頁：字、提示文字、能不能打 */
  function syncSearchBox() {
    const box = $('#search');
    const cfg = TAB_SEARCH[state.tab];
    box.disabled = !cfg;
    box.placeholder = cfg ? cfg.placeholder : '這個分頁沒有搜尋';
    if (!cfg) { box.value = ''; return; }
    if (!cfg.input) { box.value = state.search || ''; return; }
    const own = document.querySelector(cfg.input);
    box.value = own ? own.value : '';
  }
  function wireEvents() {
    let searchTimer = null;
    $('#search').oninput = (e) => {
      const value = e.target.value;
      const cfg = TAB_SEARCH[state.tab];
      if (cfg && cfg.input) {
        // 轉給那一頁自己的關鍵字欄；那一頁還沒載好就先放著，載好後 syncSearchBox 會對齊回來
        const own = document.querySelector(cfg.input);
        if (own && own.value !== value) { own.value = value; own.dispatchEvent(new Event('input', { bubbles: true })); }
        return;
      }
      clearTimeout(searchTimer);
      // 每打一個字就重算幾百筆會頓，等使用者停一下再算
      searchTimer = setTimeout(() => {
        state.search = value;
        state.limit = PAGE_SIZE;
        render();
      }, 120);
    };
    // 在分頁自己的關鍵字欄打字，頂端搜尋欄跟著；按那一頁的「清除篩選」也要跟著清
    document.addEventListener('input', (e) => {
      const cfg = TAB_SEARCH[state.tab];
      if (cfg && cfg.input && e.target && e.target.matches && e.target.matches(cfg.input) && $('#search').value !== e.target.value) $('#search').value = e.target.value;
    });
    document.addEventListener('click', (e) => {
      if (e.target && e.target.matches && e.target.matches('#leads-reset, #chattel-reset, #listed-reset, #biz-reset')) setTimeout(syncSearchBox, 0);
    });
    // 下拉的預設值跟 state 對齊，不然畫面顯示第一個選項、實際卻是另一種排序
    $('#sortBy').value = state.sort;
    $('#sortBy').onchange = (e) => { state.sort = e.target.value; render(); };
    $('#hideBlocked').onchange = (e) => { state.hideBlocked = e.target.checked; render(); };
    $('#hideDealing').checked = state.hideDealing;
    $('#hideDealing').onchange = (e) => { state.hideDealing = e.target.checked; try { localStorage.setItem('hide-dealing', e.target.checked ? '1' : '0'); } catch (err) { /* 無痕 */ } render(); };
    $('#btnMore').onclick = () => { state.limit += PAGE_SIZE; renderList(); };
    $('#fltIndustry').oninput = (e) => { state.filters.industry = e.target.value.trim(); state.limit = PAGE_SIZE; render(); };
    $('#btnResetFilters').onclick = () => {
      // 就地清空，不要換掉整個 state.filters 物件：chip 的 onclick 抓的是 Set 的參照，
      // 一旦換成新物件，按鈕改到的就是被丟掉的舊 Set，按下去完全沒反應。
      Object.values(state.filters).forEach((v) => { if (v instanceof Set) v.clear(); });
      applyDueQuick('');
      state.filters.industry = '';
      $('#fltIndustry').value = '';
      state.limit = PAGE_SIZE;
      render();
    };

    initFilterGroups();
    // 篩選面板（版本 383）：從右邊滑出來，按「更多篩選」開、按 ✕、點旁邊、Esc 關
    const setFilters = (open) => {
      $('#filters').classList.toggle('is-open', open);
      document.querySelector('.layout').classList.toggle('filters-open', open);
      $('#filtersBackdrop').hidden = !open;
      $('#btnFilters').setAttribute('aria-expanded', String(open));
    };
    $('#btnFilters').onclick = () => setFilters(!$('#filters').classList.contains('is-open'));
    $('#btnFiltersClose').onclick = () => setFilters(false);
    $('#filtersBackdrop').onclick = () => setFilters(false);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#filters').classList.contains('is-open')) setFilters(false); });

    $('#tabs').onclick = (e) => {
      const btn = e.target.closest('.tab');
      if (!btn || btn.id === 'btnFilters' || btn.classList.contains('tab-link') || btn.classList.contains('nav-link')) return;
      switchTab(btn.dataset.tab);
    };
    $('#subtabs').onclick = (e) => { const btn = e.target.closest('.subtab'); if (btn) switchTab(btn.dataset.tab); };

    $('#btnImport').onclick = () => { $('#importer').hidden = false; };
    $('#btnSync').onclick = () => runSync({ interactive: true });
    $('#btnSaveClientId').onclick = async () => {
      const id = $('#clientId').value.trim();
      if (!id) { toast('請貼上 Google 用戶端 ID'); return; }
      if (!/\.apps\.googleusercontent\.com$/.test(id)) {
        toast('用戶端 ID 看起來不對，應該以 .apps.googleusercontent.com 結尾');
        return;
      }
      window.DriveSync.setClientId(id);
      setSyncButton('idle');
      await runSync({ interactive: true });
    };
    // 寫進 Google 日曆（版本 606）：接上＝多要一個日曆權限（跳一次 Google 同意畫面），之後每次同步自動對帳
    $('#btnGcalOn').onclick = async () => {
      if (!window.DriveSync.isConfigured()) { toast('請先填 Google 用戶端 ID、接上雲端同步'); return; }
      const G = window.GCal;
      const before = { wanted: G.wanted(), nh: G.notHere() };
      G.setOn(true);   // 這台：開、清掉「這台不要寫」
      const r = await pushCalendar({ interactive: true, quiet: false });
      if (!r && (!G.isOn() || /沒有勾|拒絕|access_denied|取消/.test(gcalErr))) {
        // 沒接成：回到按之前的樣子（別台本來就接上的不動；本來都沒接的整個關掉）
        if (before.wanted) G.setNotHere(before.nh || '2'); else { await window.Store.setSetting('gcal-on', ''); G.setNotHere(''); }
        gcalErr = '';
      }
      renderGcalBox(); if (state.tab === 'cal') render();
    };
    $('#btnGcalNow').onclick = () => pushCalendar({ interactive: true, quiet: false });
    $('#btnGcalOff').onclick = () => {
      window.GCal.setOn(false); gcalErr = '';
      toast('這台裝置不再寫 Google 日曆；已經寫進去的留著（別台有接上的照樣會更新）');
      renderGcalBox(); if (state.tab === 'cal') render();
    };
    $('#btnSyncSignOut').onclick = () => {
      window.DriveSync.signOut();
      toast('已登出，下次同步會重新要求授權');
    };
    // Google 地圖金鑰也在這裡設（版本 315）：填一次，每日新名單沒電話的就自動補（autoPhones）。以前只有詳細頁找電話時才會問
    $('#btnSavePlacesKey').onclick = () => {
      const v = $('#placesKeyInput').value.trim();
      if (!v) { try { localStorage.removeItem(PLACES_KEY); } catch (e) { /* 無痕 */ } toast('已清除金鑰，新名單不再自動補電話'); return; }
      if (!/^AIza[0-9A-Za-z_-]{20,}$/.test(v)) { toast('金鑰看起來不對，應該以 AIza 開頭'); return; }
      try { localStorage.setItem(PLACES_KEY, v); } catch (e) { toast('這個瀏覽器不讓網頁存東西'); return; }
      toast('已儲存金鑰，之後每天的新名單沒電話的會自動補');
      render();
    };
    $('#btnPlacesHelp').onclick = () => { $('#syncSetup').hidden = true; openPlacesSetup(); };
    // 匯入視窗把四種新增方式集中在一起：檔案、104 截圖、貼上整列、手動輸入
    $('#importer').addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-act]');
      const act = btn && btn.dataset.act;
      if (!act) return;
      if (act === 'paste-customer') { $('#importer').hidden = true; openPasteImport(); }
      if (act === 'new-customer') { $('#importer').hidden = true; openNewCustomer(); }
    });
    /*
     * 「新公司」分頁的「加入客戶名單」：把篩好的清冊組成 CSV 檔，走跟拖檔案進來一模一樣的
     * 匯入流程（認出是登記清冊 → 問條件 → 略過重複）。只開這一個口，不另寫匯入邏輯。
     */
    window.importLeadsFile = async (file) => {
      // 版本 596：不再跳出「新增客戶名單」視窗（它會蓋在剛打開的詳細頁上面，還要畫欄位檢查）；各分頁自己有提示、單家會打開那一筆
      await importFiles([file]);
      // 版本 595：加進來的馬上查商工登記（負責人、資本額、地址…），不等隔天後台（背景跑）
      checkAddedBacklog(state.records.filter((r) => r.source === file.name).map((r) => r.id));
      // 加進來的沒電話：用統編對公開資料（出進口廠商電話表、標案、健保、工廠、產業、電子發票）補（背景跑）
      // 版本 409：以前只有清冊、動保、商行那幾頁的檔名才補，新設工廠、產業名單、標案、上市櫃那幾頁加的就漏了
      // （使用者 11/06 截圖：標案頁有這家的手機，名單裡那筆卻空的：「他的手機怎麼沒有自動貼上」）。改成每一份匯入都補。
      tradePhones(file.name).catch((e) => console.error('公開資料補電話失敗', e));
      // 版本 764：自己一家一家加的，問一句為什麼挑它（整批加的、每日新名單不問；不填不擋）
      if (SELF_ADDED_RE.test(file.name)) {
        const added = state.records.filter((r) => r.source === file.name);
        if (added.length === 1) askMyWhy(added[0].id);
      }
    };
    /*
     * 動產擔保名單分頁（chattel.js）要知道哪些公司已經在名單上、以及點一下打開那一筆。
     * 只給它讀 allViews（有快取）與 openDetail，名單的邏輯還是全在這裡。
     */
    window.customerViews = () => allViews();
    window.dueTodayNames = () => dueToday().map((r) => r.company);   // 測試用（版本 450）
    /*
     * 各分頁「加入」用的檔名（版本 422）：同一天從同一頁分兩次各加一家，檔名都是「來源-日期-1家.csv」，
     * 第二次匯入照「同名重匯＝更新」把第一次那家整批換掉（test-hiring 抓到：合併頁加了子一再加卯四，子一就不見）。
     * 名單裡已有同名來源就在後面接 -2、-3。
     */
    window.uniqueSourceName = (name) => {
      const have = new Set(state.records.map((r) => String(r.source || '')));
      if (!have.has(name)) return name;
      const base = name.replace(/\.csv$/i, '');
      let i = 2;
      while (have.has(`${base}-${i}.csv`)) i += 1;
      return `${base}-${i}.csv`;
    };
    window.dailyFeed = dailyFeed;   // 後台（feed-drive.mjs 用無頭瀏覽器開網站挑新名單）、測試用
    window.runSync = runSync;
    window.openCustomer = (id) => openDetail(id);
    window.openCustomerLog = (id) => openDetail(id, { log: true });   // 各來源分頁「已在名單　📝 記錄」
    // 統編或名稱（台／臺、空白不計，跟匯入比對重複同一套）找名單上那一家：找名單的分頁加一家時其實早就在名單上，就打開這一筆
    window.findCustomer = (name, taxId) => {
      const tk = taxKey({ taxId }); const nk = nameKey({ company: name });
      const views = allViews();
      return (tk && views.find((v) => taxKey(v) === tk))
        || (nk && views.find((v) => nameKey(v) === nk && !(tk && taxKey(v) && taxKey(v) !== tk))) || null;
    };
    // 加進來的新名單要排哪一天（照上限與新名單額度）；每日自動挑用的靜默匯入（不開匯入抽屜）
    window.planNewDates = planNewDates;
    // 找名單各分頁（含合併頁）加入的，下次聯絡日一律填加入當天（版本 590；使用者 2026/12/21）
    window.addedNextDates = (n) => Array.from({ length: n }, () => todayISO());
    window.planDailyCap = planDailyCap;   // 測試用
    window.importQuiet = (file) => importFiles([file]);
    $('#btnPick').onclick = () => $('#filePick').click();
    $('#filePick').onchange = (e) => {
      const files = [...e.target.files];
      // 清空選擇，否則再選同一個檔案更新名單時不會觸發 change
      e.target.value = '';
      importFiles(files);
    };
    // 手機相簿：使用者的 104 截圖都在手機上，這條路要一按就開相簿
    $('#btnShotPick').onclick = () => $('#shotPick').click();
    $('#shotPick').onchange = (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      importFiles(files);
    };

    const dz = $('#dropzone');
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => {
      e.preventDefault(); dz.classList.add('is-over');
    }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => {
      e.preventDefault(); dz.classList.remove('is-over');
    }));
    dz.addEventListener('drop', (e) => importFiles(e.dataTransfer.files));

    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeOverlays();
      if (!e.target.closest('#menu') && !e.target.closest('#btnMenu')) $('#menu').hidden = true;
    });
    // 「進階」每次打開選單都是收著的：外面只看到每天會用的那幾項
    const menuMore = (open) => {
      $('#menuMore').hidden = !open;
      const t = $('#menu [data-act="menu-more"]');
      t.textContent = open ? '進階 ▾' : '進階 ▸';
      t.setAttribute('aria-expanded', String(open));
    };
    // 版本 732、736：這台電腦的背景怎麼動（index.html 開頭讀 motion-mode；Windows 沒選過＝自動：看名單時停、沒在用才動）
    const motion = () => { const c = document.documentElement.classList; return c.contains('is-lite') ? 'still' : c.contains('is-auto') ? 'auto' : 'move'; };
    $('#btnMenu').onclick = () => { menuMore(false); $('#menu [data-act="motion"]').textContent = { auto: '畫面動態：自動（看名單時停）', move: '畫面動態：一直動', still: '畫面動態：關' }[motion()]; $('#menu').hidden = !$('#menu').hidden; };
    $('#menu').onclick = async (e) => {
      const act = e.target.dataset && e.target.dataset.act;
      if (!act) return;
      if (act === 'menu-more') { menuMore($('#menuMore').hidden); return; }
      $('#menu').hidden = true;
      if (act === 'export-xlsx') exportMenu();
      if (act === 'motion') { try { localStorage.setItem('motion-mode', { auto: 'move', move: 'still', still: 'auto' }[motion()]); } catch (err) { /* 存不了就只換這一次 */ } window.location.reload(); return; }
      if (act === 'mascot') { openMascot(); return; }
      if (act === 'stickers') { if (window.Effects) window.Effects.book(); return; }
      if (act === 'month-sheet') { openMonthSheet(); return; }   // 版本 609
      if (act === 'sync-setup') {
        $('#clientId').value = window.DriveSync.clientId();
        $('#placesKeyInput').value = placesKey();
        $('#syncSetup').hidden = false;
        renderGcalBox();
        showSyncTime().then((at) => {
          $('#syncStatus').textContent = at
            ? `上次同步：${new Date(at).toLocaleString('zh-TW')}`
            : '尚未同步過';
        });
      }
      if (act === 'new-customer') openNewCustomer();
      if (act === 'leads') { switchTab('leads'); return; }
      if (act === 'chattel') { switchTab('chattel'); return; }
      if (act === 'registry') { openRegistryUpdate(); return; }
      if (act === 'backups') { await openBackups(); return; }
      if (act === 'day-load') { openDayLoad(); return; }
      if (act === 'reads') { openReads(); return; }
      if (act === 'rules') { switchTab(act); return; }
      if (act === 'spread-undo') { await undoSpread(); return; }
      /*
       * 排除名單要看得到也收得回來。
       *
       * 自動剔除很好用，但只要使用者哪天想重新接觸某家公司，就會變成
       * 「匯進去卻沒出現」——這種無聲的擋掉比不擋還糟。列出來、一鍵收回。
       * 同一家公司會有統編和公司名兩個鍵，收回時要一起拿掉。
       */
      // 一家一列：公開資料查到電話的排最前面、可以直接放回名單（見 openExcluded）
      if (act === 'excluded') { await openExcluded(); return; }
      if (act === 'wipe') {
        const synced = window.DriveSync.isConfigured();
        const total = state.records.length;
        const logs = state.logs.length;
        if (!total && !logs) { toast('名單已經是空的'); return; }
        const ok1 = await askConfirm(`確定要清空所有名單嗎？\n\n共 ${total} 筆客戶、${logs} 則通話紀錄。`
          + (synced ? '\n\n你有開雲端同步：清除會傳到所有裝置，雲端那份也會一起清掉。' : '')
          + '\n\n此動作無法復原。按確定後會先自動下載一份備份。');
        if (!ok1) return;
        // 不可逆又會傳到所有裝置的動作，先留一份備份再動手
        download(`電話推廣名單備份_清空前_${todayISO()}.json`,
          JSON.stringify(await window.Store.exportAll()), 'application/json');
        const ok2 = await askConfirm('備份已開始下載。\n\n再確認一次：真的要清空全部名單嗎？', { danger: true, okText: '清空' });
        if (!ok2) return;
        const gone = await window.Store.wipe();
        await reload(); render();
        toast(`已清除 ${gone.records} 筆客戶、${gone.logs} 則通話紀錄`);
        // 立刻同步，讓墓碑上雲端；不然要等下一次自動同步，中間別台裝置會先把舊資料推上去
        if (synced) runSync({ quiet: true });
      }
    };
    $('#jsonPick').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const incoming = JSON.parse(await file.text());
        if (!incoming || !Array.isArray(incoming.records)) throw new Error('備份檔格式不正確');
        const merged = window.DriveSync.mergeDumps(await window.Store.exportAll(), incoming);
        await window.Store.replaceAll(merged);
        await reload(); render();
        toast(`已合併備份：共 ${merged.records.length} 筆客戶、${merged.logs.length} 則通話紀錄`);
      } catch (err) {
        toast(`還原失敗：${err.message}`);
      }
      e.target.value = '';
    };

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeOverlays();
      if (e.key === '/' && document.activeElement !== $('#search')) {
        e.preventDefault();
        $('#search').focus();
      }
    });
  }

  /*
   * 切分頁：分頁列、選單、網址（?tab=leads）都從這裡走，狀態才會一致。
   * 分頁列只有「重點推廣名單」「找名單」（使用者：分頁在版面上有點多）：名單來源是「找名單」底下的第二排（#subtabs）：
   * 合併頁＋七份名單＋上市櫃。state.tab 還是那幾個 key，各分頁、搜尋欄、?tab= 都不用改；按「找名單」就回到上次看的那個來源。
   * 規則從右上選單進，分頁列不亮。（版本 314 拿掉統計、剛開電子發票的獨立頁，原本的第三排併成一排；上市櫃留著排最後）
   */
  const SOURCE_TABS = ['mix', 'leads', 'chattel', 'biz', 'trade', 'nhi', 'factory', 'industry', 'pcc', 'listed'];
  // 版本 327：第二排只剩合併、商行、上市櫃三個按鈕；其他六頁沒有按鈕（?tab= 與測試還開得到），「找名單」只記得這三個
  const SHOWN_SOURCE_TABS = ['mix', 'listed'];   // 商行那頁版本 416 收掉（找名單只剩合併頁、上市櫃；商行在合併頁裡）
  function switchTab(tab, opts) {
    if (tab === 'sources') { let last = ''; try { last = localStorage.getItem('sources-last') || ''; } catch (e) { last = ''; } tab = SHOWN_SOURCE_TABS.includes(last) ? last : 'mix'; }
    if (!(tab === 'all' || tab === 'cal' || tab === 'news' || tab === 'rules' || SOURCE_TABS.includes(tab))) return;
    // 版本 683：從新聞點進來的「只看相關公司」換分頁就清掉（不留一個看不到的篩選），只有從新聞點過來那一下留著
    if (!(opts && opts.keepNews)) { state.news = null; if (window.Mix && window.Mix.clearNews) window.Mix.clearNews(); }
    state.tab = tab;
    state.limit = PAGE_SIZE;
    const isSource = SOURCE_TABS.includes(tab);
    const top = tab === 'all' ? 'all' : tab === 'cal' ? 'cal' : tab === 'news' ? 'news' : isSource ? 'sources' : '';
    [...$('#tabs').children].forEach((b) => b.classList.toggle('is-active', !!top && b.dataset.tab === top));
    $('#subtabs').hidden = !isSource;
    [...$('#subtabs').children].forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
    if (SHOWN_SOURCE_TABS.includes(tab)) { try { localStorage.setItem('sources-last', tab); } catch (e) { /* 無痕 */ } }
    if (isSource && window.ensureSourcesLoaded) window.ensureSourcesLoaded();   // 卡片上的「🔗 也在」要其他頁的資料
    render();
    syncSearchBox();
    fxFire('page');   // 版本 581：換頁過場、卡片依序進場，只是畫面
    try { if (window.StreetFilm && window.StreetFilm.foot) window.StreetFilm.foot(); } catch (e) { /* 只是最底下那張圖 */ }   // 版本 669：每換一個分頁，最底下換一個場景
    scenePhotoNext(true);
  }
  window.switchTab = switchTab;   // 測試用：直接切到某個來源

  /**
   * 一次性復原：以前「已停業整批標禁止推廣」標的那些家。
   *
   * 版本 240–255 有一份停業表（稅籍停業／非營業中、健保投保單位註銷），名單上對到的會標「已停業」、
   * 一鍵整批標成禁止推廣。使用者發現那份資料不準（「這家客戶還是在營業中」），整個拿掉。
   * 當時每家都記了一則「已停業（…），整批標禁止推廣」的紀錄：把那則刪掉，狀態從剩下的紀錄推回來
   * （使用者：「並且恢復這些名單的狀態」）。當時被清掉的下次聯絡日沒有存底，盡量推：
   *   1. 剩下最近那則紀錄的內容寫了「10/20 再聯絡」這種日期，就用它（跟記通話時的補日期同一套）；
   *   2. 不然名單檔本來的下次聯絡日比最近聯絡日晚，就用檔案的；
   *   3. 都沒有就排今天，讓它回到「該回撥」那條線上，使用者打一通再排。
   * 跑過就記在這台裝置上，不重跑；別台裝置同步後那些紀錄已經不在了，也就不會再動。
   */
  const CLOSED_UNDO_KEY = 'closed-undo-done';
  async function undoClosedBatch() {
    try { if (localStorage.getItem(CLOSED_UNDO_KEY) === '1') return 0; } catch (e) { /* 無痕 */ }
    const batch = state.logs.filter((l) => /^已停業（.*），整批標禁止推廣$/.test(String(l.text || '')));
    const ids = new Set();
    for (const l of batch) {
      try { await window.Store.deleteLog(l.logId, l.uid); ids.add(l.recordId); } catch (err) { console.error('復原停業標記失敗', err); }
    }
    if (ids.size) {
      state.logs = await window.Store.allLogs();
      const today = todayISO();
      for (const id of ids) {
        const rest = state.logs.filter((l) => l.recordId === id).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        const last = rest[0];
        const mine = state.userStates.get(id);
        if (!mine || mine.outcome !== 'blocked') continue;
        const rec = state.records.find((r) => r.id === id) || {};
        const lastDate = last ? (last.date || '') : '';
        const found = last && last.text ? window.Normalize.findFollowUp(last.text, lastDate || today) : null;
        let next = found && found.iso ? found.iso : (rec.nextDate && rec.nextDate !== rec.lastDate && (!lastDate || rec.nextDate > lastDate) ? rec.nextDate : today);
        if (window.Holidays && next !== today) next = window.Holidays.nextWorkday(next).iso;
        await saveState(id, { outcome: last ? (window.Normalize.normalizeOutcome(last.outcome) || 'contacted') : 'new', lastDate, nextDate: next, pinDate: false, cold: '' });
      }
      touch();
      scheduleSync();
    }
    try { localStorage.setItem(CLOSED_UNDO_KEY, '1'); } catch (e) { /* 無痕 */ }
    return ids.size;
  }

  async function init() {
    // 深淺色切換拿掉了（使用者說用不到），一律跟著系統；以前手動選過的清掉，不然會永遠卡在那一色
    try { localStorage.removeItem('theme'); } catch (e) { /* 無痕模式 */ }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = `assets/vendor/pdfjs/pdf.worker.min.js?v=${APP_VERSION}`;
    $('#menuVersion').textContent = `版本 ${APP_VERSION}`;
    wireEvents();
    document.addEventListener('click', countUsage, true);   // 使用統計：只記按鈕上的字與次數
    if (window.Holidays && window.Holidays.ready) await window.Holidays.ready;   // 颱風假先讀進來，挑名單、重排才會跳過（版本 370）
    await reload();
    const undone = await undoClosedBatch();
    render();
    if (window.__bootOk) window.__bootOk();   // 名單畫出來了：把「還沒載入完成」那一行收掉（版本 449，index.html）
    if (undone) toast(`停業表拿掉了（資料不準）：之前整批標禁止推廣的 ${undone} 家已復原；下次聯絡日照紀錄裡寫的日期或名單檔的，推不出來的排今天`);
    if (BACKEND_RUN) {
      // 後台模式：什麼都不自己跑，等 feed-drive.mjs 照順序叫 runSync → dailyFeed → autoRebalance → runSync
    } else if (window.DriveSync.isConfigured()) {
      await showSyncTime();
      // 背景靜默同步，失敗就等使用者自己按；同步完才挑今天的新名單，另一台挑過的才看得到
      runSync({ quiet: true }).then(() => dailyFeed()).catch(() => dailyFeed()).then(() => autoRebalance()).catch(console.error)
        .then(() => phoneBackDaily()).catch(console.error);
    } else {
      dailyFeed().catch(console.error).then(() => autoRebalance()).catch(console.error)
        .then(() => phoneBackDaily()).catch(console.error);
    }
    // 跨過 0:00 沒關網站：每分鐘看一次，該挑就挑（挑過的那天只是讀一個設定就回來）；挑完再照上限重排（一天一次）
    // 跨日先拉一次雲端（版本 339）：網站開著一整天沒動就不會拉，用舊資料重排會把手機上改的下次聯絡日蓋掉
    let tickDay = todayISO();
    if (!BACKEND_RUN) setInterval(() => {
      const d = todayISO();
      const crossed = d !== tickDay; tickDay = d;
      (crossed && window.DriveSync.isConfigured() ? runSync({ quiet: true }).catch(() => null) : Promise.resolve())
        .then(() => dailyFeed()).catch(console.error).then(() => autoRebalance()).catch(console.error);
    }, 60000);
    /*
     * 沒人接住的失敗至少要讓使用者看到。
     *
     * 這個網站所有的寫入都是 async，只要某條路忘了 try，失敗就變成一個沒人看得到的
     * unhandled rejection：畫面沒反應、東西沒存到，使用者只會以為自己沒按到。
     * 逐一補 try 是對的，但漏掉一條就再來一次，所以這裡再加一層網子。
     */
    window.addEventListener('unhandledrejection', (e) => {
      const why = (e && e.reason && (e.reason.message || e.reason)) || '不明原因';
      console.error('有動作沒完成', e && e.reason);
      toast(`有個動作沒完成：${String(why).slice(0, 60)}。請重新整理再試一次。`);
    });
    prebuildRules();
    // 動保清冊：載好之後每家客戶的卡片才標得出「跟誰借錢、什麼時候到期」；抓不到就當沒有
    if (window.Chattel && window.Chattel.ensureData) {
      window.Chattel.ensureData().then(() => { chattelVersion += 1; render(); }).catch(() => {});
    }
    // 新設工廠：名單上的客戶剛登記工廠，卡片標 🏭（資料不用打開那一頁也先載）
    if (window.Factory && window.Factory.ensureData) {
      window.Factory.ensureData().then(() => { chattelVersion += 1; render(); }).catch(() => {});
    }
    // 政府標案得標：名單上的客戶剛得標，卡片標 🏆（版本 378）
    if (window.Pcc && window.Pcc.ensureData) {
      window.Pcc.ensureData().then(() => { chattelVersion += 1; render(); }).catch(() => {});
    }
    // 排除訊號（版本 481）：名單上的客戶是拒絕往來廠商、欠薪的，卡片標 ⚠
    if (window.Exclusion) window.Exclusion.ensureData().then(() => { chattelVersion += 1; render(); }).catch(() => {});
    // 工程款訴訟（版本 562）：名單上的客戶有告人或被告要工程款的，卡片標 ⚖
    if (window.Lawsuit) window.Lawsuit.ensureData().then(() => { chattelVersion += 1; render(); }).catch(() => {});
    // 版本 563：得標變多（名單卡片標 📊；營造廠可能升等跟著下面歐噴那份資料）
    if (window.Pcc && window.Pcc.ensureSurge) window.Pcc.ensureSurge().then(() => { chattelVersion += 1; render(); }).catch(() => {});
    // 版本 461：產業名單（補助、新商辦）、出進口、104 池子也在背景載——名單上的老客戶之後有新動靜才標得出「📈 有新變化」。晚幾秒再載，不擋開場
    setTimeout(() => {
      const again = () => { chattelVersion += 1; render(); };
      if (window.Industry && window.Industry.ensureData) window.Industry.ensureData().then(again).catch(() => {});
      if (window.Trade && window.Trade.ensureData) window.Trade.ensureData().then(again).catch(() => {});   // 只載資料，不畫那一頁
      if (window.Hire104 && window.Hire104.ensureData) window.Hire104.ensureData().then(again).catch(() => {});
      if (window.GovNews) window.GovNews.ensureData().then(again).catch(() => {});   // 版本 535：政府公告
      if (window.OpenFun) window.OpenFun.ensureData().then(again).catch(() => {});   // 版本 536
    }, 4000);
    checkForUpdate();
    dropOldDossierDb();
    // 查核欄位改版了：把「今天已經跑過」的記號清掉，馬上重查一次補上新欄位
    if (registryPref('registry-fields-rev') !== REGISTRY_FIELDS_REV) {
      registryPref('registry-fields-rev', REGISTRY_FIELDS_REV);
      registryPref('registry-auto-last', '');
    }
    autoRegistryTick();
    /*
     * 每分鐘看一次日期跳了沒，跨過 0:00 就自己開跑。
     *
     * 不用「算到下一個午夜的 setTimeout」是因為筆電闔上、手機鎖屏的時候計時器
     * 不會準時醒來，睡醒之後那個時間點早就過去了；每分鐘比一次日期最不會漏，
     * 而且日期沒跳的時候 maybeAutoRegistry 只是讀一個 localStorage 就回來。
     */
    setInterval(autoRegistryTick, 60000);
    checkReminders();
    setInterval(checkReminders, 30000);
    /*
     * 切回這個分頁時再檢查一次。
     *
     * 原本只在載入時檢查，但手機上把網站加到主畫面之後常常是同一個分頁一直開著，
     * 那就永遠不會再檢查——更新了也不知道。
     */
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      resumeCall();   // 剛才按了電話撥出去，回來就開那家的通話紀錄
      checkForUpdate();
      autoRegistryTick();   // 手機鎖了一整晚，解鎖回來就該補跑
      // 切回來先拉一次雲端（版本 349）：網站只在開啟、自己改東西、按同步時才拉，電腦手機交替用，另一台看到的是舊的；5 分鐘內同步過就不拉
      if (!BACKEND_RUN && window.DriveSync && window.DriveSync.isConfigured()) {
        window.Store.getMeta('lastSyncAt').then((at) => { if (Date.now() - (Number(at) || 0) > 5 * 60000) return runSync({ quiet: true }); return null; }).catch(() => null);
      }
    });
    window.addEventListener('focus', resumeCall);   // 電腦上按 tel: 跳去別的程式再回來
    if (!state.records.length) $('#importer').hidden = false;
    // 舊的獨立網站網址（leads/）轉過來會帶 ?tab=leads：直接開到新公司分頁
    const want = new URLSearchParams(location.search).get('tab') || location.hash.replace(/^#/, '');
    if (want === 'cal' || want === 'news' || SOURCE_TABS.includes(want)) {
      $('#importer').hidden = true;
      switchTab(want);
    }
  }

  init().catch((err) => {
    console.error(err);
    toast(`初始化失敗：${err.message}`);
    // 名單還沒畫出來就失敗：留一行不消失的，可以按重新載入（版本 449；名單已經出來的照舊只跳提示）
    if (window.__bootFail) window.__bootFail(`沒有啟動成功（${String(err && err.message || err).slice(0, 60)}），名單還沒顯示。請按重新載入。`);
  });
})();

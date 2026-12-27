/*
 * 特效（版本 576；使用者 2026/12/19「還有什麼東西能美化系統」「或特效」「看起來很酷的東西」，五項「都做」）。
 *
 *   1. 約到拜訪：灑彩帶、蓋「約到了！」，本週星星跳一下；剛好補滿這週目標就放煙火。
 *   2. 打完一通：蓋一個「第 N 通」的章滑走，三格海報「今天已打」跳一下。
 *   3. 頁首天色跟著時間走（早上晴天、中午藍天、下午夕陽、傍晚粉紫晚霞；都是亮的，不用黑），
 *      頁首那顆太陽隨今天打的通數往上升（SUN_FULL 通到頂）。
 *   4. 連續紀錄：連續幾個上班日都打到 STREAK_MIN 通以上，第一格右上角出現小火焰和天數。
 *      系統裡沒有「每天目標通數」這個設定，所以先用這兩個固定的數字；今天還沒打到不算斷，放假日跳過。
 *   5. 小動態（棕櫚樹搖、海浪動、按鈕按下去彈一下）在 app.css；這裡不管。
 *
 * 版本 581（使用者 2026/12/19「我想再加特效跟外觀」，八項裡「8不做，其他做」；音效不做）：
 *   6. 吉祥物有反應：打完一通跳一下、約到拜訪轉一圈、被拒絕晃一晃打氣、放著 90 秒沒動打瞌睡（一碰就醒）。
 *   7. 數字滾動：三格海報的家數、場數、分頁上的總數變了就像里程表滾過去。
 *   8. 換頁過場、卡片依序滑進來（只在換分頁、剛開的時候放一次；平常重畫名單不放，不然每打一個字都在飛）。
 *      詳細頁、視窗打開的滑入在 app.css。
 *   9. 被拒絕（結果按「拒絕」）：一道海浪輕輕沖上來又退下去，帶一句打氣的話，取代「第 N 通」的章。
 *  10. 貼紙簿：九張貼紙，照通數、連續紀錄、拜訪場數解鎖；全部從既有的紀錄算，不另外存進度
 *      （這台裝置只記「哪幾張已經恭喜過」，localStorage fx-stickers）。入口：名單頁最下面的小牌子、選單 → 進階。
 *  新加的動態一律只動 transform／opacity（由合成器跑，主執行緒忙也不卡）；自動化的瀏覽器、減少動態效果的裝置不放。
 *
 * 全部只是畫面：不寫任何資料、不改狀態、不擋點擊（蓋在上面的東西都 pointer-events: none，
 * 也不延後任何按鈕）。系統設定「減少動態效果」的裝置不放彩帶煙火，章與數字照常但不動。
 * 圖都是自己畫的（火焰、太陽、彩帶色塊），沒有用任何遊戲的標誌、字樣、人物。
 */
(function () {
  const STREAK_MIN = 10;   // 一天打到幾通算「有打」
  const SUN_FULL = 20;     // 打到幾通太陽升到最高
  const INK = '#2b1457';
  const COLORS = ['#ff5c98', '#ffd978', '#22bdb6', '#7a45d6', '#ff8a3c', '#ffffff'];
  const FOIL = ['#e9c46a', '#f6e3a1', '#c9a96a', '#f2b8a0', '#fff4d6', '#d9a441', '#ecc9c0'];   // 版本 690：金箔（香檳金、玫瑰金、象牙白）
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__forceMotion;   // 跟 hud-art.js 同一條：自動化的瀏覽器不放動態
  const still = () => AUTO || calm();
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const prevDay = (s) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); d.setDate(d.getDate() - 1); return iso(d); };
  const workday = (s) => {
    const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay();
    return window.Holidays ? window.Holidays.isWorkday(s) : (d !== 0 && d !== 6);
  };

  const Cine = () => window.Cinema || null;
  // 幾點是什麼天色
  function skyOf(date) {
    const h = date.getHours() + date.getMinutes() / 60;
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 15) return 'noon';
    if (h >= 15 && h < 17.5) return 'sunset';
    if (h >= 17.5 && h < 19) return 'dusk';
    return 'night';   // 版本 588：晚上 7 點後到清晨 5 點換成夜色（還是亮的紫藍），路燈、霓虹都亮著
  }
  // 連續幾個上班日打到 STREAK_MIN 通（今天還沒到不算斷；放假日跳過，放假日有打到也算一天）
  function streakOf(calls, today) {
    let n = 0; let d = today;
    if ((calls[d] || 0) >= STREAK_MIN) n += 1;
    for (let i = 0; i < 120; i += 1) {
      d = prevDay(d);
      const c = calls[d] || 0;
      if (c >= STREAK_MIN) n += 1;
      else if (workday(d)) break;
    }
    return n;
  }

  const FLAME = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 28" aria-hidden="true" focusable="false"><path d="M12,2 C13,8 20,10 20,18 A8,8 0 0 1 4,18 C4,14 6,12 7,9 C9,11 10,12 10,14 C12,11 12,6 12,2Z" fill="#ff8a3c" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M12,14 C13,17 16,18 16,21 A4,4 0 0 1 8,21 C8,19 10,18 12,14Z" fill="#ffd978"/></svg>`;

  let pending = { bump: false, star: false };
  let last = { calls: 0, week: 0, goalWeek: 5, today: '' };

  // 每次三格海報重畫完叫一次：天色、太陽、火焰、剛才欠的跳一下
  function refresh(s) {
    const root = document.documentElement;
    const now = new Date();
    const today = (s && s.today) || iso(now);
    const calls = (s && s.calls) || {};
    const n = calls[today] || 0;
    last = { calls: n, week: (s && s.week) || 0, goalWeek: (s && s.goalWeek) || 5, today };
    // 收工後（版本 584 儀式感）頁首整天維持夕陽
    root.dataset.sky = window.Rituals && window.Rituals.closedToday(today) ? 'sunset' : skyOf(now);
    if (window.Weather && window.Weather.street) window.Weather.street();   // 版本 588：三格海報裡的小街（海報重畫完再放回去）
    // 黃金時段（版本 582）：這個星期幾、這個小時是老闆最常自己接的時段 → 頁首亮金邊、吉祥物冒星星
    const gold = ((s && s.golden) || []).some(([wd, h]) => wd === now.getDay() && h === now.getHours());
    if (gold) root.dataset.golden = '1'; else delete root.dataset.golden;
    root.style.setProperty('--sun', String(Math.max(0, Math.min(1, n / SUN_FULL))));
    const streak = streakOf(calls, today);
    root.dataset.streak = String(streak);
    const a = document.querySelector('#hudBar .hud-a');
    if (a) {
      const old = a.querySelector('.fx-streak'); if (old) old.remove();
      if (streak >= 2) {
        const b = document.createElement('span');
        b.className = 'fx-streak';
        b.title = `連續 ${streak} 個上班日打到 ${STREAK_MIN} 通以上`;
        b.innerHTML = FLAME;   // 自己寫死的向量圖字串，沒有外來的內容
        const t = document.createElement('b'); t.textContent = String(streak);
        const u = document.createElement('i'); u.textContent = '天';
        b.append(t, u);
        a.append(b);
      }
      if (pending.bump) { const x = a.querySelector('.hud-sub > span:last-child'); if (x) x.classList.add('fx-bump'); }
    }
    if (pending.star) { const st = document.querySelector('#hudBar .hud-c .hud-stars, #hudBar .hud-c .hud-time'); if (st) st.classList.add('fx-bump'); }
    pending = { bump: false, star: false };
    if (Cine()) try { Cine().starsLine(last.week >= last.goalWeek && last.goalWeek > 0); comboChip(today); clockTick(); } catch (e) { console.error('電影感', e); }   // 版本 600：達標那週星星連成一條線
    try {
      roll(document.querySelector('#hudBar .hud-a b'), 'due');
      roll(document.querySelector('#hudBar .hud-c .hud-sub > span'), 'week');
      roll(document.querySelector('#countAll'), 'all');
      stickers(calls, (s && s.visits) || []);
      if (!started) { started = true; page(); }
    } catch (e) { console.error('特效', e); }
    if (waiting) { waiting.fresh = true; flush(); }
  }

  // ── 數字滾動：值變了才滾；滾完換回原本的純文字 ──
  const nums = {};
  function roll(node, key) {
    if (!node) return;
    const now = node.textContent;
    const old = nums[key];
    nums[key] = now;
    if (old === undefined || old === now || still() || node.querySelector('.fx-roll-in')) return;
    const up = (parseFloat(now) || 0) >= (parseFloat(old) || 0);
    const inner = document.createElement('span');
    inner.className = `fx-roll-in${up ? '' : ' is-down'}`;
    const a = document.createElement('span'); a.textContent = up ? old : now;
    const b = document.createElement('span'); b.textContent = up ? now : old;
    inner.append(a, b);
    node.textContent = '';
    node.classList.add('fx-roll');
    node.setAttribute('aria-label', now);
    node.append(inner);
    setTimeout(() => { if (inner.parentNode === node) node.textContent = now; node.classList.remove('fx-roll'); node.removeAttribute('aria-label'); }, 560);
  }

  // ── 換頁過場、卡片依序進場：在 <html> 掛 fx-page 不到一秒，動畫寫在 app.css ──
  let started = false; let pageTimer = 0;
  function page() {
    if (still()) return;
    const root = document.documentElement;
    root.classList.remove('fx-page'); void root.offsetWidth; root.classList.add('fx-page');
    if (started) { try { if (window.Depth) window.Depth.door(); } catch (e) { console.error('換頁', e); } }   // 版本 659：門滑開、內容往前推（第一次開不放）
    if (started && Cine()) Cine().sweep();   // 版本 600：換分頁一道光掃過（第一次開不掃）
    clearTimeout(pageTimer);
    pageTimer = setTimeout(() => root.classList.remove('fx-page'), 900);
  }

  // ── 吉祥物的反應 ──
  const MOODS = ['hop', 'spin', 'cheer', 'sleep'];
  function react(kind) {
    const m = document.querySelector('#mascot');
    if (!m || !m.querySelector('img')) return;
    MOODS.forEach((k) => m.classList.remove(`is-${k}`));
    void m.offsetWidth;
    m.classList.add(`is-${kind}`);
    if (kind !== 'sleep') setTimeout(() => m.classList.remove(`is-${kind}`), kind === 'spin' ? 1300 : 1000);
  }
  // 放著沒動 IDLE 毫秒就打瞌睡；一有動作就醒來跳一下。只記時間，不在每次滑動時碰畫面
  const IDLE = 90000;
  let lastActive = Date.now();
  const awake = () => {
    lastActive = Date.now();
    const m = document.querySelector('#mascot.is-sleep');
    if (m) react('hop');
  };
  if (typeof window !== 'undefined' && !AUTO) {
    ['pointerdown', 'keydown', 'scroll'].forEach((t) => window.addEventListener(t, awake, { passive: true, capture: true }));
    setInterval(() => {
      if (calm() || document.hidden || Date.now() - lastActive < IDLE) return;
      const m = document.querySelector('#mascot');
      if (m && m.querySelector('img') && !m.classList.contains('is-sleep')) react('sleep');
    }, 15000);
  }

  // ── 被拒絕：一道海浪輕輕沖上來又退下去，帶一句打氣的話 ──
  const CHEERS = ['沒關係，下一通會更好', '被拒絕一次，離約到又近一步', '他今天不需要，不代表以後不需要', '辛苦了，喝口水再打下一通', '浪會退，也會再來', '有打就有機會，繼續'];
  let cheerAt = Math.floor(Math.random() * CHEERS.length);
  const inkF = (x) => (typeof window !== 'undefined' && window.Film ? window.Film.ink(x) : x);   // 版本 635：劇場版畫法（film-art.js）
  const waveTile = (c) => `url("data:image/svg+xml,${encodeURIComponent(inkF(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 30" preserveAspectRatio="none"><path d="M0,30 V16 Q15,2 30,16 T60,16 T90,16 T120,16 V30Z" fill="${c}"/><path d="M0,16 Q15,2 30,16 T60,16 T90,16 T120,16" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`))}")`;
  function comfort() {
    if (!document.body) return;
    cheerAt = (cheerAt + 1) % CHEERS.length;
    const d = document.createElement('div');
    d.className = 'fx-tide'; d.setAttribute('aria-hidden', 'true');
    if (!still()) {
      [['#7ad9d2', 'fx-tide-b'], ['#22bdb6', 'fx-tide-a']].forEach(([c, cls]) => {
        const w = document.createElement('i'); w.className = cls;
        w.style.backgroundImage = `${waveTile(c)}, linear-gradient(transparent 29px, ${c} 29px)`;
        d.append(w);
      });
    }
    const t = document.createElement('span'); t.textContent = CHEERS[cheerAt];
    d.append(t);
    if (Cine()) Cine().dress.comfort();   // 版本 600：四角壓成海藍、慢慢退（不加黑邊）
    document.body.append(d);
    setTimeout(() => d.remove(), 2800);
  }

  /*
   * ── 貼紙簿 ──
   * 九張都從既有的紀錄算（每天的通數、拜訪的日期），不另外存進度，換裝置也一樣。
   * 圖用 hud-art.js 原本那九張自己畫的貼紙。
   */
  const BOOK = [
    ['sun', '開張', '打出第一通', (t) => t.total >= 1],
    ['pop', '火力全開', `一天打到 ${SUN_FULL} 通`, (t) => t.maxDay >= SUN_FULL],
    ['drink', '三天不斷', `連續 3 個上班日打到 ${STREAK_MIN} 通`, (t) => t.best >= 3],
    ['surf', '一週不斷', `連續 5 個上班日打到 ${STREAK_MIN} 通`, (t) => t.best >= 5],
    ['flamingo', '兩週不斷', `連續 10 個上班日打到 ${STREAK_MIN} 通`, (t) => t.best >= 10],
    ['ball', '五百通', '累積打了 500 通', (t) => t.total >= 500],
    ['umbrella', '第一場', '約到第一場拜訪', (t) => t.visits >= 1],
    ['shades', '本週達標', '有一週拜訪排滿目標', (t) => t.weeksHit >= 1],
    ['island', '月月達標', '有四週拜訪排滿目標', (t) => t.weeksHit >= 4],
  ];
  const nextDay = (s) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); d.setDate(d.getDate() + 1); return iso(d); };
  function tally(calls, visits, goalWeek) {
    const days = Object.keys(calls).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort();
    let total = 0; let maxDay = 0; let best = 0;
    days.forEach((d) => { total += calls[d]; if (calls[d] > maxDay) maxDay = calls[d]; });
    if (days.length) {
      let run = 0; let d = days[0]; const end = days[days.length - 1];
      for (let i = 0; i < 800 && d <= end; i += 1, d = nextDay(d)) {
        if ((calls[d] || 0) >= STREAK_MIN) { run += 1; if (run > best) best = run; } else if (workday(d)) run = 0;
      }
    }
    const weeks = {};
    visits.forEach((v) => { const x = new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10)); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); const k = iso(x); weeks[k] = (weeks[k] || 0) + 1; });
    const weeksHit = Object.values(weeks).filter((n) => n >= Math.max(1, goalWeek)).length;
    return { total, maxDay, best, visits: visits.length, weeksHit };
  }
  let owned = [];
  const SEEN_KEY = 'fx-stickers';
  function stickers(calls, visits) {
    const t = tally(calls, visits, last.goalWeek);
    owned = BOOK.filter((b) => b[3](t)).map((b) => b[0]);
    chip();
    let seen = null;
    try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null'); } catch (e) { seen = null; }
    const fresh = Array.isArray(seen) ? owned.filter((k) => !seen.includes(k)) : [];
    // 第一次（這台裝置還沒記過）不恭喜，免得一開就跳一排
    if (!Array.isArray(seen) || fresh.length) { try { localStorage.setItem(SEEN_KEY, JSON.stringify(owned.concat((seen || []).filter((k) => !owned.includes(k))))); } catch (e) { /* 無痕 */ } }
    if (fresh.length) setTimeout(() => unlocked(fresh[0], fresh.length), 1700);
  }
  const art = (k) => (window.HudArt && window.HudArt.sticker ? window.HudArt.sticker(k) : '');
  function unlocked(k, n) {
    const b = BOOK.find((x) => x[0] === k);
    if (!b || !document.body) return;
    const d = document.createElement('div');
    d.className = 'fx-newsticker'; d.setAttribute('aria-hidden', 'true');
    const im = document.createElement('img'); im.alt = ''; im.src = art(k);
    const t = document.createElement('span');
    const s1 = document.createElement('b'); s1.textContent = '新貼紙！';
    const s2 = document.createElement('i'); s2.textContent = `${b[1]}${n > 1 ? `（還有 ${n - 1} 張）` : ''}`;
    t.append(s1, s2);
    d.append(im, t, document.createElement('i'));
    d.lastChild.className = 'fx-shine';
    if (Cine()) Cine().dress.sticker();   // 版本 600：鏡頭光＋金粉
    document.body.append(d);
    setTimeout(() => d.remove(), 3200);
  }
  // 名單頁最下面的小牌子
  function chip() {
    const pane = document.querySelector('#paneList');
    if (!pane) return;
    let c = document.querySelector('#stickerChip');
    if (!c) {
      // 版本 584：貼紙簿旁邊多一個票根夾（rituals.js），兩個並排放在同一列
      const row = document.createElement('div');
      row.id = 'fxChips'; row.className = 'fx-chips';
      c = document.createElement('button');
      c.id = 'stickerChip'; c.type = 'button'; c.className = 'fx-book-chip';
      c.onclick = () => book();
      row.append(c);
      pane.append(row);
    }
    const txt = `貼紙簿 ${owned.length}/${BOOK.length}`;
    if (c.textContent !== txt) c.textContent = txt;
  }
  function book() {
    const host = document.querySelector('#editorBody'); const box = document.querySelector('#editor');
    if (!host || !box) return;
    host.textContent = '';
    const h = document.createElement('h2'); h.textContent = '貼紙簿';
    const p = document.createElement('p'); p.className = 'muted';
    p.textContent = `收集了 ${owned.length}/${BOOK.length} 張。通數、連續紀錄、拜訪場數到了就自動解鎖。`;
    const grid = document.createElement('div'); grid.className = 'fx-book';
    BOOK.forEach(([k, name, how]) => {
      const got = owned.includes(k);
      const cell = document.createElement('div'); cell.className = `fx-book-cell${got ? ' is-got' : ''}`;
      const im = document.createElement('img'); im.alt = ''; im.src = art(k);
      const n = document.createElement('b'); n.textContent = got ? name : '？？？';
      const w = document.createElement('small'); w.textContent = how;
      cell.append(im, n, w);
      grid.append(cell);
    });
    host.append(h, p);
    const R = window.Rituals;
    if (R) try { R.albumTop(host); } catch (e) { console.error('成就章', e); }   // 版本 584：第一頁是月份大章
    host.append(grid);
    if (R) try { R.albumBottom(host); } catch (e) { console.error('日出章', e); }
    box.hidden = false;
  }

  /*
   * ── 拜訪跳島地圖（版本 582）──
   * 本月目標幾場就幾座島，一場一島；吉祥物（他放的照片，沒放就是衝浪板貼紙）站在第 n 島。
   * 場數變多時從上一次的那島跳過來（只動 transform，跟其他新動態一樣）。去過的島有棕櫚樹、已排還沒去的是插旗、還沒到的淡淡的。
   */
  const isleSvg = (kind) => {
    const sand = kind === 'todo' ? '#f3e6cf' : '#ffd978';
    const sea = kind === 'todo' ? '#d7eeec' : '#7ad9d2';
    let top = '';
    if (kind === 'done') top = `<path d="M17,20 q1,-8 3,-12" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="M20,8 q-7,-3 -10,2 M20,8 q6,-4 10,1 M20,8 q-2,-6 -7,-6 M20,8 q3,-6 8,-5" fill="none" stroke="#17a08f" stroke-width="2.6" stroke-linecap="round"/>`;
    else if (kind === 'booked') top = `<path d="M18,20 v-15" stroke="${INK}" stroke-width="1.8"/><path d="M18,5 l9,3.5 l-9,3.5Z" fill="#ff5c98" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`;
    else if (kind === 'goal') top = `<path d="M18,20 v-16" stroke="${INK}" stroke-width="1.8"/><path d="M18,4 h10 v7 h-10Z" fill="#fff" stroke="${INK}" stroke-width="1.4"/><path d="M18,4 h3.3 v3.5 h-3.3Z M24.6,4 h3.3 v3.5 h-3.3Z M21.3,7.5 h3.3 v3.5 h-3.3Z" fill="${INK}"/>`;
    return `url("data:image/svg+xml,${encodeURIComponent(inkF(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 30"><ellipse cx="18" cy="26" rx="17" ry="3.5" fill="${sea}"/><path d="M5,25 q13,-12 26,0Z" fill="${sand}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>${top}</svg>`))}")`;
  };
  // 版本 645（使用者 2026/12/25「全部都換成3D規格」）：島換成 3D 算的小島貼紙（沙、海水、棕櫚，有光影）；
  // 已排還沒去的插一面布旗、目標那座插格子旗（細桿、布的明暗，沒有粗黑線）；還沒到的島淡淡的（CSS .is-todo）
  const flag3d = (goal) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><defs><linearGradient id="p" x1="0" x2="1"><stop offset="0" stop-color="#8d8f96"/><stop offset=".5" stop-color="#e8e9ee"/><stop offset="1" stop-color="#6d6f76"/></linearGradient><linearGradient id="f" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stop-color="${goal ? '#ffffff' : '#ff7aa8'}"/><stop offset=".55" stop-color="${goal ? '#e9e6f0' : '#e0346f'}"/><stop offset="1" stop-color="${goal ? '#c9c4d6' : '#a8174a'}"/></linearGradient></defs><rect x="17.2" y="3" width="1.3" height="17" rx=".6" fill="url(#p)"/><path d="M18.5,3.6 C22,2.6 24.5,5.2 29,4 L29,10.6 C24.5,11.8 22,9.2 18.5,10.2Z" fill="url(#f)"/>${goal ? '<path d="M18.5,3.6 C19.6,3.3 20.6,3.4 21.4,3.7 V6.9 C20.6,6.6 19.6,6.5 18.5,6.9Z M24.2,4.7 C25.8,4.8 27.3,4.5 29,4 V7.3 C27.3,7.8 25.8,8.1 24.2,8Z M21.4,6.9 C22.3,7.3 23.2,7.9 24.2,8 V11 C23.2,10.9 22.3,10.3 21.4,9.9Z" fill="#3a2a4e" opacity=".85"/>' : ''}<ellipse cx="17.9" cy="20.4" rx="2" ry=".6" fill="rgba(40,30,20,.3)"/></svg>`)}")`;
  // 版本 659（使用者 2026/12/25「本月跳島那個也沒做寫實嗎？」）：整條改成寫實海景——同一片海（天空海那張分層圖裁的），
  // 島是沙洲＋大道那種精算的棕櫚＋浪花圈與倒影（tools/real-art/build-isle.py），白天／黃昏／夜晚跟著天色（html[data-pano]）。
  const EVER = (() => { try { const sc = document.currentScript && document.currentScript.src; return (sc && sc.split('?v=')[1]) || ''; } catch (e) { return ''; } })();
  const seaTod = () => { const t = document.documentElement.dataset.pano; return t === 'day' || t === 'night' ? t : 'dusk'; };
  const isleReal = (i) => (window.Film && window.Film.real ? `assets/img/real/isle-${i % 3 === 1 ? 'b' : 'a'}-${seaTod()}.webp${EVER ? `?v=${EVER}` : ''}` : '');
  const isle3d = (kind, i) => {
    const isl = isleReal(i || 0);
    if (!isl) return '';
    const im = `url("${isl}")`;
    if (kind === 'booked') return `${flag3d(false)}, ${im}`;
    if (kind === 'goal') return `${flag3d(true)}, ${im}`;
    return im;
  };
  /*
   * ── 本月旅程（版本 687；使用者 2026/12/26「跳島我想要換別的主題，這個我不太喜歡，沒有讓我驚訝的感覺」，三個樣張裡選「丙 神秘旅程」）──
   * 本月目標幾場就幾站。每約到一場，就開到一個沒看過的地方：那一站是一大張風景（最下面那幾個場景的圖，白天／黃昏／夜晚都有），
   * 吉祥物站在裡面；走過的縮成小張留著；還沒到的全部蓋著問號，約到才揭曉。達標那一站固定是「煙火之夜」。
   * 每個月哪一站是哪裡不一樣（用年月洗牌，所以手機、電腦看到的同一套），事先看不出來。
   * 場數的算法沒動（跟「本月 N/目標」同一個數字）；只有寫實圖載得到時用這個，載不到照舊是原本的小島。
   * 都是不會動的圖；只有剛約到新的一場那一下（問號掀開、吉祥物跳一下）與煙火那一站（兩層交替亮，只動 opacity）會動。
   */
  const TRIP_KIND = [
    ['car', 'drive', ['海濱公路', '夕陽公路', '夜間公路']],
    ['palm', 'palms', ['樹下看海', '椰影黃昏', '夜裡的椰林']],
    ['isle', 'isles', ['無人沙洲', '黃昏沙洲', '星空沙洲']],
    ['boat', 'sea', ['白帆出航', '黃昏歸航', '月下夜航']],
    ['balloon', 'city', ['晴空熱氣球', '熱氣球升空', '夜空熱氣球']],
    ['city', 'city', ['海灣城市', '黃昏的海灣城市', '']],
    ['', 'hills', ['晴空遠山', '遠山落日', '遠山夜色']],
  ];
  const TRIP_TOD = ['day', 'dusk', 'night'];
  const tripImg = (f) => `assets/img/real/${f}.webp${EVER ? `?v=${EVER}` : ''}`;
  const TRIP_PLACES = (() => {
    const out = [];
    TRIP_KIND.forEach(([card, foot, names], k) => TRIP_TOD.forEach((t, j) => {
      if (!names[j]) return;   // 夜晚的海灣城市留給終點
      out.push({ name: names[j], tod: t, wide: `foot/${foot}-${t}`, thumb: card ? `card/${card}-${t}` : `foot/${foot}-${t}`, pos: k === 4 ? '88% 50%' : k === 5 ? '30% 50%' : '50% 50%', tpos: card ? '50% 50%' : '2% 50%' });
    }));
    return out;
  })();
  const TRIP_END = { name: '煙火之夜', tod: 'night', wide: 'foot/city-night', thumb: 'card/city-night', pos: '40% 50%', tpos: '50% 50%', end: true };
  /** 這個月第 i 站（1 起算）是哪裡；goal 那一站是煙火之夜，超過目標的接著排 */
  function tripPlace(i, goal, ym) {
    if (i === goal) return TRIP_END;
    let h = 2166136261; const key = String(ym || '');
    for (let k = 0; k < key.length; k += 1) { h ^= key.charCodeAt(k); h = Math.imul(h, 16777619); }
    let a = h >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const order = TRIP_PLACES.map((_, k) => k);
    for (let k = order.length - 1; k > 0; k -= 1) { const j = Math.floor(rnd() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    const idx = i < goal ? i - 1 : i - 2;
    return TRIP_PLACES[order[idx % order.length]];
  }
  let tripLast = null;
  function trip(o) {
    const goal = Math.max(1, Math.min(60, o.goal || 18));
    const n = Math.max(0, o.n || 0); const done = Math.max(0, Math.min(n, o.done || 0));
    const total = Math.max(goal, n);
    const ym = o.ym || (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
    const wrap = document.createElement('div'); wrap.className = 'isle-strip trip-strip';
    const row = document.createElement('div'); row.className = 'trip-row';
    const fresh = tripLast !== null && tripLast < n && !still();   // 剛約到新的一場：掀開那一下
    let nowEl = null;
    const mascot = () => {
      const me = document.createElement('span'); me.className = 'isle-me';
      const photo = (() => { try { return localStorage.getItem('mascot-photo') || ''; } catch (e) { return ''; } })();
      const im = document.createElement('img'); im.alt = ''; im.draggable = false;
      im.src = /^data:image\/(jpeg|png|webp);base64,/.test(photo) ? photo : (window.HudArt && window.HudArt.sticker ? window.HudArt.sticker('surf') : '');
      if (/^data:image\/jpeg/.test(photo)) me.classList.add('is-round');
      else if (/^data:image\/(png|webp)/.test(photo) && window.mascotShownUrl) { im.style.visibility = 'hidden'; window.mascotShownUrl(photo).then((u) => { if (u && im.src !== u) im.src = u; }).catch(() => {}).then(() => { im.style.visibility = ''; }); }
      me.append(im);
      return me;
    };
    if (n === 0) {   // 還沒出發：最前面一張大的，吉祥物等在那裡
      const f = document.createElement('i'); f.className = 'trip-f is-now is-start';
      const p = document.createElement('span'); p.className = 'trip-plate'; const b = document.createElement('b'); b.textContent = '還沒出發'; const sm = document.createElement('small'); sm.textContent = '約到第一場，第一站就揭曉'; p.append(b, sm);
      f.append(p, mascot()); row.append(f); nowEl = f;
    }
    for (let i = 1; i <= total; i += 1) {
      const f = document.createElement('i');
      const seen = i <= n; const now = i === n; const pl = tripPlace(i, goal, ym);
      const kind = i <= done ? 'done' : seen ? 'booked' : i === goal ? 'goal' : 'todo';
      f.className = `trip-f isle is-${kind}${seen ? ' is-seen' : ' is-q'}${now ? ' is-now' : ''}${i === goal ? ' is-end' : ''}${i > goal ? ' is-extra' : ''}`;
      f.dataset.i = i;
      if (seen) {
        f.style.backgroundImage = `url("${tripImg(now ? pl.wide : pl.thumb)}")`;
        f.style.backgroundPosition = now ? pl.pos : pl.tpos;
        f.title = `第 ${i} 站・${pl.name}${(o.labels && o.labels[i - 1]) ? `・${o.labels[i - 1]}` : ''}`;
        const num = document.createElement('em'); num.textContent = i; f.append(num);
        if (now) {
          if (pl.end) { const fw = document.createElement('span'); fw.className = 'trip-fw'; fw.append(document.createElement('i'), document.createElement('i')); f.append(fw); }
          const p = document.createElement('span'); p.className = 'trip-plate';
          const b = document.createElement('b'); b.textContent = pl.name;
          const sm = document.createElement('small'); sm.textContent = `第 ${i} 站${(o.labels && o.labels[i - 1]) ? `・${o.labels[i - 1]}` : ''}`;
          p.append(b, sm); f.append(p, mascot());
          if (fresh) { const veil = document.createElement('span'); veil.className = 'trip-veil'; veil.textContent = '?'; f.append(veil); f.classList.add('is-fresh'); }
          nowEl = f;
        }
      } else {
        const q = document.createElement('b'); q.textContent = i === goal ? '★' : '?'; f.append(q);
        f.title = i === goal ? '達標站：約滿才揭曉' : '還沒到：約到才揭曉';
      }
      row.append(f);
    }
    wrap.append(row);
    // 捲到現在這一站（手機上一排放不下）
    requestAnimationFrame(() => { if (nowEl) wrap.scrollLeft = Math.max(0, nowEl.offsetLeft - (wrap.clientWidth - nowEl.offsetWidth) / 2); });
    tripLast = n;
    return wrap;
  }
  window.__tripPlace = tripPlace;   // 測試用
  let isleLast = null;
  const ISLE0 = 34;   // 一座島的寬（px）；寫實海景那版是 52
  function islands(o) {
    const goal = Math.max(1, Math.min(60, o.goal || 18));
    const n = Math.max(0, o.n || 0); const done = Math.max(0, Math.min(n, o.done || 0));
    const total = Math.max(goal, n);
    const at = Math.min(n, total);
    const real = !!isleReal(0);
    if (real) return trip(o);   // 版本 687：寫實圖載得到 → 本月旅程（下面是載不到時原本的小島）
    const ISLE = real ? 52 : ISLE0;
    const wrap = document.createElement('div'); wrap.className = 'isle-strip';
    const row = document.createElement('div'); row.className = 'isle-row-art';
    if (real) { row.classList.add('is-sea'); row.style.backgroundImage = `url("assets/img/real/isle-sea-${seaTod()}.webp${EVER ? `?v=${EVER}` : ''}")`; }
    row.style.width = `${(total + 1) * ISLE + (real ? 20 : 0)}px`;
    for (let i = 0; i <= total; i += 1) {
      const d = document.createElement('i');
      const kind = i === 0 ? 'start' : i <= done ? 'done' : i <= n ? 'booked' : i === total ? 'goal' : 'todo';
      d.className = `isle is-${kind}`;
      d.style.left = `${i * ISLE}px`;
      d.style.backgroundImage = kind === 'start' ? 'none' : (isle3d(kind, i) || isleSvg(kind));
      if (kind !== 'start' && real) d.classList.add('is-3d', 'is-real');
      if (kind === 'start') d.textContent = '出發';
      row.append(d);
    }
    const me = document.createElement('span'); me.className = 'isle-me';
    const photo = (() => { try { return localStorage.getItem('mascot-photo') || ''; } catch (e) { return ''; } })();
    const im = document.createElement('img'); im.alt = '';
    im.src = /^data:image\/(jpeg|png|webp);base64,/.test(photo) ? photo : (window.HudArt && window.HudArt.sticker ? window.HudArt.sticker('surf') : '');
    if (/^data:image\/jpeg/.test(photo)) me.classList.add('is-round');
    else if (/^data:image\/(png|webp)/.test(photo) && window.mascotShownUrl) { im.style.visibility = 'hidden'; window.mascotShownUrl(photo).then((u) => { if (u && im.src !== u) im.src = u; }).catch(() => {}).then(() => { im.style.visibility = ''; }); }   // 版本 587：跟頁首同一張修過邊的
    me.append(im);
    const x = (i) => `translate3d(${i * ISLE}px, 0, 0)`;
    const from = isleLast === null || isleLast > at ? at : isleLast;
    me.style.transform = x(from);
    row.append(me);
    wrap.append(row);
    // 捲到吉祥物在的地方（手機上一排放不下）
    requestAnimationFrame(() => { wrap.scrollLeft = Math.max(0, at * ISLE - wrap.clientWidth / 2 + ISLE); });
    if (from !== at && !still()) {
      requestAnimationFrame(() => requestAnimationFrame(() => { me.classList.add('is-going'); me.style.transform = x(at); }));
    } else me.style.transform = x(at);
    isleLast = at;
    return wrap;
  }

  // 蓋章：畫面中間蓋一下就滑走，不擋點擊
  function stamp(text, kind) {
    const d = document.createElement('div');
    d.className = `fx-stamp${kind ? ` is-${kind}` : ''}`;
    d.setAttribute('aria-hidden', 'true');
    const s = document.createElement('span'); s.textContent = text;
    const fl = document.createElement('i'); fl.className = 'fx-stamp-flare';   // 版本 600：蓋下去那一下橫過一道鏡頭光
    d.append(fl, s);
    document.body.append(d);
    setTimeout(() => d.remove(), calm() ? 1200 : 1500);
  }

  // 彩帶與煙火：一張蓋滿畫面的畫布，放完自己拿掉
  function party(big, opt) {
    const slow = !!(opt && opt.slow);   // 版本 600：本週達標那下先慢動作，再回到正常速度
    if (calm() || !document.body) return;
    const cv = document.createElement('canvas');
    cv.className = 'fx-canvas';
    cv.setAttribute('aria-hidden', 'true');
    const W = window.innerWidth; const H = window.innerHeight; const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    document.body.append(cv);
    const g = cv.getContext('2d');
    if (!g) { cv.remove(); return; }
    g.scale(dpr, dpr);
    const P = [];
    const rnd = (a, b) => a + Math.random() * (b - a);
    // 彩帶：從上面兩個角落往中間噴
    const N = Math.min(160, Math.round(W / 6) + 60);
    for (let i = 0; i < N; i += 1) {
      const left = i % 2 === 0;
      // 版本 690：平塗描邊的色塊（卡通感）換成金箔——香檳金、玫瑰金、象牙白，沒有描邊，翻面時亮一下
      P.push({ x: left ? -10 : W + 10, y: rnd(H * 0.05, H * 0.35), vx: (left ? 1 : -1) * rnd(2, W / 55 + 5), vy: rnd(-9, -1), w: rnd(4, 8), h: i % 5 === 0 ? rnd(16, 24) : rnd(8, 14), r: rnd(0, 6.28), vr: rnd(-0.3, 0.3), c: FOIL[i % FOIL.length], t: 0, life: rnd(110, 170), kind: 'tape', delay: 0 });
    }
    // 光點：慢慢飄下來、一閃一閃（疊亮，不描邊）
    const M = Math.round(N / 4);
    for (let i = 0; i < M; i += 1) {
      P.push({ x: rnd(0, W), y: rnd(-H * 0.1, H * 0.5), vx: rnd(-0.3, 0.3), vy: rnd(0.4, 1.3), w: rnd(1.2, 2.6), h: 0, r: rnd(0, 6.28), vr: rnd(0.08, 0.2), c: i % 3 ? '#ffe9b0' : '#ffd3c4', t: 0, life: rnd(120, 180), kind: 'mote', delay: Math.round(rnd(0, 30)) });
    }
    // 煙火：幾朵從中間炸開
    if (big) {
      for (let k = 0; k < 6; k += 1) {
        const cx = rnd(W * 0.15, W * 0.85); const cy = rnd(H * 0.12, H * 0.5); const c = FOIL[k % FOIL.length]; const delay = k * 16;
        for (let i = 0; i < 46; i += 1) {
          const a = (i / 46) * 6.283; const sp = rnd(2.5, 6.5);
          P.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, w: 4, h: 4, r: 0, vr: 0, c: i % 4 === 0 ? '#ffffff' : c, t: 0, life: rnd(50, 80), kind: 'spark', delay });
        }
      }
    }
    let frame = 0; const MAX = big ? (slow ? 420 : 260) : 190;
    const step = () => {
      frame += 1;
      g.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of P) {
        if (frame < p.delay) { alive += 1; continue; }
        const k = slow ? (frame < 70 ? 0.28 : frame < 110 ? 0.28 + (frame - 70) * 0.018 : 1) : 1;
        p.t += k;
        if (p.t > p.life) continue;
        alive += 1;
        if (p.kind === 'mote') { /* 等速飄 */ } else if (p.kind === 'tape') { p.vy += 0.22 * k; p.vx *= 1 - 0.015 * k; } else { p.vy += 0.05 * k; p.vx *= 1 - 0.04 * k; p.vy *= 1 - 0.04 * k; }
        p.x += p.vx * k; p.y += p.vy * k; p.r += p.vr * k;
        g.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) / 25));
        g.fillStyle = p.c;
        if (p.kind === 'tape') {
          const f = Math.cos(p.t / 6 + p.r); const a0 = g.globalAlpha;
          g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, f);
          g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          if (f < 0) { g.globalAlpha = a0 * 0.28; g.fillStyle = '#5a3a1a'; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }           // 背面暗一點
          else if (f > 0.82) { g.globalAlpha = a0 * (f - 0.82) * 5; g.fillStyle = '#fffbe8'; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }   // 正對時反光
          g.restore();
        } else if (p.kind === 'mote') {
          const a0 = g.globalAlpha * (0.55 + 0.45 * Math.sin(p.t * p.vr + p.r));
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = a0 * 0.16; g.beginPath(); g.arc(p.x, p.y, p.w * 4, 0, 6.283); g.fill();
          g.globalAlpha = a0 * 0.9; g.beginPath(); g.arc(p.x, p.y, p.w, 0, 6.283); g.fill();
          g.globalCompositeOperation = 'source-over';
        } else {
          const a0 = g.globalAlpha;
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = a0 * 0.2; g.beginPath(); g.arc(p.x, p.y, 7, 0, 6.283); g.fill();
          g.globalAlpha = a0; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, 6.283); g.fill();
          g.globalCompositeOperation = 'source-over';
        }
      }
      if (alive && frame < MAX) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }

  /*
   * app.js 在紀錄存好之後叫：fire('call', { meeting, note }) ／ fire('visit')。
   * 這時畫面還沒重畫；等三格海報重畫完（refresh）拿到新的通數、場數再放。
   * 萬一那次沒有重畫（例如人在別的分頁），0.3 秒後用「上一次的數字加一」照放。
   */
  let waiting = null;
  function fire(type, d) {
    const o = d || {};
    if (type === 'page') { page(); return; }
    if (type === 'call' && o.note) return;        // 備註不算一通，不蓋章
    pending.bump = type === 'call';
    const meeting = type === 'visit' || !!o.meeting;
    if (meeting) pending.star = true;
    // 吉祥物的反應（版本 579 跳一下；版本 581 約到轉一圈、被拒絕晃一晃打氣）
    react(meeting ? 'spin' : o.refused ? 'cheer' : 'hop');
    /*
     * 版本 596（使用者 2026/12/21「為甚麼一直出現第16通?」）：三格海報只在「重點推廣名單」那頁重畫，在找名單、行事曆記的通話
     * 等不到 refresh，以前就用「上一次海報的數字＋1」——那個數字不會再動，之後每一通都蓋同一個號碼。app.js 現在把今天已記幾通（count）直接帶過來。
     */
    const count = type === 'call' && Number.isFinite(o.count) && o.count > 0 ? o.count : 0;
    if (count) last = { ...last, calls: count, today: iso(new Date()) };
    waiting = { meeting, refused: !meeting && !!o.refused, week: last.week, calls: count ? count - 1 : last.calls, count, first: type === 'call' && (count ? count === 1 : last.today === iso(new Date()) && last.calls === 0), ticket: meeting ? (o.ticket || {}) : null, fresh: false,
      boss: type === 'call' && o.who === 'boss', ontime: type === 'call' && o.ontime === true, late: type === 'call' && o.ontime === false, cbLabel: o.cbLabel || '', company: o.company || '' };   // 版本 600：直通老闆、準時回撥
    setTimeout(flush, 300);
  }
  function flush() {
    const w = waiting;
    if (!w) return;
    waiting = null;
    const C = Cine();
    if (w.meeting) {
      // 這一場讓這週剛好補滿目標才放煙火（約在別週的場數不會變，就只灑彩帶）
      const hit = w.fresh ? (last.week > w.week && last.week === last.goalWeek) : false;
      // 版本 600（電影感）：補滿這週是整段「本週達標」字卡＋星座＋頁首煙火；平常約到是黑邊＋鏡頭光框住「任務完成」
      if (C) { if (hit) C.weekHit({ week: last.week, goal: last.goalWeek, today: last.today }); else C.dress.visit(); }
      try { if (window.Street3D) window.Street3D.shot(); } catch (e) { console.error('3D 大道', e); }   // 版本 637：三格裡的 3D 鏡頭一鏡到底＋夕陽前的煙火
      // 版本 588（今日任務）：有儀式時改由「任務完成」大字橫幅代替「約到了！」的章（不重複），再印紀念票根（版本 584）
      const band = !!(window.Rituals && window.Rituals.live && window.Rituals.live() && w.ticket);
      if (!band && !(C && hit)) stamp(hit ? '本週達標！' : '約到了！', 'visit');
      party(hit, { slow: hit && !!C });   // 版本 600：達標那下煙火先慢動作
      if (window.Rituals) setTimeout(() => window.Rituals.ticket(w.ticket ? { ...w.ticket, hit } : w.ticket), C && hit ? 3400 : 0);   // 達標字卡播完再印票根
      return;
    }
    // 版本 600：直通老闆（今天第一位是整段字卡，之後是右上角徽章）、準時回撥連擊（右上角時鐘）
    let bossCard = false;
    if (C && w.boss && !w.refused) bossCard = C.boss({ company: w.company, today: last.today || iso(new Date()) }).card;
    else if (C && w.boss) C.boss({ company: w.company, today: last.today || iso(new Date()), quiet: true });
    if (C && w.ontime) setTimeout(() => { C.combo({ today: last.today || iso(new Date()), quiet: bossCard, sub: w.cbLabel }); comboChip(iso(new Date())); }, w.boss ? 1500 : 0);
    if (C && w.late) { C.comboReset(); comboChip(iso(new Date())); }   // 晚超過 10 分鐘才打：連擊歸零
    if (w.first && window.Rituals && window.Rituals.live && window.Rituals.live()) {
      // 版本 584：今天第一通是日出＋日期章，不另外蓋「第 1 通」；第一通就是老闆接的，老闆字卡播完才日出
      const rise = () => { if (window.Rituals.sunrise(last.today) && C) C.dress.sunrise(); };
      if (bossCard) setTimeout(rise, 3400); else rise();
    } else if (w.refused) comfort();
    else if (!bossCard) stamp(`第 ${w.count || (w.fresh ? Math.max(last.calls, 1) : w.calls + 1)} 通`, 'call');
  }

  /*
   * ── 版本 600：回撥倒數時鐘、連擊小牌子 ──
   * 今天要打那一列有約好時間的（app.js 把 remindAt 放在 .remind-time 的 data-at）：約的時間前 10 分鐘起亮倒數時鐘「還有 N 分」，
   * 到了寫「就是現在」，過了 ONTIME 分鐘熄掉。15 秒看一次，只換 class 與文字（時鐘的圈是靜止的，不會一直重畫）。
   */
  const ONTIME = 10;
  function clockTick() {
    const now = Date.now();
    document.querySelectorAll('.remind-time[data-at]').forEach((t) => {
      const left = (Number(t.dataset.at) || 0) - now;
      const soon = left > 0 && left <= 10 * 60000;
      const live = left <= 0 && left > -ONTIME * 60000;
      t.classList.toggle('is-soon', soon);
      t.classList.toggle('is-now', live);
      const row = t.closest('.remind-row');
      if (row) row.classList.toggle('is-ticking', soon || live);
      const say = soon ? `還有 ${Math.max(1, Math.ceil(left / 60000))} 分` : live ? '就是現在' : '';
      if (t.dataset.left !== say) t.dataset.left = say;
      t.style.setProperty('--left', soon ? (left / 600000).toFixed(3) : '0');
    });
  }
  if (typeof window !== 'undefined') setInterval(() => { if (!document.hidden) try { clockTick(); } catch (e) { /* 畫面還沒好 */ } }, 15000);
  // 三格海報第一格：今天連擊 2 次以上掛「⏰ 連擊 ×N」
  function comboChip(today) {
    const a = document.querySelector('#hudBar .hud-a');
    if (!a) return;
    const old = a.querySelector('.fx-combo'); if (old) old.remove();
    let c = null; try { c = JSON.parse(localStorage.getItem('cine-combo') || 'null'); } catch (e) { c = null; }
    if (!c || c.d !== today || (c.n || 0) < 2) return;
    const b = document.createElement('span');
    b.className = 'fx-combo'; b.title = `今天連續 ${c.n} 通準時回撥`; b.textContent = `⏰ 連擊 ×${c.n}`;
    a.append(b);
  }

  window.Effects = { ONTIME, clockTick, comboChip, refresh, fire, islands, skyOf, streakOf, STREAK_MIN, SUN_FULL, party, stamp, comfort, book, tally, react, page, BOOK: BOOK.map((b) => b.slice(0, 3)) };
})();

/*
 * 儀式感（版本 584；使用者 2026/12/20「現在我想要系統有儀式感」「可以多增加一些東西嗎？」，六項「都做」）。
 *
 *   1. 開工儀式：每天第一次打開，海報布幕往兩邊拉開，秀今天要打幾家、本週還差幾場；按「開工」（或點任何地方、按 Esc）就進名單。
 *      一天只出一次（這台裝置記 localStorage ritual-open）；鎖畫面還沒解開、名單是空的時候不出。不擋打電話：一按就進。
 *   2. 第一通日出：今天存第一通電話時，海平面升起太陽、蓋上今天的日期章（取代「第 1 通」那個章）。
 *      貼紙簿裡多一排「本月日出章」：這個月有打電話的每一天一枚（從紀錄算）。
 *   3. 約到拜訪的紀念票根：每約到一場，在彩帶後面印出一張票根（第幾張、公司、哪天幾點），收進「票根夾」。
 *      票根夾就在貼紙簿旁邊（名單頁最下面），從紀錄裡勾了「約到拜訪」的算，不另外存。
 *   4. 收工儀式：三格海報下面的「🌇 收工」。按了天色轉成夕陽、總結今天打幾通、講到幾位老闆、約到幾場，吉祥物揮手道別；
 *      收工後頁首整天維持夕陽。
 *   5. 週一啟程／週五回顧：這週第一個上班日的開工是「本週航線」（這週排了哪幾場、還差幾場、上週的成績）；
 *      這週最後一個上班日的收工是一張明信片，回顧這週打幾通、講到幾位老闆、約到幾場、哪天打最多。
 *   6. 月底成就章：每個月一枚大章（拜訪場數、電話通數，達標／衝刺／出航三種顏色），掛在貼紙簿第一頁；
 *      新的月份第一次開工時，上個月的章「碰」一聲蓋下去。
 *
 * 全部只是畫面：不寫名單資料、不改狀態、不動排序，數字都從既有的紀錄算（app.js renderHud 每次重畫時把數字交過來）。
 * 這台裝置只記「今天開工、收工過沒有」「哪個月的章恭喜過了」（localStorage ritual-*），換裝置頂多再看一次開工。
 * 動畫只動 transform／opacity；裝置設了減少動態效果就不動、照樣顯示；自動化的瀏覽器（測試）不出儀式，測試要看就設 window.__forceRitual。
 * 不放音效。圖都是自己畫的（太陽、海、票根、郵戳），沒有用任何遊戲或品牌的角色、標誌、字樣。
 */
(function () {
  const AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__forceRitual;
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  const wk = (s) => WD[parse(s).getDay()];
  const workday = (s) => {
    if (window.Holidays) return window.Holidays.isWorkday(s);
    const d = parse(s).getDay();
    return d !== 0 && d !== 6;
  };
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 無痕 */ } };
  const sum = (m, from, to) => Object.keys(m || {}).reduce((s, d) => (d >= from && d <= to ? s + (m[d] || 0) : s), 0);
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const mascotSrc = () => {
    const p = get('mascot-photo');
    if (/^data:image\/(jpeg|png|webp);base64,/.test(p)) return { src: p, round: /^data:image\/jpeg/.test(p) };
    return { src: window.HudArt && window.HudArt.sticker ? window.HudArt.sticker('sun') : '', round: false };
  };
  const mascotImg = (cls) => {
    const m = mascotSrc();
    const i = h('img', `${cls}${m.round ? ' is-round' : ''}`); i.alt = ''; i.src = m.src;
    // 去背貼紙跟頁首那隻用同一張修過邊的（版本 587；使用者 12/20：開工動畫的吉祥物「去背沒有處理好」）
    if (!m.round && /^data:image\/(png|webp)/.test(m.src) && window.mascotShownUrl) {
      i.style.visibility = 'hidden';   // 修好再現身，不會先閃一下沒修的
      window.mascotShownUrl(m.src).then((u) => { if (u && i.src !== u) i.src = u; }).catch(() => {}).then(() => { i.style.visibility = ''; });
    }
    return i;
  };

  let D = null;             // 最近一次 renderHud 交過來的數字
  let openBox = null;       // 開著的開工畫面（數字晚到時更新）

  /** 這週第一個／最後一個上班日 */
  const firstWorkdayOfWeek = (today, wFrom) => { for (let d = wFrom; d < today; d = add(d, 1)) if (workday(d)) return false; return workday(today); };
  const lastWorkdayOfWeek = (today, wTo) => { for (let d = add(today, 1); d <= wTo; d = add(d, 1)) if (workday(d)) return false; return workday(today); };

  /** 一個月的成就章：{ ym, calls, visits, goal, tier } */
  function monthStamp(ym, d) {
    const x = d || D || {};
    const calls = sum(x.calls, `${ym}-01`, `${ym}-31`);
    const visits = (x.visits || []).filter((v) => String(v.date || v).slice(0, 7) === ym).length;
    const goal = Math.max(1, x.goalMonth || 18);
    const tier = visits >= goal ? 'gold' : visits * 3 >= goal * 2 ? 'silver' : 'sea';
    return { ym, calls, visits, goal, tier, label: tier === 'gold' ? '達標' : tier === 'silver' ? '衝刺' : '出航' };
  }
  const TIER_NOTE = { gold: '拜訪排滿目標', silver: '拜訪到目標的三分之二', sea: '有出海就算數' };
  function bigStamp(s, opt) {
    const o = opt || {};
    const b = h('div', `rt-mstamp is-${s.tier}${o.live ? ' is-live' : ''}${o.drop ? ' is-drop' : ''}`);
    b.append(
      h('small', '', `${s.ym.slice(0, 4)}`),
      h('b', '', `${+s.ym.slice(5, 7)}月`),
      h('em', '', o.live ? '進行中' : s.label),
      h('span', '', `${s.visits} 場・${s.calls} 通`),
    );
    b.title = `${+s.ym.slice(5, 7)} 月：拜訪 ${s.visits}/${s.goal} 場、電話 ${s.calls} 通（${TIER_NOTE[s.tier]}）`;
    return b;
  }
  const prevYm = (ym) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 2, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };

  // ── 共用的全畫面：點任何地方、按 Esc 或按鈕就關；按鈕一開就能按（不延後） ──
  function sheet(kind, build, onClose) {
    if (!document.body) return null;
    const wrap = h('div', `rt-sheet is-${kind}${calm() ? ' is-calm' : ''}`);
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
    const card = h('div', 'rt-card');
    const close = () => {
      if (!wrap.isConnected) return;
      document.removeEventListener('keydown', key, true);
      wrap.classList.add('is-out');
      setTimeout(() => wrap.remove(), calm() ? 0 : 320);
      if (onClose) onClose();
    };
    const key = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); } };
    wrap.addEventListener('click', (e) => { if (!e.target.closest('.rt-keep')) close(); });
    document.addEventListener('keydown', key, true);
    build(card, close);
    wrap.append(card);
    if (kind === 'open') wrap.append(h('div', 'rt-curtain is-l'), h('div', 'rt-curtain is-r'));   // 海報布幕：蓋在最上面，往兩邊拉開
    if (window.Cinema) try { window.Cinema.dress.sheet(wrap, kind); } catch (e) { console.error('電影感', e); }   // 版本 600：上下黑邊、鏡頭光、漏光，像電影開場／片尾
    document.body.append(wrap);
    const btn = card.querySelector('.rt-go');
    if (btn) try { btn.focus({ preventScroll: true }); } catch (e) { /* 舊瀏覽器 */ }
    return { wrap, card, close };
  }

  // ── 1. 開工儀式（週一是本週航線；新月份第一次蓋上個月的章） ──
  function opening(d, force) {
    const today = d.today;
    s0.lines = null; s0.fill = null;
    const monday = firstWorkdayOfWeek(today, d.wFrom);
    const ym = today.slice(0, 7);
    const seenYm = get('ritual-month');
    const pm = prevYm(ym);
    const pmStamp = monthStamp(pm, d);
    const showMonth = (force && force.month) || (seenYm && seenYm < ym && (pmStamp.calls || pmStamp.visits));
    if (!seenYm || seenYm < ym) put('ritual-month', ym);   // 第一次用不補恭喜，之後每個新月份蓋一次
    const s = sheet('open', (card, close) => {
      const top = h('div', 'rt-sky');
      top.append(h('i', 'rt-sun'), h('i', 'rt-sea'), mascotImg('rt-me'));
      const hour = new Date().getHours();
      const hi = hour < 11 ? '早安' : hour < 14 ? '午安' : '開工囉';
      const head = h('div', 'rt-head');
      // 版本 588（沉浸感）：開工字卡改成「今日任務」，下面兩行就是今天的任務；週一一樣先看本週航線
      head.append(h('small', '', `${md(today)}（${wk(today)}）・${hi}`), h('b', 'rt-mission', monday ? '本週航線・今日任務' : '今日任務'));
      const body = h('div', 'rt-body');
      const lines = h('div', 'rt-lines');
      body.append(lines);
      if (monday) {
        const route = h('ol', 'rt-route');
        body.append(h('p', 'rt-cap', '這週排好的拜訪'), route);
        const lw = h('p', 'rt-last');
        body.append(lw);
        const fill = (x) => {
          route.textContent = '';
          const plan = typeof x.weekPlan === 'function' ? x.weekPlan() : [];
          if (!plan.length) route.append(h('li', 'is-empty', '還沒排，今天約第一場'));
          plan.slice(0, 6).forEach((p) => {
            const li = h('li');
            li.append(h('b', '', `${md(p.date)}（${wk(p.date)}）${p.time ? ` ${p.time}` : ''}`), h('span', '', p.company));
            route.append(li);
          });
          const lf = add(x.wFrom, -7); const lt = add(x.wFrom, -1);
          const lv = (x.visits || []).filter((v) => v.date >= lf && v.date <= lt).length;
          lw.textContent = `上週：打了 ${sum(x.calls, lf, lt)} 通、講到老闆 ${sum(x.boss, lf, lt)} 位、拜訪 ${lv} 場`;
        };
        fill(d);
        s0.fill = fill;
      }
      if (showMonth) body.prepend(h('p', 'rt-cap', `${+pm.slice(5, 7)} 月的成就章蓋好了，掛在貼紙簿第一頁`), bigStamp(pmStamp, { drop: true }));
      const go = h('button', 'btn btn-primary rt-go rt-keep', '開工 →');
      go.type = 'button';
      go.onclick = (e) => { e.stopPropagation(); close(); };
      card.append(top, head, body, go);
      s0.lines = lines;
    }, () => { openBox = null; });
    if (!s) return;
    openBox = s0;
    s0.update(d);
  }
  const s0 = {
    lines: null, fill: null,
    update(x) {
      if (!this.lines) return;
      const left = Math.max(0, (x.goalWeek || 5) - (x.week || 0));
      this.lines.textContent = '';
      const row = (n, unit, label) => { const r = h('div', 'rt-line'); r.append(h('b', '', String(n)), h('em', '', unit), h('span', '', label)); this.lines.append(r); };
      row(x.due || 0, '家', '任務一：打完今天要打的');
      row(left ? 1 : 0, '場', left ? `任務二：約到一場拜訪（本週 ${x.week || 0}/${x.goalWeek || 5}）` : '本週拜訪達標了！今天多約的都是加分');
      if (this.fill) this.fill(x);
    },
  };

  // ── 2. 第一通日出：回傳 true 表示放了（effects.js 就不再蓋「第 1 通」） ──
  function sunrise(today) {
    if (AUTO || !document.body) return false;
    const t = today || iso(new Date());
    const d = h('div', `rt-sunrise${calm() ? ' is-calm' : ''}`); d.setAttribute('aria-hidden', 'true');
    const scene = h('div', 'rt-rise');
    scene.append(h('i', 'rt-rise-sun'), h('i', 'rt-rise-sea'));
    const stamp = h('div', 'rt-daystamp');
    stamp.append(h('small', '', t.slice(0, 4)), h('b', '', md(t)), h('em', '', '日出'));
    scene.append(stamp);
    d.append(scene, h('span', 'rt-rise-say', '今天第一通，太陽出來了'));
    document.body.append(d);
    setTimeout(() => d.remove(), 3000);
    return true;
  }

  // ── 3. 紀念票根 ──
  function ticketEl(t, n) {
    const b = h('div', 'rt-ticket');
    const l = h('div', 'rt-tk-main');
    l.append(h('small', '', `拜訪票根 No.${String(n || 1).padStart(3, '0')}`), h('b', '', t.company || '一場拜訪'), h('span', '', t.date ? `${md(t.date)}（${wk(t.date)}）${t.time ? ` ${t.time}` : ''}` : ''));
    const r = h('div', 'rt-tk-stub');
    r.append(h('em', '', '拜訪'), h('b', '', '出發！'));
    b.append(l, r);
    return b;
  }
  function ticket(t) {
    if (AUTO || !document.body || !t) return;
    const list = D && typeof D.tickets === 'function' ? D.tickets() : [];
    const d = h('div', `rt-print${calm() ? ' is-calm' : ''}`); d.setAttribute('aria-hidden', 'true');
    d.append(ticketEl(t, Math.max(1, list.length)), h('span', 'rt-print-say', '收進票根夾了'));
    // 約到拜訪＝完成一個任務（版本 588；使用者 2026/12/20 想要更有沉浸感）：先橫過一條大字「任務完成」，寫獎勵，再印票根
    const vp = typeof window.visitProgress === 'function' ? (window.visitProgress() || {}) : {};
    const done = h('div', `rt-done${calm() ? ' is-calm' : ''}`); done.setAttribute('aria-hidden', 'true');
    const band = h('div', 'rt-done-band');
    band.append(h('small', '', '今日任務'), h('b', '', t.hit ? '本週達標！' : '任務完成'),
      h('span', '', `約到 ${t.company || '一場拜訪'}・獎勵：票根 No.${String(Math.max(1, list.length)).padStart(3, '0')}${vp.week != null ? `＋本週 ★ ${vp.week}/${vp.goalWeek || 5}` : ''}`));
    done.append(band);
    document.body.append(done);
    setTimeout(() => done.remove(), 1900);
    setTimeout(() => { if (document.body) document.body.append(d); chips(); }, 1700);
    setTimeout(() => d.remove(), 5200);
  }
  function ticketBook() {
    const host = document.querySelector('#editorBody'); const box = document.querySelector('#editor');
    if (!host || !box) return;
    const list = D && typeof D.tickets === 'function' ? D.tickets() : [];
    host.textContent = '';
    host.append(h('h2', '', '票根夾'), h('p', 'muted', list.length ? `收了 ${list.length} 張。每約到一場拜訪就印一張。` : '還沒有票根，約到第一場拜訪就會印出來。'));
    let ym = '';
    const wrap = h('div', 'rt-tk-list');
    // 照拜訪的日子從新到舊、按月份分；編號是印出來的先後
    const byAt = [...list].sort((x, y) => x.at - y.at);
    [...list].sort((x, y) => String(y.date).localeCompare(String(x.date)) || y.at - x.at).slice(0, 80).forEach((t) => {
      const m = String(t.date || '').slice(0, 7);
      if (m && m !== ym) { ym = m; wrap.append(h('h3', 'rt-tk-month', `${m.slice(0, 4)} 年 ${+m.slice(5, 7)} 月`)); }
      wrap.append(ticketEl(t, byAt.indexOf(t) + 1));
    });
    host.append(wrap);
    box.hidden = false;
  }

  // ── 4、5. 收工儀式（這週最後一個上班日是明信片） ──
  const closedToday = (today) => !AUTO && get('ritual-close') === (today || iso(new Date()));
  function closing(force) {
    const d = D;
    if (!d) return;
    const today = d.today;
    const card = (force && force.card) || lastWorkdayOfWeek(today, d.wTo);
    put('ritual-close', today);
    // 版本 645：三格裡的 3D 大道整條街點燈、鏡頭慢慢升高俯看今天的街
    try { if (window.Street3D) { window.Street3D.lights(true); window.Street3D.crane(true); } } catch (e) { console.error('3D 大道', e); }
    document.documentElement.dataset.sky = 'sunset';
    bar();
    sheet(card ? 'card' : 'close', (box, close) => {
      const sky = h('div', 'rt-sky is-dusk');
      sky.append(h('i', 'rt-sun is-down'), h('i', 'rt-sea'), mascotImg('rt-me is-wave'));
      const tCalls = (d.calls || {})[today] || 0; const tBoss = (d.boss || {})[today] || 0; const tMeet = (d.meets || {})[today] || 0;
      const stats = (rows) => {
        const g = h('div', 'rt-lines');
        rows.forEach(([n, unit, label]) => { const r = h('div', 'rt-line'); r.append(h('b', '', String(n)), h('em', '', unit), h('span', '', label)); g.append(r); });
        return g;
      };
      if (!card) {
        const head = h('div', 'rt-head');
        head.append(h('small', '', `${md(today)}（${wk(today)}）`), h('b', '', '收工！'));
        box.append(sky, head, stats([[tCalls, '通', '今天打了'], [tBoss, '位', '講到老闆'], [tMeet, '場', '約到拜訪']]),
          h('p', 'rt-bye', tMeet ? '有約到就是好日子，明天見' : tCalls ? '辛苦了，今天有打就有機會，明天見' : '休息一下，明天見'));
      } else {
        // 明信片：左邊這週的成績，右邊郵票（吉祥物）跟郵戳
        const from = d.wFrom; const to = d.wTo;
        let best = ''; let bestN = 0;
        for (let x = from; x <= to; x = add(x, 1)) { const n = (d.calls || {})[x] || 0; if (n > bestN) { bestN = n; best = x; } }
        const wMeet = sum(d.meets, from, to);
        const pc = h('div', 'rt-postcard');
        const left = h('div', 'rt-pc-text');
        left.append(h('b', 'rt-pc-title', '這週的明信片'),
          stats([[sum(d.calls, from, to), '通', '這週打了'], [sum(d.boss, from, to), '位', '講到老闆'], [wMeet, '場', '約到拜訪'], [`${d.week || 0}/${d.goalWeek || 5}`, '場', '本週拜訪']]),
          h('p', 'rt-pc-note', `${best ? `打最多的是 ${md(best)}（${wk(best)}）${bestN} 通。` : ''}${(d.week || 0) >= (d.goalWeek || 5) ? '這週拜訪達標，好好休息！' : '週末充電，下週再衝。'}`));
        const right = h('div', 'rt-pc-side');
        const stampBox = h('div', 'rt-pc-stamp'); stampBox.append(mascotImg('rt-pc-me'));
        const post = h('div', 'rt-pc-post'); post.append(h('small', '', 'TAIPEI'), h('b', '', `${md(from)}–${md(to)}`), h('small', '', '這一週'));
        right.append(stampBox, post);
        pc.append(left, right);
        box.append(sky, pc);
      }
      const go = h('button', 'btn btn-primary rt-go rt-keep', card ? '收下明信片，週末愉快' : '明天見');
      go.type = 'button';
      box.append(go);
      go.onclick = (e) => { e.stopPropagation(); close(); };
    });
  }

  // 三格海報下面那顆「收工」：今天有打過或下午三點以後才出現；收工後變成「已收工」（點了再看一次總結）
  function bar() {
    const hud = document.querySelector('#hudBar');
    if (!hud || !D) return;
    let b = document.querySelector('#ritualBar');
    const done = closedToday(D.today);
    const show = !AUTO && (done || ((D.calls || {})[D.today] || 0) > 0 || new Date().getHours() >= 15);
    if (!show) { if (b) b.remove(); return; }
    if (!b) {
      b = h('div', 'rt-bar'); b.id = 'ritualBar';
      const btn = h('button', 'rt-bar-btn'); btn.type = 'button';
      btn.onclick = () => closing();
      b.append(btn);
      hud.after(b);
    }
    const btn = b.firstChild;
    const txt = done ? '🌙 已收工・明天見' : lastWorkdayOfWeek(D.today, D.wTo) ? '🌇 收工（拿這週的明信片）' : '🌇 收工';
    if (btn.textContent !== txt) btn.textContent = txt;
    btn.classList.toggle('is-done', done);
  }

  // 名單頁最下面：貼紙簿旁邊的票根夾
  function chips() {
    const row = document.querySelector('#fxChips');
    if (!row || !D) return;
    let c = document.querySelector('#ticketChip');
    if (!c) { c = h('button', 'fx-book-chip rt-tk-chip'); c.id = 'ticketChip'; c.type = 'button'; c.onclick = () => ticketBook(); row.append(c); }
    const n = typeof D.tickets === 'function' ? D.tickets().length : 0;
    const txt = `🎫 票根夾 ${n}`;
    if (c.textContent !== txt) c.textContent = txt;
  }

  // ── 6. 貼紙簿第一頁：每個月的大章；最後一頁：本月日出章 ──
  function albumTop(host) {
    if (!D) return;
    const months = new Set(Object.keys(D.calls || {}).map((x) => x.slice(0, 7)));
    (D.visits || []).forEach((v) => months.add(String(v.date || '').slice(0, 7)));
    const cur = D.today.slice(0, 7);
    months.add(cur);
    const list = [...months].filter((m) => /^\d{4}-\d\d$/.test(m) && m <= cur).sort().reverse().slice(0, 12);
    const sec = h('div', 'rt-album');
    sec.append(h('h3', '', '月份成就章'));
    const row = h('div', 'rt-mrow');
    list.forEach((m) => row.append(bigStamp(monthStamp(m), { live: m === cur })));
    sec.append(row, h('p', 'muted rt-note', `拜訪排滿本月目標（${Math.max(1, D.goalMonth || 18)} 場）是金色「達標」、三分之二是粉紅「衝刺」、其他是藍色「出航」。每個月結束自動蓋好。`));
    host.append(sec);
  }
  function albumBottom(host) {
    if (!D) return;
    const ym = D.today.slice(0, 7);
    const sec = h('div', 'rt-album');
    let n = 0;
    const row = h('div', 'rt-drow');
    for (let x = `${ym}-01`; x.slice(0, 7) === ym && x <= D.today; x = add(x, 1)) {
      const got = ((D.calls || {})[x] || 0) > 0;
      if (!got && !workday(x)) continue;
      if (got) n += 1;
      const c = h('i', `rt-dstamp${got ? ' is-got' : ''}`, String(+x.slice(8, 10)));
      c.title = got ? `${md(x)} 打了 ${(D.calls || {})[x]} 通` : `${md(x)} 沒有打`;
      row.append(c);
    }
    sec.append(h('h3', '', `本月日出章 ${n} 枚`), row, h('p', 'muted rt-note', '每天打出第一通，太陽升起來就蓋一枚。'));
    host.append(sec);
  }

  // app.js renderHud 每次重畫完叫一次
  function tick(d) {
    D = d;
    if (AUTO) return;
    try {
      bar(); chips();
      if (openBox) openBox.update(d);
      if (d.ready && get('ritual-open') !== d.today) {
        if (document.documentElement.hasAttribute('data-locked')) { waitUnlock(); return; }
        put('ritual-open', d.today);
        opening(d);
      }
    } catch (e) { console.error('儀式', e); }
  }
  let unlockTimer = 0;
  function waitUnlock() {
    if (unlockTimer) return;
    unlockTimer = setInterval(() => {
      if (document.documentElement.hasAttribute('data-locked')) return;
      clearInterval(unlockTimer); unlockTimer = 0;
      if (D) tick(D);
    }, 800);
  }

  window.Rituals = {
    live: () => !AUTO,   // 版本 588：儀式會出現（不是自動化瀏覽器）
    tick, sunrise, ticket, closing, ticketBook, albumTop, albumBottom, closedToday, monthStamp,
    opening: (force) => { if (D) opening(D, force || {}); },   // 預覽、測試用
    firstWorkdayOfWeek, lastWorkdayOfWeek,
  };
})();

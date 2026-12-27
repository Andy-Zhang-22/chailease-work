/*
 * 細膩度收尾的行為（版本 690；使用者 2026/12/26 十項「全都做，一次做完」）。樣式在 assets/css/polish.css。
 *
 *  6. 手機「返回」關詳細頁：詳細頁／新增客戶／設定這些從右邊滑出來的視窗打開時，在瀏覽紀錄墊一格，
 *     所以手機的返回手勢、返回鍵、瀏覽器的上一頁都是「關掉這個視窗」，不是離開系統。
 *     另外自己接一個「從螢幕左緣往右滑」：視窗跟著手指走，滑過三分之一就關（加到主畫面的版本沒有瀏覽器手勢也能用）。
 *     版本 691：詳細頁是從別家「附近可以順訪的」點進來的，返回與左緣往右滑是回上一層那家（等於按「← 回到…」），一層一層回去，回到最底那家才是關掉。
 *  9. 手機往下滑頁首收起來、往上滑再出現：只切一個 class，動的是 transform；量頁首高度給分頁那排貼齊。
 *
 * 不碰資料、不改任何紀錄。
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  const drawers = () => [...document.querySelectorAll('.drawer')];
  const openOnes = () => drawers().filter((d) => !d.hidden);
  // 版本 691：詳細頁是從別家「附近可以順訪的」點進來的（最上面有「← 回到…」那顆）——返回、左緣往右滑都是回上一層那家，不是整個關掉
  const backOf = (d) => (d && d.id === 'drawer' ? d.querySelector('#drawerBody > .detail-back') : null);
  /*
   * 版本 692：iPhone 主畫面版從左緣往右滑，系統自己的「上一頁」手勢跟我們接的左緣滑動會同一下都觸發（先後不一定）。
   * 版本 691 只擋了「連回兩層」，沒擋到「先回上一層、另一個接著把回到的那一家關掉」——使用者：「還是一樣，沒有回到上一層」。
   * 現在不管是回上一層還是關掉：一個來源（pop＝返回／系統手勢、swipe＝我們接的滑動）動過之後 1.2 秒內，另一個來源的那一下不算。
   * 同一個來源連按（連按兩次返回）不受影響。
   */
  let lastAct = { t: -1e9, src: '' };
  const closeTop = (src) => {
    const d = openOnes().pop(); if (!d) return false;
    const now = (window.performance && performance.now) ? performance.now() : 0;
    if (src && lastAct.src && src !== lastAct.src && now - lastAct.t < 1200) return true;
    if (src) lastAct = { t: now, src };
    const b = backOf(d);
    if (b) { b.click(); return true; }
    const x = d.querySelector('.drawer-close[data-close], [data-close]'); if (x) x.click(); else d.hidden = true;
    return true;
  };

  /* ── 6 返回＝關視窗 ── */
  let pushed = false; let ignore = 0;
  const canHist = () => { try { return !!(window.history && history.pushState); } catch (e) { return false; } };
  const sync = () => {
    if (!canHist()) return;
    const open = openOnes().length > 0;
    if (open && !pushed) { try { history.pushState({ polishDrawer: 1 }, ''); pushed = true; } catch (e) { /* 不支援就算了 */ } }
    else if (!open && pushed) { pushed = false; ignore += 1; try { history.back(); } catch (e) { ignore -= 1; } }
  };
  window.addEventListener('popstate', () => {
    if (ignore > 0) { ignore -= 1; sync(); return; }   // 自己關視窗時退的那一格
    if (!pushed) return;
    pushed = false;
    // 一次返回只關最上面那個；底下還有開著的就再墊一格
    closeTop('pop');
    setTimeout(sync, 0);
  });
  const watch = () => {
    const mo = new MutationObserver(sync);
    drawers().forEach((d) => mo.observe(d, { attributes: true, attributeFilter: ['hidden'] }));
    sync();
  };

  /* ── 6 邊緣滑動：跟著手指走 ── */
  /*
   * 版本 704（使用者 2026/12/27「滑的部分沒那麼絲滑請修正」）：左緣往右（回上一層／關掉）與右緣往左（往前一層，版本 702）合成同一套手勢。
   *  - iPhone 從邊緣滑，系統自己的上一頁手勢會把整頁一起帶著走，跟我們的視窗位移疊在一起（視窗跑得比手指快、放手後兩邊各收各的）。
   *    邊緣起手的那一下 preventDefault（touchstart 不能是 passive），系統手勢就不接手，只剩我們這一套；
   *    那一下如果只是點（沒有滑），自己補一個 click，邊緣上的按鈕照樣點得到。擋不掉的裝置照舊有版本 692 的「兩個來源只算一次」墊底。
   *  - 放手看速度：輕輕一撥（夠快）就完成，慢慢拖要過三分之一；往回拖就彈回。收合的時間照剩下的距離與手速算（110～240 毫秒）。
   *  - 滑的期間視窗升成合成層（will-change），只動 transform；關掉的那種，後面的暗幕跟著手指淡掉。
   *  - 右緣往左：有得往前（window.NavFwd.can()）才接；詳細頁關著（補滿這趟回到行事曆）就直接打開剛剛那一家。
   */
  const EDGE = 20;
  let g = null;
  let synthAt = -1e9;
  const panelOf = (d) => d && d.querySelector('.drawer-panel');
  const canFwd = () => { try { return !!(window.NavFwd && window.NavFwd.can()); } catch (e) { return false; } };
  const shade = (d, k) => { const b = d && d.querySelector('.drawer-backdrop'); if (b) b.style.opacity = k == null ? '' : String(Math.max(0, Math.min(1, k))); };
  const place = (o) => {
    if (!o.p) return;
    o.p.style.transform = `translateX(${o.dir === 'back' ? o.dx : -o.dx}px)`;
    if (o.closing) shade(o.d, 1 - 0.85 * Math.min(1, o.dx / o.w));
  };
  const settle = (p, x, ms, then) => {
    p.classList.remove('is-swiping'); p.classList.add('is-snapping');
    p.style.transitionDuration = `${Math.round(ms)}ms`;
    p.style.transform = `translateX(${x})`;
    setTimeout(then, ms + 20);
  };
  const rest = (p) => { p.classList.remove('is-snapping', 'is-swiping'); p.style.transitionDuration = ''; p.style.transform = ''; };
  // 換成上一層／下一層那一家之後，從另一邊滑進來
  const slideIn = (p, from) => {
    p.classList.remove('is-snapping'); p.classList.add('is-swiping'); p.style.transform = `translateX(${from})`;
    void p.offsetWidth;
    requestAnimationFrame(() => settle(p, '0px', 220, () => rest(p)));
  };
  document.addEventListener('touchstart', (e) => {
    g = null;
    if (e.touches.length !== 1) return;
    const t = e.touches[0]; const W = window.innerWidth;
    const d = openOnes().pop();
    let dir = '';
    if (t.clientX <= EDGE && d) dir = 'back';
    else if (t.clientX >= W - EDGE && canFwd() && (!d || d.id === 'drawer')) dir = 'fwd';   // 上面蓋著別的視窗（編輯、設定）就不接
    if (!dir) return;
    const p = panelOf(d); if (dir === 'back' && !p) return;
    if (e.cancelable) e.preventDefault();   // 不讓系統的邊緣手勢接手
    g = { dir, x: t.clientX, y: t.clientY, t0: e.timeStamp, p, d, on: false, dx: 0, w: (p && p.offsetWidth) || W, pts: [], target: e.target, closing: dir === 'back' && !backOf(d) };
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (!g) return;
    const t = e.touches[0]; const dx = g.dir === 'back' ? t.clientX - g.x : g.x - t.clientX; const dy = t.clientY - g.y;
    if (!g.on) {
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { g = null; return; }   // 是在上下動
      if (dx < 8) return;
      g.on = true; if (g.p) g.p.classList.add('is-swiping');
    }
    g.dx = Math.max(0, dx);
    g.pts.push([e.timeStamp, g.dx]); if (g.pts.length > 6) g.pts.shift();
    place(g);
  }, { passive: true });
  const endSwipe = (e) => {
    if (!g) return;
    const o = g; g = null;
    if (!o.on) {
      // 邊緣上只是點一下：系統的點擊被我們擋掉了，自己補
      if (e.type === 'touchend' && e.cancelable && e.timeStamp - o.t0 < 600) {
        const el = document.elementFromPoint(o.x, o.y) || o.target;
        if (el && typeof el.click === 'function') { synthAt = performance.now(); if (typeof el.focus === 'function' && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.focus(); el.click(); }
      }
      return;
    }
    // 手速：最後 100 毫秒內的位移（px／毫秒），正的＝往完成的方向
    const last = o.pts[o.pts.length - 1]; const first = o.pts.find((q) => last[0] - q[0] <= 100) || last;
    const v = last[0] > first[0] ? (last[1] - first[1]) / (last[0] - first[0]) : 0;
    let go = e.type !== 'touchcancel' && v > -0.15 && (o.dx > Math.min(140, o.w / 3) || (v > 0.45 && o.dx > 24));
    if (go && o.dir === 'fwd' && !canFwd()) go = false;
    const ms = (rem) => Math.max(110, Math.min(240, rem / Math.max(Math.abs(v), 0.9)));
    if (!o.p) { if (go) window.NavFwd.go(); return; }
    if (!go) { settle(o.p, '0px', ms(o.dx), () => rest(o.p)); shade(o.d, null); return; }
    const out = o.dir === 'back' ? o.w : -o.w;
    if (o.closing) { const b = o.d.querySelector('.drawer-backdrop'); if (b) { b.style.transition = `opacity ${Math.round(ms(o.w - o.dx))}ms linear`; b.style.opacity = '0'; } }
    settle(o.p, `${out}px`, ms(o.w - o.dx), () => {
      const layered = o.dir === 'fwd' || !!backOf(o.d);
      const done = o.dir === 'back' ? closeTop('swipe') : window.NavFwd.go();
      const b = o.d.querySelector('.drawer-backdrop'); if (b) { b.style.transition = ''; b.style.opacity = ''; }
      if (layered && done && !o.d.hidden) slideIn(o.p, o.dir === 'back' ? '-30%' : '30%'); else rest(o.p);
    });
  };
  // 補的那一下之後半秒內，系統如果還是送了真的 click（沒被擋掉的裝置），吃掉，免得同一顆按鈕按兩次
  document.addEventListener('click', (e) => { if (e.isTrusted && performance.now() - synthAt < 500) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('touchend', endSwipe, { passive: true });
  document.addEventListener('touchcancel', endSwipe, { passive: true });

  /* ── 9 頁首收合（只有手機寬度的樣式會用到這個 class） ── */
  const mq = window.matchMedia ? window.matchMedia('(max-width: 700px)') : null;
  let lastY = 0; let acc = 0; let tick = false;
  const setUp = (v) => { if (root.classList.contains('hdr-up') !== v) root.classList.toggle('hdr-up', v); };
  const onScroll = () => {
    tick = false;
    const y = Math.max(0, window.scrollY || 0); const d = y - lastY; lastY = y;
    if (!mq || !mq.matches) { setUp(false); return; }
    if (y < 90) { acc = 0; setUp(false); return; }
    const a = document.activeElement;
    if (a && a.id === 'search') { setUp(false); return; }   // 正在搜尋就留著
    const menu = document.querySelector('#menu'); if (menu && !menu.hidden) { setUp(false); return; }   // 選單開著不收（選單掛在頁首裡）
    acc = (d > 0) === (acc > 0) ? acc + d : d;
    if (acc > 24) setUp(true); else if (acc < -16) setUp(false);
  };
  window.addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(onScroll); } }, { passive: true });
  const measure = () => {
    const tb = document.querySelector('.topbar'); if (!tb) return;
    const set = () => { const h = Math.round(tb.getBoundingClientRect().height); if (h) root.style.setProperty('--tb-h', `${h}px`); };
    set();
    if (window.ResizeObserver) new ResizeObserver(set).observe(tb);
    window.addEventListener('resize', set);
    if (mq && mq.addEventListener) mq.addEventListener('change', () => { setUp(false); set(); });
  };

  const boot = () => { watch(); measure(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.Polish = { closeTop, get pushed() { return pushed; } };
}());

/*
 * 細膩度收尾的行為（版本 690；使用者 2026/12/26 十項「全都做，一次做完」）。樣式在 assets/css/polish.css。
 *
 *  6. 手機「返回」關詳細頁：詳細頁／新增客戶／設定這些從右邊滑出來的視窗打開時，在瀏覽紀錄墊一格，
 *     所以手機的返回手勢、返回鍵、瀏覽器的上一頁都是「關掉這個視窗」，不是離開系統。
 *     另外自己接一個「從螢幕左緣往右滑」：視窗跟著手指走，滑過三分之一就關（加到主畫面的版本沒有瀏覽器手勢也能用）。
 *  9. 手機往下滑頁首收起來、往上滑再出現：只切一個 class，動的是 transform；量頁首高度給分頁那排貼齊。
 *
 * 不碰資料、不改任何紀錄。
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  const drawers = () => [...document.querySelectorAll('.drawer')];
  const openOnes = () => drawers().filter((d) => !d.hidden);
  const closeTop = () => {
    const d = openOnes().pop(); if (!d) return false;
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
    closeTop();
    setTimeout(sync, 0);
  });
  const watch = () => {
    const mo = new MutationObserver(sync);
    drawers().forEach((d) => mo.observe(d, { attributes: true, attributeFilter: ['hidden'] }));
    sync();
  };

  /* ── 6 從左緣往右滑：跟著手指走 ── */
  let sw = null;
  const panelOf = (d) => d && d.querySelector('.drawer-panel');
  document.addEventListener('touchstart', (e) => {
    sw = null;
    if (e.touches.length !== 1) return;
    const t = e.touches[0]; if (t.clientX > 26) return;
    const d = openOnes().pop(); const p = panelOf(d); if (!p) return;
    sw = { x: t.clientX, y: t.clientY, p, on: false, dx: 0, w: p.offsetWidth || window.innerWidth };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!sw) return;
    const t = e.touches[0]; const dx = t.clientX - sw.x; const dy = t.clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }   // 是在上下捲
      if (dx < 10) return;
      sw.on = true; sw.p.classList.add('is-swiping');
    }
    sw.dx = Math.max(0, dx);
    sw.p.style.transform = `translateX(${sw.dx}px)`;
  }, { passive: true });
  const endSwipe = () => {
    if (!sw) return;
    const s = sw; sw = null;
    if (!s.on) return;
    const go = s.dx > Math.min(140, s.w / 3);
    s.p.classList.remove('is-swiping'); s.p.classList.add('is-snapping');
    s.p.style.transform = go ? `translateX(${s.w}px)` : 'translateX(0)';
    setTimeout(() => { if (go) closeTop(); s.p.classList.remove('is-snapping'); s.p.style.transform = ''; }, 200);
  };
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

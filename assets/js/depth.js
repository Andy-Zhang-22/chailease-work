/*
 * 版本 659（使用者 2026/12/25 問「這串是所以有特效都照這樣做嗎」→「沒錯」「我要全部做」）：
 * 三格大道那套做法（前中後景分層、遠處霧氣、輕微視差、光暈與漂浮微塵、門滑開往深處推）補到其他特效與換頁上。
 *   Depth.layer(host, tone)：在一個特效的容器裡疊三層——後面兩道慢慢飄的薄霧、中間一團會呼吸的光暈、前面十幾顆漂浮微塵；
 *                             滑鼠移動／手機傾斜時三層各移動一點點（近的多、遠的少）。跟著容器一起被拿掉。
 *   Depth.door()：換分頁時，兩扇淡色的門往左右滑開，內容從裡面往前推出來。
 * 只動 transform／opacity；自動化瀏覽器、減少動態效果、詳細頁打開時不做。亮底不變（門是米白半透明，不是黑的）。
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.document) return;
  const AUTO = () => !!navigator.webdriver && !window.__forceDepth;
  const calm = () => !window.__forceDepth && ((window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || /\b(no-motion|is-auto)\b/.test(document.documentElement.className));
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const live = new Set(); let look = [0, 0]; let raf = 0; let wired = false;
  const apply = () => {
    raf = 0;
    live.forEach((d) => {
      if (!d.isConnected) { live.delete(d); return; }
      d.style.setProperty('--dx', look[0].toFixed(3)); d.style.setProperty('--dy', look[1].toFixed(3));
    });
  };
  const kick = () => { if (!raf && live.size) raf = requestAnimationFrame(apply); };
  function wire() {
    if (wired) return; wired = true;
    window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !live.size) return; look = [(e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2]; kick(); }, { passive: true });
    window.addEventListener('deviceorientation', (e) => { if (e.gamma == null || !live.size) return; look = [Math.max(-1, Math.min(1, e.gamma / 25)), Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / 25))]; kick(); }, { passive: true });
  }
  function layer(host, tone) {
    if (!host || AUTO() || calm() || host.querySelector(':scope > .dp-depth')) return null;
    const d = el('i', `dp-depth dp-${tone || 'gold'}`); d.setAttribute('aria-hidden', 'true');
    const far = el('i', 'dp-l dp-far'); far.append(el('i', 'dp-fog'), el('i', 'dp-fog dp-fog2'));
    const mid = el('i', 'dp-l dp-mid'); mid.append(el('i', 'dp-bloom'));
    const near = el('i', 'dp-l dp-near');
    for (let k = 0; k < 14; k += 1) {
      const m = el('b');
      m.style.cssText = `--x:${(6 + (k * 37) % 88)}%;--y:${(10 + (k * 23) % 78)}%;--s:${(0.7 + (k % 4) * 0.35).toFixed(2)};--d:${(5 + (k % 5) * 1.3).toFixed(1)}s;--l:${(-(k * 0.83) % 6).toFixed(2)}s`;
      near.append(m);
    }
    d.append(far, mid, near);
    host.append(d);
    live.add(d); wire();
    return d;
  }
  let doorT = 0; let first = true;
  function door() {
    if (first) { first = false; return false; }   // 剛打開網站那一次不放
    if (AUTO() || calm() || document.documentElement.classList.contains('is-still')) return false;
    const old = document.querySelector('.dp-door'); if (old) old.remove();
    const c = document.querySelector('.content'); if (!c) return false;
    const r = c.getBoundingClientRect();
    const top = Math.max(0, Math.min(innerHeight, r.top));
    const d = el('div', 'dp-door'); d.setAttribute('aria-hidden', 'true'); d.style.top = `${top}px`;
    d.append(el('i', 'dp-leaf is-l'), el('i', 'dp-leaf is-r'), el('i', 'dp-seam'));
    document.body.append(d);
    document.documentElement.classList.add('dp-push');
    clearTimeout(doorT);
    doorT = setTimeout(() => { d.remove(); document.documentElement.classList.remove('dp-push'); }, 760);
    return true;
  }
  // 版本 661：頁首變高（名稱下面多一行天氣）之後，捲動時釘住的分頁列還照舊的高度釘，被頁首和燈串蓋住一截 → 量頁首實際高度給 CSS
  try {
    const tb = document.querySelector('.topbar');
    const setH = () => { if (tb) document.documentElement.style.setProperty('--tb-h', `${Math.round(tb.getBoundingClientRect().height)}px`); };
    if (tb) { setH(); if (window.ResizeObserver) new ResizeObserver(setH).observe(tb); window.addEventListener('resize', setH, { passive: true }); }
  } catch (e) { /* 量不到就照原本的位置 */ }
  window.Depth = { layer, door };
})();

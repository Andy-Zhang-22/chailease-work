/*
 * 手感升級（版本 612；使用者 2026/12/24 同意「外觀與特效：你想加的照做，一次做到位」）
 *
 * 這一支只管「摸起來的感覺」，不碰名單的挑選、排序、狀態：
 *   tap()    手指／滑鼠按到按鈕、電話時，從按的那一點散開一圈（電話是兩圈鈴波）
 *   road()   今天要打標題下面的公路進度：處理掉一家，小車往前開一段；到一半、到終點各有一面旗
 *   clear()  今天要打清空了：原本整塊消失，改成一張收工海灘的小海報
 *   topBtn() 名單捲很長時右下角的「回頂端」衝浪板
 *
 * 效能（版本 594、580 的教訓）：新加的動態只動 transform／opacity；沒有持續在跑的動畫；
 * 不聽 scroll 事件（回頂端用 IntersectionObserver）；詳細頁打開（html.is-still）時不放。
 * 自動化的瀏覽器（後台、CI）不放，測試要看就設 window.__forceMotion。
 */
(function () {
  'use strict';
  const AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__forceMotion;
  const calm = () => AUTO || document.documentElement.classList.contains('no-motion')
    || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const h = (tag, cls, kids) => { const n = document.createElement(tag); if (cls) n.className = cls; (kids || []).forEach((k) => n.append(k)); return n; };

  /* ── 一、按下去散開一圈 ── */
  const TAP = '.btn, .tel, .remind-tel, .chip, .tab, .hud-cell, .ticker-item, .feel-top';
  let rings = null;
  function tap(x, y, tel) {
    if (calm() || !document.body || !h('i').animate) return false;
    if (!rings) { rings = [h('i', 'feel-ring'), h('i', 'feel-ring')]; rings.forEach((r) => document.body.append(r)); }
    rings.forEach((r, i) => {
      if (i && !tel) return;
      r.style.left = `${x}px`; r.style.top = `${y}px`;
      r.classList.toggle('is-tel', !!tel);
      r.getAnimations().forEach((a) => a.cancel());
      r.animate([{ transform: 'translate(-50%, -50%) scale(.2)', opacity: 0.75 }, { transform: `translate(-50%, -50%) scale(${tel ? 2.6 : 1.7})`, opacity: 0 }],
        { duration: tel ? 720 : 420, delay: i * 180, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'backwards' });
    });
    return true;
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      const t = e.target && e.target.closest ? e.target.closest(TAP) : null;
      if (!t || t.disabled) return;
      tap(e.clientX, e.clientY, t.matches('.tel, .remind-tel'));
    }, { passive: true });
  }

  /* ── 二、今天要打的公路進度 ── */
  const CAR = '<svg viewBox="0 0 46 22" aria-hidden="true"><path d="M4 15h38v-4l-7-1-5-6H16l-5 6-7 2z" fill="#ff5fa2" stroke="#2b1457" stroke-width="1.6" stroke-linejoin="round"/><path d="M17.5 6h5.5v4h-8.5zM25.5 6h4l3.4 4h-7.400z" fill="#bff3ff" stroke="#2b1457" stroke-width="1.2"/><circle cx="13" cy="16" r="3.6" fill="#2b1457"/><circle cx="13" cy="16" r="1.4" fill="#ffd23c"/><circle cx="33" cy="16" r="3.6" fill="#2b1457"/><circle cx="33" cy="16" r="1.4" fill="#ffd23c"/></svg>';
  // 版本 636：寫實的超跑（real-art.js）
  const CAR_REAL = window.Film && window.Film.real ? `<svg viewBox="0 0 46 22" aria-hidden="true">${window.Film.car(46, 22)}</svg>` : '';
  const FLAG = '<svg viewBox="0 0 14 20" aria-hidden="true"><path d="M2 1v18" stroke="#2b1457" stroke-width="1.8" stroke-linecap="round"/><path d="M3 2h9l-2.5 3.500L12 9H3z" fill="currentColor" stroke="#2b1457" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  // 版本 635：劇場版畫法（film-art.js 的 ink：粗細會變的墨線＋亮暗上色），換一次就記著
  const INKED = {};
  const inked = (k) => INKED[k] || (INKED[k] = (window.Film ? window.Film.ink({ CAR, FLAG, BEACH }[k].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')) : { CAR, FLAG, BEACH }[k]));
  const seen = { day: '', pct: 0 };
  /** o：{ left 還剩幾家, done 今天處理掉幾家, today 'YYYY-MM-DD' }。回傳要放進今天要打那塊的元素。 */
  function road(o) {
    const left = Math.max(0, o.left | 0); const done = Math.max(0, o.done | 0); const all = left + done;
    const pct = all ? done / all : 0;
    if (seen.day !== o.today) { seen.day = o.today; seen.pct = pct; }
    const from = seen.pct; seen.pct = pct;
    const fill = h('i', 'road-fill'); const car = h('i', 'road-car'); const half = h('i', 'road-flag road-half'); const end = h('i', 'road-flag road-end');
    car.innerHTML = CAR_REAL || inked('CAR'); half.innerHTML = inked('FLAG'); end.innerHTML = inked('FLAG');   // 自己寫死的向量圖
    half.classList.toggle('is-hit', pct >= 0.5); end.classList.toggle('is-hit', pct >= 1);
    const lane = h('div', 'road-lane', [fill, half, end, car]);
    const set = (p) => { fill.style.transform = `scaleX(${p})`; car.style.transform = `translateX(${(p * 100).toFixed(2)}%)`; };
    const moving = !calm() && Math.abs(pct - from) > 0.001;
    set(moving ? from : pct);
    if (moving) requestAnimationFrame(() => requestAnimationFrame(() => { lane.classList.add('is-go'); set(pct); }));
    const txt = h('span', 'road-txt');
    txt.textContent = done ? `今天處理 ${done} 家・還剩 ${left} 家` : `還剩 ${left} 家，處理掉一家小車就往前開`;
    const box = h('div', 'road', [lane, txt]);
    box.dataset.pct = String(Math.round(pct * 100));
    box.setAttribute('role', 'img'); box.setAttribute('aria-label', `今天的進度：處理 ${done} 家，還剩 ${left} 家`);
    return box;
  }

  /* ── 三、今天要打清空了的小海報 ── */
  const BEACH = '<svg viewBox="0 0 360 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="fcSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b3fc4"/><stop offset=".5" stop-color="#ef5d8f"/><stop offset="1" stop-color="#ffb347"/></linearGradient></defs><rect width="360" height="120" fill="url(#fcSky)"/><circle cx="250" cy="84" r="34" fill="#ffe27a"/><circle cx="250" cy="84" r="46" fill="#ffe27a" opacity=".22"/><path d="M0 84h360v36H0z" fill="#1aa5a0"/><path d="M196 92h108M210 100h80M226 108h48" stroke="#ffe27a" stroke-width="3" stroke-linecap="round" opacity=".8"/><path d="M0 102q60-16 130-4t110 10 120-8v20H0z" fill="#ffe0a8"/><path d="M54 104c2-28 6-44 16-58" stroke="#2b1457" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M70 46c-16-8-30-4-38 6 14-4 26-2 38-6zm0 0c-6-16-20-22-32-20 12 4 22 10 32 20zm0 0c8-14 22-18 34-14-12 2-24 6-34 14zm0 0c16-4 28 2 34 12-10-6-22-10-34-12z" fill="#2b1457"/><path d="M300 104l10-22 10 22z" fill="#fff" stroke="#2b1457" stroke-width="2" stroke-linejoin="round"/><path d="M296 104h28" stroke="#2b1457" stroke-width="3" stroke-linecap="round"/><path d="M20 30q6-6 12 0M40 22q6-6 12 0" stroke="#2b1457" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  let cheered = '';
  /** o：{ done, today, mascot 吉祥物照片網址（沒有就空）, onFind 去找名單 }。 */
  function clear(o) {
    const art = h('div', 'clear-art'); art.innerHTML = inked('BEACH');
    if (o.mascot) { const im = h('img', 'clear-me'); im.alt = ''; im.src = o.mascot; art.append(im); }
    const t = h('strong', 'clear-title'); t.textContent = '今天的名單清空了';
    const s = h('span', 'clear-sub'); s.textContent = `今天處理了 ${o.done} 家，辛苦了。還有時間的話，去名單池挑幾家明天打。`;
    const b = h('button', 'btn btn-tiny clear-find'); b.type = 'button'; b.textContent = '去名單池'; b.onclick = () => o.onFind && o.onFind();
    const box = h('div', 'day-clear', [art, h('div', 'clear-body', [t, s, b])]);
    box.id = 'dayClear';
    // 一天第一次清空才慶祝（重畫不重放）
    if (cheered !== o.today && !calm()) { box.classList.add('is-new'); try { if (window.Effects && window.Effects.react) window.Effects.react('spin'); } catch (e) { /* 吉祥物沒放照片 */ } }
    cheered = o.today;
    return box;
  }

  /* ── 四、回頂端 ── */
  function topBtn() {
    if (typeof IntersectionObserver === 'undefined' || document.getElementById('feelTop')) return;
    const mark = h('i', 'feel-mark'); mark.setAttribute('aria-hidden', 'true');
    const b = h('button', 'feel-top'); b.id = 'feelTop'; b.type = 'button'; b.hidden = true; b.title = '回到最上面'; b.setAttribute('aria-label', '回到最上面');
    // 版本 645（使用者 2026/12/25 看著這顆按鈕問「這個圖怎麼看起來怪怪的，這是什麼」）：原本是一塊衝浪板，看不出是「回到最上面」，
    // 改成一眼看得懂的往上箭頭（香檳金、立體的深梅紫圓鈕），下面寫「回頂端」
    b.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ftG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4d6"/><stop offset=".55" stop-color="#e9c77e"/><stop offset="1" stop-color="#b8893e"/></linearGradient></defs><path d="M20 9 L31 21 H24.5 V31 H15.5 V21 H9 Z" fill="url(#ftG)" stroke="#5a3a12" stroke-width="1.1" stroke-linejoin="round"/><path d="M20 11.6 L27.4 19.6" stroke="#fffaf0" stroke-width="1.2" stroke-linecap="round" opacity=".8"/></svg><span>回頂端</span>';
    b.onclick = () => window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    document.body.append(mark, b);
    new IntersectionObserver((es) => { b.hidden = es[0].isIntersecting; }).observe(mark);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', topBtn); else topBtn();
  }

  window.Feel = { tap, road, clear, topBtn };
})();

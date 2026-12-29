/*
 * 背景什麼時候動（版本 736；使用者 2026/12/29「我的想法是當我開啟名單來看時背景自動停，反之亦然」「不然我請你花時間算這些動畫就沒用了阿」）。
 *
 * 只在 html.is-auto（公司電腦 Windows 的預設，index.html 開頭決定；⋯ → 進階 →「畫面動態」可以換）時管事，其他裝置照舊一直動。
 *   停：捲動、打字、點按、滑鼠在名單上移動、詳細頁、篩選或開工那張打開、游標在輸入框裡、資料還在載入、風景不在畫面上。
 *   動：上面都沒有，而且手停下來 4 秒。一有動作當下就停在原地，再停手再接著動。
 * 停與動都不碰 <html> 的 class（整頁一萬多個元素要跟著重算，那一下就會頓），只改那幾塊背景自己的 .is-live。
 */
(() => {
  const root = document.documentElement; const auto = root.classList.contains('is-auto');
  const WAIT = 4000; const subs = []; let live = false; let last = 0; let busy = 0; let timer = 0;
  const HOST = '.topbar, #tabs, #hudBar, #ticker, #remindBar, #tripHost';   // 這幾塊裡面一直重複的小動態跟著停、跟著動（parts.css）；風景自己問 Rest.live
  const SEE = '#hudBar, #epHero, .s3d-footer';   // 看得到的風景
  const seen = (e) => { const r = e.getBoundingClientRect(); const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); return r.width > 0 && r.height > 0 && h >= Math.min(r.height, innerHeight) * 0.5; };
  const loading = () => [...document.querySelectorAll('.leads-loading:not([hidden])')].some((e) => e.offsetParent !== null);
  const typing = () => { const a = document.activeElement; return !!a && a.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]'); };
  const reading = () => document.hidden || root.hasAttribute('data-locked') || !!document.querySelector('.drawer:not([hidden]), #filtersBackdrop:not([hidden]), #menu:not([hidden]), .ep-title, .ep-rise, .ep-deal, .rt-sheet') || typing() || loading() || ![...document.querySelectorAll(SEE)].some(seen);
  function set(on) {
    if (live === on) return; live = on;
    document.querySelectorAll(HOST).forEach((e) => e.classList.toggle('is-live', on));
    subs.forEach((f) => { try { f(on); } catch (e) { console.error('背景停與動', e); } });
  }
  function check() {
    clearTimeout(timer); const now = performance.now(); const left = Math.max(WAIT - (now - last), live ? 0 : 1500 - (now - busy));   // 電腦還在算別的（一段超過 50 毫秒）就再等等
    if (left > 0) { timer = setTimeout(check, left + 20); return; }
    set(!reading()); timer = setTimeout(check, 1000);
  }
  function stop() { last = performance.now(); if (live) { set(false); clearTimeout(timer); timer = setTimeout(check, WAIT); } }
  if (auto) {
    const o = { capture: true, passive: true };
    ['pointerdown', 'wheel', 'scroll', 'keydown', 'input', 'touchstart'].forEach((k) => window.addEventListener(k, stop, o));
    window.addEventListener('pointermove', (e) => { if (e.movementX === 0 && e.movementY === 0) return; if (!(e.target.closest && e.target.closest(`${HOST}, ${SEE}`))) stop(); }, o);   // 滑鼠在風景上晃，風景照樣動（會跟著滑鼠偏一點）
    document.addEventListener('visibilitychange', () => { if (document.hidden) set(false); else stop(); });
    try { new PerformanceObserver((l) => { if (!live) l.getEntries().forEach((e) => { busy = Math.max(busy, e.startTime + e.duration); }); }).observe({ entryTypes: ['longtask'] }); } catch (e) { /* 沒有就只看手停多久 */ }
    last = performance.now(); timer = setTimeout(check, WAIT);
  }
  window.Rest = { auto, get live() { return !auto || live; }, on: (f) => { if (auto) subs.push(f); }, stop };
})();

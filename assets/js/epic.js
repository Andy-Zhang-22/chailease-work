/*
 * 好萊塢等級的開場片頭（版本 694；使用者 2026/12/27 看了樣張選「三個都做」；海報與景深在 epic.css）。
 *
 * 每天第一次打開：全螢幕的海面（跟著天色：白天／黃昏／晚上）＋日期＋系統名字＋「今天幾家等你打、本週拜訪幾場」，
 * 約 1.5 秒自己淡掉、上下遮幅往外收；點一下或按任何鍵馬上跳過。一天只出一次（這台裝置記 localStorage epic-title）。
 * 鎖畫面還沒解開時不出，解開了才播。數字是從三格海報讀的（名單還沒畫出來就先不寫那一行，不等它）。
 * 只是畫面：不寫資料。只動 transform／opacity，播完整層拿掉。裝置設了減少動態效果就不動、照樣淡出。
 * 自動化的瀏覽器（測試、後台）不出；測試要看就設 window.__forceEpic。
 *
 * 同一版使用者再補「全系統都做這樣的規格」：行事曆、名單池、新聞每一頁開頭放一張同規格的海報（#epHero，一個元素，換分頁時換字），
 * 是靜止的一張圖＋調光，沒有一直在跑的動畫。
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.document) return;
  const AUTO = () => !!navigator.webdriver && !window.__forceEpic;
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 無痕 */ } };
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const locked = () => document.documentElement.hasAttribute('data-locked');
  const tod = () => {
    const p = document.documentElement.dataset.pano;
    if (p === 'day' || p === 'dusk' || p === 'night') return p;
    const hr = new Date().getHours();
    return hr >= 6 && hr < 16 ? 'day' : hr >= 16 && hr < 19 ? 'dusk' : 'night';
  };
  // 三格海報的說明文字（app.js renderHud 寫的 aria-label）：「今天要打 5 家，…」「本週拜訪 1 / 5 場，…」
  function counts() {
    const a = document.querySelector('#hudBar .hud-a'); const c = document.querySelector('#hudBar .hud-c');
    const due = a && /今天要打\s*(\d+)\s*家/.exec(a.getAttribute('aria-label') || '');
    const wk = c && /本週拜訪\s*(\d+)\s*\/\s*(\d+)\s*場/.exec(c.getAttribute('aria-label') || '');
    return due ? { due: +due[1], week: wk ? `${wk[1]} / ${wk[2]}` : '' } : null;
  }
  let shown = null;
  function play(o) {
    const opt = o || {};
    if (shown || !document.body) return null;
    const now = new Date();
    const d = h('div', `ep-title ep-${tod()}${calm() ? ' is-calm' : ''}`);
    d.setAttribute('role', 'presentation');
    const tx = h('div', 'ep-tx');
    tx.append(h('small', '', `${now.getMonth() + 1} 月 ${now.getDate()} 日　星期${WD[now.getDay()]}`), h('b', '', '企業融資開發系統'), h('i'));
    const bt = h('div', 'ep-bt');
    d.append(h('i', 'ep-bg'), h('i', 'ep-gr'), h('i', 'ep-st'), h('i', 'ep-bar'), h('i', 'ep-bar is-b'), tx, bt);
    document.body.append(d);
    shown = d;
    let tries = 0;
    const fill = () => {
      if (shown !== d || bt.firstChild) return;
      const c = counts();
      if (c) { bt.append(h('b', '', String(c.due)), document.createTextNode(`家等你打${c.week ? `　本週拜訪 ${c.week}` : ''}`)); return; }
      tries += 1; if (tries < 12) setTimeout(fill, 120);
    };
    fill();
    const close = () => {
      if (shown !== d) return;
      shown = null;
      d.classList.add('is-out');
      document.removeEventListener('keydown', close, true);
      setTimeout(() => d.remove(), 560);
    };
    d.addEventListener('click', close);
    document.addEventListener('keydown', close, true);
    setTimeout(close, opt.ms || 1700);
    return d;
  }
  function boot() {
    if (AUTO()) return;
    const today = iso(new Date());
    if (get('epic-title') === today && !window.__forceEpic) return;
    let waited = 0;
    const go = () => {
      if (locked()) { waited += 1; if (waited < 600) setTimeout(go, 500); return; }   // 鎖著就等解開（最多等五分鐘）
      put('epic-title', today);
      play();
    };
    go();
  }

  // ── 行事曆、名單池、新聞：每一頁開頭一張同規格的海報（主力名單那頁是三格大海報，不另外放） ──
  const PAGES = {
    cal: { title: '行事曆', x: '18%', sub: () => { const c = document.querySelector('#hudBar .hud-c'); const m = c && /本週拜訪\s*(\d+)\s*\/\s*(\d+)\s*場，本月\s*(\d+)\s*\/\s*(\d+)\s*場/.exec(c.getAttribute('aria-label') || ''); return m ? `本週拜訪 ${m[1]} / ${m[2]} 場　本月 ${m[3]} / ${m[4]} 場` : '拜訪、庶務、留名片都排在這裡'; } },
    sources: { title: '名單池', x: '52%', sub: () => '公開資料合起來的新名單，符合的排前面' },
    news: { title: '新聞', x: '84%', sub: () => '每天跟生意有關的新聞' },
  };
  let hero = null; let heroTab = '';
  function paintHero() {
    const tabs = document.getElementById('tabs'); const list = document.getElementById('paneList');
    if (!tabs || !list || !list.parentNode) return;
    const on = tabs.querySelector('.tab.is-active'); const key = on ? on.dataset.tab : '';
    const page = PAGES[key];
    if (!hero) {
      hero = h('div', 'ep-hero'); hero.id = 'epHero'; hero.hidden = true; hero.setAttribute('aria-hidden', 'true');
      const box = h('div'); box.append(h('small'), h('b'), h('span')); hero.append(box);
      list.parentNode.insertBefore(hero, list);
    }
    if (!page) { hero.hidden = true; heroTab = ''; return; }
    const now = new Date();
    hero.className = `ep-hero ep-${tod()}${heroTab !== key ? ' is-in' : ''}`;
    hero.style.setProperty('--ep-x', page.x);
    hero.querySelector('small').textContent = `${now.getMonth() + 1} 月 ${now.getDate()} 日　星期${WD[now.getDay()]}`;
    hero.querySelector('b').textContent = page.title;
    hero.querySelector('span').textContent = page.sub();
    hero.hidden = false;
    // 版本 704：海報後面掛一份會動的場景，換分頁就換一張（street-film.js）
    try { if (window.StreetFilm && window.StreetFilm.page) window.StreetFilm.page(hero, heroTab !== key); } catch (e) { console.error('海報的場景', e); }
    heroTab = key;
  }
  function watchTabs() {
    const tabs = document.getElementById('tabs');
    if (!tabs || !window.MutationObserver) return;
    let queued = false;
    new MutationObserver(() => { if (queued) return; queued = true; Promise.resolve().then(() => { queued = false; paintHero(); }); }).observe(tabs, { attributes: true, attributeFilter: ['class'], subtree: true });
    paintHero();
  }
  /*
   * 版本 703：這張海報的滑鼠視差（只有電腦、用滑鼠時）：遠景的圖跟著滑鼠偏最多 1.2%，字往反方向偏最多 3px。
   * 一格動畫只改一次（requestAnimationFrame），海報沒顯示、詳細頁開著、減少動態效果時不動。手機不做。
   */
  (function heroLook() {
    let tx = 0; let ty = 0; let x = 0; let y = 0; let raf = 0;
    const ok = () => hero && !hero.hidden && !document.documentElement.classList.contains('is-still') && !document.documentElement.classList.contains('no-motion') && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const step = () => {
      raf = 0; if (!ok()) return;
      x += (tx - x) * 0.1; y += (ty - y) * 0.1;
      hero.style.setProperty('--ep-mx', `${(x * 1.2).toFixed(3)}%`); hero.style.setProperty('--ep-my', `${(y * 2).toFixed(3)}%`);
      hero.style.setProperty('--ep-tx', `${(-x * 3).toFixed(2)}px`); hero.style.setProperty('--ep-ty', `${(-y * 1.5).toFixed(2)}px`);
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.004) raf = requestAnimationFrame(step);
    };
    window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !ok()) return; tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; if (!raf) raf = requestAnimationFrame(step); }, { passive: true });
  }());
  window.Epic = { play, counts, paintHero, get showing() { return !!shown; } };
  const start = () => { watchTabs(); boot(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}());

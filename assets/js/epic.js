/*
 * 好萊塢等級的開場片頭（版本 694；使用者 2026/12/27 看了樣張選「三個都做」；海報與景深在 epic.css）。
 *
 * 每次打開網站（版本 742；使用者 2026/12/30「請修正從每次開網站都要有」，之前是每個時段一次）：全螢幕的海面（跟著天色：白天／黃昏／晚上）＋日期＋系統名字＋「今天幾家等你打、本週拜訪幾場」，
 * 約 1.5 秒自己淡掉、上下遮幅往外收；點一下或按任何鍵馬上跳過。
 * 切到別的 App 再切回來不算重新打開；離開超過一小時才算（iPhone 主畫面的 App 常常一直開著，不會重新載入）。
 * 開工那張（rituals.js）一天一次，等片頭收掉才出來。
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
  /*
   * 空拍開場（使用者 2026/12/28 選「做」）：鏡頭從雲上面穿下來，停在三格今天那個場景平常的鏡位；最後縮進三格的框裡，跟底下那張圖對齊再淡掉。
   * 有這個場景、時段、直橫的短片才播（FLY），沒有、播不動、載太慢（3.5 秒還沒開始）就照原本那張平面片頭。點一下照樣跳過。
   */
  const FLY = ['city', 'sea', 'palms', 'hills', 'isles', 'drive', 'road'];   // 短片檔名 fly-real-<時段>-<m 直 640×1388｜d 橫 1280×720>[-rain].mp4；節慶是 fly-<場景>-<時段>-<m｜d>[-rain]-<節慶>.mp4
  const LAND = 0.62;   // 最後這幾秒邊飛邊縮進框裡
  /* 底下那張圖現在是哪個場景、時段、直橫、下不下雨、哪個節慶 → 影片檔名，由最合適的排到最普通的（載不到就往下一支） */
  function clips(F) {   // 三格是今天去的那一區：那一區沒有影片，播最像的場景，再直接淡過去
    const m = ((F && F.dataset.src) || '').match(/^(\w+)-(day|dusk|night)-([mdw])(-rain)?(?:-([a-z]+))?$/); if (!m) return null; const [, s0, t, f0, r] = m; const area = !!(window.Area && window.Area.has(s0)); const s = area ? window.Area.like(s0) : s0; const f = f0 === 'w' ? 'd' : f0; const k = `${s}-${t}-${f}`;
    const ny = /^newyear/.test(F.dataset.season || '') && s === 'city' && t === 'night' && !/^ny-night/.test(F.dataset.real || ''); const fe = (m[5] && !(window.Season && window.Season.real(m[5])) ? m[5] : '') || (ny ? 'newyear' : ''); const wet = !!r || !!(m[5] && window.Season && window.Season.wet());   // 首頁是實拍的跨年夜（版本 760）：開場也播真的夜景空拍
    const real = `real-${t}-${f}`;   // 版本 758：平常是真的雲海空拍，穿進雲裡、雲散開就是首頁（不縮進框裡）；跨年晚上、還沒換的節慶照舊播自己那一支
    return { s, t, f, soft: f0 === 'w' || area || !fe || !!F.dataset.real, wet, size: f === 'm' ? [640, 1388] : [1280, 720], names: [wet && fe && `${k}-rain-${fe}`, fe && `${k}-${fe}`, wet && `${real}-rain`, real].filter(Boolean) };
  }
  const damp = (v, wet) => { v.addEventListener('loadstart', () => v.classList.toggle('is-wet', wet && !/-rain/.test(v.dataset.film || ''))); };   // 下雨但只有晴天那一支可以播：調灰一點
  /* 三格還沒掛上去（剛打開）：先問 StreetFilm 第一張會是哪個場景，影片馬上開始載，不等名單（版本 742；以前等三格出來才載，1.2 秒內播不出來就放棄，網路上幾乎每次都來不及） */
  function flight() {
    const G = document.querySelector('#hudBar > .sfilm'); const F = G || (window.StreetFilm && window.StreetFilm.begin && window.StreetFilm.begin()); if (!F || !F.dataset.scene) return null;
    const c = clips(F); return c && FLY.includes(c.s) ? { ...c, at: F.dataset.src.replace(/^(\w+-\w+-[mdw]).*$/, '$1') } : null;   // 照底下那張圖，落地才對得上。soft：三格是整條長的（今天沒有要打的），構圖不一樣，不縮進去，直接淡到首頁
  }
  let seen = false;   // 這次打開播過了（或自己點掉了）
  function takeoff(d, film, close, plain, fail) {
    const v = document.createElement('video'); v.className = 'ep-fly'; damp(v, film.wet); v.muted = true; v.playsInline = true; v.preload = 'auto'; ['muted', 'playsinline', 'disablepictureinpicture'].forEach((x) => v.setAttribute(x, ''));
    const [w, hh] = film.size; let on = false; let land = false;
    const cover = () => { const c = Math.max(innerWidth / w, innerHeight / hh); return { x: (innerWidth - w * c) / 2, y: (innerHeight - hh * c) / 2, c }; };
    const put = (p) => { v.style.transform = `translate3d(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px,0) scale(${p.c.toFixed(5)})`; };
    v.style.width = `${w}px`; v.style.height = `${hh}px`; put(cover());
    const settle = () => {   // 對齊三格：左右視角跟原圖一樣，所以寬度照原圖擺、上下以原圖的中間對齊
      if (land || shown !== d) return; land = true; const root = document.querySelector('#hudBar > .sfilm'); const box = root && root.querySelector('.sf-box'); const r = root && root.getBoundingClientRect();
      if (film.soft || !box || !r.height || document.documentElement.scrollTop > 40 || !(root.dataset.src || '').startsWith(film.at)) { d.classList.add('is-land'); setTimeout(close, 120); return; }   // 三格還沒出來、或構圖不一樣：直接淡到首頁
      const b = box.getBoundingClientRect(); const c = b.width / w; const to = { x: b.left, y: b.top + b.height / 2 - hh * c / 2, c }; const rd = getComputedStyle(root).borderRadius || '0px'; const ms = LAND * 1000; const ease = 'cubic-bezier(.6, 0, .2, 1)';
      const a = cover(); put(to); v.animate([{ transform: `translate3d(${a.x}px,${a.y}px,0) scale(${a.c})` }, { transform: v.style.transform }], { duration: ms, easing: ease });
      const end = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round ${rd})`; d.style.clipPath = end; d.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: end }], { duration: ms, easing: ease }); d.classList.add('is-land');
      setTimeout(close, ms * .72);   // 快到定位時開始淡出：椰子樹、海平線已經對齊，只看到雲慢慢換成首頁那片
    };
    v.addEventListener('playing', () => { if (on || shown !== d) return; on = true; clearTimeout(plain); seen = true; d.classList.remove('is-wait'); d.classList.add('is-fly'); setTimeout(settle, Math.max(0, (v.duration || 3) - LAND) * 1000 + 40); d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: (v.duration || 3) * 1000 + 500, fill: 'forwards' });   // 電腦正忙、上面那個計時器晚到時，畫面照樣準時讓開
      setTimeout(close, 6000); }, { once: true });
    v.addEventListener('ended', settle);
    d.prepend(v); window.Season.film(v, film.names, (n) => `assets/img/real/cg/fly-${n}.mp4`, () => { v.remove(); fail(); });
  }
  /*
   * 收工升空（使用者 2026/12/28 對「收工升空」等四項回「都做」）：按收工，鏡頭從三格今天那個場景往上拉、穿進雲裡，停在雲上面，收工那張卡浮在上面。
   * 空拍開場倒過來的短片（rise-*.mp4，跟開場一樣每個時段、下雨、節慶各一支）。載不到、太慢、減少動態就直接出那張卡。
   * done(層)：可以放卡片了；沒播成就給 null。點一下、按任何鍵直接跳到卡片。
   */
  function ascend(done) {
    const F = document.querySelector('#hudBar > .sfilm'); const box = F && F.querySelector('.sf-box'); const m = clips(F); const r = F && F.getBoundingClientRect();
    if (!m || !box || calm() || document.documentElement.classList.contains('is-lite') || shown || r.bottom < 60 || r.top > innerHeight * .8) { done(null); return; }
    const soft = m.soft;   // 三格是整條長的時候構圖不一樣：不從框裡拉出來，直接淡進來
    const [w, hh] = m.size; const d = h('div', 'ep-rise'); const v = document.createElement('video'); let on = false; let ok = false;
    v.className = 'ep-fly'; damp(v, m.wet); v.muted = true; v.playsInline = true; v.preload = 'auto'; ['muted', 'playsinline', 'disablepictureinpicture'].forEach((x) => v.setAttribute(x, ''));
    v.style.width = `${w}px`; v.style.height = `${hh}px`; d.append(v, h('i')); document.body.append(d);
    const finish = (play) => { if (ok) return; ok = true; document.removeEventListener('keydown', skip, true); d.removeEventListener('click', skip); if (!play) { d.remove(); done(null); return; } d.classList.add('is-top'); done(d); };
    const skip = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } if (on && v.duration) { try { v.currentTime = Math.max(0, v.duration - .05); } catch (x) { /* 還沒載完 */ } } finish(on); };
    const late = setTimeout(() => { if (!on) finish(false); }, 1200);
    v.addEventListener('playing', () => {
      if (on || ok) return; on = true; clearTimeout(late);
      const b = box.getBoundingClientRect(); const c0 = b.width / w; const c = Math.max(innerWidth / w, innerHeight / hh); const a = `translate3d(${b.left}px,${b.top + b.height / 2 - hh * c0 / 2}px,0) scale(${c0})`; const z = `translate3d(${(innerWidth - w * c) / 2}px,${(innerHeight - hh * c) / 2}px,0) scale(${c})`;
      const clip = `inset(${Math.max(0, r.top)}px ${innerWidth - r.right}px ${Math.max(0, innerHeight - r.bottom)}px ${r.left}px round ${getComputedStyle(F).borderRadius || '0px'})`; const o = { duration: 850, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'both' };
      d.classList.add('is-on'); v.style.transform = z; if (soft) d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' }); else { v.animate([{ transform: a }, { transform: z }], o); d.animate([{ clipPath: clip }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], o); }
      setTimeout(() => finish(true), Math.max(600, (v.duration || 3) * 1000 - 750));   // 最後一段還在往上時，卡片就浮出來
    }, { once: true });
    d.addEventListener('click', skip); document.addEventListener('keydown', skip, true);
    window.Season.film(v, m.names, (n) => `assets/img/real/cg/rise-${n}.mp4`, () => { clearTimeout(late); if (!on) finish(false); });
  }
  /*
   * 成交大場面（使用者 2026/12/28 對四項新外觀回「都做」）：晚上是真的煙火、白天和黃昏是滿天熱氣球（版本 758 換成實拍），下面寫公司名稱和金額。
   * o：{ key, name, date（YYYY-MM-DD）, amount（仟元，沒填就是 0）, onAmount(仟元), onClose }。回傳有沒有播。
   * 同一筆（公司＋成交日）在這台裝置只播一次；補登以前的（超過 7 天）不播。短片 3 秒內放不出來、或關了動畫的，換成一張不會動的。
   */
  const DEAL_KEY = 'epic-deals';
  function dealSeen(key, date) { try { return (JSON.parse(localStorage.getItem(DEAL_KEY)) || []).some((x) => { const [k, d] = String(x).split('|'); return k === key && Math.abs(new Date(date) - new Date(d)) < 15 * 864e5; }); } catch (e) { return false; } }   // 兩個日期差不到 15 天＝同一筆改日期
  function deal(o) {
    const id = `${o.key}|${o.date}`;   // 同一家之後再成交第二筆，照播
    if (window.__noDeal) return false;   // 給別的測試用：不播
    const age = (Date.now() - new Date(`${o.date}T00:00:00`).getTime()) / 864e5;
    if (!(age >= 0 && age < 8) || dealSeen(String(o.key), o.date) || document.querySelector('.ep-deal')) return false;
    try { const a = JSON.parse(localStorage.getItem(DEAL_KEY)) || []; a.push(id); localStorage.setItem(DEAL_KEY, JSON.stringify(a.slice(-200))); } catch (e) { /* 存不進去就算了 */ }
    const f = innerWidth / innerHeight > 1 ? 'd' : 'm'; const t = tod(); const wet = !!(window.Season && window.Season.wet()); let base = '';
    const L = [wet && `deal-${t}-rain-${f}`, t !== 'night' && `deal-${t}-${f}`, `deal-${f}`].filter(Boolean); const at = (n, x) => `assets/img/real/cg/${n}.${x}`;   // 晚上是煙火；白天、黃昏是滿天氣球（使用者說白天不要看到夜景）；下雨各有一支
    const d = h('div', `ep-deal is-${f} is-${t}`); d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', `成交：${o.name}`);
    const tx = h('div', 'ep-deal-tx'); const nm = h('b', '', o.name); const n = [...o.name].length; if (n > 9) nm.classList.add(n > 16 ? 'is-xl' : 'is-long');
    const amt = h('div', 'ep-deal-amt'); const x = h('button', 'ep-deal-x', '關閉'); x.type = 'button';
    const show = (k) => { amt.replaceChildren(h('strong', '', k.toLocaleString('en-US')), document.createTextNode(' 仟元')); };
    if (o.amount) show(o.amount); else if (o.onAmount) {   // 沒填過金額：可以順手填，不填也沒關係
      const i = h('input', 'money-input'); i.type = 'text'; i.inputMode = 'numeric'; i.autocomplete = 'off'; i.placeholder = '可不填'; i.setAttribute('aria-label', '成交金額（仟元）');
      const ok = () => { const k = window.MoneyInput ? window.MoneyInput.num(i) : Number(i.value.replace(/\D/g, '')); if (k > 0) { show(k); o.onAmount(k); } };
      i.addEventListener('change', ok); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
      amt.append(document.createTextNode('金額 '), i, document.createTextNode(' 仟元'));
    }
    const [, mo, da] = o.date.split('-').map(Number);
    tx.append(h('small', '', `${mo} 月 ${da} 日　成交`), nm, amt, x); d.append(tx); document.body.append(d);
    let v = null; let set = false;
    const go = () => { if (set) return; set = true; d.classList.add('is-on'); };
    const still = () => { if (set) return; if (v) v.remove(); v = null; const im = new Image(); im.alt = ''; im.onload = go; im.onerror = () => { const n = L[L.indexOf(base) + 1]; if (n) { base = n; im.src = at(n, 'webp'); } else go(); }; base = L[0]; im.src = at(base, 'webp'); d.prepend(im); };
    const close = () => { if (d.classList.contains('is-out')) return; document.removeEventListener('keydown', key, true); d.classList.add('is-out'); setTimeout(() => { d.remove(); if (v) v.removeAttribute('src'); }, 520); if (o.onClose) o.onClose(); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', key, true); x.addEventListener('click', close);
    d.addEventListener('click', (e) => { if (!e.target.closest('.ep-deal-tx')) { const i = d.querySelector('input'); if (i && document.activeElement === i) i.blur(); else close(); } });
    if (calm()) { still(); return true; }
    v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; ['muted', 'playsinline', 'disablepictureinpicture'].forEach((k) => v.setAttribute(k, ''));
    v.addEventListener('playing', go, { once: true }); setTimeout(still, 3000);
    d.prepend(v); window.Season.film(v, L, (n) => at(n, 'mp4'), still);
    return true;
  }
  let shown = null;
  function play(o) {
    const opt = o || {};
    if (shown || !document.body) return null;
    const now = new Date();
    const d = h('div', `ep-title ep-${tod()}${calm() ? ' is-calm' : ''}${opt.idle ? ' is-wait' : ''}`);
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
    let off = null;
    const close = () => {
      if (shown !== d) return;
      shown = null;
      d.classList.add('is-out');
      document.removeEventListener('keydown', skip, true); if (off) off();
      setTimeout(() => d.remove(), 560);
    };
    const skip = () => { seen = true; close(); };
    d.addEventListener('click', skip); d.addEventListener('wheel', skip, { passive: true });   // 點、滑滾輪、按鍵都馬上讓開
    document.addEventListener('keydown', skip, true);
    if (opt.idle) {   // 還在載、還沒露出來的時候手一動也算：取消，下次停手再播
      let mv = 0; const ks = ['pointerdown', 'wheel', 'touchstart']; const o2 = { capture: true, passive: true }; const go = (e) => { mv += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); if (mv > 6) close(); };
      ks.forEach((k) => window.addEventListener(k, close, o2)); window.addEventListener('pointermove', go, o2); off = () => { ks.forEach((k) => window.removeEventListener(k, close, o2)); window.removeEventListener('pointermove', go, o2); };
    }
    /* 平面片頭 1.7 秒就收；空拍還在載就等它，最多 3.5 秒（手停下來補播的還沒蓋上畫面，等 8 秒）。載不到、不給播就照平面片頭的時間收 */
    const t0 = performance.now(); const base = opt.ms || 1700; let plain = setTimeout(close, opt.idle ? 8000 : base);
    let n = 0; const seek = () => {
      if (shown !== d || calm()) return; const f = flight(); if (!f) { if ((n += 1) < 9) setTimeout(seek, 100); return; }
      if (!opt.idle) { clearTimeout(plain); plain = setTimeout(close, Math.max(base, 3500)); }
      takeoff(d, f, close, plain, () => { clearTimeout(plain); if (opt.idle) close(); else plain = setTimeout(close, Math.max(0, base - (performance.now() - t0))); });
    }; seek();
    return d;
  }
  function boot() {
    if (AUTO()) return;
    /* 公司電腦：剛打開時太忙、3.5 秒內還是播不出來的，等手停下來、停在名單頁最上面時補播；播之前畫面照舊，手一動就取消（版本 736） */
    let tries = 0; if (window.Rest) window.Rest.on((live) => {
      if (!live || shown || seen || calm()) return; const b = document.getElementById('hudBar');
      if (!b || !b.offsetParent || tries > 4 || document.documentElement.scrollTop > 40 || !flight()) return; tries += 1; window.Rest.stop(); play({ idle: true });
    });
    /* 離開超過一小時再回來，也算重新打開；詳細頁或別的視窗開著（事情做到一半）就不播 */
    let left = 0; document.addEventListener('visibilitychange', () => {
      if (document.hidden) { left = Date.now(); return; }
      if (left && Date.now() - left > 36e5 && !locked() && !document.querySelector('.drawer:not([hidden]), #filtersBackdrop:not([hidden]), #menu:not([hidden])') && flight()) { seen = false; tries = 0; play(); }
      left = 0;
    });
    let waited = 0;
    const go = () => { if (!locked()) { play(); return; } waited += 1; if (waited < 600) setTimeout(go, 500); };   // 鎖著就等解開（最多等五分鐘）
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
    // 版本 705：海報後面掛一份會動的場景，換分頁就換一張（street-film.js）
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
    const ok = () => hero && !hero.hidden && !document.documentElement.classList.contains('is-still') && !document.documentElement.classList.contains('no-motion') && !(window.Rest && !window.Rest.live) && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const step = () => {
      raf = 0; if (!ok()) return;
      x += (tx - x) * 0.1; y += (ty - y) * 0.1;
      hero.style.setProperty('--ep-mx', `${(x * 1.2).toFixed(3)}%`); hero.style.setProperty('--ep-my', `${(y * 2).toFixed(3)}%`);
      hero.style.setProperty('--ep-tx', `${(-x * 3).toFixed(2)}px`); hero.style.setProperty('--ep-ty', `${(-y * 1.5).toFixed(2)}px`);
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.004) raf = requestAnimationFrame(step);
    };
    window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !ok()) return; tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; if (!raf) raf = requestAnimationFrame(step); }, { passive: true });
  }());
  window.Epic = { FLY, clips, play, ascend, deal, counts, paintHero, get showing() { return !!shown; } };
  const start = () => { watchTabs(); boot(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}());

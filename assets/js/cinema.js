/*
 * 電影感（版本 600；使用者 2026/12/21 看了五項特效的建議：「我想要更華麗、更有電影感」「更有沈浸感」「我要所有東西都是」）。
 *
 * 這支是「鏡頭」：別的特效（effects.js、rituals.js）在關鍵時刻叫它，畫面就像電影的一個鏡頭——
 *   上下遮幅黑邊滑進來、四角壓暗、一道橫向的鏡頭光掃過、暖色光斑從側邊漏進來、字卡由遠推近、金粉往上飄。
 * 新的五項：
 *   1. 直通老闆：「誰接的」按老闆存下去 → 今天第一位老闆是整段字卡「直通老闆！」＋吉祥物戴墨鏡比讚；之後的老闆是右上角小徽章 ×N。
 *   2. 準時回撥連擊：今天到期的回撥（以前講到話、下次聯絡日排今天）當天打了 → 右上角時鐘轉一圈、「準時回撥 ×N」；3、5、10 連擊放字卡。
 *   3. 本週達標：字卡「本週達標」＋星星一顆一顆連成星座；頁首放煙火，這天晚上（17:30 後）每 15 分鐘再放一小段，三格海報的星星連成一條線。
 *   4. 天氣：真實氣溫 15 度以下吉祥物圍圍巾、30 度以上戴草帽（weather.js；下雨撐傘是版本 588）；整頁的環境光跟著時段、天氣換色。
 *   5. 行事曆：庶務處理是文件夾、留名片是名片的小圖，第一次出現時彈一下（app.js calIconEl）。
 *
 * 效能（2026/12/21 Windows 詳細頁卡過，教訓寫在 README 版本 594）：
 *   全部是「播一次就拿掉」的真元素，只動 transform／opacity，不用會動的背景圖、不動 filter；同一時間只放一個鏡頭，
 *   播完元素整個移除，平常畫面上沒有任何一直在跑的東西（環境光是靜止的一層半透明色）。
 *   自動化的瀏覽器（測試）不放，測試要看就設 window.__forceMotion；裝置設了「減少動態效果」只出字卡、不動。
 * 全部只是畫面：不寫名單資料、不改狀態、不擋點擊（pointer-events: none）。不放音效。
 * 圖都是自己畫的（墨鏡、讚、時鐘、星座、文件夾、名片），沒有用任何電影、遊戲的標誌、字樣、人物。
 */
(function () {
  const AUTO = () => typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__forceMotion;
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 無痕 */ } };
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const INK = '#2a1750';
  const inkF = (x) => (typeof window !== 'undefined' && window.Film ? window.Film.ink(x) : x);   // 版本 635：劇場版畫法（film-art.js）
  const svgUri = (vb, inner) => `url("data:image/svg+xml,${encodeURIComponent(inkF(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`))}")`;

  // ── 自己畫的小圖 ──
  const ART = {
    shades: svgUri('0 0 64 22', `<g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"><path d="M2,5 H62" fill="none"/><path d="M5,5 H28 Q28,19 17,19 Q6,19 5,5Z" fill="#2a1750"/><path d="M36,5 H59 Q58,19 47,19 Q36,19 36,5Z" fill="#2a1750"/></g><path d="M9,8 L16,8 M40,8 L47,8" stroke="#ff5c98" stroke-width="2.4" stroke-linecap="round"/><path d="M11,12 L14,12 M42,12 L45,12" stroke="#7ad9d2" stroke-width="2" stroke-linecap="round"/>`),
    thumb: svgUri('0 0 40 40', `<g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"><path d="M12,18 L19,6 Q23,4 23,9 L21,16 H32 Q36,17 35,21 L32,33 Q31,36 27,36 H12Z" fill="#ffd978"/><path d="M4,18 H12 V36 H4Z" fill="#ff5c98"/></g><path d="M24,22 H32 M23,27 H31" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>`),
    clock: svgUri('0 0 40 40', `<circle cx="20" cy="22" r="15" fill="#fff" stroke="${INK}" stroke-width="2.6"/><path d="M14,4 h12 M20,4 v3" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M33,9 l3,3" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><g stroke="#ff5c98" stroke-width="2" stroke-linecap="round"><path d="M20,10 v2 M32,22 h-2 M20,34 v-2 M8,22 h2"/></g>`),
    hand: svgUri('0 0 40 40', `<path d="M20,22 V11" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="22" r="2.6" fill="#22bdb6" stroke="${INK}" stroke-width="1.4"/>`),
    scarf: svgUri('0 0 48 30', `<g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" fill="#ff5c98"><path d="M29,13 L28,27 L37,28 L37,14Z" fill="#f0468a"/><path d="M3,3 Q24,10 45,3 Q47,8 45,13 Q24,21 3,13 Q1,8 3,3Z"/><path d="M27,9 L38,7.5 L39,16 L28,17.5Z" fill="#ff86b2"/></g><path d="M10,6.5 L10,14 M18,8 L18,16 M29.5,23 L36,23.5" stroke="#ffd978" stroke-width="2.6" stroke-linecap="round"/>`),
    hat: svgUri('0 0 56 26', `<g stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"><path d="M2,20 Q28,10 54,20 Q28,28 2,20Z" fill="#ffd978"/><path d="M15,17 Q16,3 28,3 Q40,3 41,17 Q28,13 15,17Z" fill="#ffe7a3"/></g><path d="M15.5,15 Q28,11 40.5,15" stroke="#ff5c98" stroke-width="3.2" fill="none"/><path d="M20,8 L22,12 M27,6 L28,10 M34,8 L33,12" stroke="#c9a24a" stroke-width="1.4" stroke-linecap="round"/>`),
    folder: svgUri('0 0 30 24', `<g stroke="${INK}" stroke-width="2" stroke-linejoin="round"><path d="M2,5 H11 L14,8 H28 V22 H2Z" fill="#ffd978"/><path d="M2,11 H28 V22 H2Z" fill="#ffbf47"/></g><path d="M7,16 H18" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`),
    card: svgUri('0 0 30 22', `<g stroke="${INK}" stroke-width="2" stroke-linejoin="round"><rect x="2" y="3" width="26" height="17" rx="2" fill="#fff"/></g><circle cx="9" cy="10" r="3" fill="#ff5c98"/><path d="M15,8 H24 M15,12 H22 M6,16 H24" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`),
    star: svgUri('0 0 24 24', `<path d="M12,1.5 l3.1,6.6 l7.2,.9 l-5.3,5 l1.4,7.1 l-6.4,-3.6 l-6.4,3.6 l1.4,-7.1 l-5.3,-5 l7.2,-.9Z" fill="#ffd978" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`),
  };
  try { Object.entries(ART).forEach(([k, v]) => document.documentElement.style.setProperty(`--cine-${k}`, v)); } catch (e) { /* 單元測試 */ }

  const mascotSrc = () => {
    const p = get('mascot-photo');
    if (/^data:image\/(jpeg|png|webp);base64,/.test(p)) return { src: p, round: /^data:image\/jpeg/.test(p) };
    return null;
  };
  // 吉祥物（他自己放的照片）；沒放就用三格海報那張衝浪板貼紙
  function cameo(cls) {
    const m = mascotSrc();
    const i = h('img', `${cls}${m && m.round ? ' is-round' : ''}`); i.alt = '';
    i.src = m ? m.src : (window.HudArt && window.HudArt.sticker ? window.HudArt.sticker('surf') : '');
    if (m && !m.round && window.mascotShownUrl) { i.style.visibility = 'hidden'; window.mascotShownUrl(m.src).then((u) => { if (u && i.src !== u) i.src = u; }).catch(() => {}).then(() => { i.style.visibility = ''; }); }
    return i;
  }

  /*
   * 鏡頭框：遮幅黑邊＋壓暗四角＋鏡頭光＋漏光＋金粉。o.ms 播多久；o.bars=false 不放黑邊（常常出現的，例如被拒絕的海浪）。
   * 回傳那一層（字卡可以放進去）。同一時間只留一個：新的來了舊的直接收掉。
   */
  let current = null;
  const FILM_FX = {};
  function frame(o) {
    const opt = o || {};
    if (AUTO() || !document.body) return null;
    if (current && current.isConnected) {
      if (opt.minor) return null;   // 次要的（被拒絕的海浪、新貼紙）不搶正在播的鏡頭
      current.remove();
    }
    const still = calm();
    const ms = Math.max(800, opt.ms || 3000);
    const d = h('div', `cine is-${opt.tone || 'gold'}${opt.bars === false ? ' no-bars' : ''}${still ? ' is-calm' : ''}`);
    d.setAttribute('aria-hidden', 'true');
    d.style.setProperty('--cine-ms', `${ms}ms`);
    d.append(h('i', 'cine-vig'));
    if (!still) {
      if (opt.leak !== false) d.append(h('i', 'cine-leak'));
      if (opt.flare !== false) d.append(h('i', 'cine-flare'));
      if (opt.dust !== false) {
        const dust = h('i', 'cine-dust');
        for (let k = 0; k < 14; k += 1) {
          const p = h('b');
          p.style.cssText = `--x:${(k * 7.3 + (k % 3) * 4) % 100}%;--d:${(1.6 + (k % 5) * 0.35).toFixed(2)}s;--l:${(-(k % 4) * 0.3).toFixed(2)}s;--s:${(0.6 + (k % 3) * 0.35).toFixed(2)}`;
          dust.append(p);
        }
        d.append(dust);
      }
    }
    // 版本 638：光影改成即時算的（assets/js/fx3d.js）；跑不動或沒有 WebGL 才用下面的 SVG 電影層
    const svgLayer = () => {
      if (!window.Film || !window.Film.fxLayer || d.querySelector('.cine-film')) return;
      const key = `${opt.tone || 'gold'}|${opt.minor ? 1 : 0}`;
      if (!FILM_FX[key]) FILM_FX[key] = window.Film.fxLayer(opt.tone || 'gold', !!opt.minor);
      const fl = h('i', 'cine-film'); fl.innerHTML = FILM_FX[key];   // 自己畫的向量圖字串
      d.prepend(fl);
    };
    let live = false;
    if (!still && window.FX3D) {
      try { live = window.FX3D.play(d, opt.tone || 'gold', { minor: !!opt.minor, ms, onFail: () => { d.classList.remove('has-fx3d'); svgLayer(); } }); } catch (e) { live = false; }
      if (live) d.classList.add('has-fx3d');
    }
    // 版本 659：再疊上分層（薄霧、光暈、漂浮微塵、輕微視差）
    try { if (!still && window.Depth) window.Depth.layer(d, opt.tone || 'gold'); } catch (e) { console.error('分層', e); }
    // 版本 635：劇場版的電影層（集中線、流動的光帶＋殘影、霞雲散開、光粒子；次要的只飄兩條霞雲）
    if (!still && !live && window.Film && window.Film.fxLayer) {
      const key = `${opt.tone || 'gold'}|${opt.minor ? 1 : 0}`;
      if (!FILM_FX[key]) FILM_FX[key] = window.Film.fxLayer(opt.tone || 'gold', !!opt.minor);
      const fl = h('i', 'cine-film'); fl.innerHTML = FILM_FX[key];   // 自己畫的向量圖字串
      d.append(fl);
    }
    if (opt.bars !== false) d.append(h('i', 'cine-bar is-top'), h('i', 'cine-bar is-bot'));
    document.body.append(d);
    current = d;
    setTimeout(() => d.classList.add('is-out'), ms - 420);
    setTimeout(() => { d.remove(); if (current === d) current = null; }, ms);
    return d;
  }

  // 字卡：小標（kicker）、大字（逐字推進來）、說明；art＝要一起進場的圖
  function card(o) {
    const d = frame({ tone: o.tone, ms: o.ms || 3400, bars: o.bars });
    if (!d) return null;
    const c = h('div', 'cine-card');
    if (o.art) c.append(o.art);
    const t = h('div', 'cine-txt');
    if (o.kicker) t.append(h('small', 'cine-kicker', o.kicker));
    const big = h('b', 'cine-title');
    Array.from(String(o.title || '')).forEach((ch, i) => { const s = h('span', '', ch); s.style.setProperty('--i', String(i)); big.append(s); });
    t.append(big);
    if (o.sub) t.append(h('span', 'cine-sub', o.sub));
    c.append(t);
    if (o.extra) c.append(o.extra);
    d.append(c);
    return d;
  }

  // 右上角的小徽章（常常會出現的用這個，不佔畫面中間）
  function badge(o) {
    if (AUTO() || !document.body) return null;
    const old = document.querySelector('.cine-badge'); if (old) old.remove();
    const b = h('div', `cine-badge is-${o.tone || 'gold'}${calm() ? ' is-calm' : ''}`); b.setAttribute('aria-hidden', 'true');
    if (o.icon) b.append(o.icon);
    const t = h('span', 'cine-badge-t');
    t.append(h('small', '', o.kicker || ''), h('b', '', o.title || ''));
    b.append(t);
    if (o.count) b.append(h('em', 'cine-badge-n', `×${o.count}`));
    b.append(h('i', 'cine-badge-shine'));
    document.body.append(b);
    setTimeout(() => b.remove(), o.ms || 2600);
    return b;
  }

  // ── 1. 直通老闆 ──
  function bossCount(today) {
    const t = today || iso(new Date());
    let s = null; try { s = JSON.parse(get('cine-boss') || 'null'); } catch (e) { s = null; }
    const n = s && s.d === t ? (s.n || 0) + 1 : 1;
    put('cine-boss', JSON.stringify({ d: t, n }));
    return n;
  }
  function shadesOn() {
    const m = document.querySelector('#mascot');
    if (!m || !m.querySelector('img')) return;
    let s = m.querySelector('.cine-shades');
    if (!s) { s = h('i', 'cine-shades'); s.setAttribute('aria-hidden', 'true'); (m.querySelector('.mascot-fig') || m).append(s); }   // 版本 673：掛在玩偶身上，位置照臉算
    m.classList.add('is-boss');
    clearTimeout(shadesOn.t);
    shadesOn.t = setTimeout(() => { m.classList.remove('is-boss'); if (s.isConnected) s.remove(); }, 9000);
  }
  function boss(o) {
    const opt = o || {};
    const n = bossCount(opt.today);
    shadesOn();
    let shown = false;
    if (n === 1 && !opt.quiet && !AUTO()) {
      const art = h('div', 'cine-boss-art');
      const me = cameo('cine-me');
      art.append(me, h('i', 'cine-boss-shades'), h('i', 'cine-boss-thumb'));
      // 版本 673：字卡上的墨鏡也照臉放（圖是等比例縮在方框裡，換算成方框的百分比）
      const fitShades = () => {
        if (!window.mascotWear || !me.naturalWidth) return;
        const round = me.classList.contains('is-round');
        const w = window.mascotWear(me, round ? 'photo' : 'cut');
        const r = me.naturalWidth / me.naturalHeight;
        const sx = round ? 1 : Math.min(1, r); const sy = round ? 1 : Math.min(1, 1 / r);
        art.style.setProperty('--eye-x', `${(1 - sx) * 50 + w.eyeX * sx}%`);
        art.style.setProperty('--eye-y', `${(1 - sy) * 50 + w.eyeY * sy}%`);
        art.style.setProperty('--eye-w', `${w.eyeW * sx}%`);
      };
      me.addEventListener('load', fitShades); if (me.complete) fitShades();
      shown = !!card({ tone: 'gold', kicker: '今天第 1 位老闆', title: '直通老闆！', sub: opt.company ? `${opt.company}・老闆本人接的` : '老闆本人接的，這通值了', art, ms: 3400 });
    } else {
      const ic = h('i', 'cine-ic is-thumb');
      badge({ tone: 'gold', icon: ic, kicker: '老闆本人接的', title: '直通老闆', count: n, ms: 2400 });
    }
    return { n, card: shown };   // card：有沒有放整段字卡（放了，effects.js 就不蓋「第 N 通」）
  }

  // ── 2. 準時回撥連擊（今天到期的回撥當天打了）──
  function comboCount(today) {
    const t = today || iso(new Date());
    let s = null; try { s = JSON.parse(get('cine-combo') || 'null'); } catch (e) { s = null; }
    const n = s && s.d === t ? (s.n || 0) + 1 : 1;
    put('cine-combo', JSON.stringify({ d: t, n }));
    return n;
  }
  const COMBO_BIG = { 3: '三連擊', 5: '五連擊', 10: '十連擊', 15: '十五連擊', 20: '二十連擊' };
  function combo(o) {
    const opt = o || {};
    const n = comboCount(opt.today);
    if (COMBO_BIG[n] && !opt.quiet && !AUTO()) {
      const art = h('div', 'cine-clock-big');
      art.append(h('i', 'cine-clock-face'), h('i', 'cine-clock-hand'));
      card({ tone: 'sea', kicker: `準時回撥 ${n} 次`, title: COMBO_BIG[n], sub: opt.sub || '說好幾點打就幾點打，客戶記得住你', art, ms: 3000 });
    } else {
      const ic = h('i', 'cine-ic is-clock'); ic.append(h('i', 'cine-clock-hand'));
      badge({ tone: 'sea', icon: ic, kicker: opt.sub || '說好幾點打，就幾點打', title: '準時回撥', count: n, ms: 2400 });
    }
    return n;
  }
  // 晚超過 10 分鐘才打：連擊歸零（不放畫面）
  function comboReset(today) { put('cine-combo', JSON.stringify({ d: today || iso(new Date()), n: 0 })); }

  // 下方字幕：左下角一條，像紀錄片的地點字卡（天氣變了用；版本 600）
  let lt = null;
  function lowerThird(top, line, extra) {
    if (AUTO() || !document.body) return null;
    if (lt) lt.remove();
    const d = h('div', `cine-lt${calm() ? ' is-calm' : ''}${extra ? ' has-cheer' : ''}`);
    d.setAttribute('aria-hidden', 'true');
    d.append(h('small', '', top), h('b', '', line));
    if (extra) d.append(h('em', 'cine-cheer', extra));   // 版本 652：一句隨機的鼓勵話，字卡多留幾秒讓他看完
    document.body.append(d);
    lt = d;
    setTimeout(() => { d.remove(); if (lt === d) lt = null; }, extra ? 7600 : 4200);
    return d;
  }

  // ── 3. 本週達標：字卡＋星座、頁首煙火 ──
  function constellation(goal) {
    const n = Math.max(3, Math.min(8, goal || 5));
    const w = 260; const hh = 70;
    const pts = Array.from({ length: n }, (_, i) => [Math.round(18 + (i * (w - 36)) / (n - 1)), Math.round(hh / 2 + Math.sin(i * 1.7) * 20)]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
    const box = h('div', 'cine-stars');
    box.innerHTML = `<svg viewBox="0 0 ${w} ${hh}" aria-hidden="true" focusable="false"><path class="cine-stars-line" d="${line}" pathLength="100"/></svg>`;   // 自己算的座標，沒有外來內容
    pts.forEach((p, i) => { const s = h('i', 'cine-star'); s.style.cssText = `left:${(p[0] / w) * 100}%;top:${(p[1] / hh) * 100}%;--i:${i}`; box.append(s); });
    return box;
  }
  function weekHit(o) {
    const opt = o || {};
    const t = opt.today || iso(new Date());
    put('cine-weekhit', t);
    card({ tone: 'night', kicker: `本週拜訪 ${opt.week || opt.goal || 5}/${opt.goal || 5} 場`, title: '本週達標', sub: `${opt.goal || 5} 顆星連成一條線，今晚頁首放煙火`, extra: constellation(opt.goal), ms: 4200 });
    setTimeout(() => skyShow(9000), 600);
  }
  // 頁首的煙火：幾朵依序炸開（真元素、只動 transform／opacity），播完整層拿掉
  function skyShow(ms) {
    if (AUTO() || calm()) return;
    const top = document.querySelector('.topbar');
    if (!top || top.querySelector('.cine-sky')) return;
    const d = h('div', 'cine-sky'); d.setAttribute('aria-hidden', 'true');
    const COLORS = ['#ffd23c', '#ff3d8b', '#7a45d6', '#ff8a3c', '#16b8ad'];
    const n = 7;
    for (let k = 0; k < n; k += 1) {
      const b = h('i', 'cine-burst');
      b.style.cssText = `--x:${(8 + ((k * 37) % 84))}%;--y:${(22 + ((k * 19) % 30))}%;--c:${COLORS[k % COLORS.length]};--l:${(k * (ms / 1000 - 1.4) / n).toFixed(2)}s;--sz:${56 + (k % 3) * 18}px`;
      for (let r = 0; r < 10; r += 1) { const ray = h('b'); ray.style.setProperty('--r', `${r * 36}deg`); b.append(ray); }
      d.append(b);
    }
    top.prepend(d);
    // 版本 638：頁首的晚間煙火改成即時算的立體煙火（沒有 WebGL 就照舊用上面的）
    try { if (window.FX3D && window.FX3D.play(d, 'fw', { slot: 'sky', ms, scale: 0.7 })) d.classList.add('has-fx3d'); } catch (e) { console.error('特效光影', e); }
    try { if (window.Depth) window.Depth.layer(d, 'fw'); } catch (e) { console.error('分層', e); }
    setTimeout(() => d.remove(), ms);
  }
  // 達標那天：傍晚以後每 15 分鐘再放一小段（頁面開著才放；同一天一開頁也放一次）
  let skyTimer = 0; let skyShownAt = 0;
  function eveningShow() {
    if (get('cine-weekhit') !== iso(new Date())) return;
    const hr = new Date().getHours() + new Date().getMinutes() / 60;
    if (hr < 17.5 && skyShownAt) return;
    if (Date.now() - skyShownAt < 14 * 60 * 1000) return;
    skyShownAt = Date.now();
    skyShow(8000);
  }
  // 三格海報的星星：這週達標就連成一條線（靜止的，不會一直重畫）
  function starsLine(hit) {
    const s = document.querySelector('#hudBar .hud-c .hud-stars');
    if (s) s.classList.toggle('is-linked', !!hit);
  }

  // ── 其他既有特效穿上電影感（effects.js、rituals.js 叫） ──
  const dress = {
    visit() { return frame({ tone: 'gold', ms: 3400 }); },
    hit() { return frame({ tone: 'night', ms: 3600 }); },
    comfort() { return frame({ tone: 'sea', ms: 2700, bars: false, dust: false, minor: true }); },
    sticker() { return frame({ tone: 'gold', ms: 3000, bars: false, minor: true }); },
    sunrise() { return frame({ tone: 'dawn', ms: 3000 }); },
    sheet(wrap, kind) {
      // 開工／收工／明信片：整張蓋上黑邊與鏡頭光，跟著那張卡一起收
      if (AUTO() || !wrap) return;
      wrap.classList.add('is-cine', `cine-${kind === 'open' ? 'dawn' : 'dusk'}`);
      if (calm()) return;
      wrap.append(h('i', 'cine-bar is-top'), h('i', 'cine-bar is-bot'), h('i', 'cine-flare'), h('i', 'cine-leak'));
      // 版本 638：開工是海上的日出、收工是夕陽，即時算的（跟著那張卡一起收）
      try { if (window.FX3D && window.FX3D.play(wrap, kind === 'open' ? 'dawn' : 'dusk', { slot: 'sheet', ms: 9000, scale: 0.75 })) wrap.classList.add('has-fx3d'); } catch (e) { console.error('特效光影', e); }
      try { if (window.Depth) window.Depth.layer(wrap, kind === 'open' ? 'dawn' : 'dusk'); } catch (e) { console.error('分層', e); }
    },
  };

  // 換分頁的過場：一道光從左掃到右（只有一個元素，掃完拿掉）
  function sweep() {
    if (AUTO() || calm() || !document.body) return;
    const old = document.querySelector('.cine-sweep'); if (old) old.remove();
    const s = h('i', 'cine-sweep'); s.setAttribute('aria-hidden', 'true');
    document.body.append(s);
    setTimeout(() => s.remove(), 700);
  }

  if (typeof window !== 'undefined') {
    // 環境光：靜止的一層半透明色，顏色跟著 data-sky／data-weather（CSS）
    const amb = () => { if (document.body && !document.querySelector('.cine-amb')) { const a = h('i', 'cine-amb'); a.setAttribute('aria-hidden', 'true'); document.body.append(a); } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', amb); else amb();
    if (!AUTO()) {
      setTimeout(eveningShow, 2500);
      skyTimer = setInterval(() => { if (!document.hidden) eveningShow(); }, 60 * 1000);
    }
  }

  window.Cinema = { frame, card, badge, boss, combo, comboReset, lowerThird, weekHit, skyShow, starsLine, constellation, dress, sweep, cameo, bossCount, comboCount, _timer: () => skyTimer };
})();

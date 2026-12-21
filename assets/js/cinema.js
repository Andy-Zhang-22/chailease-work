/*
 * 電影感（版本 599；使用者 2026/12/21 看了五項特效提議：「我想要更華麗、更有電影感」）。
 *
 * 關鍵時刻放一段像電影片段的畫面，放完自己拿掉：
 *   - 上下遮幅（深紫，不是黑）滑進來、四周暗角、一道光暈掃過去；
 *   - 片頭式標題：小字副標滑進來、大字從大推到正常（鏡頭推近），底下一條線拉開；
 *   - 需要時加速度線（連擊）或慢動作煙火（effects.js party 的 slow）。
 *   - lowerThird：像紀錄片的下方字幕（天氣用）。
 *
 * 規矩（12/21 Windows 詳細頁卡過的教訓）：只在觸發時放、放完整個拿掉；只動 transform／opacity；
 * 不擋點擊（pointer-events: none）；自動化的瀏覽器、「減少動態效果」的裝置不放動態（減少動態只留標題淡入淡出）。
 * 全部只是畫面，不寫任何資料。圖都是自己畫的，沒有用任何電影、遊戲的標誌或字樣。
 */
(function () {
  'use strict';
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const AUTO = () => typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__forceMotion;
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let cur = null; let curTimer = 0;
  /**
   * scene({ tone, kicker, title, sub, ms, lines, art })
   *   tone：boss｜combo｜goal（配色）；lines：要不要速度線；art：自己畫的 SVG 字串（徽章）。
   * 回傳那個元素（測試用）；不能放時回 null。
   */
  function scene(o) {
    if (AUTO() || !document.body) return null;
    const soft = calm();
    if (cur) { cur.remove(); clearTimeout(curTimer); }
    const ms = soft ? 1600 : (o.ms || 2600);
    const d = h('div', `cine is-${o.tone || 'boss'}${soft ? ' is-calm' : ''}`);
    d.setAttribute('aria-hidden', 'true');
    d.style.setProperty('--cine-ms', `${ms}ms`);
    if (!soft) {
      d.append(h('i', 'cine-vig'), h('i', 'cine-bar is-top'), h('i', 'cine-bar is-bot'), h('i', 'cine-flare'));
      if (o.lines) d.append(h('i', 'cine-lines'));
    }
    const card = h('div', 'cine-card');
    if (o.art) {
      const im = h('img', 'cine-art'); im.alt = '';
      im.src = `data:image/svg+xml,${encodeURIComponent(o.art)}`;
      card.append(im);
    }
    if (o.kicker) card.append(h('small', 'cine-kicker', o.kicker));
    card.append(h('b', 'cine-title', o.title || ''));
    card.append(h('i', 'cine-rule'));
    if (o.sub) card.append(h('span', 'cine-sub', o.sub));
    d.append(card);
    document.body.append(d);
    cur = d;
    curTimer = setTimeout(() => { d.remove(); if (cur === d) cur = null; }, ms + 60);
    return d;
  }

  // 下方字幕：左下角一條，像紀錄片的地點字卡
  let lt = null;
  function lowerThird(top, line) {
    if (AUTO() || !document.body) return null;
    if (lt) lt.remove();
    const d = h('div', `cine-lt${calm() ? ' is-calm' : ''}`);
    d.setAttribute('aria-hidden', 'true');
    d.append(h('small', '', top), h('b', '', line));
    document.body.append(d);
    lt = d;
    setTimeout(() => { d.remove(); if (lt === d) lt = null; }, 4200);
    return d;
  }

  const INK = '#2a1750';
  // 徽章：墨鏡＋比讚（直通老闆）、時鐘（準時回撥）、星座（本週達標）
  const ART = {
    boss: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 64"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M8,18 H112" stroke-linecap="round"/><path d="M14,18 h38 q0,26 -19,26 q-19,0 -19,-26Z" fill="#2a1750"/><path d="M68,18 h38 q0,26 -19,26 q-19,0 -19,-26Z" fill="#2a1750"/><path d="M52,22 q8,-6 16,0" fill="none"/></g><path d="M20,23 l12,0 M74,23 l12,0" stroke="#ff8fbd" stroke-width="3" stroke-linecap="round"/><path d="M22,30 l6,-5 M76,30 l6,-5" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/></svg>`,
    thumb: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><g stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M6,22 h8 v20 h-8Z" fill="#22bdb6"/><path d="M14,24 l8,-12 q2,-6 6,-4 q3,2 1,9 l-1,4 h11 q5,0 4,5 l-3,13 q-1,4 -5,4 h-21Z" fill="#ffd978"/></g></svg>`,
    clock: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M14,10 l-6,6 M50,10 l6,6"/><circle cx="32" cy="35" r="22" fill="#fff"/><circle cx="32" cy="35" r="22" fill="none" stroke="#ff5c98" stroke-width="5" stroke-dasharray="104 200" transform="rotate(-90 32 35)"/><path d="M32,35 V21 M32,35 l9,6"/></g><circle cx="32" cy="35" r="2.6" fill="${INK}"/></svg>`,
    stars: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 60"><path d="M12,44 L44,22 L80,36 L114,14 L148,30" fill="none" stroke="#fff6c9" stroke-width="2.4" stroke-dasharray="5 4"/><g fill="#ffd23f" stroke="${INK}" stroke-width="2" stroke-linejoin="round">${[[12, 44], [44, 22], [80, 36], [114, 14], [148, 30]].map(([x, y]) => `<path d="M${x},${y - 10} l3,7 l7.5,.6 l-5.7,4.8 l1.8,7.4 l-6.6,-4 l-6.6,4 l1.8,-7.4 l-5.7,-4.8 l7.5,-.6Z"/>`).join('')}</g></svg>`,
  };

  window.Cinema = { scene, lowerThird, ART };
})();

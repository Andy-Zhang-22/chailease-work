/*
 * 頁首天氣跟著真的天氣走（版本 588；使用者 2026/12/20 看了五項外觀提議「都做」第三項）：
 * 下雨頁首就下雨、吉祥物撐傘；陰天飄雲；打雷偶爾閃一下。晴天照舊（天色跟時間走，版本 576）。
 *
 * 天氣從 Open-Meteo 的公開預報拿（免金鑰、免註冊），送的是大概的所在區域（版本 589 起；沒定位就是新莊一帶），不送任何名單或使用者的資料；
 * 30 分鐘最多查一次，結果記在這台裝置（localStorage weather-now）。查不到（沒網路、被擋）就當晴天，什麼都不顯示。
 * 動畫只動真元素的 transform／opacity（版本 580 的教訓：手機要順），自動化瀏覽器、減少動態時不跑。
 * 測試：window.__weather = 'rain'｜'cloud'｜'storm'｜'clear' 直接指定，不連網。
 *
 * 版本 599（使用者 2026/12/21「更華麗、更有電影感」第 4 項，天氣跟著吉祥物）：多拿現在的氣溫（同一個查詢，多一個欄位）。
 * 熱（HOT 度以上、沒下雨）吉祥物戴草帽、冷（COLD 度以下）圍圍巾，下雨照舊撐傘（冷又下雨就撐傘＋圍巾）。
 * 天氣或冷熱跟這次打開時不一樣，左下角跳一條像紀錄片的地點字卡（cinema.js lowerThird），一次打開同一種只跳一次。
 * 測試：window.__temp = 數字 直接指定氣溫。
 */
(function () {
  'use strict';
  const KEY = 'weather-now';
  const TTL = 30 * 60 * 1000;
  const LAT = 25.036; const LON = 121.45;   // 新莊分公司一帶（沒有定位時用這裡）
  const urlOf = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,precipitation,temperature_2m&timezone=Asia%2FTaipei`;
  /*
   * 跟著人在哪裡（版本 589；使用者 2026/12/20「天氣能隨著我在的地區改變嗎？」）：用手機／瀏覽器的定位，第一次會跳出「允許取用位置」。
   * 只取大概的區域（經緯度四捨五入到小數一位，約 10 公里一格），只拿來查天氣：不存進裝置、不同步、不送去別的地方。
   * 不允許、定位失敗、10 秒等不到，都照舊用新莊。被拒絕過就不再問（瀏覽器自己記著）。
   */
  let here = null;   // { lat, lon }，只放在記憶體
  let nearMe = false;
  async function placeNow() {
    const geo = typeof navigator !== 'undefined' && navigator.geolocation;
    if (!geo) return null;
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const st = await navigator.permissions.query({ name: 'geolocation' });
        if (st && st.state === 'denied') return null;
      }
    } catch (e) { /* 有些瀏覽器不給查，就直接問 */ }
    return new Promise((ok) => {
      const t = setTimeout(() => ok(null), 10000);
      try {
        geo.getCurrentPosition((p) => {
          clearTimeout(t);
          const r1 = (x) => Math.round(x * 10) / 10;
          ok(p && p.coords ? { lat: r1(p.coords.latitude), lon: r1(p.coords.longitude) } : null);
        }, () => { clearTimeout(t); ok(null); }, { enableHighAccuracy: false, maximumAge: 30 * 60 * 1000, timeout: 9000 });
      } catch (e) { clearTimeout(t); ok(null); }
    });
  }
  const AUTO = typeof navigator !== 'undefined' && navigator.webdriver && !window.__forceMotion;

  // WMO 天氣代碼 → 我們的四種
  function kindOf(code, rain) {
    const c = Number(code);
    if (c >= 95) return 'storm';
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 86) || (c >= 71 && c <= 77) || Number(rain) > 0.1) return 'rain';
    if (c === 2 || c === 3 || c === 45 || c === 48) return 'cloud';
    return 'clear';
  }
  const LABEL = { clear: '晴天', cloud: '多雲', rain: '下雨', storm: '雷雨' };
  const HOT = 29; const COLD = 16;
  let tempNow = null;   // 現在幾度（查不到是 null）
  const bandOf = (t) => (t == null || !Number.isFinite(Number(t)) ? '' : Number(t) >= HOT ? 'hot' : Number(t) <= COLD ? 'cold' : '');

  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* 無痕 */ } }

  async function fetchNow() {
    const c = read();
    if (c && c.temp != null) tempNow = c.temp;
    if (c && Date.now() - c.at < TTL) { nearMe = !!c.near; return c.kind; }
    if (typeof navigator !== 'undefined' && navigator.webdriver) return c ? c.kind : 'clear';   // 自動化瀏覽器（測試）一律不連網
    try {
      here = (await placeNow()) || null;
      nearMe = !!here;
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const t = setTimeout(() => ctl && ctl.abort(), 8000);
      const r = await fetch(urlOf(here ? here.lat : LAT, here ? here.lon : LON), { signal: ctl ? ctl.signal : undefined, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      clearTimeout(t);
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      const cur = j && j.current ? j.current : {};
      const kind = kindOf(cur.weather_code, cur.precipitation);
      tempNow = Number.isFinite(Number(cur.temperature_2m)) ? Math.round(Number(cur.temperature_2m)) : null;
      save({ at: Date.now(), kind, near: nearMe, temp: tempNow });   // 只記天氣和「是不是用定位查的」，不記位置
      return kind;
    } catch (e) {
      save({ at: Date.now(), kind: c ? c.kind : 'clear', temp: c ? c.temp : null });   // 失敗也等 30 分鐘再試，不要一直打
      return c ? c.kind : 'clear';
    }
  }

  // 頁首的一層：雨絲、雲、閃電（真元素，CSS 只動 transform／opacity）
  function layer(kind) {
    const top = document.querySelector('.topbar');
    if (!top) return;
    let w = top.querySelector('.wx');
    if (kind === 'clear') { if (w) w.remove(); return; }
    if (!w) { w = document.createElement('div'); w.className = 'wx'; w.setAttribute('aria-hidden', 'true'); top.prepend(w); }
    if (w.dataset.kind === kind) return;
    w.dataset.kind = kind;
    w.textContent = '';
    const add = (cls, n, style) => { for (let i = 0; i < n; i += 1) { const e = document.createElement('i'); e.className = cls; if (style) e.setAttribute('style', style(i)); w.append(e); } };
    add('wx-cloud', kind === 'cloud' ? 3 : 2, (i) => `--x:${[8, 46, 74][i]}%;--y:${[6, 0, 10][i]}px;--d:${[38, 52, 44][i]}s;--s:${[1, 0.8, 1.15][i]}`);
    if (kind === 'rain' || kind === 'storm') add('wx-drop', 18, (i) => `--x:${(i * 5.6 + (i % 3) * 1.7).toFixed(1)}%;--d:${(0.7 + (i % 4) * 0.12).toFixed(2)}s;--l:${(-(i % 6) * 0.17).toFixed(2)}s`);
    if (kind === 'storm') add('wx-flash', 1);
  }

  function apply(kind) {
    const root = document.documentElement;
    if (!kind || kind === 'clear') delete root.dataset.weather; else root.dataset.weather = kind;
    layer(kind || 'clear');
    const t = window.__temp !== undefined ? window.__temp : tempNow;
    const band = bandOf(t);
    if (band) root.dataset.temp = band; else delete root.dataset.temp;
    gear();
    const m = document.querySelector('#mascot');
    if (m) m.title = (m.title || '').replace(/（.*?）$/, '') + (kind && kind !== 'clear' ? `（${nearMe ? '你這裡' : '新莊'}現在${LABEL[kind]}${t != null ? ` ${t}°C` : ''}）` : t != null && band ? `（${nearMe ? '你這裡' : '新莊'}現在 ${t}°C）` : '');
    tell(kind || 'clear', band, t);
  }
  // 吉祥物的天氣配件：草帽／圍巾（一個真元素掛在吉祥物裡，跟著一起晃；吉祥物重畫後下次 apply／海報重畫會再補上）
  const HAT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 30"><g stroke="${'#2a1750'}" stroke-width="2.4" stroke-linejoin="round"><ellipse cx="32" cy="22" rx="30" ry="7" fill="#f6d27a"/><path d="M16,21 q0,-18 16,-18 q16,0 16,18Z" fill="#ffe29a"/><path d="M16.5,17 q15.5,5 31,0 v4 q-15.5,5 -31,0Z" fill="#ff5c98"/></g><path d="M22,8 q4,-3 9,-3" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
  const SCARF = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 34"><g stroke="${'#2a1750'}" stroke-width="2.4" stroke-linejoin="round"><path d="M4,8 q24,10 48,0 v9 q-24,10 -48,0Z" fill="#ff5c98"/><path d="M38,15 l4,17 h9 l-5,-19Z" fill="#ff5c98"/></g><path d="M10,12 v6 M18,14 v6 M26,15 v6 M34,14 v6 M44,12 v5" stroke="#ffd978" stroke-width="2.4" stroke-linecap="round"/><path d="M41,22 l7,-1 M42,27 l7,-1" stroke="#ffd978" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  function gear() {
    const m = document.querySelector('#mascot');
    if (!m) return;
    const band = document.documentElement.dataset.temp || '';
    const wet = /rain|storm/.test(document.documentElement.dataset.weather || '');
    const want = !m.querySelector('img') ? '' : band === 'cold' ? 'scarf' : band === 'hot' && !wet ? 'hat' : '';
    let g = m.querySelector('.mascot-gear');
    if (!want) { if (g) g.remove(); return; }
    if (g && g.dataset.k === want) return;
    if (!g) { g = document.createElement('i'); g.className = 'mascot-gear'; m.append(g); }
    g.dataset.k = want;
    g.classList.toggle('is-hat', want === 'hat');
    g.classList.toggle('is-scarf', want === 'scarf');
    g.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(want === 'hat' ? HAT : SCARF)}")`;
  }
  // 地點字卡：這次打開第一次看到這種天氣／冷熱才跳（晴天又不冷不熱不跳）
  let told = '';
  function tell(kind, band, t) {
    const key = `${kind}|${band}`;
    if (key === told) return;
    const first = told === '';
    told = key;
    if (kind === 'clear' && !band) return;
    if (!window.Cinema || !document.querySelector('#mascot img')) return;
    const say = band === 'cold' ? (kind === 'rain' || kind === 'storm' ? '又冷又下雨，傘撐好、圍巾圍上' : '有點涼，吉祥物圍上圍巾了')
      : band === 'hot' ? (kind === 'rain' || kind === 'storm' ? '又熱又下雨，出門帶傘' : '好熱，吉祥物戴上草帽了')
        : kind === 'rain' ? '下雨了，吉祥物撐傘陪你打' : kind === 'storm' ? '打雷了，外出拜訪小心' : '陰陰的，適合坐著多打幾通';
    setTimeout(() => window.Cinema.lowerThird(`${nearMe ? '你這裡' : '新莊'}・${LABEL[kind]}${t != null ? `・${t}°C` : ''}`, say), first ? 2600 : 0);
  }

  let busy = false;
  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const forced = window.__weather;
      apply(forced !== undefined ? forced : await fetchNow());
    } finally { busy = false; }
  }

  // 吉祥物撐的傘（自己畫的）：粉紅與藍綠相間的傘面、彎把手
  const UMB = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#2a1750" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M32,24 V54 q0,6 -6,6 q-5,0 -5,-5" fill="none"/><path d="M4,26 Q8,6 32,4 Q56,6 60,26 Q53,21 46,26 Q39,21 32,26 Q25,21 18,26 Q11,21 4,26Z" fill="#ff5c98"/><path d="M18,26 Q22,8 32,4 Q42,8 46,26 Q39,21 32,26 Q25,21 18,26Z" fill="#22bdb6"/><path d="M32,4 V1"/></g><path d="M12,14 Q16,9 21,8" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/></svg>`;
  try { document.documentElement.style.setProperty('--wx-umb', `url("data:image/svg+xml,${encodeURIComponent(UMB)}")`); } catch (e) { /* 單元測試 */ }

  /*
   * 街景跟著時間走（版本 588；使用者 2026/12/20「GTA6的沈浸感很強，你有辦法做嗎」→ 選了「街景隨時間變」）：
   * 名單頁最上面三格海報的街上：路燈、霓虹招牌、車子、機車、路人慢慢經過；天色也跟著暗一點。傍晚起路燈和霓虹一盞一盞亮（--dusk 0～1 慢慢變），
   * 天亮再暗掉。全部自己畫的剪影；只動 transform／opacity，自動化瀏覽器與「減少動態」不動。
   */
  const INK = '#2a1750';
  const svgUri = (w, hh, inner) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hh}">${inner}</svg>`)}")`;
  const ART = {
    car: svgUri(44, 18, `<g stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"><path d="M2,13 L6,8 L14,7 L18,2 L30,2 L33,7 L41,8 L43,13Z" fill="#7ad3ff"/><path d="M19,3.5 L29,3.5 L31,7 L16,7Z" fill="#fff"/></g><circle cx="11" cy="14" r="3" fill="${INK}"/><circle cx="34" cy="14" r="3" fill="${INK}"/>`),
    bike: svgUri(30, 22, `<g stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M6,17 L12,11 H21 L25,17" fill="none"/><path d="M10,11 Q10,7 15,7 H20 L21,11Z" fill="#ff8a3c"/><circle cx="16" cy="3.6" r="3" fill="#ffd978"/><path d="M16,7 L18,11" /></g><circle cx="6" cy="17" r="3.6" fill="${INK}"/><circle cx="25" cy="17" r="3.6" fill="${INK}"/>`),
    walk: svgUri(12, 24, `<g stroke="#fff6dd" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="3.5" r="2.6" fill="#ffd0e4"/><path d="M6,6.5 V15 M6,15 L3,22 M6,15 L9,22 M6,9 L2,13 M6,9 L10,12" fill="none"/></g>`),
    lamp: svgUri(16, 40, `<g stroke="#ffd0e4" stroke-width="1.8" stroke-linecap="round"><path d="M8,40 V6 Q8,2 12,2 H14" fill="none"/><path d="M11,2 h5 l-1,3 h-3Z" fill="#fff6c9"/></g>`),
    neon: svgUri(40, 20, `<rect x="1" y="1" width="38" height="18" rx="4" fill="#3a2370" stroke="#ffd0e4" stroke-width="1.4"/><path d="M11,4 l1.8,3.8 l4.1,.5 l-3,2.8 l.8,4.1 l-3.7,-2 l-3.7,2 l.8,-4.1 l-3,-2.8 l4.1,-.5Z" fill="none" stroke="#ffd978" stroke-width="1.5" stroke-linejoin="round"/><path d="M22,14 q3,-9 6,0 q3,-9 6,0" fill="none" stroke="#ff5c98" stroke-width="2" stroke-linecap="round"/>`),
  };
  // 三格海報裡的小街：每一格一條（格子各自切成斜邊，所以各放各的）。海報重畫完（effects.js refresh）會再叫一次，已經有的不重做
  const PLAN = [
    { lamps: [70], lanes: [['walk', 26, -6], ['walk is-back', 34, -21]] },
    { lamps: [30, 78], neon: 56, lanes: [['car', 9, -2], ['bike', 7, -5], ['car is-back', 12, -8]] },
    { lamps: [60], lanes: [['walk', 30, -12], ['bike is-back', 11, -3]] },
  ];
  function street() {
    const cells = document.querySelectorAll('#hudBar .hud-cell');
    if (!cells.length) return;
    const st = document.documentElement.style;
    if (!st.getPropertyValue('--st-car')) Object.entries(ART).forEach(([k, v]) => st.setProperty(`--st-${k}`, v));
    cells.forEach((cell, n) => {
      if (cell.querySelector(':scope > .street')) return;
      const p = PLAN[n] || PLAN[0];
      const d = document.createElement('span');
      d.className = 'street'; d.setAttribute('aria-hidden', 'true');
      const add = (cls, style, kid) => { const e = document.createElement('i'); e.className = cls; if (style) e.setAttribute('style', style); if (kid) e.append(kid); d.append(e); return e; };
      add('st-tint');
      p.lamps.forEach((x, i) => add('st-lamp', `--x:${x}%;--i:${n + i}`));
      if (p.neon != null) add('st-neon', `--x:${p.neon}%`);
      p.lanes.forEach(([k, dur, lag]) => { const v = document.createElement('i'); v.className = `st-v st-${k}`; add(`st-lane${/is-back/.test(k) ? ' is-back' : ''}`, `--d:${dur}s;--l:${lag}s`, v); });
      cell.prepend(d);
    });
  }
  // 傍晚慢慢暗：16:30 起亮燈，18:30 全亮；清晨 5:00～6:30 慢慢關
  function duskOf(date) {
    const h = date.getHours() + date.getMinutes() / 60;
    if (h >= 18.5 || h < 5) return 1;
    if (h >= 16.5) return (h - 16.5) / 2;
    if (h < 6.5) return 1 - (h - 5) / 1.5;
    return 0;
  }
  function tick() {
    const v = duskOf(new Date());
    document.documentElement.style.setProperty('--dusk', v.toFixed(3));
  }

  function start() {
    street(); tick(); setInterval(tick, 60 * 1000);
    setTimeout(street, 1500);
    refresh();
    setInterval(refresh, 10 * 60 * 1000);   // 開著一整天也會跟著變（實際 30 分鐘才真的查一次）
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  window.Weather = { kindOf, refresh, apply, LABEL, duskOf, tick, street, placeNow, urlOf, gear, bandOf, HOT, COLD };
})();

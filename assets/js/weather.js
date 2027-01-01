/*
 * 頁首天氣跟著真的天氣走（版本 588；使用者 2026/12/20 看了五項外觀提議「都做」第三項）：
 * 下雨頁首就下雨、吉祥物撐傘；陰天飄雲；打雷偶爾閃一下。晴天照舊（天色跟時間走，版本 576）。
 *
 * 天氣從 Open-Meteo 的公開預報拿（免金鑰、免註冊），送的是大概的所在區域（版本 589 起；沒定位就是新莊一帶），不送任何名單或使用者的資料；
 * 30 分鐘最多查一次（沒拿到位置的 5 分鐘後再試，版本 656），結果記在這台裝置（localStorage weather-now）。查不到（沒網路、被擋）就當晴天，什麼都不顯示。
 * 動畫只動真元素的 transform／opacity（版本 580 的教訓：手機要順），自動化瀏覽器、減少動態時不跑。
 * 測試：window.__weather = 'rain'｜'cloud'｜'storm'｜'clear' 直接指定，不連網。
 */
(function () {
  'use strict';
  const KEY = 'weather-now';
  const TTL = 10 * 60 * 1000;   // 版本 665：30 → 10 分鐘（雨停了要跟得上）
  const LAT = 25.036; const LON = 121.45;   // 新莊分公司一帶（沒有定位時用這裡）
  const urlOf = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,precipitation,temperature_2m,wind_speed_10m,wind_gusts_10m&wind_speed_unit=ms&timezone=Asia%2FTaipei`;
  /*
   * 跟著人在哪裡（版本 589；使用者 2026/12/20「天氣能隨著我在的地區改變嗎？」）：用手機／瀏覽器的定位，第一次會跳出「允許取用位置」。
   * 只取大概的區域（經緯度四捨五入到小數一位，約 10 公里一格），只拿來查天氣：不存進裝置、不同步、不送去別的地方。
   * 不允許、定位失敗、等不到，都照舊用新莊（版本 656 起會再試，見下面）。被拒絕過就不再跳出來問（瀏覽器自己記著）。
   */
  let here = null;   // { lat, lon }，只放在記憶體
  let spot = null;   // 沒四捨五入的位置，只放記憶體（找最近的雨量站），不存、不送
  let gauge = null;  // 最近一次雨量站的結果 { name, km, mm10, mm60, rain }
  let temp = null;   // 現在幾度（版本 600：冷圍圍巾、熱戴草帽）
  let nearMe = false;
  /*
   * 版本 656（使用者 2026/12/25「左下角那個怎麼沒跟著我的定位跑，還是顯示新莊」）：
   *   1. iPhone 跳出「允許取用位置」時，以前 10 秒沒按就當作不允許、記成新莊 30 分鐘 → 問的時候等到 60 秒。
   *   2. 拿不到位置的結果不再記 30 分鐘：5 分鐘後、或下次打開系統就再試一次（已經允許的不會再跳出來問）。
   *   3. 字卡寫你在哪一區（例如「板橋區」）：用手機給的位置在這台裝置自己對行政區中心點（app.js DIST_XY），不送出去；
   *      查天氣照舊只送四捨五入到小數一位的大概區域。北北桃以外寫「你這裡」。
   *   4. 拿不到位置時左下角多一顆「📍 改用我的位置」，點了重新要一次位置；被擋住就告訴他手機要去哪裡打開。
   */
  let area = '';     // 例如「板橋區」：只放在記憶體和這台裝置的天氣快取（只有區名，沒有座標）
  let why = '';      // 上次沒拿到位置的原因：denied（不允許）｜timeout（等不到）｜fail｜none（這台不支援）
  const RETRY = 5 * 60 * 1000;
  async function permState() {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const st = await navigator.permissions.query({ name: 'geolocation' });
        return (st && st.state) || '';
      }
    } catch (e) { /* 有些瀏覽器不給查，就直接問 */ }
    return '';
  }
  /*
   * 版本 660（使用者 2026/12/25「我要天氣的設定是跟著我跑，並且顯示地區我全台都會跑」）：全台 368 個鄉鎮市區都對得出「縣市＋區」。
   * 界線檔 assets/data/towns.json（tools/build-towns.mjs 從內政部界線壓成約 200KB）拿到位置時才載一次；
   * 位置在這台裝置上自己比對落在哪一區，座標不存、不送。落在海上或界線縫隙時取 3 公里內最近的一區。
   */
  const VER = (() => { try { return (document.currentScript.src.match(/[?&]v=([^&]+)/) || [])[1] || ''; } catch (e) { return ''; } })();
  let townsP = null;
  function loadTowns() {
    if (!townsP) {
      townsP = fetch(`assets/data/towns.json${VER ? `?v=${VER}` : ''}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (!j || !Array.isArray(j.t)) return null;
        return j.t.map(([n, rings]) => {
          let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
          rings.forEach((r) => { for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1]; } });
          return { n, rings, box: [x0, y0, x1, y1] };
        });
      }).catch(() => null);
      townsP.then((v) => { if (!v) townsP = null; });   // 沒載到下次再試
    }
    return townsP;
  }
  const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i]; const yi = r[i + 1]; const xj = r[j]; const yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  async function townOf(lat, lon) {
    const T = await loadTowns();
    if (!T) return '';
    const x = (lon - 118) * 1000; const y = (lat - 21) * 1000;
    const hit = T.filter((t) => x >= t.box[0] && x <= t.box[2] && y >= t.box[1] && y <= t.box[3] && t.rings.some((r) => inRing(r, x, y)));
    if (hit.length) return hit.sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]))[0].n;
    let best = ''; let bd = 30;   // 30 格≈3 公里
    T.forEach((t) => { if (x < t.box[0] - 30 || x > t.box[2] + 30 || y < t.box[1] - 30 || y > t.box[3] + 30) return; t.rings.forEach((r) => { for (let i = 0; i < r.length; i += 2) { const d = Math.hypot(r[i] - x, r[i + 1] - y); if (d < bd) { bd = d; best = t.n; } } }); });
    return best;
  }
  /** 一區的大概中心（查那一區的天氣用）：界線外框的中間 */
  async function centerOf(name) {
    const T = await loadTowns(); const t = T && T.find((v) => v.n === name);
    if (t) return [21 + (t.box[1] + t.box[3]) / 2000, 118 + (t.box[0] + t.box[2]) / 2000];
    return (window.DistXY && window.DistXY[name]) || null;
  }
  // 界線檔載不到時的備用：北北桃行政區中心點（app.js DIST_XY）
  function areaOf(lat, lon) {
    const T = (typeof window !== 'undefined' && window.DistXY) || {};
    let best = ''; let bd = Infinity;
    Object.entries(T).forEach(([k, [y, x]]) => {
      const d = Math.hypot((lat - y) * 111, (lon - x) * 101);   // 公里（台灣這個緯度一度經度約 101 公里）
      if (d < bd) { bd = d; best = k; }
    });
    // 版本 658：12 公里內寫區名；再遠一點（山區、區很大）至少寫縣市；離北北桃 30 公里以上才寫不出來
    if (!best || bd > 30) return '';
    return bd <= 12 ? best : best.slice(0, 3);
  }
  // 版本 709：電腦沒有 GPS，瀏覽器用網路或 Wi-Fi 猜位置，誤差可能好幾公里，區名就會寫錯。電腦上誤差超過 1 公里就不採用（用新莊；Wi-Fi 定得準的多半在 100 公尺內）；手機照舊
  const ROUGH_M = 1000;
  const isPhone = () => /iPhone|iPad|iPod|Android|Mobile/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let acc = null;   // 最近一次定位的誤差（公尺），只放記憶體，設定裡寫給他看
  const accText = () => (!Number.isFinite(acc) ? '' : acc >= 1000 ? `誤差約 ${Math.round(acc / 1000)} 公里` : `誤差約 ${Math.max(10, Math.round(acc / 10) * 10)} 公尺`);
  function placeNow(fromTap) {
    const geo = typeof navigator !== 'undefined' && navigator.geolocation;
    if (!geo) { why = 'none'; return Promise.resolve(null); }
    return (fromTap ? Promise.resolve('') : permState()).then((st) => {
      if (st === 'denied') { why = 'denied'; return null; }
      // 還沒決定（會跳出來問）時等他按：60 秒；已經允許的 15 秒
      const wait = st === 'granted' ? 15000 : 60000;
      return new Promise((ok) => {
        const t = setTimeout(() => { why = 'timeout'; ok(null); }, wait);
        try {
          geo.getCurrentPosition((p) => {
            clearTimeout(t);
            if (!p || !p.coords) { why = 'fail'; ok(null); return; }
            const r1 = (x) => Math.round(x * 10) / 10;
            acc = Number.isFinite(p.coords.accuracy) ? p.coords.accuracy : null;
            if (!isPhone() && acc > ROUGH_M) { why = 'rough'; spot = null; ok(null); return; }
            why = '';
            const la = p.coords.latitude; const lo = p.coords.longitude;
            spot = { lat: la, lon: lo };   // 只放記憶體：在裝置上找最近的雨量站用，不存、不送
            townOf(la, lo).catch(() => '').then((n) => { area = n || areaOf(la, lo); ok({ lat: r1(la), lon: r1(lo) }); });
          }, (e) => { clearTimeout(t); why = e && e.code === 1 ? 'denied' : e && e.code === 3 ? 'timeout' : 'fail'; ok(null); },
          { enableHighAccuracy: false, maximumAge: fromTap ? 0 : 10 * 60 * 1000, timeout: 20000 });
        } catch (e) { clearTimeout(t); why = 'fail'; ok(null); }
      });
    });
  }
  // 自己選的區（版本 658）：只記區名（例如「新北市板橋區」）在這台裝置；有選就不問手機位置
  const PICK = 'weather-place';
  function picked() { try { const k = localStorage.getItem(PICK) || ''; return /^.{2}[縣市].+/.test(k) ? k : ''; } catch (e) { return ''; } }
  function pick(k) { try { if (k) localStorage.setItem(PICK, k); else localStorage.removeItem(PICK); } catch (e) { /* 無痕 */ } }
  const where = () => (nearMe ? (area || '目前位置') : '新北市新莊區');
  /* 版本 759：首頁風景跟著人在哪一區（street-film.js here()）。只有真的定位到、或他自己選的那一區才算；電腦猜不準、不允許、預設的新莊回 ''，這次剛好等不到回 null */
  function place() {
    const m = /^(.{2}[縣市])(.+)$/.exec(nearMe ? area : '');
    if (m) return { city: m[1], district: m[2], picked: !!picked() };   // picked＝他自己選的區（版本 767：比今天的行程優先）
    return !nearMe && (why === 'timeout' || why === 'fail') ? null : '';
  }
  const AUTO = typeof navigator !== 'undefined' && navigator.webdriver && !window.__forceMotion;

  // WMO 天氣代碼 → 我們的四種
  // 版本 665：這個來源是「氣象模型算出來的」，不是雨量站量的；以前只要代碼是毛毛雨或算出 0.1 毫米就畫下雨，常常外面沒下系統卻在下。
  // 現在要「算出來這一小時有 0.5 毫米以上」才算下雨（或代碼是雨而且至少 0.3 毫米）；不到的當多雲。雷雨、下雪照舊。
  function kindOf(code, rain) {
    const c = Number(code); const mm = Number(rain) || 0;
    if (c >= 95) return 'storm';
    if (c >= 71 && c <= 77) return 'rain';
    const wetCode = (c >= 51 && c <= 67) || (c >= 80 && c <= 86);
    if (mm >= 0.5 || (wetCode && mm >= 0.3)) return 'rain';
    if (wetCode || mm > 0 || c === 2 || c === 3 || c === 45 || c === 48) return 'cloud';
    return 'clear';
  }
  // 版本 665：他說「這裡沒下雨」＝那一區兩小時內都當多雲（只記區名與時間，換區就不算）
  const DRY = 'weather-dry'; const DRY_MS = 2 * 60 * 60 * 1000;
  function dryNow() { try { const d = JSON.parse(localStorage.getItem(DRY) || 'null'); return !!(d && d.w === where() && Date.now() - d.at < DRY_MS); } catch (e) { return false; } }
  function sayDry(on) { try { if (on) localStorage.setItem(DRY, JSON.stringify({ at: Date.now(), w: where() })); else localStorage.removeItem(DRY); } catch (e) { /* 無痕 */ } }
  const seen = (k) => ((k === 'rain' || k === 'storm') && dryNow() ? 'cloud' : k);
  const LABEL = { clear: '晴天', cloud: '多雲', rain: '下雨', storm: '雷雨' };
  const COLD = 15; const HOT = 30;
  const tempFeel = (t) => (t === null || t === undefined || !Number.isFinite(Number(t)) ? '' : Number(t) <= COLD ? 'cold' : Number(t) >= HOT ? 'hot' : '');

  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* 無痕 */ } }

  // ── 版本 665：中央氣象署自動雨量站（實際量到的雨）──
  // 授權碼是使用者自己申請的，只存在這台裝置（localStorage cwa-key），不進程式、不同步；位置不送出去：抓全台測站回來在裝置上找最近的。
  const CWA = 'cwa-key';
  function cwaKey(v) {
    try { if (v === undefined) return localStorage.getItem(CWA) || ''; if (v) localStorage.setItem(CWA, String(v).trim()); else localStorage.removeItem(CWA); } catch (e) { /* 無痕 */ }
    return '';
  }
  const cwaUrl = (key) => `https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0002-001?Authorization=${encodeURIComponent(key)}&RainfallElement=Past10Min,Past1hr&GeoInfo=Coordinates`;
  const NEAR_KM = 8; const FRESH_MS = 40 * 60 * 1000;
  // 回來的 JSON → 離 (lat, lon) 最近、資料夠新的那一站；8 公里內沒有就 null。量到負數（-99 故障／-998 連續沒雨）當 0。
  function gaugeOf(j, lat, lon, now) {
    const list = j && j.records && Array.isArray(j.records.Station) ? j.records.Station : [];
    const num = (x) => { const n = Number(x && x.Precipitation !== undefined ? x.Precipitation : x); return Number.isFinite(n) ? n : NaN; };
    let best = null;
    const kx = 111.32 * Math.cos(lat * Math.PI / 180);
    list.forEach((st) => {
      const cs = st && st.GeoInfo && Array.isArray(st.GeoInfo.Coordinates) ? st.GeoInfo.Coordinates : [];
      const c = cs.find((x) => /WGS84/i.test(x.CoordinateName || '')) || cs[cs.length - 1];
      if (!c) return;
      const la = Number(c.StationLatitude); const lo = Number(c.StationLongitude);
      if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
      const t = Date.parse(st.ObsTime && st.ObsTime.DateTime ? st.ObsTime.DateTime : '');
      if (Number.isFinite(t) && (now || Date.now()) - t > FRESH_MS) return;
      const el = st.RainfallElement || {};
      const m10 = num(el.Past10Min); const m60 = num(el.Past1hr);
      if (Number.isNaN(m10) || m10 <= -90 && m10 > -900) return;   // 這一站故障
      const km = Math.hypot((la - lat) * 110.57, (lo - lon) * kx);
      if (km <= NEAR_KM && (!best || km < best.km)) best = { name: String(st.StationName || ''), km: Math.round(km * 10) / 10, mm10: Math.max(0, m10), mm60: Math.max(0, Number.isNaN(m60) ? 0 : m60) };
    });
    if (best) best.rain = best.mm10 > 0;
    return best;
  }
  /* 颱風天的風：平均 6 級以上（10.8 公尺／秒）而且陣風 8 級以上（17.2），或陣風 10 級以上（24.5）；平常的陣雨、東北季風不算 */
  const galeOf = (w, g) => (Number(w) >= 10.8 && Number(g) >= 17.2) || Number(g) >= 24.5;
  const blow = (on) => { document.documentElement.dataset.wind = on ? 'gale' : ''; if (window.StreetFilm && blow.was !== undefined && blow.was !== !!on) window.StreetFilm.refresh(); blow.was = !!on; };
  // 雨量站說了算：量到雨＝下雨（模型說雷雨就留雷雨）；沒量到＝不畫雨（模型說雨／雷雨的改多雲）
  function byGauge(kind, g) {
    if (!g) return kind;
    if (g.rain) return kind === 'storm' ? 'storm' : 'rain';
    return kind === 'rain' || kind === 'storm' ? 'cloud' : kind;
  }
  let cwaErr = '';
  async function gaugeNow(at) {
    const key = cwaKey();
    if (!key || !at) return null;
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const t = setTimeout(() => ctl && ctl.abort(), 12000);
      const r = await fetch(cwaUrl(key), { signal: ctl ? ctl.signal : undefined, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      clearTimeout(t);
      if (!r.ok) { cwaErr = r.status === 401 || r.status === 403 ? 'key' : 'net'; return null; }
      const g = gaugeOf(await r.json(), at.lat, at.lon);
      cwaErr = g ? '' : 'far';
      return g;
    } catch (e) { cwaErr = 'net'; return null; }
  }

  let lastLook = 0;
  async function fetchNow() {
    const c = read();
    // 版本 658：舊版存的「有定位」記錄沒有區名（只寫得出「你這裡」），當作過期重查
    // 版本 660：舊記錄的區名沒有縣市（或沒有區名）就作廢；人會移動，定位的記錄每 5 分鐘（或回到這個畫面時）再看一次在哪一區，換區了就重查天氣
    const auto = typeof navigator !== 'undefined' && navigator.webdriver;
    if (c && (c.pick || '') === picked() && !(c.near && !/[縣市]/.test(c.area || '')) && Date.now() - c.at < (c.near ? TTL : RETRY)) {
      let moved = false;
      if (c.near && !c.pick && !auto && Date.now() - lastLook > RETRY) {
        lastLook = Date.now();
        const was = c.area; const p = await placeNow();
        if (p && area && area !== was) moved = true; else area = was;
      }
      if (!moved) { gauge = c.g || null; nearMe = !!c.near; area = (c.near && c.area) || ''; why = c.why || ''; temp = Number.isFinite(c.temp) ? c.temp : null; blow(c.gale); return c.kind; }
    }
    if (typeof navigator !== 'undefined' && navigator.webdriver) return c ? c.kind : 'clear';   // 自動化瀏覽器（測試）一律不連網
    try {
      area = '';
      const pk = picked();
      const xy = pk ? await centerOf(pk) : null;
      if (xy) { here = { lat: Math.round(xy[0] * 10) / 10, lon: Math.round(xy[1] * 10) / 10 }; spot = { lat: xy[0], lon: xy[1] }; area = pk; why = ''; } else { here = (await placeNow()) || null; lastLook = Date.now(); }
      nearMe = !!here;
      if (!here) area = '';
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const t = setTimeout(() => ctl && ctl.abort(), 8000);
      const r = await fetch(urlOf(here ? here.lat : LAT, here ? here.lon : LON), { signal: ctl ? ctl.signal : undefined, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      clearTimeout(t);
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      const cur = j && j.current ? j.current : {};
      let kind = kindOf(cur.weather_code, cur.precipitation);
      // 版本 665：有氣象署授權碼就用最近雨量站「實際量到的」決定有沒有下雨（沒有、抓不到、附近沒站就照上面模型算的）
      gauge = await gaugeNow(spot || { lat: LAT, lon: LON });
      kind = byGauge(kind, gauge); const strong = galeOf(cur.wind_speed_10m, cur.wind_gusts_10m); blow(strong);
      temp = Number.isFinite(Number(cur.temperature_2m)) && cur.temperature_2m !== null ? Math.round(Number(cur.temperature_2m)) : null;
      save({ at: Date.now(), kind, gale: strong, near: nearMe, temp, area: nearMe ? area : '', why: nearMe ? '' : why, pick: pk, g: gauge ? { name: gauge.name, km: gauge.km, mm10: gauge.mm10, rain: gauge.rain } : null });   // 只記天氣、「是不是用定位查的」和區名，不記座標
      return kind;
    } catch (e) {
      save({ at: Date.now(), kind: c ? c.kind : 'clear', why, ...(nearMe && area ? { near: true, area, pick: picked() } : {}) });   // 失敗也等一下再試（沒定位 5 分鐘），不要一直打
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
    // 冷熱（15 度以下、30 度以上）只給左下角字卡用。版本 680：吉祥物不再跟著天氣穿戴（圍巾、草帽、傘都拿掉）。測試：window.__temp
    const tc = window.__temp !== undefined ? window.__temp : temp;
    const feel = tempFeel(tc);
    if (feel) root.dataset.temp = feel; else delete root.dataset.temp;
    layer(kind || 'clear');
    tell(kind || 'clear', feel, tc);
    chip(kind || 'clear', tc);
  }

  /*
   * 地點字卡（版本 600）：這次打開第一次看到這種天氣／冷熱、或之後變了，左下角跳一條像紀錄片的字卡（cinema.js lowerThird）。
   * 晴天又不冷不熱不跳；同一種一次打開只跳一次。
   */
  /*
   * 版本 658（使用者 2026/12/25 重開後貼截圖「怎麼沒看到」「長這樣」，接著「我還是沒辦法設定天氣」）：
   * 左下角的字卡只出現幾秒就走，之後完全看不到現在算的是哪一區，也沒有地方可以設定。
   * 分頁列下面右邊留一顆小標，一直在：「📍板橋區 🌧18°」；沒拿到位置時「📍新莊 🌧18°・點我設定」。
   * 點它打開「天氣要看哪裡」：用手機定位（被擋住就說明去哪裡開），或自己選一區（定位拿不到、不準時用；只記區名在這台裝置 weather-place）。平常不用設定：預設就跟著手機定位。
   */
  const ICON = { clear: '☀️', cloud: '☁️', rain: '🌧', storm: '⛈' };
  // 版本 660（使用者「頁首還是沒有天氣」）：改放頁首，系統名稱下面那一行，一直在：「📍新北市板橋區 🌧12°」；點它設定
  function chip(kind, t) {
    const host = typeof document !== 'undefined' && document.querySelector('.topbar .brand > div');
    if (!host) return;
    const old = document.querySelector('main.layout > .wx-chip'); if (old) old.remove();
    let b = host.querySelector('.brand-wx');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'brand-wx';
      b.addEventListener('click', setup);
      host.append(b);
    }
    const deg = Number.isFinite(t) ? `${t}°` : '';
    const ask = !nearMe;
    b.classList.toggle('is-ask', ask);
    // 這一行不撐寬頁首（最窄的 iPhone 名稱會被擠到按鈕下面）：字放在不佔寬度的 span 裡，最寬只到右邊按鈕前；放不下先拿掉縣市，再放不下才省略
    let sp = b.firstElementChild;
    if (!sp) { sp = document.createElement('span'); b.textContent = ''; b.append(sp); }
    const tail = ` ${ICON[kind] || ''}${deg}`;
    const full = `📍${ask ? (why === 'rough' ? '定位不準・用新莊' : '沒定位・用新莊') : where()}`;
    sp.textContent = full + tail;
    const fit = () => {
      const act = document.querySelector('.topbar-actions');
      const room = act ? Math.floor(act.getBoundingClientRect().left - b.getBoundingClientRect().left - 6) : 0;
      sp.style.maxWidth = room > 40 ? `${room}px` : '';
      sp.textContent = full + tail;
      if (!ask && sp.scrollWidth > sp.clientWidth + 1 && /^.{2}[縣市]./.test(where())) sp.textContent = `📍${where().slice(3)}${tail}`;
    };
    fit();
    if (!b.dataset.fit) { b.dataset.fit = '1'; window.addEventListener('resize', () => { const f = b._fit; if (f) f(); }); }
    b._fit = fit;
    b.setAttribute('aria-label', `天氣地點：${where()}${ask ? (why === 'rough' ? '（定位不準）' : '（沒拿到位置）') : ''}，現在${LABEL[kind]}${deg ? ` ${t} 度` : ''}，點這裡設定`);
  }
  function setup() {
    const old = document.querySelector('.wx-help'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'wx-help wx-setup'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', '天氣要看哪裡');
    const dev = isPhone() ? '手機' : '電腦';
    const p = document.createElement('p'); p.textContent = `天氣要看哪裡？現在是「${where()}」${picked() ? '（你自己選的）' : nearMe ? `（${dev}定位${accText() ? `，${accText()}` : ''}）` : why === 'rough' ? `（${dev}猜的位置不準，${accText() || '誤差太大'}，所以沒採用）` : `（沒拿到${dev}的位置）`}${!isPhone() && !picked() ? '。電腦沒有衛星定位，常會猜錯區；不對就在下面自己選一區，這台會記住' : ''}。首頁的風景也會跟著這一區換（北北基桃）`;
    const g = document.createElement('button'); g.type = 'button'; g.className = 'wx-geo'; g.textContent = `📍 用${dev}定位`;
    g.addEventListener('click', () => { pick(''); d.remove(); askHere(); });
    const sel = document.createElement('select'); sel.setAttribute('aria-label', '自己選一區');
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = '或自己選一區…'; sel.append(o0);
    const fill = (names) => {
      const groups = {};
      names.forEach((k) => { (groups[k.slice(0, 3)] = groups[k.slice(0, 3)] || []).push(k); });
      Object.entries(groups).forEach(([city, ks]) => {
        const og = document.createElement('optgroup'); og.label = city;
        ks.forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = `${city}${k.slice(3)}`; if (k === picked()) o.selected = true; og.append(o); });
        sel.append(og);
      });
    };
    // 全台各鄉鎮市區（界線檔載不到就只有北北桃）
    loadTowns().then((T) => fill(T ? T.map((t) => t.n) : Object.keys((typeof window !== 'undefined' && window.DistXY) || {})));
    sel.addEventListener('change', async () => {
      if (!sel.value) return;
      pick(sel.value); d.remove();
      try { localStorage.removeItem(KEY); } catch (e) { /* 無痕 */ }
      told = '';
      await refresh();
    });
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '關閉'; x.addEventListener('click', () => d.remove());
    // 版本 665：畫面在下雨但外面沒下 → 按一下，這一區兩小時內不畫雨
    const cur = (document.documentElement.dataset.weather || '');
    let dry = null;
    if (cur === 'rain' || cur === 'storm' || dryNow()) {
      dry = document.createElement('button'); dry.type = 'button'; dry.className = 'wx-dry';
      const on = dryNow();
      dry.textContent = on ? '☔ 其實有下雨（照系統查到的）' : '🌂 我這裡沒下雨';
      dry.addEventListener('click', async () => { sayDry(!on); d.remove(); told = ''; await refresh(); });
    }
    // 版本 665：氣象署授權碼（用雨量站實際量到的雨）
    const kb = document.createElement('div'); kb.className = 'wx-key';
    const has = !!cwaKey();
    const ks = document.createElement('p');
    ks.textContent = has
      ? (gauge ? `☔ 雨量站：${gauge.name}站（${gauge.km} 公里）這 10 分鐘 ${gauge.rain ? `量到 ${gauge.mm10} 毫米` : '沒量到雨'}`
        : cwaErr === 'key' ? '⚠ 授權碼不對，請重貼' : cwaErr === 'far' ? '附近 8 公里沒有雨量站，先照預報' : cwaErr === 'net' ? '⚠ 氣象署連不上，先照預報' : '已貼授權碼，下次更新就會用雨量站')
      : '想更準：貼上中央氣象署的授權碼，就改用雨量站實際量到的雨';
    const ki = document.createElement('input'); ki.type = 'password'; ki.autocomplete = 'off'; ki.placeholder = has ? '已貼好（要換再貼新的）' : '貼上授權碼（CWA- 開頭）'; ki.setAttribute('aria-label', '氣象署授權碼');
    const kok = document.createElement('button'); kok.type = 'button'; kok.textContent = has ? '更新' : '存起來';
    kok.addEventListener('click', async () => {
      const v = ki.value.trim(); if (!v && !has) return;
      if (v) cwaKey(v);
      try { localStorage.removeItem(KEY); } catch (e) { /* 無痕 */ }
      d.remove(); told = ''; await refresh(); setup();
    });
    kb.append(ks, ki, kok);
    if (has) { const kx = document.createElement('button'); kx.type = 'button'; kx.className = 'wx-key-x'; kx.textContent = '拿掉'; kx.addEventListener('click', () => { cwaKey(''); gauge = null; d.remove(); setup(); }); kb.append(kx); }
    d.append(...[p, dry, g, sel, kb, x].filter(Boolean)); document.body.append(d);
  }

  let told = '';
  // 版本 652：這次打開第一張字卡多一句隨機的鼓勵話（cheer.js）；晴天又不冷不熱也會跳這一次
  const cheer = () => { try { return window.Cheer ? window.Cheer.pick() : ''; } catch (e) { return ''; } };
  function tell(kind, band, t) {
    const key = `${kind}|${band}`;
    if (key === told) return;
    const first = told === '';
    told = key;
    if (!window.Cinema || !window.Cinema.lowerThird) return;
    if (kind === 'clear' && !band) {
      if (first) setTimeout(() => window.Cinema.lowerThird(`${where()}・${LABEL.clear || '晴'}${Number.isFinite(t) ? `・${t}°C` : ''}`, '天氣不錯，適合多打幾通', cheer()), 2600);
      return;
    }
    const wet = kind === 'rain' || kind === 'storm';
    const say = band === 'cold' ? (wet ? '又冷又下雨，出門帶傘、多穿一件' : '有點涼，出門多穿一件')
      : band === 'hot' ? (wet ? '又熱又下雨，出門帶傘' : '好熱，記得多喝水')
        : kind === 'rain' ? '下雨了，出門記得帶傘' : kind === 'storm' ? '打雷了，外出拜訪小心' : '陰陰的，適合坐著多打幾通';
    setTimeout(() => window.Cinema.lowerThird(`${where()}・${LABEL[kind]}${Number.isFinite(t) ? `・${t}°C` : ''}`, say, first ? cheer() : ''), first ? 2600 : 0);
  }

  /*
   * 版本 656：拿不到位置時左下角的「📍 改用我的位置」（字卡走了之後出現，12 秒後自己收；一次打開只出現一次）。
   * 點了直接跟手機要位置（iPhone 要從點按才肯問）；拿到就重查天氣、字卡寫你在的區；被擋住就說要去手機哪裡打開。
   */
  let offered = false;
  const AUTO_B = () => typeof navigator !== 'undefined' && navigator.webdriver && !window.__forceMotion;
  function offer() {
    if (offered || nearMe || why === 'none' || why === 'rough' || AUTO_B() || !document.body) return;
    offered = true;
    setTimeout(() => {
      if (nearMe || document.querySelector('.wx-here')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'wx-here';
      b.textContent = why === 'denied' ? '📍 天氣用的是新莊・點這裡看怎麼開定位' : '📍 天氣用的是新莊・點這裡改用我的位置';
      b.addEventListener('click', () => { b.remove(); askHere(); });
      document.body.append(b);
      setTimeout(() => b.remove(), 12000);
    }, 10600);   // 第一張字卡帶鼓勵話會留 7.6 秒（版本 652），等它走了才出現
  }
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function help(msg) {
    const old = document.querySelector('.wx-help'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'wx-help'; d.setAttribute('role', 'dialog');
    const p = document.createElement('p'); p.textContent = msg;
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '知道了'; x.addEventListener('click', () => d.remove());
    d.append(p, x); document.body.append(d);
  }
  const HOW = () => (isIOS()
    ? '手機沒讓系統拿位置。到 iPhone 的「設定」→「隱私權與安全性」→「定位服務」：最上面要打開，往下點「Safari 網站」選「使用 App 期間」。再到「設定」→「App」→「Safari」→「位置」選「詢問」或「允許」（舊版 iPhone 是「設定」→「Safari」→「位置」）。改好把系統整個關掉重開，跳出來問的時候按「允許」。'
    : '瀏覽器沒讓系統拿位置。點網址列左邊的小圖示 →「位置」改成「允許」，再重新整理。電腦的話也要在 Windows「設定」→「隱私權與安全性」→「位置」打開。');
  async function askHere() {
    const p = await placeNow(true);
    if (!p && why === 'rough') { told = ''; try { localStorage.removeItem(KEY); } catch (e) { /* 無痕 */ } await refresh(); setup(); return; }
    if (!p) { help(why === 'denied' ? HOW() : '等不到手機給的位置（室內收訊差時常這樣），過一下再點一次，或走到窗邊試試。'); return; }
    try { localStorage.removeItem(KEY); } catch (e) { /* 無痕 */ }
    told = '';
    await refresh();
  }

  let busy = false;
  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const forced = window.__weather;
      apply(forced !== undefined ? seen(forced) : seen(await fetchNow()));
      try { if (window.StreetFilm && window.StreetFilm.here) window.StreetFilm.here(place()); } catch (e) { console.error('風景跟著定位', e); }
      if (forced === undefined) offer();
    } finally { busy = false; }
  }

  const inkF = (x) => (typeof window !== 'undefined' && window.Film ? window.Film.ink(x) : x);   // 版本 635：劇場版畫法（film-art.js）

  /*
   * 街景跟著時間走（版本 588；使用者 2026/12/20「GTA6的沈浸感很強，你有辦法做嗎」→ 選了「街景隨時間變」）：
   * 名單頁最上面三格海報的街上：路燈、霓虹招牌、車子、機車、路人慢慢經過；天色也跟著暗一點。傍晚起路燈和霓虹一盞一盞亮（--dusk 0～1 慢慢變），
   * 天亮再暗掉。全部自己畫的剪影；只動 transform／opacity，自動化瀏覽器與「減少動態」不動。
   */
  const INK = '#2a1750';
  const svgUri = (w, hh, inner) => `url("data:image/svg+xml,${encodeURIComponent(inkF(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hh}">${inner}</svg>`))}")`;
  const ART = {
    // 版本 636：車子換成寫實的超跑（real-art.js），沒有就照舊
    car: window.Film && window.Film.real ? svgUri(44, 18, window.Film.car(44, 18)) : svgUri(44, 18, `<g stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"><path d="M2,13 L6,8 L14,7 L18,2 L30,2 L33,7 L41,8 L43,13Z" fill="#7ad3ff"/><path d="M19,3.5 L29,3.5 L31,7 L16,7Z" fill="#fff"/></g><circle cx="11" cy="14" r="3" fill="${INK}"/><circle cx="34" cy="14" r="3" fill="${INK}"/>`),
    bike: svgUri(30, 22, `<g stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M6,17 L12,11 H21 L25,17" fill="none"/><path d="M10,11 Q10,7 15,7 H20 L21,11Z" fill="#ff8a3c"/><circle cx="16" cy="3.6" r="3" fill="#ffd978"/><path d="M16,7 L18,11" /></g><circle cx="6" cy="17" r="3.6" fill="${INK}"/><circle cx="25" cy="17" r="3.6" fill="${INK}"/>`),
    walk: svgUri(12, 24, `<g stroke="#fff6dd" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="3.5" r="2.6" fill="#ffd0e4"/><path d="M6,6.5 V15 M6,15 L3,22 M6,15 L9,22 M6,9 L2,13 M6,9 L10,12" fill="none"/></g>`),
    // 版本 636 寫實：金屬燈桿（左亮右暗）＋發光的燈罩，不再是粉色線條
    lamp: window.Film && window.Film.real ? svgUri(16, 40, '<defs><linearGradient id="lp" x1="0" x2="1"><stop offset="0" stop-color="#8a7f96"/><stop offset=".45" stop-color="#4a4058"/><stop offset="1" stop-color="#241c30"/></linearGradient></defs><path d="M7.2,40 V7 Q7.2,2.2 12,2.2 H14 V3.8 H12 Q8.8,3.8 8.8,7 V40Z" fill="url(#lp)"/><rect x="5.6" y="37" width="4.8" height="3" rx="1" fill="#3a3046"/><path d="M10.6,2 h5.4 l-1.2,3.2 h-3Z" fill="#5a5066"/><ellipse cx="13.3" cy="5.4" rx="1.8" ry=".7" fill="#fffbe0"/>') : svgUri(16, 40, `<g stroke="#ffd0e4" stroke-width="1.8" stroke-linecap="round"><path d="M8,40 V6 Q8,2 12,2 H14" fill="none"/><path d="M11,2 h5 l-1,3 h-3Z" fill="#fff6c9"/></g>`),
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
    // 天氣查不到（沒網路、被擋）也照樣給一句鼓勵話
    setTimeout(() => { if (told === '' && window.Cinema && window.Cinema.lowerThird) { told = 'cheer'; const c = cheer(); if (c) window.Cinema.lowerThird('今天的一句', c); } }, 9000);
    setInterval(refresh, 10 * 60 * 1000);   // 開著一整天也會跟著變（實際 30 分鐘才真的查一次）
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  window.Weather = { kindOf, galeOf, refresh, apply, LABEL, duskOf, tick, street, placeNow, urlOf, tempFeel, areaOf, askHere, where, place, chip, setup, picked, townOf, loadTowns, sayDry, dryNow, gaugeOf, byGauge, cwaKey, cwaUrl };
})();

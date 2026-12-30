/*
 * 風景跟著天氣和日期換（版本 716；使用者 2026/12/28 對「四季、天氣、節慶版風景」回「做」）。
 *
 * 跨年（12/24～1/8，12/31、1/1 前後各一週）：晚上（19:00～5:00）是煙火夜景、城市長滿，白天和黃昏照平常（版本 736；使用者 2026/12/29「白天別看到夜景吧」「這樣感覺很怪」，之前是整天）；三個煙火位置，水面倒影與樓面被照亮的那一層是 Blender 算的
 *   （scene.py ONLY=fw：天空與燈全關、只留煙火的光），這裡照每一朵的顏色與亮度疊上去；火花是顯示卡即時畫的，每一朵都不一樣，偶爾排出年份。
 * 下雨（天氣是下雨、雷雨）：路面積水反光的那一套底圖（檔名多 -rain），雨絲與水面的漣漪在 street-film.js 的顯示卡程式裡畫。
 * 影片每個時段、下雨都有自己的一支（使用者 2026/12/29「所有影片都有早中晚的版本嗎」「天氣也都有嗎」→「全做」）：wet() 現在是不是下雨、film() 要播哪一支（epic.js、street-film.js、hud-art.js 共用），一次只載一支。
 * 只有畫面，不寫資料、沒有聲音。測試：window.__season = 'newyear'｜'newday'（跨年的白天、黃昏）｜'rain'｜''，跨年再加 -rain 就是跨年遇到下雨。
 */
(() => {
  const WET = ['city', 'sea', 'palms', 'hills', 'isles', 'drive', 'road'];   // 下雨版算好的場景
  /*
   * 節慶（使用者 2026/12/28「把所有台灣的節慶都算成影片給我」「並且前後一週都保留那個風格」）：節日前 7 天到後 7 天，三格、其他分頁的海報、頁首都用那個節慶的版本，
   * 開場空拍也換成節慶那一支；下雨也不換掉。兩個節慶重疊時用離得近的，一樣近就用還沒到的那個。清明、二二八不做。
   * FEST：場景、時段（節慶版只算這一種）；跨年是七個場景都有煙火。
   */
  const FEST = { newyear: ['city', 'night'], lunar: ['drive', 'dusk'], yuanxiao: ['hills', 'night'], mazu: ['sea', 'dusk'], duanwu: ['sea', 'day'], qixi: ['isles', 'night'], zhongyuan: ['sea', 'night'], zhongqiu: ['palms', 'night'], guoqing: ['road', 'night'], xmas: ['palms', 'night'] };
  const READY = ['newyear', 'lunar', 'yuanxiao', 'mazu', 'duanwu', 'qixi', 'zhongyuan', 'zhongqiu', 'guoqing', 'xmas'];   // 圖和影片都裝好、可以上的
  /* 農曆的日子換成國曆：除夕、元宵、媽祖生日、端午、七夕、中元、中秋（2027 年對過公開的行事曆；瀏覽器內建的農曆在 2027、2030 年初會差一天，所以用表） */
  const DAYLONG = [];   // 白天、黃昏、晚上 × 晴、雨都有自己的圖和影片的節慶：整天都用，跟著時間和天氣走（使用者 2026/12/29「全做」「沒做的都要」）
  const LUNAR = {
    2027: '0205 0220 0429 0609 0808 0816 0915', 2028: '0125 0209 0417 0528 0826 0903 1003', 2029: '0212 0227 0506 0616 0816 0824 0922', 2030: '0202 0217 0425 0605 0805 0813 0912', 2031: '0122 0206 0414 0624 0824 0901 1001',
    2032: '0210 0225 0502 0612 0812 0820 0919', 2033: '0130 0214 0422 0601 0801 0809 0908', 2034: '0218 0305 0511 0620 0820 0828 0927', 2035: '0207 0222 0430 0610 0810 0818 0916', 2036: '0127 0211 0419 0530 0828 0905 1004',
    2037: '0214 0301 0508 0618 0817 0825 0924', 2038: '0203 0218 0427 0607 0807 0815 0913', 2039: '0123 0207 0416 0527 0826 0903 1002', 2040: '0211 0226 0503 0614 0814 0822 0920',
  };
  const LKEY = ['lunar', 'yuanxiao', 'mazu', 'duanwu', 'qixi', 'zhongyuan', 'zhongqiu']; const day = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
  function spans(y) {   // 這一年每個節慶從哪天到哪天；過年連假算同一段（除夕到初五），跨年是 12/31～1/1
    const o = [['guoqing', day(y, 10, 10), day(y, 10, 10)], ['xmas', day(y, 12, 25), day(y, 12, 25)], ['newyear', day(y, 12, 31), day(y + 1, 1, 1)]];
    (LUNAR[y] || '').split(' ').forEach((x, i) => { if (x) { const a = day(y, +x.slice(0, 2), +x.slice(2)); o.push([LKEY[i], a, i ? a : a + 5]); } }); return o;
  }
  function near(d) {   // 今天算哪個節慶
    const y = d.getFullYear(); const t = day(y, d.getMonth() + 1, d.getDate()); let best = null;
    [...spans(y - 1), ...spans(y)].forEach(([k, a, b]) => { const g = t < a ? a - t : t > b ? t - b : 0; if (g <= 7 && READY.includes(k) && (!best || g < best.g || (g === best.g && a > best.a))) best = { k, g, a }; });
    return best ? best.k : '';
  }
  /* 夜景的節慶（跨年、元宵、七夕、中元、中秋、國慶、聖誕）只在晚上用，白天、黃昏照平常的風景；過年、媽祖是黃昏、端午是白天，照舊整天。DAYLONG 裡的不受這條限制 */
  const dark = (d) => (typeof window.__tod === 'number' ? window.__tod >= 0.85 : d.getHours() >= 19 || d.getHours() < 5);
  /* 過渡期（版本 749；使用者 2026/12/30「先把區域的拿掉換上跨年晚上版，等做完在上原本的」）：各區有實拍影片的才放（版本 753，street-film.js 的 SHOT）。跨年白天的新影片做好了（版本 752），NIGHTLONG 清空＝晚上才放夜景 */
  const NIGHTLONG = [];
  const fest = (d) => { const k = near(d); return k && FEST[k][1] === 'night' && !dark(d) && !NIGHTLONG.includes(k) && !DAYLONG.includes(k) ? '' : k; };
  const on = (d, w) => fest(d) || (w === 'rain' || w === 'storm' ? 'rain' : '');   // 這一天、這個天氣要用哪一套
  const pick = () => {
    if (typeof window.__season === 'string') return window.__season === 'newday-rain' ? 'rain' : window.__season.replace(/-rain$/, '');
    return navigator.webdriver ? '' : on(new Date(), document.documentElement.dataset.weather);   // 自動化瀏覽器預設不換，別的測試才不會到了那幾天就看到夜景
  };
  const allnight = () => NIGHTLONG.includes(pick());   // 現在是不是整天都放晚上版：頁首、海報、最下面、整頁的天色一起照晚上（street-film.js、street3d.js 的 tod）
  const wet = () => { if (typeof window.__season === 'string') return /rain$/.test(window.__season); const w = document.documentElement.dataset.weather; return !navigator.webdriver && (w === 'rain' || w === 'storm'); };   // 現在是不是下雨（節慶期間也算）
  /* 颱風天（使用者 2026/12/29「打雷、颱風天」回「做」）：平均風 6 級以上或陣風 8 級以上（weather.js 照真實的風寫在 html[data-wind]）。大浪、吹彎的椰子樹那一套底圖（檔名 -gale），載不到就用下雨那一套。測試 window.__wind = 'gale' */
  const gale = () => (typeof window.__wind === 'string' ? window.__wind === 'gale' : !navigator.webdriver && document.documentElement.dataset.wind === 'gale');
  /* 打雷：天氣是雷雨 */
  const bolt = () => (typeof window.__weather === 'string' || !navigator.webdriver) && document.documentElement.dataset.weather === 'storm';
  /* 播一支影片：names 由最合適的排到最普通的，前一支載不到就換下一支，全部載不到才叫 bad */
  function film(v, names, src, bad) { const L = names.filter((n, i) => n && names.indexOf(n) === i); let i = 0; const go = () => { const k = i; v.dataset.film = L[i]; v.src = src(L[i]); const p = v.play(); if (p && p.catch) p.catch((e) => { if (k === i && e && e.name === 'NotAllowedError') bad(); }); }; v.addEventListener('error', () => { i += 1; if (i < L.length) go(); else bad(); }); go(); }
  /*
   * 真的實拍的節慶（版本 758；使用者 2026/12/30「我都要影片且真實度要高」）：r-f-<節慶>-<時段>[-rain]。過年白天、黃昏、晚上都有，跟著時間走；其他的是夜景，只在晚上。
   * 影片載不到（unreal）就退回原本算好的那一張；自動化瀏覽器平常也用原本的，要測實拍就設 window.__shots。
   */
  const REAL = { lunar: ['day', 'dusk', 'night'], yuanxiao: ['night'], qixi: ['night'], zhongyuan: ['night'], zhongqiu: ['night'], guoqing: ['night'], xmas: ['night'] };
  const dead = new Set(); const real = (k) => !!REAL[k] && !dead.has(k) && (!navigator.webdriver || !!window.__shots); const unreal = (k) => dead.add(k);
  const DECO = '2027';   // 白天、黃昏的跨年氣球上寫的年份：過了這次跨年要重算才會再出現（deco.py 的 YEAR）
  const year = () => { const d = new Date(); return String(d.getFullYear() + (d.getMonth() === 11 ? 1 : 0)); };
  const area = (s) => !!(window.Area && window.Area.has(s));   // 北北基桃各區：晴、雨兩套，沒有節慶版
  /* 這個場景現在用哪一套：tod 要不要換時段、wet 底圖加 -rain、fw 有沒有煙火 */
  function of(scene) {
    const k = pick(); const s = { key: '', tod: '', wet: false, fw: false, fest: '', calm: false, ny: false };   // fest 底圖換節慶版、calm 海上已經有船或水燈，不停帆船也不開車船過去
    if (POS[scene] && (k === 'newday' || window.__season === 'newday-rain' || ((!k || k === 'rain') && !navigator.webdriver && typeof window.__season !== 'string' && near(new Date()) === 'newyear'))) { s.key = 'newyear'; s.ny = year() === DECO; }   // 跨年的白天、黃昏：放真實影片（street-film.js 的 REAL），載不到才是平常的風景＋裝飾（festoon）；測試用 window.__season = 'newday'
    if (k === 'newyear' && POS[scene]) { s.key = k; s.tod = 'night'; s.fw = true; s.ny = year() === DECO && (!navigator.webdriver || !!window.__shots); if (wet() && WET.includes(scene)) { s.key = 'newyear-rain'; s.wet = true; } } else if (area(scene) ? wet() : k === 'rain' && WET.includes(scene)) { s.key = s.key ? 'newyear-rain' : k; s.wet = true; } else if (FEST[k] && FEST[k][0] === scene && real(k)) { s.wet = wet(); s.key = s.wet ? `${k}-rain` : k; s.tod = REAL[k].length > 1 ? '' : REAL[k][0]; s.fest = k; s.real = true; s.calm = true; } else if (FEST[k] && FEST[k][0] === scene) { const all = DAYLONG.includes(k); s.wet = all && wet(); s.key = s.wet ? `${k}-rain` : k; s.tod = all ? '' : FEST[k][1]; s.fest = k; s.fw = k === 'guoqing' && (!all || dark(new Date())); s.calm = ['mazu', 'duanwu', 'zhongyuan'].includes(k); }   // 版本 760：晚上也是真的實拍（ny-night-*），載不到才是原本算的煙火夜景
    if (gale() && !s.fw && !s.fest && !s.ny && (WET.includes(scene) || area(scene))) { s.key = 'gale'; s.wet = true; s.gale = true; }
    return s;
  }

  /* 三個煙火的位置（佔整張圖的比例：左右、上下、半徑），跟算倒影時同一個攝影機投影出來的（fw.json） */
  const POS = {"city":{"d":[[0.1921,0.2029,0.056],[0.4627,0.1374,0.0559],[0.7428,0.2264,0.0561]],"m":[[0.2402,0.2612,0.0883],[0.5166,0.1856,0.0875],[0.7357,0.294,0.0887]],"w":[[0.1863,0.2346,0.0258],[0.519,0.1562,0.0257],[0.7947,0.2444,0.0258]]},"drive":{"d":[[0.2195,0.2317,0.051],[0.4659,0.1721,0.0509],[0.7208,0.2531,0.0511]],"m":[[0.2598,0.2785,0.0815],[0.515,0.2088,0.0808],[0.7173,0.3088,0.0819]],"w":[[0.2017,0.231,0.0245],[0.518,0.1564,0.0245],[0.7801,0.2403,0.0245]]},"hills":{"d":[[0.1926,0.2113,0.056],[0.4628,0.146,0.0558],[0.7424,0.2347,0.056]],"m":[[0.2415,0.2755,0.0879],[0.5165,0.2009,0.0869],[0.7346,0.3081,0.0883]],"w":[[0.1863,0.2317,0.0258],[0.519,0.1533,0.0257],[0.7947,0.2415,0.0258]]},"isles":{"d":[[0.1913,0.1875,0.0562],[0.4626,0.1216,0.0561],[0.7433,0.2111,0.0562]],"m":[[0.2388,0.2456,0.0888],[0.5167,0.1691,0.0881],[0.7368,0.2788,0.0891]],"w":[[0.1859,0.1842,0.0258],[0.519,0.1055,0.0258],[0.7951,0.194,0.0258]]},"palms":{"d":[[0.1926,0.2102,0.0559],[0.4628,0.1449,0.0558],[0.7424,0.2336,0.056]],"m":[[0.2415,0.2749,0.0878],[0.5165,0.2002,0.0869],[0.7346,0.3074,0.0883]],"w":[[0.1861,0.2053,0.0258],[0.519,0.1267,0.0258],[0.7949,0.2151,0.0258]]},"road":{"d":[[0.194,0.2251,0.0557],[0.463,0.1603,0.0555],[0.7413,0.2484,0.0557]],"m":[[0.2624,0.306,0.0808],[0.5151,0.2378,0.0797],[0.7158,0.3357,0.0812]],"w":[[0.187,0.2291,0.0257],[0.519,0.1509,0.0257],[0.794,0.2389,0.0257]]},"sea":{"d":[[0.1787,0.1884,0.0585],[0.4611,0.12,0.0584],[0.7533,0.2129,0.0585]],"m":[[0.2209,0.2426,0.0948],[0.5178,0.1614,0.0939],[0.7531,0.2778,0.0952]],"w":[[0.186,0.1955,0.0258],[0.519,0.1169,0.0258],[0.795,0.2053,0.0258]]}};

  /* 節慶期間三格和其他分頁的海報固定用哪個場景；跨年七個場景都有，只有第一次打開先放城市（開場影片是城市） */
  const scene = () => { const k = pick(); return k !== 'newyear' && FEST[k] ? FEST[k][0] : ''; };
  const first = () => { const k = pick() || (navigator.webdriver ? '' : near(new Date())); return FEST[k] && (k === 'newyear' || scene()) ? FEST[k][0] : ''; };   // 跨年期間白天也先放城市（看得到塔吊）

  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const COL = [[[1, .55, .12], [1, .30, .05]], [[1, .10, .16], [1, .60, .18]], [[.12, .45, 1], [.60, .85, 1]], [[1, .70, .30], [1, .48, .10]], [[1, .16, .50], [1, .66, .36]], [[.14, .95, .42], [1, .84, .36]], [[.50, .24, 1], [.28, .72, 1]]];
  const RISE = 1.15; const PERIOD = [4.8, 4.8, 4.8]; const OFF = [3.3, 0, 1.6];
  const LOW = { m: [.05, .10, .035], d: [.03, .06, .02], w: [0, .05, 0] };   // 手機三格上緣有跑馬燈、角落有字：往下讓一點
  /* 現在這一刻三個位置各在放什麼（只看時間算，停了再開也接得上） */
  function show(t, slot, plain) {   // plain＝前面有樹的場景，年份會被擋住，不排
    const T = t + OFF[slot]; const n = Math.floor(T / PERIOD[slot]); const age = T - n * PERIOD[slot] - RISE; const h = (k) => hash(n * 7 + slot * 3.3 + 1, k);
    const kind = !plain && slot === 1 && n % 4 === 1 ? 2 : h(1) < .26 ? 1 : 0;   // 0 菊花、1 垂柳（金色、拖得長）、2 年份
    const c = kind === 1 ? COL[3] : kind === 2 ? COL[0] : COL[[0, 2, 4, 5, 1, 6][(n * 2 + slot * 3 + Math.floor(n / 3)) % 6]]; const life = kind === 0 ? 2.5 : kind === 1 ? 3.7 : 4.6;
    const glow = age < 0 ? 0 : Math.min(1, age / .06) * (Math.exp(-age * (kind ? .85 : 1.35)) * (1 - Math.min(1, Math.max(0, age / life)) ** 3));
    return { age, kind, c, life, glow, dx: (h(3) - .5) * .5, dy: (h(4) - .5) * .4, k: kind === 2 ? 1.05 : 1.05 + h(5) * .55, seed: h(6) * 40, a: h(7) * 6.28, b: (h(8) - .5) * 1.1 };
  }

  const N = 380; const SEG = 7;
  const VS = `attribute vec3 d; attribute vec4 r; attribute vec3 q; attribute vec2 y; uniform vec2 c; uniform float R; uniform float asp; uniform float age; uniform float life; uniform float kind; uniform float seed; uniform vec2 rot; uniform float px; varying float a; varying float s; varying float hot; varying vec2 uv; varying float mixc;
    vec2 at(float t){
      t = max(t, 0.); vec3 e = d; float cx = cos(rot.y), sx = sin(rot.y), cy = cos(rot.x), sy = sin(rot.x); e.yz = vec2(e.y * cx - e.z * sx, e.y * sx + e.z * cx); e.xz = vec2(e.x * cy - e.z * sy, e.x * sy + e.z * cy);
      float k = kind > .5 ? 1.25 : 2.1; float g = (1. - exp(-k * t)); vec2 p = e.xy * g * (kind > .5 ? 1.75 : 1.65) * (.86 + .22 * r.x) * (kind < .5 && r.w < .3 ? .5 : 1.); p.y -= (kind > .5 ? .17 : .085) * t * t / (1. + .28 * t);
      if (kind > 1.5) { float h = 1. - exp(-3.1 * t); p = y * h * vec2(2.9, 2.9) + vec2(r.x - .5, r.y - .5) * .03; p.y -= max(0., t - 3.1) * max(0., t - 3.1) * .20 * (.6 + r.z); }
      return p; }
    void main(){
      float len = kind > 1.5 ? .10 + .25 * exp(-age * 2.) : kind > .5 ? .95 : .34; float t1 = age - len * q.x, t2 = age - len * (q.x + 1. / ${SEG}.);
      vec2 p1 = at(t1), p2 = at(t2); vec2 v = p1 - p2; float l = length(v); vec2 n = l > 1e-5 ? vec2(-v.y, v.x) / l : vec2(0., 1.); if (l <= 1e-5) v = vec2(1., 0.);
      float w = px * (kind > 1.5 ? 1.8 : 1.15) * (1. - .55 * q.x) * (.8 + .5 * r.y); vec2 p = mix(p2, p1, q.y); vec2 o = vec2(p.x * R, -p.y * R * asp) + vec2(n.x * w, -n.y * w * asp) * q.z; vec2 f = c + o;
      float z = age / life; float fade = (1. - smoothstep(.45 + .35 * r.z, 1., z)) * (.55 + .45 * exp(-age * 1.2)); float tw = z > .5 ? .35 + .65 * step(.45, fract(sin(floor(age * 17. + r.w * 50.) * 12.9 + r.w * 78.2) * 43758.5)) : 1.;
      a = step(0., t2) * smoothstep(.0, .02, l * R / px * .02 + (kind > 1.5 ? .02 : 0.)) * fade * tw * (1. - (q.x + (1. - q.y) / ${SEG}.)) * (kind > 1.5 ? smoothstep(0., .5, age) : 1.); s = q.z; hot = exp(-age * 2.2) * (1. - q.x); mixc = kind < .5 && r.w < .3 ? 1. : smoothstep(.12, .55, z + .15 * r.x); uv = f;
      gl_Position = vec4(f.x * 2. - 1., 1. - f.y * 2., 0., 1.); }`;
  const FSP = `precision mediump float; varying float a; varying float s; varying float hot; varying vec2 uv; varying float mixc; uniform vec3 c1; uniform vec3 c2; uniform sampler2D M; uniform float hasM; uniform float gain; uniform float core;
    void main(){ float g = exp(-s * s * 5.5) - .004; vec3 c = mix(c1, c2, mixc); c = mix(c, vec3(1., .96, .88), clamp(hot * hot * 1.2 + g * g * .20, 0., .85) * core); float m = hasM > .5 ? texture2D(M, uv).a : 1.; gl_FragColor = vec4(min(c * g * a * m * gain, vec3(1.)), 1.); }`;
  const VSQ = 'attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }';
  /* 倒影與被照亮的樓面（三張灰階疊成一長條）＋煙火附近的雲與煙被染亮 */
  const FSL = `precision highp float; varying vec2 v; uniform sampler2D L; uniform sampler2D K; uniform sampler2D M; uniform float hasM; uniform float t; uniform float hor; uniform float asp; uniform vec4 g0; uniform vec4 g1; uniform vec4 g2; uniform vec3 p0; uniform vec3 p1; uniform vec3 p2;
    float h2(vec2 p){ p = fract(p * vec2(127.34, 311.71)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    float lt(vec2 u, float i){ return texture2D(L, vec2(u.x, (clamp(u.y, .004, .996) + i) / 3.)).r; }
    vec3 halo(vec3 p, vec4 g){ vec2 d = (v - p.xy) * vec2(1., 1. / asp) / p.z; float r = dot(d, d); return g.rgb * g.a * (exp(-r * .22) * .30 + exp(-r * .035) * .13) * (.55 + .9 * ns(d * 1.3 + p.xy * 40. + vec2(t * .08, t * .03))); }
    void main(){ vec4 k = texture2D(K, v); vec2 u = v; float z = clamp((v.y - hor) / (1. - hor), 0., 1.); float s = 1. / (z + .05);
      u += k.r * vec2(ns(vec2(v.x * asp * 5. * s, s * 7. + t * .9)) - .5, ns(vec2(v.x * asp * 6. * s + 9., s * 9. - t * 1.2)) - .5) * vec2(.05 / asp, .035) * (.12 + z);
      vec3 c = g0.rgb * g0.a * lt(u, 0.) + g1.rgb * g1.a * lt(u, 1.) + g2.rgb * g2.a * lt(u, 2.); float m = hasM > .5 ? texture2D(M, v).a : 1.; float sky = m * (1. - smoothstep(hor - .05, hor, v.y));
      c = c * 2.1 + (halo(p0, g0) + halo(p1, g1) + halo(p2, g2)) * sky; gl_FragColor = vec4(min(c, vec3(.96)), 1.); }`;

  function digits(txt) {   // 年份：把字畫在小畫布上，取有字的點
    const c = document.createElement('canvas'); c.width = 220; c.height = 76; const x = c.getContext('2d'); x.font = '900 80px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(txt, 110, 42, 212); const d = x.getImageData(0, 0, 220, 76).data; const on = (i, j) => i >= 0 && j >= 0 && i < 220 && j < 76 && d[(j * 220 + i) * 4 + 3] > 128;
    const P = []; for (let j = 0; j < 76; j += 1) for (let i = 0; i < 220; i += 1) if (on(i, j) && (!on(i - 9, j) || !on(i + 9, j) || !on(i, j - 9) || !on(i, j + 9))) P.push([(i - 110) / 110, -(j - 38) / 110]);
    const out = []; for (let i = 0; i < N; i += 1) out.push(P.length ? P[Math.floor((i + .5) / N * P.length)] : [0, 0]); return out;
  }

  /* 接在 street-film.js 的顯示卡畫面後面：同一個畫布、畫完底圖再加光 */
  function fireworks(gl) {
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('煙火', gl.getShaderInfoLog(o)); return o; };
    const prog = (v, f, at) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); at.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i += 1) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return gl.getProgramParameter(p, gl.LINK_STATUS) ? { p, u } : null; };
    const S = prog(VS, FSP, ['d', 'r', 'q', 'y']); const Q = prog(VSQ, FSL, ['p']); if (!S || !Q) return null;
    const Y = digits(year()); const A = [];
    for (let i = 0; i < N; i += 1) {   // 球面上平均分布的方向
      const z = 1 - 2 * (i + .5) / N; const w = Math.sqrt(1 - z * z); const g = i * 2.39996; const R = [1, 2, 3, 4].map((k) => hash(i, k));
      for (let k = 0; k < SEG; k += 1) [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]].forEach(([e, side]) => A.push(w * Math.cos(g), z, w * Math.sin(g), ...R, k / SEG, e, side, ...Y[i]));
    }
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(A), gl.STATIC_DRAW); const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const tex = (unit) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); return x; };
    const L = tex(2); const M = tex(3); let hasM = 0; let plain = false; let P = null;
    return {
      load(light, front, pos, fmt, trees) { plain = trees; P = pos && pos.map((p, i) => [p[0], p[1] + LOW[fmt][i], p[2]]); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, L); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, light); hasM = front ? 1 : 0; gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, M); if (front) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, front); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); },
      draw(t, hor, asp, dpx) {
        if (!P) return; const W = [0, 1, 2].map((i) => show(t, i, plain)); const at = (i) => [P[i][0] + W[i].dx * P[i][2], P[i][1] + W[i].dy * P[i][2] * asp, P[i][2] * W[i].k];
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
        gl.useProgram(Q.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); for (let i = 1; i < 4; i += 1) gl.disableVertexAttribArray(i); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1i(Q.u.K, 1); gl.uniform1i(Q.u.L, 2); gl.uniform1i(Q.u.M, 3); gl.uniform1f(Q.u.hasM, hasM); gl.uniform1f(Q.u.t, t); gl.uniform1f(Q.u.hor, hor); gl.uniform1f(Q.u.asp, asp);
        W.forEach((w, i) => { const f = Math.min(1, Math.max(0, w.age / w.life) * 2.2); gl.uniform4f(Q.u[`g${i}`], ...w.c[0].map((v, k) => v + (w.c[1][k] - v) * f), w.glow); gl.uniform3f(Q.u[`p${i}`], ...at(i)); }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.useProgram(S.p); gl.bindBuffer(gl.ARRAY_BUFFER, buf); [3, 4, 3, 2].reduce((o, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, o); return o + n * 4; }, 0);
        gl.uniform1i(S.u.M, 3); gl.uniform1f(S.u.hasM, hasM); gl.uniform1f(S.u.asp, asp);
        W.forEach((w, i) => {
          const p = at(i); gl.uniform1f(S.u.seed, w.seed); gl.uniform3f(S.u.c1, ...w.c[0]); gl.uniform3f(S.u.c2, ...w.c[1]);
          if (w.age < 0) {   // 升空：一小撮火花拖著尾巴往上
            const z = 1 + w.age / RISE; const e = 1 - (1 - z) * (1 - z); gl.uniform2f(S.u.c, p[0] + (1 - e) * .02 * (w.dx > 0 ? 1 : -1), hor - .01 + (p[1] - hor + .01) * e); gl.uniform1f(S.u.R, P[i][2] * .05); gl.uniform1f(S.u.age, .55); gl.uniform1f(S.u.life, 3); gl.uniform1f(S.u.kind, 0); gl.uniform1f(S.u.px, dpx); gl.uniform1f(S.u.core, 1); gl.uniform1f(S.u.gain, .5 * Math.min(1, z * 6)); gl.uniform2f(S.u.rot, w.a, w.b); gl.drawArrays(gl.TRIANGLES, 0, 24 * SEG * 6); return;
          }
          if (w.age > w.life) return;
          gl.uniform2f(S.u.c, p[0], p[1]); gl.uniform1f(S.u.R, p[2]); gl.uniform1f(S.u.age, w.age); gl.uniform1f(S.u.life, w.life); gl.uniform1f(S.u.kind, w.kind); gl.uniform2f(S.u.rot, w.a, w.b);
          [[7, .2, 0], [1.15, 1.35, 1]].forEach(([wide, gain, core]) => { gl.uniform1f(S.u.px, dpx * wide); gl.uniform1f(S.u.gain, gain); gl.uniform1f(S.u.core, core); gl.drawArrays(gl.TRIANGLES, 0, N * SEG * 6); });   // 先一層寬的光暈，再一層亮的火花
        });
        gl.disable(gl.BLEND); for (let i = 1; i < 4; i += 1) gl.disableVertexAttribArray(i);
      },
    };
  }
  window.Season = { REAL, real, unreal, allnight, year, wet, gale, bolt, film, DECO, on, near, pick, of, scene, first, FEST, READY, DAYLONG, fireworks, POS, WET, show };
})();

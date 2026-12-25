/*
 * 寫實畫法的畫家（版本 636，使用者 2026/12/25「我可以畫的寫實一點嗎，不要卡通感」→ 看了樣張「好就這樣」）。
 * 用 canvas 一次畫好：漸層光、霧、雜訊做的雲與海浪、沙與柏油的顆粒、逆光的棕櫚、車漆反光，沒有輪廓線。
 * 這支只在開發時跑（tools/real-art/build.js 用無頭瀏覽器執行），畫好存成 assets/img/real/ 的圖檔與 assets/js/real-data.js，
 * 網站上不會現場畫（手機上畫一次要半秒以上）。
 */
(function () {
  let K = 2; // 解析度倍數
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // 值雜訊＋fbm
  const P = new Uint8Array(512); (function () { const p = []; for (let i = 0; i < 256; i++) p[i] = i; let s = 7; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; })();
  const G = new Float32Array(256); for (let i = 0; i < 256; i++) G[i] = ((i * 2654435761) % 1000) / 1000;
  const sm = (t) => t * t * (3 - 2 * t);
  function vn(x, y) { const xi = Math.floor(x); const yi = Math.floor(y); const xf = x - xi; const yf = y - yi; const a = G[P[(P[xi & 255] + yi) & 511] & 255]; const b = G[P[(P[(xi + 1) & 255] + yi) & 511] & 255]; const c = G[P[(P[xi & 255] + yi + 1) & 511] & 255]; const d = G[P[(P[(xi + 1) & 255] + yi + 1) & 511] & 255]; const u = sm(xf); const v = sm(yf); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function fbm(x, y, o = 5) { let s = 0; let a = 0.5; let f = 1; for (let i = 0; i < o; i++) { s += a * vn(x * f, y * f); f *= 2.03; a *= 0.5; } return s / (1 - Math.pow(0.5, o)); }
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w * K; c.height = h * K; const x = c.getContext('2d'); x.scale(K, K); return [c, x]; }
  const lin = (x, x0, y0, x1, y1, stops) => { const gr = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
  const rad = (x, cx, cy, r0, r1, stops) => { const gr = x.createRadialGradient(cx, cy, r0, cx, cy, r1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };

  // 一層雲：雜訊做形狀，上亮下暗或下亮（夕照），像素直接寫
  function clouds(ctx, w, h, o) {
    const W = w * K; const H = h * K; const img = ctx.getImageData(0, 0, W, H); const d = img.data;
    const lit = hex(o.lit); const sh = hex(o.shade);
    for (let y = Math.floor(o.y0 * K); y < Math.min(H, o.y1 * K); y++) {
      const yy = y / K; const band = Math.sin(clamp((yy - o.y0) / (o.y1 - o.y0)) * Math.PI);
      for (let x = 0; x < W; x++) {
        const xx = x / K;
        const n = fbm(xx / o.sx + o.ox, yy / o.sy + o.oy, 6);
        let a = clamp((n - o.th) / o.soft) * band * o.op;
        if (a <= 0.003) continue;
        const n2 = fbm(xx / o.sx + o.ox, (yy + o.lightDy) / o.sy + o.oy, 4); // 往光的方向取樣：越少越亮
        const t = clamp(0.5 + (n - n2) * o.contrast);
        const col = mix(sh, lit, o.litBelow ? 1 - t : t);
        const i = (y * W + x) * 4;
        d[i] = d[i] + (col[0] - d[i]) * a; d[i + 1] = d[i + 1] + (col[1] - d[i + 1]) * a; d[i + 2] = d[i + 2] + (col[2] - d[i + 2]) * a;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  // 顆粒（底片感，很淡）
  function grain(ctx, w, h, amt) { const W = w * K; const H = h * K; const img = ctx.getImageData(0, 0, W, H); const d = img.data; for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const g = (rnd() - 0.5) * amt; d[i] += g; d[i + 1] += g; d[i + 2] += g; } ctx.putImageData(img, 0, 0); }

  // 寫實棕櫚：主幹有弧度與環紋，十幾片羽狀葉自然下垂，逆光時邊緣有亮光
  function palm(x, c, bx, by, hgt, lean, s, col) {
    const tx = bx + lean; const ty = by - hgt;
    const cx1 = bx + lean * 0.2; const cy1 = by - hgt * 0.55;
    const q = (t) => [(1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cx1 + t * t * tx, (1 - t) * (1 - t) * by + 2 * (1 - t) * t * cy1 + t * t * ty];
    // 主幹
    const L = []; const R = [];
    for (let i = 0; i <= 30; i++) { const t = i / 30; const [a, b] = q(t); const [a2, b2] = q(Math.min(1, t + 0.01)); const ang = Math.atan2(b2 - b, a2 - a) + Math.PI / 2; const wd = (7.5 - t * 3.6) * s; L.push([a + Math.cos(ang) * wd, b + Math.sin(ang) * wd]); R.push([a - Math.cos(ang) * wd, b - Math.sin(ang) * wd]); }
    c.beginPath(); L.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); R.reverse().forEach(([a, b]) => c.lineTo(a, b)); c.closePath();
    c.fillStyle = lin(c, bx - 8 * s, 0, bx + 8 * s, 0, [[0, col.trunkD], [0.55, col.trunk], [0.85, col.rim], [1, col.trunkD]]); c.fill();
    c.save(); c.clip();
    for (let i = 0; i < 46; i++) { const t = i / 46; const [a, b] = q(t); c.strokeStyle = `rgba(0,0,0,${0.18 + rnd() * 0.12})`; c.lineWidth = (0.6 + rnd() * 0.6) * s; c.beginPath(); c.moveTo(a - 9 * s, b + 1.2 * s); c.quadraticCurveTo(a, b + 2.6 * s, a + 9 * s, b + 1.2 * s); c.stroke(); }
    c.restore();
    // 葉
    const fr = [];
    const N = 15; for (let k = 0; k < N; k++) { const ang = -Math.PI / 2 + (k / (N - 1) - 0.5) * Math.PI * 1.9 + (rnd() - 0.5) * 0.18; fr.push({ ang, len: (52 + rnd() * 22) * s * (Math.abs(Math.sin(ang)) > 0.85 ? 0.75 : 1), back: k % 3 === 0 }); }
    fr.sort((a, b) => (a.back === b.back ? 0 : a.back ? -1 : 1));
    // 椰子
    const nut = () => { for (let i = 0; i < 5; i++) { const nx = tx + (rnd() - 0.5) * 10 * s; const ny = ty + (3 + rnd() * 6) * s; c.fillStyle = rad(c, nx - 1.5 * s, ny - 1.5 * s, 0.5, 4.6 * s, [[0, col.nut2], [1, col.nut]]); c.beginPath(); c.arc(nx, ny, 4 * s, 0, 7); c.fill(); } };
    fr.forEach((F, k) => {
      if (!F.back && k === fr.findIndex((z) => !z.back)) nut();
      const dx = Math.cos(F.ang); const dy = Math.sin(F.ang);
      const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18; const droop = t * t * (0.5 + 0.6 * Math.abs(dx)) * F.len * 0.5; pts.push([tx + dx * F.len * t, ty + dy * F.len * t * 0.75 + droop]); }
      const dark = F.back ? col.leafB : col.leaf;
      // 葉軸
      c.strokeStyle = dark; c.lineWidth = 1.6 * s; c.lineCap = 'round'; c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.stroke();
      for (let i = 1; i < pts.length; i++) {
        const t = i / pts.length; const [a, b] = pts[i]; const [pa, pb] = pts[i - 1]; const tang = Math.atan2(b - pb, a - pa);
        const ll = (17 - t * 11) * s * (0.85 + rnd() * 0.3);
        [-1, 1].forEach((sd) => {
          for (let j = 0; j < 2; j++) {
            const an = tang + sd * (0.9 + rnd() * 0.3); const ex = a + Math.cos(an) * ll; const ey = b + Math.sin(an) * ll * 0.7 + ll * 0.32;
            c.strokeStyle = dark; c.lineWidth = (1.3 - t * 0.6) * s; c.beginPath(); c.moveTo(a - (j * (a - pa)) / 2, b - (j * (b - pb)) / 2); c.quadraticCurveTo(a + Math.cos(an) * ll * 0.6, b + Math.sin(an) * ll * 0.3, ex, ey); c.stroke();
            if (col.rimA && rnd() < (F.back ? 0.25 : 0.55)) { c.strokeStyle = col.rimLeaf; c.globalAlpha = col.rimA * (0.4 + rnd() * 0.6); c.lineWidth = 0.55 * s; c.beginPath(); c.moveTo(a, b - 0.4 * s); c.quadraticCurveTo(a + Math.cos(an) * ll * 0.6, b + Math.sin(an) * ll * 0.3 - 0.4 * s, ex, ey - 0.4 * s); c.stroke(); c.globalAlpha = 1; }
          }
        });
      }
    });
  }

  // 超跑側面（版本 636，使用者 2026/12/25「車子改成超跑藍寶堅尼」）：低扁楔形、長斜擋風玻璃、側面進氣口、大輪拱。
  // 只畫外型，不畫任何品牌的標誌或字樣。座標：車長 130、地面 y=50、輪心 (29,40)、(103,40)、半徑 10.5（載入動畫的輪子照這兩個位置疊上去）。
  const CAR_W = 130; const CAR_H = 52;
  function car(c, ox, oy, k, o) {
    const P = (a, b) => [ox + a * k, oy + b * k];
    const pathOf = (pts) => { const p = new Path2D(); pts.forEach(([a, b], i) => { const [X, Y] = P(a, b); if (i) p.lineTo(X, Y); else p.moveTo(X, Y); }); p.closePath(); return p; };
    const arc = (cx, from, to) => { const o2 = []; for (let i = 0; i <= 10; i++) { const t = from + (to - from) * (i / 10); o2.push([cx + Math.cos(t) * 13, 41 + Math.sin(t) * 13]); } return o2; };
    const outline = [[3, 41], [1.5, 33], [3, 27], [9, 25.5], [24, 23.6], [42, 19.8], [56, 17.6], [70, 18], [80, 21], [92, 25.6], [112, 29.5], [124, 32.5], [129.5, 37], [128.5, 42], [117, 43.5]]
      .concat(arc(103, 0, -Math.PI)).concat([[90, 43.5], [42, 43.5]]).concat(arc(29, 0, -Math.PI)).concat([[16, 43.5], [6, 43]]);
    const body = pathOf(outline);
    if (o.shadow !== false) { c.save(); c.fillStyle = rad(c, ...P(66, 50), 1, 70 * k, [[0, 'rgba(10,6,30,.6)'], [1, 'rgba(10,6,30,0)']]); c.translate(0, oy + 50 * k); c.scale(1, 0.07); c.beginPath(); c.arc(ox + 66 * k, 0, 70 * k, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = lin(c, 0, oy + 15 * k, 0, oy + 44 * k, [[0, o.hi], [0.28, o.top], [0.48, o.mid], [0.56, o.dark], [0.72, o.mid], [1, o.low]]); c.fill(body);
    c.save(); c.clip(body);
    // 肩線的高光與下緣的反射
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(...P(8, 27.5)); c.lineTo(...P(60, 25.5)); c.lineTo(...P(124, 34)); c.lineTo(...P(124, 34.8)); c.lineTo(...P(60, 26.6)); c.lineTo(...P(8, 28.6)); c.fill();
    c.fillStyle = lin(c, ox, 0, ox + 130 * k, 0, [[0, 'rgba(255,255,255,0)'], [0.4, o.env || 'rgba(255,220,190,.28)'], [0.48, 'rgba(255,255,255,0)'], [0.7, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(ox, oy + 32 * k, 130 * k, 12 * k);
    // 側面進氣口（暗、有一點格柵）
    const intake = pathOf([[38, 31], [58, 27.5], [56, 37.5], [44, 38]]); c.fillStyle = lin(c, 0, oy + 27 * k, 0, oy + 38 * k, [[0, 'rgba(12,10,18,.95)'], [1, 'rgba(40,36,50,.9)']]); c.fill(intake);
    c.strokeStyle = 'rgba(120,110,130,.45)'; c.lineWidth = 0.35 * k; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(...P(41 + i * 4, 37.5)); c.lineTo(...P(44 + i * 4, 29.5 - i * 0.6)); c.stroke(); }
    // 車門縫、引擎蓋縫
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.45 * k; c.beginPath(); c.moveTo(...P(60, 26)); c.lineTo(...P(62, 43)); c.moveTo(...P(86, 27)); c.lineTo(...P(88, 40)); c.stroke();
    // 側裙
    c.fillStyle = 'rgba(15,12,22,.8)'; c.fillRect(...P(42, 41.5), 48 * k, 2 * k);
    c.restore();
    // 窗：深色玻璃、反射天色的斜光
    const glass = pathOf([[31, 24.8], [44, 21], [57, 18.8], [69, 19.2], [78, 21.8], [88, 26], [60, 26]]);
    c.fillStyle = lin(c, 0, oy + 16 * k, 0, oy + 26 * k, [[0, o.glassT], [1, o.glassB]]); c.fill(glass);
    c.save(); c.clip(glass); c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(...P(52, 17)); c.lineTo(...P(60, 17)); c.lineTo(...P(50, 27)); c.lineTo(...P(42, 27)); c.fill(); c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(...P(61, 17), 1.3 * k, 10 * k); c.restore();
    // 頭燈細長一條、尾燈
    c.fillStyle = '#fffbe8'; c.beginPath(); c.moveTo(...P(118, 32.6)); c.lineTo(...P(127.5, 35.4)); c.lineTo(...P(127, 36.4)); c.lineTo(...P(117, 33.8)); c.fill();
    c.fillStyle = '#ff3a3a'; c.fillRect(...P(2, 29), 3 * k, 2 * k);
    // 輪拱裡面是暗的（不能透出背景）
    [[29, 41], [103, 41]].forEach(([a, b]) => { c.fillStyle = 'rgba(12,10,18,.95)'; c.beginPath(); c.arc(...P(a, b), 12.6 * k, Math.PI, 0); c.lineTo(...P(a + 12.6, 43.5)); c.lineTo(...P(a - 12.6, 43.5)); c.fill(); });
    // 輪子
    if (o.wheels !== false) [[29, 41], [103, 41]].forEach(([a, b]) => wheel(c, ...P(a, b), 10.5 * k, o.caliper || '#ffcc22'));
    else [[29, 41], [103, 41]].forEach(([a, b]) => { c.fillStyle = 'rgba(10,8,16,.92)'; c.beginPath(); c.arc(...P(a, b), 11.5 * k, Math.PI, 0); c.fill(); });
    if (o.lights) { c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, ...P(127, 35), 0, 20 * k, [[0, 'rgba(255,250,220,.95)'], [1, 'rgba(255,240,200,0)']]); c.beginPath(); c.arc(...P(127, 35), 20 * k, 0, 7); c.fill(); c.fillStyle = rad(c, ...P(3, 30), 0, 9 * k, [[0, 'rgba(255,60,60,.8)'], [1, 'rgba(255,0,40,0)']]); c.beginPath(); c.arc(...P(3, 30), 9 * k, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
  }
  // 輪子：輪胎、多輻輪框（中間暗、邊緣亮）、煞車卡鉗
  function wheel(c, X, Y, R, cal) {
    c.fillStyle = '#121016'; c.beginPath(); c.arc(X, Y, R, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = R * 0.06; c.beginPath(); c.arc(X, Y, R * 0.93, Math.PI * 1.1, Math.PI * 1.7); c.stroke();
    c.fillStyle = rad(c, X - R * 0.2, Y - R * 0.25, R * 0.05, R * 0.75, [[0, '#d6d6de'], [0.55, '#7a7a86'], [1, '#2a2a32']]); c.beginPath(); c.arc(X, Y, R * 0.7, 0, 7); c.fill();
    c.fillStyle = cal; c.beginPath(); c.arc(X, Y, R * 0.52, Math.PI * 1.05, Math.PI * 1.55); c.arc(X, Y, R * 0.36, Math.PI * 1.55, Math.PI * 1.05, true); c.fill();
    c.fillStyle = '#1a1a22'; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; c.beginPath(); c.moveTo(X + Math.cos(a - 0.12) * R * 0.2, Y + Math.sin(a - 0.12) * R * 0.2); c.lineTo(X + Math.cos(a - 0.1) * R * 0.66, Y + Math.sin(a - 0.1) * R * 0.66); c.lineTo(X + Math.cos(a + 0.1) * R * 0.66, Y + Math.sin(a + 0.1) * R * 0.66); c.lineTo(X + Math.cos(a + 0.12) * R * 0.2, Y + Math.sin(a + 0.12) * R * 0.2); c.fill(); }
    c.fillStyle = rad(c, X - R * 0.05, Y - R * 0.05, 0, R * 0.2, [[0, '#e8e8ee'], [1, '#55555f']]); c.beginPath(); c.arc(X, Y, R * 0.17, 0, 7); c.fill();
  }
  const PAINT = { hi: '#fff6c0', top: '#ffd22e', mid: '#f0a800', dark: '#a86a00', low: '#4a2c00', glassT: '#5a4a6a', glassB: '#141220', caliper: '#d8261e' };
  function gull(c, x, y, k, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x - 12 * k, y + 1 * k); c.quadraticCurveTo(x - 6 * k, y - 5 * k, x - 0.5 * k, y + 1.4 * k); c.quadraticCurveTo(x + 6 * k, y - 5.5 * k, x + 12 * k, y - 0.5 * k); c.quadraticCurveTo(x + 6 * k, y - 3 * k, x + 0.5 * k, y + 3 * k); c.quadraticCurveTo(x - 6 * k, y - 2.5 * k, x - 12 * k, y + 1 * k); c.fill(); }

  // ───────── 第一格：日落大道 ─────────
  function sunset() {
    seed = 11; const w = 440; const h = 220; const SX = 250; const SY = 150;
    const [bg, c] = mk(w, h);
    c.fillStyle = lin(c, 0, 0, 0, 176, [[0, '#2b2a6e'], [0.3, '#5e3a8e'], [0.55, '#c4527e'], [0.78, '#f28a5a'], [0.92, '#ffc174'], [1, '#ffe0a0']]); c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, SX, SY, 0, 220, [[0, 'rgba(255,200,120,.65)'], [0.3, 'rgba(255,140,90,.25)'], [1, 'rgba(255,100,100,0)']]); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
    clouds(c, w, h, { y0: 20, y1: 140, sx: 70, sy: 9, ox: 3, oy: 1, th: 0.5, soft: 0.22, op: 0.95, lit: '#ffc890', shade: '#6a3a7e', lightDy: 3, contrast: 7, litBelow: true });
    clouds(c, w, h, { y0: 110, y1: 160, sx: 40, sy: 4, ox: 9, oy: 5, th: 0.55, soft: 0.2, op: 0.8, lit: '#ffe2a8', shade: '#c4607a', lightDy: 2, contrast: 6, litBelow: true });
    // 太陽：半沉在城市後，強泛光
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = rad(c, SX, SY, 0, 70, [[0, 'rgba(255,250,220,1)'], [0.25, 'rgba(255,230,160,.8)'], [1, 'rgba(255,150,80,0)']]); c.beginPath(); c.arc(SX, SY, 70, 0, 7); c.fill();
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fffbe8'; c.beginPath(); c.arc(SX, SY, 16, 0, 7); c.fill();
    // 遠山＋城市（空氣遠近：越遠越接近天色）
    c.fillStyle = 'rgba(176,84,124,.75)'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 4) c.lineTo(x, 160 - fbm(x / 60, 2, 4) * 22); c.lineTo(w, h); c.fill();
    for (let x = 0; x < w; x += 4 + rnd() * 9) { const bh = 8 + Math.pow(rnd(), 2) * 30 + (Math.abs(x - SX) < 40 ? -4 : 0); const bw = 5 + rnd() * 12; const g = lin(c, 0, 172 - bh, 0, 176, [[0, '#7a3a78'], [1, '#5a2a62']]); c.fillStyle = g; c.fillRect(x, 172 - bh, bw, bh + 6); c.fillStyle = 'rgba(255,170,120,.35)'; c.fillRect(x + bw - 1, 172 - bh, 1, bh); if (rnd() < 0.5) for (let j = 0; j < 3; j++) { c.fillStyle = `rgba(255,${200 + rnd() * 40},140,${0.5 + rnd() * 0.5})`; c.fillRect(x + 1 + rnd() * (bw - 2), 174 - bh + rnd() * bh, 0.8, 0.8); } }
    // 地平線熱霧
    c.fillStyle = lin(c, 0, 140, 0, 178, [[0, 'rgba(255,170,120,0)'], [1, 'rgba(255,186,140,.7)']]); c.fillRect(0, 140, w, 38);
    // 路面：柏油質感＋往太陽收的透視＋太陽倒影
    c.fillStyle = lin(c, 0, 176, 0, h, [[0, '#6a4a7a'], [0.2, '#4a3060'], [1, '#221838']]); c.fillRect(0, 176, w, h - 176);
    { const W = w * K; const img = c.getImageData(0, 176 * K, W, (h - 176) * K); const d = img.data; for (let i = 0; i < d.length; i += 4) { const g = (rnd() - 0.5) * 18; d[i] += g; d[i + 1] += g; d[i + 2] += g; } c.putImageData(img, 0, 176 * K); }
    c.globalCompositeOperation = 'lighter'; c.fillStyle = lin(c, 0, 176, 0, h, [[0, 'rgba(255,190,120,.55)'], [1, 'rgba(255,140,90,0)']]); c.beginPath(); c.moveTo(SX - 8, 176); c.lineTo(SX + 8, 176); c.lineTo(SX + 60, h); c.lineTo(SX - 60, h); c.fill(); c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 6; i++) { const t0 = i / 6; const t1 = t0 + 0.08; const y0 = 177 + 43 * t0 * t0; const y1 = 177 + 43 * t1 * t1; c.fillStyle = 'rgba(255,224,160,.85)'; c.beginPath(); c.moveTo(SX - 0.4 - t0 * 3, y0); c.lineTo(SX + 0.4 + t0 * 3, y0); c.lineTo(SX + 0.4 + t1 * 3, y1); c.lineTo(SX - 0.4 - t1 * 3, y1); c.fill(); }
    c.strokeStyle = 'rgba(255,200,150,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(SX - 12, 176); c.lineTo(-40, h); c.moveTo(SX + 12, 176); c.lineTo(w + 40, h); c.stroke();
    // 路燈一排（透視）
    for (let i = 0; i < 6; i++) { const t = Math.pow(i / 5, 1.6); const x = SX + 30 + t * 170; const y = 176 + t * 30; const hh = 10 + t * 70; c.strokeStyle = 'rgba(40,20,50,.85)'; c.lineWidth = 0.6 + t * 1.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - hh); c.lineTo(x - 4 - t * 10, y - hh); c.stroke(); c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, x - 4 - t * 10, y - hh + 1, 0, 4 + t * 10, [[0, 'rgba(255,230,170,.9)'], [1, 'rgba(255,200,120,0)']]); c.beginPath(); c.arc(x - 4 - t * 10, y - hh + 1, 4 + t * 10, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
    grain(c, w, h, 7);
    // 會動的：棕櫚（中景右、前景左）、車、海鷗
    const [p1, c1] = mk(w, h); palm(null, c1, 392, 180, 98, -12, 0.82, { trunk: '#4a2a40', trunkD: '#2a1830', rim: '#e08a6a', leaf: '#2a1a34', leafB: '#3a2442', rimLeaf: '#ffb080', rimA: 0.7, nut: '#2a1820', nut2: '#5a3a3a' });
    const [p2, c2] = mk(w, h); palm(null, c2, 30, 240, 176, 22, 1.2, { trunk: '#3a2236', trunkD: '#1e1226', rim: '#ff9a6a', leaf: '#21142c', leafB: '#2e1c38', rimLeaf: '#ffa070', rimA: 0.85, nut: '#22141c', nut2: '#4a2e30' });
    const [cc, c3] = mk(w, h); car(c3, 258, 147, 0.66, { ...PAINT, env: 'rgba(255,170,140,.4)', glassT: '#ffb890', glassB: '#2a1838', lights: true });
    const [gg, c4] = mk(w, h); gull(c4, 40, 40, 1.1, 'rgba(50,24,60,.85)'); gull(c4, 80, 58, 0.8, 'rgba(60,30,70,.8)'); gull(c4, 14, 64, 0.65, 'rgba(70,36,80,.7)');
    return { w, h, vb: '0 0 440 220', bg, layers: [['fx-bird', gg], ['fx-sway', p1, '392px 180px'], ['fx-car', cc], ['fx-sway', p2, '30px 240px']] };
  }

  // ───────── 第二格：入夜的街（深藍紫，不是黑）─────────
  function night() {
    seed = 23; const w = 390; const h = 220; const MX = 330; const MY = 44;
    const [bg, c] = mk(w, h);
    c.fillStyle = lin(c, 0, 0, 0, h, [[0, '#1c2a6a'], [0.45, '#33328a'], [0.75, '#6a3e98'], [1, '#b0588e']]); c.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) { const x = rnd() * w; const y = rnd() * 100; const r = 0.25 + Math.pow(rnd(), 3) * 0.9; c.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    // 月亮：光暈＋表面雜訊
    c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, MX, MY, 0, 90, [[0, 'rgba(210,210,255,.55)'], [0.25, 'rgba(160,150,240,.18)'], [1, 'rgba(120,100,220,0)']]); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
    { const R = 15; const img = c.getImageData((MX - R) * K, (MY - R) * K, 2 * R * K, 2 * R * K); const d = img.data; for (let y = 0; y < 2 * R * K; y++) for (let x = 0; x < 2 * R * K; x++) { const dx = x / K - R; const dy = y / K - R; const rr = Math.sqrt(dx * dx + dy * dy); if (rr > R) continue; const n = fbm(x / K / 5 + 20, y / K / 5, 5); const edge = clamp((R - rr) / 1.2); const limb = 0.82 + 0.18 * Math.sqrt(1 - (rr / R) ** 2); const v = (225 + (n - 0.5) * 90) * limb; const i = (y * 2 * R * K + x) * 4; d[i] += (v - d[i]) * edge; d[i + 1] += (v * 0.98 - d[i + 1]) * edge; d[i + 2] += (v * 0.9 - d[i + 2]) * edge; } c.putImageData(img, (MX - R) * K, (MY - R) * K); }
    clouds(c, w, h, { y0: 30, y1: 80, sx: 60, sy: 7, ox: 2, oy: 8, th: 0.55, soft: 0.25, op: 0.55, lit: '#a8a0e8', shade: '#3a3486', lightDy: -2, contrast: 5 });
    // 遠景大樓（霧）
    for (let x = 0; x < w; x += 10 + rnd() * 12) { const bh = 40 + rnd() * 80; const bw = 10 + rnd() * 16; c.fillStyle = 'rgba(110,80,170,.55)'; c.fillRect(x, 186 - bh, bw, bh); for (let yy = 186 - bh + 4; yy < 180; yy += 5) for (let xx = x + 2; xx < x + bw - 2; xx += 4) if (rnd() < 0.18) { c.fillStyle = `rgba(255,220,160,${0.3 + rnd() * 0.4})`; c.fillRect(xx, yy, 1.4, 1.8); } }
    c.fillStyle = lin(c, 0, 120, 0, 190, [[0, 'rgba(150,100,190,0)'], [1, 'rgba(180,110,170,.6)']]); c.fillRect(0, 120, w, 70);
    // 中景大樓：正面受光漸層、側面暗、窗戶室內暖光有亮有暗
    [[10, 96, 52], [66, 66, 44], [114, 112, 40], [158, 44, 56], [218, 92, 46], [268, 70, 50]].forEach(([x, y, bw], i) => {
      const side = 7 + (i % 3) * 3;
      c.fillStyle = lin(c, 0, y, 0, 192, [[0, i % 2 ? '#4a3c9a' : '#56449e'], [1, '#2a2268']]); c.fillRect(x, y, bw, 192 - y);
      c.fillStyle = lin(c, x + bw, 0, x + bw + side, 0, [[0, '#2a2266'], [1, '#1e1a52']]); c.beginPath(); c.moveTo(x + bw, y); c.lineTo(x + bw + side, y + 5); c.lineTo(x + bw + side, 192); c.lineTo(x + bw, 192); c.fill();
      c.fillStyle = i % 2 ? 'rgba(255,150,210,.5)' : 'rgba(140,240,230,.45)'; c.fillRect(x, y, 0.8, 192 - y); c.fillRect(x, y, bw, 0.8);
      for (let yy = y + 7; yy < 182; yy += 8) for (let xx = x + 4; xx < x + bw - 4; xx += 6.5) {
        if (rnd() < 0.45) { const warm = rnd(); const col = warm < 0.7 ? [255, 210 + rnd() * 30, 140 + rnd() * 40] : [180, 230, 255]; c.fillStyle = `rgb(${col.map((v) => v | 0)})`; c.fillRect(xx, yy, 3.4, 4.6); c.fillStyle = `rgba(${col.map((v) => v | 0)},.15)`; c.fillRect(xx - 1.5, yy - 1.5, 6.4, 7.6); c.fillStyle = 'rgba(40,30,60,.35)'; c.fillRect(xx, yy + 3.2, 3.4, 1.4); }
        else { c.fillStyle = 'rgba(30,26,80,.7)'; c.fillRect(xx, yy, 3.4, 4.6); c.fillStyle = 'rgba(160,150,230,.12)'; c.fillRect(xx, yy, 1.2, 4.6); }
      }
    });
    // 濕的路面＋霓虹倒影（模糊拉長）
    c.fillStyle = lin(c, 0, 190, 0, h, [[0, '#3a2c7a'], [1, '#1e1a4e']]); c.fillRect(0, 190, w, 30);
    c.save(); c.filter = 'blur(2.4px)'; [[186, '#ff7fbb', 24], [283, '#5fe8d6', 14], [40, '#ffd08a', 10], [230, '#ffd08a', 8], [120, '#8ff3e4', 6]].forEach(([x, col, ww]) => { c.fillStyle = lin(c, 0, 191, 0, h, [[0, col], [1, 'rgba(0,0,0,0)']]); c.globalAlpha = 0.55; c.fillRect(x - ww / 2, 191, ww, 29); }); c.restore(); c.globalAlpha = 1;
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,255,${0.08 + rnd() * 0.2})`; c.fillRect(rnd() * w, 192 + rnd() * 28, 4 + rnd() * 14, 0.5); }
    // 前景右邊大樓一角
    c.fillStyle = lin(c, 350, 0, 390, 0, [[0, '#2a2470'], [1, '#1c1856']]); c.beginPath(); c.moveTo(360, -4); c.lineTo(400, -4); c.lineTo(400, 224); c.lineTo(352, 224); c.fill();
    c.fillStyle = 'rgba(127,245,228,.7)'; c.beginPath(); c.moveTo(352, 224); c.lineTo(360, -4); c.lineTo(361.4, -4); c.lineTo(353.4, 224); c.fill();
    for (let y = 16; y < 210; y += 24) { c.fillStyle = 'rgba(255,214,140,.85)'; c.fillRect(368, y, 9, 13); c.fillStyle = 'rgba(255,214,140,.14)'; c.fillRect(364, y - 4, 17, 21); }
    grain(c, w, h, 6);
    // 會動的：霓虹招牌（泛光用模糊一次畫好）
    const [nn, c2] = mk(w, h);
    const sign = (x, y, ww, hh, col) => { c2.save(); c2.filter = 'blur(6px)'; c2.globalAlpha = 0.8; c2.strokeStyle = col; c2.lineWidth = 6; c2.strokeRect(x, y, ww, hh); c2.restore(); c2.fillStyle = 'rgba(30,20,70,.85)'; c2.fillRect(x, y, ww, hh); c2.save(); c2.filter = 'blur(1.5px)'; c2.strokeStyle = col; c2.lineWidth = 2.4; c2.strokeRect(x, y, ww, hh); c2.restore(); c2.strokeStyle = '#fff'; c2.lineWidth = 0.9; c2.strokeRect(x, y, ww, hh); };
    sign(166, 54, 40, 28, '#ff7fbb'); c2.save(); c2.filter = 'blur(1.2px)'; c2.strokeStyle = '#9ffbec'; c2.lineWidth = 2.4; c2.lineCap = 'round'; c2.beginPath(); c2.moveTo(174, 74); c2.lineTo(176, 62); c2.lineTo(186, 60); c2.lineTo(196, 62); c2.lineTo(198, 74); c2.stroke(); c2.restore(); c2.strokeStyle = '#effffb'; c2.lineWidth = 0.8; c2.beginPath(); c2.moveTo(174, 74); c2.lineTo(176, 62); c2.lineTo(186, 60); c2.lineTo(196, 62); c2.lineTo(198, 74); c2.stroke();
    const [n2, c3] = mk(w, h); const sg = (x, y, ww, hh, col) => { c3.save(); c3.filter = 'blur(6px)'; c3.globalAlpha = 0.8; c3.strokeStyle = col; c3.lineWidth = 6; c3.strokeRect(x, y, ww, hh); c3.restore(); c3.fillStyle = 'rgba(20,30,70,.85)'; c3.fillRect(x, y, ww, hh); c3.strokeStyle = col; c3.lineWidth = 2; c3.strokeRect(x, y, ww, hh); c3.strokeStyle = '#fff'; c3.lineWidth = 0.7; c3.strokeRect(x, y, ww, hh); c3.fillStyle = '#e8fffb'; [10, 20, 30].forEach((d) => c3.fillRect(x + 6, y + d, d === 30 ? 9 : 14, 1.6)); };
    sg(270, 120, 26, 40, '#5fe8d6');
    // 細雨
    const [rr, c4] = mk(w, h); c4.strokeStyle = 'rgba(220,214,255,.35)'; c4.lineWidth = 0.5; for (let i = 0; i < 70; i++) { const x = rnd() * (w + 20); const y = rnd() * h; c4.globalAlpha = 0.3 + rnd() * 0.5; c4.beginPath(); c4.moveTo(x, y); c4.lineTo(x - 2.5, y + 10); c4.stroke(); }
    return { w, h, vb: '430 0 390 220', ox: 430, bg, layers: [['fx-neon', nn], ['', n2], ['fm-rain', rr]] };
  }

  // ───────── 第三格：白天的海灘 ─────────
  function beach() {
    seed = 37; const w = 400; const h = 220; const HZ = 118;
    const [bg, c] = mk(w, h);
    c.fillStyle = lin(c, 0, 0, 0, HZ, [[0, '#3a7fd6'], [0.6, '#79bdf0'], [1, '#cfeefc']]); c.fillRect(0, 0, w, HZ + 2);
    c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, 60, 26, 0, 120, [[0, 'rgba(255,255,230,.9)'], [0.12, 'rgba(255,250,210,.5)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, w, HZ); c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fffff6'; c.beginPath(); c.arc(60, 26, 9, 0, 7); c.fill();
    // 積雲：雜訊做出蓬鬆形狀，上面受光、下面灰藍
    clouds(c, w, h, { y0: 20, y1: 112, sx: 34, sy: 20, ox: 5, oy: 3, th: 0.56, soft: 0.14, op: 1, lit: '#ffffff', shade: '#9aa8cc', lightDy: -5, contrast: 6 });
    clouds(c, w, h, { y0: 84, y1: 118, sx: 50, sy: 6, ox: 1, oy: 9, th: 0.5, soft: 0.2, op: 0.7, lit: '#f4f8ff', shade: '#b8c6e0', lightDy: -2, contrast: 5 });
    // 海：遠淡近深、雜訊做波紋、太陽方向的碎光
    { const W = w * K; const y0 = HZ * K; const H2 = (172 - HZ) * K; const img = c.getImageData(0, y0, W, H2); const d = img.data; const far = hex('#7cc6d8'); const near = hex('#138aa6'); for (let y = 0; y < H2; y++) { const t = y / H2; const base = mix(far, near, Math.pow(t, 0.7)); for (let x = 0; x < W; x++) { const n = fbm(x / K / (14 + t * 30), (y / K) / (1.2 + t * 4) + 3, 4); const v = (n - 0.5) * (40 + t * 30); const sun = Math.max(0, 1 - Math.abs(x / K - 60) / (40 + t * 60)); const spark = n > 0.68 - sun * 0.1 ? (n - 0.62) * 600 * (0.3 + sun) : 0; const i = (y * W + x) * 4; d[i] = clamp(base[0] + v + spark, 0, 255); d[i + 1] = clamp(base[1] + v + spark, 0, 255); d[i + 2] = clamp(base[2] + v * 0.8 + spark, 0, 255); d[i + 3] = 255; } } c.putImageData(img, 0, y0); }
    c.fillStyle = 'rgba(230,250,255,.6)'; c.fillRect(0, HZ, w, 0.8);
    c.fillStyle = 'rgba(70,120,130,.8)'; c.beginPath(); c.moveTo(300, HZ + 0.5); c.quadraticCurveTo(320, HZ - 9, 340, HZ - 6); c.quadraticCurveTo(360, HZ - 12, 386, HZ + 0.5); c.fill();
    // 沙灘：濕沙一條、乾沙顆粒
    c.fillStyle = lin(c, 0, 160, 0, h, [[0, '#e8cfa0'], [0.2, '#f2d9a8'], [1, '#e2bb82']]); c.beginPath(); c.moveTo(0, 166); c.quadraticCurveTo(120, 156, 240, 166); c.quadraticCurveTo(320, 172, 400, 160); c.lineTo(400, h); c.lineTo(0, h); c.fill();
    c.fillStyle = 'rgba(150,120,90,.35)'; c.beginPath(); c.moveTo(0, 166); c.quadraticCurveTo(120, 156, 240, 166); c.quadraticCurveTo(320, 172, 400, 160); c.lineTo(400, 165); c.quadraticCurveTo(320, 177, 240, 171); c.quadraticCurveTo(120, 161, 0, 171); c.fill();
    { const W = w * K; const y0 = 156 * K; const H2 = (h - 156) * K; const img = c.getImageData(0, y0, W, H2); const d = img.data; for (let y = 0; y < H2; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i] < 180) continue; const g = (rnd() - 0.5) * 26 + (fbm(x / K / 8, y / K / 3, 3) - 0.5) * 30; d[i] += g; d[i + 1] += g * 0.9; d[i + 2] += g * 0.7; } c.putImageData(img, 0, y0); }
    // 陽傘＋影子＋浴巾
    c.fillStyle = 'rgba(120,80,50,.3)'; c.save(); c.filter = 'blur(2px)'; c.beginPath(); c.ellipse(180, 202, 58, 8, 0, 0, 7); c.fill(); c.restore();
    c.strokeStyle = '#e8e2d8'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(156, 204); c.lineTo(160, 104); c.stroke(); c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(157, 204); c.lineTo(161, 104); c.stroke();
    { const cx = 160; const ay = 104; const R = 60; const segs = 8; const rim = (u) => 128 + 5 * Math.sin(Math.PI * u);
      for (let i = 0; i < segs; i++) { const u0 = i / segs; const u1 = (i + 1) / segs; const x0 = cx - R + u0 * 2 * R; const x1 = cx - R + u1 * 2 * R; const um = (u0 + u1) / 2; const lightness = clamp(1.05 - um * 0.75); const col = i % 2 ? [232, 58, 104] : [250, 246, 238]; const cc = col.map((v) => Math.min(255, (v * (0.55 + lightness * 0.5)) | 0));
        const g = c.createLinearGradient(0, ay, 0, rim(um)); g.addColorStop(0, `rgb(${cc.map((v) => Math.min(255, v + 18))})`); g.addColorStop(1, `rgb(${cc.map((v) => (v * 0.82) | 0)})`); c.fillStyle = g;
        c.beginPath(); c.moveTo(cx, ay); c.quadraticCurveTo(cx + (x0 - cx) * 0.62, ay + (rim(u0) - ay) * 0.05 - 4 * Math.abs(u0 - 0.5), x0, rim(u0)); c.quadraticCurveTo((x0 + x1) / 2, rim(um) - 4, x1, rim(u1)); c.quadraticCurveTo(cx + (x1 - cx) * 0.62, ay + (rim(u1) - ay) * 0.05 - 4 * Math.abs(u1 - 0.5), cx, ay); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(cx, ay); c.quadraticCurveTo(cx - 40, ay + 2, cx - 52, 124); c.lineTo(cx - 44, 124); c.quadraticCurveTo(cx - 30, ay + 6, cx, ay); c.fill();
      c.fillStyle = '#d8d0c0'; c.beginPath(); c.arc(cx, ay - 1, 1.6, 0, 7); c.fill(); }
    c.save(); c.translate(208, 194); c.rotate(-0.12); c.fillStyle = 'rgba(100,70,40,.25)'; c.fillRect(-27, -4, 58, 13); c.fillStyle = lin(c, 0, -6, 0, 6, [[0, '#ffb060'], [1, '#e8782a']]); c.fillRect(-28, -6, 56, 12); for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(255,240,210,.8)'; c.fillRect(-28 + i * 15, -6, 4, 12); } c.restore();
    grain(c, w, h, 5);
    // 會動的：浪（白浪拍岸）、積雲另一朵、螃蟹、棕櫚、海鷗
    const [wv, c2] = mk(w, h);
    { const W = w * K; c2.fillStyle = '#fff'; const img = c2.createImageData(W, h * K); const d = img.data; for (let y = 150 * K; y < 172 * K; y++) for (let x = 0; x < W; x++) { const yy = y / K; const xx = x / K; const shore = 164 - Math.sin(xx / 60) * 4 - (xx > 240 ? (xx - 240) * 0.02 : 0); const dist = shore - yy; const n = fbm(xx / 6, yy / 1.6 + 40, 4); let a = 0; if (dist > -2 && dist < 10) a = clamp((n - 0.42 - Math.abs(dist - 3) * 0.05) * 4) * (dist < 0 ? clamp(1 + dist / 2) : 1); const i = (y * W + x) * 4; d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = a * 235; } c2.putImageData(img, 0, 0); }
    const [cr, c3] = mk(w, h); { const x = 246; const y = 202; c3.fillStyle = 'rgba(80,50,30,.35)'; c3.beginPath(); c3.ellipse(x, y + 6, 11, 2.5, 0, 0, 7); c3.fill(); c3.strokeStyle = '#b8402a'; c3.lineWidth = 1.2; c3.lineCap = 'round'; [[-1, -6, 5], [-1, -3, 7], [1, 6, 5], [1, 3, 7]].forEach(([sd, dx, dy]) => { c3.beginPath(); c3.moveTo(x + dx * 0.8, y + 1); c3.quadraticCurveTo(x + dx * 1.6, y - 1, x + dx * 2 + sd * 2, y + dy - 1); c3.stroke(); }); c3.fillStyle = rad(c3, x - 3, y - 3, 0.5, 10, [[0, '#ff8a5a'], [0.6, '#d8502e'], [1, '#8a2a18']]); c3.beginPath(); c3.ellipse(x, y, 9, 6, 0, 0, 7); c3.fill(); [[-1], [1]].forEach(([sd]) => { c3.fillStyle = rad(c3, x + sd * 12 - 1, y - 7, 0.5, 4, [[0, '#ff9a6a'], [1, '#b03a20']]); c3.beginPath(); c3.ellipse(x + sd * 12, y - 6, 3.6, 2.6, sd * 0.5, 0, 7); c3.fill(); }); c3.fillStyle = '#1a1010'; c3.beginPath(); c3.arc(x - 3, y - 6, 1.1, 0, 7); c3.arc(x + 3, y - 6, 1.1, 0, 7); c3.fill(); }
    const [pl, c4] = mk(w, h); palm(null, c4, 360, 240, 156, -26, 1.1, { trunk: '#9a7650', trunkD: '#5a4028', rim: '#e8cc98', leaf: '#2f7a3e', leafB: '#1f5a30', rimLeaf: '#b8e070', rimA: 0.8, nut: '#6a4a20', nut2: '#a8803a' });
    const [gl, c5] = mk(w, h); gull(c5, 170, 40, 0.9, 'rgba(250,250,255,.95)'); gull(c5, 210, 28, 0.6, 'rgba(240,244,255,.9)'); gull(c5, 350, 52, 0.7, 'rgba(250,250,255,.9)');
    return { w, h, vb: '800 0 400 220', ox: 800, bg, layers: [['fx-wave', wv], ['fx-bird', gl], ['fx-crab', cr], ['fx-sway', pl, '1160px 240px']] };
  }


  // ───────── 貼紙（64×64）：立體打光、材質、落影 ─────────
  function stickers() {
    const out = {}; const S = 64;
    const shadow = (c, cx, cy, rx, ry) => { c.save(); c.filter = 'blur(2px)'; c.fillStyle = 'rgba(40,20,60,.35)'; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 7); c.fill(); c.restore(); };
    // 海灘球：球體明暗＋高光＋環境反光
    { const [cv, c] = mk(S, S); shadow(c, 33, 58, 20, 3.5); const cx = 32; const cy = 31; const R = 24;
      c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
      const cols = ['#f04a7a', '#fafaf4', '#25b8c0', '#fafaf4', '#ffc93a', '#fafaf4'];
      for (let i = 0; i < 6; i++) { const a0 = -Math.PI / 2 + (i / 6) * Math.PI * 2 - 0.5; const a1 = a0 + Math.PI / 3; c.fillStyle = cols[i]; c.beginPath(); c.moveTo(cx + 6, cy - 14); for (let t = 0; t <= 10; t++) { const a = a0 + (a1 - a0) * (t / 10); c.lineTo(cx + 6 + Math.cos(a) * 60, cy - 14 + Math.sin(a) * 60 * 0.9); } c.closePath(); c.fill(); }
      c.fillStyle = rad(c, cx - 9, cy - 11, 1, R * 1.5, [[0, 'rgba(255,255,255,.0)'], [0.45, 'rgba(0,0,0,0)'], [0.85, 'rgba(40,20,70,.35)'], [1, 'rgba(30,10,60,.55)']]); c.fillRect(0, 0, S, S);
      c.fillStyle = rad(c, cx - 9, cy - 11, 0, 11, [[0, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, S, S);
      c.fillStyle = 'rgba(255,220,180,.25)'; c.beginPath(); c.ellipse(cx + 10, cy + 17, 12, 4, -0.5, 0, 7); c.fill();
      c.restore(); c.fillStyle = '#f4f0e6'; c.beginPath(); c.arc(cx + 6, cy - 14, 2.6, 0, 7); c.fill(); out.ball = cv; }
    // 椰子飲料：椰殼纖維、切口白肉、吸管、小傘
    { const [cv, c] = mk(S, S); shadow(c, 32, 59, 21, 3.5); const cx = 32; const cy = 40; const R = 19;
      c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip(); c.fillStyle = rad(c, cx - 7, cy - 7, 1, R * 1.4, [[0, '#a87a52'], [0.6, '#6a4428'], [1, '#3a2214']]); c.fillRect(0, 0, S, S);
      c.strokeStyle = 'rgba(30,16,8,.35)'; c.lineWidth = 0.4; for (let i = 0; i < 90; i++) { const a = rnd() * 7; const r0 = rnd() * R; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a + 0.2) * (r0 + 4), cy + Math.sin(a + 0.2) * (r0 + 4)); c.stroke(); }
      c.strokeStyle = 'rgba(220,180,130,.25)'; for (let i = 0; i < 40; i++) { const a = -2.4 + rnd() * 1.4; const r0 = 6 + rnd() * 12; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a + 0.15) * (r0 + 3), cy + Math.sin(a + 0.15) * (r0 + 3)); c.stroke(); } c.restore();
      c.fillStyle = lin(c, 0, cy - 22, 0, cy - 14, [[0, '#fffaf0'], [1, '#e8dcc0']]); c.beginPath(); c.ellipse(cx, cy - 17, 13, 4.6, 0, 0, 7); c.fill(); c.fillStyle = '#5a3a20'; c.beginPath(); c.ellipse(cx, cy - 17, 13, 4.6, 0, 0, 7); c.lineWidth = 1.4; c.strokeStyle = '#4a2c16'; c.stroke(); c.fillStyle = 'rgba(250,240,220,.9)'; c.beginPath(); c.ellipse(cx + 1, cy - 17, 8, 2.6, 0, 0, 7); c.fill();
      c.lineCap = 'round'; c.strokeStyle = '#e8467a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(cx + 4, cy - 17); c.lineTo(cx + 14, cy - 37); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx + 4.3, cy - 18); c.lineTo(cx + 13.6, cy - 36.6); c.stroke();
      c.strokeStyle = '#d8c8a8'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - 6, cy - 18); c.lineTo(cx - 10, cy - 32); c.stroke();
      c.fillStyle = lin(c, cx - 24, 0, cx + 4, 0, [[0, '#ffb04a'], [1, '#e86a1a']]); c.beginPath(); c.moveTo(cx - 23, cy - 30); c.quadraticCurveTo(cx - 10, cy - 44, cx + 2, cy - 32); c.lineTo(cx - 10, cy - 32); c.closePath(); c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(cx - 10, cy - 32); c.quadraticCurveTo(cx - 12, cy - 42, cx - 10, cy - 41); c.lineTo(cx - 6, cy - 32); c.fill();
      c.fillStyle = rad(c, cx - 9, cy - 4, 0, 7, [[0, 'rgba(255,240,220,.55)'], [1, 'rgba(255,240,220,0)']]); c.fillRect(0, 0, S, S); out.drink = cv; }
    // 太陽：發光球體＋光芒（光暈用漸層，不畫臉）
    { const [cv, c] = mk(S, S); const cx = 32; const cy = 32;
      c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, cx, cy, 0, 32, [[0, 'rgba(255,230,150,.9)'], [0.45, 'rgba(255,170,80,.45)'], [1, 'rgba(255,120,60,0)']]); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const g = c.createLinearGradient(cx, cy, cx + Math.cos(a) * 31, cy + Math.sin(a) * 31); g.addColorStop(0, 'rgba(255,240,190,.7)'); g.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(cx + Math.cos(a - 0.06) * 14, cy + Math.sin(a - 0.06) * 14); c.lineTo(cx + Math.cos(a) * 31, cy + Math.sin(a) * 31); c.lineTo(cx + Math.cos(a + 0.06) * 14, cy + Math.sin(a + 0.06) * 14); c.fill(); }
      c.globalCompositeOperation = 'source-over'; c.fillStyle = rad(c, cx - 4, cy - 4, 1, 15, [[0, '#fffbe6'], [0.5, '#ffe07a'], [1, '#ff9a3a']]); c.beginPath(); c.arc(cx, cy, 14, 0, 7); c.fill();
      { const img = c.getImageData(0, 0, S * K, S * K); const d = img.data; for (let y = 0; y < S * K; y++) for (let x = 0; x < S * K; x++) { const dx = x / K - cx; const dy = y / K - cy; if (dx * dx + dy * dy > 196) continue; const n = (fbm(x / K / 2.2, y / K / 2.2, 3) - 0.5) * 34; const i = (y * S * K + x) * 4; d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); } c.putImageData(img, 0, 0); }
      out.sun = cv; }
    // 海灘傘：布面分片受光、骨架、桿子、沙地影子
    { const [cv, c] = mk(S, S); shadow(c, 36, 59, 24, 3.5); c.strokeStyle = '#ece6da'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(28, 60); c.lineTo(33, 12); c.stroke(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(29, 60); c.lineTo(34, 12); c.stroke();
      const ax = 33; const ay = 10; const R = 28; const segs = 6; const rim = (u) => 30 + 4 * Math.sin(Math.PI * u);
      for (let i = 0; i < segs; i++) { const u0 = i / segs; const u1 = (i + 1) / segs; const x0 = ax - R + u0 * 2 * R; const x1 = ax - R + u1 * 2 * R; const um = (u0 + u1) / 2; const L = clamp(1.05 - um * 0.8); const col = i % 2 ? [236, 60, 108] : [250, 246, 238]; const cc = col.map((v) => Math.min(255, (v * (0.55 + L * 0.5)) | 0)); const g = c.createLinearGradient(0, ay, 0, rim(um)); g.addColorStop(0, `rgb(${cc.map((v) => Math.min(255, v + 20))})`); g.addColorStop(1, `rgb(${cc.map((v) => (v * 0.8) | 0)})`); c.fillStyle = g;
        c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax + (x0 - ax) * 0.7, ay - 1, x0, rim(u0)); c.quadraticCurveTo((x0 + x1) / 2, rim(um) - 2.5, x1, rim(u1)); c.quadraticCurveTo(ax + (x1 - ax) * 0.7, ay - 1, ax, ay); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax - 18, ay + 1, ax - 24, 28); c.lineTo(ax - 20, 28); c.quadraticCurveTo(ax - 12, ay + 4, ax, ay); c.fill();
      c.fillStyle = '#ddd4c4'; c.beginPath(); c.arc(ax, ay - 1, 1.4, 0, 7); c.fill(); out.umbrella = cv; }
    return out;
  }


  // 其他五張貼紙：冰棒、太陽眼鏡、紅鶴泳圈、衝浪板、小島
  function stickers2(out) {
    const S = 64;
    const shadow = (c, cx, cy, rx, ry) => { c.save(); c.filter = 'blur(2px)'; c.fillStyle = 'rgba(40,20,60,.32)'; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 7); c.fill(); c.restore(); };
    // 冰棒：雙色冰（上莓果、下芒果）、表面霜與融化的水珠、木棍紋路
    { const [cv, c] = mk(S, S); shadow(c, 33, 60, 12, 2.5);
      c.fillStyle = lin(c, 28, 0, 36, 0, [[0, '#c8955a'], [0.5, '#ecc58e'], [1, '#b07c44']]); c.beginPath(); c.roundRect(28, 40, 8, 20, 3); c.fill(); c.strokeStyle = 'rgba(120,80,40,.35)'; c.lineWidth = 0.4; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(29.5 + i * 1.8, 46); c.lineTo(29.8 + i * 1.8, 59); c.stroke(); }
      const ice = new Path2D(); ice.moveTo(17, 22); ice.arc(32, 22, 15, Math.PI, 0); ice.lineTo(47, 44); ice.quadraticCurveTo(47, 48, 43, 48); ice.lineTo(21, 48); ice.quadraticCurveTo(17, 48, 17, 44); ice.closePath();
      c.save(); c.clip(ice); c.fillStyle = lin(c, 0, 7, 0, 30, [[0, '#ff7aa8'], [1, '#e2386e']]); c.fillRect(0, 0, S, 31); c.fillStyle = lin(c, 0, 31, 0, 48, [[0, '#ffd04a'], [1, '#f2a020']]); c.fillRect(0, 31, S, 20);
      c.fillStyle = lin(c, 17, 0, 47, 0, [[0, 'rgba(255,255,255,.35)'], [0.35, 'rgba(255,255,255,.05)'], [0.75, 'rgba(0,0,0,.05)'], [1, 'rgba(60,0,30,.3)']]); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${0.1 + rnd() * 0.25})`; c.fillRect(17 + rnd() * 30, 8 + rnd() * 40, 0.5, 0.5); } c.restore();
      c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(22, 22, 2, 7, 0, 0, 7); c.fill();
      [[44, 46, 1.6], [20, 47, 1.2]].forEach(([x, y, r]) => { c.fillStyle = 'rgba(255,190,90,.85)'; c.beginPath(); c.ellipse(x, y + r, r, r * 1.4, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(x - r * 0.3, y + r * 0.5, r * 0.35, 0, 7); c.fill(); });
      out.pop = cv; }
    // 太陽眼鏡：漸層鏡片映著天空與地平線、金屬鏡框
    { const [cv, c] = mk(S, S); shadow(c, 32, 46, 24, 2.5);
      c.strokeStyle = lin(c, 4, 0, 60, 0, [[0, '#8a7a5a'], [0.5, '#f2e2b0'], [1, '#8a7a5a']]); c.lineWidth = 2; c.beginPath(); c.moveTo(4, 24); c.lineTo(60, 24); c.stroke();
      c.lineWidth = 1.4; c.beginPath(); c.moveTo(27, 27); c.quadraticCurveTo(32, 23, 37, 27); c.stroke();
      [[6, 28], [36, 58]].forEach(([x0, x1]) => { const p = new Path2D(); p.moveTo(x0, 24); p.lineTo(x1, 24); p.lineTo(x1, 31); p.ellipse((x0 + x1) / 2, 31, (x1 - x0) / 2, 11, 0, 0, Math.PI); p.closePath();
        c.fillStyle = lin(c, 0, 24, 0, 42, [[0, '#2a1e3e'], [0.45, '#5a2e6a'], [0.62, '#e0708a'], [0.75, '#ffb070'], [1, '#3a2030']]); c.fill(p);
        c.save(); c.clip(p); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(x0 + 3, 24); c.lineTo(x0 + 9, 24); c.lineTo(x0 + 3, 40); c.lineTo(x0 - 3, 40); c.fill(); c.restore();
        c.strokeStyle = lin(c, 0, 24, 0, 42, [[0, '#f2e2b0'], [1, '#8a6a3a']]); c.lineWidth = 1.2; c.stroke(p); });
      out.shades = cv; }
    // 紅鶴泳圈：充氣塑膠的高光、圈裡透出水色
    { const [cv, c] = mk(S, S); shadow(c, 32, 58, 26, 3.5);
      c.fillStyle = lin(c, 0, 44, 0, 56, [[0, '#7ad8ee'], [1, '#2a9ec0']]); c.beginPath(); c.ellipse(32, 46, 12, 4.8, 0, 0, 7); c.fill();
      const ring = (y0, op) => { c.save(); c.beginPath(); c.ellipse(32, 46, 26, 12, 0, 0, 7); c.ellipse(32, 45, 12, 4.8, 0, 0, 7, true); c.clip('evenodd'); c.fillStyle = rad(c, 24, 38, 2, 32, [[0, '#ffc4dc'], [0.4, '#ff7aae'], [0.85, '#d8407e'], [1, '#9a2050']]); c.fillRect(0, 0, S, S); c.restore(); };
      ring();
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.ellipse(32, 44, 21, 8.6, 0, Math.PI * 1.08, Math.PI * 1.5); c.stroke();
      // 脖子：粗的管子，三層（暗、亮、高光）
      const neck = () => { c.beginPath(); c.moveTo(14, 44); c.bezierCurveTo(8, 30, 22, 26, 20, 16); c.bezierCurveTo(19, 8, 30, 6, 32, 14); };
      c.lineCap = 'round'; c.strokeStyle = '#c23a72'; c.lineWidth = 9; neck(); c.stroke(); c.strokeStyle = '#ff86b6'; c.lineWidth = 7; c.save(); c.translate(-0.8, -0.6); neck(); c.stroke(); c.restore(); c.strokeStyle = 'rgba(255,230,240,.8)'; c.lineWidth = 1.6; c.save(); c.translate(-2.2, -1.2); neck(); c.stroke(); c.restore();
      c.fillStyle = rad(c, 29, 12, 0.5, 6, [[0, '#ffb2d2'], [1, '#e2508a']]); c.beginPath(); c.ellipse(31, 14, 5, 4.2, 0.2, 0, 7); c.fill();
      c.fillStyle = lin(c, 34, 12, 41, 19, [[0, '#f4ead8'], [0.5, '#f4ead8'], [0.55, '#2a2028'], [1, '#2a2028']]); c.beginPath(); c.moveTo(34, 12.5); c.quadraticCurveTo(41, 13, 40, 20); c.quadraticCurveTo(37, 16.5, 34.5, 16.5); c.fill();
      c.fillStyle = '#1a1018'; c.beginPath(); c.arc(30.5, 12.5, 0.9, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(30.2, 12.2, 0.3, 0, 7); c.fill();
      out.flamingo = cv; }
    // 衝浪板：亮面環氧樹脂、兩條色帶、中線木條、拍起的水花
    { const [cv, c] = mk(S, S); c.save(); c.translate(32, 32); c.rotate(0.42);
      const b = new Path2D(); b.moveTo(0, -30); b.bezierCurveTo(14, -16, 14, 16, 0, 30); b.bezierCurveTo(-14, 16, -14, -16, 0, -30);
      c.save(); c.filter = 'blur(2px)'; c.fillStyle = 'rgba(30,40,70,.3)'; c.translate(3, 3); c.fill(b); c.restore();
      c.fillStyle = lin(c, -12, 0, 12, 0, [[0, '#f8f6ee'], [0.6, '#ffffff'], [1, '#c8c4bc']]); c.fill(b);
      c.save(); c.clip(b); c.fillStyle = lin(c, -12, 0, 12, 0, [[0, '#ff5a8a'], [1, '#b8204e']]); c.fillRect(-14, -8, 28, 5); c.fillStyle = lin(c, -12, 0, 12, 0, [[0, '#2ac8c8'], [1, '#107e8a']]); c.fillRect(-14, 0, 28, 5); c.fillStyle = 'rgba(160,110,60,.8)'; c.fillRect(-0.5, -30, 1, 60); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-5, -6, 1.6, 18, 0, 0, 7); c.fill(); c.restore(); c.restore();
      for (let i = 0; i < 26; i++) { const a = Math.PI * (0.9 + rnd() * 1.2); const r = 3 + rnd() * 14; const x = 18 + Math.cos(a) * r * 0.9; const y = 56 + Math.sin(a) * r * 0.45; c.fillStyle = `rgba(${200 + rnd() * 55 | 0},${240 + rnd() * 15 | 0},255,${0.5 + rnd() * 0.5})`; c.beginPath(); c.arc(x, y, 0.6 + rnd() * 1.6, 0, 7); c.fill(); }
      c.fillStyle = lin(c, 0, 54, 0, 62, [[0, 'rgba(120,210,230,.0)'], [1, 'rgba(60,170,200,.7)']]); c.beginPath(); c.ellipse(26, 60, 22, 3.5, 0, 0, 7); c.fill();
      out.surf = cv; }
    // 小島：沙洲、淺水的環、一棵小棕櫚
    { const [cv, c] = mk(S, S);
      c.fillStyle = rad(c, 32, 56, 4, 32, [[0, 'rgba(120,220,220,.9)'], [0.7, 'rgba(60,180,200,.6)'], [1, 'rgba(40,150,190,0)']]); c.beginPath(); c.ellipse(32, 56, 31, 7, 0, 0, 7); c.fill();
      c.fillStyle = lin(c, 0, 46, 0, 58, [[0, '#fff0c8'], [0.6, '#ecc98a'], [1, '#c89a5a']]); c.beginPath(); c.ellipse(32, 54, 22, 5.5, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(32, 56.5, 23, 5.5, 0, 0.1, Math.PI - 0.1); c.ellipse(32, 55.5, 21, 4.6, 0, Math.PI - 0.1, 0.1, true); c.fill();
      palm(null, c, 30, 54, 36, 5, 0.42, { trunk: '#9a7650', trunkD: '#5a4028', rim: '#e8cc98', leaf: '#2f7a3e', leafB: '#1f5a30', rimLeaf: '#b8e070', rimA: 0.8, nut: '#6a4a20', nut2: '#a8803a' });
      out.island = cv; }
    return out;
  }
  // 車（三種用途）：有輪子的整台、沒輪子的車身（載入動畫另外疊會轉的輪子）、單獨一個輪子
  function cars() {
    const [a, ca] = mk(CAR_W, CAR_H); car(ca, 0, 0, 1, { ...PAINT, glassT: '#7a8aa8', lights: false });
    const [b, cb] = mk(CAR_W, CAR_H); car(cb, 0, 0, 1, { ...PAINT, glassT: '#7a8aa8', wheels: false, lights: false });
    const [w, cw] = mk(24, 24); wheel(cw, 12, 12, 11.5, '#d8261e');
    return { car: a, body: b, wheel: w };
  }
  // 頁首：夕陽天上淡淡的棕櫚剪影（逆光、邊緣有一點亮）＋海鷗＋風；每棵樹分開一張才能各自搖
  function top() {
    const w = 300; const h = 60; const col = { trunk: '#5a2a52', trunkD: '#3a1a3a', rim: '#ffb890', leaf: '#4a2048', leafB: '#5a2a54', rimLeaf: '#ffc0a0', rimA: 0.6, nut: '#3a1a30', nut2: '#6a3a48' };
    const palms = [[40, 62, 40, 8, 0.36], [84, 62, 28, -6, 0.27], [232, 62, 34, 6, 0.32], [272, 62, 44, -9, 0.4]].map(([x, by, hh, lean, s2]) => { const [cv, c] = mk(w, h); palm(null, c, x, by + 4, hh + 6, lean, s2, col); return { cv, org: `${x}px ${by}px` }; });
    const [g, cg] = mk(w, h); gull(cg, 180, 14, 0.5, 'rgba(70,30,70,.6)'); gull(cg, 210, 24, 0.4, 'rgba(70,30,70,.55)'); gull(cg, 154, 30, 0.33, 'rgba(70,30,70,.5)');
    return { w, h, palms, gulls: g };
  }

  // 詳細頁最上面那條迷你夕陽海景（360×48）：天色、半沉的太陽與海面倒影、沙洲、兩棵棕櫚、小帆船、海鷗
  function strip() {
    seed = 61; const w = 360; const h = 48; const HZ = 33;
    const [bg, c] = mk(w, h);
    c.fillStyle = lin(c, 0, 0, 0, HZ, [[0, '#6a4a9e'], [0.45, '#d8689a'], [0.8, '#ff9a6a'], [1, '#ffd08a']]); c.fillRect(0, 0, w, h);
    clouds(c, w, h, { y0: 4, y1: 28, sx: 40, sy: 3, ox: 4, oy: 2, th: 0.52, soft: 0.2, op: 0.85, lit: '#ffd0a0', shade: '#8a4a8e', lightDy: 1.5, contrast: 6, litBelow: true });
    c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, 118, HZ, 0, 70, [[0, 'rgba(255,230,160,.9)'], [0.3, 'rgba(255,170,110,.35)'], [1, 'rgba(255,120,100,0)']]); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(118, HZ, 9, Math.PI, 0); c.fill();
    { const W = w * K; const y0 = HZ * K; const H2 = (h - HZ) * K; const img = c.getImageData(0, y0, W, H2); const d = img.data; const far = hex('#c87a96'); const near = hex('#2a6a8a'); for (let y = 0; y < H2; y++) { const t = y / H2; const base = mix(far, near, Math.pow(t, 0.6)); for (let x = 0; x < W; x++) { const n = fbm(x / K / 8, y / K / 0.9 + 5, 3); const sun = Math.max(0, 1 - Math.abs(x / K - 118) / (8 + t * 30)); const v = (n - 0.5) * 30; const sp = n > 0.6 ? sun * 260 * (n - 0.55) : 0; const i = (y * W + x) * 4; d[i] = clamp(base[0] + v + sp, 0, 255); d[i + 1] = clamp(base[1] + v + sp * 0.85, 0, 255); d[i + 2] = clamp(base[2] + v + sp * 0.5, 0, 255); d[i + 3] = 255; } } c.putImageData(img, 0, y0); }
    c.fillStyle = lin(c, 0, 38, 0, 48, [[0, '#f2c890'], [1, '#c89060']]); c.beginPath(); c.moveTo(236, 48); c.quadraticCurveTo(276, 38, 360, 41); c.lineTo(360, 48); c.fill();
    grain(c, w, h, 5);
    const col = { trunk: '#4a2a40', trunkD: '#2a1830', rim: '#e08a6a', leaf: '#2a1a34', leafB: '#3a2442', rimLeaf: '#ffb080', rimA: 0.7, nut: '#2a1820', nut2: '#5a3a3a' };
    const [p1, c1] = mk(w, h); palm(null, c1, 318, 46, 32, -8, 0.36, col);
    const [p2, c2] = mk(w, h); palm(null, c2, 26, 52, 36, 8, 0.42, col);
    const [sb, c3] = mk(w, h); { c3.fillStyle = 'rgba(40,20,50,.85)'; c3.beginPath(); c3.moveTo(198, 36); c3.lineTo(218, 36); c3.lineTo(214, 39.5); c3.lineTo(202, 39.5); c3.fill(); c3.fillStyle = lin(c3, 200, 0, 220, 0, [[0, '#fff0e0'], [1, '#e8a890']]); c3.beginPath(); c3.moveTo(207.5, 35); c3.lineTo(207.5, 18); c3.lineTo(218, 34); c3.fill(); c3.fillStyle = 'rgba(255,220,200,.7)'; c3.beginPath(); c3.moveTo(206.5, 35); c3.lineTo(206.5, 22); c3.lineTo(199, 34); c3.fill(); c3.fillStyle = 'rgba(255,220,180,.35)'; c3.fillRect(200, 40, 16, 0.8); }
    const [gl, c4] = mk(w, h); gull(c4, 66, 10, 0.4, 'rgba(60,30,70,.7)'); gull(c4, 254, 8, 0.32, 'rgba(60,30,70,.6)');
    const [wv, c5] = mk(w, h); for (let i = 0; i < 30; i++) { const x = rnd() * w; const y = 36 + rnd() * 11; c5.fillStyle = `rgba(255,236,210,${0.25 + rnd() * 0.4})`; c5.fillRect(x, y, 3 + rnd() * 9, 0.5); }
    return { w, h, bg, layers: [['a-wv', wv], ['a-sail2', sb], ['a-fly', gl], ['fx-sway', p1, '318px 46px'], ['fx-sway', p2, '26px 52px']] };
  }
  // 每一頁最底下的海灘（1120×120）：白天的海、浪花、沙灘、遠方的帆船、飄的雲，正中間一顆發光的太陽
  function footer() {
    seed = 71; const w = 1120; const h = 120; const HZ = 84;
    const [bg, c] = mk(w, h);
    c.fillStyle = lin(c, 0, 0, 0, HZ, [[0, 'rgba(255,255,255,0)'], [0.4, 'rgba(255,236,214,.55)'], [1, '#ffd9b0']]); c.fillRect(0, 0, w, HZ);
    c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, 560, 92, 0, 150, [[0, 'rgba(255,240,190,.95)'], [0.25, 'rgba(255,190,120,.5)'], [1, 'rgba(255,150,120,0)']]); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
    c.fillStyle = rad(c, 556, 86, 2, 30, [[0, '#fffdf0'], [0.6, '#ffe8a8'], [1, '#ffc870']]); c.beginPath(); c.arc(560, 92, 28, Math.PI, 0); c.fill();
    { const W = w * K; const y0 = HZ * K; const H2 = (104 - HZ) * K; const img = c.getImageData(0, y0, W, H2); const d = img.data; const far = hex('#7ac8d8'); const near = hex('#1a96aa'); for (let y = 0; y < H2; y++) { const t = y / H2; const base = mix(far, near, t); for (let x = 0; x < W; x++) { const n = fbm(x / K / 16, y / K / 1.4 + 8, 4); const sun = Math.max(0, 1 - Math.abs(x / K - 560) / (30 + t * 80)); const v = (n - 0.5) * 34; const sp = n > 0.62 ? (n - 0.56) * 500 * (0.25 + sun) : 0; const i = (y * W + x) * 4; d[i] = clamp(base[0] + v + sp, 0, 255); d[i + 1] = clamp(base[1] + v + sp, 0, 255); d[i + 2] = clamp(base[2] + v + sp, 0, 255); d[i + 3] = 255; } } c.putImageData(img, 0, y0); }
    const shore = (x) => 104 - Math.sin(x / 140) * 5 + Math.sin(x / 47) * 1.5;
    c.fillStyle = lin(c, 0, 96, 0, h, [[0, '#f6dfb2'], [1, '#e2bb82']]); c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, shore(x)); c.lineTo(w, h); c.fill();
    c.fillStyle = 'rgba(160,120,80,.3)'; c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, shore(x)); for (let x = w; x >= 0; x -= 8) c.lineTo(x, shore(x) + 3); c.fill();
    { const W = w * K; const y0 = 96 * K; const H2 = (h - 96) * K; const img = c.getImageData(0, y0, W, H2); const d = img.data; for (let i = 0; i < d.length; i += 4) { if (d[i] < 180) continue; const g = (rnd() - 0.5) * 22; d[i] += g; d[i + 1] += g * 0.9; d[i + 2] += g * 0.7; } c.putImageData(img, 0, y0); }
    const [fm, c2] = mk(w, h); { const W = w * K; const img = c2.createImageData(W, h * K); const d = img.data; for (let y = 96 * K; y < 110 * K; y++) for (let x = 0; x < W; x++) { const yy = y / K; const xx = x / K; const dist = shore(xx) - yy; const n = fbm(xx / 7, yy / 1.5 + 30, 4); let a = 0; if (dist > -1.5 && dist < 5) a = clamp((n - 0.45 - Math.abs(dist - 1.5) * 0.06) * 4); const i = (y * W + x) * 4; d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = a * 230; } c2.putImageData(img, 0, 0); }
    const cloud = (x, y, s2) => { const [cv, cc] = mk(w, h); for (let i = 0; i < 14; i++) { const dx = (rnd() - 0.5) * 70 * s2; const dy = (rnd() - 0.7) * 14 * s2; const r = (8 + rnd() * 12) * s2; cc.fillStyle = rad(cc, x + dx - r * 0.3, y + dy - r * 0.4, r * 0.1, r, [[0, 'rgba(255,255,255,.95)'], [0.7, 'rgba(250,240,245,.6)'], [1, 'rgba(240,220,235,0)']]); cc.beginPath(); cc.arc(x + dx, y + dy, r, 0, 7); cc.fill(); } return cv; };
    const cl1 = cloud(340, 30, 1); const cl2 = cloud(790, 22, 0.75);
    const [sb, c3] = mk(w, h); { const X = 448; c3.fillStyle = 'rgba(30,40,60,.8)'; c3.beginPath(); c3.moveTo(X - 22, 84); c3.lineTo(X + 22, 84); c3.lineTo(X + 15, 90); c3.lineTo(X - 15, 90); c3.fill(); c3.fillStyle = lin(c3, X, 0, X + 22, 0, [[0, '#ffffff'], [1, '#d8dce8']]); c3.beginPath(); c3.moveTo(X + 1, 83); c3.lineTo(X + 1, 50); c3.lineTo(X + 22, 80); c3.fill(); c3.fillStyle = lin(c3, X - 16, 0, X, 0, [[0, '#ffb070'], [1, '#ffe0b0']]); c3.beginPath(); c3.moveTo(X - 1, 83); c3.lineTo(X - 1, 56); c3.lineTo(X - 16, 80); c3.fill(); c3.fillStyle = 'rgba(40,30,50,.8)'; c3.fillRect(X - 0.6, 48, 1.2, 37); }
    return { w, h, bg, layers: [['a-drift', cl1], ['a-drift is-b', cl2], ['a-sail', sb], ['a-wv', fm]] };
  }

  window.RealPaint = { sunset, night, beach, stickers: () => stickers2(stickers()), cars, top, strip, footer, setK: (k) => { K = k; } };
})();

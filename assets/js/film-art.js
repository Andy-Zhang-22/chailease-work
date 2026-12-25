/*
 * 劇場版動畫質感的畫法（版本 635；使用者 2026/12/25 貼了一段劇場版動畫的畫風說明：「系統主題不變但畫風跟特效改成這個風格」，
 * 看過樣張「沒錯，照這個走」「所有物件都改這個風格」）。只學畫法，不畫任何作品的角色、花紋、場景、標誌。
 * - 三格海報（夕陽大道、霓虹夜街、海灘）重畫：粗細會變的手繪墨線、賽璐璐亮暗一刀切＋邊緣光、前中遠景幾層各自慢慢移（運鏡感）、
 *   光束與泛光（漸層，不用濾鏡）、浮世繪式的霞雲與捲浪、光粒子、車子的殘像與速度線、雨夜霓虹倒影。
 * - 其他貼紙與小插畫用 ink() 換畫法：描邊改成粗細會變的墨線、實心形狀加右下的陰影與左上的亮邊；物件與動態都不變。
 * - 大特效加電影層 fxLayer()：集中線、流動的光帶＋殘影、霞雲散開、光粒子。
 * 動畫只動 transform／opacity，沒有 SVG 濾鏡、沒有 mix-blend-mode（手機捲動要順，見版本 594、629 的教訓）。
 */
(function () {

  const INK = '#1d1240';
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  let PREC = 10;
  const f = (n) => Math.round(n * PREC) / PREC;

  // Catmull-Rom 曲線取點
  function spline(c, seg = 8) {
    if (c.length < 3) seg = 12;
    const out = [];
    for (let i = 0; i < c.length - 1; i += 1) {
      const p0 = c[i - 1] || c[i]; const p1 = c[i]; const p2 = c[i + 1]; const p3 = c[i + 2] || p2;
      for (let s = 0; s < seg; s += 1) {
        const t = s / seg; const t2 = t * t; const t3 = t2 * t;
        out.push([0, 1].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    out.push(c[c.length - 1]);
    return out;
  }
  function lin(c, seg) { const out = []; for (let i = 0; i < c.length - 1; i += 1) for (let s = 0; s < seg; s += 1) { const t = s / seg; out.push([c[i][0] + (c[i + 1][0] - c[i][0]) * t, c[i][1] + (c[i + 1][1] - c[i][1]) * t]); } out.push(c[c.length - 1]); return out; }
  // 粗細會變的筆觸：起筆、收筆尖，中間按壓有起伏
  function brush(c, w, o = {}) {
    return `<path d="${brushD(c, w, o)}" fill="${o.fill || INK}"${o.op ? ` opacity="${o.op}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}/>`;
  }
  function brushD(c, w, o = {}) {
    const a = o.a ?? 0.18; const b = o.b ?? 0.3; const wob = o.wob ?? 0.35;
    const pts = o.lin ? lin(c, o.seg || 6) : spline(c, o.seg || 8); const n = pts.length;
    const ph = rnd() * 6; const L = []; const R = [];
    for (let i = 0; i < n; i += 1) {
      const t = i / (n - 1);
      const p = pts[i]; const q = pts[Math.min(n - 1, i + 1)]; const r = pts[Math.max(0, i - 1)];
      let tx = q[0] - r[0]; let ty = q[1] - r[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      let pr = t < a ? t / a : t > 1 - b ? (1 - t) / b : 1;
      pr = (o.min ?? 0.08) + (1 - (o.min ?? 0.08)) * Math.sin(Math.max(0, pr) * Math.PI / 2);
      const ww = (w * pr * (1 + wob * 0.5 * Math.sin(t * 9 + ph) * Math.sin(t * 3.3 + ph * 2))) / 2;
      L.push(`${f(p[0] - ty * ww)},${f(p[1] + tx * ww)}`); R.unshift(`${f(p[0] + ty * ww)},${f(p[1] - tx * ww)}`);
    }
    return `M${L.join('L')}L${R.join('L')}Z`;
  }
  // 封閉形狀的輪廓，拆成幾筆、留小缺口，像手畫
  function outline(pts, w, o = {}) {
    const n = pts.length; const parts = o.parts || 3; let s = '';
    const step = n / parts;
    for (let k = 0; k < parts; k += 1) {
      const from = Math.floor(k * step); const to = Math.floor((k + 1) * step) + 1;
      const seg = []; for (let i = from; i <= to; i += 1) seg.push(pts[i % n]);
      s += brush(seg, w * (0.8 + rnd() * 0.5), { a: 0.12, b: 0.22, lin: true, ...o });
    }
    return s;
  }
  const poly = (pts) => `M${pts.map((p) => `${f(p[0])},${f(p[1])}`).join('L')}Z`;
  const glow = (id, cx, cy, r, col, op = 1, cls = '') => `<circle${cls ? ` class="${cls}"` : ''} cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})" opacity="${op}"/>`;
  const rg = (id, stops) => `<radialGradient id="${id}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</radialGradient>`;
  const lg = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</linearGradient>`;

  // 光粒子（三種漂法輪著用）
  function motes(x0, x1, y0, y1, n, col) {
    let s = '';
    for (let i = 0; i < n; i += 1) {
      const x = x0 + rnd() * (x1 - x0); const y = y0 + rnd() * (y1 - y0); const r = 0.7 + rnd() * 1.6;
      s += `<g class="fm-mote m${i % 3}" style="animation-delay:-${f(rnd() * 6)}s"><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 3.2)}" fill="${col}" opacity=".18"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fffbe8"/></g>`;
    }
    return s;
  }
  // 浮世繪式的霞（長條雲帶，兩頭捲起，上緣一條墨線＋幾條流線）
  function kasumi(x, y, w, h, col, id) {
    const top = [[x, y + h * 0.62], [x + w * 0.2, y + h * 0.1], [x + w * 0.55, y - h * 0.05], [x + w * 0.85, y + h * 0.15], [x + w, y + h * 0.55]];
    const bot = [[x + w, y + h * 0.55], [x + w * 0.7, y + h * 0.95], [x + w * 0.3, y + h], [x, y + h * 0.62]];
    let s = `<path d="${poly(spline(top, 6).concat(spline(bot, 6)))}" fill="url(#${id})" opacity=".9"/>`;
    s += `<path d="${poly(spline([[x + w * 0.1, y + h * 0.7], [x + w * 0.5, y + h * 0.55], [x + w * 0.92, y + h * 0.62], [x + w * 0.6, y + h * 0.96], [x + w * 0.2, y + h * 0.92]], 6))}" fill="${INK}" opacity=".14"/>`;
    s += brush(top, Math.max(1.8, h * 0.15), { fill: INK, op: 0.8, a: 0.25, b: 0.3 });
    s += brush([[x + w * 0.15, y + h * 0.35], [x + w * 0.5, y + h * 0.2], [x + w * 0.8, y + h * 0.32]], Math.max(1.2, h * 0.12), { fill: '#fff', op: 0.8 });
    // 往前流出去的風線，頭上一個捲
    const ex = x + w + w * 0.18; const ey = y + h * 0.35;
    s += brush([[x + w * 0.6, y + h * 0.8], [x + w * 0.95, y + h * 0.7], [ex, ey]].concat(spiral(ex - h * 0.35, ey - h * 0.35, h * 0.5, -1).slice(2)), Math.max(1.4, h * 0.13), { fill: INK, op: 0.7, a: 0.3, b: 0.4 });
    s += brush([[x - w * 0.15, y + h * 0.95], [x + w * 0.2, y + h * 1.05], [x + w * 0.6, y + h * 1.12]], Math.max(1, h * 0.09), { fill: INK, op: 0.45, a: 0.5, b: 0.2 });
    return s;
  }
  function spiral(cx, cy, R, dir) {
    const p = []; for (let i = 0; i <= 10; i += 1) { const t = i / 10; const an = Math.PI * (0.5 + t * 2.2) * dir; const rr = R * (1 - t * 0.75); p.push([cx + Math.cos(an) * rr, cy + Math.sin(an) * rr]); }
    return p;
  }
  // 棕櫚：樹幹有明暗＋環紋；葉子是一根葉脈＋兩排會垂的細葉（資訊量高的筆觸）
  function palm(x, by, h, lean, s, dark, lit, rim) {
    const tx = x + lean; const ty = by - h;
    const trunk = [[x, by], [x + lean * 0.15, by - h * 0.35], [x + lean * 0.55, by - h * 0.75], [tx, ty]];
    let o = brush(trunk, 13 * s, { fill: dark, a: 0.02, b: 0.05, min: 0.55, wob: 0.15 });
    o += brush(trunk.map(([a, b]) => [a + 2.6 * s, b]), 4 * s, { fill: rim, op: 0.75, a: 0.1, b: 0.1, min: 0.3 });
    const seg = spline(trunk, 6);
    for (let i = 2; i < seg.length - 1; i += 2) { const [a, b] = seg[i]; o += brush([[a - 6 * s, b + 1], [a, b + 2.6 * s], [a + 6 * s, b + 1]], 1.4 * s, { fill: INK, op: 0.7 }); }
    o += brush(trunk, 3 * s, { fill: INK, a: 0.05, b: 0.15, min: 0.4 });
    const fronds = [[-68, 22], [-58, -18], [-24, -44], [16, -46], [52, -26], [66, 14], [-34, 36], [34, 34]];
    fronds.forEach(([dx, dy], k) => {
      const ex = tx + dx * s; const ey = ty + dy * s;
      const mid = [tx + dx * s * 0.5, ty + dy * s * 0.5 - 16 * s];
      const sp = spline([[tx, ty], mid, [ex, ey + 10 * s]], 10);
      // 細葉：一片一個細長三角形，同一邊的全部併成一條路徑（檔案小、畫起來快）
      let dk = ''; let lt = ''; let ln = '';
      sp.forEach(([a, b], i) => {
        if (i < 2 || i > sp.length - 2 || i % 2) return;
        const t = i / sp.length; const len = (15 - t * 9) * s; const ang0 = Math.atan2(sp[i + 1][1] - b, sp[i + 1][0] - a);
        [-1, 1].forEach((side) => {
          const ang = ang0 + side * 1.15;
          const e = [a + Math.cos(ang) * len, b + Math.sin(ang) * len + len * 0.55];
          const w = 1.6 * s; const nx = Math.cos(ang0) * w; const ny = Math.sin(ang0) * w;
          const tri = `M${f(a - nx)},${f(b - ny)}L${f(a + nx)},${f(b + ny)}L${f(e[0])},${f(e[1])}Z`;
          if (side > 0) dk += tri; else lt += tri;
          ln += `M${f(a + nx)},${f(b + ny)}L${f(e[0])},${f(e[1])}`;
        });
      });
      let g = `<path d="${dk}" fill="${dark}"/><path d="${lt}" fill="${lit}"/><path d="${ln}" fill="none" stroke="${INK}" stroke-width="${f(0.8 * s)}" stroke-opacity=".6" stroke-linecap="round"/>`;
      g += brush([[tx, ty], mid, [ex, ey + 10 * s]], 2.6 * s, { fill: INK, a: 0.05, b: 0.4 });
      o += `<g>${g}</g>`;
      if (k === 2) o += `<circle cx="${tx - 2}" cy="${ty + 5}" r="${5 * s}" fill="#4a2a1e"/><circle cx="${tx + 5}" cy="${ty + 7}" r="${4.4 * s}" fill="#5c3424"/><circle cx="${tx - 3}" cy="${ty + 3}" r="${1.6 * s}" fill="${rim}" opacity=".8"/>`;
    });
    return `<g class="fx-sway" style="transform-origin:${x}px ${by}px">${o}</g>`;
  }
  // 積雨雲：下面陰影色、上面亮色一刀切，上緣墨線
  function cumulus(x, y, s, lit, shade, id, cls = 'fm-cloud') {
    const bumps = [[0, 0, 22], [24, -14, 26], [52, -6, 22], [72, 6, 16], [-20, 8, 15], [34, 8, 20]];
    let sh = ''; let li = ''; let ln = '';
    bumps.forEach(([dx, dy, r]) => {
      sh += `<circle cx="${x + dx * s}" cy="${y + dy * s + 4 * s}" r="${r * s}" fill="${shade}"/>`;
      li += `<circle cx="${x + dx * s - 2 * s}" cy="${y + dy * s - 2 * s}" r="${r * s * 0.86}" fill="url(#${id})"/>`;
      const arc = []; for (let i = 0; i <= 6; i += 1) { const an = Math.PI * (1.12 + i * 0.13); arc.push([x + dx * s + Math.cos(an) * r * s, y + dy * s + Math.sin(an) * r * s]); }
      ln += brush(arc, 1.5 * s, { fill: INK, op: 0.4, a: 0.3, b: 0.4 });
    });
    return `<g class="${cls}"><ellipse cx="${x + 26 * s}" cy="${y + 20 * s}" rx="${62 * s}" ry="${12 * s}" fill="${shade}"/>${sh}${li}${ln}</g>`;
  }
  function gull(x, y, k) { return brush([[x - 10 * k, y + 2 * k], [x - 4 * k, y - 4 * k], [x, y + 1]], 2 * k, { a: 0.1, b: 0.4 }) + brush([[x, y + 1], [x + 5 * k, y - 4 * k], [x + 11 * k, y + 1 * k]], 2 * k, { a: 0.4, b: 0.1 }); }
  // 光束
  function rays(cx, cy, n, len, spread, base, id, cls) {
    let s = ''; for (let i = 0; i < n; i += 1) {
      const an = base + (i / (n - 1) - 0.5) * spread + (rnd() - 0.5) * 0.08; const w = 0.025 + rnd() * 0.05;
      const p = [[cx, cy], [cx + Math.cos(an - w) * len, cy + Math.sin(an - w) * len], [cx + Math.cos(an + w) * len, cy + Math.sin(an + w) * len]];
      s += `<path class="${cls} r${i % 3}" d="${poly(p)}" fill="url(#${id})" opacity="${f(0.35 + rnd() * 0.5)}"/>`;
    }
    return `<g>${s}</g>`;
  }
  function flare(x0, y0, x1, y1, cols) {
    let s = ''; [0.25, 0.42, 0.55, 0.78, 0.9].forEach((t, i) => {
      const r = [10, 4, 16, 6, 22][i];
      s += `<circle cx="${f(x0 + (x1 - x0) * t)}" cy="${f(y0 + (y1 - y0) * t)}" r="${r}" fill="${cols[i % cols.length]}" opacity="${[0.16, 0.3, 0.1, 0.24, 0.08][i]}"/>`;
    });
    return `<g class="fm-flare">${s}</g>`;
  }
  // 車（賽璐璐：底色、下半陰影、上緣邊緣光、墨線）＋後面的殘像與速度線
  function car(ox, oy, k, body, shade, rim) {
    const P = (pts) => pts.map(([a, b]) => [ox + a * k, oy + b * k]);
    const hull = P([[0, 34], [14, 18], [46, 14], [60, 0], [94, 0], [90, 14], [116, 18], [124, 34]]);
    const lower = P([[2, 26], [122, 26], [124, 34], [0, 34]]);
    const glass = P([[62, 2], [88, 2], [85, 14], [52, 14]]);
    let ghost = '';
    [[-26, 0.22], [-48, 0.12], [-68, 0.06]].forEach(([dx, op]) => { ghost += `<path d="${poly(hull.map(([a, b]) => [a + dx * k, b]))}" fill="${rim}" opacity="${op}"/>`; });
    let speed = '';
    for (let i = 0; i < 6; i += 1) { const yy = oy + (4 + i * 6) * k; const x1 = ox - (20 + rnd() * 30) * k; speed += brush([[x1 - (40 + rnd() * 40) * k, yy], [x1, yy]], 1.6, { fill: '#fff', op: 0.55, a: 0.6, b: 0.05 }); }
    let o = `<g class="fm-ghost">${ghost}${speed}</g>`;
    o += `<path d="${poly(hull)}" fill="${body}"/><path d="${poly(lower)}" fill="${shade}"/>`;
    o += brush(P([[16, 18], [46, 14.5]]), 2.4, { fill: rim, op: 0.95 }) + brush(P([[92, 15], [115, 18.5]]), 2.4, { fill: rim, op: 0.95 });
    o += `<path d="${poly(glass)}" fill="#bfe6ff"/><path d="${poly(P([[64, 3], [72, 3], [62, 13], [55, 13]]))}" fill="#fff" opacity=".75"/>`;
    o += outline(hull, 3.2, { parts: 4 }) + outline(glass, 2, { parts: 2 });
    [[22, 36], [100, 36]].forEach(([a, b]) => {
      const cx = ox + a * k; const cy = oy + b * k;
      o += `<circle cx="${cx}" cy="${cy}" r="${10 * k}" fill="${INK}"/><circle cx="${cx}" cy="${cy}" r="${5 * k}" fill="#d9d2ee"/><path d="M${cx - 4 * k},${cy - 4 * k} a${6 * k},${6 * k} 0 0 1 ${8 * k},0" fill="none" stroke="#fff" stroke-width="1.2" opacity=".8"/>`;
    });
    o += `<ellipse cx="${ox + 124 * k}" cy="${oy + 24 * k}" rx="${9 * k}" ry="${4 * k}" fill="#fff3c0" opacity=".85"/>`;
    return `<ellipse cx="${ox + 62 * k}" cy="${oy + 46 * k}" rx="${70 * k}" ry="${5 * k}" fill="${INK}" opacity=".35"/><g class="fm-car">${o}</g>`;
  }



  // ───────── 第一格：日落大道 ─────────
  function sunset() {
    seed = 11;
    const SX = 250; const SY = 132;
    let d = `<defs>${lg('fsSky', [[0, '#2a1f6e'], [0.32, '#7b2f8f'], [0.58, '#e2477a'], [0.8, '#ff8a4c'], [1, '#ffd27a']])}
${rg('fsSun', [[0, '#fffdf0'], [0.35, '#fff1b8'], [0.6, '#ffc96a', 0.85], [1, '#ff7a4a', 0]])}
${rg('fsBloom', [[0, '#ffe3a0', 0.75], [0.45, '#ff9a6a', 0.3], [1, '#ff6a8a', 0]])}
${lg('fsRay', [[0, '#fff6d8', 0.55], [1, '#fff6d8', 0]], 1, 0)}
${lg('fsKa', [[0, '#ffb3c8'], [1, '#c45a9a']])}${lg('fsKb', [[0, '#ffd0a0'], [1, '#e2708a']])}
${lg('fsRoad', [[0, '#6a3f9a'], [1, '#2a1b55']])}${lg('fsHaze', [[0, '#ff9a72', 0], [1, '#ffb88a', 0.75]])}
${rg('fsMote', [[0, '#fff2b8'], [1, '#fff2b8', 0]])}</defs>`;
    d += `<rect x="-20" y="0" width="480" height="220" fill="url(#fsSky)"/>`;
    // 星星還在最上面
    for (let i = 0; i < 14; i += 1) d += `<circle cx="${f(rnd() * 440)}" cy="${f(rnd() * 40)}" r="${f(0.5 + rnd())}" fill="#fff" opacity="${f(0.4 + rnd() * 0.5)}"/>`;
    d += rays(SX, SY, 11, 300, 2.6, -Math.PI / 2, 'fsRay', 'fm-ray');
    d += `<g class="fx-bird">${gull(40, 36, 1)}${gull(78, 56, 0.8)}${gull(14, 62, 0.65)}</g>`;
    d += glow('fsBloom', SX, SY, 120, '', 1) + `<circle cx="${SX}" cy="${SY}" r="52" fill="url(#fsSun)"/><circle cx="${SX}" cy="${SY}" r="30" fill="#fffbe6"/>`;
    // 霞：橫過太陽（浮世繪的帶狀雲）
    d += `<g class="fm-kasumi">${kasumi(150, 120, 190, 20, '', 'fsKa')}${kasumi(290, 86, 150, 16, '', 'fsKb')}${kasumi(20, 70, 130, 14, '', 'fsKa')}${kasumi(200, 150, 110, 11, '', 'fsKb')}</g>`;
    // 遠景：三層山／城的剪影，越遠越淡（空氣遠近）
    const ridge = (y0, amp, col, op, step) => { let p = `M-20,220 L-20,${y0}`; for (let x = -20; x <= 460; x += step) p += ` L${x},${f(y0 - Math.abs(Math.sin(x * 0.031 + y0)) * amp - rnd() * amp * 0.4)}`; return `<path d="${p} L460,220Z" fill="${col}" opacity="${op}"/>`; };
    d += `<g class="fm-far">${ridge(162, 18, '#c0558f', 0.55, 18)}</g>`;
    let city = ''; for (let x = -10; x < 460; x += 14 + rnd() * 10) { const h = 6 + rnd() * 16 + (Math.abs(x - SX) < 50 ? 0 : 6); const w = 10 + rnd() * 10; city += `<rect x="${f(x)}" y="${f(170 - h)}" width="${f(w)}" height="${f(h + 10)}" fill="#8a3f8e" opacity=".85"/>`; if (rnd() > 0.5) city += `<rect x="${f(x + 3)}" y="${f(174 - h)}" width="2" height="2" fill="#ffd08a"/>`; }
    d += `<g class="fm-mid">${city}${brush([[-10, 170], [120, 168.5], [260, 170], [460, 169]], 2, { fill: INK, op: 0.5 })}</g>`;
    d += `<rect x="-20" y="128" width="480" height="48" fill="url(#fsHaze)"/>`;
    // 路：往太陽收的透視
    d += `<path d="M-20,220 L-20,176 L460,176 L460,220Z" fill="url(#fsRoad)"/>`;
    d += `<path d="M${SX - 6},176 L${SX + 6},176 L330,220 L170,220Z" fill="#ff9a6a" opacity=".22"/>`;
    for (let i = 0; i < 5; i += 1) { const t0 = i / 5; const t1 = t0 + 0.09; const y0 = 177 + 43 * t0 * t0; const y1 = 177 + 43 * t1 * t1; d += `<path d="M${f(SX - 1 - t0 * 6)},${f(y0)} L${f(SX + 1 + t0 * 6)},${f(y0)} L${f(SX + 1 + t1 * 6)},${f(y1)} L${f(SX - 1 - t1 * 6)},${f(y1)}Z" fill="#ffd978"/>`; }
    d += brush([[-20, 176.5], [200, 175.5], [460, 176.5]], 3, { fill: INK, a: 0.02, b: 0.02, min: 0.5 });
    d += brush([[SX - 8, 177], [150, 196], [40, 220]], 1.6, { fill: '#ffb07a', op: 0.6 }) + brush([[SX + 8, 177], [350, 196], [450, 220]], 1.6, { fill: '#ffb07a', op: 0.6 });
    // 中景棕櫚（右）＋前景大棕櫚（左，切出畫面＝框住畫面的前景）
    d += `<g class="fm-mid">${palm(392, 178, 92, -16, 0.8, '#13645e', '#1d9a86', '#ffb07a')}</g>`;
    d += car(270, 150, 0.62, '#ff4f8f', '#b42a6e', '#ffd39a');
    d += `<g class="fm-near">${palm(34, 230, 170, 26, 1.15, '#0d3f44', '#16756b', '#ff9a6a')}</g>`;
    d += flare(SX, SY, 420, 30, ['#ffd6a0', '#ff8ab4', '#9fe8ff']);
    d += motes(120, 440, 60, 200, 16, '#ffd98a');
    return d;
  }

  // ───────── 第二格：入夜的霓虹街 ─────────
  function night() {
    seed = 23;
    const MX = 770; const MY = 42;
    let d = `<defs>${lg('fnSky', [[0, '#1f2a78'], [0.45, '#3b2f96'], [0.75, '#7a3aa8'], [1, '#d0569a']])}
${rg('fnMoon', [[0, '#fffbea'], [0.7, '#fff1c2'], [1, '#ffe2a0']])}${rg('fnBloom', [[0, '#e6e2ff', 0.6], [1, '#a090ff', 0]])}
${lg('fnBldA', [[0, '#5440b8'], [1, '#2c2378']])}${lg('fnBldB', [[0, '#6a4fd0'], [1, '#33287f']])}${lg('fnFar', [[0, '#8a5ac8'], [1, '#b25aa8']])}
${lg('fnRoad', [[0, '#3a2a86'], [1, '#221a5a']])}${lg('fnKa', [[0, '#9a8ae8'], [1, '#5a4ab8']])}
${rg('fnPink', [[0, '#ff7fbb', 0.7], [1, '#ff7fbb', 0]])}${rg('fnCyan', [[0, '#5fe8d6', 0.7], [1, '#5fe8d6', 0]])}${rg('fnGold', [[0, '#ffd978', 0.7], [1, '#ffd978', 0]])}
${lg('fnRefl', [[0, '#ff7fbb', 0.55], [1, '#ff7fbb', 0]])}${lg('fnReflC', [[0, '#5fe8d6', 0.55], [1, '#5fe8d6', 0]])}</defs>`;
    d += `<rect x="410" y="0" width="440" height="220" fill="url(#fnSky)"/>`;
    let stars = '';
    for (let i = 0; i < 26; i += 1) { const x = 420 + rnd() * 420; const y = rnd() * 90; const r = 0.5 + rnd() * 1.2; if (i < 9) stars += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 0.3)}" fill="#fff"/>`; else d += `<circle class="fm-glint" style="animation-delay:-${f(rnd() * 2)}s" cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fff"/>`; if (r > 1.4) d += brush([[x - 4, y], [x + 4, y]], 0.8, { fill: '#fff', op: 0.7, a: 0.5, b: 0.5 }) + brush([[x, y - 4], [x, y + 4]], 0.8, { fill: '#fff', op: 0.7, a: 0.5, b: 0.5 }); }
    d += `<g class="fx-stars">${stars}</g><g class="fx-shoot">${brush([[716, 8], [696, 16], [676, 24]], 2.4, { fill: '#fff', a: 0.8, b: 0.05 })}</g>`;
    d += glow('fnBloom', MX, MY, 70, '') + `<circle cx="${MX}" cy="${MY}" r="58" fill="none" stroke="#fff" stroke-width=".6" opacity=".35"/><circle cx="${MX}" cy="${MY}" r="19" fill="url(#fnMoon)"/>`;
    d += `<path d="M${MX - 6},${MY - 15} a19,19 0 0 0 0,30 a15,15 0 0 1 0,-30Z" fill="#e8c98a" opacity=".5"/>`;
    d += brush(spiral(MX, MY, 21, 1).concat([[MX + 30, MY + 8]]), 1.4, { fill: INK, op: 0.4, a: 0.05, b: 0.4 });
    // 瑞雲橫過月亮
    d += `<g class="fm-kasumi">${kasumi(690, 52, 140, 16, '', 'fnKa')}${kasumi(470, 28, 120, 13, '', 'fnKa')}</g>`;
    // 遠景高樓（淡、霧）
    let far = ''; for (let x = 420; x < 850; x += 16 + rnd() * 14) { const h = 40 + rnd() * 70; far += `<rect x="${f(x)}" y="${f(180 - h)}" width="${f(14 + rnd() * 12)}" height="${f(h)}" fill="url(#fnFar)" opacity=".55"/>`; }
    d += `<g class="fm-far">${far}</g>`;
    // 中景大樓：亮面／暗面兩色，窗戶有暖光，邊緣霓虹反光
    let mid = ''; let wins = '';
    [[440, 96, 52], [496, 66, 44], [544, 112, 40], [588, 44, 56], [648, 92, 46], [698, 70, 50]].forEach(([x, y, w], i) => {
      const side = 8 + (i % 3) * 3;
      mid += `<path d="${poly([[x, y], [x + w, y], [x + w, 192], [x, 192]])}" fill="url(#${i % 2 ? 'fnBldA' : 'fnBldB'})"/>`;
      mid += `<path d="${poly([[x + w, y], [x + w + side, y + 6], [x + w + side, 192], [x + w, 192]])}" fill="#241c63"/>`;
      mid += brush([[x + 1, 192], [x + 1, y + 1], [x + w - 1, y + 1]], 2, { lin: true, fill: i % 2 ? '#ff9ad0' : '#8ff3e4', op: 0.8, a: 0.05, b: 0.3 });
      mid += outline([[x, y], [x + w, y], [x + w + side, y + 6], [x + w + side, 192], [x, 192]], 2.4, { parts: 3 });
      for (let yy = y + 10; yy < 176; yy += 13) for (let xx = x + 6; xx < x + w - 6; xx += 10) {
        if (rnd() < 0.42) { const c = ['#ffd978', '#ffe8b0', '#ff9ad0', '#8ff3e4'][Math.floor(rnd() * 4)]; wins += `<rect x="${xx}" y="${yy}" width="5" height="7" fill="${c}"/><rect x="${xx - 2}" y="${yy - 2}" width="9" height="11" fill="${c}" opacity=".18"/>`; } else wins += `<rect x="${xx}" y="${yy}" width="5" height="7" fill="#2a2270" opacity=".6"/>`;
      }
    });
    d += `<g class="fm-mid">${mid}${wins}</g>`;
    // 霓虹招牌（多層描邊做泛光，不用濾鏡）
    const sign = (x, y, w, h, col, glowId) => `${glow(glowId, x + w / 2, y + h / 2, w * 1.1, '', 0.9)}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#1d1450"/>${[[9, 0.15], [5, 0.35], [2.2, 1]].map(([sw, op]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="none" stroke="${sw < 3 ? '#fff' : col}" stroke-width="${sw}" opacity="${op}"/>`).join('')}`;
    d += `<g class="fx-neon">${sign(596, 54, 40, 28, '#ff7fbb', 'fnPink')}${brush([[604, 74], [606, 62], [616, 60]], 2.6, { fill: '#9ffbec' })}${brush([[628, 74], [626, 62], [616, 60]], 2.6, { fill: '#9ffbec' })}</g>`;
    d += sign(700, 120, 26, 40, '#5fe8d6', 'fnCyan') + `<path d="M706,130 h14 M706,140 h14 M706,150 h10" stroke="#e8fffb" stroke-width="2" stroke-linecap="round"/>`;
    // 濕的路面：霓虹倒影拉長
    d += `<rect x="410" y="190" width="440" height="30" fill="url(#fnRoad)"/>`;
    [[616, 'fnRefl', 22], [713, 'fnReflC', 14], [470, 'fnRefl', 8], [660, 'fnReflC', 6]].forEach(([x, id, w]) => { d += `<rect x="${x - w / 2}" y="192" width="${w}" height="28" fill="url(#${id})"/>`; for (let i = 0; i < 3; i += 1) d += brush([[x - w / 2 - 4 + rnd() * w, 197 + i * 7], [x + w / 2 + 4, 197 + i * 7]], 1.4, { fill: '#fff', op: 0.35 }); });
    d += brush([[410, 191], [620, 190], [850, 191]], 3, { fill: INK, a: 0.02, b: 0.02, min: 0.5 });
    // 前景：右邊切出畫面的大樓一角，邊緣青色光（前後景深）
    d += `<g class="fm-near"><path d="M790,-4 L850,-4 L850,224 L780,224Z" fill="#1e185a"/>${brush([[782, 222], [786, 110], [791, -2]], 3.4, { fill: '#7ff5e4', a: 0.05, b: 0.05, min: 0.4 })}${brush([[779, 222], [784, 100], [789, -2]], 2.4, { fill: INK, a: 0.05, b: 0.05 })}`;
    for (let y = 20; y < 210; y += 26) d += `<rect x="800" y="${y}" width="10" height="14" fill="#ffd978" opacity=".8"/><rect x="796" y="${y - 4}" width="18" height="22" fill="#ffd978" opacity=".14"/>`;
    d += `</g>`;
    // 細雨（斜線，電影感）
    let rain = ''; for (let i = 0; i < 34; i += 1) { const x = 420 + rnd() * 440; const y = rnd() * 200; rain += `<path d="M${f(x)},${f(y)} l-3,11" stroke="#d8d0ff" stroke-width=".8" opacity="${f(0.25 + rnd() * 0.35)}"/>`; }
    d += `<g class="fm-rain">${rain}</g>`;
    d += motes(450, 830, 40, 190, 12, '#ff9ad0');
    return d;
  }

  // ───────── 第三格：白天的海灘 ─────────
  function beach() {
    seed = 37;
    let d = `<defs>${lg('fbSky', [[0, '#3f8fe0'], [0.55, '#7fd0f4'], [1, '#d8f6ff']])}${lg('fbSea', [[0, '#1aa6b8'], [0.6, '#22c4bf'], [1, '#7ae6d6']])}
${lg('fbSand', [[0, '#ffe9bd'], [1, '#f7c98a']])}${lg('fbCl', [[0, '#ffffff'], [1, '#f4f0ff']])}${rg('fbSun', [[0, '#fffff4'], [0.4, '#fff7cc', 0.9], [1, '#fff2a8', 0]])}
${lg('fbRay', [[0, '#fffbe0', 0.6], [1, '#fffbe0', 0]], 1, 0)}${lg('fbWave', [[0, '#0e7f9a'], [1, '#27c2c0']])}${lg('fbUmb', [[0, '#ff6aa6'], [1, '#e03a7e']])}${rg('fbMote', [[0, '#fff'], [1, '#fff', 0]])}</defs>`;
    d += `<rect x="790" y="0" width="420" height="130" fill="url(#fbSky)"/>`;
    d += rays(860, 30, 9, 260, 1.5, 0.55, 'fbRay', 'fm-ray');
    d += glow('fbSun', 860, 30, 70, '') + `<circle cx="860" cy="30" r="17" fill="#fffef6"/>`;
    // 夏天的積雨雲（劇場版背景常見：下緣陰影一刀切）
    d += cumulus(1040, 66, 1.05, '', '#c9c0ef', 'fbCl', 'fx-cloud') + `<g opacity=".7">${cumulus(930, 98, 0.5, '', '#d8d2f4', 'fbCl')}</g>`;
    // 遠方的海平線＋島
    d += `<path d="M790,122 L1210,122 L1210,170 L790,170Z" fill="url(#fbSea)"/>`;
    d += `<path d="M1110,122 q20,-16 44,-10 q16,-8 30,4 L1196,122Z" fill="#3c8f9a" opacity=".7"/>`;
    d += brush([[790, 122], [1000, 121.5], [1210, 122]], 1.6, { fill: INK, op: 0.6, a: 0.02, b: 0.02, min: 0.5 });
    // 海面反光（會閃）
    for (let i = 0; i < 22; i += 1) { const x = 800 + rnd() * 400; const y = 126 + rnd() * 30; d += `<path class="fm-glint" style="animation-delay:-${f(rnd() * 2.4)}s" d="M${f(x)},${f(y)} h${f(4 + rnd() * 10)}" stroke="#fff" stroke-width="${f(0.8 + rnd() * 1.2)}" stroke-linecap="round" opacity=".85"/>`; }
    // 浮世繪的浪：捲起來的浪頭、浪尖像爪子、浪身有流線、浪花點點
    let wave = '';
    const back = [[890, 166], [945, 150], [990, 124], [1022, 106], [1050, 102], [1070, 110]];
    const lipC = [[1070, 110], [1078, 122], [1068, 132], [1056, 128], [1054, 120]];
    const face = [[1054, 120], [1044, 132], [1040, 150], [1056, 164], [1100, 168]];
    const all = spline(back, 6).concat(spline(lipC, 5)).concat(spline(face, 6)).concat([[1100, 172], [890, 172]]);
    wave += `<path d="${poly(all)}" fill="url(#fbWave)"/>`;
    wave += `<path d="${poly(spline([[1054, 120], [1044, 132], [1040, 150], [1056, 164], [1064, 150], [1060, 132]], 6))}" fill="#0a5f78" opacity=".75"/>`;
    for (let k = 1; k <= 5; k += 1) wave += brush(back.slice(0, 5).map(([a, b2], i) => [a + k * 3 - i * k * 0.8, b2 + k * 6.2]), 1.4, { fill: '#c8fff5', op: 0.75, a: 0.3, b: 0.3 });
    wave += brush(back.concat([[1078, 122], [1068, 132], [1056, 128]]), 5.5, { fill: '#ffffff', a: 0.35, b: 0.05, min: 0.3 });
    wave += brush(back.map(([a, b2]) => [a, b2 + 1.5]).concat([[1078, 123], [1068, 133], [1056, 129], [1054, 121]]), 2.6, { fill: INK, a: 0.25, b: 0.05 });
    wave += brush(face, 1.8, { fill: INK, op: 0.6, a: 0.1, b: 0.3 });
    let foam = '';
    for (let i = 0; i < 8; i += 1) { const t = i / 7; const cx = 1000 + t * 76; const cy = 118 - Math.sin(t * Math.PI) * 16 + t * 4; const ang = -2.2 + t * 2.2; foam += brush([[cx, cy], [cx + Math.cos(ang) * 10, cy + Math.sin(ang) * 10], [cx + Math.cos(ang + 1.4) * 12, cy + Math.sin(ang + 1.4) * 8]], 3.4, { fill: '#fff', a: 0.1, b: 0.7 }); foam += brush([[cx, cy], [cx + Math.cos(ang) * 10, cy + Math.sin(ang) * 10]], 1, { fill: INK, op: 0.5, a: 0.2, b: 0.6 }); }
    for (let i = 0; i < 26; i += 1) foam += `<circle cx="${f(990 + rnd() * 110)}" cy="${f(84 + rnd() * 30)}" r="${f(0.9 + rnd() * 2)}" fill="#fff"/>`;
    d += `<g class="fx-wave">${wave}<g class="fm-foam">${foam}</g></g>`;
    // 沙灘、浪花線、陽傘（亮暗兩面）、傘影
    d += `<path d="M790,164 q120,-12 240,0 t200,-2 V224 H790Z" fill="url(#fbSand)"/>`;
    d += brush([[790, 166], [900, 158], [1030, 165], [1210, 161]], 3, { fill: '#fff', op: 0.95, a: 0.05, b: 0.05 });
    d += brush([[790, 165], [900, 157], [1030, 164], [1210, 160]], 1.8, { fill: INK, op: 0.6, a: 0.05, b: 0.05 });
    for (let i = 0; i < 40; i += 1) d += `<circle cx="${f(790 + rnd() * 420)}" cy="${f(172 + rnd() * 48)}" r=".7" fill="#c8945a" opacity=".6"/>`;
    d += `<ellipse cx="966" cy="200" rx="58" ry="9" fill="#d29a6a" opacity=".55"/>`;
    const umb = spline([[888, 140], [920, 112], [950, 106], [982, 112], [1006, 134]], 8);
    d += brush([[946, 202], [948, 160], [950, 120]], 3.4, { fill: INK, a: 0.02, b: 0.05, min: 0.6 });
    d += `<path d="${poly(umb.concat([[1006, 134], [980, 130], [950, 128], [920, 132]]))}" fill="url(#fbUmb)"/>`;
    d += `<path d="${poly([[935, 108], [950, 106], [965, 108], [960, 129], [940, 129]])}" fill="#fff"/><path d="${poly([[888, 140], [920, 132], [916, 124]])}" fill="#b52a68"/>`;
    d += brush(umb, 2.8, { fill: INK, a: 0.05, b: 0.05 }) + brush([[888, 140], [920, 132], [950, 128], [980, 130], [1006, 134]], 1.8, { fill: INK, op: 0.8 });
    d += brush([[904, 120], [930, 110], [952, 107]], 2, { fill: '#ffd0e4', op: 0.9 });
    // 浴巾
    d += `<g transform="rotate(-8 988 194)"><rect x="960" y="188" width="56" height="12" rx="2" fill="#ffa24a"/><rect x="960" y="188" width="56" height="4" fill="#ffd08a"/>${outline([[960, 188], [1016, 188], [1016, 200], [960, 200]], 1.8, { parts: 2 })}</g>`;
    // 螃蟹（保留原本那隻，換畫法）
    d += `<g class="fx-crab"><g class="fx-crab-hop">${brush([[1034, 204], [1027, 209]], 2.2)}${brush([[1037, 207], [1032, 214]], 2.2)}${brush([[1058, 204], [1065, 209]], 2.2)}${brush([[1055, 207], [1060, 214]], 2.2)}${brush([[1036, 198], [1029, 192]], 2.2)}${brush([[1056, 198], [1063, 192]], 2.2)}<circle cx="1027" cy="190" r="3.6" fill="#ff4f7f"/><circle cx="1065" cy="190" r="3.6" fill="#ff4f7f"/><ellipse cx="1046" cy="202" rx="12" ry="8" fill="#ff4f7f"/><path d="M1035,204 a12,7 0 0 0 22,0Z" fill="#c42a5a"/><ellipse cx="1042" cy="198" rx="4" ry="2" fill="#ffc0cf" opacity=".9"/>${outline(spline([[1034, 202], [1046, 194], [1058, 202], [1046, 210]], 4).concat([[1034, 202]]), 1.6, { parts: 2 })}<circle cx="1042" cy="188" r="1.8" fill="${INK}"/><circle cx="1050" cy="188" r="1.8" fill="${INK}"/></g></g>`;
    // 海鷗
    [[960, 40, 1], [1000, 28, 0.7], [1150, 52, 0.8]].forEach(([x, y, k]) => { d += gull(x, y, k); });
    // 前景棕櫚（右，切出畫面）
    d += `<g class="fm-near">${palm(1150, 230, 150, -30, 1.1, '#0e5a4a', '#1f9a72', '#fff2a8')}</g>`;
    d += motes(820, 1200, 100, 200, 12, '#ffffff');
    return d;
  }


  // ───────── 頁首：白色的棕櫚剪影＋風線（用 hud-art 的 ANIM 動態，詳細頁打開時一起停）─────────
  function top(anim) {
    seed = 51; let d = '';
    d += `<g opacity=".5">${palm(40, 64, 44, 8, 0.34, '#fff', '#fff', '#fff')}${palm(84, 64, 30, -6, 0.26, '#fff', '#fff', '#fff')}${palm(236, 64, 38, 6, 0.3, '#fff', '#fff', '#fff')}${palm(276, 64, 48, -9, 0.36, '#fff', '#fff', '#fff')}</g>`;
    let wind = '';
    [[110, 18, 90], [140, 34, 70], [96, 46, 60]].forEach(([x, y, w]) => { wind += brush([[x, y + 2], [x + w * 0.5, y - 1], [x + w, y]].concat(spiral(x + w - 3, y - 3, 4, -1).slice(3)), 1.6, { fill: '#fff', op: 0.55, a: 0.4, b: 0.2 }); });
    d += `<g class="a-fly">${wind}</g>`;
    let m = ''; for (let i = 0; i < 6; i += 1) { const x = 100 + rnd() * 120; const y = 6 + rnd() * 48; m += `<g class="a-tw" style="animation-delay:-${f(rnd() * 1.5)}s"><circle cx="${f(x)}" cy="${f(y)}" r="3" fill="#fff" opacity=".2"/><circle cx="${f(x)}" cy="${f(y)}" r="1" fill="#fff"/></g>`; }
    d += m;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 60">${anim || ''}${d}</svg>`;
  }

  /*
   * 把原本的貼紙換畫法（ink）：同一張圖、同樣的物件與動態，只換「怎麼畫」——
   * 1. 每條描邊改成粗細會變、起收筆尖的墨線（取路徑上的點，左右偏移成一塊填色）；
   * 2. 有實心顏色的形狀加賽璐璐陰影：形狀裡面右下緣一刀切的暗色（同一個形狀往左上挪一點蓋回原色，露出來的那條就是陰影）。
   * 圖裡的 <style>（動態）原封不動放回去，詳細頁打開時 hud-art 才換得到不會動的版本。
   * 沒有 DOM（單元測試）、或量不到長度時原樣回傳。
   */
  let uid = 0;
  const NUM = /[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi;
  // 不經過畫面量長度（那會逼整頁重算版面）：自己把 path 的 d 拆成折線
  function pathPolys(d) {
    const polys = []; let cur = null; let x = 0; let y = 0; let sx = 0; let sy = 0; let pc = null; let pq = null;
    const toks = String(d).match(/[a-df-z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || [];
    let i = 0; let cmd = '';
    const num = () => parseFloat(toks[i++]);
    const push = (px, py) => { cur.pts.push([px, py]); };
    const start = (px, py) => { cur = { pts: [[px, py]], closed: false }; polys.push(cur); };
    const bez = (p0, p1, p2, p3, n) => { for (let k = 1; k <= n; k += 1) { const t = k / n; const u = 1 - t; push(u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]); } };
    const quad = (p0, p1, p2, n) => { for (let k = 1; k <= n; k += 1) { const t = k / n; const u = 1 - t; push(u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]); } };
    const seg = (a, b) => Math.max(4, Math.min(24, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)));
    while (i < toks.length) {
      if (/[a-z]/i.test(toks[i])) cmd = toks[i++];
      const rel = cmd === cmd.toLowerCase(); const C = cmd.toUpperCase();
      if (C === 'Z') { if (cur) { cur.closed = true; push(sx, sy); } x = sx; y = sy; pc = pq = null; continue; }
      if (C === 'M') { const nx = num() + (rel ? x : 0); const ny = num() + (rel ? y : 0); x = sx = nx; y = sy = ny; start(x, y); cmd = rel ? 'l' : 'L'; pc = pq = null; continue; }
      if (!cur) start(x, y);
      if (C === 'L') { x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); push(x, y); pc = pq = null; }
      else if (C === 'H') { x = num() + (rel ? x : 0); push(x, y); pc = pq = null; }
      else if (C === 'V') { y = num() + (rel ? y : 0); push(x, y); pc = pq = null; }
      else if (C === 'C' || C === 'S') {
        let p1;
        if (C === 'C') { p1 = [num() + (rel ? x : 0), num() + (rel ? y : 0)]; } else { p1 = pc ? [2 * x - pc[0], 2 * y - pc[1]] : [x, y]; }
        const p2 = [num() + (rel ? x : 0), num() + (rel ? y : 0)]; const p3 = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        bez([x, y], p1, p2, p3, seg([x, y], p3)); pc = p2; pq = null; x = p3[0]; y = p3[1];
      } else if (C === 'Q' || C === 'T') {
        let p1;
        if (C === 'Q') p1 = [num() + (rel ? x : 0), num() + (rel ? y : 0)]; else p1 = pq ? [2 * x - pq[0], 2 * y - pq[1]] : [x, y];
        const p2 = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        quad([x, y], p1, p2, seg([x, y], p2)); pq = p1; pc = null; x = p2[0]; y = p2[1];
      } else if (C === 'A') {
        let rx = Math.abs(num()); let ry = Math.abs(num()); const rot = (num() * Math.PI) / 180; const large = num(); const sweep = num();
        const ex = num() + (rel ? x : 0); const ey = num() + (rel ? y : 0);
        if (!rx || !ry) { push(ex, ey); } else {
          const cs = Math.cos(rot); const sn = Math.sin(rot);
          const dx = (x - ex) / 2; const dy = (y - ey) / 2; const x1 = cs * dx + sn * dy; const y1 = -sn * dx + cs * dy;
          let lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry); if (lam > 1) { lam = Math.sqrt(lam); rx *= lam; ry *= lam; }
          let co = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1) / (rx * rx * y1 * y1 + ry * ry * x1 * x1))); if (large === sweep) co = -co;
          const cx1 = (co * rx * y1) / ry; const cy1 = (-co * ry * x1) / rx;
          const cx = cs * cx1 - sn * cy1 + (x + ex) / 2; const cy = sn * cx1 + cs * cy1 + (y + ey) / 2;
          const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
          const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry); let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
          if (!sweep && dt > 0) dt -= 2 * Math.PI; else if (sweep && dt < 0) dt += 2 * Math.PI;
          const n = Math.max(4, Math.min(36, Math.round((Math.abs(dt) * Math.max(rx, ry)) / 2)));
          for (let k = 1; k <= n; k += 1) { const t = t1 + (dt * k) / n; const px = rx * Math.cos(t); const py = ry * Math.sin(t); push(cs * px - sn * py + cx, sn * px + cs * py + cy); }
        }
        x = ex; y = ey; pc = pq = null;
      } else { i += 1; }
    }
    return polys.filter((p) => p.pts.length > 1);
  }
  const A = (el, k, dflt) => { const v = parseFloat(el.getAttribute(k)); return Number.isFinite(v) ? v : dflt; };
  function shapePolys(el) {
    const t = el.tagName;
    const ring = (cx, cy, rx, ry) => { const pts = []; const n = Math.max(16, Math.min(64, Math.round(Math.max(rx, ry) * 2))); for (let k = 0; k <= n; k += 1) { const a = -Math.PI / 2 + (k / n) * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return [{ pts, closed: true }]; };
    if (t === 'path') return pathPolys(el.getAttribute('d') || '');
    if (t === 'circle') { const r = A(el, 'r', 0); return r > 0 ? ring(A(el, 'cx', 0), A(el, 'cy', 0), r, r) : []; }
    if (t === 'ellipse') { const rx = A(el, 'rx', 0); const ry = A(el, 'ry', 0); return rx > 0 && ry > 0 ? ring(A(el, 'cx', 0), A(el, 'cy', 0), rx, ry) : []; }
    if (t === 'rect') {
      const x = A(el, 'x', 0); const y = A(el, 'y', 0); const w = A(el, 'width', 0); const h = A(el, 'height', 0);
      if (!(w > 0 && h > 0)) return [];
      let r = Math.min(A(el, 'rx', A(el, 'ry', 0)), w / 2, h / 2);
      if (!(r > 0)) return [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], closed: true }];
      const pts = []; const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k += 1) { const a = a0 + (k / 4) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
      arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2); arc(x + r, y + r, Math.PI); pts.push(pts[0]);
      return [{ pts, closed: true }];
    }
    if (t === 'line') return [{ pts: [[A(el, 'x1', 0), A(el, 'y1', 0)], [A(el, 'x2', 0), A(el, 'y2', 0)]], closed: false }];
    if (t === 'polyline' || t === 'polygon') {
      const n = (el.getAttribute('points') || '').match(NUM) || []; const pts = [];
      for (let k = 0; k + 1 < n.length; k += 2) pts.push([+n[k], +n[k + 1]]);
      if (t === 'polygon' && pts.length) pts.push(pts[0]);
      return pts.length > 1 ? [{ pts, closed: t === 'polygon' }] : [];
    }
    return [];
  }
  // 照長度重新取點（間隔一樣，筆觸粗細才自然）
  function resample(pts, step) {
    let L = 0; const acc = [0];
    for (let k = 1; k < pts.length; k += 1) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); acc.push(L); }
    if (!(L > 0)) return { pts: [], L: 0 };
    const n = Math.max(6, Math.min(120, Math.round(L / step))); const out = []; let j = 1;
    for (let k = 0; k <= n; k += 1) {
      const d = (L * k) / n; while (j < acc.length - 1 && acc[j] < d) j += 1;
      const seg = acc[j] - acc[j - 1] || 1; const t = Math.max(0, Math.min(1, (d - acc[j - 1]) / seg));
      out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t]);
    }
    return { pts: out, L };
  }
  const GEO = 'path,circle,ellipse,rect,line,polyline,polygon';
  function hexMix(c, to, t) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || '').trim());
    if (!m) return '';
    let h = m[1]; if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const a = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); const b = [0, 2, 4].map((i) => parseInt(to.slice(1 + i, 3 + i), 16));
    return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
  }
  const inherited = (el, name) => { for (let n = el; n && n.getAttribute; n = n.parentNode) { const v = n.getAttribute(name); if (v != null && v !== '') return v; const st = n.getAttribute('style'); if (st) { const mm = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`).exec(st); if (mm) return mm[1].trim(); } if (n.tagName === 'svg') break; } return null; };
  const MEMO = new Map();
  function ink(svg, opt) {
    if (MEMO.has(svg)) return MEMO.get(svg);
    const out = inkNow(svg, opt || {});
    if (MEMO.size > 120) MEMO.clear();
    MEMO.set(svg, out);
    return out;
  }
  function inkNow(svg, o) {
    if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined' || !svg) return svg;
    const save = PREC;
    try {
      const styles = []; const src = String(svg).replace(/<style[\s\S]*?<\/style>/g, (m) => { styles.push(m); return ''; });
      const doc = new DOMParser().parseFromString(src, 'image/svg+xml');
      const root = doc.documentElement;
      if (!root || root.tagName !== 'svg' || doc.getElementsByTagName('parsererror').length) return svg;
      const NS = root.namespaceURI || 'http://www.w3.org/2000/svg';
      const mk = (tag) => doc.createElementNS(NS, tag);
      let defs = null;
      const vb = (root.getAttribute('viewBox') || '0 0 64 64').split(/[\s,]+/).map(Number);
      PREC = Math.max(vb[2] || 64, vb[3] || 64) > 150 ? 10 : 100;
      const els = Array.from(root.querySelectorAll(GEO)).filter((e) => !e.closest('defs,clipPath,mask,pattern,marker,symbol'));
      els.forEach((el) => {
        const stroke = inherited(el, 'stroke');
        const sw = parseFloat(inherited(el, 'stroke-width') || '1');
        const dash = inherited(el, 'stroke-dasharray');
        const fill = inherited(el, 'fill');
        const hasStroke = stroke && stroke !== 'none' && !(sw <= 0) && !(dash && dash !== 'none');
        const polys = shapePolys(el);
        if (!polys.length) return;
        let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
        polys.forEach((p) => p.pts.forEach(([a, b]) => { if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }));
        const bw = x1 - x0; const bh = y1 - y0;
        const solid = fill && fill !== 'none' && /^#/.test(fill) && el.tagName !== 'line' && el.tagName !== 'polyline';
        const doShade = !o.flat && solid && bw * bh > (o.minArea || 40) && bw > 5 && bh > 5 && !/^#f{3}(f{3})?$/i.test(fill);
        if (!hasStroke && !doShade) return;
        // 包一層：動態、位移、透明度跟著外層，墨線與陰影才跟著一起動
        const wrap = mk('g');
        ['class', 'style', 'transform', 'opacity'].forEach((k) => { const v = el.getAttribute(k); if (v != null) { wrap.setAttribute(k, v); el.removeAttribute(k); } });
        wrap.setAttribute('stroke', 'none');   // 外層 g 的 stroke 會傳下來，墨線那幾塊不能再被描一次邊
        el.parentNode.insertBefore(wrap, el); wrap.append(el);
        if (doShade) {
          if (!defs) { defs = mk('defs'); root.insertBefore(defs, root.firstChild); }
          const id = `k${(uid += 1).toString(36)}`;
          const cp = mk('clipPath'); cp.setAttribute('id', id);
          const g0 = el.cloneNode(false); ['fill', 'stroke', 'stroke-width', 'id'].forEach((k) => g0.removeAttribute(k)); cp.append(g0); defs.append(cp);
          const d0 = Math.max(0.7, Math.min(2.4, Math.min(bw, bh) * 0.08));
          const g = mk('g'); g.setAttribute('clip-path', `url(#${id})`);
          const copy = (col, dd) => { const c = el.cloneNode(false); c.removeAttribute('id'); c.setAttribute('fill', col); c.setAttribute('stroke', 'none'); if (dd) c.setAttribute('transform', `translate(${-dd} ${-dd})`); return c; };
          g.append(copy(hexMix(fill, '#2b1457', 0.3) || fill, 0), copy(fill, d0));
          if (Math.min(bw, bh) > 12) g.append(copy(hexMix(fill, '#ffffff', 0.45) || '#fff', d0 * 1.6), copy(fill, d0 * 1.25));   // 夠大的再加一道左上的亮邊
          wrap.append(g);
        }
        if (hasStroke) {
          const col = stroke; const sop = inherited(el, 'stroke-opacity');
          const W = solid ? Math.min(sw * 1.3, Math.max(sw * 0.7, Math.min(bw, bh) * 0.3 || sw * 1.3)) : sw * 1.1;   // 細長的實心形狀（葉子）墨線不能比它本身粗；單純的線照原本粗細
          let d = '';
          polys.forEach((poly) => {
            const { pts: pp, L } = resample(poly.pts, Math.max(1, sw * 0.8));
            if (pp.length < 2 || L < sw * 1.5) return;
            const tp = Math.max(0.08, Math.min(0.32, (sw * 1.6) / L)); const short = L < sw * 7;
            if (poly.closed && pp.length > 16) {
              const k = pp.length - 1; const cut = 2 + Math.floor(rnd() * 2); const len2 = Math.ceil(k / cut);
              for (let c = 0; c < cut; c += 1) { const sg = []; for (let i = c * len2 - 2; i <= (c + 1) * len2 + 2; i += 1) sg.push(pp[((i % k) + k) % k]); d += brushD(sg, W * (0.95 + rnd() * 0.3), { lin: true, seg: 1, a: 0.1, b: 0.16, min: 0.4, wob: 0.28 }); }
            } else d += brushD(pp, W * (short ? 1.05 : 1.15), { lin: true, seg: 1, a: tp * 0.7, b: tp, min: short ? 0.55 : 0.22, wob: short ? 0.1 : 0.32 });
          });
          el.setAttribute('stroke', 'none');
          if (d) { const p = mk('path'); p.setAttribute('d', d); p.setAttribute('fill', col); if (sop) p.setAttribute('fill-opacity', sop); wrap.append(p); }
        }
      });
      PREC = save;
      let s = new XMLSerializer().serializeToString(root);
      if (styles.length) s = s.replace(/^(<svg[^>]*>)/, `$1${styles.join('')}`);
      return s;
    } catch (e) { PREC = save; return svg; }
  }

  /*
   * 大特效（約到拜訪、本週達標、直通老闆、日出…）的電影層：集中線、會流動的光帶＋兩道殘影、霞雲往兩邊散開、光粒子。
   * minor（被拒絕的海浪、新貼紙）只放兩條霞雲飄過。
   */
  function fxLayer(kind, minor) {
    seed = 3 + (kind || '').length;
    const W = 400; const H = 800;
    const COL = { gold: ['#ff5c98', '#ffb04a', '#fff2b0'], night: ['#7a45d6', '#ff7fbb', '#ffe2a6'], sea: ['#1aa6b8', '#5fe8d6', '#e8fffb'], dawn: ['#ff8a4c', '#ffd27a', '#fffbe8'] }[kind] || ['#ff5c98', '#ffb04a', '#fff2b0'];
    const defs = `<defs><linearGradient id="flRib" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${COL[0]}" stop-opacity="0"/><stop offset=".25" stop-color="${COL[0]}"/><stop offset=".6" stop-color="${COL[1]}"/><stop offset="1" stop-color="${COL[2]}"/></linearGradient><radialGradient id="flBurst"><stop offset="0" stop-color="${COL[2]}" stop-opacity=".9"/><stop offset=".5" stop-color="${COL[1]}" stop-opacity=".3"/><stop offset="1" stop-color="${COL[0]}" stop-opacity="0"/></radialGradient><linearGradient id="flKa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd0e0"/><stop offset="1" stop-color="#c45a9a"/></linearGradient></defs>`;
    if (minor) return `<svg class="film-fx is-minor" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${defs}<g class="flk flkL">${kasumi(-60, 140, 200, 22, '', 'flKa')}</g><g class="flk flkR">${kasumi(240, 640, 190, 20, '', 'flKa')}</g></svg>`;
    let lines = '';
    for (let i = 0; i < 40; i += 1) {
      const an = (i / 40) * Math.PI * 2 + rnd() * 0.08; const r0 = 160 + rnd() * 90; const r1 = 520;
      lines += brush([[W / 2 + Math.cos(an) * r1, H / 2 + Math.sin(an) * r1], [W / 2 + Math.cos(an) * r0, H / 2 + Math.sin(an) * r0]], 3 + rnd() * 5, { fill: INK, op: 0.7, a: 0.05, b: 0.9 });
    }
    const path = [[-60, 520], [60, 470], [170, 500], [250, 420], [330, 360], [460, 380]];
    const ribbon = (dx, op) => `<g transform="translate(${dx},${-dx * 0.4})" opacity="${op}">${brush(path, 46, { fill: 'url(#flRib)', a: 0.2, b: 0.35, wob: 0.4 })}${brush(path.map(([x, y]) => [x, y - 14]), 7, { fill: '#fff', op: 0.9, a: 0.3, b: 0.4 })}${brush(path.map(([x, y]) => [x, y + 20]), 4, { fill: INK, a: 0.2, b: 0.3 })}${brush(path.map(([x, y]) => [x, y - 22]), 3, { fill: INK, a: 0.25, b: 0.3 })}${brush(spiral(440, 352, 26, -1), 6, { fill: COL[2], a: 0.05, b: 0.6 })}${brush(spiral(440, 352, 26, -1), 2.2, { fill: INK, a: 0.05, b: 0.6 })}</g>`;
    let sparks = '';
    for (let i = 0; i < 26; i += 1) {
      const an = rnd() * Math.PI * 2; const dd = 90 + rnd() * 200; const r = 1.4 + rnd() * 3;
      sparks += `<g class="fls" style="--dx:${Math.round(Math.cos(an) * dd)}px;--dy:${Math.round(Math.sin(an) * dd)}px;animation-delay:calc(var(--cine-ms, 3000ms) * ${(0.3 + rnd() * 0.1).toFixed(2)})"><circle cx="${W / 2}" cy="${H / 2}" r="${f(r * 3)}" fill="${COL[1]}" opacity=".3"/><circle cx="${W / 2}" cy="${H / 2}" r="${f(r)}" fill="#fffbe8"/></g>`;
    }
    return `<svg class="film-fx" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${defs}
<g class="fll">${lines}</g><circle class="flb" cx="${W / 2}" cy="${H / 2}" r="230" fill="url(#flBurst)"/>
<g class="flr flr2">${ribbon(-36, 0.18)}</g><g class="flr flr1">${ribbon(-18, 0.35)}</g><g class="flr">${ribbon(0, 1)}</g>
<g class="flk flkL">${kasumi(-40, 250, 220, 30, '', 'flKa')}${kasumi(-20, 560, 180, 24, '', 'flKa')}</g>
<g class="flk flkR">${kasumi(230, 300, 210, 28, '', 'flKa')}${kasumi(250, 600, 170, 22, '', 'flKa')}</g>${sparks}</svg>`;
  }

  const scene = (vb, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${inner}</svg>`;
  let cache = null;
  const scenes = () => cache || (cache = { sunset: scene('0 0 440 220', sunset()), night: scene('430 0 390 220', night()), beach: scene('800 0 400 220', beach()) });
  window.Film = {
    get sunset() { return scenes().sunset; },
    get night() { return scenes().night; },
    get beach() { return scenes().beach; },
    top, ink, fxLayer, brush, spline, spiral, INK,
  };
})();

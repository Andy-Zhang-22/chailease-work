/*
 * 寫實畫法（版本 636；使用者 2026/12/25「我可以畫的寫實一點嗎，不要卡通感」→ 看了樣張「好就這樣」，
 * 同一天「車子改成超跑藍寶堅尼」）。主題、物件、動態都不變，只換畫法：
 *   1. 三格海報、頁首、九張貼紙、車子改用預先畫好的圖（版本 706 起由 tools/real-art/blender/ 光線追蹤算好，資料在 real-data.js）：
 *      真實的光影、雲與海浪的質感、沙與柏油的顆粒、逆光的棕櫚、車漆反光；車子是低扁楔形的超跑（不放任何品牌標誌）。
 *      會動的物件各是一張圖，套原本的 class，動態照舊（只動 transform／opacity）。
 *   2. 其他小圖（分頁旁、詳細頁、頁尾、載入、儀式、特效…）由 ink() 換掉卡通畫法：拿掉深紫粗輪廓、
 *      平塗色改成受光漸層（左上亮、右下暗）、圓的東西加一點反光，線條改細、改成自然的深色。
 *   3. 大特效的電影層改成真實鏡頭的光：中心泛光、柔光束、橫向的鏡頭光條、散景光斑、光粒子。
 * 接在 film-art.js 後面，蓋掉 window.Film 的同名項目；沒載到 real-data.js 就什麼都不做（照劇場版畫法）。
 */
(function () {
  const D = window.RealData;
  const F = window.Film;
  if (!D || !F) return;
  const img = (src, x, y, w, h, par) => `<image href="${src}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${par || 'none'}"/>`;

  // ── 三格海報 ──
  // 夜晚那格的天空：9 顆會閃的星（柔光點，不是卡通星形）＋偶爾劃過的流星（版本 577 的動態沿用）
  const NIGHT_SKY = (ox) => {
    const pts = [[22, 18, 1.3], [64, 34, 1], [108, 12, 1.5], [150, 40, .9], [196, 22, 1.2], [238, 52, .8], [284, 14, 1.4], [326, 36, 1], [366, 20, 1.2]];
    let g = '<defs><radialGradient id="rtStar"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".35" stop-color="#e8e4ff" stop-opacity=".7"/><stop offset="1" stop-color="#c9c0ff" stop-opacity="0"/></radialGradient>'
      + '<linearGradient id="rtShoot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient></defs><g class="fx-stars">';
    pts.forEach(([x, y, r]) => { g += `<circle cx="${ox + x}" cy="${y}" r="${r * 2.6}" fill="url(#rtStar)"/>`; });
    return `${g}</g><path class="fx-shoot" d="M${ox + 250} 26 l46 -16" stroke="url(#rtShoot)" stroke-width="1.4" stroke-linecap="round" fill="none"/>`;
  };
  function scene(k) {
    const s = D.scenes[k];
    let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.vb}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false" class="real-art">${img(s.bg, s.ox, 0, s.w, s.h)}`;
    if (k === 'night') o += NIGHT_SKY(s.ox);
    s.layers.forEach((l) => { const cls = k === 'beach' && l.cls === 'fx-bird' ? 'fx-cloud' : l.cls; o += `<g${cls ? ` class="${cls}"` : ''}${l.org ? ` style="transform-origin:${l.org}"` : ''}>${img(l.src, s.ox + l.x, l.y, l.w, l.h)}</g>`; });
    return `${o}</svg>`;
  }
  const SC = {};
  ['sunset', 'night', 'beach'].forEach((k) => Object.defineProperty(F, k, { configurable: true, enumerable: true, get: () => SC[k] || (SC[k] = scene(k)) }));

  // ── 頁首：淡淡的逆光棕櫚＋海鷗＋幾點閃光（用 hud-art 的 ANIM 動態，詳細頁打開時一起停）──
  F.top = (anim) => {
    const t = D.top;
    let d = '';
    t.palms.forEach((p) => { d += `<g class="fx-sway" style="transform-origin:${p.org}" opacity=".62">${img(p.src, p.x, p.y, p.w, p.h)}</g>`; });
    const g = t.gulls; d += `<g class="a-fly">${img(g.src, g.x, g.y, g.w, g.h)}</g>`;
    [[118, 12], [150, 40], [196, 20], [214, 48], [132, 28]].forEach(([x, y], i) => { d += `<g class="a-tw" style="animation-delay:-${(i * 0.37).toFixed(2)}s"><circle cx="${x}" cy="${y}" r="3.2" fill="url(#rtTw)"/></g>`; });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t.w} ${t.h}">${anim || ''}<defs><radialGradient id="rtTw"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".3" stop-color="#fff6d8" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>${d}</svg>`;
  };

  // 詳細頁上緣那條海景、頁尾的海灘：回傳放進 hud-art box() 裡的那一段（動態 class 照舊）
  F.panel = (k) => {
    const p = D[k]; if (!p) return '';
    let o = img(p.bg, 0, 0, p.w, p.h);
    p.layers.forEach((l) => {
      const b = /\bis-b\b/.test(l.cls); const cls = l.cls.replace(/\s*is-b\b/, '');
      const style = [l.org ? `transform-origin:${l.org}` : '', b ? 'animation-duration:31s;animation-direction:alternate-reverse' : ''].filter(Boolean).join(';');
      o += `<g class="${cls}"${style ? ` style="${style}"` : ''}>${img(l.src, l.x, l.y, l.w, l.h)}</g>`;
    });
    return o;
  };

  // ── 貼紙與車：回傳要放進 64×64（或指定大小）SVG 裡的那一段 ──
  F.sticker = (k) => (D.stickers[k] ? img(D.stickers[k], 0, 0, 64, 64, 'xMidYMid meet') : '');
  // 有輪子的整台車，塞進 w×h 的框（置中、等比例）
  F.car = (w, h) => img(D.cars.car, 0, 0, w, h, 'xMidYMid meet');
  // 載入動畫：車身（輪子另外疊、會轉）。位置對齊 app.css 的 .ls-car（117×38）與兩個 .ls-wheel（18×18，在 17px、84px）
  F.carBody = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 117 38" preserveAspectRatio="none">${img(D.cars.body, -0.25, -1.1, 117.6, 47)}</svg>`;
  F.wheel = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${img(D.cars.wheel, 0, 0, 24, 24)}</svg>`;

  /*
   * ── 其他向量小圖換成寫實上色（ink）──
   * 深色的粗輪廓拿掉；有實心顏色的形狀改成受光漸層（左上亮、右下暗，邊緣留一點同色系的暗邊讓形狀分得開）；
   * 圓與橢圓加左上的反光；沒填色的深色線（桿子、臉）改細、改成自然的深灰紫；其他彩色線條稍微變細。
   * 圖裡的 <style>（動態）原封不動放回去，hud-art 在詳細頁打開時才換得到不會動的版本。
   */
  const GEO = 'path,circle,ellipse,rect,line,polyline,polygon';
  const rgbOf = (c) => {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || '').trim());
    if (!m) return null;
    let h = m[1]; if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const hexOf = (a) => `#${a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
  const toward = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const lum = (a) => (0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2]) / 255;
  const inherited = (el, name) => {
    for (let n = el; n && n.getAttribute; n = n.parentNode) {
      const v = n.getAttribute(name); if (v != null && v !== '') return v;
      const st = n.getAttribute('style'); if (st) { const mm = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`).exec(st); if (mm) return mm[1].trim(); }
    }
    return null;
  };
  let uid = 0;
  const MEMO = new Map();
  function ink(svg) {
    if (MEMO.has(svg)) return MEMO.get(svg);
    const out = inkNow(svg);
    if (MEMO.size > 160) MEMO.clear();
    MEMO.set(svg, out);
    return out;
  }
  function inkNow(svg) {
    if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined' || !svg) return svg;
    try {
      const styles = []; const src = String(svg).replace(/<style[\s\S]*?<\/style>/g, (m) => { styles.push(m); return ''; });
      const doc = new DOMParser().parseFromString(src, 'image/svg+xml');
      const root = doc.documentElement;
      if (!root || root.tagName !== 'svg' || doc.getElementsByTagName('parsererror').length) return svg;
      const NS = root.namespaceURI || 'http://www.w3.org/2000/svg';
      const mk = (tag) => doc.createElementNS(NS, tag);
      const pre = `r${(uid += 1).toString(36)}`;
      let defs = null; const grads = {};
      const addDefs = () => { if (!defs) { defs = mk('defs'); root.insertBefore(defs, root.firstChild); } return defs; };
      const grad = (rgb) => {
        const key = hexOf(rgb).slice(1);
        if (grads[key]) return grads[key];
        const id = `${pre}g${key}`; const g = mk('linearGradient');
        g.setAttribute('id', id); g.setAttribute('x1', '.12'); g.setAttribute('y1', '0'); g.setAttribute('x2', '.88'); g.setAttribute('y2', '1');
        const light = lum(rgb) > 0.85;   // 白色的東西：亮面不能再亮，只往下壓一點灰
        [[0, light ? rgb : toward(rgb, [255, 255, 255], 0.38)], [0.48, rgb], [1, toward(rgb, [26, 14, 40], light ? 0.16 : 0.34)]].forEach(([o, c]) => {
          const s = mk('stop'); s.setAttribute('offset', String(o)); s.setAttribute('stop-color', hexOf(c)); g.append(s);
        });
        addDefs().append(g); grads[key] = id; return id;
      };
      let spec = '';
      const specId = () => {
        if (spec) return spec;
        spec = `${pre}s`; const g = mk('radialGradient'); g.setAttribute('id', spec); g.setAttribute('cx', '.34'); g.setAttribute('cy', '.3'); g.setAttribute('r', '.5');
        [[0, 0.7], [0.45, 0.18], [1, 0]].forEach(([o, a]) => { const s = mk('stop'); s.setAttribute('offset', String(o)); s.setAttribute('stop-color', '#fff'); s.setAttribute('stop-opacity', String(a)); g.append(s); });
        addDefs().append(g); return spec;
      };
      const els = Array.from(root.querySelectorAll(GEO)).filter((e) => !e.closest('defs,clipPath,mask,pattern,marker,symbol'));
      els.forEach((el) => {
        const tag = el.tagName;
        const fill = inherited(el, 'fill');
        const stroke = inherited(el, 'stroke');
        const sw = parseFloat(inherited(el, 'stroke-width') || '1') || 1;
        const frgb = fill && fill !== 'none' && tag !== 'line' ? rgbOf(fill) : null;
        const srgb = stroke && stroke !== 'none' ? rgbOf(stroke) : null;
        const inkLine = srgb && lum(srgb) < 0.28;
        if (frgb) {
          el.setAttribute('fill', `url(#${grad(frgb)})`);
          if (srgb) {
            if (inkLine) { const edge = toward(frgb, [26, 14, 40], 0.42); el.setAttribute('stroke', hexOf(edge)); el.setAttribute('stroke-width', String(Math.min(1, sw * 0.32))); el.setAttribute('stroke-opacity', '.55'); }
            else el.setAttribute('stroke-width', String(sw * 0.75));
          }
          if ((tag === 'circle' || tag === 'ellipse') && lum(frgb) < 0.92 && !el.getAttribute('class') && !el.getAttribute('style')) {
            const r = tag === 'circle' ? parseFloat(el.getAttribute('r')) : Math.min(parseFloat(el.getAttribute('rx')), parseFloat(el.getAttribute('ry')));
            if (r > 3) { const h = el.cloneNode(false); ['id', 'class', 'style', 'stroke', 'stroke-width', 'stroke-opacity', 'opacity'].forEach((k) => h.removeAttribute(k)); h.setAttribute('fill', `url(#${specId()})`); h.setAttribute('stroke', 'none'); el.after(h); }
          }
        } else if (srgb) {
          if (inkLine) { el.setAttribute('stroke', '#4a3a58'); el.setAttribute('stroke-width', String(sw * 0.6)); el.setAttribute('stroke-opacity', '.8'); }
          else el.setAttribute('stroke-width', String(sw * 0.8));
        }
      });
      // 外層 g 上的深紫描邊也換掉（裡面的形狀上面都各自設好了，這裡只是不讓深紫留在圖裡）
      root.querySelectorAll('[stroke]').forEach((n) => { if (GEO.split(',').includes(n.tagName)) return; const c = rgbOf(n.getAttribute('stroke')); if (c && lum(c) < 0.28) n.setAttribute('stroke', '#4a3a58'); });
      let s = new XMLSerializer().serializeToString(root);
      if (styles.length) s = s.replace(/^(<svg[^>]*>)/, `$1${styles.join('')}`);
      return s;
    } catch (e) { return svg; }
  }
  F.ink = ink;
  F.inkNow = inkNow;

  /*
   * ── 大特效的電影層（cinema.js frame）：真實鏡頭的光 ──
   * 中心泛光（flb）、柔光束（fll）、橫向鏡頭光條與兩道淡殘光（flr）、左右的散景光斑（flk）、光粒子（fls）。
   * minor（被拒絕的海浪、新貼紙）只有兩群散景慢慢飄過。class 沿用 film.css 的動態。
   */
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const f1 = (n) => Math.round(n * 10) / 10;
  F.fxLayer = (kind, minor) => {
    seed = 5 + (kind || '').length;
    const W = 400; const H = 800;
    const COL = { gold: ['#ff8aa8', '#ffc070', '#fff4d0'], night: ['#9a7aff', '#ff9ac8', '#ffeacc'], sea: ['#58d8e0', '#a8f4ea', '#f0fffb'], dawn: ['#ffa070', '#ffd890', '#fffbe8'] }[kind] || ['#ff8aa8', '#ffc070', '#fff4d0'];
    const defs = `<defs><radialGradient id="rfBurst"><stop offset="0" stop-color="${COL[2]}" stop-opacity=".95"/><stop offset=".25" stop-color="${COL[1]}" stop-opacity=".55"/><stop offset=".6" stop-color="${COL[0]}" stop-opacity=".18"/><stop offset="1" stop-color="${COL[0]}" stop-opacity="0"/></radialGradient>`
      + `<radialGradient id="rfBok"><stop offset="0" stop-color="${COL[2]}" stop-opacity=".0"/><stop offset=".72" stop-color="${COL[1]}" stop-opacity=".32"/><stop offset=".9" stop-color="${COL[2]}" stop-opacity=".55"/><stop offset="1" stop-color="${COL[2]}" stop-opacity="0"/></radialGradient>`
      + `<radialGradient id="rfBok2"><stop offset="0" stop-color="${COL[0]}" stop-opacity=".35"/><stop offset=".8" stop-color="${COL[0]}" stop-opacity=".22"/><stop offset="1" stop-color="${COL[0]}" stop-opacity="0"/></radialGradient>`
      + `<linearGradient id="rfRay" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${COL[2]}" stop-opacity=".55"/><stop offset="1" stop-color="${COL[2]}" stop-opacity="0"/></linearGradient>`
      + `<linearGradient id="rfStreak" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${COL[1]}" stop-opacity="0"/><stop offset=".35" stop-color="${COL[1]}" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset=".65" stop-color="${COL[1]}" stop-opacity=".5"/><stop offset="1" stop-color="${COL[1]}" stop-opacity="0"/></linearGradient>`
      + `<radialGradient id="rfSpark"><stop offset="0" stop-color="#fffdf2"/><stop offset=".35" stop-color="${COL[2]}" stop-opacity=".8"/><stop offset="1" stop-color="${COL[1]}" stop-opacity="0"/></radialGradient></defs>`;
    const bokeh = (cx, cy, n, spread) => { let o = ''; for (let i = 0; i < n; i += 1) { const r = 10 + rnd() * 26; o += `<circle cx="${f1(cx + (rnd() - 0.5) * spread)}" cy="${f1(cy + (rnd() - 0.5) * spread * 1.6)}" r="${f1(r)}" fill="url(#${rnd() < 0.6 ? 'rfBok' : 'rfBok2'})" opacity="${f1(0.45 + rnd() * 0.55)}"/>`; } return o; };
    if (minor) return `<svg class="film-fx is-minor" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${defs}<g class="flk flkL">${bokeh(60, 200, 7, 120)}</g><g class="flk flkR">${bokeh(330, 620, 7, 120)}</g></svg>`;
    let rays = '';
    for (let i = 0; i < 14; i += 1) {
      const an = (i / 14) * Math.PI * 2 + rnd() * 0.2; const w = 0.03 + rnd() * 0.05; const L = 380 + rnd() * 160;
      const p = [[W / 2, H / 2], [W / 2 + Math.cos(an - w) * L, H / 2 + Math.sin(an - w) * L], [W / 2 + Math.cos(an + w) * L, H / 2 + Math.sin(an + w) * L]];
      rays += `<path d="M${p.map(([a, b]) => `${f1(a)},${f1(b)}`).join('L')}Z" fill="${COL[2]}" opacity="${f1(0.06 + rnd() * 0.1)}"/>`;
    }
    const streak = (dy, h, op) => `<rect x="-40" y="${H / 2 + dy - h / 2}" width="${W + 80}" height="${h}" fill="url(#rfStreak)" opacity="${op}"/>`;
    // 鏡頭的鬼影：沿著對角線幾個淡淡的圓
    let ghosts = ''; [[0.18, 18, 0.25], [0.32, 9, 0.35], [0.66, 26, 0.16], [0.82, 12, 0.3]].forEach(([t, r, op]) => { ghosts += `<circle cx="${f1(W * (1 - t))}" cy="${f1(H * t)}" r="${r}" fill="url(#rfBok2)" opacity="${op}"/>`; });
    let sparks = '';
    for (let i = 0; i < 26; i += 1) {
      const an = rnd() * Math.PI * 2; const dd = 90 + rnd() * 200; const r = 2 + rnd() * 4;
      sparks += `<g class="fls" style="--dx:${Math.round(Math.cos(an) * dd)}px;--dy:${Math.round(Math.sin(an) * dd)}px;animation-delay:calc(var(--cine-ms, 3000ms) * ${(0.3 + rnd() * 0.1).toFixed(2)})"><circle cx="${W / 2}" cy="${H / 2}" r="${f1(r * 2.4)}" fill="url(#rfSpark)"/></g>`;
    }
    return `<svg class="film-fx is-real" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${defs}
<g class="fll">${rays}</g><circle class="flb" cx="${W / 2}" cy="${H / 2}" r="260" fill="url(#rfBurst)"/>
<g class="flr flr2">${streak(26, 3, 0.35)}</g><g class="flr flr1">${streak(-22, 4, 0.45)}</g><g class="flr">${streak(0, 12, 0.9)}${streak(0, 2.4, 1)}</g>
<g class="flk flkL">${bokeh(70, 260, 6, 110)}${bokeh(50, 560, 5, 90)}</g><g class="flk flkR">${bokeh(330, 300, 6, 110)}${bokeh(350, 600, 5, 90)}</g><g class="fm-ghosts">${ghosts}</g>${sparks}</svg>`;
  };
  F.real = true;
})();

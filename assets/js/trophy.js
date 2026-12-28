/*
 * 每月一座獎盃的展示櫃（使用者 2026/12/28 看了說明說「好」）
 * 取代貼紙簿第一頁的月份成就章：同一份數字（rituals.js 的 monthStamp），只換成獎盃，不是另一套。
 * 櫃子三層四格＝業績年度的十二個月（12 月到隔年 11 月）；點一座就拿出來，手指或滑鼠左右拖可以轉。
 * 圖是光線追蹤算好的（tools/real-art/blender/trophy.py → trophy_pack.py）：空的櫃子、三種獎盃的正面、轉一圈 36 格。
 * 牌子上的月份是網頁的字，照 plate.json 每一格牌子的四個角貼上去，跟著一起轉。大張的轉圈圖點了才載。
 */
(() => {
  'use strict';
  const V = (() => { try { return (document.currentScript.src.split('?v=')[1]) || ''; } catch (e) { return ''; } })();
  const DIR = 'assets/img/real/cg/trophy/';
  const src = (n) => `${DIR}${n}${V ? `?v=${V}` : ''}`;
  const KIND = { gold: ['gold', '金盃'], silver: ['silver', '銀盃'], sea: ['bronze', '銅盃'] };
  const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const pad = (n) => String(n).padStart(2, '0');
  const calm = () => document.documentElement.classList.contains('no-motion') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // 業績年度：12 月起算。2027-01 屬於 2026 這一年度
  const yearOf = (ym) => (+ym.slice(5, 7) === 12 ? +ym.slice(0, 4) : +ym.slice(0, 4) - 1);
  const monthsOf = (y) => Array.from({ length: 12 }, (_, i) => (i ? `${y + 1}-${pad(i)}` : `${y}-12`));

  // 櫃子圖裡每一格的底（寬高的比例），從上層左邊開始排；算圖時一起輸出的數字
  const SLOT = { x: [0.1903, 0.3967, 0.6033, 0.8099], y: [0.3481, 0.6315, 0.914], w: 0.2 };

  function cup(kind, cls) {
    const im = h('img', cls); im.alt = ''; im.decoding = 'async'; im.draggable = false; im.src = src(`${kind}.webp`);
    return im;
  }

  /** 展示櫃。list＝有紀錄的月份 [{ym, calls, visits, goal, tier, label}]；cur＝這個月 */
  function cabinet(list, cur) {
    const by = {}; list.forEach((s) => { by[s.ym] = s; });
    const years = [...new Set(list.map((s) => yearOf(s.ym)))].sort();
    let y = yearOf(cur);
    const box = h('div', 'tp-box');
    const head = h('div', 'tp-head');
    const prev = h('button', 'btn tp-year', '上一年度'); prev.type = 'button';
    const next = h('button', 'btn tp-year', '下一年度'); next.type = 'button';
    const title = h('b', 'tp-title');
    head.append(prev, title, next);
    const cab = h('div', 'tp-case');
    const draw = () => {
      cab.textContent = '';
      title.textContent = `${y}/12～${y + 1}/11`;
      prev.style.visibility = years.some((v) => v < y) ? '' : 'hidden';
      next.style.visibility = y < yearOf(cur) ? '' : 'hidden';
      monthsOf(y).forEach((ym, i) => {
        const s = by[ym]; const m = +ym.slice(5, 7); const live = ym === cur;
        const c = h(s ? 'button' : 'div', `tp-slot${s ? ` is-${s.tier}` : ' is-empty'}${live ? ' is-live' : ''}`);
        c.style.left = `${SLOT.x[i % 4] * 100}%`; c.style.top = `${SLOT.y[Math.floor(i / 4)] * 100}%`; c.style.width = `${SLOT.w * 100}%`;
        if (s) {
          const [kind, name] = KIND[s.tier];
          c.type = 'button';
          c.setAttribute('aria-label', `${m} 月${live ? '進行中' : `${name}（${s.label}）`}，拜訪 ${s.visits} 場、電話 ${s.calls} 通`);
          c.append(cup(kind, 'tp-cup'));
          c.onclick = () => show(s, { live });
        }
        c.append(h('span', 'tp-tag', `${m}月`));
        cab.append(c);
      });
    };
    prev.onclick = () => { y -= 1; draw(); };
    next.onclick = () => { y += 1; draw(); };
    draw();
    box.append(head, cab);
    return box;
  }

  // 四個角 → matrix3d：把平的字貼到轉了角度的牌子上
  function warp(w, hh, q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2; const dx2 = x3 - x2; const dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2; const dy2 = y3 - y2; const dy3 = y0 - y1 + y2 - y3;
    const det = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(det) < 1e-6) return '';
    const g = (dx3 * dy2 - dx2 * dy3) / det; const k = (dx1 * dy3 - dx3 * dy1) / det;
    const a = (x1 - x0 + g * x1) / w; const b = (x3 - x0 + k * x3) / hh;
    const d = (y1 - y0 + g * y1) / w; const e = (y3 - y0 + k * y3) / hh;
    return `matrix3d(${[a, d, 0, g / w, b, e, 0, k / hh, 0, 0, 1, 0, x0, y0, 0, 1].map((v) => +v.toFixed(8)).join(',')})`;
  }
  let platesP = null;
  const plates = () => { if (!platesP) platesP = fetch(src('plate.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null); return platesP; };

  /** 可以轉的一座：先放正面那張，轉圈圖到了再接手。回傳 { el, spin, stop } */
  function turner(s) {
    const [kind] = KIND[s.tier]; const N = 36; const COL = 6; const m = +s.ym.slice(5, 7);
    const el = h('div', 'tp-turn'); const still = cup(kind, 'tp-still'); const cv = h('canvas', 'tp-cv');
    const plate = h('div', 'tp-plate'); plate.append(h('b', '', `${NUM[m]}月`), h('i', '', s.label));
    el.append(still, cv, plate);
    let sheet = null; let P = null; let at = 0; let v = 0; let raf = 0; let shown = -1; let drag = null; let goal = null;
    const draw = () => {
      const f = ((Math.round(at) % N) + N) % N;
      if (sheet && f !== shown) {
        const w = sheet.naturalWidth / COL; const hh = sheet.naturalHeight / (N / COL);
        if (cv.width !== w) { cv.width = w; cv.height = hh; }
        const c = cv.getContext('2d'); c.clearRect(0, 0, w, hh);
        c.drawImage(sheet, (f % COL) * w, Math.floor(f / COL) * hh, w, hh, 0, 0, w, hh);
        el.classList.add('is-on');
      }
      const q = P && P[sheet ? f : 0]; const W = el.clientWidth; const H = el.clientHeight;
      if (q && W) {
        const a = (f / N) * 2 * Math.PI; const face = Math.cos(a);
        plate.style.opacity = face > 0.2 ? Math.min(1, (face - 0.2) * 4) : 0;
        plate.style.transform = warp(248, 52, q.map(([x, y]) => [x * W, y * H]));
      }
      shown = f;
    };
    const step = () => {
      raf = 0;
      if (!el.isConnected) return;
      if (drag) return;
      if (goal !== null) { const d = goal - at; at += d * 0.045 + Math.sign(d) * 0.05; if (Math.abs(goal - at) < 0.3) { at = goal; goal = null; } draw(); if (goal !== null) raf = requestAnimationFrame(step); return; }
      if (Math.abs(v) < 0.03) return;
      at += v; v *= 0.955; draw(); raf = requestAnimationFrame(step);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(step); };
    el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, at, t: performance.now(), px: e.clientX }; goal = null; v = 0; try { el.setPointerCapture(e.pointerId); } catch (x) { /* 舊瀏覽器 */ } });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const per = el.clientWidth / 20;   // 拖過整個寬度大約轉大半圈
      at = drag.at + (e.clientX - drag.x) / per;
      const now = performance.now(); if (now > drag.t) { v = Math.max(-1.6, Math.min(1.6, ((e.clientX - drag.px) / per) * (16 / (now - drag.t)))); } drag.px = e.clientX; drag.t = now;
      draw();
    });
    const up = () => { if (!drag) return; if (performance.now() - drag.t > 90) v = 0; drag = null; go(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.tabIndex = 0; el.setAttribute('role', 'img'); el.setAttribute('aria-label', `${m} 月獎盃，左右拖可以轉`);
    el.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); goal = null; at = Math.round(at) + d; draw(); });
    plates().then((p) => { P = p; draw(); });
    const im = new Image(); im.decoding = 'async'; im.src = src(`${kind}-turn.webp`);
    im.decode().then(() => { sheet = im; shown = -1; draw(); if (!calm() && !drag) { goal = N; go(); } }).catch(() => { /* 載不到就看正面那張 */ });
    requestAnimationFrame(draw);
    return { el, at: (n) => { goal = null; v = 0; at = n; draw(); } };
  }

  /** 拿出來看 */
  function show(s, opt) {
    const o = opt || {}; const m = +s.ym.slice(5, 7);
    const old = document.querySelector('.tp-show'); if (old) old.remove();
    const back = document.activeElement;
    const w = h('div', 'tp-show'); w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', `${m} 月獎盃`);
    const t = turner(s); const x = h('button', 'btn btn-primary tp-x', '放回櫃子'); x.type = 'button';
    const cap = h('div', 'tp-cap');
    cap.append(h('b', '', `${s.ym.slice(0, 4)} 年 ${m} 月・${o.live ? '進行中' : s.label}`), h('span', '', `拜訪 ${s.visits} 場（目標 ${s.goal} 場）・電話 ${s.calls} 通`));
    if (o.live) cap.append(h('span', 'tp-live', s.tier === 'gold' ? '已經是金盃了' : `再 ${Math.max(1, (s.tier === 'sea' ? Math.ceil((s.goal * 2) / 3) : s.goal) - s.visits)} 場換${s.tier === 'sea' ? '銀盃' : '金盃'}`));
    w.append(t.el, cap, x);
    const close = () => { document.removeEventListener('keydown', key, true); w.classList.add('is-out'); setTimeout(() => w.remove(), calm() ? 0 : 240); if (back && back.focus) try { back.focus({ preventScroll: true }); } catch (e) { /* 舊瀏覽器 */ } };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    x.onclick = close; w.addEventListener('click', (e) => { if (e.target === w) close(); });
    document.addEventListener('keydown', key, true);
    document.body.append(w);
    try { x.focus({ preventScroll: true }); } catch (e) { /* 舊瀏覽器 */ }
    return t;
  }

  window.Trophy = { cabinet, show, turner, yearOf };
})();

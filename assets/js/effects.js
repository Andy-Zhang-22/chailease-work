/*
 * 特效（版本 576；使用者 2026/12/19「還有什麼東西能美化系統」「或特效」「看起來很酷的東西」，五項「都做」）。
 *
 *   1. 約到拜訪：灑彩帶、蓋「約到了！」，本週星星跳一下；剛好補滿這週目標就放煙火。
 *   2. 打完一通：蓋一個「第 N 通」的章滑走，三格海報「今天已打」跳一下。
 *   3. 頁首天色跟著時間走（早上晴天、中午藍天、下午夕陽、傍晚粉紫晚霞；都是亮的，不用黑），
 *      頁首那顆太陽隨今天打的通數往上升（SUN_FULL 通到頂）。
 *   4. 連續紀錄：連續幾個上班日都打到 STREAK_MIN 通以上，第一格右上角出現小火焰和天數。
 *      系統裡沒有「每天目標通數」這個設定，所以先用這兩個固定的數字；今天還沒打到不算斷，放假日跳過。
 *   5. 小動態（棕櫚樹搖、海浪動、按鈕按下去彈一下）在 app.css；這裡不管。
 *
 * 全部只是畫面：不寫任何資料、不改狀態、不擋點擊（蓋在上面的東西都 pointer-events: none，
 * 也不延後任何按鈕）。系統設定「減少動態效果」的裝置不放彩帶煙火，章與數字照常但不動。
 * 圖都是自己畫的（火焰、太陽、彩帶色塊），沒有用任何遊戲的標誌、字樣、人物。
 */
(function () {
  const STREAK_MIN = 10;   // 一天打到幾通算「有打」
  const SUN_FULL = 20;     // 打到幾通太陽升到最高
  const INK = '#2b1457';
  const COLORS = ['#ff5c98', '#ffd978', '#22bdb6', '#7a45d6', '#ff8a3c', '#ffffff'];
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const prevDay = (s) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); d.setDate(d.getDate() - 1); return iso(d); };
  const workday = (s) => {
    const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay();
    return window.Holidays ? window.Holidays.isWorkday(s) : (d !== 0 && d !== 6);
  };

  // 幾點是什麼天色
  function skyOf(date) {
    const h = date.getHours() + date.getMinutes() / 60;
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 15) return 'noon';
    if (h >= 15 && h < 17.5) return 'sunset';
    return 'dusk';
  }
  // 連續幾個上班日打到 STREAK_MIN 通（今天還沒到不算斷；放假日跳過，放假日有打到也算一天）
  function streakOf(calls, today) {
    let n = 0; let d = today;
    if ((calls[d] || 0) >= STREAK_MIN) n += 1;
    for (let i = 0; i < 120; i += 1) {
      d = prevDay(d);
      const c = calls[d] || 0;
      if (c >= STREAK_MIN) n += 1;
      else if (workday(d)) break;
    }
    return n;
  }

  const FLAME = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 28" aria-hidden="true" focusable="false"><path d="M12,2 C13,8 20,10 20,18 A8,8 0 0 1 4,18 C4,14 6,12 7,9 C9,11 10,12 10,14 C12,11 12,6 12,2Z" fill="#ff8a3c" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M12,14 C13,17 16,18 16,21 A4,4 0 0 1 8,21 C8,19 10,18 12,14Z" fill="#ffd978"/></svg>`;

  let pending = { bump: false, star: false };
  let last = { calls: 0, week: 0, goalWeek: 5, today: '' };

  // 每次三格海報重畫完叫一次：天色、太陽、火焰、剛才欠的跳一下
  function refresh(s) {
    const root = document.documentElement;
    const now = new Date();
    const today = (s && s.today) || iso(now);
    const calls = (s && s.calls) || {};
    const n = calls[today] || 0;
    last = { calls: n, week: (s && s.week) || 0, goalWeek: (s && s.goalWeek) || 5, today };
    root.dataset.sky = skyOf(now);
    root.style.setProperty('--sun', String(Math.max(0, Math.min(1, n / SUN_FULL))));
    const streak = streakOf(calls, today);
    root.dataset.streak = String(streak);
    const a = document.querySelector('#hudBar .hud-a');
    if (a) {
      const old = a.querySelector('.fx-streak'); if (old) old.remove();
      if (streak >= 2) {
        const b = document.createElement('span');
        b.className = 'fx-streak';
        b.title = `連續 ${streak} 個上班日打到 ${STREAK_MIN} 通以上`;
        b.innerHTML = FLAME;   // 自己寫死的向量圖字串，沒有外來的內容
        const t = document.createElement('b'); t.textContent = String(streak);
        const u = document.createElement('i'); u.textContent = '天';
        b.append(t, u);
        a.append(b);
      }
      if (pending.bump) { const x = a.querySelector('.hud-sub > span:last-child'); if (x) x.classList.add('fx-bump'); }
    }
    if (pending.star) { const st = document.querySelector('#hudBar .hud-c .hud-stars, #hudBar .hud-c .hud-time'); if (st) st.classList.add('fx-bump'); }
    pending = { bump: false, star: false };
    if (waiting) { waiting.fresh = true; flush(); }
  }

  // 蓋章：畫面中間蓋一下就滑走，不擋點擊
  function stamp(text, kind) {
    const d = document.createElement('div');
    d.className = `fx-stamp${kind ? ` is-${kind}` : ''}`;
    d.setAttribute('aria-hidden', 'true');
    const s = document.createElement('span'); s.textContent = text;
    d.append(s);
    document.body.append(d);
    setTimeout(() => d.remove(), calm() ? 1200 : 1500);
  }

  // 彩帶與煙火：一張蓋滿畫面的畫布，放完自己拿掉
  function party(big) {
    if (calm() || !document.body) return;
    const cv = document.createElement('canvas');
    cv.className = 'fx-canvas';
    cv.setAttribute('aria-hidden', 'true');
    const W = window.innerWidth; const H = window.innerHeight; const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    document.body.append(cv);
    const g = cv.getContext('2d');
    if (!g) { cv.remove(); return; }
    g.scale(dpr, dpr);
    const P = [];
    const rnd = (a, b) => a + Math.random() * (b - a);
    // 彩帶：從上面兩個角落往中間噴
    const N = Math.min(160, Math.round(W / 6) + 60);
    for (let i = 0; i < N; i += 1) {
      const left = i % 2 === 0;
      P.push({ x: left ? -10 : W + 10, y: rnd(H * 0.05, H * 0.35), vx: (left ? 1 : -1) * rnd(2, W / 55 + 5), vy: rnd(-9, -1), w: rnd(6, 11), h: rnd(10, 18), r: rnd(0, 6.28), vr: rnd(-0.3, 0.3), c: COLORS[i % COLORS.length], t: 0, life: rnd(110, 170), kind: 'tape', delay: 0 });
    }
    // 煙火：幾朵從中間炸開
    if (big) {
      for (let k = 0; k < 6; k += 1) {
        const cx = rnd(W * 0.15, W * 0.85); const cy = rnd(H * 0.12, H * 0.5); const c = COLORS[k % 5]; const delay = k * 16;
        for (let i = 0; i < 46; i += 1) {
          const a = (i / 46) * 6.283; const sp = rnd(2.5, 6.5);
          P.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, w: 4, h: 4, r: 0, vr: 0, c: i % 4 === 0 ? '#ffffff' : c, t: 0, life: rnd(50, 80), kind: 'spark', delay });
        }
      }
    }
    let frame = 0; const MAX = big ? 260 : 190;
    const step = () => {
      frame += 1;
      g.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of P) {
        if (frame < p.delay) { alive += 1; continue; }
        p.t += 1;
        if (p.t > p.life) continue;
        alive += 1;
        if (p.kind === 'tape') { p.vy += 0.22; p.vx *= 0.985; } else { p.vy += 0.05; p.vx *= 0.96; p.vy *= 0.96; }
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) / 25));
        g.fillStyle = p.c;
        if (p.kind === 'tape') {
          g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.t / 6 + p.r));
          g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          g.lineWidth = 1.5; g.strokeStyle = INK; g.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
          g.restore();
        } else { g.beginPath(); g.arc(p.x, p.y, 3, 0, 6.283); g.fill(); }
      }
      if (alive && frame < MAX) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }

  /*
   * app.js 在紀錄存好之後叫：fire('call', { meeting, note }) ／ fire('visit')。
   * 這時畫面還沒重畫；等三格海報重畫完（refresh）拿到新的通數、場數再放。
   * 萬一那次沒有重畫（例如人在別的分頁），0.3 秒後用「上一次的數字加一」照放。
   */
  let waiting = null;
  function fire(type, d) {
    const o = d || {};
    if (type === 'call' && o.note) return;        // 備註不算一通，不蓋章
    pending.bump = type === 'call';
    const meeting = type === 'visit' || !!o.meeting;
    if (meeting) pending.star = true;
    // 吉祥物跟著跳一下（版本 579）
    const mc = document.querySelector('#mascot');
    if (mc) { mc.classList.remove('is-hop'); void mc.offsetWidth; mc.classList.add('is-hop'); setTimeout(() => mc.classList.remove('is-hop'), 900); }
    waiting = { meeting, week: last.week, calls: last.calls, fresh: false };
    setTimeout(flush, 300);
  }
  function flush() {
    const w = waiting;
    if (!w) return;
    waiting = null;
    if (w.meeting) {
      // 這一場讓這週剛好補滿目標才放煙火（約在別週的場數不會變，就只灑彩帶）
      const hit = w.fresh ? (last.week > w.week && last.week === last.goalWeek) : false;
      stamp(hit ? '本週達標！' : '約到了！', 'visit');
      party(hit);
    } else stamp(`第 ${w.fresh ? Math.max(last.calls, 1) : w.calls + 1} 通`, 'call');
  }

  window.Effects = { refresh, fire, skyOf, streakOf, STREAK_MIN, SUN_FULL, party, stamp };
})();

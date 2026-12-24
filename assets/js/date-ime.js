/*
 * 日期框開著注音也打得進數字（版本 542）。
 *
 * 使用者 2026/12/10：「數字還是打不了」（截圖是下次聯絡日的日期框）；按 Shift 切英文就可以。
 * 原因：電腦開著注音時，數字鍵送進來的是「ㄅ、ㄉ、ˇ…」，瀏覽器內建的日期框只收半形數字，直接丟掉。
 * 日期框不能用程式「打字」，所以這裡自己接手：看到「數字鍵位、但送來的不是數字」就擋下來，
 * 照瀏覽器原本的規則（年打滿 4 碼跳月、月打 2 碼或 2～9 跳日、日打 2 碼或 4～9 結束）算出日期，直接設值，
 * 再送 input、change，跟真的打字一樣讓旁邊的星期提示、假日順延、草稿跟著動。
 * 開英文時瀏覽器自己處理，這裡只跟著記「現在在年、月、日哪一格」。
 * 格子順序照瀏覽器語系（臺灣是 年/月/日；英文是 月/日/年），用 Intl 問出來。
 */
(function (global) {
  'use strict';

  const pad = (n, w) => String(n).padStart(w, '0');
  const YMD = ['year', 'month', 'day'];
  // 瀏覽器日期框的格子順序與樣子（例如 [年,月,日]、「2026/12/10」）
  let fmtCache = null;
  function layout() {
    if (fmtCache) return fmtCache;
    let order = YMD, sample = ['2026', '/', '12', '/', '10'];
    try {
      const parts = new Intl.DateTimeFormat(global.navigator && global.navigator.language, { year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(new Date(2026, 11, 10));
      const o = parts.filter((p) => YMD.includes(p.type)).map((p) => p.type);
      if (o.length === 3) { order = o; sample = parts.map((p) => p.value); }
    } catch (_) { /* 舊瀏覽器照年月日 */ }
    fmtCache = { order, sample };
    return fmtCache;
  }
  const daysIn = (y, m) => new Date(Date.UTC(y || 2000, m, 0)).getUTCDate();

  /**
   * 在某一格打一個數字。st＝{ seg: 第幾格（0 起算）, buf: 這格已打的字 }；iso＝框裡現在的日期（空的用 today）；
   * order＝格子順序（預設年月日）。回傳新的 iso；st 會被改成下一步的狀態。
   */
  function typeDigit(st, iso, d, today, order) {
    const field = (order || YMD)[st.seg];
    const m0 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '') || /^(\d{4})-(\d{2})-(\d{2})$/.exec(today || '');
    let y = Number(m0[1]), mo = Number(m0[2]), da = Number(m0[3]);
    st.buf = (st.buf || '') + d;
    const n = Number(st.buf);
    let done = false;
    if (field === 'year') {
      y = Math.max(1, n);
      done = st.buf.length >= 4;
    } else if (field === 'month') {
      done = st.buf.length >= 2 || n > 1;
      mo = Math.min(12, Math.max(1, n));
    } else {
      done = st.buf.length >= 2 || n > 3;
      da = Math.max(1, n);
    }
    da = Math.min(da, daysIn(y, mo));
    if (done) { st.buf = ''; if (st.seg < 2) st.seg += 1; }
    return `${pad(y, 4)}-${pad(mo, 2)}-${pad(da, 2)}`;
  }

  /*
   * 版本 628（使用者 2026/12/24，截圖是「老闆幾點會在？」的時間框：「這種要填入數字的欄位，我不想一直切換輸入法」）：
   * 時間框（type="time"）、日期時間框（datetime-local）跟日期框同一個毛病，一樣自己接手。
   * 時間框的格子照瀏覽器語系：臺灣是「上午/下午、時、分」，24 小時制的語系只有「時、分」。
   * 12 小時制打「時」的時候順便猜上午下午，不用再去按那一格：
   *   打 7～11 → 上午；12、1～6 → 下午（上班時間）；前面補 0（07、00）就照字面算上午。
   *   130＝下午 1 點半（跟瀏覽器原本一樣，1 後面接 3～9 算分）；連著打四碼 1530、2000 照 24 小時算。
   */
  let timeCache = null;
  function timeLayout() {
    if (timeCache) return timeCache;
    let order = ['hour', 'minute'], sample = ['09', ':', '30'], fields = [true, false, true];
    try {
      const parts = new Intl.DateTimeFormat(global.navigator && global.navigator.language, { hour: '2-digit', minute: '2-digit' })
        .formatToParts(new Date(2026, 11, 10, 9, 30));
      const keep = parts.filter((p) => ['dayPeriod', 'hour', 'minute'].includes(p.type));
      if (keep.some((p) => p.type === 'hour') && keep.some((p) => p.type === 'minute')) {
        order = keep.map((p) => p.type); sample = []; fields = [];
        parts.forEach((p, i) => {
          const isField = p.type !== 'literal';
          // 瀏覽器的框在「上午」跟「時」中間有空一格，Intl 給的字沒有
          if (isField && i && parts[i - 1].type !== 'literal') { sample.push(' '); fields.push(false); }
          sample.push(p.value); fields.push(isField);
        });
      }
    } catch (_) { /* 舊瀏覽器照 24 小時 */ }
    timeCache = { order, sample, fields, h12: order.includes('dayPeriod') };
    return timeCache;
  }
  const guessHour = (n) => (n === 12 ? 12 : n >= 1 && n <= 6 ? n + 12 : n);

  /**
   * 在時間框的某一格打一個數字。st＝{ seg, buf }；hhmm＝框裡現在的時間（'HH:MM'，空的也行）；
   * order＝格子順序（例如 ['dayPeriod','hour','minute']）；h12＝是不是 12 小時制。回傳新的 'HH:MM'。
   */
  function typeTimeDigit(st, hhmm, d, order, h12) {
    order = order || ['hour', 'minute'];
    // 停在「上午/下午」那格打數字：當成要打「時」
    if (order[st.seg] === 'dayPeriod') { st.seg = order.indexOf('hour'); st.buf = ''; }
    const m0 = /^(\d{2}):(\d{2})/.exec(hhmm || '');
    let h = m0 ? Number(m0[1]) : null, mi = m0 ? Number(m0[2]) : null;
    const onHour = order[st.seg] === 'hour';
    // raw＝從「時」那格開始連著打的字，用來分「130＝1 點半」跟「1530＝15 點半」
    if (onHour && !st.buf) st.raw = '';
    if (st.raw != null) st.raw += d;
    // 12 小時制：打了 1 再打 3～9，不是十幾點——是 1 點，後面那個字算「分」
    if (h12 && onHour && st.buf === '1' && Number(d) >= 3) {
      st.buf = ''; st.seg = order.indexOf('minute');
      const keep = st.raw;
      const out = typeTimeDigit(st, `${pad(guessHour(1), 2)}:${pad(mi == null ? 0 : mi, 2)}`, d, order, h12);
      st.raw = keep;
      return out;
    }
    st.buf = (st.buf || '') + d;
    const n = Number(st.buf);
    let done = false;
    if (onHour) {
      if (st.buf.length >= 2) {
        done = true;
        if (!h12) h = Math.min(23, n);
        else if (st.buf[0] === '0') h = n;
        else h = guessHour(Math.min(12, n));
      } else if (h12) {
        done = n >= 2;
        if (n >= 1) h = guessHour(n);       // 只打了 0：等下一個字，先不動
        else if (h == null) h = 0;
      } else {
        done = n > 2;
        h = n;
      }
      if (mi == null) mi = 0;
    } else {
      done = st.buf.length >= 2 || n > 5;
      mi = Math.min(59, n);
      if (h == null) h = 9;
      // 連著打了四個字而且是 13～23 開頭（1530、2000）：照 24 小時重算
      if (h12 && st.raw && st.raw.length === 4 && /^(1[3-9]|2[0-3])[0-5]\d$/.test(st.raw)) {
        h = Number(st.raw.slice(0, 2)); mi = Number(st.raw.slice(2)); done = true;
      }
      if (st.raw && st.raw.length >= 4) st.raw = null;
    }
    // 打完往下一格；下一格是「上午/下午」（英文語系排最後）就留在原地
    if (done) { st.buf = ''; if (st.seg < order.length - 1 && order[st.seg + 1] !== 'dayPeriod') st.seg += 1; }
    return `${pad(h, 2)}:${pad(mi, 2)}`;
  }

  const IME_DIGIT = /^(?:Digit|Numpad)(\d)$/;

  // 點在框的哪一格：用框的字型量範例字（「2026/12/10」「上午 09:30」）各段的寬度
  let canvas = null;
  function segFromClick(input, x, sample, fields) {
    const last = fields.filter(Boolean).length - 1;
    try {
      const cs = global.getComputedStyle(input);
      canvas = canvas || global.document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const w = (s) => ctx.measureText(s).width;
      let pos = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
      let seg = -1;
      for (let i = 0; i < sample.length; i++) {
        const width = w(sample[i]);
        if (fields[i]) { seg += 1; if (x < pos + width) return Math.min(seg, last); }
        else if (x < pos + width / 2) return Math.max(0, Math.min(seg, last));
        pos += width;
      }
      return last;
    } catch (_) { return 0; }
  }

  const states = new WeakMap();
  const stOf = (t) => { let s = states.get(t); if (!s) { s = { seg: 0, buf: '' }; states.set(t, s); } return s; };
  const KINDS = ['date', 'time', 'datetime-local'];
  const kindOf = (t) => (t && t.tagName === 'INPUT' && KINDS.includes(t.type) ? t.type : '');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`; };
  // 這種框有哪幾格、範例字長怎樣
  function shape(kind) {
    const D = layout(), T = timeLayout();
    const dFields = D.sample.map((p) => /\d/.test(p));
    if (kind === 'date') return { order: D.order, sample: D.sample, fields: dFields };
    if (kind === 'time') return { order: T.order, sample: T.sample, fields: T.fields };
    return { order: [...D.order, ...T.order], sample: [...D.sample, ' ', ...T.sample], fields: [...dFields, false, ...T.fields] };
  }

  /** 在框的目前那一格打一個數字，回傳新的值（kind＝date／time／datetime-local）。st.seg 是整個框的第幾格。 */
  function typeInto(kind, st, value, d, today) {
    const D = layout(), T = timeLayout();
    if (kind === 'date') return typeDigit(st, value, d, today, D.order);
    if (kind === 'time') return typeTimeDigit(st, value, d, T.order, T.h12);
    const m0 = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(value || '');
    let iso = m0 ? m0[1] : today, hm = m0 ? m0[2] : '';
    if (st.seg < 3) {
      const sub = { seg: st.seg, buf: st.buf };
      const wasLast = sub.seg === 2;
      iso = typeDigit(sub, iso, d, today, D.order);
      st.buf = sub.buf; st.seg = sub.seg;
      // 日期最後一格打完：跳到「時」（上午/下午那格用猜的，不用停）
      if (wasLast && sub.buf === '') st.seg = 3 + T.order.indexOf('hour');
      if (!hm) hm = '09:00';
    } else {
      const sub = { seg: st.seg - 3, buf: st.buf, raw: st.raw };
      hm = typeTimeDigit(sub, hm, d, T.order, T.h12);
      st.buf = sub.buf; st.seg = sub.seg + 3; st.raw = sub.raw;
    }
    return `${iso}T${hm}`;
  }

  if (global.document && typeof global.document.addEventListener === 'function') {
    const doc = global.document;
    // 用鍵盤（Tab）進框從第一格開始；用滑鼠點進來的，mousedown 已經記了點在哪一格（它比 focusin 先到），不要蓋掉
    doc.addEventListener('focusin', (e) => {
      if (!kindOf(e.target)) return;
      const s = stOf(e.target);
      // 程式設值的時候，有些版本的瀏覽器會重排框裡的格子、再對焦一次（focusin 又來一次）：那不是使用者重新進框，接著原本那一格打
      if (s.setting || (e.relatedTarget === e.target && Date.now() - (s.typedAt || 0) < 1500)) return;
      if (!e.relatedTarget && Date.now() - (s.typedAt || 0) < 1500) return;
      if (Date.now() - (s.clickAt || 0) > 500) { s.seg = 0; s.buf = ''; s.raw = null; }
    }, true);
    doc.addEventListener('mousedown', (e) => {
      const kind = kindOf(e.target);
      if (!kind) return;
      const s = stOf(e.target), sh = shape(kind);
      s.seg = segFromClick(e.target, e.offsetX, sh.sample, sh.fields); s.buf = ''; s.raw = null; s.clickAt = Date.now();
    }, true);
    doc.addEventListener('keydown', (e) => {
      const t = e.target;
      const kind = kindOf(t);
      if (!kind || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = stOf(t);
      const last = shape(kind).order.length - 1;
      if (e.key === 'ArrowRight' || e.key === '/' || e.key === '-' || e.key === ':' || (e.key === 'Tab' && !e.shiftKey && s.seg < last)) { s.seg = Math.min(last, s.seg + 1); s.buf = ''; s.raw = null; return; }
      if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey && s.seg > 0)) { s.seg = Math.max(0, s.seg - 1); s.buf = ''; s.raw = null; return; }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { s.buf = ''; s.raw = null; return; }
      const m = IME_DIGIT.exec(e.code || '');
      if (!m) return;
      s.typedAt = Date.now();
      if (/^\d$/.test(e.key)) {   // 英文輸入：瀏覽器自己打，這裡只跟著算在哪一格
        typeInto(kind, s, t.value, m[1], todayISO());
        return;
      }
      if (e.shiftKey) return;   // Shift＋數字鍵是符號，不是數字
      e.preventDefault();
      const next = typeInto(kind, s, t.value, m[1], todayISO());
      if (kind === 'date' && t.max && next > t.max) return;
      if (next === t.value) return;
      s.setting = true;
      try { t.value = next; } finally { s.setting = false; }
      t.dispatchEvent(new Event('input', { bubbles: true }));
      t.dispatchEvent(new Event('change', { bubbles: true }));
    }, true);
  }

  global.DateIme = { typeDigit, typeTimeDigit, guessHour };
})(window);

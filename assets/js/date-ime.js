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

  const IME_DIGIT = /^(?:Digit|Numpad)(\d)$/;

  // 點在框的哪一格：用框的字型量「2026/12/10」各段的寬度
  let canvas = null;
  function segFromClick(input, x) {
    try {
      const cs = global.getComputedStyle(input);
      canvas = canvas || global.document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const w = (s) => ctx.measureText(s).width;
      let pos = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
      let seg = 0;
      for (const part of layout().sample) {
        const isField = /\d/.test(part);
        if (!isField) { if (x < pos + w(part) / 2) return seg; seg += 1; }
        pos += w(part);
        if (seg > 2) return 2;
      }
      return Math.min(seg, 2);
    } catch (_) { return 0; }
  }

  const states = new WeakMap();
  const stOf = (t) => { let s = states.get(t); if (!s) { s = { seg: 0, buf: '' }; states.set(t, s); } return s; };
  const isDate = (t) => !!(t && t.tagName === 'INPUT' && t.type === 'date');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`; };

  if (global.document && typeof global.document.addEventListener === 'function') {
    const doc = global.document;
    // 用鍵盤（Tab）進框從第一格開始；用滑鼠點進來的，mousedown 已經記了點在哪一格（它比 focusin 先到），不要蓋掉
    doc.addEventListener('focusin', (e) => {
      if (!isDate(e.target)) return;
      const s = stOf(e.target);
      if (Date.now() - (s.clickAt || 0) > 500) { s.seg = 0; s.buf = ''; }
    }, true);
    doc.addEventListener('mousedown', (e) => {
      if (!isDate(e.target)) return;
      const s = stOf(e.target);
      s.seg = segFromClick(e.target, e.offsetX); s.buf = ''; s.clickAt = Date.now();
    }, true);
    doc.addEventListener('keydown', (e) => {
      const t = e.target;
      if (!isDate(t) || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = stOf(t);
      if (e.key === 'ArrowRight' || e.key === '/' || e.key === '-' || (e.key === 'Tab' && !e.shiftKey && s.seg < 2)) { s.seg = Math.min(2, s.seg + 1); s.buf = ''; return; }
      if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey && s.seg > 0)) { s.seg = Math.max(0, s.seg - 1); s.buf = ''; return; }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { s.buf = ''; return; }
      const m = IME_DIGIT.exec(e.code || '');
      if (!m) return;
      if (/^\d$/.test(e.key)) {   // 英文輸入：瀏覽器自己打，這裡只跟著算在哪一格
        typeDigit(s, t.value, m[1], todayISO(), layout().order);
        return;
      }
      if (e.shiftKey) return;   // Shift＋數字鍵是符號，不是數字
      e.preventDefault();
      const next = typeDigit(s, t.value, m[1], todayISO(), layout().order);
      if (t.max && next > t.max) return;
      if (next === t.value) return;
      t.value = next;
      t.dispatchEvent(new Event('input', { bubbles: true }));
      t.dispatchEvent(new Event('change', { bubbles: true }));
    }, true);
  }

  global.DateIme = { typeDigit };
})(window);

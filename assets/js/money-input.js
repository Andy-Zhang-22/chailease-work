/*
 * 金額輸入框：打的時候就加千分位逗號（50000 → 50,000），讀的時候把逗號拿掉當數字。
 *
 * 使用者 2026/12/08 把全系統的金額改成仟元，數字動輒五、六位數，框裡一長串 0 看不出是幾萬幾仟。
 * 用法：框加 class `money-input`（type="text"、inputmode="numeric"，手機跳數字鍵盤），
 * 讀值一律用 MoneyInput.num(框)，設值用 MoneyInput.fmt(數字)。
 *
 * 整頁只掛一個 input 監聽（document 的捕獲階段），所以各分頁自己的 oninput 執行時框裡已經是排好的字。
 * 游標位置：記住游標左邊有幾個數字，重排後放回同樣幾個數字的後面，打到中間不會被彈到最後。
 */
(function (global) {
  'use strict';

  /*
   * 版本 541（使用者 12/10「系統沒辦法打數字鍵」）：中文輸入法開著打數字會被吃掉。
   * - 全形數字（０１２…，注音輸入法全形模式）JS 的 \d 認不得，以前直接被當成雜字刪掉；先轉成半形。
   * - 注音鍵盤沒切英文時，數字鍵打出來是注音符號（1＝ㄅ、2＝ㄉ、3＝ˇ…）：照鍵位換回數字。
   */
  const IME_KEYS = { 'ㄅ': '1', 'ㄉ': '2', 'ˇ': '3', 'ˋ': '4', 'ㄓ': '5', 'ˊ': '6', '˙': '7', 'ㄚ': '8', 'ㄞ': '9', 'ㄢ': '0' };
  const toAscii = (s) => String(s == null ? '' : s)
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFF10 + 48))
    .replace(/[ㄅㄉˇˋㄓˊ˙ㄚㄞㄢ]/g, (c) => IME_KEYS[c]);
  /*
   * 小數點以後不要（版本 611）：從 Excel 貼上「30,000.00」以前會變成 3,000,000（小數點被當雜字拿掉、兩個 0 留下來），
   * 「12.5」變 125。金額欄都是整數仟元，小數點（半形、全形）後面的直接丟掉。
   */
  const digits = (s) => toAscii(s).replace(/[.．][\d\s]*$/, '').replace(/[^\d]/g, '');
  const fmt = (v) => {
    const d = digits(v === 0 ? '0' : v).replace(/^0+(?=\d)/, '');
    return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '';
  };
  const num = (input) => {
    const d = digits(input && typeof input === 'object' ? input.value : input);
    return d ? Number(d) : 0;
  };

  // 退格剛好刪到逗號：數字沒少，重排又把逗號補回來，看起來像按了沒反應。這時改刪逗號左邊那個數字。
  function eatDigitBeforeComma(input, prev) {
    let caret = null;
    try { caret = input.selectionStart; } catch (_) { return; }
    if (caret == null || digits(input.value) !== digits(prev)) return;
    const v = input.value;
    let i = caret - 1;
    while (i >= 0 && !/\d/.test(v[i])) i--;
    if (i < 0) return;
    input.value = v.slice(0, i) + v.slice(i + 1);
    try { input.setSelectionRange(i, i); } catch (_) { /* 有些框不支援 */ }
  }

  function reformat(input) {
    const old = input.value;
    const next = fmt(old);
    if (next === old) return;
    let caret = null;
    try { caret = input.selectionStart; } catch (_) { caret = null; }
    const left = caret == null ? null : digits(old.slice(0, caret)).replace(/^0+(?=\d)/, '').length;
    input.value = next;
    if (left == null || global.document.activeElement !== input) return;
    let pos = 0, seen = 0;
    while (pos < next.length && seen < left) { if (/\d/.test(next[pos])) seen++; pos++; }
    try { input.setSelectionRange(pos, pos); } catch (_) { /* 有些框不支援 */ }
  }

  /*
   * 版本 628（使用者 2026/12/24「這種要填入數字的欄位，我不想一直切換輸入法」）：不是金額的數字框也一樣處理。
   * - class `num-input`：只收數字、不加逗號（一天幾家、目標場數、期數）；加 `data-dec="1"` 可以打小數點（Spread）。
   * - 電話框（type="tel"）與分機（class `phone-ext`）：只把注音鍵位、全形數字換回半形，其他字（-、#、轉）照留。
   * 這兩種框上面常掛「改完就存、整塊重畫」的 onchange，所以送出組字的那一下失焦不讓它傳出去，等真的離開框再補一次 change。
   */
  const DOT_KEYS = { 'ㄡ': '.', '。': '.', '．': '.' };
  const kindOf = (t) => {
    if (!t || !t.classList || t.tagName !== 'INPUT') return '';
    if (t.classList.contains('money-input')) return 'money';
    if (t.classList.contains('num-input')) return 'num';
    if (t.type === 'tel' || t.classList.contains('phone-ext')) return 'tel';
    return '';
  };
  const cleanNum = (v, dec) => {
    let s = toAscii(v);
    if (!dec) return s.replace(/[^\d]/g, '');
    s = s.replace(/[ㄡ。．]/g, (c) => DOT_KEYS[c]).replace(/[^\d.]/g, '');
    const i = s.indexOf('.');
    return i < 0 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '');
  };
  const cleanOf = (t, v) => (kindOf(t) === 'num' ? cleanNum(v, !!(t.dataset && t.dataset.dec)) : toAscii(v));
  // 不是金額的框：換回數字，游標留在原本的字數後面
  function tidy(input) {
    const old = input.value;
    const next = cleanOf(input, old);
    if (next === old) return;
    let caret = null;
    try { caret = input.selectionStart; } catch (_) { caret = null; }
    const pos = caret == null ? null : cleanOf(input, old.slice(0, caret)).length;
    input.value = next;
    if (pos == null || global.document.activeElement !== input) return;
    try { input.setSelectionRange(pos, pos); } catch (_) { /* 有些框不支援 */ }
  }
  const isMoney = (t) => kindOf(t) === 'money';
  const isPlain = (t) => { const k = kindOf(t); return k === 'num' || k === 'tel'; };

  if (global.document && typeof global.document.addEventListener === 'function') {
    global.document.addEventListener('input', (e) => {
      const t = e.target;
      if (isPlain(t)) { if (!(e.isComposing || e.inputType === 'insertCompositionText')) tidy(t); return; }
      if (!isMoney(t)) return;
      // 輸入法組字中（底下有底線那段）不能動框裡的字：一改就把組字打斷，數字整個消失。等組字結束再排。
      if (e.isComposing || e.inputType === 'insertCompositionText') return;
      if (e.inputType === 'deleteContentBackward' && t.dataset && t.dataset.moneyPrev != null) eatDigitBeforeComma(t, t.dataset.moneyPrev);
      reformat(t);
      if (t.dataset) t.dataset.moneyPrev = t.value;
    }, true);
    /*
     * 金額框裡不需要選字：輸入法一開始組字就先把它送出（失焦再對焦會讓輸入法直接上字），
     * 上的字（ㄅ、全形１）在 compositionend 換回數字。不這樣做，注音會等選字，打 3、4、6、7（聲調鍵）還會跳出國字。
     */
    global.document.addEventListener('compositionupdate', (e) => {
      const t = e.target;
      // 安卓鍵盤打半形數字也會走組字，那種不用送（失焦會讓鍵盤收起來閃一下），組字結束自然就排好
      if (!kindOf(t) || t.dataset.moneyFlush || /^[\d,]*$/.test(e.data || '')) return;
      // 電話框裡也會打國字以外的東西嗎？不會——但只在組的是數字鍵位（ㄅㄉˇ…、全形數字）時才送，別的字不管
      if (isPlain(t) && toAscii(e.data || '') === (e.data || '') && !(t.dataset.dec && /[ㄡ。．]/.test(e.data || ''))) return;
      t.dataset.moneyFlush = '1';
      // 等這一下組字事件跑完再送，在事件裡面直接失焦有些瀏覽器不理
      setTimeout(() => { try { t.blur(); t.focus(); } finally { delete t.dataset.moneyFlush; } }, 0);
    }, true);
    global.document.addEventListener('compositionend', (e) => {
      const t = e.target;
      if (isPlain(t)) {
        const runPlain = () => { const before = t.value; tidy(t); if (t.value !== before) t.dispatchEvent(new Event('input', { bubbles: true })); };
        runPlain(); setTimeout(runPlain, 0);
        return;
      }
      if (!isMoney(t)) return;
      // Chrome 在 compositionend 之後才補最後一個 input，Safari 相反；兩邊都排一次，排過的字再排不會變
      // 換完的字要補一個 input 事件，各頁的 oninput（篩選、營業額提示）才會用新數字重算
      const run = () => {
        const before = t.value;
        reformat(t);
        if (t.dataset) t.dataset.moneyPrev = t.value;
        if (t.value !== before) t.dispatchEvent(new Event('input', { bubbles: true }));
      };
      run();
      setTimeout(run, 0);
    }, true);
    /*
     * 輸入法沒在組字、但數字鍵送來的就是注音符號（有些環境數字框不開輸入法，鍵位照樣是注音）：直接換成數字放進去。
     * 正在組字的（key 是 Process、isComposing）不碰，走上面組字那條路。
     */
    global.document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (!kindOf(t) || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code || '');
      if (!m || !IME_KEYS[e.key] || e.keyCode === 229) return;
      e.preventDefault();
      try { t.setRangeText(m[1], t.selectionStart, t.selectionEnd, 'end'); } catch (_) { t.value += m[1]; }
      t.dispatchEvent(new Event('input', { bubbles: true }));
    }, true);
    // 送出組字的那一下失焦又對焦是假的：不讓框上的 onchange／onblur 以為使用者打完了；真的離開時補一次 change
    ['change', 'blur', 'focusout', 'focus', 'focusin'].forEach((type) => {
      global.document.addEventListener(type, (e) => {
        const t = e.target;
        if (!isPlain(t) || !t.dataset) return;
        if (t.dataset.moneyFlush) {
          e.stopImmediatePropagation();
          if (type === 'change') t.dataset.numPending = '1';
          return;
        }
        if (type === 'change') { delete t.dataset.numPending; return; }
        if (type === 'focusout' && t.dataset.numPending) {
          delete t.dataset.numPending;
          t.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, true);
    });
    // 程式設的值（預設、重設）沒有 input 事件，點進框時補記一次「上一次的字」給退格用
    global.document.addEventListener('focusin', (e) => {
      const t = e.target;
      if (isMoney(t) && t.dataset) t.dataset.moneyPrev = t.value;
    }, true);
  }

  global.MoneyInput = { fmt, num, digits, reformat, toAscii, cleanNum };
})(window);

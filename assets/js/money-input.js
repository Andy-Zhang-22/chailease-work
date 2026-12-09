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

  const digits = (s) => String(s == null ? '' : s).replace(/[^\d]/g, '');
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

  if (global.document && typeof global.document.addEventListener === 'function') {
    global.document.addEventListener('input', (e) => {
      const t = e.target;
      if (!t || !t.classList || !t.classList.contains('money-input')) return;
      if (e.inputType === 'deleteContentBackward' && t.dataset && t.dataset.moneyPrev != null) eatDigitBeforeComma(t, t.dataset.moneyPrev);
      reformat(t);
      if (t.dataset) t.dataset.moneyPrev = t.value;
    }, true);
    // 程式設的值（預設、重設）沒有 input 事件，點進框時補記一次「上一次的字」給退格用
    global.document.addEventListener('focusin', (e) => {
      const t = e.target;
      if (t && t.classList && t.classList.contains('money-input') && t.dataset) t.dataset.moneyPrev = t.value;
    }, true);
  }

  global.MoneyInput = { fmt, num, digits, reformat };
})(window);

'use strict';
/* who.js：從紀錄文字判斷誰接的（版本 735）。都是假名。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Who = require('../assets/js/who.js');
const w = (t, o) => { const x = Who.read(t, o); return x && x.who; };

test('看得出誰在電話上', () => {
  assert.deepEqual(Who.read('跟老闆娘聯絡，有加賴了，說都是7-8月開始規劃'), { who: 'boss', say: '跟老闆娘聯絡' });
  assert.equal(w('老闆有接手機，說不需要'), 'boss');
  assert.equal(w('剛跟陳董通電話，用不到'), 'boss');
  assert.equal(w('會計張小姐接電話，說要問老闆'), 'fin');
  assert.equal(w('總機說老闆今天沒進公司'), 'desk', '轉述的老闆不算');
  assert.equal(w('老闆不在，小姐接的'), 'desk');
  assert.equal(w('總機轉接給老闆，他說今年做過一筆'), 'boss');
  assert.equal(w('總機接電話轉接給財務的一位小姐'), 'fin');
  assert.equal(w('總機轉接給老闆，沒人接'), 'desk');
});
test('沒接', () => {
  assert.equal(w('手機不接，晚點再撥'), 'none');
  assert.equal(w('電話沒人接'), 'none');
  assert.equal(w('打公司電話說老闆晚上才進來，手機沒人接'), null, '有人講話就不是沒接');
  assert.equal(w('他們不接小案'), null);
});
test('看不出來就留空', () => {
  ['5月在聯絡', '晚點再跟老闆聯絡', '拜訪老闆，聊了一小時', '用賴跟老闆聯絡', '到現場老闆不在，留名片', '查本餘', ''].forEach((t) => assert.equal(w(t), null, t));
  assert.equal(w('老闆娘接電話，說老闆在現場忙'), null, '老闆娘只是代接');
  assert.equal(w('陳小姐說不需要', '王大明'), null, '不知道是誰');
  assert.equal(w('陳小姐說不需要', '陳美美'), 'boss', '跟負責人同姓');
  assert.equal(w('陳小姐接電話，說老闆不在', '王大明'), 'desk');
});

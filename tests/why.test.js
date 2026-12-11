'use strict';
/*
 * 「為什麼打這家」一句話（版本 547）：四類需求證據、挑哪個訊號寫那一句、背景標籤。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const { Why } = loadModules(['why']);

test('訊號分四類，背景的回空字串', () => {
  assert.equal(Why.layerOf('跟同業借（和潤）'), 'A');
  assert.equal(Why.layerOf('循環借款（5 年 3 筆）'), 'A');
  assert.equal(Why.layerOf('動保 3 家金主'), 'A');
  assert.equal(Why.layerOf('剛租廠房（2025/08，月租 120 仟）'), 'B');
  assert.equal(Why.layerOf('剛買辦公室／廠辦（2026/02 買，約 120 坪，總價 52,000 仟）'), 'B');
  assert.equal(Why.layerOf('進駐新商辦'), 'B');
  assert.equal(Why.layerOf('剛得標（2,000 仟）'), 'C');
  assert.equal(Why.layerOf('得標金額超過資本額 2 倍'), 'C');
  assert.equal(Why.layerOf('本期增資'), 'D');
  assert.equal(Why.layerOf('剛拿到研發補助（補助 800 仟）'), 'D');
  assert.equal(Why.layerOf('近兩年增資'), '');
  assert.equal(Why.layerOf('104 徵才中（3 件）'), '');
  assert.equal(Why.layerOf('目標行業（工程）'), '');
  assert.equal(Why.layerOf('剛做進出口'), '');
});

test('一句話：實價登錄四籤先寫，再補也中了哪幾類；其他收起來', () => {
  const w = Why.of(['104 徵才中（2 件）', '跟同業借（新鑫）', '剛得標（2,000 仟）', '剛買廠房（2025/07，30,000 仟，現在該打）', '⚠ 欠薪']);
  assert.equal(w.lead, '剛買廠房（2025/07，30,000 仟，現在該打）');
  assert.equal(w.layer, 'B');
  assert.deepEqual([...w.layers], ['A', 'B', 'C']);
  assert.equal(w.line, '剛買廠房（2025/07，30,000 仟，現在該打）；也在外面借錢、接了標案');
  assert.deepEqual([...w.rest], ['104 徵才中（2 件）', '跟同業借（新鑫）', '剛得標（2,000 仟）'], '不含那一句的訊號、不含 ⚠');
});

test('沒有實價登錄時照 A → B → D → C 挑', () => {
  assert.equal(Why.of(['剛得標（1,000 仟）', '本期增資', '跟同業借（和潤）']).lead, '跟同業借（和潤）');
  assert.equal(Why.of(['剛得標（1,000 仟）', '本期增資']).lead, '本期增資');
  assert.equal(Why.of(['剛得標（1,000 仟）', '剛有新廠']).lead, '剛有新廠');
  assert.equal(Why.of(['剛得標（1,000 仟）']).line, '剛得標（1,000 仟）');
});

test('只有背景標籤：寫明「只有背景訊號」；什麼都沒有回空的', () => {
  const w = Why.of(['⚠ 欠薪', '剛做進出口', '目標行業（貿易）']);
  assert.equal(w.layer, '');
  assert.equal(w.line, '只有背景訊號：剛做進出口');
  assert.deepEqual([...w.layers], []);
  assert.equal(Why.of([]).line, '');
});

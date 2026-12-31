'use strict';
/*
 * 講話記紀錄（版本 608）：從講的內容抓下次聯絡日、時間、有沒有約拜訪。今天＝2026-12-22（週二）。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');
const T = '2026-12-22';

test('中文數字', () => {
  const { Voice } = loadModules(['voice']);
  assert.equal(Voice.num('十二'), 12); assert.equal(Voice.num('二十八'), 28); assert.equal(Voice.num('十'), 10);
  assert.equal(Voice.num('兩'), 2); assert.equal(Voice.num('１５'), 15); assert.ok(Number.isNaN(Voice.num('好')));
});

test('各種講法抓得到日期', () => {
  const { Voice } = loadModules(['voice']);
  const d = (s) => Voice.parseWhen(s, T).date;
  assert.equal(d('老闆說下週三下午可以過去'), '2026-12-30');
  assert.equal(d('下禮拜五再打給他'), '2027-01-01');
  assert.equal(d('這週五送資料'), '2026-12-25');
  assert.equal(d('週一再聯絡'), '2026-12-28');
  assert.equal(d('明天回電'), '2026-12-23');
  assert.equal(d('大後天'), '2026-12-25');
  assert.equal(d('兩週後再追'), '2027-01-05');
  assert.equal(d('三天後'), '2026-12-25');
  assert.equal(d('一個月後'), '2027-01-22');
  assert.equal(d('5月後再看'), '', '版本 695：過了五月，不是五個月後（交給 when.js 讀）');
  assert.equal(d('5個月後'), '2027-05-22');
  assert.equal(d('下個月5號'), '2027-01-05');
  assert.equal(d('下個月初'), '2027-01-01');
  assert.equal(d('約1/8過去'), '2027-01-08');
  assert.equal(d('十二月二十八號見'), '2026-12-28');
  assert.equal(d('28號再打'), '2026-12-28');
  assert.equal(d('15號再打'), '2027-01-15');
  assert.equal(d('今天先這樣'), '2026-12-22');
  assert.equal(d('沒講日期'), '');
});

test('好幾個日期取最後講的；過去的不算', () => {
  const { Voice } = loadModules(['voice']);
  assert.equal(Voice.parseWhen('12/15 來過一次，下週五再過去', T).date, '2027-01-01');
  assert.equal(Voice.parseWhen('上次 12/1 見過', T).date, '2027-12-01');
});

test('時間：下午兩點半、早上10點、14:30、沒講上下午的三點當下午', () => {
  const { Voice } = loadModules(['voice']);
  const t = (s) => Voice.parseWhen(s, T).time;
  assert.equal(t('下週三下午兩點半過去'), '14:30');
  assert.equal(t('明天早上10點'), '10:00');
  assert.equal(t('12/28 14:30 拜訪'), '14:30');
  assert.equal(t('週五三點'), '15:00');
  assert.equal(t('週五三點十五分'), '15:15');
  assert.equal(t('週五再打'), '');
});

test('有沒有講到約拜訪（只當提示）', () => {
  const { Voice } = loadModules(['voice']);
  assert.equal(Voice.parseWhen('約好下週三過去拜訪', T).meet, true);
  assert.equal(Voice.parseWhen('老闆說可以過去談', T).meet, true);
  assert.equal(Voice.parseWhen('下週三再打', T).meet, false);
});

test('版本 762：紀錄寫了幾點再打 → 回撥時間', () => {
  const { Voice } = loadModules(['voice']);
  const now = new Date(2026, 11, 31, 10, 50).getTime();   // 週四 10:50
  const at = (t) => { const c = Voice.callAt(t, '2026-12-31', now); return c ? `${c.date} ${c.time}` : ''; };
  // 使用者實際打的那一句：「再」打成「在」
  assert.equal(at('剛撥打，轉語音，今天下午一點在撥打'), '2026-12-31 13:00');
  assert.equal(Voice.callAt('剛撥打，轉語音，今天下午一點在撥打', '2026-12-31', now).say, '今天下午一點在撥打');
  // 鐘點的各種寫法
  assert.equal(at('下午1點再打'), '2026-12-31 13:00');
  assert.equal(at('13:00回撥'), '2026-12-31 13:00');
  assert.equal(at('１３：３０ 再撥'), '2026-12-31 13:30');
  assert.equal(at('一點半再打'), '2026-12-31 13:30');
  assert.equal(at('下午一點多在打'), '2026-12-31 13:00');
  assert.equal(at('下午3點15分再聯絡'), '2026-12-31 15:15');
  assert.equal(at('中午12點再撥'), '2026-12-31 12:00');
  assert.equal(at('傍晚五點在聯繫'), '2026-12-31 17:00');
  assert.equal(at('今天一點在撥'), '2026-12-31 13:00');
  assert.equal(at('一點鐘再打'), '2026-12-31 13:00');
  assert.equal(at('他說4-5點再打'), '2026-12-31 16:00', '範圍取前面那個');
  assert.equal(at('下午三點到三點半再打'), '2026-12-31 15:00');
  assert.equal(at('8點再打'), '2026-12-31 20:00', '早上八點已經過了，當晚上八點');
  assert.equal(at('9點再打'), '2026-12-31 09:00', '過了的交給畫面順延到下個上班日');
  // 哪一天
  assert.equal(at('明天早上十點再打'), '2027-01-01 10:00');
  assert.equal(at('下週一 14:30 回電'), '2027-01-04 14:30');
  assert.equal(at('1/5早上9點再打'), '2027-01-05 09:00');
  assert.equal(at('禮拜五三點再打'), '2027-01-01 15:00');
  // 多久之後
  assert.equal(at('半小時後再打'), '2026-12-31 11:20');
  assert.equal(at('一個半小時後再撥'), '2026-12-31 12:20');
  assert.equal(at('10分鐘後回撥'), '2026-12-31 11:00');
  assert.equal(at('兩小時後再聯絡'), '2026-12-31 12:50');
  // 人幾點才在
  assert.equal(at('老闆三點才會在'), '2026-12-31 15:00');
  assert.equal(at('下午三點開完會'), '2026-12-31 15:00');
  // 好幾句取最後一句；打過沒接的那句不算
  assert.equal(at('早上十點沒接，下午三點半再播'), '2026-12-31 15:30');
  // 不該讀的
  ['便宜一點再打給我', '晚一點再打', '有一點興趣，下次再打', '不用再打，下午一點要開會', '早上十點打過沒接', '約下午三點過去拜訪',
    '7-8月再聯絡', '明年6月再連絡', '老闆下午才會在', '電話:5再撥', '利率高一點，在打也沒用', '營業額一點二億，再聯絡', '10/20再打', '3-5萬再打', '']
    .forEach((t) => assert.equal(at(t), '', t));
});

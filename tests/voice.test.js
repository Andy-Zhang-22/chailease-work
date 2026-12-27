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

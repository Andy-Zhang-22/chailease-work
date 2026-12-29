'use strict';
/*
 * 寫進 Google 日曆（版本 606）：事件 id、事件內容、對帳（新增、更新、刪除）。全部假公司、假電話。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const base = {
  logId: 'L-1700000000000-ab', date: '2026-12-24', kind: 'visit', company: '測試甲實業',
  arrive: '14:00', depart: '13:25', travelMin: 25, travelHow: '照區估',
  address: '新北市新莊區假路一段1號', phones: ['02-2222-0000'], person: '王小明', note: '12/22 約的：談週轉金',
};

test('事件 id 只用 0-9a-v、固定不變、不同紀錄不同', () => {
  const { GCal } = loadModules(['gcal']);
  const a = GCal.eventId('L-1700000000000-ab');
  assert.match(a, /^[0-9a-v]{5,1024}$/);
  assert.equal(a, GCal.eventId('L-1700000000000-ab'));
  assert.notEqual(a, GCal.eventId('L-1700000000000-ac'));
  assert.match(GCal.eventId('中文-紀錄'), /^[0-9a-v]+$/);
});

test('有抵達時間：抵達開始、談 1 小時，出發前 15 分和該出發時各提醒一次', () => {
  const { GCal } = loadModules(['gcal']);
  const ev = GCal.buildEvent(base);
  assert.equal(ev.summary, '🚗 拜訪 測試甲實業');
  assert.equal(ev.start.dateTime, '2026-12-24T14:00:00+08:00');
  assert.equal(ev.end.dateTime, '2026-12-24T15:00:00+08:00');
  assert.deepEqual(ev.reminders.overrides.map((r) => r.minutes), [50, 35]);
  assert.equal(ev.location, base.address);
  assert.match(ev.description, /建議 13:25 出發（車程約 25 分，照區估）/);
  assert.match(ev.description, /電話：02-2222-0000/);
  assert.equal(ev.extendedProperties.private.cw, '1');
});

test('沒填時間：整天的事件、前一天晚上提醒；庶務、留名片換圖示', () => {
  const { GCal } = loadModules(['gcal']);
  const ev = GCal.buildEvent({ ...base, arrive: '', depart: '', kind: 'errand' });
  assert.equal(ev.summary, '📋 庶務 測試甲實業');
  assert.deepEqual(ev.start, { date: '2026-12-24' });
  assert.deepEqual(ev.end, { date: '2026-12-25' });
  assert.equal(ev.reminders.overrides[0].minutes, 240);
  const card = GCal.buildEvent({ ...base, kind: 'errand', card: true });
  assert.equal(card.summary, '🪪 留名片 測試甲實業');
  const endOfMonth = GCal.buildEvent({ ...base, date: '2026-12-31', arrive: '' , depart: '' });
  assert.deepEqual(endOfMonth.end, { date: '2027-01-01' });
});

test('只有抵達、不知道出發：抵達前 45 分提醒', () => {
  const { GCal } = loadModules(['gcal']);
  const ev = GCal.buildEvent({ ...base, depart: '' });
  assert.deepEqual(ev.reminders.overrides.map((r) => r.minutes), [45]);
});

test('對帳：沒有的新增、內容變了的更新、沒變的不動、取消的刪掉', () => {
  const { GCal } = loadModules(['gcal']);
  const same = GCal.buildEvent({ ...base, logId: 'same' });
  const moved = GCal.buildEvent({ ...base, logId: 'moved', date: '2026-12-28' });
  const fresh = GCal.buildEvent({ ...base, logId: 'fresh' });
  const have = [
    { id: same.id, status: 'confirmed', extendedProperties: { private: { cw: '1', h: same.extendedProperties.private.h } } },
    { id: moved.id, status: 'confirmed', extendedProperties: { private: { cw: '1', h: 'old' } } },
    { id: GCal.eventId('gone'), status: 'confirmed', extendedProperties: { private: { cw: '1', h: 'x' } } },
    { id: GCal.eventId('deleted'), status: 'cancelled' },
  ];
  const p = GCal.plan([same, moved, fresh], have);
  assert.deepEqual(p.insert.map((e) => e.id), [fresh.id]);
  assert.deepEqual(p.update.map((e) => e.id), [moved.id]);
  assert.deepEqual(p.remove.map((e) => e.id), [GCal.eventId('gone')]);
});

test('對帳打 API：新增遇到 409 改用更新，刪掉多的', async () => {
  const calls = [];
  const fakeFetch = async (url, opt) => {
    calls.push([opt.method, url.replace(/\?.*$/, '')]);
    if (opt.method === 'GET') {
      return { ok: true, status: 200, json: async () => ({ items: [{ id: 'c0dead', status: 'confirmed', extendedProperties: { private: { cw: '1' } } }] }) };
    }
    if (opt.method === 'POST') return { ok: false, status: 409, text: async () => '' };
    return { ok: true, status: 200, text: async () => '' };
  };
  const { GCal } = loadModules(['gcal'], { fetch: fakeFetch });
  const r = await GCal.reconcile([base], 'tok', '2026-12-22');
  assert.equal(r.added, 1);
  assert.equal(r.removed, 1);
  const methods = calls.map((c) => c[0]);
  assert.deepEqual(methods, ['GET', 'POST', 'PUT', 'DELETE']);
  assert.ok(calls[3][1].endsWith('/c0dead'));
  assert.equal(GCal.lastRun().total, 1);
});

test('Calendar API 沒啟用：講清楚要去哪裡開', async () => {
  const fakeFetch = async () => ({ ok: false, status: 403, text: async () => 'accessNotConfigured' });
  const { GCal } = loadModules(['gcal'], { fetch: fakeFetch });
  await assert.rejects(GCal.reconcile([base], 'tok', '2026-12-22'), /Google Calendar API/);
});

test('放鳥：標題換掉、不再提醒', () => {
  const { GCal } = loadModules(['gcal']);
  const ev = GCal.buildEvent({ ...base, kind: 'stood' });
  assert.equal(ev.summary, '🐦 放鳥 測試甲實業');
  assert.deepEqual(ev.reminders.overrides, []);
  assert.equal(ev.extendedProperties.private.stood, '1');
});

test('過去的日曆事件：只有放鳥標上去或改回來才更新，其他不新增、不改、不刪', async () => {
  const calls = [];
  const day = (n) => `2026-12-${n}`;
  const { GCal: G } = loadModules(['gcal']);
  const have = [
    // 日曆時區是 UTC：臺北 12/20 14:00 回來是 06:00Z
    { id: G.eventId('late'), status: 'confirmed', start: { dateTime: '2026-12-20T06:00:00Z' }, extendedProperties: { private: { cw: '1', h: 'x' } } },
    { id: G.eventId('undo'), status: 'confirmed', start: { date: day(19) }, extendedProperties: { private: { cw: '1', h: 'x', stood: '1' } } },
    { id: G.eventId('plain'), status: 'confirmed', start: { date: day(18) }, extendedProperties: { private: { cw: '1', h: 'x' } } },
    { id: G.eventId('gone'), status: 'confirmed', start: { date: day(17) }, extendedProperties: { private: { cw: '1', h: 'x' } } },
    // 臺北今天早上 7 點＝UTC 前一天 23:00：算今天的，系統裡沒有了要刪
    { id: G.eventId('early'), status: 'confirmed', start: { dateTime: '2026-12-21T23:00:00Z' }, extendedProperties: { private: { cw: '1', h: 'x' } } },
  ];
  const { GCal } = loadModules(['gcal'], { fetch: async (url, opt) => {
    calls.push(`${opt.method} ${url.replace(/^.*\/events\/?/, '').replace(/\?.*$/, '')}`);
    return { ok: true, status: 200, json: async () => ({ items: have }), text: async () => '' };
  } });
  const items = [['late', 20, 'stood'], ['undo', 19, 'visit'], ['plain', 18, 'visit'], ['nocal', 16, 'stood']]
    .map(([logId, d, kind]) => ({ ...base, logId, date: day(d), kind }));
  await GCal.reconcile(items, 'tok', '2026-12-22');
  assert.deepEqual(calls.slice(1).sort(), [`DELETE ${G.eventId('early')}`, `PUT ${G.eventId('late')}`, `PUT ${G.eventId('undo')}`].sort());
});

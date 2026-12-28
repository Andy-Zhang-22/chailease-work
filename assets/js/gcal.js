/*
 * 約到的拜訪寫進 Google 日曆（版本 606；使用者 2026/12/22 同意「約到拜訪就自動寫進你的手機日曆，出發前跳提醒，改期也會跟著改」）。
 *
 * 沒有後端：跟雲端同步同一把 Google 授權（多要一個 calendar.events 權限），瀏覽器直接打 Calendar API，
 * 寫進使用者自己的 Google 日曆（主要日曆）。iPhone 內建「行事曆」加了這個 Google 帳號就看得到、會跳提醒。
 *
 * 做法是「對帳」，不是一筆一筆記：
 *   - 想要的＝系統行事曆上今天以後的拜訪／庶務（app.js 從 calEvents() 組好丟進來）。
 *   - 現有的＝日曆上這個系統寫的事件（extendedProperties.private.cw＝'1'），今天以後的。
 *   - 少的新增、內容不一樣的更新、多的（改期、取消、拿掉）刪掉。過去的不動，留著當紀錄（只有標了放鳥、改回來的會換標題）。
 * 事件 id 由通話紀錄的 logId 算出來（固定），手機、電腦各自對帳也不會重複寫兩筆。
 * 這支不改名單、不改紀錄；日曆上手動改的，下次對帳會被系統的內容蓋回去（以系統為準）。
 */
(function (global) {
  'use strict';

  const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
  const ON_KEY = 'gcal-on';
  const LAST_KEY = 'gcal-last';
  const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
  const TZ = 'Asia/Taipei';
  const MEETING = 60;   // 分鐘：一場談多久（跟 travel.js 一樣）

  /*
   * 開關跟著雲端同步（版本 625；使用者 2026/12/24：「手機行事曆沒有跟著我的系統行事曆即時做更新」）。
   * 以前開關只存在按「接上」的那台（手機），在電腦上改期、取消，要等手機打開系統同步過，日曆才會變。
   * 現在 gcal-on 是同步設定：一台接上，每台都寫，在哪台改就由哪台馬上寫進日曆。
   * 「這台不要寫」另外記在這台（NOT_HERE_KEY）：'1'＝使用者自己按的；'2'＝這台拿不到日曆權限，自動先停、畫面上提醒。
   */
  const NOT_HERE_KEY = 'gcal-on-not-here';
  const ls = (k) => { try { return global.localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const wanted = () => ls(ON_KEY) === '1';             // 有任何一台接上過
  const notHere = () => ls(NOT_HERE_KEY);              // ''、'1'、'2'
  const isOn = () => wanted() && !notHere();
  const setNotHere = (v) => { try { if (v) global.localStorage.setItem(NOT_HERE_KEY, v); else global.localStorage.removeItem(NOT_HERE_KEY); } catch (e) { /* 無痕 */ } };
  /** 只動這台的記號（同步設定由 app.js 寫）：開＝清掉「這台不要寫」；關＝這台不寫 */
  const setOn = (on) => { try { if (on) { global.localStorage.setItem(ON_KEY, '1'); global.localStorage.removeItem(NOT_HERE_KEY); } else if (wanted()) global.localStorage.setItem(NOT_HERE_KEY, '1'); } catch (e) { /* 無痕 */ } };
  const lastRun = () => { try { return JSON.parse(global.localStorage.getItem(LAST_KEY) || 'null'); } catch (e) { return null; } };
  const setLast = (v) => { try { global.localStorage.setItem(LAST_KEY, JSON.stringify(v)); } catch (e) { /* 無痕 */ } };

  /* ---------------- 純函式（測試用得到） ---------------- */

  /** logId → 日曆事件 id：只能用 0-9、a-v，5～1024 字；轉成 UTF-8 的十六進位，前面加 cw0 */
  function eventId(logId) {
    const bytes = unescape(encodeURIComponent(String(logId || '')));
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) hex += bytes.charCodeAt(i).toString(16).padStart(2, '0');
    return `c0${hex}`.slice(0, 1000);
  }

  const toMin = (hm) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hm || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const pad = (n) => String(n).padStart(2, '0');
  const hmOf = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  function addDay(iso, n) {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  /** 簡單的字串雜湊，記在事件上，內容沒變就不打 API */
  function hashOf(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  /**
   * 一場拜訪 → 日曆事件內容。
   * @param {{logId:string, date:string, kind:'visit'|'errand'|'stood', card?:boolean, company:string, arrive?:string,
   *          depart?:string, travelMin?:number, travelHow?:string, address?:string, phones?:string[],
   *          person?:string, note?:string, link?:string}} it
   */
  function buildEvent(it) {
    const icon = it.kind === 'errand' ? (it.card ? '🪪 留名片' : '📋 庶務') : it.kind === 'stood' ? '🐦 放鳥' : '🚗 拜訪';
    const start = toMin(it.arrive) != null ? toMin(it.arrive) : toMin(it.depart);
    const dep = toMin(it.depart);
    const lines = [];
    if (it.depart) lines.push(`建議 ${it.depart} 出發${it.travelMin ? `（車程約 ${it.travelMin} 分${it.travelHow ? `，${it.travelHow}` : ''}）` : ''}`);
    if (it.address) lines.push(`地址：${it.address}`);
    if (it.person) lines.push(`找：${it.person}`);
    (it.phones || []).slice(0, 2).forEach((p) => lines.push(`電話：${p}`));
    if (it.note) lines.push(it.note);
    lines.push('');
    lines.push('企業融資開發系統自動寫入：改期、取消請在系統裡改，這裡會跟著變。');
    if (it.link) lines.push(it.link);
    const ev = {
      id: eventId(it.logId),
      summary: `${icon} ${it.company}`,
      location: it.address || '',
      description: lines.join('\n'),
      extendedProperties: { private: { cw: '1', log: String(it.logId) } },
      transparency: 'opaque',
      status: 'confirmed',
    };
    if (start == null) {
      // 沒填時間：整天的事件，前一天晚上 8 點提醒
      ev.start = { date: it.date };
      ev.end = { date: addDay(it.date, 1) };
      ev.reminders = { useDefault: false, overrides: [{ method: 'popup', minutes: 4 * 60 }] };
    } else {
      const end = Math.min(start + MEETING, 23 * 60 + 59);
      ev.start = { dateTime: `${it.date}T${hmOf(start)}:00+08:00`, timeZone: TZ };
      ev.end = { dateTime: `${it.date}T${hmOf(end)}:00+08:00`, timeZone: TZ };
      // 提醒：出發前 15 分＋該出發了；不知道出發時間就抵達前 45 分
      const lead = dep != null && dep < start ? start - dep : 0;
      const overrides = lead ? [{ method: 'popup', minutes: lead + 15 }, { method: 'popup', minutes: lead }] : [{ method: 'popup', minutes: 45 }];
      ev.reminders = { useDefault: false, overrides };
    }
    if (it.kind === 'stood') { ev.reminders = { useDefault: false, overrides: [] }; ev.extendedProperties.private.stood = '1'; }   // 去過了，不用再提醒
    ev.extendedProperties.private.h = hashOf(JSON.stringify([ev.summary, ev.location, ev.description, ev.start, ev.end, ev.reminders]));
    return ev;
  }

  /**
   * 對帳：要新增、更新、刪除哪些。
   * @param {object[]} want    buildEvent() 的結果
   * @param {object[]} have    日曆上這個系統寫的事件（今天以後）
   * @param {object[]} [past]  今天以前的（buildEvent 的結果）：過去的不新增、不刪、內容變了也不動，只有「放鳥」標上去或改回來的才更新
   * @param {object[]} [havePast]
   */
  function plan(want, have, past, havePast) {
    const haveById = new Map((have || []).map((e) => [e.id, e]));
    const wantIds = new Set();
    const insert = []; const update = []; const remove = [];
    (want || []).forEach((ev) => {
      wantIds.add(ev.id);
      const cur = haveById.get(ev.id);
      if (!cur) insert.push(ev);
      else {
        const h = cur.extendedProperties && cur.extendedProperties.private && cur.extendedProperties.private.h;
        if (h !== ev.extendedProperties.private.h || cur.status === 'cancelled') update.push(ev);
      }
    });
    (have || []).forEach((e) => { if (!wantIds.has(e.id) && e.status !== 'cancelled') remove.push(e); });
    const marked = (e) => !!(e && e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.stood);
    const pastById = new Map((havePast || []).filter((e) => e.status !== 'cancelled').map((e) => [e.id, e]));
    (past || []).forEach((ev) => { const cur = pastById.get(ev.id); if (cur && marked(cur) !== marked(ev)) update.push(ev); });
    return { insert, update, remove };
  }

  /* ---------------- Google Calendar API ---------------- */

  async function api(method, url, token, body) {
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) { const e = new Error('Google 日曆授權過期，請按「接上 Google 日曆」重新授權'); e.auth = true; throw e; }
    if (res.status === 403) {
      const text = await res.text().catch(() => '');
      if (/accessNotConfigured|has not been used|is disabled|SERVICE_DISABLED/.test(text)) {
        const e = new Error('你的 Google Cloud 專案還沒啟用「Google Calendar API」：到主控台「API 和服務 → 程式庫」搜尋 Google Calendar API 按啟用');
        e.setup = true; throw e;
      }
      if (/insufficient|scope|PERMISSION/i.test(text)) { const e = new Error('還沒允許寫日曆，請按「接上 Google 日曆」重新授權，勾選日曆權限'); e.auth = true; throw e; }
      throw new Error(`Google 日曆拒絕：${text.slice(0, 120)}`);
    }
    return res;
  }

  async function listMine(token, fromIso) {
    const out = [];
    let pageToken = '';
    for (let i = 0; i < 10; i += 1) {
      const q = new URLSearchParams({
        privateExtendedProperty: 'cw=1', timeMin: `${fromIso}T00:00:00+08:00`, showDeleted: 'true',
        singleEvents: 'true', maxResults: '250', fields: 'items(id,status,start,extendedProperties),nextPageToken',
      });
      if (pageToken) q.set('pageToken', pageToken);
      const res = await api('GET', `${API}?${q}`, token);
      if (!res.ok) throw new Error(`讀日曆失敗（${res.status}）`);
      const data = await res.json();
      out.push(...(data.items || []));
      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
    return out;
  }

  async function put(ev, token) {
    const res = await api('PUT', `${API}/${ev.id}`, token, ev);
    if (!res.ok) throw new Error(`更新日曆失敗（${res.status}）`);
  }
  async function insert(ev, token) {
    const res = await api('POST', API, token, ev);
    if (res.status === 409) return put(ev, token);   // 別台已經寫過（或刪掉留著殼）：改用更新
    if (!res.ok) throw new Error(`寫入日曆失敗（${res.status}）`);
    return null;
  }
  async function remove(ev, token) {
    const res = await api('DELETE', `${API}/${ev.id}`, token);
    if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`刪除日曆失敗（${res.status}）`);
  }

  let running = null;
  /**
   * 照系統行事曆把 Google 日曆對好。
   * @param {object[]} items  app.js 組好的拜訪（今天以後，加上前兩週的：只為了放鳥標記）
   * @param {string} token    有 calendar.events 權限的 access token
   * @param {string} today    yyyy-mm-dd
   */
  function reconcile(items, token, today) {
    if (running) return running;
    running = (async () => {
      const isPast = (it) => it.date < today;
      const want = items.filter((it) => !isPast(it)).map(buildEvent);
      const past = items.filter(isPast).map(buildEvent);
      const from = items.reduce((a, it) => (it.date < a ? it.date : a), today);
      const all = await listMine(token, from);
      const dayOf = (e) => { const t = (e && e.start) || {}; return t.date || (t.dateTime ? new Date(Date.parse(t.dateTime) + 8 * 3600000).toISOString().slice(0, 10) : ''); };   // 日曆的時區不一定是臺北
      const old = (e) => { const d = dayOf(e); return !!d && d < today; };
      const p = plan(want, all.filter((e) => !old(e)), past, all.filter(old));
      for (const ev of p.insert) await insert(ev, token);
      for (const ev of p.update) await put(ev, token);
      for (const ev of p.remove) await remove(ev, token);
      const result = { at: Date.now(), total: want.length, added: p.insert.length, changed: p.update.length, removed: p.remove.length };
      setLast(result);
      return result;
    })().finally(() => { running = null; });
    return running;
  }

  global.GCal = { SCOPE, ON_KEY, NOT_HERE_KEY, isOn, wanted, notHere, setNotHere, setOn, lastRun, eventId, buildEvent, plan, reconcile, hashOf };
})(window);

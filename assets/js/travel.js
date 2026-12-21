/*
 * 車程與建議出發時間（版本 592；使用者 2026/12/21：「我要計算從公司出發到客戶那的時間都要用腦袋計算」「拜訪洽談時間抓1個小時」）。
 *
 * 兩種算法，有哪個用哪個：
 *   1. Google 路線（Routes API，照那個時段的路況）：要有 Google 地圖金鑰（跟找電話同一把，存在這台裝置的 places-api-key），
 *      而且金鑰有開「Routes API」。每月免費額度遠超過拜訪的量（一個月幾十次）。送出去的只有起訖兩個地址和出發時間，
 *      跟按「導航」一樣，不送名單其他東西。結果記在這台裝置 30 天（localStorage travel-cache，同一段路同一個時段只查一次）。
 *   2. 照區估（沒金鑰、金鑰沒開 Routes、查不到時）：兩個行政區中心點的直線距離 × 1.35 當路程，
 *      市區 22 km/h、中距離 28 km/h、遠的 38 km/h（多半走快速道路），再加 5 分鐘起步；五分鐘進位（寧可早到）。
 *      同一區當 12 分鐘。只是大概，畫面上寫「約」「照區估」。
 * 建議出發＝約的抵達時間 − 車程 − 多留 10 分鐘（停車、找路、上樓）。
 * 這支只算時間，不寫資料、不改紀錄；要不要照著填由使用者決定（約拜訪那格沒填出發才幫忙帶，可以改）。
 */
(function (global) {
  'use strict';
  const OFFICE = '新北市新莊區新北大道三段222號';   // 中租新莊分公司（中租官網據點頁）
  const BUFFER = 10;          // 分鐘：停車、找路、上樓
  const MEETING = 60;         // 分鐘：一場拜訪談多久（使用者：「拜訪洽談時間抓1個小時」）
  const CACHE_KEY = 'travel-cache';
  const CACHE_DAYS = 30;
  const KEY_STORE = 'places-api-key';

  /** 照區估：兩個 [lat, lng]，回分鐘（五分鐘進位）；有一邊不知道回 0 */
  function estimate(a, b) {
    if (!a || !b) return 0;
    const R = 6371; const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b[0] - a[0]); const dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    const km = 2 * R * Math.asin(Math.sqrt(h));
    if (km < 0.5) return 12;
    const road = km * 1.35;
    const speed = road < 8 ? 22 : road < 16 ? 28 : 38;
    return Math.max(10, Math.ceil((5 + (road / speed) * 60) / 5) * 5);
  }

  const pad = (n) => String(n).padStart(2, '0');
  /** 'HH:MM' → 分鐘數；不是時間回 null */
  const toMin = (hm) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hm || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const toHm = (min) => { const t = ((Math.round(min) % 1440) + 1440) % 1440; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
  /** 建議出發：抵達 − 車程 − 多留的，往前取到 5 分鐘 */
  const departFor = (arriveHm, mins) => { const a = toMin(arriveHm); return a == null || !mins ? '' : toHm(Math.floor((a - mins - BUFFER) / 5) * 5); };

  /* ---------- Google 路線（有金鑰才用） ---------- */
  const keyOf = () => { try { return global.localStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; } };
  let googleOff = '';           // 這次開著網站 Google 不能用的原因（金鑰沒開 Routes API 之類），之後都用估的
  const inflight = new Map();
  let onUpdate = null;          // 查到新的結果時叫一次（app.js 重畫）
  function readCache() { try { return JSON.parse(global.localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeCache(c) { try { global.localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) { /* 無痕 */ } }
  /** 同一段路、同一種日子（平日／週末）、同一個鐘頭算一樣 */
  const slotOf = (when) => { if (!when) return 'any'; const d = new Date(when); const wk = d.getDay() === 0 || d.getDay() === 6 ? 'we' : 'wd'; return `${wk}${d.getHours()}`; };
  const ckey = (from, to, when) => `${from}→${to}@${slotOf(when)}`;
  function cached(from, to, when) {
    const c = readCache(); const hit = c[ckey(from, to, when)];
    return hit && Date.now() - hit.at < CACHE_DAYS * 864e5 ? hit.min : 0;
  }
  async function askGoogle(from, to, when) {
    const key = keyOf();
    const body = { origin: { address: from }, destination: { address: to }, travelMode: 'DRIVE', languageCode: 'zh-TW', regionCode: 'TW' };
    // 有路況要給未來的出發時間；過去的時間 Google 不收，就不帶（照一般路況）
    if (when && when > Date.now() + 60000) { body.routingPreference = 'TRAFFIC_AWARE'; body.departureTime = new Date(when).toISOString(); }
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters' },
      body: JSON.stringify(body),
    });
    if (res.status === 403 || res.status === 400 || res.status === 401) {
      googleOff = '你的 Google 金鑰還沒開「Routes API」，先照區估';
      throw new Error(googleOff);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const r = data && data.routes && data.routes[0];
    const sec = r ? parseInt(String(r.duration || '').replace(/s$/, ''), 10) : NaN;
    if (!Number.isFinite(sec)) throw new Error('查不到這段路');
    return Math.max(5, Math.ceil(sec / 60 / 5) * 5);
  }
  function want(from, to, when) {
    const k = ckey(from, to, when);
    if (inflight.has(k) || googleOff || !keyOf()) return;
    const p = askGoogle(from, to, when).then((min) => {
      const c = readCache();
      const now = Date.now();
      Object.keys(c).forEach((x) => { if (now - c[x].at > CACHE_DAYS * 864e5) delete c[x]; });
      c[k] = { min, at: now };
      writeCache(c);
      if (onUpdate) onUpdate();
    }).catch((e) => { console.warn('車程查不到，照區估', e && e.message); })
      .finally(() => { const t = setTimeout(() => inflight.delete(k), 60000); if (t && t.unref) t.unref(); });   // 失敗的一分鐘內不重查
    inflight.set(k, p);
  }

  /**
   * 一段路要幾分鐘：先看 Google 查過的，沒有就照區估（同時在背景問 Google，查到會叫 onUpdate 重畫）。
   * @param {string} from 起點地址  @param {string} to 終點地址
   * @param {[number,number]|null} fromXY 起點行政區中心  @param {[number,number]|null} toXY 終點行政區中心
   * @param {number} [when] 大概幾點出發（毫秒），Google 照那個時段的路況
   * @returns {{ min: number, src: 'google'|'est' }|null}
   */
  function minutes(from, to, fromXY, toXY, when) {
    if (from && to) {
      const g = cached(from, to, when);
      if (g) return { min: g, src: 'google' };
      want(from, to, when);
    }
    const e = estimate(fromXY, toXY);
    return e ? { min: e, src: 'est' } : null;
  }

  const status = () => ({ hasKey: !!keyOf(), off: googleOff });
  global.Travel = {
    OFFICE, BUFFER, MEETING, estimate, toMin, toHm, departFor, minutes, status,
    set onUpdate(fn) { onUpdate = fn; },
    _reset: () => { googleOff = ''; inflight.clear(); },   // 測試用
  };
})(typeof window !== 'undefined' ? window : globalThis);

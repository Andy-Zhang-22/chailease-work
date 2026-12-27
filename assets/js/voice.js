/*
 * 拜訪後用講的記紀錄（版本 608；使用者 2026/12/22 同意「拜訪完對手機講一段話，自動轉成文字，整理成訪談紀錄和下次聯絡日，不用打字」）。
 *
 * 兩件事，都在手機上做、不花 API 點數、不送到別的地方：
 *   1. 講話轉文字：瀏覽器內建的語音辨識（iPhone Safari 用 Siri 的聽寫，要開 Siri；Chrome 用 Google 的）。
 *      沒有的瀏覽器就請使用者點文字框、按鍵盤上的麥克風（一樣是講的）。
 *   2. 從講的內容抓日期、時間：「下週三下午兩點」「12/28」「兩週後」「下個月 5 號」→ 下次聯絡日、抵達時間。
 *      只「建議」：畫面出現一顆「📅 聽到 12/28（一）14:00 → 帶進去」，按了才填；不自動勾約到拜訪（別亂幫我標記）。
 */
(function (global) {
  'use strict';

  const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  const NUM = '[0-9０-９零〇一二兩三四五六七八九十]+';
  /** 「十二」「二十八」「3」「１５」→ 數字；認不得回 NaN */
  function num(s) {
    const t = String(s || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (/^\d+$/.test(t)) return Number(t);
    if (!t || [...t].some((c) => !(c in CN))) return NaN;
    if (t === '十') return 10;
    const i = t.indexOf('十');
    if (i < 0) return [...t].reduce((a, c) => a * 10 + CN[c], 0);
    const tens = i === 0 ? 1 : CN[t[i - 1]];
    const ones = i === t.length - 1 ? 0 : CN[t[i + 1]];
    return tens * 10 + ones;
  }

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const at = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
  const valid = (y, m, d) => { const x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 && x.getDate() === d; };
  const WD = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };

  /**
   * 從一段話抓「下次」的日期、時間。抓到好幾個取最後講的那個（「上週三見過，下週五再過去」→ 下週五）。
   * @param {string} text
   * @param {string} today  yyyy-mm-dd
   * @returns {{date:string, time:string, meet:boolean, said:string}}
   */
  function parseWhen(text, today) {
    const s = String(text || '');
    const hits = [];
    const add = (index, len, date, said) => { if (date && date >= today) hits.push({ index, end: index + len, date, said }); };
    let m;
    const ty = at(today).getFullYear();
    // 12/28、12月28日、12月28號
    const reMD = new RegExp(`(${NUM})\\s*(?:/|月)\\s*(${NUM})\\s*(?:日|號)?`, 'g');
    while ((m = reMD.exec(s))) {
      const mo = num(m[1]); const d = num(m[2]);
      if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) continue;
      let y = ty;
      if (valid(y, mo, d) && iso(new Date(y, mo - 1, d)) < today) y += 1;
      if (valid(y, mo, d)) add(m.index, m[0].length, iso(new Date(y, mo - 1, d, 12)), m[0]);
    }
    // 下週三、下下週一、這週五、週五、禮拜五、星期五
    const reW = /(下下|下|這|本)?\s*(?:個)?(週|周|禮拜|星期)\s*([一二三四五六日天])/g;
    while ((m = reW.exec(s))) {
      const target = WD[m[3]];
      const dow = ((at(today).getDay() + 6) % 7) + 1;   // 週一＝1
      const monday = addDays(today, 1 - dow);
      const weeks = m[1] === '下下' ? 2 : m[1] === '下' ? 1 : 0;
      let d = addDays(monday, weeks * 7 + target - 1);
      if (!m[1] && d < today) d = addDays(d, 7);   // 只講「週一」而且已經過了＝下一個週一
      add(m.index, m[0].length, d, m[0]);
    }
    // 今天、明天、後天、大後天
    const reRel = /(大後天|後天|明天|今天)/g;
    while ((m = reRel.exec(s))) add(m.index, m[0].length, addDays(today, { 今天: 0, 明天: 1, 後天: 2, 大後天: 3 }[m[1]]), m[0]);
    // N 天後、N 週後、N 個禮拜後、N 個月後、半個月後
    const reAfter = new RegExp(`(${NUM}|半)\\s*(?:個)?\\s*(天|日|週|周|禮拜|星期|月)\\s*(?:之)?後`, 'g');
    while ((m = reAfter.exec(s))) {
      const n = m[1] === '半' ? 0.5 : num(m[1]);
      if (!(n > 0)) continue;
      // 版本 695：「5月後再看」是過了五月，不是五個月後；沒寫「個」的月只認半、兩（半月後、兩月後）
      if (m[2] === '月' && !/個/.test(m[0]) && !/^[半兩]/.test(m[1])) continue;
      let d;
      if (m[2] === '天' || m[2] === '日') d = addDays(today, n);
      else if (m[2] === '月') { if (n === 0.5) d = addDays(today, 15); else { const x = at(today); x.setMonth(x.getMonth() + n); d = iso(x); } } else d = addDays(today, Math.round(n * 7));
      add(m.index, m[0].length, d, m[0]);
    }
    // 下個月 5 號、下個月初、下個月
    const reNextMonth = new RegExp(`下個?月\\s*(?:(${NUM})\\s*(?:號|日)|(初|中|底))?`, 'g');
    while ((m = reNextMonth.exec(s))) {
      const x = at(today); x.setDate(1); x.setMonth(x.getMonth() + 1);
      let d = m[1] ? num(m[1]) : m[2] === '中' ? 15 : m[2] === '底' ? 25 : 1;
      if (!valid(x.getFullYear(), x.getMonth() + 1, d)) d = 28;
      x.setDate(d);
      add(m.index, m[0].length, iso(x), m[0]);
    }
    // 只講「28 號」：這個月的，已經過了就下個月
    const reDay = new RegExp(`(?:^|[^/月0-9０-９零〇一二兩三四五六七八九十])(${NUM})\\s*號`, 'g');
    while ((m = reDay.exec(s))) {
      const d = num(m[1]);
      if (!(d >= 1 && d <= 31)) continue;
      const covered = hits.some((h) => m.index >= h.index - 1 && m.index < h.end);
      if (covered) continue;
      const x = at(today);
      let y = x.getFullYear(); let mo = x.getMonth() + 1;
      if (!valid(y, mo, d) || iso(new Date(y, mo - 1, d)) < today) { mo += 1; if (mo > 12) { mo = 1; y += 1; } }
      if (valid(y, mo, d)) add(m.index, m[0].length, iso(new Date(y, mo - 1, d, 12)), m[0].trim());
    }
    hits.sort((a, b) => a.index - b.index);
    const last = hits[hits.length - 1];
    // 時間：下午兩點半、早上 10 點、14:30、三點十五分；跟在日期後面的優先
    let time = '';
    const reT = new RegExp(`(上午|早上|中午|下午|晚上)?\\s*(${NUM})\\s*(?:點|:|：)\\s*(半|${NUM})?\\s*分?`, 'g');
    let best = null;
    while ((m = reT.exec(s))) {
      if (/^\d{1,2}$/.test(m[2]) && /[/:：]/.test(s[m.index + m[0].length] || '')) continue;
      let h = num(m[2]);
      // 「週五三點」整串被當成「五三」：從後面往前找認得的鐘點（三）
      for (let k = 1; !(h >= 0 && h <= 23) && k < m[2].length; k += 1) h = num(m[2].slice(k));
      const mi = m[3] === '半' ? 30 : m[3] ? num(m[3]) : 0;
      if (!(h >= 0 && h <= 23 && mi >= 0 && mi < 60)) continue;
      if ((m[1] === '下午' || m[1] === '晚上') && h < 12) h += 12;
      if (m[1] === '中午' && h < 6) h += 12;
      if (!m[1] && h >= 1 && h <= 6) h += 12;   // 沒講上下午的一到六點：拜訪多半是下午
      const t = `${pad(h)}:${pad(mi)}`;
      if (!best || !last || m.index >= last.index) best = { t, index: m.index };
    }
    if (best) time = best.t;
    const meet = /約(?:到|了|好)?[^，。,]{0,8}(?:拜訪|過去|見面|碰面)|(?:再|會)?過去(?:拜訪|找他|談)|去拜訪/.test(s);
    return { date: last ? last.date : '', time, meet, said: last ? last.said : '' };
  }

  /* ---------------- 語音辨識 ---------------- */

  const Rec = () => global.SpeechRecognition || global.webkitSpeechRecognition || null;
  const supported = () => !!Rec();

  /**
   * 開始聽。onText(最終文字, 暫時文字)；回傳 stop()。
   * iPhone 的 continuous 不穩：停了自己重開，直到使用者按停。
   */
  function listen({ onText, onEnd, onError }) {
    const R = Rec();
    if (!R) throw new Error('這個瀏覽器不支援直接聽寫');
    let stopped = false;
    let rec = null;
    const start = () => {
      rec = new R();
      rec.lang = 'zh-TW';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        let fin = ''; let tmp = '';
        for (let i = e.resultIndex; i < e.results.length; i += 1) {
          const r = e.results[i];
          if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript;
        }
        if (onText) onText(fin, tmp);
      };
      rec.onerror = (e) => {
        if (e && (e.error === 'no-speech' || e.error === 'aborted')) return;
        stopped = true;
        if (onError) onError(e && e.error === 'not-allowed' ? '沒有允許用麥克風：到手機設定打開這個網站（或 Safari）的麥克風' : `聽寫停了（${(e && e.error) || '不明原因'}）`);
      };
      rec.onend = () => { if (!stopped) { try { start(); } catch (err) { stopped = true; if (onEnd) onEnd(); } } else if (onEnd) onEnd(); };
      rec.start();
    };
    start();
    return () => { stopped = true; try { rec.stop(); } catch (e) { /* 已經停了 */ } };
  }

  global.Voice = { num, parseWhen, supported, listen };
})(window);

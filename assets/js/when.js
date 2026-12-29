/*
 * 紀錄裡講到的時間點（版本 693）。使用者 2026/12/27 看了顧問會議的建議（把紀錄裡講到的時間點自動變成回撥日）：「好」。
 *
 * 訪談紀錄裡常寫「1月要買設備」「年後再說」「過半年再連絡」「12月下旬才會回來」——那是客戶自己講的時機，
 * 但日期欄沒改的話，下次聯絡日照舊是系統排的。這一支把這種「沒寫成日期的時間點」照字讀出來、換成哪一天該回撥。
 * 寫成日期的（10/20、下週三、明天）是 normalize.js 的 findFollowUp 在讀，這裡不重複。
 *
 * 照字找、不用 AI；沒把握的寧可不讀：
 *   1. 一句一句看（逗號、句號、換行、斜線切開），那一句要有「時間」：N月（初／中旬／下旬／底）、N-M月、N月N號、明年、年底、年初、
 *      Q1／第一季、年前／年後（農曆年）、下個月、月底、過半年、N個月後、N週後。
 *   2. 同一句還要看得出是「以後的事」：
 *      contact＝客戶說那時候再聯絡（再聯絡、再約、再說、才會回來…）→ 那段時間一開始就打。
 *      money  ＝那時候有用錢的事（要買設備、頭期款、撥款、增資、開工、到期…，而且有「要／會／預計／打算」這種字）→ 提前 LEAD_DAYS 天打，
 *               因為送件到撥款要時間；離現在太近就排一週後。
 *   3. 講過去的（去年、今年N月已經過了、剛…、…買的、成立）、否定的（不在、沒有、用不到）、講營業額／淡旺季的月份，都不算。
 *   4. 只寫月份沒寫年：還沒到的算今年；已經過了的要「六個月內」或明講再聯絡才算明年（十二月寫「11月撥款」是在講上個月）。
 *
 * 只負責讀，不改任何資料；要不要排、會不會蓋到自己填的日期，是 app.js 在管。
 */
(function (root) {
  'use strict';
  const LEAD_DAYS = 21;     // 用錢的事提前幾天打
  const SOON_DAYS = 7;      // 提前的那天已經過了／太近：排幾天後
  // 農曆初一（年前、年後用）
  const LNY = { 2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03', 2031: '2031-01-23', 2032: '2032-02-11' };

  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const monthEnd = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const addMonths = (iso, n) => {
    const y = +iso.slice(0, 4); const m = +iso.slice(5, 7) - 1 + n; const d = +iso.slice(8, 10);
    const yy = y + Math.floor(m / 12); const mm = ((m % 12) + 12) % 12 + 1;
    return isoOf(yy, mm, Math.min(d, monthEnd(yy, mm)));
  };
  const half = (s) => String(s || '').replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
  const CN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12, 半: 0.5 };
  const numOf = (s) => (CN[s] != null ? CN[s] : Number(s));

  const CONTACT_RE = /[再在].{0,3}(?:聯絡|連絡|聯繫|連繫|約|打|撥(?!款)|問|談|拜訪|追|查|討論|確認|申請)|再(?:說|看|試|去|找)|聯絡|連絡|聯繫|連繫|才會?回|才能?回|回來|回國|回台|才過|才有空|比較有空|跟他約|關心|跟進/;
  const AGREED_RE = /[再在].{0,2}(?:聯絡|連絡|聯繫|連繫|約|打(?!算)|拜訪)/;
  const STRONG_RE = /需要資金|資金需求|要用錢|用錢|用[的得]到|缺錢|資金缺口|周轉|週轉|到期|過期|期滿/;
  const NOUN_RE = /買(?!賣)|廠房|設備|機台|機器|進.{0,4}台|頭期款|門市|訂單|案子|案場|大案|工程款|標案|增資|撥款|資金|貸款|融資|額度|擴廠|擴產|擴建|拓展|展店|開工|進貨|備貨|裝潢|搬遷|遷廠|設廠|開.{0,5}[間家店]|機會|需求/;
  const MODAL_RE = /預計|打算|要|會|想|希望|確定|規劃|計畫|計劃|準備|才|可以|可能|應該/;
  const PAST_RE = /去年|前年|今年|金年|之前|以前|上次|當時|那時|剛|已經|買的|買下|做的|成立|設定|起租|核准|撥的|開始有|有去|有拜訪|拜訪過|營運/;
  const NEG_RE = /不在|不要|不想|沒有|不會|不用|不需要|用不到|沒打算|不打算|不考慮/;
  const SKIP_RE = /營業額|營收|收入|淡季|旺季|業績|出生|生日/;
  const LATER_RE = /屆時|到時候?再/;

  const PART = { 初: [1, 10], 上旬: [1, 10], 中: [11, 20], 中旬: [11, 20], 下旬: [21, 0], 底: [26, 0] };
  const QUARTER = { 1: 1, 2: 2, 3: 3, 4: 4, 一: 1, 二: 2, 三: 3, 四: 4 };

  /**
   * 一小句裡的時間：{ start, end, tok（原字）, level: 'day'｜'part'｜'month'｜'quarter'｜'year'｜'rel', far: 換到明年而且超過六個月 }；沒有或是過去的回 null
   */
  function period(c, logDate) {
    const Y = +logDate.slice(0, 4); const LM = +logDate.slice(5, 7);
    let m;
    const monthSpan = (y, mo, part) => {
      const p = PART[part] || [1, 0];
      return { start: isoOf(y, mo, p[0]), end: isoOf(y, mo, p[1] || monthEnd(y, mo)) };
    };
    // 過半年、半年後、N個月後、N週後、N天後
    m = /(?:過|等)?\s*(半|\d{1,2}|[一二兩三四五六])\s*(?:個)?\s*(年|月|週|周|禮拜|星期|天)\s*(?:之?後|再)/.exec(c);
    if (m && /[上下]/.test(c[m.index - 1] || '') && m[1] === '半') m = null;   // 「下半年再說」是下半年，不是半年後
    if (m && !(m[2] === '月' && !/個/.test(m[0]) && m[1] !== '半')) {
      const n = numOf(m[1]); const u = m[2];
      if (n > 0 && !(u === '年' && n > 2)) {
        const start = u === '年' ? addMonths(logDate, Math.round(n * 12)) : u === '月' ? addMonths(logDate, Math.round(n)) : u === '天' ? addDays(logDate, Math.round(n)) : addDays(logDate, Math.round(n * 7));
        if (u !== '月' || /個/.test(m[0])) return { start, end: addDays(start, u === '年' || u === '月' ? 14 : 3), tok: m[0], level: 'rel' };
      }
    }
    // 年前／年後（農曆年）：「10幾年前」「3年後」這種不是
    // 這個瀏覽器環境不用 lookbehind（舊版 Safari 不認得）：前面那個字自己看
    const reYear = /(過完?年|春節|年)\s*(之?前|之?後|完)|過完年/g;
    while ((m = reYear.exec(c))) {
      if (m[1] === '年' && m.index > 0 && /[\d幾多一二兩三四五六七八九十半今明去前後每近]/.test(c[m.index - 1])) continue;
      const cand = [LNY[Y], LNY[Y + 1]].filter(Boolean);
      const after = !m[2] || /後|完/.test(m[2]);
      // 年後：初一之後一週起算兩週；年前：初一之前 30 天到除夕
      for (const d of cand) {
        const span = after ? { start: addDays(d, 8), end: addDays(d, 22) } : { start: addDays(d, -30), end: addDays(d, -1) };
        if (span.end >= logDate) return { ...span, tok: m[0], level: 'part' };
      }
      return null;
    }
    // 下個月（初／中／底／N號）
    m = /下(下)?個?月(?:的?月?(初|中旬?|底|上旬|下旬)|(\d{1,2})\s*[號日])?/.exec(c);
    if (m) { m = [m[0], m[2], m[3], m[1]]; }
    if (m) {
      const nx = addMonths(`${logDate.slice(0, 8)}01`, m[3] ? 2 : 1); const y = +nx.slice(0, 4); const mo = +nx.slice(5, 7);
      if (m[2]) { const d = Math.min(+m[2], monthEnd(y, mo)); return { start: isoOf(y, mo, d), end: isoOf(y, mo, d), tok: m[0], level: 'day' }; }
      return { ...monthSpan(y, mo, m[1]), tok: m[0], level: m[1] ? 'part' : 'month' };
    }
    // Q1、第一季
    m = /(?:(明年度?|今年度?)\s*的?)?\s*(?:Q\s*([1-4])|第\s*([一二三四1-4])\s*季)/i.exec(c);
    if (m) {
      const q = QUARTER[m[2] || m[3]]; let y = /^明/.test(m[1] || '') ? Y + 1 : Y;
      if (!m[1] && isoOf(y, q * 3, monthEnd(y, q * 3)) < logDate) y += 1;
      const span = { start: isoOf(y, q * 3 - 2, 1), end: isoOf(y, q * 3, monthEnd(y, q * 3)) };
      return span.end < logDate ? null : { ...span, tok: m[0], level: 'quarter' };
    }
    // N月、N-M月、N月初、N月N號（可以帶 明年／今年／2027年）
    // 版本 735：「明年的6月」「來年／隔年6月」「6、7月」「六七月」也認；沒認「的」的時候十二月寫「明年的12月」會當成今年
    const reMonth = /(?:(明年度?|來年|隔年|今年度?|後年|(20\d{2})\s*年)\s*的?)?\s*(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*(?:([-~到至或、]?)\s*(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*)?月份?(?:(初|中旬?|底|上旬|下旬)|\s*(\d{1,2})\s*[號日])?/g;
    m = null;
    for (let x = reMonth.exec(c); x; x = reMonth.exec(c)) {
      const lead = x[0].length - x[0].replace(/^\s+/, '').length;
      const before = x[1] || lead ? '' : c[x.index - 1] || '';
      if (/[\d.\/個]/.test(before)) continue;   // 「112月」「3個月」「10/12月」這種不是月份
      if (x[5] && !x[4] && /\d/.test(x[3] + x[5])) continue;   // 沒寫「到」的只認國字「六七月」
      m = x; break;
    }
    if (m && !/^個/.test(c.slice(m.index + m[0].length))) {
      let m1 = numOf(m[3]); let m2 = m[5] ? numOf(m[5]) : 0;
      // 「1、6月再聯絡」多半是條列的編號，不是一月到六月；連著的兩個月（6、7月／六七月）才當範圍
      if (m2 && !/[-~到至或]/.test(m[4] || '') && m2 !== m1 + 1) { m1 = m2; m2 = 0; }
      if (m1 >= 1 && m1 <= 12 && (!m2 || (m2 >= 1 && m2 <= 12))) {
        let y; let far = false; const fixedYear = !!m[1];
        if (m[2]) y = +m[2];
        else if (/^[明來隔]/.test(m[1] || '')) y = Y + 1;
        else if (/^後/.test(m[1] || '')) y = Y + 2;
        else if (/^今/.test(m[1] || '')) y = Y;
        else {
          const lastMonth = m2 || m1;
          // 還沒過完的算今年（跨年的範圍「10-01月」看開頭那個月）
          y = (m2 && m2 < m1 ? m1 >= LM || m2 >= LM : lastMonth >= LM) ? Y : Y + 1;
          if (y === Y + 1 && (12 - LM + m1) > 6) far = true;
          if (m2 && m2 < m1 && m1 < LM && m2 >= LM) y = Y - 1;   // 一月寫「10-01月」：從去年十月開始
        }
        let span;
        if (m[7]) { const d = Math.min(+m[7], monthEnd(y, m1)); span = { start: isoOf(y, m1, d), end: isoOf(y, m1, d) }; }
        else span = monthSpan(y, m1, m[6]);
        if (m2 && !m[7]) { const y2 = m2 < m1 ? y + 1 : y; span.end = isoOf(y2, m2, monthEnd(y2, m2)); }
        if (span.end < logDate) return null;
        // 「5月後再看」「5月過後」「5月以後」：過了那個月才打 → 下個月一開始
        const aft = !m[7] && !m[6] && /^\s*(?:之後|過後|以後|後)/.exec(c.slice(m.index + m[0].length));
        if (aft) { const nx = addDays(span.end, 1); return { start: nx, end: addDays(nx, 20), tok: m[0].trim() + aft[0], level: 'month', far }; }
        return { ...span, tok: m[0].trim(), level: m[7] ? 'day' : m[6] ? 'part' : 'month', far };
      }
    }
    // 月底、月初（沒寫哪個月）
    const reEnd = /月(底|初)/g;
    m = null;
    for (let x = reEnd.exec(c); x; x = reEnd.exec(c)) { if (!(x.index > 0 && /[個下\d一二三四五六七八九十]/.test(c[x.index - 1]))) { m = x; break; } }
    if (m) {
      if (m[1] === '底') { const y = Y; const span = monthSpan(y, LM, '底'); if (span.end >= logDate) return { ...span, tok: m[0], level: 'part' }; }
      const nx = addMonths(`${logDate.slice(0, 8)}01`, 1);
      return { ...monthSpan(+nx.slice(0, 4), +nx.slice(5, 7), m[1]), tok: m[0], level: 'part' };
    }
    // 年底、年初、下半年、明年
    m = /(?:(明年度?)\s*的?)?\s*年(底|初)/.exec(c);
    if (m && !/[\d幾多]$/.test(c.slice(0, m.index + (m[1] ? m[1].length : 0)))) {
      const next = !!m[1];
      if (m[2] === '底') { const y = next ? Y + 1 : Y; return { start: isoOf(y, 12, 15), end: isoOf(y, 12, 31), tok: m[0], level: 'part' }; }
      return { start: isoOf(Y + 1, 1, 1), end: isoOf(Y + 1, 1, 31), tok: m[0], level: 'month' };
    }
    m = /(?:(明年度?)\s*的?)?\s*年中/.exec(c);
    if (m && !/[\d幾多]$/.test(c.slice(0, m.index))) { let y = m[1] ? Y + 1 : Y; if (isoOf(y, 7, 31) < logDate) y += 1; return { start: isoOf(y, 6, 15), end: isoOf(y, 7, 31), tok: m[0], level: 'part' }; }
    m = /暑假\s*(?:之後|過後|以後|後|完|結束)/.exec(c);
    if (m) { const y = isoOf(Y, 9, 20) < logDate ? Y + 1 : Y; return { start: isoOf(y, 9, 1), end: isoOf(y, 9, 20), tok: m[0], level: 'part' }; }
    m = /(?:(明年度?)\s*的?)?\s*下半年/.exec(c);
    if (m) { const y = m[1] || LM >= 7 ? Y + 1 : Y; return { start: isoOf(y, 7, 1), end: isoOf(y, 12, 31), tok: m[0], level: 'quarter' }; }
    m = /明年度?/.exec(c);
    if (m) return { start: isoOf(Y + 1, 1, 1), end: isoOf(Y + 1, 12, 31), tok: m[0], level: 'year' };
    return null;
  }

  const SPLIT_RE = /[，,。；;！!？?\n\r()（）]+|\s+\/\s+|\//;
  const trimSay = (s, max) => {
    let t = String(s || '').replace(/\s+/g, ' ').trim().replace(/^\d{1,2}[.、]\s*(?=\D)/, '').replace(/^(但是|可是|不過|而且|然後|另外|但|且|他說|說)\s*/, '');
    if (t.length > max) t = `${t.slice(0, max).replace(/[、，,\s]+$/, '')}…`;
    return t;
  };

  /**
   * 一則紀錄裡讀得到的時間點（照出現的順序）。
   * @param text 紀錄內容
   * @param logDate 'YYYY-MM-DD' 這則是哪天寫的
   * @returns [{ kind: 'contact'｜'money', start, end, level, tok, say（那一句原話）}]
   */
  function scan(text, logDate) {
    const out = [];
    if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(String(logDate || ''))) return out;
    const cs = half(String(text).slice(0, 4000)).split(SPLIT_RE).map((x) => x.trim()).filter(Boolean);
    let loose = null;   // 有時間、但那一句看不出是以後的事：後面接「屆時再聯絡」才算
    cs.forEach((c) => {
      if (c.length > 80) { loose = null; return; }
      const p = period(c, logDate);
      if (!p) {
        if (loose && LATER_RE.test(c) && c.length <= 16) { out.push({ kind: 'contact', ...loose.p, say: trimSay(`${loose.c}，${c}`, 44) }); loose = null; }
        return;
      }
      loose = null;
      if (SKIP_RE.test(c) || NEG_RE.test(c)) return;
      const contact = CONTACT_RE.test(c);
      const past = PAST_RE.test(c);
      if (past && !contact) return;
      const money = !past && (STRONG_RE.test(c) || (NOUN_RE.test(c) && MODAL_RE.test(c.replace(p.tok, ''))));
      if (p.far && !contact && !(money && MODAL_RE.test(c.replace(p.tok, '')))) return;
      const base = { start: p.start, end: p.end, level: p.level, tok: p.tok };
      /*
       * 整句只寫了時間（版本 695；使用者 2026/12/27 打「5月在聯絡」沒看到日期跟著變：「請改進」，順便補口語寫法）：
       * 「等5月」「5月吧」「明年5月」「年後」「3個月後」——記錄欄裡單獨寫一個以後的時間，就是那時候再打。去掉時間與語助詞後沒剩別的字才算。
       */
      const bare = !past && c.length <= 10 && !c.replace(p.tok, '').replace(/[等到約大概左右吧了啦喔哦再才就先好的說看以之過後\s~～.…]/g, '');
      if (!contact && !money && bare) { out.push({ kind: 'contact', ...base, say: trimSay(c, 44) }); return; }
      if (!contact && !money) { loose = { p: base, c }; return; }
      out.push({ kind: money ? 'money' : 'contact', ...base, say: trimSay(c, 44), ...(money && contact ? { both: true } : {}) });
    });
    return out;
  }

  /** 簡單的雜湊：同一家每次都分到同一天（「明年再聯絡」的不要全部擠在開工第一天） */
  const hash = (s) => { let h = 0; const t = String(s || ''); for (let i = 0; i < t.length; i += 1) h = (h * 31 + t.charCodeAt(i)) % 9973; return h; };

  /**
   * 這個時間點該哪一天回撥（還沒換成上班日）。
   * contact：那段時間一開始；寫的那天已經在那段時間裡 → 一週後（不超過那段時間的最後一天）。只講「明年」的分散在一月前兩週。
   * money：提前 LEAD_DAYS 天；那天離寫的那天不到一週 → 一週後（不超過那段時間的最後一天）。
   */
  function dayFor(hit, logDate, key) {
    if (!hit) return '';
    const soon = addDays(logDate, SOON_DAYS);
    let iso;
    if (hit.kind === 'money' && !hit.both) {
      const lead = addDays(hit.start, -LEAD_DAYS);
      iso = lead >= soon ? lead : soon;
    } else if (hit.level === 'year') iso = addDays(hit.start, 3 + (hash(key) % 12));
    else if (hit.level === 'day') iso = hit.start;
    else iso = hit.start > logDate ? hit.start : soon;
    if (iso > hit.end) iso = hit.end;
    if (iso <= logDate) iso = addDays(logDate, 1);
    return iso;
  }

  /**
   * 一則紀錄最後採用哪一個時間點：最早該打的那個。
   * 但有寫明哪個月「再聯絡／再約」的，以那句為準（版本 735）：「7-8月開始規劃資金…9月再連絡約訪」是約好九月打，不要照規劃資金提前到六月。
   * @returns null｜{ iso（還沒換成上班日）, kind, say, tok, start, end }
   */
  function pick(text, logDate, key) {
    let best = null;
    const hits = scan(text, logDate);
    const said = hits.filter((h) => h.level !== 'year' && AGREED_RE.test(h.say) && (h.kind === 'contact' || h.both));
    (said.length ? said : hits).forEach((h) => { const iso = dayFor(h, logDate, key); if (iso && (!best || iso < best.iso)) best = { iso, kind: h.kind, say: h.say, tok: h.tok, start: h.start, end: h.end }; });
    return best;
  }

  const api = { scan, pick, dayFor, period, LEAD_DAYS, SOON_DAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.When = api;
})(typeof window !== 'undefined' ? window : globalThis);

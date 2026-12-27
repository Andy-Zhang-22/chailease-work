/*
 * 「能不能做」（版本 666）。使用者 2026/12/25 教了一套承作規則，要名單上每一家標出能不能做、大概什麼條件。
 *
 * 規則本身不寫在這裡（repo 是公開的）：存在會同步的設定 fit-rules（使用者的雲端硬碟），後台用 feed-drive.mjs --fit-rules 寫。
 * 這一支只是「照設定判斷」的機器：設定沒有就什麼都不顯示。設定只當資料用——字只當文字顯示，條件只認下面固定的幾種。
 *
 * 設定的樣子：
 *   { v: 1, ratio: 0.1, creditCap: 0, heads: { ok, cond, no }, foot,
 *     rules: [ { if: 條件, level: 'cond'｜'no', badge, quiet（卡片上不標，別處已經標了）, lines: [ { if, cap, text } ], ask: [字] } ],
 *     base:  { sum: [ { if, text } ], lines: [ { if, cap, text } ], ask: [字] } }
 * 條件（全部成立才算）：capMin／capMax（資本額仟元，含／未達）、dealing（有沒有中租往來）、text／textNot（往來那句話對得上／對不上的正規式）、mine（是不是自己成交過的客戶）、
 *   risk（對警示籤的正規式）、flag（有這個記號）、groupMin／groupMax（同老闆幾家，含）、revenue（營業額填了沒）。
 * 字裡可以放 {capital} {revenue} {credit} {group}：資本額、營業額、營業額 × ratio（超過 creditCap 就寫 creditCap）、同老闆幾家。
 * 結果：最重的等級當結論（no ＞ cond ＞ ok）；有 no 的只列 no 那幾條的說明，其他照順序全列，最後接 base。
 *
 * 讀訪談紀錄（版本 668；使用者 2026/12/26：「我的紀錄內容裡通常都會寫這些完整的資訊在裡面，因此我希望系統能自動判讀內容」——不在記錄欄加格子）：
 * 設定多一段 read（舊版程式看不懂就略過）：
 *   read: { cap: '紀錄寫的：', days: 只看幾天內的紀錄（0＝全部）,
 *     slots: [ { key, cap, kind: 'amount'｜'text'｜'flag', re: 找這句的正規式, not: 同一句有這個就不算, side: 'after'（預設，金額在關鍵字後面）｜'any', gap: 金額離關鍵字最多幾個字, max: 顯示幾個字 } ],
 *     rules: [ 跟上面 rules 同一個樣子 ] }
 * 怎麼讀：紀錄從新到舊、一句一句看（逗號、句號、換行切開），同一個 key 取最新那一則第一句對得上的；對不上就沒有，不猜。
 *   amount＝那一句裡關鍵字旁邊的金額（萬、千萬、億、E 都換成仟元；外幣不算）；text＝把那一整句照原文引用（版本 686：括號裡的逗號不切、太長在頓號邊收尾加「…」、括號補成對，顯示時加「」）；flag＝只記有這回事。
 *   amount 的格子可以給 mul（版本 692）：讀到的金額乘上它，例如「月營收」那一格給 12 換成一年；「2000-3000萬」這種範圍取中間。
 *   key 叫 rev 的是紀錄寫的營業額：自己沒填營業額時拿它來算額度。key 叫 ask 的是客戶開口要的金額。
 * 條件多三種：note／noteNot（紀錄有／沒有讀到這個 key，可以給陣列）、askOver（true＝開口的金額超過營業額 × ratio；false＝沒超過；兩個數字缺一個就都不成立）。
 * 字裡多 {ask}（開口的金額）、{revsrc}（營業額是紀錄寫的就是「（紀錄寫的）」）、{note:key}（那一句）。結果多 read: [[cap, 字, 紀錄日期]]。
 */
(function (root) {
  'use strict';
  const KEY = 'fit-rules';
  const LEVELS = ['ok', 'cond', 'no'];
  const cut = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  const num = (x) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? n : 0; };
  const fmtK = (n) => Math.round(n).toLocaleString('en-US');
  const reOf = (s) => { const t = String(s || ''); if (!t || t.length > 200) return null; try { return new RegExp(t); } catch (e) { return null; } };

  // ── 讀訪談紀錄（版本 668）──
  const CN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  const UNIT = { 億: 100000, E: 100000, e: 100000, 千萬: 10000, 仟萬: 10000, 百萬: 1000, 萬: 10, 仟: 1, 千: 1, K: 1, k: 1 };
  const AMOUNT_RE = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|[一二兩三四五六七八九十])\s*(億|千萬|仟萬|百萬|萬|仟|千|[EeKk](?![A-Za-z]))(\s*(?:元)?\s*(?:美金|美元|美|USD|歐元|日圓|日幣|人民幣|港幣))?/g;
  /** 一句話裡的金額，換成仟元：[{ v, at, end }]。外幣、0 的不算；「1.1000萬」這種條列編號黏著的只取後面那個數字 */
  function amounts(text) {
    const out = []; const t = String(text || ''); let m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(t))) {
      if (m[3]) continue;
      let raw = m[1]; let at = m.index;
      const li = /^(\d)\.(\d{3,})$/.exec(raw);
      if (li) { raw = li[2]; at += 2; }
      let n = CN[raw] != null ? CN[raw] : Number(raw.replace(/,/g, ''));
      // 「1E3」「2萬5」＝1.3 億、2.5 萬：單位後面緊跟一個數字、後面不是別的數字或單位
      const tail = /^(\d)(?![\d.,]|\s*[萬億仟千EeKk%％期年月日間家台個筆件])/.exec(t.slice(m.index + m[0].length));
      if (tail && CN[raw] == null && !/\./.test(raw)) { n += Number(tail[1]) / 10; AMOUNT_RE.lastIndex += 1; }
      const v = Math.round(n * UNIT[m[2]]);
      if (!(Number.isFinite(v) && v > 0)) continue;
      const end = AMOUNT_RE.lastIndex > m.index + m[0].length ? AMOUNT_RE.lastIndex : m.index + m[0].length;
      /*
       * 範圍取中間（版本 692；使用者 2026/12/27 問「2000-3000萬呢」）：「2000-3000萬」「0.2-0.3E」前面那個數字沒寫單位，跟後面同一個單位；
       * 「2000萬~3000萬」兩個都有單位。前面要比後面小才算範圍（「10-3000萬」這種不是）。
       */
      const prev = out[out.length - 1];
      const between = prev ? t.slice(prev.end, at) : '';
      if (prev && !prev.range && /^\s*[-~～—–到至]\s*$/.test(between) && prev.v < v) { prev.v = Math.round((prev.v + v) / 2); prev.end = end; prev.range = true; continue; }
      const lo = /(?:^|[^\d.,\/])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*[-~～—–到至]\s*$/.exec(t.slice(0, at));
      const loN = lo ? Number(lo[1].replace(/,/g, '')) : 0;
      if (lo && CN[raw] == null && !li && loN > 0 && loN < n) { out.push({ v: Math.round((loN * UNIT[m[2]] + v) / 2), at: at - lo[0].length + (/^\d/.test(lo[0]) ? 0 : 1), end, range: true }); continue; }
      out.push({ v, at, end });
    }
    return out;
  }
  const SPLIT_RE = /[，,。；;！!？?\n\r]+|\s+\/\s+/;
  const OPEN = { '(': ')', '（': '）', '「': '」', '『': '』', '【': '】' };
  const CLOSE = new Set(Object.values(OPEN));
  /**
   * 切成一句一句：[{ c: 用來比對的那一小句, say: 顯示用的整句 }]。
   * 比對照舊用逗號、句號切開的小句；顯示用「括號裡的逗號不切」的整句（版本 686：原本拿小句去顯示，括號只剩一半、話也斷在半句）。
   * 括號一直沒收（寫的人漏打）時，到換行就當它收了。
   */
  function clauses(text) {
    const t = String(text || ''); const segs = []; let depth = 0; let from = 0;
    for (let i = 0; i < t.length; i += 1) {
      const ch = t[i];
      if (OPEN[ch]) depth += 1;
      else if (CLOSE.has(ch)) depth = Math.max(0, depth - 1);
      const nl = ch === '\n' || ch === '\r';
      if (nl || (depth === 0 && /[，,。；;！!？?]/.test(ch)) || (depth === 0 && ch === '/' && /\s/.test(t[i - 1] || '') && /\s/.test(t[i + 1] || ''))) { segs.push(t.slice(from, i)); from = i + 1; if (nl) depth = 0; }
    }
    segs.push(t.slice(from));
    const out = [];
    segs.forEach((seg) => { const say = seg.trim(); if (!say) return; seg.split(SPLIT_RE).map((x) => x.trim()).filter(Boolean).forEach((c) => out.push({ c, say })); });
    return out;
  }
  /** 顯示用：拿掉開頭的條列編號與轉折詞；太長就在頓號、括號邊收尾加「…」；括號補成對 */
  function tidy(say, max) {
    let t = String(say || '').replace(/\s+/g, ' ').trim().replace(/^\d{1,2}[.、]\s*(?=\D|\d{3})/, '').replace(/^(但是|可是|不過|而且|然後|另外|但|且)\s*/, '');
    if (t.length > max) {
      let k = max;
      for (let i = max; i > max * 0.6; i -= 1) { if (/[、，,(（]/.test(t[i])) { k = i; break; } }
      t = `${t.slice(0, k).replace(/[、，,(（\s]+$/, '')}…`;
    }
    const stack = [];
    for (const ch of t) { if (OPEN[ch]) stack.push(OPEN[ch]); else if (CLOSE.has(ch)) { if (stack[stack.length - 1] === ch) stack.pop(); } }
    return t + stack.reverse().join('');
  }
  function slotHit(slot, clause, say) {
    if (slot.not && slot.not.test(clause)) return null;
    const m = slot.re.exec(clause);
    if (!m) return null;
    if (slot.kind !== 'amount') return { text: tidy(say || clause, slot.max) };
    const from = m.index; const to = m.index + m[0].length;
    let best = null;
    amounts(clause).forEach((a) => {
      const d = a.at >= to ? a.at - to : a.end <= from ? (slot.side === 'any' ? from - a.end : -1) : (a.at >= from ? 0 : -1);
      if (d < 0 || d > slot.gap) return;
      if (!best || d < best.d) best = { d, v: a.v };
    });
    return best ? { value: Math.round(best.v * (slot.mul || 1)), text: tidy(say || clause, slot.max), ...(slot.mul ? { mul: slot.mul } : {}) } : null;
  }
  /**
   * @param cfg parse() 的結果
   * @param logs [{ date: 'YYYY-MM-DD', text }]（順序不拘）
   * @param today 'YYYY-MM-DD'（有設 days 才用得到）
   * @returns {} ｜ { key: { value（仟元，amount 才有）, text, date } }
   */
  function read(cfg, logs, today) {
    const out = {};
    if (!cfg || !cfg.read || !cfg.read.slots.length || !Array.isArray(logs)) return out;
    let list = logs.filter((l) => l && l.text).map((l) => ({ date: String(l.date || '').slice(0, 10), text: String(l.text).slice(0, 4000) }));
    if (cfg.read.days && /^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) {
      const min = new Date(Date.parse(`${today}T00:00:00Z`) - cfg.read.days * 86400000).toISOString().slice(0, 10);
      list = list.filter((l) => l.date >= min);
    }
    list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    for (const l of list.slice(0, 60)) {
      const cs = clauses(l.text);
      cfg.read.slots.forEach((slot) => {
        if (out[slot.key]) return;
        for (const { c, say } of cs) { const h = slotHit(slot, c, say); if (h) { out[slot.key] = { ...h, date: l.date, cap: slot.cap, kind: slot.kind }; break; } }
      });
    }
    return out;
  }

  /** 把設定整理成固定的樣子；格式不對回 null */
  function parse(raw) {
    let j = raw;
    if (typeof raw === 'string') { try { j = JSON.parse(raw || 'null'); } catch (e) { return null; } }
    if (!j || typeof j !== 'object' || !Array.isArray(j.rules)) return null;
    const cond = (c) => {
      const o = {};
      if (!c || typeof c !== 'object') return o;
      if (num(c.capMin)) o.capMin = num(c.capMin);
      if (num(c.capMax)) o.capMax = num(c.capMax);
      if (typeof c.dealing === 'boolean') o.dealing = c.dealing;
      if (typeof c.revenue === 'boolean') o.revenue = c.revenue;
      if (c.text) { o.text = reOf(c.text); if (!o.text) o.never = true; }
      if (c.textNot) { o.textNot = reOf(c.textNot); if (!o.textNot) o.never = true; }
      if (typeof c.mine === 'boolean') o.mine = c.mine;
      if (c.risk) { o.risk = reOf(c.risk); if (!o.risk) o.never = true; }
      if (c.flag) o.flag = cut(c.flag, 40);
      if (num(c.groupMin)) o.groupMin = num(c.groupMin);
      if (num(c.groupMax)) o.groupMax = num(c.groupMax);
      const keys = (x) => (Array.isArray(x) ? x : [x]).map((k) => cut(k, 20)).filter(Boolean).slice(0, 6);
      if (c.note) o.note = keys(c.note);
      if (c.noteNot) o.noteNot = keys(c.noteNot);
      if (typeof c.askOver === 'boolean') o.askOver = c.askOver;
      return o;
    };
    const lines = (a) => (Array.isArray(a) ? a : []).slice(0, 12).map((l) => ({ if: cond(l && l.if), cap: cut(l && l.cap, 20), text: cut(l && l.text, 160) })).filter((l) => l.text);
    const asks = (a) => (Array.isArray(a) ? a : []).slice(0, 12).map((s) => cut(s, 60)).filter(Boolean);
    const heads = {};
    LEVELS.forEach((k) => { heads[k] = cut(j.heads && j.heads[k], 24); });
    if (!heads.ok || !heads.cond || !heads.no) return null;
    const base = j.base && typeof j.base === 'object' ? j.base : {};
    const rule = (r) => ({ if: cond(r && r.if), level: r && r.level === 'no' ? 'no' : 'cond', badge: cut(r && r.badge, 30), quiet: !!(r && r.quiet), lines: lines(r && r.lines), ask: asks(r && r.ask) });
    // 讀訪談紀錄的設定（版本 668）：正規式壞掉的那一格整格不用
    const rd = j.read && typeof j.read === 'object' ? j.read : {};
    const slots = (Array.isArray(rd.slots) ? rd.slots : []).slice(0, 40).map((x) => {
      if (!x || typeof x !== 'object') return null;
      const re = reOf(x.re); const key = cut(x.key, 20);
      if (!re || !key) return null;
      if (x.not && !reOf(x.not)) return null;
      return { key, cap: cut(x.cap, 12), kind: x.kind === 'amount' || x.kind === 'flag' ? x.kind : 'text', re, not: x.not ? reOf(x.not) : null, side: x.side === 'any' ? 'any' : 'after', gap: Math.min(num(x.gap) || 12, 40), max: Math.min(num(x.max) || 44, 80), mul: Math.min(num(x.mul), 100) };
    }).filter(Boolean);
    return {
      ratio: num(j.ratio), creditCap: num(j.creditCap), heads, foot: cut(j.foot, 80),
      rules: [...j.rules.slice(0, 40).map(rule), ...(slots.length && Array.isArray(rd.rules) ? rd.rules.slice(0, 40).map(rule) : [])],
      base: { sum: lines(base.sum), lines: lines(base.lines), ask: asks(base.ask) },
      read: { cap: cut(rd.cap, 16) || '紀錄寫的：', days: num(rd.days), slots },
    };
  }

  function hit(c, f) {
    if (c.never) return false;
    if (c.capMin && !(f.capital && f.capital >= c.capMin)) return false;
    if (c.capMax && !(f.capital && f.capital < c.capMax)) return false;
    if ('dealing' in c && !!f.dealing !== c.dealing) return false;
    if ('revenue' in c && (f.revenue > 0) !== c.revenue) return false;
    if (c.text && !c.text.test(f.text || '')) return false;
    if (c.textNot && c.textNot.test(f.text || '')) return false;
    if ('mine' in c && !!f.mine !== c.mine) return false;
    if (c.risk && !(f.risks || []).some((x) => c.risk.test(String(x)))) return false;
    if (c.flag && !(f.flags || []).includes(c.flag)) return false;
    if (c.groupMin && !((f.group || 0) >= c.groupMin)) return false;
    if (c.groupMax && !((f.group || 0) <= c.groupMax)) return false;
    const notes = f.notes || {};
    if (c.note && !c.note.every((k) => notes[k])) return false;
    if (c.noteNot && c.noteNot.some((k) => notes[k])) return false;
    if ('askOver' in c) { if (!(f.ask > 0 && f.limit > 0) || (f.ask > f.limit) !== c.askOver) return false; }
    return true;
  }

  /**
   * @param cfg parse() 的結果
   * @param f { capital 仟元, revenue 仟元, dealing, mine, text, risks: [字], flags: [字], group, notes: read() 的結果（可以不給） }
   * @returns null｜{ level, head, sum, badges: [{ text, level }], lines: [[cap, text]], ask: [字], foot, read: [[cap, 字, 日期]] }
   */
  function evaluate(cfg, f0) {
    if (!cfg || !f0) return null;
    const notes = f0.notes && typeof f0.notes === 'object' ? f0.notes : {};
    const noteRev = !(f0.revenue > 0) && notes.rev && notes.rev.value > 0;   // 自己沒填營業額：用紀錄寫的
    const f = { ...f0, notes, revenue: f0.revenue > 0 ? f0.revenue : noteRev ? notes.rev.value : 0 };
    const credit = f.revenue > 0 && cfg.ratio ? (cfg.creditCap ? Math.min(f.revenue * cfg.ratio, cfg.creditCap) : f.revenue * cfg.ratio) : 0;
    f.ask = notes.ask && notes.ask.value > 0 ? notes.ask.value : 0; f.limit = credit;
    const vars = { capital: f.capital ? fmtK(f.capital) : '', revenue: f.revenue ? fmtK(f.revenue) : '', credit: credit ? fmtK(credit) : '', group: f.group ? String(f.group) : '', ask: f.ask ? fmtK(f.ask) : '', revsrc: noteRev ? '（紀錄寫的）' : '' };
    const fill = (t) => t.replace(/\{(capital|revenue|credit|group|ask|revsrc)\}/g, (m, k) => vars[k]).replace(/\{note:([^}]{1,20})\}/g, (m, k) => (notes[k] ? notes[k].text : ''));
    const pick = (ls) => ls.filter((l) => hit(l.if, f)).map((l) => [l.cap, fill(l.text)]);
    let hits = cfg.rules.filter((r) => hit(r.if, f));
    const level = hits.some((r) => r.level === 'no') ? 'no' : hits.length ? 'cond' : 'ok';
    if (level === 'no') hits = hits.filter((r) => r.level === 'no');
    const out = { level, head: cfg.heads[level], sum: '', badges: [], lines: [], ask: [], foot: cfg.foot, read: [], readCap: cfg.read ? cfg.read.cap : '' };
    // 紀錄讀到的（版本 668）：照設定的順序列；同一句話不重複列；flag 只給規則用
    if (cfg.read) {
      const seen = new Set();
      cfg.read.slots.forEach((s) => {
        const n = notes[s.key];
        if (!n || s.kind === 'flag' || !s.cap || seen.has(s.key)) return;
        seen.add(s.key);
        // 整句的照原文引用（版本 686；使用者看到「用在 但用途還沒明確(推敲是…」：「看不懂」）——標題是名詞、後面是他自己寫的那句，不硬接成一句話
        const text = s.kind === 'amount' ? `${fmtK(n.value)} 仟` : `「${n.text}」`;
        if (s.kind !== 'amount' && out.read.some((x) => x[1] === text)) return;
        out.read.push([s.cap, text, n.date || '']);
      });
    }
    hits.forEach((r) => {
      if (r.badge) out.badges.push({ text: fill(r.badge), level: r.level, quiet: r.quiet });
      out.lines.push(...pick(r.lines));
      r.ask.forEach((a) => { if (!out.ask.includes(a)) out.ask.push(a); });
    });
    if (level !== 'no') {
      out.lines.push(...pick(cfg.base.lines));
      cfg.base.ask.forEach((a) => { if (!out.ask.includes(a)) out.ask.push(a); });
    }
    if (level === 'ok') { const s = pick(cfg.base.sum)[0]; out.sum = s ? s[1] : ''; }
    else out.sum = out.badges.map((b) => b.text).join('；');
    return out;
  }

  // 網站上用的：設定從 localStorage 讀（Store.setSetting 會同步），字串沒變就不重解
  let cache = { raw: null, cfg: null };
  function config() {
    let raw = '';
    try { raw = root.localStorage.getItem(KEY) || ''; } catch (e) { raw = ''; }
    if (raw !== cache.raw) cache = { raw, cfg: raw ? parse(raw) : null };
    return cache.cfg;
  }
  const of = (facts) => evaluate(config(), facts);
  const readOf = (logs, today) => read(config(), logs, today);
  const reads = () => { const c = config(); return !!(c && c.read && c.read.slots.length); };

  // 設定裡要從紀錄找的每一格的標題（版本 682：送件資料包用來列「紀錄裡還沒寫到的」）；只記有無的那種不算
  const slotCaps = () => { const c = config(); const seen = new Set(); return c && c.read ? c.read.slots.filter((x) => x.kind !== 'flag' && x.cap && !seen.has(x.key) && seen.add(x.key)).map((x) => x.cap) : []; };

  const api = { KEY, parse, evaluate, of, read, readOf, reads, slotCaps, amounts, ready: () => !!config() };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fit = api;
})(typeof window !== 'undefined' ? window : globalThis);

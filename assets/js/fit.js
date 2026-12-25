/*
 * 「能不能做」（版本 664）。使用者 2026/12/25 教了一套承作規則，要名單上每一家標出能不能做、大概什麼條件。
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
 */
(function (root) {
  'use strict';
  const KEY = 'fit-rules';
  const LEVELS = ['ok', 'cond', 'no'];
  const cut = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  const num = (x) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? n : 0; };
  const fmtK = (n) => Math.round(n).toLocaleString('en-US');
  const reOf = (s) => { const t = String(s || ''); if (!t || t.length > 200) return null; try { return new RegExp(t); } catch (e) { return null; } };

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
      return o;
    };
    const lines = (a) => (Array.isArray(a) ? a : []).slice(0, 12).map((l) => ({ if: cond(l && l.if), cap: cut(l && l.cap, 20), text: cut(l && l.text, 160) })).filter((l) => l.text);
    const asks = (a) => (Array.isArray(a) ? a : []).slice(0, 12).map((s) => cut(s, 60)).filter(Boolean);
    const heads = {};
    LEVELS.forEach((k) => { heads[k] = cut(j.heads && j.heads[k], 24); });
    if (!heads.ok || !heads.cond || !heads.no) return null;
    const base = j.base && typeof j.base === 'object' ? j.base : {};
    return {
      ratio: num(j.ratio), creditCap: num(j.creditCap), heads, foot: cut(j.foot, 80),
      rules: j.rules.slice(0, 40).map((r) => ({ if: cond(r && r.if), level: r && r.level === 'no' ? 'no' : 'cond', badge: cut(r && r.badge, 30), quiet: !!(r && r.quiet), lines: lines(r && r.lines), ask: asks(r && r.ask) })),
      base: { sum: lines(base.sum), lines: lines(base.lines), ask: asks(base.ask) },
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
    return true;
  }

  /**
   * @param cfg parse() 的結果
   * @param f { capital 仟元, revenue 仟元, dealing, mine, text, risks: [字], flags: [字], group }
   * @returns null｜{ level, head, sum, badges: [{ text, level }], lines: [[cap, text]], ask: [字], foot }
   */
  function evaluate(cfg, f) {
    if (!cfg || !f) return null;
    const credit = f.revenue > 0 && cfg.ratio ? (cfg.creditCap ? Math.min(f.revenue * cfg.ratio, cfg.creditCap) : f.revenue * cfg.ratio) : 0;
    const vars = { capital: f.capital ? fmtK(f.capital) : '', revenue: f.revenue ? fmtK(f.revenue) : '', credit: credit ? fmtK(credit) : '', group: f.group ? String(f.group) : '' };
    const fill = (t) => t.replace(/\{(capital|revenue|credit|group)\}/g, (m, k) => vars[k]);
    const pick = (ls) => ls.filter((l) => hit(l.if, f)).map((l) => [l.cap, fill(l.text)]);
    let hits = cfg.rules.filter((r) => hit(r.if, f));
    const level = hits.some((r) => r.level === 'no') ? 'no' : hits.length ? 'cond' : 'ok';
    if (level === 'no') hits = hits.filter((r) => r.level === 'no');
    const out = { level, head: cfg.heads[level], sum: '', badges: [], lines: [], ask: [], foot: cfg.foot };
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

  const api = { KEY, parse, evaluate, of, ready: () => !!config() };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fit = api;
})(typeof window !== 'undefined' ? window : globalThis);

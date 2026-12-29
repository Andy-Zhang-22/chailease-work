/**
 * 歐噴資料庫的其他資料（版本 536）→ leads/openfun/index.json。
 *
 * 使用者 12/08：「還有什麼歐噴能做的」→ 列了五項（公司變更歷程、全國勞動違規、破產清算／重大欠稅／金管會裁罰、預售屋建案、縣市補助）→「都做」。
 * 這支做後面四項（變更歷程在 tools/fetch-changes.mjs）。都要 repo secret OPENFUN_TOKEN，資料集與欄位在 Actions 上探路確認過（12/08）。
 *
 *   剔除用（網站標「⚠ 」開頭的籤，每日新名單看到就剔除，跟 leads/exclusion 同一套）：
 *     wage     違反勞動法令（勞動部，全國，tw.gov.mol~txn~labor-sanction）：勞動基準法第 22／23 條（欠薪、遲發薪）、近 3 年、有統編的。
 *              leads/exclusion 只有臺北、新北兩個勞工局的檔，這份補上桃園與其他單位。
 *     arrears  全國重大欠稅名單（財政部，tw.gov.mof~txn~major-tax-arrears）：營利事業；沒有統編，用名稱對 g0v。
 *     court    法院公告（司法院，tw.gov.judicial~txn~court-notice）：宣告破產、選派或解任清算人；沒有統編，用名稱對 g0v。
 *     fsc      金管會重大裁罰（tw.gov.fsc~txn~major-sanction）：近 3 年，有統編。
 *   找名單的籤（不改排序、不算需求證據；只留北北桃、資本額 500 萬～未達 5 億、成立 15 年內、存續的）：
 *     presale  預售屋備查建案（內政部，tw.gov.moi.land~ref~plvr-presale-filing）：北北桃、近一年申報的建案，起造人是公司的；用名稱對 g0v。
 *     grants   縣市對民間團體補（捐）助（tw.openfun~txn~tw-country-grants）：臺北、新北、桃園，今年與去年，補助對象對得到統編的。
 * 寫 { generatedAt, counts, wage, arrears, court, fsc, presale, grants }（只有統編、日期、種類；記錄只印筆數）。
 *
 * 版本 744（12/30 欠薪 4,414 家、縣市補助 525 家變成 0）：歐噴的 fields 參數不再收「….統一編號」這種欄位，給了就忽略、只在回應的 warnings 提一句。
 *   現在不帶 fields（整筆拿）；回應有 warnings 就當抓不到。某一項從有變成 0、或少掉一半以上，沿用上次的並把這次標成失敗，其他項照樣更新。
 *
 * 用法：node tools/fetch-openfun.mjs [--out leads] [--dry] [--only wage,grants] [--months 36]
 *   --only 只抓這幾項（其他沿用上次）；--months 勞動違規往回幾個月（試跑省額度用，要配 --dry）
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { namesIn, qualifies, g0v } from './fetch-govnews.mjs';
import { openfunFetch } from './openfun-key.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const OUT = opt('out', 'leads');
const DRY = args.includes('--dry');
const ONLY = opt('only', '').split(',').filter(Boolean);
const MONTHS = DRY ? Number(opt('months', '36')) : 36;
const FILE = path.join(OUT, 'openfun', 'index.json');
const ofFetch = openfunFetch((u, i) => fetch(u, i));   // 版本 714：對統編的那一步以前沒帶金鑰
const BASE = 'https://data.openfun.tw/api/v1/datasets/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const enc = encodeURIComponent;

/* ---------------- 規則（純函式，tests/openfun.test.js 測） ---------------- */

export const WAGE_LAW_RE = /(勞動基準法|勞基法)第\s*2[23]\s*條/;
export const COURT_RE = /破產|清算人/;
export const NBT_CITIES = ['臺北市', '新北市', '桃園市'];
const isTax = (t) => /^\d{8}$/.test(String(t || ''));
/** 'YYYY-MM-DD…' 或 民國 'YYY/MM/DD' → 'YYYY-MM-DD'；壞的回空字串 */
export function isoOf(s) {
  const t = String(s || '').trim();
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{2,3})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${+m[1] + 1911}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return '';
}
/** 勞動違規一筆 → { tax, d } 或 null（只收勞基法第 22／23 條、有統編的） */
export function wageOf(r) {
  const tax = String(r['事業單位名稱(負責人)自然人姓名.統一編號'] || '').trim();
  if (!isTax(tax)) return null;
  if (!WAGE_LAW_RE.test(String(r['違反法規條款'] || '').replace(/\s+/g, ''))) return null;
  const d = isoOf(r['處分日期']);
  return d ? { tax, d } : null;
}
/** 同一家記最近一次與次數 */
export function addHit(map, tax, d, extra = {}) {
  const x = map[tax];
  if (!x) map[tax] = { d, n: 1, ...extra };
  else { x.n += 1; if (d > x.d) Object.assign(x, { d, ...extra }); }
}

/** 跟上次比是不是壞掉了：從有變成 0，或本來 20 家以上、少掉一半以上。回原因，正常回空字串 */
export function shrunk(next, prev) {
  const n = Object.keys(next || {}).length; const p = Object.keys(prev || {}).length;
  if (p && !n) return `上次 ${p} 家，這次 0 家`;
  if (p >= 20 && n < p / 2) return `上次 ${p} 家，這次只有 ${n} 家`;
  return '';
}

/* ---------------- 抓 ---------------- */

let TOKEN = '';
async function api(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}`, 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
      if (r.ok) return r.json();
      if (r.status === 401 || r.status === 403) throw new Error(`金鑰被拒 HTTP ${r.status}`);
    } catch (e) { if (/金鑰/.test(e.message)) throw e; }
    await sleep(2000 * (i + 1));
  }
  throw new Error(`連不上 ${url.split('?')[0].split('/datasets/')[1] || url}`);
}
/** 一份資料集照條件全部翻完（每頁 100 筆），回所有 records */
async function all(slug, qs, maxPages = 200) {
  const out = [];
  for (let page = 1; page <= maxPages; page++) {
    const j = await api(`${BASE}${slug}/records?per_page=100&page=${page}${qs}`);
    // 參數被忽略（例如不支援的欄位）只會寫在 warnings，照樣回 200：當成抓不到，不要拿少了欄位的資料去算
    if (Array.isArray(j.warnings) && j.warnings.length) throw new Error(`歐噴提醒：${String(j.warnings[0]).slice(0, 160)}`);
    const recs = j.records || [];
    out.push(...recs);
    if (recs.length < 100 || out.length >= (j.total || 0)) break;
    await sleep(250);
  }
  return out;
}
const range = (f, from, to) => `&${enc(f)}%3E%3D${from}${to ? `&${enc(f)}%3C%3D${to}` : ''}`;
const monthsBack = (n) => { const out = []; const d = new Date(); d.setUTCDate(1); for (let i = 0; i < n; i++) { const a = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); const b = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 0)); out.push([a.toISOString().slice(0, 10), b.toISOString().slice(0, 10)]); } return out; };

/** 名稱 → g0v 一筆（完全同名），快取 */
const byName = new Map();
async function lookupName(nm) {
  if (byName.has(nm)) return byName.get(nm);
  const d = await g0v(nm);
  byName.set(nm, d);
  await sleep(250);
  return d;
}
/** 統編 → g0v 一筆（bulkquery，一次 50 家） */
async function lookupIds(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    for (let k = 0; k < 3; k++) {
      try {
        const r = await ofFetch(`https://company.g0v.ronny.tw/api/bulkquery?ids=${batch.join(';')}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
        if (r.ok) { const j = await r.json(); Object.entries(j || {}).forEach(([t, v]) => { if (v) out[t] = v.data || v; }); break; }
      } catch (e) { /* 重試 */ }
      await sleep(1500 * (k + 1));
    }
    await sleep(300);
  }
  return out;
}

async function main() {
  TOKEN = String(process.env.OPENFUN_TOKEN || '').trim();
  if (!TOKEN) { console.log('沒有 OPENFUN_TOKEN，不抓'); process.exit(1); }
  const prev = await fs.readFile(FILE, 'utf8').then(JSON.parse).catch(() => ({}));
  const today = new Date().toISOString().slice(0, 10);
  const yearsAgo = (n) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - n); return d.toISOString().slice(0, 10); };
  const errors = [];
  const step = async (key, name, fn) => {
    const keep = prev[key] || {};
    if (ONLY.length && !ONLY.includes(key)) return keep;
    try {
      const got = await fn();
      const why = shrunk(got, keep);
      if (why) throw new Error(why);
      return got;
    } catch (e) { errors.push(name); console.log(`${name}抓不到，沿用上次：${e.message}`); return keep; }
  };

  // 1. 全國勞動違規（勞基法第 22／23 條），近 3 年，按月翻
  const wage = await step('wage', '勞動違規', async () => {
    const m = {}; let rows = 0;
    for (const [a, b] of monthsBack(MONTHS)) {
      const recs = await all('tw.gov.mol~txn~labor-sanction', `&${enc('法規')}=${enc('勞動基準法')}${range('處分日期', a, b)}`);
      rows += recs.length;
      recs.forEach((r) => { const w = wageOf(r); if (w) addHit(m, w.tax, w.d); });
    }
    console.log(`勞動違規：勞基法近 3 年 ${rows} 筆，欠薪有統編 ${Object.keys(m).length} 家`);
    return m;
  });

  // 2. 重大欠稅（營利事業）：名稱對 g0v
  const arrears = await step('arrears', '重大欠稅', async () => {
    const recs = await all('tw.gov.mof~txn~major-tax-arrears', `&type=${enc('營利事業')}`);
    const recs2 = await all('tw.gov.mof~txn~major-tax-arrears', `&type=${enc('個人與營利事業')}`);
    const m = {}; let names = 0;
    for (const r of [...recs, ...recs2]) {
      const list = (Array.isArray(r.taxpayers) ? r.taxpayers.map((x) => x && x.name) : String(r.name || '').split(';')).filter(Boolean);
      for (const nm of list) {
        if (!/公司/.test(nm)) continue;
        names += 1;
        const d = await lookupName(String(nm).trim());
        if (d && isTax(d['統一編號'])) m[d['統一編號']] = { y: r.year || '' };
      }
    }
    console.log(`重大欠稅：營利事業 ${recs.length + recs2.length} 筆、公司名 ${names} 個，對到統編 ${Object.keys(m).length} 家`);
    return m;
  });

  // 3. 法院公告：宣告破產、清算人
  const court = await step('court', '法院公告', async () => {
    const recs = await all('tw.gov.judicial~txn~court-notice', '');
    const m = {}; let hit = 0;
    for (const r of recs) {
      if (!COURT_RE.test(`${r.category || ''} ${r.title || ''} ${r.cause || ''}`)) continue;
      hit += 1;
      for (const nm of namesIn(`${r.defendant || ''} ${r.title || ''}`)) {
        const d = await lookupName(nm);
        if (d && isTax(d['統一編號'])) m[d['統一編號']] = { d: isoOf(r.date) || today };
      }
    }
    console.log(`法院公告：共 ${recs.length} 則，破產／清算 ${hit} 則，對到統編 ${Object.keys(m).length} 家`);
    return m;
  });

  // 4. 金管會重大裁罰：近 3 年、有統編
  const fsc = await step('fsc', '金管會裁罰', async () => {
    const recs = await all('tw.gov.fsc~txn~major-sanction', range('發文日期', yearsAgo(3)));
    const m = {};
    recs.forEach((r) => { const t = String(r['營利事業統一編號'] || '').trim(); const d = isoOf(r['發文日期']); if (isTax(t) && d && (!m[t] || d > m[t].d)) m[t] = { d }; });
    console.log(`金管會裁罰：近 3 年 ${recs.length} 則，有統編 ${Object.keys(m).length} 家`);
    return m;
  });

  // 5. 預售屋建案：北北桃、近一年申報，起造人是公司
  const presale = await step('presale', '預售屋建案', async () => {
    const m = {}; let rows = 0; let names = 0;
    for (const city of NBT_CITIES) {
      const recs = await all('tw.gov.moi.land~ref~plvr-presale-filing', `&city=${enc(city)}${range('申報備查日期.日期', yearsAgo(1))}`);
      rows += recs.length;
      for (const r of recs) {
        const d = isoOf(r['申報備查日期.日期'] || r['申報備查日期']);
        for (const nm of namesIn(r['起造人'])) {
          names += 1;
          const g = await lookupName(nm);
          if (g && isTax(g['統一編號']) && qualifies(g)) { const t = g['統一編號']; if (!m[t] || d > m[t].d) m[t] = { d, name: String(r['建案名稱'] || '').slice(0, 20) }; }
        }
      }
    }
    console.log(`預售屋建案：北北桃近一年 ${rows} 案、起造人公司名 ${names} 個，合格 ${Object.keys(m).length} 家`);
    return m;
  });

  // 6. 縣市補助：臺北、新北、桃園，今年與去年（民國），對得到統編
  const grants = await step('grants', '縣市補助', async () => {
    const roc = new Date().getUTCFullYear() - 1911;
    const cand = {}; let rows = 0;
    for (const city of NBT_CITIES) {
      for (const y of [roc, roc - 1]) {
        const recs = await all('tw.openfun~txn~tw-country-grants', `&${enc('縣市')}=${enc(city)}&${enc('會計年度')}=${y}&q=${enc('公司')}`, 100);
        rows += recs.length;
        recs.forEach((r) => {
          const t = String(r['補助對象.統一編號'] || '').trim();
          if (!isTax(t) || !/公司/.test(String(r['補助對象'] || ''))) return;
          const item = String(r['補助事項'] || '').replace(/\s+/g, '').slice(0, 20);
          if (!cand[t] || y > cand[t].y) cand[t] = { y, item, city };
        });
      }
    }
    const info = await lookupIds(Object.keys(cand));
    const m = {};
    Object.entries(cand).forEach(([t, x]) => { if (qualifies(info[t])) m[t] = x; });
    console.log(`縣市補助：北北桃今年與去年 ${rows} 筆，補助對象是公司且有統編 ${Object.keys(cand).length} 家，合格 ${Object.keys(m).length} 家`);
    return m;
  });

  const counts = { wage: Object.keys(wage).length, arrears: Object.keys(arrears).length, court: Object.keys(court).length, fsc: Object.keys(fsc).length, presale: Object.keys(presale).length, grants: Object.keys(grants).length, errors: errors.length };
  // 找名單裡有幾家（籤只出現在找名單裡的公司）
  try {
    const { buildPool } = await import('./fetch-fx.mjs');
    const pool = await buildPool();
    const inPool = (m) => Object.keys(m).filter((t) => pool.has(t)).length;
    counts.inPool = { wage: inPool(wage), arrears: inPool(arrears), court: inPool(court), fsc: inPool(fsc), presale: inPool(presale), grants: inPool(grants) };
  } catch (e) { counts.inPool = null; }
  console.log(`寫入：${JSON.stringify(counts)}`);
  if (DRY) return;
  const done = (ONLY.length || 6) - errors.length;
  if (!done) { console.log('每一項都沒抓到，不寫檔'); process.exit(1); }
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `${JSON.stringify({ generatedAt: new Date().toISOString(), counts, wage, arrears, court, fsc, presale, grants })}\n`);
  if (errors.length) { console.log(`這幾項沿用上次：${errors.join('、')}`); process.exitCode = 1; }
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  main().catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
}

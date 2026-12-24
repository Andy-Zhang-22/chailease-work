/*
 * 國定假日表自動更新（版本 634）：人事行政總處「中華民國政府行政機關辦公日曆表」→ leads/holidays-gov.json。
 *
 * 使用者 2026/12/25：「紅字放假的話應該不會有要打的電話吧」。網站本來就有內建的放假表（assets/js/holidays.js），
 * 但要有人每年補一年；使用者不想做任何定期的手動步驟，所以改成後台每月 1 日自己抓（holidays-gov.yml）。
 *
 * 來源（照順序，前一個抓不到才用下一個）：
 *   1. data.gov.tw 資料集 14718 的詮釋資料 → 各年度的 CSV（西元日期、星期、是否放假 2＝放假 0＝上班、備註）
 *   2. GitHub 上整理好的同一份日曆表（ruyut/TaiwanCalendar，每年一個 JSON，資料來源也是人事行政總處）
 * 兩個都抓不到：檔案不動，網站照內建表；內建表也沒有的年份只避週末（畫面會講）。
 *
 * 只收整年都有的（365／366 天）；檔裡只存「平日放假」跟「週末補班」，跟 holidays.js 的 DATA 同一個格式。
 * 用法：node tools/fetch-holidays.mjs [--out leads/holidays-gov.json] [--years 2026,2027]
 */
import fs from 'node:fs/promises';

const UA = 'Mozilla/5.0 (compatible; telemarketing-list holiday sync)';
const META = 'https://data.gov.tw/api/v2/rest/dataset/14718';
const MIRROR = (y) => `https://raw.githubusercontent.com/ruyut/TaiwanCalendar/master/data/${y}.json`;

const iso = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : ''; };
const dow = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
const daysIn = (y) => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365);

/** 一年逐日的 [{ date: 'YYYY-MM-DD', off: bool, name }] → { off: {日期: 名稱}, work: [日期] }；不是整年就回 null */
export function toYear(y, days) {
  const seen = new Map();
  for (const x of days) if (x.date && x.date.startsWith(String(y))) seen.set(x.date, x);
  if (seen.size !== daysIn(y)) return null;
  const off = {}; const work = [];
  for (const [d, x] of [...seen.entries()].sort()) {
    const weekend = dow(d) === 0 || dow(d) === 6;
    if (x.off && !weekend) off[d] = x.name || '放假';
    if (!x.off && weekend) work.push(d);
  }
  if (Object.keys(off).length < 5) return null;   // 一年連元旦、春節都沒有＝抓壞了
  return { off, work };
}

/** 政府 CSV：表頭有「西元日期」「是否放假」；是否放假 2＝放假、0＝上班。編碼可能是 UTF-8 或 Big5。 */
export function parseCsv(buf) {
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) { try { text = new TextDecoder('big5').decode(buf); } catch (e) { /* 沒有 big5 就算了 */ } }
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
  const head = rows.findIndex((r) => r.some((c) => c.includes('西元日期')) && r.some((c) => c.includes('是否放假')));
  if (head < 0) return [];
  const h = rows[head];
  const cDate = h.findIndex((c) => c.includes('西元日期'));
  const cOff = h.findIndex((c) => c.includes('是否放假'));
  const cNote = h.findIndex((c) => c.includes('備註'));
  return rows.slice(head + 1).map((r) => ({ date: iso(r[cDate]), off: String(r[cOff]) === '2', name: cNote >= 0 ? (r[cNote] || '') : '' })).filter((x) => x.date);
}

/** 鏡像 JSON：[{ date: '20270101', isHoliday: true, description }] */
export function parseMirror(arr) {
  return (Array.isArray(arr) ? arr : []).map((x) => ({ date: iso(x.date), off: !!x.isHoliday, name: String(x.description || '') })).filter((x) => x.date);
}

/** 民國年 → 西元年（描述寫「116年」之類） */
const rocYear = (s) => { const m = String(s || '').match(/(\d{3})\s*年/); return m ? Number(m[1]) + 1911 : 0; };

async function get(url, as) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
}

/** 從 data.gov.tw 抓：回 { 年: 逐日 }，抓不到的年份不放 */
async function fromGov(years, log) {
  const out = {};
  let meta;
  try { meta = await get(META, 'json'); } catch (err) { log.push(`data.gov.tw 詮釋資料抓不到（${err.message}）`); return out; }
  const dist = (meta && meta.result && meta.result.distribution) || [];
  for (const y of years) {
    // 同一年可能有一般版和「Google 行事曆專用」版，挑一般版的 CSV
    const cands = dist.filter((d) => rocYear(d.resourceDescription) === y && /csv/i.test(String(d.resourceFormat || '')) && d.resourceDownloadUrl)
      .sort((a, b) => Number(/google/i.test(a.resourceDescription)) - Number(/google/i.test(b.resourceDescription)));
    for (const c of cands) {
      try {
        const days = parseCsv(await get(c.resourceDownloadUrl));
        if (toYear(y, days)) { out[y] = days; break; }
      } catch (err) { log.push(`${y} 年 CSV 抓不到（${err.message}）`); }
    }
    if (!out[y]) log.push(`${y} 年 data.gov.tw 沒有完整的一份`);
  }
  return out;
}

async function fromMirror(years, log) {
  const out = {};
  for (const y of years) {
    try {
      const days = parseMirror(await get(MIRROR(y), 'json'));
      if (toYear(y, days)) out[y] = days; else log.push(`${y} 年鏡像不完整`);
    } catch (err) { log.push(`${y} 年鏡像抓不到（${err.message}）`); }
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
  const OUT = opt('out', 'leads/holidays-gov.json');
  const thisYear = new Date(Date.now() + 8 * 3600000).getUTCFullYear();   // 台灣時間
  const years = String(opt('years', `${thisYear},${thisYear + 1}`)).split(',').map(Number).filter(Boolean);

  let have = { years: {} };
  try { have = JSON.parse(await fs.readFile(OUT, 'utf8')) || have; } catch (e) { /* 第一次 */ }
  const next = { source: have.source || '', updated: have.updated || '', years: { ...(have.years || {}) } };
  // 留今年以前一年到以後，太舊的丟掉
  for (const y of Object.keys(next.years)) if (Number(y) < thisYear - 1) delete next.years[y];

  const log = [];
  const gov = await fromGov(years, log);
  const rest = years.filter((y) => !gov[y]);
  const mirror = rest.length ? await fromMirror(rest, log) : {};
  const got = []; const src = new Set();
  for (const y of years) {
    const days = gov[y] || mirror[y];
    if (!days) continue;
    next.years[String(y)] = toYear(y, days);
    got.push(`${y}（${gov[y] ? '政府' : '鏡像'}，平日放假 ${Object.keys(next.years[String(y)].off).length} 天、補班 ${next.years[String(y)].work.length} 天）`);
    src.add(gov[y] ? 'data.gov.tw 資料集 14718' : 'ruyut/TaiwanCalendar');
  }
  const body = (o) => JSON.stringify(o.years);
  const changed = body(next) !== body({ years: have.years || {} });
  if (changed) {
    next.source = [...src].join('、') || next.source;
    next.updated = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    await fs.writeFile(OUT, `${JSON.stringify(next, null, 1)}\n`);
  }
  console.log(`國定假日表：${got.length ? `抓到 ${got.join('、')}` : '這次沒抓到任何一年，網站照內建表'}${log.length ? `；${log.join('；')}` : ''}；檔裡共 ${Object.keys(next.years).sort().join('、') || '0'} 年${changed ? '（有寫檔）' : '（沒變）'}`);
}

if (process.argv[1] && /fetch-holidays\.mjs$/.test(process.argv[1])) main().catch((err) => { console.log(`國定假日表處理失敗：${err && err.message ? err.message : err}`); });

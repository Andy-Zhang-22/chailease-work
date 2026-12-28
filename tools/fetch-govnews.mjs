/**
 * 政府公告（版本 535）：歐噴資料庫「全政府公告全文搜尋」裡，提到公司在找資金、出國參展、進園區投資的公告 → leads/govnews/index.json。
 *
 * 使用者 12/08：「在歐噴的金鑰上我還可以用得上什麼資料？」→ 盤點後實測（探路分支 claude/probe-govnews，不合併）：
 *   近 30 天搜 25 個關鍵字，北北桃、資本額 500 萬～5 億、成立 15 年內只有 14 家，其中「創投媒合、參展補助、園區核准投資」這幾種
 *   才是真的在找錢、花錢的；其他（得獎、表揚、招商大會、跨年攤位）雜訊多。→ 建議只盯這三種做一顆小籤，使用者回「做」。
 *
 * 來源：https://elastic-govnews.api.openfun.dev（Elasticsearch，索引 gov-news_announcements；要 repo secret OPENFUN_TOKEN）。
 *   中央五院、部會、各縣市政府的新聞稿與公告，每小時同步；欄位 title、content_text、attachments、org_name、time、source_url。
 *   中文要用 match_phrase（標準分詞不切中文）。公告裡沒有統編，用公司名查 g0v 商工登記（company.g0v.ronny.tw，名稱要完全一樣）。
 * 只留：北北桃、資本額 500 萬～未達 5 億、成立 15 年內（跟找名單同一條線）、還存續的公司。
 * 每次往回看 DAYS 天（預設 45，排程每月一次會重疊），之前抓到的留 180 天。
 * 寫 { generatedAt, counts, gov: { 統編: { kind, date, url } } }（只有統編、公告種類、日期、公告網址；記錄只印筆數）。
 *
 * 用法：node tools/fetch-govnews.mjs [--out leads] [--days 45] [--dry]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { openfunFetch } from './openfun-key.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const OUT = opt('out', 'leads');
const DAYS = Number(opt('days', '45')) || 45;
const DRY = args.includes('--dry');
const FILE = path.join(OUT, 'govnews', 'index.json');
const KEEP_DAYS = 180;

const ES = 'https://elastic-govnews.api.openfun.dev/gov-news_announcements/_search';
const ofFetch = openfunFetch((u, i) => fetch(u, i));   // 版本 713：公司資料先帶金鑰查，額度用完換匿名
const G0V = 'https://company.g0v.ronny.tw/api/search';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- 規則（純函式，tests/govnews.test.js 測） ---------------- */

// 三種公告 → 關鍵字（標題或內文有這個詞組）
export const KINDS = [
  { kind: '創投媒合', words: ['創投媒合', '投資媒合', '募資媒合', '媒合創投'] },
  { kind: '參展補助', words: ['參展補助', '拓銷補助', '展覽補助', '海外參展'] },
  { kind: '園區核准投資', words: ['核准投資案', '審議會核准', '核准入區', '核准設廠'] },
];
export const CAP_MIN = 5000000;
export const CAP_MAX = 500000000;
export const NBT_RE = /^(臺北|台北|新北|桃園)/;
const CO_RE = /[一-鿿A-Za-z0-9（）()]{2,30}?(?:股份有限公司|有限公司)/g;

/** 公告全文 → 不重複的公司名（去掉前面黏到的「之」「與」「（一）」「01」這類字） */
export function namesIn(text) {
  const out = new Set();
  for (const m of String(text || '').replace(/<[^>]+>/g, ' ').match(CO_RE) || []) {
    const n = m.replace(/^.*[之的（(、，,：:包括由為與及和】」「]/, '').replace(/^[0-9０-９一二三四五六七八九十（）()]+/, '');
    if (n.length >= 6 && !/^(本|該|貴|各|其|此)/.test(n)) out.add(n);
  }
  return [...out];
}

/** g0v 一筆 → 合不合格（北北桃、資本額 500 萬～未達 5 億、成立 15 年內、存續） */
export function qualifies(d, now = new Date()) {
  if (!d) return false;
  const addr = String(d['公司所在地'] || '').trim();
  const cap = Number(String(d['資本總額(元)'] || '0').replace(/[,\s]/g, '')) || 0;
  const f = d['核准設立日期'] || {};
  const status = String(d['登記現況'] || '');
  if (!NBT_RE.test(addr)) return false;
  if (!(cap >= CAP_MIN && cap < CAP_MAX)) return false;
  if (!f.year) return false;
  const founded = new Date(Date.UTC(f.year, (f.month || 1) - 1, f.day || 1));
  const cut = new Date(now); cut.setUTCFullYear(cut.getUTCFullYear() - 15);
  if (founded < cut) return false;
  return !/解散|廢止|撤銷|歇業/.test(status);
}

/** 舊的與新的合起來：同一家留最新那則；超過 keepDays 的丟掉 */
export function mergeGov(prev, fresh, today, keepDays = KEEP_DAYS) {
  const out = {};
  const ok = (x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && (Date.parse(today) - Date.parse(x.date)) / 86400000 <= keepDays;
  for (const src of [prev || {}, fresh || {}]) {
    for (const [t, x] of Object.entries(src)) {
      if (!/^\d{8}$/.test(t) || !ok(x)) continue;
      if (!out[t] || x.date > out[t].date) out[t] = { kind: x.kind, date: x.date, url: x.url || '' };
    }
  }
  return out;
}

/* ---------------- 抓 ---------------- */

async function es(body, token) {
  const r = await fetch(ES, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'User-Agent': UA }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`公告搜尋 HTTP ${r.status}`);
  return r.json();
}
export async function g0v(name) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await ofFetch(`${G0V}?q=${encodeURIComponent(name)}&alive_only=true&page=1`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (r.ok) {
        const j = await r.json();
        const arr = Array.isArray(j.data) ? j.data : Object.values(j.data || {});
        return arr.find((x) => (x['公司名稱'] || '') === name) || null;
      }
    } catch (e) { /* 重試 */ }
    await sleep(1500 * (i + 1));
  }
  return undefined;   // 查不到（跟「沒這家」分開算）
}

async function main() {
  const token = String(process.env.OPENFUN_TOKEN || '').trim();
  if (!token) { console.log('沒有 OPENFUN_TOKEN，不抓'); process.exit(1); }
  const today = new Date().toISOString().slice(0, 10);
  const hitsByName = new Map();   // 公司名 → { kind, date, url }（最新那則）
  let hits = 0;
  for (const { kind, words } of KINDS) {
    const j = await es({
      size: 300, _source: ['title', 'content_text', 'attachments', 'time', 'source_url'],
      query: { bool: { should: words.map((w) => ({ multi_match: { query: w, type: 'phrase', fields: ['title', 'content_text'] } })), minimum_should_match: 1,
        filter: [{ range: { time: { gte: `now-${DAYS}d`, lte: 'now' } } }] } },
      sort: [{ time: 'desc' }],
    }, token);
    const list = (j.hits && j.hits.hits) || [];
    hits += list.length;
    let n = 0;
    for (const h of list) {
      const s = h._source || {};
      const date = String(s.time || '').slice(0, 10);
      for (const nm of namesIn(`${s.title || ''} ${s.content_text || ''} ${JSON.stringify(s.attachments || '')}`)) {
        n += 1;
        const old = hitsByName.get(nm);
        if (!old || date > old.date) hitsByName.set(nm, { kind, date, url: String(s.source_url || '') });
      }
    }
    console.log(`${kind}：公告 ${list.length} 則、提到公司 ${n} 次`);
    await sleep(500);
  }
  const fresh = {};
  let matched = 0; let missing = 0;
  for (const [nm, x] of hitsByName) {
    const d = await g0v(nm);
    if (d === undefined) { missing += 1; continue; }
    if (d) matched += 1;
    if (d && /^\d{8}$/.test(String(d['統一編號'] || '')) && qualifies(d)) fresh[d['統一編號']] = x;
    await sleep(300);
  }
  const prev = (await fs.readFile(FILE, 'utf8').then(JSON.parse).catch(() => ({}))).gov || {};
  const gov = mergeGov(prev, fresh, today);
  // 在不在找名單裡（找名單只列得到它自己那幾份來源的公司；不在裡面的這次看不到籤）
  let inPool = 0;
  try { const { buildPool } = await import('./fetch-fx.mjs'); const pool = await buildPool(); inPool = Object.keys(gov).filter((t) => pool.has(t)).length; } catch (e) { inPool = -1; }
  const byKind = {};
  Object.values(gov).forEach((x) => { byKind[x.kind] = (byKind[x.kind] || 0) + 1; });
  const data = { generatedAt: new Date().toISOString(), counts: { days: DAYS, hits, names: hitsByName.size, matched, missing, fresh: Object.keys(fresh).length, total: Object.keys(gov).length, inPool, byKind }, gov };
  console.log(`公司名 ${hitsByName.size} 個、對到登記 ${matched}、查不到 ${missing}；這次合格 ${data.counts.fresh} 家；留著的共 ${data.counts.total} 家（找名單裡有 ${inPool} 家）${JSON.stringify(byKind)}`);
  if (DRY) return;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `${JSON.stringify(data)}\n`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  main().catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
}

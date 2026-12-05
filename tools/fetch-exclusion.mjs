/**
 * 排除訊號（版本 481）：每日新名單直接剔除、名單上標警示的兩種公開資料 → leads/exclusion/index.json。
 *
 * 使用者 12/05：「我問的是票信那些」→ 查證後做得到的兩種（探路見 README 版本 481）：
 *   1. 政府採購拒絕往來廠商（data.gov.tw 5988，工程會，JSON，約 1,650 筆）：Corporation_Number 是統編，Expire_Date 是停權到期（民國七碼）。
 *      只留還沒到期的。
 *   2. 違反勞動基準法、條款是第 22 條（工資給付）或第 23 條（工資發放）＝欠薪、遲發薪：
 *      臺北市 121435（事業單位或事業主之名稱、違反勞動基準法條款、處分日期）、新北市 123116（name、law、date）。
 *      兩份都沒統編（新北的 id 是公告序號）→ 名稱對財政部稅籍檔的營業人名稱，只收同縣市的總公司；同縣市同名好幾家的不收。
 *      只留處分日期 3 年內的。
 * 票信、重大欠稅沒有公開資料；裁判書量太大，先不做。
 * 輸出只放統編與日期，不放名稱、負責人。Actions 記錄只印筆數。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { parseLine, halfWidth, inCity } from './fetch-einv.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const OUT = path.resolve('leads/exclusion');
const TAX_SOURCE = 'https://eip.fia.gov.tw/data/BGMOPEN1.csv';
export const REJECT = { id: 5988 };
export const WAGE = [
  { id: 121435, city: '臺北市', name: /事業單位|事業主|名稱/, law: /條款|法條/, date: /處分日期/ },
  { id: 123116, city: '新北市', name: /^name$/, law: /^law$/, date: /^date$/ },
];
export const WAGE_YEARS = 3;
export const WAGE_LAW_RE = /第\s*2[23]\s*條/;

const get = (u, ms = 180000) => fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
const metaOf = async (id) => ((await (await get(`https://data.gov.tw/api/v2/rest/dataset/${id}`)).json()).result || {});
export const nameKey = (s) => halfWidth(s).replace(/\s+/g, '').replace(/台/g, '臺');

/** 各種日期寫法 → YYYY-MM-DD：2024-05-02、2024/5/2、113/05/02、1130502、20240502；壞的回空 */
export function isoOf(s) {
  const t = halfWidth(s).trim();
  let y; let m; let d;
  let x = t.match(/^(\d{2,4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (x) { [y, m, d] = [+x[1], +x[2], +x[3]]; } else {
    const n = t.replace(/\D/g, '');
    if (n.length === 8) { [y, m, d] = [+n.slice(0, 4), +n.slice(4, 6), +n.slice(6, 8)]; } else if (n.length === 7) { [y, m, d] = [+n.slice(0, 3), +n.slice(3, 5), +n.slice(5, 7)]; } else return '';
  }
  if (y < 1000) y += 1911;
  if (!(y > 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function csvRows(text) {
  const L = text.replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim());
  const head = parseLine(L[0] || '').map((h) => h.trim());
  return { head, rows: L.slice(1).map((l) => parseLine(l)) };
}

/** 拒絕往來：JSON 物件 → { 統編: 到期日 } （還沒到期的） */
export function rejectMap(obj, today) {
  const list = (obj && obj.Rvlmd_List && obj.Rvlmd_List.Rvlmd) || [];
  const out = {};
  list.forEach((x) => {
    const tax = String(x.Corporation_Number || '').replace(/\D/g, '');
    if (!/^\d{8}$/.test(tax)) return;
    const until = isoOf(x.Expire_Date);
    if (until && until < today) return;
    if (!out[tax] || (until && until > out[tax])) out[tax] = until || '';
  });
  return out;
}

/** 欠薪：一份 CSV → Map(名稱鍵 → { d: 最近處分日, n: 幾次 }) */
export function wageNames(text, src, since) {
  const { head, rows } = csvRows(text);
  const ix = (re) => head.findIndex((h) => re.test(h));
  const ni = ix(src.name); const li = ix(src.law); const di = ix(src.date);
  const out = new Map();
  if (ni < 0 || li < 0 || di < 0) return { out, rows: rows.length, hit: 0, missing: true };
  let hit = 0;
  rows.forEach((c) => {
    if (!WAGE_LAW_RE.test(c[li] || '')) return;
    const d = isoOf(c[di]);
    if (!d || d < since) return;
    const k = nameKey(String(c[ni] || '').split(/\s/)[0]);
    if (!k) return;
    hit++;
    const p = out.get(k);
    if (!p) out.set(k, { d, n: 1 }); else { p.n++; if (d > p.d) p.d = d; }
  });
  return { out, rows: rows.length, hit };
}

async function downloadText(id, want) {
  const j = await metaOf(id);
  const d = (j.distribution || []).find((x) => want.test(String(x.resourceFormat || ''))) || (j.distribution || [])[0];
  if (!d) throw new Error(`#${id} 沒有下載檔`);
  const r = await get(d.resourceDownloadUrl);
  if (!r.ok) throw new Error(`#${id} HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  let t = buf.toString('utf8');
  if (/�/.test(t.slice(0, 400))) t = new TextDecoder('big5').decode(buf);
  return t;
}

async function main() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const since = new Date(now.getTime() - WAGE_YEARS * 365.25 * 86400000).toISOString().slice(0, 10);
  let prev = {};
  try { prev = JSON.parse(await fs.readFile(path.join(OUT, 'index.json'), 'utf8')); } catch (e) { /* 第一次 */ }
  const errors = [];

  // 1. 拒絕往來廠商
  let reject = prev.reject || {};
  try {
    reject = rejectMap(JSON.parse((await downloadText(REJECT.id, /json/i)).replace(/^﻿/, '')), today);
    console.log(`拒絕往來廠商（#${REJECT.id}）：還沒到期、有統編的 ${Object.keys(reject).length.toLocaleString()} 家`);
  } catch (e) { errors.push(`#${REJECT.id} ${e.message}`); console.log(`拒絕往來廠商抓不到（沿用上次 ${Object.keys(reject).length} 家）：${e.message}`); }

  // 2. 欠薪：先收名稱，再對稅籍檔
  const byCity = new Map();   // city → Map(名稱鍵 → {d,n})
  const failedCity = new Set();
  for (const src of WAGE) {
    try {
      const r = wageNames(await downloadText(src.id, /csv/i), src, since);
      if (r.missing) throw new Error('表頭對不到（名稱／條款／日期）');
      byCity.set(src.city, r.out);
      console.log(`違反勞基法 ${src.city}（#${src.id}）：${r.rows.toLocaleString()} 列，${WAGE_YEARS} 年內第 22、23 條 ${r.hit.toLocaleString()} 列、${r.out.size.toLocaleString()} 個名稱`);
    } catch (e) { failedCity.add(src.city); errors.push(`#${src.id} ${e.message}`); console.log(`違反勞基法 ${src.city} 抓不到：${e.message}`); }
  }
  const wage = {};
  // 抓不到的那個縣市沿用上次的
  Object.entries(prev.wage || {}).forEach(([tax, w]) => { if (failedCity.has(w.city)) wage[tax] = w; });
  if (byCity.size) {
    const tres = await get(TAX_SOURCE, 20 * 60000);
    if (!tres.ok || !tres.body) throw new Error(`稅籍檔 HTTP ${tres.status}`);
    const rl = readline.createInterface({ input: Readable.fromWeb(tres.body) });
    const found = new Map();   // city|名稱鍵 → [統編]
    let tn = 0;
    for await (const line of rl) {
      tn++;
      if (tn === 1) continue;
      const c = parseLine(line);
      if (c.length < 10) continue;
      if (String(c[2] || '').replace(/\D/g, '')) continue;   // 分公司
      const addr = halfWidth(c[0]);
      for (const [city, names] of byCity) {
        if (!inCity(addr, [city])) continue;
        const k = nameKey(c[3]);
        if (!names.has(k)) continue;
        const tax = String(c[1] || '').replace(/\D/g, '');
        const fk = `${city}|${k}`;
        if (!found.has(fk)) found.set(fk, []);
        found.get(fk).push(tax);
      }
    }
    let amb = 0;
    found.forEach((taxes, fk) => {
      const [city, k] = fk.split('|');
      const uniq = [...new Set(taxes)];
      if (uniq.length !== 1) { amb++; return; }
      const w = byCity.get(city).get(k);
      wage[uniq[0]] = { d: w.d, n: w.n, city };
    });
    console.log(`稅籍檔 ${tn.toLocaleString()} 列；對到 ${Object.keys(wage).length.toLocaleString()} 家（同縣市同名好幾家不收 ${amb}）`);
  }

  const out = {
    generatedAt: now.toISOString(),
    source: [`https://data.gov.tw/dataset/${REJECT.id}`, ...WAGE.map((w) => `https://data.gov.tw/dataset/${w.id}`)],
    wageYears: WAGE_YEARS,
    counts: { reject: Object.keys(reject).length, wage: Object.keys(wage).length },
    total: Object.keys(reject).length + Object.keys(wage).length,
    errors,
    reject,
    wage,
  };
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(path.join(OUT, 'index.json'), `${JSON.stringify(out)}\n`);
  console.log(`寫入 leads/exclusion/index.json：拒絕往來 ${out.counts.reject}、欠薪 ${out.counts.wage}`);
}

if (process.argv[1] && /fetch-exclusion\.mjs$/.test(process.argv[1])) main().catch((e) => { console.error(e); process.exit(1); });

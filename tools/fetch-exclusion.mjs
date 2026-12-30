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
 *      桃園市 31950（版本 748，歐噴停用時的備用）：一個月一份檔，有代表人。名稱對稅籍檔（公司看全國、商行只看桃園），再查現在登記的負責人，
 *      名稱和負責人都對得上才收；對不上、查不到、檔案上的名字有遮字的都不收，免得把同名的好客戶剔除。
 *      負責人先問歐噴（公司資料，可匿名），沒對上再問經濟部商工登記（官方為準）。上次確認過的不再重查。
 * 票信、重大欠稅沒有公開資料；裁判書量太大，先不做。
 * 輸出只放統編與日期，不放名稱、負責人。Actions 記錄只印筆數。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { parseLine, halfWidth, inCity } from './fetch-einv.mjs';
import { openfunFetch, openfunBulk } from './openfun-key.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const OUT = path.resolve('leads/exclusion');
const TAX_SOURCE = 'https://eip.fia.gov.tw/data/BGMOPEN1.csv';
export const REJECT = { id: 5988 };
export const WAGE = [
  { id: 121435, city: '臺北市', name: /事業單位|事業主|名稱/, law: /條款|法條/, date: /處分日期/ },
  { id: 123116, city: '新北市', name: /^name$/, law: /^law$/, date: /^date$/ },
];
export const TAOYUAN = { id: 31950, city: '桃園市', name: /事業單位|名稱/, owner: /代表人|負責人/, law: /違反法令條|條款/, date: /處分日期/ };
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

/** 桃園：檔案說明 → 資料月份 'YYYY-MM'（「115年10月公布115年9月份…」→ 2026-09）；看不出來回空 */
export function dataMonth(desc) {
  const m = String(desc || '').match(/(\d{3})\s*年度?\s*(\d{1,2})\s*月份/);
  return m ? `${+m[1] + 1911}-${m[2].padStart(2, '0')}` : '';
}
export const ownerKey = (s) => String(s || '').normalize('NFKC').replace(/[\s・·．.]/g, '').replace(/台/g, '臺').toUpperCase();
const masked = (s) => /[○Ｏ〇◯*＊?？□]/.test(String(s || ''));

/** 獨資的寫法「王小明(即假丙商行)」→ 假丙商行；一般名稱原樣 */
export const shopOf = (k) => { const m = k.match(/^[^()]{2,6}(?:\(即([^()]{2,})\)|即([^()]{3,}))$/); return m && !/公司/.test(k.split('即')[0]) ? m[1] || m[2] : k; };

/** 桃園一份月檔 → [{ k: 名稱鍵, owner, d }]（第 22、23 條、期間內的）；表頭不對（檔案壞掉）回 null */
export function taoyuanRows(text, since, src = TAOYUAN) {
  const { head, rows } = csvRows(text);
  const ix = (re) => head.findIndex((h) => re.test(h));
  const [ni, oi, li, di] = [ix(src.name), ix(src.owner), ix(src.law), ix(src.date)];
  if (ni < 0 || oi < 0 || li < 0 || di < 0) return null;
  const out = [];
  rows.forEach((c) => {
    if (!WAGE_LAW_RE.test(c[li] || '')) return;
    const d = isoOf(c[di]);
    const k = shopOf(nameKey(c[ni]));
    if (d && d >= since && k) out.push({ k, owner: masked(c[oi]) ? '' : ownerKey(c[oi]), d });
  });
  return out;
}

/**
 * 桃園：名單列＋稅籍檔同名的統編＋查負責人 → { wage: { 統編: { d, n, city } }, stat }
 * found：Map(名稱鍵 → [統編])；prev：上次的 wage；askOwner(統編們, 要不要問官方) → Map(統編 → 負責人)
 */
export async function matchTaoyuan(rows, found, prev, askOwner, city = TAOYUAN.city) {
  const byName = new Map();
  rows.forEach((x) => { if (!byName.has(x.k)) byName.set(x.k, []); byName.get(x.k).push(x); });
  const known = (t) => !!(prev[t] && prev[t].city === city);
  const wage = {}; const pend = [];
  const stat = { names: byName.size, noTax: 0, noOwner: 0, ok: 0, kept: 0, differ: 0, unknown: 0, amb: 0 };
  const put = (t, list) => { const ds = list.map((x) => x.d).sort(); wage[t] = { d: ds[ds.length - 1], n: ds.length, city }; };
  byName.forEach((list, k) => {
    const taxes = [...new Set(found.get(k) || [])];
    if (!taxes.length) { stat.noTax++; return; }
    const was = taxes.filter(known);
    if (was.length === 1) { stat.kept++; put(was[0], list); return; }
    if (!list.some((x) => x.owner)) { stat.noOwner++; return; }
    pend.push({ list, taxes });
  });
  const owners = new Map();   // 統編 → 查到的負責人（歐噴、官方可能不同，官方查到就蓋掉）
  const same = (t, list) => { const o = ownerKey(owners.get(t)); return !!o && list.some((x) => x.owner === o); };
  for (const official of [false, true]) {
    const need = pend.filter((p) => !p.taxes.some((t) => same(t, p.list))).flatMap((p) => p.taxes);
    if (need.length) (await askOwner([...new Set(need)], official)).forEach((v, t) => { if (v) owners.set(t, v); });
  }
  pend.forEach((p) => {
    const hit = p.taxes.filter((t) => same(t, p.list));
    if (hit.length === 1) { stat.ok++; put(hit[0], p.list.filter((x) => x.owner === ownerKey(owners.get(hit[0])))); } else if (hit.length) stat.amb++;
    else if (p.taxes.some((t) => owners.has(t))) stat.differ++; else stat.unknown++;
  });
  return { wage, stat };
}

/* 負責人：先問歐噴（整批），要問官方時一家一家問經濟部（公司；不是公司的問商業登記） */
const GCIS = 'https://data.gcis.nat.gov.tw/od/data/api/';
async function gcis(api, filter, top = 1) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await get(`${GCIS}${api}?$format=json&$filter=${encodeURIComponent(filter)}&$skip=0&$top=${top}`, 30000);
      if (r.ok) { const t = await r.text(); return t.trim().startsWith('[') ? JSON.parse(t) : []; }
    } catch (e) { /* 再試 */ }
    await new Promise((done) => setTimeout(done, 2000 * (i + 1)));
  }
  return [];
}
async function officialOwner(tax) {
  const co = (await gcis('5F64D864-61CB-4D0D-8AD9-492047CC1EA6', `Business_Accounting_NO eq ${tax}`))[0];
  if (co && co.Responsible_Name) return co.Responsible_Name;
  const ags = [...new Set((await gcis('426D5542-5F05-43EB-83F9-F1300F14E1F1', `President_No eq ${tax}`, 20)).map((x) => x.Agency).filter(Boolean))];
  let best = null;   // 遷過縣市的有好幾列，看最近異動的那一列（跟 registry.js lookupBusiness 一樣）
  for (const a of ags) {
    const b = (await gcis('7E6AFA72-AD6A-46D3-8681-ED77951D912D', `President_No eq ${tax} and Agency eq ${a}`))[0];
    if (b && (!best || isoOf(b.Business_Last_Change_Date) > isoOf(best.Business_Last_Change_Date))) best = b;
  }
  return (best && best.Responsible_Name) || '';
}
const NO_OPENFUN = process.argv.includes('--no-openfun');   // 試跑用：當作歐噴不能用
async function askOwner(taxes, official) {
  const out = new Map();
  if (!official) {
    if (NO_OPENFUN) return out;
    const f = openfunFetch((u, i) => fetch(u, i));
    (await openfunBulk(f, taxes)).forEach((d, t) => out.set(t, d['代表人姓名'] || d['負責人姓名'] || ''));
    console.log(`${TAOYUAN.city} 負責人：問歐噴 ${taxes.length} 家、回 ${out.size}（${f.note()}）`);
    return out;
  }
  const line = [...taxes]; const until = Date.now() + 25 * 60000;
  await Promise.all([1, 2, 3, 4].map(async () => { while (line.length && Date.now() < until) { const t = line.shift(); const o = await officialOwner(t); if (o) out.set(t, o); } }));
  console.log(`${TAOYUAN.city} 負責人：問經濟部 ${taxes.length} 家、回 ${out.size}${line.length ? `、時間到沒問 ${line.length}` : ''}`);
  return out;
}

/** 桃園的月檔全部抓下來 → { rows, files, bad: [抓不到的月份] } */
async function fetchTaoyuan(since) {
  const files = ((await metaOf(TAOYUAN.id)).distribution || [])
    .map((d) => ({ url: d.resourceDownloadUrl, ym: dataMonth(d.resourceDescription) }))
    .filter((x) => x.url && (!x.ym || x.ym >= since.slice(0, 7)));
  const rows = []; const bad = [];
  for (const f of files) {
    let got = null;
    for (let i = 0; i < 3 && !got; i++) {
      if (i) await new Promise((done) => setTimeout(done, 3000 * i));
      try { const r = await get(f.url, 60000); if (r.ok) got = taoyuanRows(decode(Buffer.from(await r.arrayBuffer())), since); } catch (e) { /* 再試 */ }
    }
    if (got) rows.push(...got); else bad.push(f.ym || '?');
  }
  if (!files.length || bad.length > files.length / 2) throw new Error(`#${TAOYUAN.id} ${files.length} 個月有 ${bad.length} 個月抓不到`);
  return { rows, files: files.length, bad };
}

function decode(buf) {
  const t = buf.toString('utf8');
  return /�/.test(t.slice(0, 400)) ? new TextDecoder('big5').decode(buf) : t;
}
async function downloadText(id, want) {
  const j = await metaOf(id);
  const d = (j.distribution || []).find((x) => want.test(String(x.resourceFormat || ''))) || (j.distribution || [])[0];
  if (!d) throw new Error(`#${id} 沒有下載檔`);
  const r = await get(d.resourceDownloadUrl);
  if (!r.ok) throw new Error(`#${id} HTTP ${r.status}`);
  return decode(Buffer.from(await r.arrayBuffer()));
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
  let ty = null; const tyNames = new Set(); const tyFound = new Map();
  try {
    ty = await fetchTaoyuan(since);
    ty.rows.forEach((x) => tyNames.add(x.k));
    console.log(`違反勞基法 ${TAOYUAN.city}（#${TAOYUAN.id}）：${ty.files} 個月，${WAGE_YEARS} 年內第 22、23 條 ${ty.rows.length.toLocaleString()} 列、${tyNames.size.toLocaleString()} 個名稱${ty.bad.length ? `；抓不到的月份 ${ty.bad.join('、')}` : ''}`);
  } catch (e) { failedCity.add(TAOYUAN.city); errors.push(e.message); console.log(`違反勞基法 ${TAOYUAN.city} 抓不到：${e.message}`); }
  const wage = {};
  // 抓不到的那個縣市沿用上次的
  Object.entries(prev.wage || {}).forEach(([tax, w]) => { if (failedCity.has(w.city)) wage[tax] = w; });
  if (byCity.size || ty) {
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
      if (ty) {
        const k = nameKey(c[3]);
        if (tyNames.has(k) && (/公司$/.test(k) || inCity(addr, [TAOYUAN.city]))) {
          if (!tyFound.has(k)) tyFound.set(k, []);
          tyFound.get(k).push(String(c[1] || '').replace(/\D/g, ''));
        }
      }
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
    if (ty) {
      const { wage: tw, stat: s } = await matchTaoyuan(ty.rows, tyFound, prev.wage || {}, askOwner);
      console.log(`${TAOYUAN.city}：${s.names} 個名稱 → 收 ${Object.keys(tw).length} 家（這次確認 ${s.ok}、上次確認過 ${s.kept}）；不收：稅籍檔沒有這個名稱 ${s.noTax}、負責人對不上 ${s.differ}、查不到負責人 ${s.unknown}、名單上的名字不完整 ${s.noOwner}、分不出哪一家 ${s.amb}`);
      Object.entries(tw).forEach(([t, w]) => { if (!wage[t]) wage[t] = w; });
      // 有幾個月抓不到：上次收過、還在期間內的留著
      if (ty.bad.length) Object.entries(prev.wage || {}).forEach(([t, w]) => { if (w.city === TAOYUAN.city && w.d >= since && !wage[t]) wage[t] = w; });
    }
  }

  const out = {
    generatedAt: now.toISOString(),
    source: [`https://data.gov.tw/dataset/${REJECT.id}`, ...[...WAGE, TAOYUAN].map((w) => `https://data.gov.tw/dataset/${w.id}`)],
    wageYears: WAGE_YEARS,
    counts: { reject: Object.keys(reject).length, wage: Object.keys(wage).length },
    total: Object.keys(reject).length + Object.keys(wage).length,
    errors,
    reject,
    wage,
  };
  if (process.argv.includes('--dry')) { console.log(`試跑，不寫檔：拒絕往來 ${out.counts.reject}、欠薪 ${out.counts.wage}`); return out; }
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(path.join(OUT, 'index.json'), `${JSON.stringify(out)}\n`);
  console.log(`寫入 leads/exclusion/index.json：拒絕往來 ${out.counts.reject}、欠薪 ${out.counts.wage}`);
}

if (process.argv[1] && /fetch-exclusion\.mjs$/.test(process.argv[1])) main().catch((e) => { console.error(e); process.exit(1); });

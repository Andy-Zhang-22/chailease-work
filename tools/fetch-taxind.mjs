/**
 * 稅籍行業（版本 491）：找名單各份公開名單裡的統編，對財政部稅籍檔的主行業 → leads/taxind/index.json。
 *
 * 使用者 2026/12/06：「行業還是以有機會循環性動用的行業別為主」→「給我工程業、貿易業、ai有相關的硬體製造業」→
 * 看了試算「好，營造廠放回來，其他都照你説的做」。
 * 動保、政府標案、出進口廠商三份本身沒有行業欄，登記清冊只分得出 11 個大類；這裡用統編補上稅籍的主行業（6 碼代號），
 * 網站拿來判斷「目標行業」（app.js `targetIndOf`）。
 *
 * 來源：https://eip.fia.gov.tw/data/BGMOPEN1.csv（322 MB，每月更新；fetch-biz、fetch-einv、fetch-exclusion 也在用），串流讀。
 *   欄位：營業地址,統一編號,總機構統一編號,營業人名稱,資本額,設立日期,組織別名稱,使用統一發票,行業代號,名稱,行業代號1,…
 * 只留 leads/ 底下各份名單出現過、登記在臺北、新北、桃園的統編（名單本來就只要北北桃）。
 * 輸出只有統編與行業代號（行業名稱另存一份代號表），不放公司名稱、負責人。Actions 記錄只印筆數。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { parseLine, halfWidth } from './fetch-einv.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const LEADS = path.resolve('leads');
const OUT = path.join(LEADS, 'taxind');
const TAX_SOURCE = 'https://eip.fia.gov.tw/data/BGMOPEN1.csv';
// 各份名單的統編欄位名稱（登記清冊是「統一編號」、動保是「客戶統編」）
export const TAX_COLS = ['統編', '統一編號', '客戶統編'];
export const NBT_RE = /^(臺北|台北|新北|桃園)/;

/** 一份 CSV 的文字 → 裡面所有 8 碼統編 */
export function taxIdsOfCsv(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
  const head = parseLine(lines[0] || '').map((h) => h.trim());
  const cols = head.map((h, i) => (TAX_COLS.includes(h) ? i : -1)).filter((i) => i >= 0);
  const out = new Set();
  if (!cols.length) return out;
  for (let i = 1; i < lines.length; i += 1) {
    if (!lines[i]) continue;
    const cells = parseLine(lines[i]);
    cols.forEach((c) => { const t = String(cells[c] || '').replace(/\D/g, ''); if (t.length === 8) out.add(t); });
  }
  return out;
}

/**
 * 稅籍檔的一列 → { taxId, code, name } 或 null（不在要的名單、不在北北桃、沒行業代號）。
 * want：要的統編 Set。
 */
export function pickRow(cells, want) {
  const taxId = String(cells[1] || '').replace(/\D/g, '');
  if (taxId.length !== 8 || !want.has(taxId)) return null;
  if (!NBT_RE.test(halfWidth(cells[0] || ''))) return null;
  const code = String(cells[8] || '').replace(/\D/g, '');
  if (!code) return null;
  return { taxId, code, name: String(cells[9] || '').trim() };
}

/** 收進來的列 → 輸出的 JSON（by：統編 → 代號；names：代號 → 行業名稱） */
export function buildIndex(rows, { fileDate = '', now = new Date() } = {}) {
  const by = {}; const names = {};
  rows.forEach((r) => { if (by[r.taxId]) return; by[r.taxId] = r.code; if (r.name && !names[r.code]) names[r.code] = r.name; });
  return { generatedAt: now.toISOString(), fileDate, total: Object.keys(by).length, codes: Object.keys(names).length, names, by };
}

async function csvFiles(dir) {
  const out = [];
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) { if (ent.name !== 'taxind' && ent.name !== 'listed') out.push(...await csvFiles(p)); } else if (ent.name.endsWith('.csv')) out.push(p);
  }
  return out;
}

async function main() {
  const want = new Set();
  const files = await csvFiles(LEADS);
  for (const f of files) taxIdsOfCsv(await fs.readFile(f, 'utf8')).forEach((t) => want.add(t));
  console.log(`leads/ 底下 ${files.length} 份 CSV，統編 ${want.size.toLocaleString()} 個`);
  if (!want.size) throw new Error('一個統編都沒有，名單檔的欄位對不上');
  const res = await fetch(TAX_SOURCE, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20 * 60000) });
  if (!res.ok || !res.body) throw new Error(`稅籍檔 HTTP ${res.status}`);
  const rl = readline.createInterface({ input: Readable.fromWeb(res.body) });
  let n = 0; let fileDate = ''; const rows = [];
  for await (const line of rl) {
    n += 1;
    if (n === 1) continue;   // 表頭
    const cells = parseLine(line);
    if (n === 2 && cells[0] && !cells[1]) { fileDate = cells[0]; continue; }   // 出檔日期那列
    const r = pickRow(cells, want);
    if (r) rows.push(r);
  }
  const idx = buildIndex(rows, { fileDate });
  console.log(`稅籍檔 ${n.toLocaleString()} 列（出檔 ${fileDate || '?'}），北北桃對到 ${idx.total.toLocaleString()} 個統編、${idx.codes} 種行業`);
  if (idx.total < 1000) throw new Error('對到的太少，稅籍檔欄位可能變了');
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(path.join(OUT, 'index.json'), `${JSON.stringify(idx)}\n`, 'utf8');
  console.log('寫入 leads/taxind/index.json');
}

if (process.argv[1] && /fetch-taxind\.mjs$/.test(process.argv[1])) {
  main().catch((err) => { console.error(`✗ ${err.message}`); process.exit(1); });
}

/**
 * 可談外幣（版本 523）：找名單裡董監事有境外公司（薩摩亞、英屬維京群島、塞席爾…）當法人代表的公司。
 *
 * 使用者 12/08：「我們中租可以服務美金 歐元 人民幣 日圓 港幣 新加坡幣，但須要撥款到客戶的OBU帳戶去」「我想找這類型的客戶」。
 * 公開資料查不到誰有 OBU；最接近的是「老闆在海外開了控股公司」——台商常用薩摩亞、BVI 這類公司持股，帳也常走 OBU。
 * 試算（12/08，探路分支 claude/probe-obu）：北北桃出進口貿易商＋AI 硬體 7,417 家，境外法人當董監的 47 家，45 家有電話；
 * 看了結果「好」「請做」：做成找名單合併頁的籤，每月自動查整個找名單，自動排除外商。
 *
 * 做法：
 *   1. 從 leads/ 的公開名單組出「找名單會列的公司」：北北桃、資本額 500 萬～未達 5 億、成立 10 年內（查不到成立年的照查）、名稱是公司。
 *   2. 每家查 g0v 的董監事名單（Registry.corpHolders，網站詳細頁「境外法人股東」同一支），180 天重查一次。
 *   3. 算「可談外幣」的：董監法人裡有境外（租稅天堂）公司，而且
 *        - 沒有其他外國法人（日商、美商、香港商、新加坡商…＝外商子公司，不是台商）；
 *        - 境外公司不是只有開曼、蓋曼、百慕達（多半是上市櫃集團的控股架構）；
 *        - 公司名不是「台灣／臺灣」開頭（外商在台子公司的取名）、不是外國公司在台；
 *        - 不是上市櫃公司本身、也不是上市櫃董事長的關係企業（leads/listed）。
 * 寫 leads/fx/index.json：{ generatedAt, counts, checked: { 統編: 'YYYY-MM-DD' }, fx: { 統編: '薩摩亞' } }（只有統編與地名）。
 * 記錄只印筆數。
 *
 * 用法：node tools/fetch-fx.mjs [--out leads] [--minutes 200] [--concurrency 4] [--limit N] [--dry]
 */
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { openfunFetch } from './openfun-key.mjs';

const require = createRequire(import.meta.url);
const { loadModules } = require('../tests/load.js');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const OUT = opt('out', 'leads');
const MINUTES = Number(opt('minutes', '200')) || 200;
const CONC = Math.max(1, Math.min(8, Number(opt('concurrency', '4')) || 4));
const LIMIT = Number(opt('limit', '0')) || 0;
const DRY = args.includes('--dry');
const FILE = path.join(OUT, 'fx', 'index.json');
const RECHECK_DAYS = 180;
const DEADLINE = Date.now() + MINUTES * 60000;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const fetchLikeBrowser = (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA }, signal: init.signal || AbortSignal.timeout(30000) });
const { Registry } = loadModules(['registry'], { fetch: openfunFetch(fetchLikeBrowser, { maxWithKey: 2000 }) });   // 版本 714：先帶歐噴的金鑰，最多 2,000 次（額度留給標案）

/* ---------------- 規則（純函式，tests/fx.test.js 測） ---------------- */

export const CAP_MIN = 5000000;
export const CAP_MAX = 500000000;
export const NBT_RE = /^(臺北|台北|新北|桃園)/;
// 境外（租稅天堂）→ 卡片上的短名
const HAVENS = [
  [/薩摩亞|SAMOA/i, '薩摩亞'], [/英屬維京|維京群島|VIRGIN|\bBVI\b/i, '英屬維京群島'], [/塞席爾|SEYCHELLES/i, '塞席爾'],
  [/貝里斯|BELIZE/i, '貝里斯'], [/模里西斯|MAURITIUS/i, '模里西斯'], [/安圭拉|ANGUILLA/i, '安圭拉'], [/馬紹爾|MARSHALL/i, '馬紹爾群島'],
  [/巴拿馬|PANAMA/i, '巴拿馬'], [/開曼|蓋曼|CAYMAN/i, '開曼'], [/百慕達|BERMUDA/i, '百慕達'],
];
const GROUP_HAVEN = new Set(['開曼', '百慕達']);   // 多半是上市櫃集團的控股架構
const FOREIGN_NAME_RE = /^(香港|澳門|美|日|韓|英|英屬[^商]{0,6}|德|法|荷蘭|新加坡|馬來西亞|薩摩亞|開曼群島|塞席爾|貝里斯|模里西斯|百慕達|瑞士|瑞典|義大利|加拿大|澳大利亞|澳洲|紐西蘭|泰|泰國|越南|菲律賓|印尼|印度|以色列|盧森堡|比利時|丹麥|芬蘭|挪威|奧地利|西班牙|愛爾蘭|安圭拉|巴拿馬|汶萊)商/;
export const havenOf = (corp) => { const t = String(corp || ''); const h = HAVENS.find(([re]) => re.test(t)); return h ? h[1] : ''; };

/**
 * res＝Registry.corpHolders 的結果、name＝公司名、big＝上市櫃或關係企業 → 回境外地名（可談外幣）或空字串
 */
export function fxOf(res, name, big) {
  if (!res || !res.ok || !Array.isArray(res.foreign) || !res.foreign.length) return '';
  if (big) return '';
  const n = String(name || '').trim();
  if (/^(台灣|臺灣)/.test(n) || FOREIGN_NAME_RE.test(n)) return '';
  const hv = res.foreign.map(havenOf);
  if (hv.some((h) => !h)) return '';   // 還有日商、美商、香港商…＝外商子公司
  const local = hv.filter((h) => !GROUP_HAVEN.has(h));
  return local.length ? local[0] : '';
}

/** 民國或西元日期 → 西元年；查不到回 0 */
export function yearOf(raw) {
  const m = String(raw || '').match(/^(\d{2,4})[/.-]/);
  if (!m) return 0;
  const y = +m[1];
  return y < 1000 ? y + 1911 : y;
}

/* ---------------- CSV ---------------- */

function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] || '').trim());
}
async function readCsv(file) {
  try {
    const t = parseCsv(await fs.readFile(file, 'utf8'));
    const head = (t[0] || []).map((h) => h.replace(/^﻿/, '').trim());
    return t.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  } catch (e) { return []; }
}
const readJson = async (file, d) => { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (e) { return d; } };
const num = (x) => Number(String(x || '').replace(/[,\s]/g, '')) || 0;

/* ---------------- 組候選 ---------------- */

export async function buildPool() {
  const pool = new Map();
  const add = (tax, name, addr, cap, founded) => {
    const t = String(tax || '').replace(/\D/g, '');
    if (t.length !== 8) return;
    const r = pool.get(t) || { name: '', addr: '', cap: 0, year: 0 };
    if (name && !r.name) r.name = name;
    if (addr && !r.addr) r.addr = addr;
    if (num(cap) && !r.cap) r.cap = num(cap);
    if (yearOf(founded) && !r.year) r.year = yearOf(founded);
    pool.set(t, r);
  };
  const srcs = [
    ['trade/trade.csv', '統編', '名稱', '地址', '資本額', '成立日期'],
    ['nhi/nhi.csv', '統編', '名稱', '地址', '資本額', '成立日期'],
    ['industry/industry.csv', '統編', '名稱', '地址', '資本額', '設立日期'],
    ['einv/einv.csv', '統編', '名稱', '地址', '資本額', '設立日期'],
    ['pcc/pcc.csv', '統編', '名稱', '地址', '資本額', '成立日期'],
    ['factory/factory.csv', '統編', '名稱', '地址', '資本額', '成立日期'],
    ['chattel/ntpc.csv', '客戶統編', '客戶名稱', '', '', '成立日期'],
  ];
  for (const [f, k, n, a, c, y] of srcs) (await readCsv(path.join(OUT, f))).forEach((r) => add(r[k], r[n], a ? r[a] : '', c ? r[c] : '', r[y]));
  // 登記清冊（新設立、變更）：北北桃三份
  let dirs = [];
  try { dirs = (await fs.readdir(OUT)).filter((d) => /^\d{5}$/.test(d)); } catch (e) { dirs = []; }
  for (const d of dirs) {
    for (const f of await fs.readdir(path.join(OUT, d))) {
      if (!/^(臺北市|新北市|桃園市)-/.test(f)) continue;
      (await readCsv(path.join(OUT, d, f))).forEach((r) => add(r['統一編號'], r['公司名稱'], r['公司所在地'], r['資本額'], r['核准設立日期']));
    }
  }
  for (const f of ['trade/capital.json', 'factory/capital.json', 'nhi/capital.json', 'pcc/capital.json']) {
    const m = await readJson(path.join(OUT, f), {});
    Object.entries(m).forEach(([t, v]) => { const r = pool.get(t); if (r && !r.cap && v) r.cap = num(v); });
  }
  for (const f of ['founded.json', 'trade/founded.json', 'chattel/founded.json', 'factory/founded.json', 'nhi/founded.json', 'pcc/founded.json']) {
    const m = await readJson(path.join(OUT, f), {});
    Object.entries(m).forEach(([t, v]) => { const r = pool.get(t); if (r && !r.year && v) r.year = yearOf(v); });
  }
  const thisYear = new Date().getUTCFullYear();
  const out = new Map();
  pool.forEach((r, t) => {
    if (!/公司/.test(r.name)) return;
    if (r.addr && !NBT_RE.test(r.addr)) return;
    if (!(r.cap >= CAP_MIN && r.cap < CAP_MAX)) return;
    if (r.year && thisYear - r.year > 15) return;   // 版本 527：10 → 15（只有年份，差 16 年以上才算太老；跟找名單同一條線）
    out.set(t, r);
  });
  return out;
}

async function bigSet() {
  const big = new Set();
  const own = await readJson(path.join(OUT, 'listed', 'owners.json'), {});
  Object.values(own || {}).forEach((l) => (Array.isArray(l) ? l : []).forEach((x) => { if (x && /^\d{8}$/.test(String(x.taxId))) big.add(String(x.taxId)); }));
  (await readCsv(path.join(OUT, 'listed', 'companies.csv'))).forEach((r) => { if (/^\d{8}$/.test(r['統一編號'] || '')) big.add(r['統一編號']); });
  return big;
}

/* ---------------- 主程式 ---------------- */

async function main() {
  const pool = await buildPool();
  const big = await bigSet();
  const prev = await readJson(FILE, {});
  const checked = prev.checked || {};
  const fx = prev.fx || {};
  const today = new Date().toISOString().slice(0, 10);
  const stale = (d) => !d || (Date.now() - Date.parse(d)) / 86400000 > RECHECK_DAYS;
  let todo = [...pool.keys()].filter((t) => stale(checked[t]));
  if (LIMIT) todo = todo.slice(0, LIMIT);
  console.log(`候選 ${pool.size} 家（北北桃、資本額 500 萬～未達 5 億、成立 15 年內）；這次要查 ${todo.length} 家`);
  let i = 0; let done = 0; let fail = 0; let timeUp = false;
  const worker = async () => {
    while (i < todo.length) {
      if (Date.now() > DEADLINE) { timeUp = true; return; }
      const t = todo[i++];
      const res = await Registry.corpHolders(t);
      if (!res.ok) { fail += 1; continue; }
      checked[t] = today;
      const h = fxOf(res, pool.get(t).name, big.has(t));
      if (h) fx[t] = h; else delete fx[t];
      done += 1;
      if (done % 1000 === 0) console.log(`  …查了 ${done} 家`);
    }
  };
  await Promise.all(Array.from({ length: CONC }, worker));
  // 不在候選裡的（變成 15 年以上、搬出北北桃…）留著查過的日期，可談外幣只留還在候選裡的
  Object.keys(fx).forEach((t) => { if (!pool.has(t)) delete fx[t]; });
  const byHaven = {};
  Object.values(fx).forEach((h) => { byHaven[h] = (byHaven[h] || 0) + 1; });
  const left = [...pool.keys()].filter((t) => stale(checked[t])).length;
  const data = { generatedAt: new Date().toISOString(), counts: { pool: pool.size, fx: Object.keys(fx).length, byHaven, left }, checked, fx };
  console.log(`查好 ${done} 家、失敗 ${fail} 家、還剩 ${left} 家${timeUp ? '（時間到）' : ''}；可談外幣 ${data.counts.fx} 家 ${JSON.stringify(byHaven)}`);
  if (DRY) return;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `${JSON.stringify(data)}\n`);
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `left=${left}\ntimeup=${timeUp ? 1 : 0}\n`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

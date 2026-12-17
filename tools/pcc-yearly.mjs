#!/usr/bin/env node
/**
 * 政府標案得標廠商的「近年每年得標金額」（版本 508）：leads/pcc/pcc.csv 裡的公司，一家一家用統編查 g0v 標案 API，
 * 照 assets/js/pcc-yearly.js 的規則（只算它自己得標的、分項只算自己那項、更正公告算一次、變更設計另列）算好，
 * 存進 leads/pcc/yearly.json：{ generatedAt, by: { 統編: { at, last, y: { 年: { n, c, o, x, xc } } } } }。
 *   at＝哪天算的；last＝算的時候 pcc.csv 上它的最近決標日（之後又得標就重算）。
 *
 * 每天在「每日政府標案得標（Actions 抓）」裡接在抓決標公告後面跑，有時間預算（--minutes），沒算完的明天接著算。順序：
 *   1. 還沒算過、而且像是每日新名單會挑的（北北桃、資本額 500 萬～未達 5 億、成立 10 年內或查不到成立日）——件數多的、最近得標的先
 *   2. 其他還沒算過的
 *   3. 算過之後又得標的
 *   4. 算了超過 90 天的（年份滾動、補上漏掉的）
 * 都是公開資料，順序只看公開欄位，跟使用者的名單無關。記錄只印家數與請求數，不印公司。
 * 匿名有流量限制：每次請求間隔 --gap 毫秒（預設 1,000；有 OPENFUN_TOKEN 預設 300），連續 5 家失敗（多半是被限流）就收工。
 *
 * 用法：node tools/pcc-yearly.mjs [--minutes 35] [--gap 1000] [--max 0]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PY = require(path.join(ROOT, 'assets/js/pcc-yearly.js'));

const DIR = path.join(ROOT, 'leads/pcc');
const REFRESH_DAYS = 90;
const DROP_DAYS = 400;   // 不在 pcc.csv 上、又超過這麼久沒重算的拿掉，檔案才不會一直長
const NORTH = /^(臺北|台北|新北|桃園)/;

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

/** 民國或西元的成立日期 → 西元年（查不到回 0） */
function foundedYear(s) {
  const m = String(s || '').match(/^(\d{2,4})[/\-.]/);
  if (!m) return 0;
  const y = Number(m[1]);
  return y < 1911 ? y + 1911 : y;
}

/** pcc.csv 的列（物件）＋已算的 → 要算的順序（純函式，測試在 tests/pcc-yearly.test.js） */
export function plan(rows, by, today) {
  const thisYear = Number(today.slice(0, 4));
  const ageDays = (iso) => (Date.parse(today) - Date.parse(iso)) / 86400000;
  const out = [];
  rows.forEach((o) => {
    const tax = String(o['統編'] || '').replace(/\D/g, '');
    if (tax.length !== 8) return;
    const have = by[tax];
    const addr = String(o['地址'] || '').replace(/^[\s\d\-－]+/, '');
    const cap = Number(String(o['資本額'] || '').replace(/\D/g, '')) || 0;
    const fy = foundedYear(o['成立日期']);
    const likely = NORTH.test(addr) && cap >= 5e6 && cap < 5e8 && (!fy || thisYear - fy <= 15);
    let tier;
    if (!have) tier = likely ? 1 : 2;
    else if ((o['最近決標日'] || '') > (have.last || '')) tier = 3;
    else if (!have.at || ageDays(have.at) > REFRESH_DAYS) tier = 4;
    else return;
    out.push({ tax, tier, n: Number(o['得標件數']) || 0, last: o['最近決標日'] || '' });
  });
  return out.sort((a, b) => a.tier - b.tier || b.n - a.n || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
}

/** 已算好的每年得標 → { 統編: [年, 今年金額(元), 前兩年平均(元；0＝前兩年沒得標)] }（純函式；規則在 pcc-yearly.js 的 surgeOf） */
export function surgeTable(by, capOf, today) {
  const out = {};
  Object.keys(by).sort().forEach((t) => {
    const x = PY.surgeOf(by[t], { today, capital: capOf.get(t) || 0 });
    if (x) out[t] = [x.year, x.amount, x.prev];
  });
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
  const token = String(process.env.OPENFUN_TOKEN || '').trim();
  const minutes = Number(opt('minutes', '35'));
  const gap = Number(opt('gap', '1000'));   // 版本 510：帶金鑰 0.3 秒一樣被 429（6 分鐘 90 次），改回 1 秒
  const max = Number(opt('max', '0'));
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const deadline = Date.now() + minutes * 60000;

  const table = parseCsv(await fs.readFile(path.join(DIR, 'pcc.csv'), 'utf8'));
  const head = table[0] || [];
  const rows = table.slice(1).map((cells) => Object.fromEntries(head.map((h, i) => [h, cells[i] || ''])));
  const file = path.join(DIR, 'yearly.json');
  let store = { by: {} };
  try { store = JSON.parse(await fs.readFile(file, 'utf8')); } catch { /* 第一次 */ }
  const by = store.by || {};

  // 不在名單上又很久沒重算的拿掉
  const onList = new Set(rows.map((o) => String(o['統編'] || '').replace(/\D/g, '')));
  let dropped = 0;
  Object.keys(by).forEach((t) => { if (!onList.has(t) && (!by[t].at || (Date.parse(today) - Date.parse(by[t].at)) / 86400000 > DROP_DAYS)) { delete by[t]; dropped += 1; } });

  const todo = plan(rows, by, today);
  const lastOf = new Map(rows.map((o) => [String(o['統編'] || '').replace(/\D/g, ''), o['最近決標日'] || '']));
  const tiers = [1, 2, 3, 4].map((t) => todo.filter((x) => x.tier === t).length);
  console.log(`近年得標金額：名單 ${rows.length} 家，已算 ${Object.keys(by).length} 家；這次要算 ${todo.length} 家（像新名單會挑的 ${tiers[0]}、其他沒算過 ${tiers[1]}、又得標 ${tiers[2]}、過期重算 ${tiers[3]}）`);
  console.log(token ? '帶歐噴資料庫金鑰' : `沒有金鑰，匿名查（每次請求間隔 ${gap} 毫秒）`);

  // 連線交給 tools/pcc-get.py（版本 510：Node 的 fetch 在 Actions 上連這個主機每次都失敗，Python 正常）。一行網址進、一行 JSON 出。
  const helper = spawn('python3', ['-u', path.join(ROOT, 'tools/pcc-get.py')], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = readline.createInterface({ input: helper.stdout });
  const waiting = [];
  lines.on('line', (l) => { const w = waiting.shift(); if (w) { try { w(JSON.parse(l)); } catch { w(null); } } });
  helper.on('exit', () => { while (waiting.length) waiting.shift()(null); });
  const once = (url) => new Promise((res) => { waiting.push(res); helper.stdin.write(`${url}\n`); });
  let calls = 0;
  const getJson = async (url) => {
    for (let i = 0; i < 3; i++) {
      const j = await once(url);
      if (j) return j;
      await new Promise((r) => setTimeout(r, gap * (i + 2) * 3));
    }
    return null;
  };

  // 版本 563：得標變多（今年得標是前兩年平均的 2 倍以上）另外存一份小檔 surge.json，找名單與名單卡片只讀這份（yearly.json 近 1 MB，只有詳細頁才讀）
  const capOf = new Map(rows.map((o) => [String(o['統編'] || '').replace(/\D/g, ''), Number(String(o['資本額'] || '').replace(/\D/g, '')) || 0]));
  const save = async () => {
    store = { generatedAt: new Date().toISOString(), source: `${PY.BASE}（用統編查得標的標案；規則見 assets/js/pcc-yearly.js）`, years: PY.KEEP_YEARS, by };
    await fs.writeFile(file, `${JSON.stringify(store)}\n`);
    const surge = surgeTable(by, capOf, today);
    await fs.writeFile(path.join(DIR, 'surge.json'), `${JSON.stringify({ generatedAt: store.generatedAt, by: surge })}\n`);
    return Object.keys(surge).length;
  };

  let done = 0; let failed = 0; let streak = 0; let stopWhy = '';
  for (const x of todo) {
    if (Date.now() > deadline) { stopWhy = '時間到'; break; }
    if (max && done >= max) { stopWhy = `到上限 ${max} 家`; break; }
    const r = await PY.compute(x.tax, getJson, { gapMs: gap, today });
    if (!r) {
      failed += 1; streak += 1;
      if (streak >= 5) { stopWhy = '連續 5 家查不到（多半是被限流），明天再接著算'; break; }
      continue;
    }
    streak = 0; calls += r.calls;
    by[x.tax] = { at: r.at, last: lastOf.get(x.tax) || '', y: r.y };
    done += 1;
    if (done % 50 === 0) { await save(); console.log(`  …算好 ${done} 家（請求 ${calls} 次）`); }
    await new Promise((res) => setTimeout(res, gap));
  }
  const surgeN = await save();
  helper.stdin.end();
  const left = todo.length - done;
  console.log(`→ 算好 ${done} 家、失敗 ${failed} 家、請求 ${calls} 次；拿掉過期 ${dropped} 家；還剩 ${Math.max(0, left)} 家${stopWhy ? `（${stopWhy}）` : ''}。yearly.json 共 ${Object.keys(by).length} 家；得標變多 ${surgeN} 家`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });

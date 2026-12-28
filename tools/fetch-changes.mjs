/**
 * 公司變更歷程（版本 536）：找名單裡的公司查 g0v 的變更紀錄，標近兩年增資幾次、剛遷址、剛換董監 → leads/changes/index.json。
 *
 * 使用者 12/08：「還有什麼歐噴能做的」→ 第 1 項「公司變更歷程（每日新名單逐家標近兩年增資幾次、剛遷址、剛換董監）」→「都做」。
 * 來源：歐噴資料庫 tw.openfun~api~company 的 API 本體 company.g0v.ronny.tw（免金鑰）：/api/show/{統編}?with_changelog=true。
 *   _change_logs：{ 欄位: [{ db_updated_at（秒）, old_value, new_value }] }，12/08 在 Actions 探路確認；時間是 g0v 抓到變更的時間（通常晚幾天）。
 *   以前的「剛增資」只看留著的幾期變更清冊（leads/1xxxx）；這裡看得到更久以前的。
 * 候選跟可談外幣同一份（tools/fetch-fx.mjs buildPool：北北桃、資本額 500 萬～未達 5 億、成立 15 年內）；每家 30 天重查一次，時間到就停、下次接著查。
 * 寫 { generatedAt, counts, checked: { 統編: 'YYYY-MM-DD' }, ch: { 統編: { up, upAt, cap: [最近一次增資前, 後]（元，版本 563）, capAt, move, board } } }（只有統編、次數、年月；記錄只印筆數）。
 *
 * 版本 663（使用者 12/25 講中租企金的組別分工：一般組不能做有甲、乙、丙營造牌的公司 →「好啊」）：同一次查詢順便看「所營事業資料」
 *   有沒有 E101011 綜合營造業（甲、乙、丙等綜合營造業登記的就是這一項，是許可業務，要先拿到營造業許可才登記得上去），
 *   有的記在 bd: { 統編: 1 }（只有統編）。專業營造業（E103…）、土木包工業（E102011）不算。
 *
 * 版本 667：g0v 開始限流（12/26 在 Actions 探路：間隔 1.5 秒連查 60 家全過，間隔 0.7 秒就開始回 429；版本 663 上線那兩次全部重查各只查成 1,609、544 家，其餘都是 429）。
 *   改成一次一家、每家間隔 1.3 秒，碰到 429 退 10 秒再試；一次（200 分鐘）大約查 8,000 多家，查不完下次接著查。
 *   使用者 12/26：「查商工登記不能用歐噴的金鑰去查嗎」→ 探路實測可以：帶歐噴資料庫的金鑰（OPENFUN_TOKEN，Bearer）間隔 0.3 秒連查 120 家全過，
 *   不帶的對照組第 19 家起一半回 429（這個 API 就是歐噴的「台灣公司資料 API」tw.openfun~api~company）。有金鑰時間隔預設 0.3 秒，一次就查得完；沒有金鑰照 1.3 秒。金鑰不印出來。
 *   還沒看過營造牌的（上次查的日期早於 BD_SINCE）也算要重查——不用再靠 --all 從頭來。每月排三天跑，才輪得完 1.8 萬家。
 *
 * 用法：node tools/fetch-changes.mjs [--out leads] [--minutes 200] [--gap 1300] [--limit N] [--dry] [--all]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { openfunFetch } from './openfun-key.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const OUT = opt('out', 'leads');
const MINUTES = Number(opt('minutes', '200')) || 200;
const TOKEN = String(process.env.OPENFUN_TOKEN || '').trim();   // 版本 667：歐噴資料庫的金鑰，帶了不被限流
const GAP = Math.max(200, Number(opt('gap', TOKEN ? '300' : '1300')) || 1300);   // 版本 667：每家間隔（毫秒）；匿名一秒超過一家就擋
const LIMIT = Number(opt('limit', '0')) || 0;
const DRY = args.includes('--dry');
const ALL = args.includes('--all');   // 版本 563：不管上次什麼時候查的，全部重查一次（多記了欄位時用）
const FILE = path.join(OUT, 'changes', 'index.json');
const RECHECK_DAYS = 30;
export const BD_SINCE = '2026-12-25';   // 版本 663 起才看營造牌：上次查的日期比這天早的，還沒看過
const DEADLINE = Date.now() + MINUTES * 60000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
// 版本 714：帶金鑰、額度用完換匿名慢慢查，都在 openfun-key.mjs（以前額度一用完就整個收工）
const ofFetch = openfunFetch((u, i) => fetch(u, i), { keyGap: GAP, anonGap: Math.max(GAP, 1300) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- 規則（純函式，tests/openfun.test.js 測） ---------------- */

const num = (x) => Number(String(x ?? '').replace(/[,\s]/g, '')) || 0;
const ymOf = (sec) => new Date(sec * 1000).toISOString().slice(0, 7);
/** 董監事名單的值 → 姓名集合（只看人，不看持股數） */
export function boardNames(v) {
  let x = v;
  if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { x = []; } }
  const list = Array.isArray(x) ? x : (x && typeof x === 'object' ? Object.values(x) : []);
  return new Set(list.map((x) => String((x && (x['姓名'] || x.name)) || '').trim()).filter(Boolean));
}
/**
 * 變更紀錄 → { up: 近兩年增資幾次, upAt: 最近一次年月, move: 一年內遷址年月, board: 一年內換董監年月 }；都沒有回 null
 * now：毫秒
 */
export function changesOf(logs, now = Date.now()) {
  if (!logs || typeof logs !== 'object') return null;
  const y2 = now / 1000 - 730 * 86400;
  const y1 = now / 1000 - 365 * 86400;
  const ev = (k) => (Array.isArray(logs[k]) ? logs[k] : []).filter((e) => e && Number(e.db_updated_at) > 0);
  // 增資：實收資本額或資本總額變大，同一個月算一次
  const upMonths = new Set();
  // 版本 563：最近一次增資從多少到多少（元）也記下來——營造廠增資跨過乙等／甲等的資本額門檻＝可能要升等（openfun.js gradeUpOf）。
  // 股份有限公司看實收資本額，沒有才看資本總額。
  const lastUp = {};
  for (const k of ['實收資本額(元)', '資本總額(元)']) {
    ev(k).forEach((e) => {
      const t = Number(e.db_updated_at);
      if (!(t >= y2 && num(e.new_value) > num(e.old_value) && num(e.old_value) > 0)) return;
      upMonths.add(ymOf(t));
      if (!lastUp[k] || t > lastUp[k].t) lastUp[k] = { t, from: num(e.old_value), to: num(e.new_value) };
    });
  }
  const capUp = lastUp['實收資本額(元)'] || lastUp['資本總額(元)'] || null;
  const latest = (list) => list.reduce((m, e) => (Number(e.db_updated_at) > m ? Number(e.db_updated_at) : m), 0);
  const moves = ev('公司所在地').filter((e) => Number(e.db_updated_at) >= y1 && String(e.old_value || '').trim() && String(e.old_value).trim() !== String(e.new_value || '').trim());
  const boards = ev('董監事名單').filter((e) => {
    if (Number(e.db_updated_at) < y1) return false;
    const a = boardNames(e.old_value); const b = boardNames(e.new_value);
    if (!a.size || !b.size) return false;
    return [...b].some((n) => !a.has(n)) || [...a].some((n) => !b.has(n));
  });
  const out = {};
  if (upMonths.size) { out.up = upMonths.size; out.upAt = [...upMonths].sort().pop(); }
  if (capUp) { out.cap = [capUp.from, capUp.to]; out.capAt = ymOf(capUp.t); }
  if (moves.length) out.move = ymOf(latest(moves));
  if (boards.length) out.board = ymOf(latest(boards));
  return Object.keys(out).length ? out : null;
}

/** 版本 663：g0v 的公司資料有沒有登記 E101011 綜合營造業（「所營事業資料」是 [[代碼, 名稱], …]，也收字串、物件） */
export function isBuilder(data) {
  const v = data && data['所營事業資料'];
  if (!v) return false;
  let text = '';
  try { text = typeof v === 'string' ? v : JSON.stringify(v); } catch (e) { text = ''; }
  return /(^|[^A-Z0-9])E101011(?!\d)/.test(text);
}

/** 版本 667：這家要不要重查——沒查過、超過 30 天、或上次查的時候還沒看營造牌（早於 BD_SINCE） */
export function isStale(d, now = Date.now()) {
  return !d || d < BD_SINCE || (now - Date.parse(d)) / 86400000 > RECHECK_DAYS;
}

/* ---------------- 主程式 ---------------- */

// 回 { ok, data } 或 { ok: false, limited }；429（限流）退 10、20 秒再試，連三次還是 429 就回 limited，由主程式決定要不要收工
async function show(t) {
  let limited = false;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await ofFetch(`https://company.g0v.ronny.tw/api/show/${t}?with_changelog=true`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (r.ok) { const j = await r.json(); return { ok: true, data: j.data || null }; }
      if (r.status === 404) return { ok: true, data: null };
      limited = r.status === 429;
      await r.arrayBuffer().catch(() => null);
    } catch (e) { limited = false; }
    await sleep(limited ? 10000 * (i + 1) : 1500 * (i + 1));
  }
  return { ok: false, limited };
}

async function main() {
  const { buildPool } = await import('./fetch-fx.mjs');
  const pool = await buildPool();
  const prev = await fs.readFile(FILE, 'utf8').then(JSON.parse).catch(() => ({}));
  const checked = prev.checked || {};
  const ch = prev.ch || {};
  const bd = prev.bd || {};
  const today = new Date().toISOString().slice(0, 10);
  const stale = (d) => isStale(d);
  let todo = [...pool.keys()].filter((t) => ALL || stale(checked[t]));
  if (LIMIT) todo = todo.slice(0, LIMIT);
  console.log(`候選 ${pool.size} 家；這次要查 ${todo.length} 家（${TOKEN ? '帶歐噴資料庫金鑰' : '沒有金鑰，匿名查'}，每家間隔 ${GAP} 毫秒）`);
  let done = 0; let fail = 0; let timeUp = false; let limitedRow = 0; let gaveUp = false;
  for (const t of todo) {
    if (Date.now() > DEADLINE) { timeUp = true; break; }
    const res = await show(t);
    if (!res.ok) {
      fail += 1;
      // 連續 5 家都被限流（每家已經退過 10＋20＋30 秒）：這次先收工，查好的照存，下次接著查
      limitedRow = res.limited ? limitedRow + 1 : 0;
      if (limitedRow >= 5) { gaveUp = true; break; }
      continue;
    }
    limitedRow = 0;
    checked[t] = today;
    const c = res.data ? changesOf(res.data._change_logs) : null;
    if (c) ch[t] = c; else delete ch[t];
    if (res.data && isBuilder(res.data)) bd[t] = 1; else delete bd[t];
    done += 1;
    if (done % 1000 === 0) console.log(`  …查了 ${done} 家`);
    await sleep(GAP);
  }
  Object.keys(ch).forEach((t) => { if (!pool.has(t)) delete ch[t]; });
  Object.keys(bd).forEach((t) => { if (!pool.has(t)) delete bd[t]; });
  const vals = Object.values(ch);
  const left = [...pool.keys()].filter((t) => stale(checked[t])).length;
  const counts = { pool: pool.size, up: vals.filter((x) => x.up).length, up2: vals.filter((x) => x.up >= 2).length, move: vals.filter((x) => x.move).length, board: vals.filter((x) => x.board).length, bd: Object.keys(bd).length, left };
  console.log(`查好 ${done} 家、失敗 ${fail} 家、還剩 ${left} 家${timeUp ? '（時間到，下次接著查）' : ''}${gaveUp ? '（一直被限流，先收工，下次接著查）' : ''}；近兩年增資 ${counts.up}（兩次以上 ${counts.up2}）、一年內遷址 ${counts.move}、一年內換董監 ${counts.board}、登記綜合營造業 ${counts.bd}`);
  // 版本 667：時間到、而且這次真的有進度（查好 1,000 家以上）才請排程馬上再跑一次接著查；一直被擋、沒進度的不接，免得空轉
  if (timeUp && done >= 1000 && left > 0) console.log('接著查：是');
  if (DRY) return;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `${JSON.stringify({ generatedAt: new Date().toISOString(), counts, checked, ch, bd })}\n`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

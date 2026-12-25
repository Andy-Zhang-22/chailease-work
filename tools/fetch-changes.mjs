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
 * 用法：node tools/fetch-changes.mjs [--out leads] [--minutes 200] [--concurrency 4] [--limit N] [--dry] [--all]
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const OUT = opt('out', 'leads');
const MINUTES = Number(opt('minutes', '200')) || 200;
const CONC = Math.max(1, Math.min(8, Number(opt('concurrency', '4')) || 4));
const LIMIT = Number(opt('limit', '0')) || 0;
const DRY = args.includes('--dry');
const ALL = args.includes('--all');   // 版本 563：不管上次什麼時候查的，全部重查一次（多記了欄位時用）
const FILE = path.join(OUT, 'changes', 'index.json');
const RECHECK_DAYS = 30;
const DEADLINE = Date.now() + MINUTES * 60000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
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

/* ---------------- 主程式 ---------------- */

async function show(t) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://company.g0v.ronny.tw/api/show/${t}?with_changelog=true`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (r.ok) { const j = await r.json(); return { ok: true, data: j.data || null }; }
      if (r.status === 404) return { ok: true, data: null };
    } catch (e) { /* 重試 */ }
    await sleep(1500 * (i + 1));
  }
  return { ok: false };
}

async function main() {
  const { buildPool } = await import('./fetch-fx.mjs');
  const pool = await buildPool();
  const prev = await fs.readFile(FILE, 'utf8').then(JSON.parse).catch(() => ({}));
  const checked = prev.checked || {};
  const ch = prev.ch || {};
  const bd = prev.bd || {};
  const today = new Date().toISOString().slice(0, 10);
  const stale = (d) => !d || (Date.now() - Date.parse(d)) / 86400000 > RECHECK_DAYS;
  let todo = [...pool.keys()].filter((t) => ALL || stale(checked[t]));
  if (LIMIT) todo = todo.slice(0, LIMIT);
  console.log(`候選 ${pool.size} 家；這次要查 ${todo.length} 家`);
  let i = 0; let done = 0; let fail = 0; let timeUp = false;
  const worker = async () => {
    while (i < todo.length) {
      if (Date.now() > DEADLINE) { timeUp = true; return; }
      const t = todo[i++];
      const res = await show(t);
      if (!res.ok) { fail += 1; continue; }
      checked[t] = today;
      const c = res.data ? changesOf(res.data._change_logs) : null;
      if (c) ch[t] = c; else delete ch[t];
      if (res.data && isBuilder(res.data)) bd[t] = 1; else delete bd[t];
      done += 1;
      if (done % 1000 === 0) console.log(`  …查了 ${done} 家`);
      await sleep(100);
    }
  };
  await Promise.all(Array.from({ length: CONC }, worker));
  Object.keys(ch).forEach((t) => { if (!pool.has(t)) delete ch[t]; });
  Object.keys(bd).forEach((t) => { if (!pool.has(t)) delete bd[t]; });
  const vals = Object.values(ch);
  const left = [...pool.keys()].filter((t) => stale(checked[t])).length;
  const counts = { pool: pool.size, up: vals.filter((x) => x.up).length, up2: vals.filter((x) => x.up >= 2).length, move: vals.filter((x) => x.move).length, board: vals.filter((x) => x.board).length, bd: Object.keys(bd).length, left };
  console.log(`查好 ${done} 家、失敗 ${fail} 家、還剩 ${left} 家${timeUp ? '（時間到）' : ''}；近兩年增資 ${counts.up}（兩次以上 ${counts.up2}）、一年內遷址 ${counts.move}、一年內換董監 ${counts.board}、登記綜合營造業 ${counts.bd}`);
  if (DRY) return;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `${JSON.stringify({ generatedAt: new Date().toISOString(), counts, checked, ch, bd })}\n`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

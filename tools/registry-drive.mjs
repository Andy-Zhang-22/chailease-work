/**
 * 重點推廣名單的商工登記更新，改在 GitHub Actions 後台跑。
 *
 * 使用者：「我的重點電推名單的自動透過商工登記更新的步驟也能在後台自動跑嗎」。
 * 名單不在 GitHub 上（在瀏覽器與使用者自己的雲端硬碟），所以這支走雲端硬碟：
 *
 *   1. 用 Google 服務帳號讀雲端硬碟裡的「電話推廣名單-同步資料.json」（使用者要把這個檔分享給服務帳號）
 *   2. 每一筆客戶拿統編（沒統編用名稱）查商工登記——用網站自己的 registry.js，跟瀏覽器裡一模一樣
 *   3. 比對名單上的欄位（跟 app.js 的 REGISTRY_FIELDS 同一套）：資本總額、實收資本額、負責人、地址、成立年、核准變更日期
 *   4. 這個 repo 是公開的，Actions 的執行紀錄誰都看得到，所以紀錄裡只印筆數；差異的明細寫進同步檔的
 *      設定 registry-drive-report，網站「從商工登記更新公司資料」視窗會顯示。
 *      report 模式：只寫報告，不動任何客戶資料（先跑幾天確認無誤）
 *      write 模式：把差異寫成「編輯」（edits＋editsAt，跟瀏覽器套用登記的做法一樣，詳細頁可還原）、
 *      記查核時間與變更登記歷程（regAt／regChanges），把 registry-auto-last 設成今天（瀏覽器那條每日
 *      更新看到今天跑過就不重跑），用 sync.js 的 mergeDumps 跟雲端最新版合併後寫回。寫回前先把
 *      雲端硬碟目前的版本釘住（keepForever），出事可以從版本紀錄退回。
 *
 * 需要下面兩種之一：
 *   GDRIVE_ACCESS_TOKEN     由 workflow 的 google-github-actions/auth 用 Workload Identity 聯盟換來的存取權杖
 *                           （使用者的 Google Cloud 組織政策禁止建立服務帳號金鑰，走這條不用金鑰）
 *   GDRIVE_SERVICE_ACCOUNT  服務帳號的 JSON 金鑰（放 repo Secrets）；組織允許建金鑰的話比較簡單
 * 用法：node tools/registry-drive.mjs [--mode report|write] [--limit N] [--mirror] [--only-new]
 *
 * --only-new（版本 506）：只查「從來沒查過商工登記」的（regAt 是空的）——每日新名單剛挑進來的、後台剛匯入的。
 *   使用者 2026/12/07：「為甚麼每天挑進來的名單沒有一起確認?」「變成我都要自己去看他負責人是誰」。
 *   全名單那支排在清晨 05:17，但 GitHub 的排程常晚好幾個小時（12/06 上午 10:24 才跑、12/07 到上午 10 點還沒跑），
 *   當天挑進來的公司早上打電話時還沒有負責人。所以挑完名單、匯完名單的同一個工作裡接著跑這個，十幾家一兩分鐘查完。
 *   這個模式不動 registry-auto-last／registry-backend-last／摘要（那是全名單那支的「今天跑過了」記號，
 *   這裡寫了會把全名單那支沒跑的事蓋掉），報告接在上一份全名單報告的前面，不取代它。
 */
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import { FILE_NAME, resolveAuth, findFile, download, modifiedTimeOf, pinCurrentRevision, upload } from './drive-lib.mjs';

const require = createRequire(import.meta.url);
const { loadModules } = require('../tests/load.js');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const MODE = opt('mode', 'report') === 'write' ? 'write' : 'report';
const LIMIT = Number(opt('limit', '0')) || 0;
const FORCE_MIRROR = args.includes('--mirror');
const ONLY_NEW = args.includes('--only-new');
const DELAY = Number(opt('delay', '300')) || 300;
// 時間預算（版本 427）：Google 的存取權杖一小時過期，11/10、11/11 查了 110、71 分鐘才寫回，雲端硬碟回 401。
// 預設 45 分鐘內查得完多少算多少，最久沒查的先；剩下的明天接著查
const BUDGET = Number(opt('budget', '45')) || 45;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const fetchLikeBrowser = (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA }, signal: init.signal || AbortSignal.timeout(45000) });
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- 純邏輯（跟 app.js 同一套規則，測試也測這幾個） ---------------- */

const REGISTRY_FIELDS = [
  ['taxId', '統一編號'], ['capital', '資本總額（仟元）'], ['capitalPaid', '實收資本額（仟元）'],
  ['owner', '負責人'], ['address', '登記地址'], ['founded', '成立時間'], ['regChanged', '最近異動日期'],
];
const FIELD_LABEL = Object.fromEntries(REGISTRY_FIELDS);
const REG_KIND_ORDER = ['capitalUp', 'capitalDown', 'address', 'owner', 'other'];
/** 登記現況不是營業中（跟 app.js 的 CLOSED_RE 同一條）：解散、撤銷、廢止、清算、停業、歇業、合併消滅 */
const CLOSED_RE = /解散|撤銷|廢止|清算|停業|歇業|消滅|撤回/;
/**
 * 成立時間（版本 711，使用者 2026/12/28「填寫到完整日期」）：登記給的是 2025/08/13，以前只留年份，現在整個日期寫進名單。
 * 登記只給年份就只有年份；「1911年0月0日」是登記上沒有日期，當成沒查到。
 */
const foundedDate = (v) => { const d = v.match(/^((?:19|20)\d{2})[/-](\d{2})[/-](\d{2})$/); if (d) return `${d[1]}/${d[2]}/${d[3]}`; const y = v.match(/^(\d{4})/); return y && y[1] !== '1911' ? y[1] : ''; };
/** 年份一樣＝只是補上月日（或登記這次只回年份），不算公司變更登記 */
const sameFoundedYear = (a, b) => String(a || '').slice(0, 4) === String(b || '').slice(0, 4);
const registryValue = (key, data) => { const v = String((data && data[key]) || '').trim(); return key === 'founded' ? foundedDate(v) : v; };
/** 舊資料的地址一格裡寫「104登記：… / 公司登記：…」：登記地址取「公司登記」那段（跟 normalize.js 的 splitAddress 同一條規則），不然會跟登記查到的永遠不一樣 */
const registeredAddress = (raw) => {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  const m1 = text.match(/104登記[：:]\s*(.+?)\s*[\/／]\s*公司登記[：:]\s*(.+)$/); if (m1) return m1[2].trim();
  const m2 = text.match(/公司登記[：:]\s*(.+?)\s*[\/／]\s*104登記[：:]\s*(.+)$/); if (m2) return m2[1].trim();
  const only = text.match(/^(?:104登記|公司登記)[：:]\s*(.+)$/); if (only) return only[1].trim();
  return text;
};
const listValue = (key, r) => { const v = String((r && r[key]) || '').trim(); if (key === 'address') return registeredAddress(v); return v; };

/** 名單上這筆現在的樣子＝原始資料蓋上使用者（或上次登記更新）的編輯 */
const viewOf = (rec, st) => (st && st.edits ? { ...rec, ...st.edits } : rec);

const regDateISO = (v) => { const ms = regDateMs(v); return ms ? new Date(ms).toISOString().slice(0, 10) : ''; };
const regDateMs = (v) => { const m = String(v || '').match(/(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})/); if (!m) return 0; const y = +m[1] < 1911 ? +m[1] + 1911 : +m[1]; return Date.UTC(y, +m[2] - 1, +m[3]); };
/** 查到的核准變更日期比名單上的舊：備援來源的舊快照，整筆不套用（跟 app.js staleRegistry 同一條規則） */
const staleRegistry = (r, data) => { const mine = regDateMs(listValue('regChanged', r)); const got = regDateMs(registryValue('regChanged', data)); return !!(mine && got && got < mine); };

/** 登記查到的跟名單不一樣的欄位 { key: { from, to } }；查到有值才算；資料比名單舊就回空的 */
function diffFields(r, data) {
  const changes = {};
  if (staleRegistry(r, data)) return changes;
  REGISTRY_FIELDS.forEach(([key]) => {
    const now = listValue(key, r); const next = registryValue(key, data);
    if (key === 'founded' && next.length === 4 && sameFoundedYear(now, next)) return;   // 登記這次只給年份，不要把名單上的完整日期改短
    if (next && next !== now) changes[key] = { from: now, to: next };
  });
  return changes;
}

/** 分類成變更登記：增資／減資、地址、負責人、其他；原本空白的不算變更（app.js classifyRegistryChanges） */
function classify(changes, r) {
  const kinds = new Set();
  const num = (v) => Number(String(v || '').replace(/[^\d.]/g, '')) || 0;
  const paidNow = num((changes.capitalPaid && changes.capitalPaid.to) || (r && r.capitalPaid));
  Object.entries(changes).forEach(([key, ch]) => {
    if (!String(ch.from || '').trim()) return;
    if (key === 'regChanged') return;
    if (key === 'founded' && sameFoundedYear(ch.from, ch.to)) return;   // 只補上月日
    if (key === 'capital' || key === 'capitalPaid') {
      const a = num(ch.from); const b = num(ch.to);
      if (key === 'capital' && paidNow && a === paidNow) return;
      if (b > a) kinds.add('capitalUp'); else if (b < a) kinds.add('capitalDown');
    } else if (key === 'address') kinds.add('address');
    else if (key === 'owner') kinds.add('owner');
    else kinds.add('other');
  });
  return REG_KIND_ORDER.filter((k) => kinds.has(k));
}

/**
 * 把查核結果套進 dump 的 states（回傳新的 dump，不改原本的）。
 * 跟瀏覽器的 recordRegistryChecks＋applyRegistryDiffs 做一樣的事：
 * 有差異 → edits 蓋上去、editsAt＝現在；regAt＝現在；有變更登記 → regChanges 往上加一筆。
 * 查不到 → regAt＋regError。settings 的 registry-auto-last 設成今天。
 */
const STATE_SPECIAL = new Set(['recordId', 'updatedAt', 'fieldAt', 'edits', 'editsAt', 'editsFieldAt', 'group', 'groupIds', 'groupAt', 'regAt', 'regError', 'regChanges', 'regChange', 'chance', 'chanceAt', 'remindAt', 'remindNote', 'remindSetAt']);   // 沒傳 special 時的備份；正式跑用網站 sync.js 的那份
function applyResults(dump, results, opts) {
  const { now, today, mergeRegChanges, regHistoryOf, onlyNew = false } = opts;
  const states = new Map((dump.states || []).map((s) => [s.recordId, s]));
  let edited = 0;
  results.forEach((res) => {
    const prev = states.get(res.recordId) || { recordId: res.recordId };
    const st = { ...prev };
    if (!res.ok) {
      st.regAt = now; st.regError = String(res.reason || '查不到').split('\n')[0].slice(0, 120);
    } else {
      st.regAt = now; delete st.regError;
      if (res.status) st.regStatus = res.status;   // 登記現況（核准設立、解散、停業…）：網站的「登記現況提醒」看這個
      const kinds = classify(res.changes, res.view);
      if (kinds.length) {
        const kept = {};
        Object.entries(res.changes).forEach(([key, ch]) => { if (String(ch.from || '').trim() && !(key === 'founded' && sameFoundedYear(ch.from, ch.to))) kept[key] = ch; });
        // 日期寫登記上的最近異動日期，不是跑的那天（使用者：「變更日期不是 10/10，是依最近異動日期」）
        st.regChanges = mergeRegChanges([{ date: regDateISO(res.regChanged) || today, kinds, changes: kept }], regHistoryOf(prev));
        [st.regChange] = st.regChanges;
      }
      if (Object.keys(res.changes).length) {
        st.edits = { ...(prev.edits || {}) };
        // 逐欄記時間（版本 611）：只推這次真的動到的欄位，裝置上還沒上傳的別欄編輯（例如手機剛改的電話）才不會被這包蓋掉
        st.editsFieldAt = prev.editsFieldAt ? { ...prev.editsFieldAt } : Object.fromEntries(Object.keys(prev.edits || {}).map((k) => [k, prev.editsAt || 0]));
        Object.entries(res.changes).forEach(([key, ch]) => { st.edits[key] = ch.to; st.editsFieldAt[key] = now; });
        st.editsAt = now;
        edited += 1;
      }
    }
    /*
     * 一定要帶 fieldAt（版本 611）。以前後台寫的狀態沒有 fieldAt，同步合併時就當成「每個欄位都是現在改的」：
     * 手機剛記的通話結果、下次聯絡日還沒上傳，後台這筆比較新，合併後那幾欄被洗成空的（卡片變回沒打過、沒排日期）。
     * 原本就沒有 fieldAt 的舊狀態，把它已經有的欄位記成原本的 updatedAt（跟合併時對舊資料的算法一樣）。
     */
    const special = opts.special || STATE_SPECIAL;
    st.fieldAt = prev.fieldAt ? { ...prev.fieldAt }
      : Object.fromEntries(Object.keys(prev).filter((k) => !special.has(k)).map((k) => [k, prev.updatedAt || 0]));
    if (res.ok && res.status) st.fieldAt.regStatus = now;
    st.updatedAt = Math.max(prev.updatedAt || 0, now);
    states.set(res.recordId, st);
  });
  const settings = { ...(dump.settings || {}) };
  if (onlyNew) return { ...dump, states: [...states.values()], settings, edited };   // 只查新進的：「今天跑過了」的記號留給全名單那支
  settings['registry-auto-last'] = { v: today, at: now };
  settings['registry-backend-last'] = { v: today, at: now };   // 只有後台會寫：網站三天內看到就不自己跑（版本 330）
  const okCount = results.filter((r) => r.ok).length;
  settings['registry-auto-summary'] = { v: `後台查 ${results.length} 筆，更新 ${edited} 筆，${results.length - okCount} 筆查不到`, at: now };
  return { ...dump, states: [...states.values()], settings, edited };
}

// 雲端硬碟的存取（權杖、找檔、釘版本、上傳）搬到 drive-lib.mjs，後台挑新名單那支（feed-drive.mjs）共用

/* ---------------- 主流程 ---------------- */

const SETUP = `還沒設定 Google 的存取（Actions 變數 GCP_WIF_PROVIDER＋GCP_SERVICE_ACCOUNT，或 Secrets 的 GDRIVE_SERVICE_ACCOUNT 都沒有），這次沒有查。設定步驟見 README「重點推廣名單：商工登記更新改在後台跑」。`;

/** 要查的名單：有統編或名稱的，最久沒查過商工登記的排前面（沒查過＝0 最前）；時間預算到了停，明天從沒輪到的接著查 */
function orderTargets(records, states, { onlyNew = false } = {}) {
  const regAtOf = (r) => Number(((states && states.get(r.id)) || {}).regAt || 0);
  const list = records.filter((r) => r && r.id && (r.taxId || r.company)).sort((a, b) => regAtOf(a) - regAtOf(b));
  return onlyNew ? list.filter((r) => !regAtOf(r)) : list;
}

async function main() {
  const summary = [];
  const out = (line) => { console.log(line); summary.push(line); };
  const auth = await resolveAuth();
  // 版本 611：在 Actions 上拿不到 Google 的存取要算失敗（以前綠燈結束，看門狗以為查過了）
  if (!auth) { out(SETUP); await writeSummary(summary); if (process.env.GITHUB_ACTIONS && MODE === 'write') process.exitCode = 1; return; }
  const { token, saEmail } = auth;

  const w = loadModules(['normalize', 'registry', 'sync'], { fetch: fetchLikeBrowser });
  const { Registry, DriveSync } = w;
  const file = await findFile(token);
  if (!file) throw new Error(`雲端硬碟裡找不到「${FILE_NAME}」，或還沒分享給服務帳號 ${saEmail || '（見設定）'}（要給「編輯者」權限）`);
  const dump = await download(token, file.id);
  const records = Array.isArray(dump.records) ? dump.records : [];
  const states = new Map((dump.states || []).map((s) => [s.recordId, s]));
  const setting = (k) => ((dump.settings || {})[k] || {}).v || '';
  const useMirror = FORCE_MIRROR || setting('registry-mirror') === '1';
  if (setting('registry-auto') === '0') out('※ 網站設定裡「每天自動更新」是關的；後台照查，但只在 write 模式才會寫回。');
  out(`同步檔：${records.length} 筆客戶（雲端最後修改 ${file.modifiedTime}），模式 ${MODE}${useMirror ? '，允許 g0v 鏡像' : ''}${ONLY_NEW ? '，只查從沒查過的' : ''}`);

  const targets = orderTargets(records, states, { onlyNew: ONLY_NEW });
  if (ONLY_NEW && !targets.length) { out('沒有從沒查過商工登記的，這次不用查。'); await writeSummary(summary); return; }
  const list = LIMIT ? targets.slice(0, LIMIT) : targets;
  const results = [];
  let fails = 0;
  const started = Date.now();
  for (let i = 0; i < list.length; i += 1) {
    if (Date.now() - started > BUDGET * 60000) { out(`⏱ 時間預算 ${BUDGET} 分鐘到了：查了 ${i}／${list.length} 筆，其餘明天接著查（最久沒查的先）。`); break; }
    const rec = list[i];
    const view = viewOf(rec, states.get(rec.id));
    const res = await Registry.lookupCompany({ taxId: String(view.taxId || '').replace(/\D/g, ''), name: view.company }, { useMirror });
    if (!res.ok) { results.push({ recordId: rec.id, company: view.company, ok: false, reason: res.reason }); fails += 1; }
    else { results.push({ recordId: rec.id, company: view.company, ok: true, changes: diffFields(view, res.data), view, label: res.label, regChanged: registryValue('regChanged', res.data), status: String((res.data && res.data.status) || '').trim() }); fails = 0; }
    if ((i + 1) % 50 === 0) console.log(`  …${i + 1}/${list.length}`);
    // 連續查不到太多筆就是被擋了，別再耗
    if (fails >= 8 && results.every((r) => !r.ok)) { out(`✗ 前 ${fails} 筆全部連不上（${String(res.reason || '').split('\n')[0]}），來源被擋住，這次停止。`); await writeSummary(summary); process.exitCode = 1; return; }
    if (DELAY) await nap(DELAY);
  }
  const okList = results.filter((r) => r.ok);
  const diffs = okList.filter((r) => Object.keys(r.changes).length);
  const failed = results.filter((r) => !r.ok);
  const missing = failed.filter((r) => /查無資料|沒有一筆的統編是|只回了部分欄位|不是 8 碼/.test(String(r.reason || '')));
  const sourceDown = !okList.length && failed.length === results.length && !missing.length && results.length > 0;
  out(`查了 ${results.length} 筆（${Math.round((Date.now() - started) / 1000)} 秒）：${diffs.length} 筆跟登記不一致，${failed.length} 筆查不到（其中 ${missing.length} 筆是登記上真的沒有）。明細在網站選單「從商工登記更新公司資料」裡。`);
  if (sourceDown) { out('✗ 每一筆都失敗，是來源連不上，不是資料的問題；這次不寫回。'); await writeSummary(summary); process.exitCode = 1; return; }

  const now = Date.now();
  const today = new Date(now + 8 * 3600000).toISOString().slice(0, 10);   // 台灣日期
  const report = buildReport({ mode: MODE, today, results, diffs, failed, missing, seconds: Math.round((now - started) / 1000), onlyNew: ONLY_NEW });

  // 寫回：釘住目前版本 → 重新下載最新版（使用者可能剛同步過）→ 套上結果 → 合併 → 上傳
  // report 模式只把報告寫進設定，客戶資料一個字都不動
  const pinned = await pinCurrentRevision(token, file.id);
  const latestTime = await modifiedTimeOf(token, file.id);
  const base = latestTime !== file.modifiedTime ? await download(token, file.id) : dump;
  const patched = MODE === 'write'
    ? applyResults(base, results, { now, today, mergeRegChanges: DriveSync.mergeRegChanges, regHistoryOf: DriveSync.regHistoryOf, special: DriveSync.STATE_SPECIAL, onlyNew: ONLY_NEW })
    : { ...base, settings: { ...(base.settings || {}) }, edited: 0 };
  patched.settings['registry-drive-report'] = { v: ONLY_NEW ? stackReport(report, ((base.settings || {})['registry-drive-report'] || {}).v) : report, at: now };
  const merged = DriveSync.mergeDumps(base, { ...patched, records: [], logs: [] });
  const keep = MODE === 'write' && !ONLY_NEW ? ['registry-auto-last', 'registry-auto-summary', 'registry-backend-last', 'registry-drive-report'] : ['registry-drive-report'];
  merged.settings = { ...(merged.settings || {}), ...Object.fromEntries(keep.map((k) => [k, patched.settings[k]])) };
  await upload(token, file.id, merged);
  out(MODE === 'write'
    ? `已寫回雲端硬碟：更新 ${patched.edited} 筆的欄位，${results.length} 筆記了查核時間${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。下次開網站同步就會看到。`
    : '（report 模式：只把報告寫進同步檔，客戶資料沒動。確認幾天沒問題後把 Actions 變數 REGISTRY_DRIVE_MODE 設成 write。）');
  await writeSummary(summary);
}

/** 給網站看的報告（純文字，最多一萬多字；同步檔的設定會進 localStorage，不能太大） */
function buildReport({ mode, today, results, diffs, failed, missing, seconds, onlyNew = false }) {
  const KIND = { capitalUp: '增資', capitalDown: '減資', address: '變更地址', owner: '變更負責人', other: '其他' };
  const lines = [`${today} 後台商工登記${onlyNew ? '（剛挑進／剛匯入、從沒查過的）' : '更新'}（${mode === 'write' ? '已套用' : '只列差異、沒套用'}）：查 ${results.length} 筆，${seconds} 秒；${diffs.length} 筆跟登記不一致，${failed.length} 筆查不到（${missing.length} 筆登記上真的沒有）。`];
  // 登記現況不是營業中的（使用者點頭的「登記現況提醒」）：只列出來，不自動標禁止推廣
  const closed = results.filter((r) => r.ok && CLOSED_RE.test(String(r.status || '')));
  if (closed.length) lines.push('', `※ ${closed.length} 筆登記現況不是營業中（網站名單上方會提醒，禁不禁止推廣你決定）：`, ...closed.slice(0, 60).map((r) => `  ・${r.company}：${r.status}`));
  if (diffs.length) {
    lines.push('', `▍有差異的 ${diffs.length} 筆`);
    // 只補成立時間月日的不逐家列（第一次會有好幾百家，把真的變更擠掉）
    const dateOnly = (d) => Object.entries(d.changes).every(([k, ch]) => k === 'founded' && ch.from && sameFoundedYear(ch.from, ch.to));
    const filled = diffs.filter(dateOnly).length;
    if (filled) lines.push(`• ${filled} 筆只是把成立時間補到完整日期`);
    diffs.filter((d) => !dateOnly(d)).forEach((d) => {
      const kinds = classify(d.changes, d.view);
      lines.push(`• ${d.company}${kinds.length ? `（${kinds.map((k) => KIND[k]).join('、')}）` : '（補齊空白欄位）'}：${Object.entries(d.changes).map(([k, ch]) => `${FIELD_LABEL[k]} ${ch.from || '（空）'} → ${ch.to}`).join('；')}`);
    });
  }
  if (failed.length) {
    lines.push('', `▍查不到的 ${failed.length} 筆`);
    failed.forEach((f) => lines.push(`• ${f.company}：${String(f.reason || '').split('\n')[0].slice(0, 80)}`));
  }
  const text = lines.join('\n');
  return text.length > 12000 ? `${text.slice(0, 12000)}\n…（太長，後面略）` : text;
}

/** 只查新進的那份報告疊在上一份前面（不取代全名單那份）；太長就切掉舊的尾巴 */
function stackReport(fresh, prev) {
  const text = prev ? `${fresh}\n\n────────\n${prev}` : fresh;
  return text.length > 12000 ? `${text.slice(0, 12000)}\n…（太長，後面略）` : text;
}

async function writeSummary(lines) {
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

export { diffFields, classify, applyResults, viewOf, buildReport, stackReport, staleRegistry, regDateMs, orderTargets, REGISTRY_FIELDS, CLOSED_RE };

if (process.argv[1] && /registry-drive\.mjs$/.test(process.argv[1])) {
  main().catch((err) => { console.error(`✗ ${err.message}`); process.exit(1); });
}

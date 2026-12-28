// 資料來源看門狗（版本 518）：每天看各個抓資料的排程有沒有跑成、資料有沒有進來，沒跑成的自己補跑。
// 使用者 2026/12/07：「如果沒抓…請自己開始動作更新」「不要再遺漏」「我不想要下次還需要我提醒才更新名單」。
//   - 該跑的排程（每天、每週、每月）到了該完成的時間還沒有成功的一次 → 用 workflow_dispatch 補跑（帶跟排程一樣的參數）。
//     正在跑、排隊中的不補；同一支今天已經由機器人補過 2 次還是不成功的就不再補，記成「要人看」。
//   - 「收公司電腦／Mac 下載的清冊」最近一次失敗、之後又沒成功過的 → 重新執行那一次（同一包 PDF）。
//   - 後台程式語法檢查（tools/*.mjs 的 node --check、tools/*.sh 的 bash -n、tools/*.py 的 py_compile）：壞了補跑也沒用，記成「要人看」。
//     版本 507 那次 feed-drive.mjs 少一個反引號，排程一啟動就壞，這裡會在下一次看門狗就抓到。
//   - 資料本身（只看、不能補的）：標案最新決標日、公司／商業登記清冊期別（Mac／公司電腦每月 6 日起抓）、工廠清冊期別（19 日起抓）。
//     這幾個雲端抓不到，落後就寫「要開 Mac 或公司電腦」。104 在 Mac 的同步檔裡，雲端看不到，這裡不管。
//   - 排程分支上有機器人推的 leads/ 資料、main 還沒有（每月清冊、補成立年那些推送不會自己叫「得標資料自動合併」）→ 叫它合進 main，網站才看得到（版本 519）。
// 結果印在記錄與 job summary，也寫 watchdog.json（Claude 每天早上看這份）；只印 workflow 名稱、日期、筆數，不印任何公司。
// 用法（Actions 上，.github/workflows/watchdog.yml）：GITHUB_TOKEN=… GITHUB_REPOSITORY=owner/repo node tools/watchdog.mjs [--dry-run] [--out watchdog.json]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOUR = 3600 * 1000;
const TW = 8 * HOUR;

// 要盯的排程。due：台灣時間幾點以後應該已經跑完——GitHub 排程常拖好幾個小時（11/10 動保拖了 7 小時），所以抓排程時間再加 6～9 小時，免得排程還沒輪到就補跑、跑兩次。
export const JOBS = [
  { file: 'daily-feed-drive.yml', name: '每日新名單', every: 'day', due: 10, inputs: { mode: 'write' } },
  { file: 'daily-registry-drive.yml', name: '商工登記核對', every: 'day', due: 8, inputs: { mode: 'write' } },   // 版本 632：12 → 8，早上那次看門狗就補跑（排在 05:17，常拖到上班後，新名單早上沒負責人）
  { file: 'fetch-pcc.yml', name: '政府標案', every: 'day', due: 12, inputs: {} },
  { file: 'daily-listed.yml', name: '上市櫃動態', every: 'day', due: 8, inputs: {} },   // 版本 632：13 → 8（排在 06:17）
  { file: 'daily-news.yml', name: '生意新聞', every: 'day', due: 8, inputs: {} },   // 版本 649：排在 06:05、12:05
  // 版本 696：中午那一次另外盯。早上那次成功後，中午那次被 GitHub 拖延（12/26 拖到 18:51、12/27 到 15:38 還沒跑）上面那條看不出來。
  // from：只算今天幾點以後的執行；還沒到 due 就不看（不回頭看昨天）
  { file: 'daily-news.yml', name: '生意新聞（中午）', every: 'day', from: 12, due: 13, inputs: {} },
  { file: 'weekly-registry-check.yml', name: '商工登記健檢', every: 'week', due: 0, inputs: {} },
  { file: 'weekly-lawsuit.yml', name: '工程款訴訟', every: 'week', windowDays: 5, due: 0, inputs: {} },   // 週一、週四各一次：五天內要有一次成功
  { file: 'monthly-biz.yml', name: '商行／企業社', every: 'month', day: 8, due: 13, inputs: {} },
  { file: 'monthly-leads.yml', name: '新公司清冊（補成立年）', every: 'month', day: 8, due: 18, inputs: {} },
  { file: 'monthly-trade.yml', name: '出進口廠商', every: 'month', day: 9, due: 13, inputs: {} },
  { file: 'monthly-chattel.yml', name: '動保清冊', every: 'month', day: 10, due: 19, inputs: {} },
  { file: 'monthly-nhi.yml', name: '健保新投保單位', every: 'month', day: 10, due: 13, inputs: {} },
  { file: 'monthly-einv.yml', name: '電子發票', every: 'month', day: 11, due: 13, inputs: {} },
  { file: 'monthly-exclusion.yml', name: '排除訊號', every: 'month', day: 12, due: 13, inputs: {} },
  { file: 'monthly-taxind.yml', name: '稅籍行業', every: 'month', day: 13, due: 13, inputs: {} },
  { file: 'monthly-industry.yml', name: '產業名單（含剛租／剛買辦公室）', every: 'month', days: [3, 14, 23], due: 13, inputs: {} },
  { file: 'monthly-fx.yml', name: '可談外幣', every: 'month', day: 15, due: 13, inputs: {} },
  { file: 'monthly-govnews.yml', name: '政府公告', every: 'month', day: 16, due: 13, inputs: {} },
  { file: 'monthly-openfun.yml', name: '歐噴其他資料', every: 'month', day: 17, due: 13, inputs: {} },
  { file: 'monthly-changes.yml', name: '公司變更歷程', every: 'month', day: 18, due: 13, inputs: {} },
  { file: 'monthly-factory.yml', name: '新設工廠（含剛買／剛租廠房）', every: 'month', days: [3, 13, 20, 23], due: 13, inputs: {} },
];
// 有排程但不在上面清單的（版本 611：測試會逐一比對，新排程沒放進 JOBS 也沒列在這裡就會失敗）：看門狗自己、放颱風假（沒抓到不影響名單）、鏡像網站（每次推送也會跑）
// holidays-gov.yml（版本 634）：每月一次，抓不到網站照內建假日表，不用盯
// call-brief.yml（版本 642）：花 API 額度，不自動補跑；一天三次，下一次會接著補
// registry-new.yml（版本 717）：一天五次的補查，漏一次下一次會補，清晨全名單那支也會查到
export const UNWATCHED = ['registry-new.yml', 'watchdog.yml', 'nightly-typhoon.yml', 'deploy-mirror.yml', 'holidays-gov.yml', 'call-brief.yml'];
// 失敗就重新執行同一次（輸入是電腦推上來的檔案）
export const RERUN_ON_FAIL = [{ file: 'inbox-gcis.yml', name: '收電腦下載的清冊' }];
export const MAX_BOT_DISPATCH_PER_DAY = 2;
// 只算正式分支上的執行（功能分支上試跑的不算數）
export const BRANCHES = ['main', 'claude/telemarketing-website-hf2uwj'];

/** 台灣時間的年、月、日、時、星期 */
export function tw(ms) {
  const d = new Date(ms + TW);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), wd: d.getUTCDay() };
}
/** 台灣某天 00:00 的毫秒 */
export function twMidnight(y, m, d) { return Date.UTC(y, m - 1, d) - TW; }

/** 這一期的起點（之後要有一次成功），還沒到該完成的時間就回 null */
export function windowStart(job, now) {
  const t = tw(now);
  /*
   * 每天的：還沒到今天該跑完的時間，就看「昨天那一期」（版本 611）。以前這時候一律回「還沒到」：
   * GitHub 把看門狗自己也延後到半夜才跑的那幾天（12/11～12/16 連六天都落在 00～05 點），每天的四支排程永遠是「還沒到」，
   * 昨天沒跑成也不會補、也沒人知道。
   */
  if (job.every === 'day' && job.from != null) return t.h >= job.due ? twMidnight(t.y, t.m, t.d) + job.from * HOUR : null;   // 一天裡的第二次（版本 696）
  if (job.every === 'day') return t.h >= job.due ? twMidnight(t.y, t.m, t.d) : twMidnight(t.y, t.m, t.d) - 24 * HOUR;
  if (job.every === 'week') return now - (job.windowDays || 8) * 24 * HOUR;   // 週日跑；八天內要有一次成功（一週跑兩次的給 windowDays）
  if (job.every === 'month') {
    // days：一個月跑好幾次的（版本 525，實價登錄每 10 天）→ 看今天以前最近的那一次
    const day = [...(job.days || [job.day])].sort((a, b) => b - a).find((d) => t.d > d || (t.d === d && t.h >= job.due));
    return day == null ? null : twMidnight(t.y, t.m, day);
  }
  return null;
}

const isBot = (r) => /github-actions/.test(((r.triggering_actor || r.actor || {}).login) || '');

/**
 * 決定每支排程要怎麼辦。runs：那支 workflow 最近的執行（GitHub API 的 workflow_runs，新到舊）。
 * 回 { state: ok|running|wait|dispatch|stuck, note }
 */
export function judge(job, allRuns, now) {
  const runs = allRuns.filter((r) => !r.head_branch || BRANCHES.includes(r.head_branch));
  const start = windowStart(job, now);
  if (start == null) return { state: 'wait', note: '還沒到該跑完的時間' };
  const since = runs.filter((r) => Date.parse(r.created_at) >= start);
  /*
   * 只有排程或手動觸發的成功才算數（版本 611）。程式合併進來時 push 也會觸發一次，但那一次不抓資料（只是檢查程式），
   * 以前也被算成「成功」：工程款訴訟 12/21 排程失敗，看門狗卻因為 12/17 合併時那一次一直寫成功。
   */
  const ok = since.find((r) => r.status === 'completed' && r.conclusion === 'success' && r.event !== 'push' && r.event !== 'pull_request');
  const early = job.every === 'day' && tw(now).h < job.due;   // 現在看的是昨天那一期
  if (ok) return early ? { state: 'wait', note: '還沒到今天該跑完的時間（上一期有成功）' } : { state: 'ok', note: `成功 ${ok.created_at}` };
  if (runs.some((r) => r.status !== 'completed' && Date.parse(r.created_at) >= now - 6 * HOUR)) return { state: 'running', note: '正在跑或排隊中' };
  const t = tw(now);
  const today = twMidnight(t.y, t.m, t.d);
  const botToday = runs.filter((r) => r.event === 'workflow_dispatch' && isBot(r) && Date.parse(r.created_at) >= today).length;
  const failed = since.find((r) => r.status === 'completed');
  const why = `${early ? '昨天那一期沒有成功；' : ''}${failed ? `上次 ${failed.conclusion}（${failed.created_at}）` : '這一期還沒跑'}`;
  if (botToday >= MAX_BOT_DISPATCH_PER_DAY) return { state: 'stuck', note: `${why}；今天已補跑 ${botToday} 次還是沒成功，要人看` };
  return { state: 'dispatch', note: why };
}

/** 收清冊那支：最近一次失敗而且之後沒成功過 → 重跑那一次（同一次只重跑一回） */
export function judgeRerun(runs) {
  const last = runs.find((r) => r.status === 'completed');
  if (!last || last.conclusion === 'success' || last.conclusion === 'skipped') return { state: 'ok', note: last ? `最近 ${last.conclusion}` : '還沒跑過' };
  if ((last.run_attempt || 1) >= 2) return { state: 'stuck', note: `重跑過還是 ${last.conclusion}，要人看` };
  return { state: 'rerun', note: `上次 ${last.conclusion}（${last.created_at}）`, runId: last.id };
}

/** 排程分支比 main 多的只有 leads/ 資料 → 該叫「得標資料自動合併」（compare：GitHub compare API 的結果） */
export function judgeLeadsMerge(cmp) {
  if (!cmp || !cmp.ahead_by) return { state: 'ok', note: '網站的資料跟排程分支一樣' };
  const files = (cmp.files || []).map((f) => f.filename);
  const other = files.filter((f) => !f.startsWith('leads/'));
  /*
   * 分支上有程式檔、同時又有資料還沒進 main（版本 611）：以前回「正常」，但這種時候自動合併不會動，
   * 網站上的資料就停在那裡、所有檢查都說正常（12 月 Mac 直接推程式到排程分支，標案卡了幾天就是這樣）。改成標 ⚠ 讓人看到。
   */
  const data = files.length - other.length;
  if (other.length && data) return { state: 'late', note: `分支上有 ${other.length} 個程式檔還沒合併，卡住 ${data} 個資料檔進不了 main（網站看不到新資料）；要把程式合併或移走` };
  if (other.length) return { state: 'ok', note: `分支上有 ${other.length} 個程式檔還沒合併，等使用者說「合併」` };
  return { state: 'merge', note: `分支多 ${cmp.ahead_by} 個資料 commit（${files.length} 個檔）還沒進 main` };
}

/** 上一個上班日（只看週末，不看國定假日）的 YYYY-MM-DD；標案抓的是「昨天以前」的決標公告 */
export function lastWorkday(now) {
  let ms = twMidnight(tw(now).y, tw(now).m, tw(now).d) - 24 * HOUR;
  for (;;) { const t = tw(ms); if (t.wd !== 0 && t.wd !== 6) return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`; ms -= 24 * HOUR; }
}
/** 這個月該有的清冊期別＝上個月（民國年月，2026/12 → 11511） */
export function wantPeriod(now) {
  const t = tw(now);
  return t.m === 1 ? `${t.y - 1912}12` : `${t.y - 1911}${String(t.m - 1).padStart(2, '0')}`;
}

/** 資料本身（只看）：回 [{ name, state: ok|late|wait, note }] */
export function checkData(now, data) {
  const out = [];
  const t = tw(now);
  // 標案：上午 10 點以後應該有上一個上班日的決標（國定假日那天本來就沒有，落後一天先當正常）
  if (data.pccLatest) {
    const want = lastWorkday(now);
    const lag = (Date.parse(want) - Date.parse(data.pccLatest)) / (24 * HOUR);
    out.push({ name: '標案最新決標日', state: t.h < 10 || lag <= 1 ? 'ok' : 'late', note: `${data.pccLatest}（應到 ${want}）` });
  }
  const want = wantPeriod(now);
  const period = (name, have, day, who) => {
    if (t.d < day) return out.push({ name, state: 'wait', note: `${have || '—'}；每月 ${day} 日起抓` });
    const ok = have && !(have < want);
    out.push({ name, state: ok ? 'ok' : 'late', note: ok ? have : `只有 ${have || '—'}，應有 ${want}；${who}` });
  };
  // 6 日起 Mac／公司電腦抓；給兩天緩衝（Mac 週末才一定開）
  period('公司登記清冊', data.cmpyLatest, 8, '要 Mac 或公司電腦開著（gcis-monthly）');
  period('商業登記清冊', data.bmsLatest, 8, '要 Mac 或公司電腦開著（gcis-monthly）');
  period('工廠清冊', data.factoryPeriod, 22, '要 Mac 或公司電腦開著（factory-monthly）');
  return out;
}

/** 後台程式語法檢查：回壞掉的檔名 */
export function syntaxCheck(dir = path.join(ROOT, 'tools')) {
  const bad = [];
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f);
    const cmd = f.endsWith('.mjs') || f.endsWith('.js') ? [process.execPath, ['--check', p]]
      : f.endsWith('.sh') ? ['bash', ['-n', p]]
      : f.endsWith('.py') ? ['python3', ['-c', 'import ast,sys; ast.parse(open(sys.argv[1], encoding="utf-8").read())', p]] : null;
    if (!cmd) continue;
    try { execFileSync(cmd[0], cmd[1], { stdio: 'pipe' }); } catch (e) { bad.push(f); }
  }
  return bad;
}

function readJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } }
/** 讀 leads/ 的資料狀態（dataDir＝main 分支的 checkout） */
export function readData(dataDir) {
  const latestKey = (j) => (j && j.periods ? Object.keys(j.periods).sort().pop() : '') || '';
  return {
    pccLatest: (readJson(path.join(dataDir, 'leads/pcc/index.json')) || {}).latestDate || '',
    cmpyLatest: latestKey(readJson(path.join(dataDir, 'leads/index.json'))),
    bmsLatest: latestKey(readJson(path.join(dataDir, 'leads/biz/monthly/index.json'))),
    factoryPeriod: (readJson(path.join(dataDir, 'leads/factory/registry.json')) || {}).period || '',
  };
}

async function gh(method, url, body) {
  const res = await fetch(`https://api.github.com${url}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${url} → HTTP ${res.status}`);
  return res.status === 204 || res.status === 201 ? null : res.json();
}

async function main() {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry-run');
  const outFile = args.includes('--out') ? args[args.indexOf('--out') + 1] : '';
  const dataDir = args.includes('--data') ? args[args.indexOf('--data') + 1] : ROOT;
  const repo = process.env.GITHUB_REPOSITORY;
  const ref = process.env.DISPATCH_REF || 'claude/telemarketing-website-hf2uwj';
  const now = Date.now();
  const rows = [];
  const bad = syntaxCheck();
  rows.push({ kind: '語法', name: '後台程式語法', state: bad.length ? 'stuck' : 'ok', note: bad.length ? `壞掉：${bad.join('、')}（補跑也沒用，要修程式）` : '全部正常' });
  for (const job of JOBS) {
    let r;
    try {
      const runs = (await gh('GET', `/repos/${repo}/actions/workflows/${job.file}/runs?per_page=30`)).workflow_runs || [];
      r = judge(job, runs, now);
      if (r.state === 'dispatch' && bad.length) r = { state: 'stuck', note: `${r.note}；程式語法壞掉，先不補跑` };
      if (r.state === 'dispatch') {
        if (!dry) await gh('POST', `/repos/${repo}/actions/workflows/${job.file}/dispatches`, { ref, inputs: job.inputs });
        r = { state: 'redo', note: `${r.note} → ${dry ? '（空跑）應補跑' : '已補跑'}` };
      }
    } catch (e) { r = { state: 'stuck', note: `查不到：${e.message}` }; }
    rows.push({ kind: '排程', name: job.name, file: job.file, ...r });
  }
  for (const job of RERUN_ON_FAIL) {
    let r;
    try {
      const runs = (await gh('GET', `/repos/${repo}/actions/workflows/${job.file}/runs?per_page=10`)).workflow_runs || [];
      r = judgeRerun(runs);
      if (r.state === 'rerun') {
        if (!dry) await gh('POST', `/repos/${repo}/actions/runs/${r.runId}/rerun`);
        r = { state: 'redo', note: `${r.note} → ${dry ? '（空跑）應重跑' : '已重跑'}` };
      }
    } catch (e) { r = { state: 'stuck', note: `查不到：${e.message}` }; }
    rows.push({ kind: '排程', name: job.name, file: job.file, ...r });
  }
  {
    let r;
    try {
      r = judgeLeadsMerge(await gh('GET', `/repos/${repo}/compare/main...${encodeURIComponent(ref)}`));
      if (r.state === 'merge') {
        if (!dry) await gh('POST', `/repos/${repo}/actions/workflows/auto-merge-leads.yml/dispatches`, { ref });
        r = { state: 'redo', note: `${r.note} → ${dry ? '（空跑）應合併' : '已叫自動合併'}` };
      }
    } catch (e) { r = { state: 'stuck', note: `查不到：${e.message}` }; }
    rows.push({ kind: '資料', name: '網站上的資料', ...r });
  }
  for (const d of checkData(now, readData(dataDir))) rows.push({ kind: '資料', ...d });

  const icon = { ok: '✓', wait: '…', running: '⏳', redo: '↻', late: '⚠', stuck: '✗' };
  const lines = rows.map((r) => `${icon[r.state] || '?'} ${r.kind}｜${r.name}：${r.note}`);
  const summary = { at: new Date(now).toISOString(), ok: rows.every((r) => ['ok', 'wait', 'running'].includes(r.state)), rows };
  console.log(lines.join('\n'));
  if (outFile) fs.writeFileSync(outFile, `${JSON.stringify(summary, null, 1)}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 資料來源看門狗\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
  if (bad.length) process.exit(1);   // 語法壞掉讓這次變紅，記錄上看得到
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });

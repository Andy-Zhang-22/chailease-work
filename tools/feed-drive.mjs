/*
 * 每日新名單改在 GitHub Actions 後台挑（版本 321）。
 *
 * 使用者：「每日新名單＋補電話：挑今天的新名單、查 Google 地圖電話、沒電話的跳過，5 點做完寫進同步檔」→「Ok」。
 *
 * 做法不是把挑名單的邏輯再寫一遍，而是在 Actions 上用無頭的 Chromium 打開網站本身：
 *   1. 用服務帳號（Workload Identity 聯盟換來的權杖）冒充「已登入 Google」——網站的 DriveSync 只認 google.accounts.oauth2
 *      的 token client，這裡塞一個假的進去，回的就是那把權杖；跟瀏覽器測試（tests/e2e/test-sync-race.js）同一招。
 *   2. 網站自己同步雲端硬碟的「電話推廣名單-同步資料.json」（使用者已分享給服務帳號）。
 *   3. 呼叫網站的 dailyFeed({ force: true, awaitPhones: true })：挑今天的新名單、先對貿易署電話表、再用 Google 地圖補電話，
 *      跟使用者手機上跑的是同一份程式（額度、比例、假日、沒電話的跳過、以前刪掉的不挑……全部照舊）。
 *      Google 的金鑰放 Secrets（PLACES_API_KEY）；金鑰有「網站限制」的話，送 Google 的請求把 Referer 改成網站的網址。
 *   4. 每月 1 日（或手動指定）順便 phoneBackGoogle()：「找不到電話」收起來的公司用 Google 地圖再查一次，查到只提醒。
 *   5. 再同步一次寫回雲端硬碟；網站的設定 daily-feed-on＝今天會一起同步，使用者開網站就不會再挑一次。
 *
 * report 模式：整套照跑，但送去雲端硬碟的「上傳」都被攔下來假裝成功，什麼都不會寫回（只看筆數對不對）。
 * 這個 repo 是公開的，Actions 的紀錄誰都看得到：這裡只印筆數，不印公司名、電話。
 *
 * 用法：node tools/feed-drive.mjs [--mode report|write] [--nophone auto|yes|no] [--recheck auto|yes|no] [--model sonnet|opus] [--compare yes] [--hunt104 0] [--hunt104-usd 50]
 *   --research yes：每日新名單候選上網查擴張訊號（版本 349 起預設不查）。--model：查訊號用哪個模型（版本 335，預設 sonnet）。--recheck-max：主力客戶一次查幾家（預設 120；版本 348 使用者要把到期的點數用掉）。--compare yes：比較模式，不管今天挑過沒都再挑一批（跟網站「再補」一樣），
 *   只能配 report（不寫回），拿來看另一個模型在同一批候選上查到幾家訊號。
 *   recheck（版本 328）：主力客戶每月 1 日上網查一次擴張訊號（customerIntel，一個月最多 120 家，約 NT$80）
 *   --deals <檔>（版本 493）：使用者給的成交客戶 [{ taxId, dealWon }] 補記成交日（只動名單上已經有的那幾家的成交日）就寫回，只印家數
 *   --credit-files <檔>（版本 682）：送件表做完帶回來的 [{ taxId 或 id（名單 id）, url, name, rev（文件算的年營業額，仟元）, revNote, ask: [要跟客戶確認的事], docs: [還缺的文件], facts: [[標題, 內容]] }] 併進設定 credit-files（assets/js/pack.js 讀；詳細頁「📊 送件表」與小卡）就寫回，只印家數；同一家整筆換掉，什麼都沒有或 clear: true＝拿掉
 *   --fit-rules <檔>（版本 666）：「能不能做」的規則整份換進設定 fit-rules（assets/js/fit.js 讀；規則不放 repo）就寫回，只印條數；檔案是 { clear: true } 就清掉
 *   --mascot <檔>（版本 712）：使用者自己的吉祥物換成同一張照片的大尺寸去背貼紙（設定 mascot-photo）就寫回；檔案是 { data: 'data:image/webp;base64,…', was: 現在那張的字串長度 }，現在那張長度對不上（他自己換過了）就不動。照片不進 repo、不印內容
 *   --found-phones <檔>（版本 473）：把上網查到的電話併進設定 found-phones（依統編，同一家新的蓋舊的；tel 空白＝拿掉那一家）就寫回，只印家數
 *   --new-quota <N>（或環境變數 NEW_QUOTA；版本 471）：只把「每天的新名單幾家」改成 N 就寫回，不挑名單
 *   --import-json <檔> --import-name <來源名稱.csv>（版本 454；使用者 11/29 看了整理好的名單：「請直接匯入給我」）：
 *   只做「同步 → 把檔裡的列匯進名單 → 寫回」，不挑每日新名單、不找電話。檔是 { head: [...15 或 16 欄欄名], rows: [[...], ...] }；
 *   名單上已經有的、以前刪掉過的（依統編）先濾掉；report 模式一樣不寫回，只看會匯幾家。記錄只印家數。
 *   需要：GDRIVE_ACCESS_TOKEN（或 GDRIVE_SERVICE_ACCOUNT）、PLACES_API_KEY；本機測試可設 PW_CHROMIUM 指定瀏覽器。
 *   Claude（版本 322）：有 Workload Identity 聯合的環境變數（ANTHROPIC_FEDERATION_RULE_ID…，workflow 設）或 ANTHROPIC_API_KEY，
 *   就在挑名單前用 Claude＋網路搜尋查候選的擴張訊號（tools/intel.mjs），查到的排前面。
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILE_NAME, resolveAuth, findFile, modifiedTimeOf, pinCurrentRevision, feedDayOf } from './drive-lib.mjs';
import { researchCompanies, findPhones, emptyUsage, estimateUsd, pickModel } from './intel.mjs';
import { pickTargets, packetOf, rewriteBriefs, budgetLeft, addSpend, cycleStart, cycleSpent, settingJson, taipeiDay, SPEND_KEY, BRIEF_KEY as CB_KEY, DEFAULTS as CB_DEFAULTS } from './call-brief.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const MODE = opt('mode', 'report') === 'write' ? 'write' : 'report';
const NOPHONE = opt('nophone', 'auto');
const RECHECK = opt('recheck', 'auto');
const MODEL_NAME = (process.env.INTEL_MODEL || opt('model', 'sonnet')).toLowerCase() === 'opus' ? 'opus' : 'sonnet';
const COMPARE = opt('compare', 'no') === 'yes' && MODE !== 'write';   // 比較模式一定不寫回
const RESEARCH = (process.env.RESEARCH || opt('research', 'no')).toLowerCase() === 'yes';   // 每日新名單要不要上網查（版本 349 預設不查）
const IMPORT_JSON = opt('import-json', '');   // 版本 454：直接匯入一份整理好的名單
// 版本 455：不直接匯入，改放進「時事名單」佇列（設定 topic-queue），每天挑新名單時帶幾家；--queue-topic 有給就是這個用法
const QUEUE_TOPIC = opt('queue-topic', '');
const QUEUE_PER_DAY = Math.max(1, Math.min(50, Number(opt('queue-per-day', '3')) || 3));
const QUEUE_UNTIL = /^\d{4}-\d{2}-\d{2}$/.test(opt('queue-until', '')) ? opt('queue-until', '') : '';
// 版本 458：時事優先——只寫設定 topic-boost（主題＋行業關鍵字），網站每天從找名單裡先挑對得上的。--pool-industries yes 只印找名單裡各行業幾家（決定關鍵字用）
const BOOST_TOPIC = opt('boost-topic', '');
const BOOST_RE = opt('boost-re', '');
const BOOST_UNTIL = /^\d{4}-\d{2}-\d{2}$/.test(opt('boost-until', '')) ? opt('boost-until', '') : '';
const BOOST_PER_DAY = Math.max(1, Math.min(20, Number(opt('boost-per-day', '3')) || 3));
const BOOST_CLEAR = opt('boost-clear', 'no') === 'yes';
// 版本 471：只改「每天的新名單幾家」（設定 new-quota）就寫回，其他都不跑。使用者 12/03：「調到15間」
const SET_QUOTA_RAW = (process.env.NEW_QUOTA || opt('new-quota', '')).trim();
const SET_QUOTA = /^\d{1,3}$/.test(SET_QUOTA_RAW) ? Math.min(100, Number(SET_QUOTA_RAW)) : null;
// 版本 473：上網查到的電話放進設定 found-phones（找名單、每日新名單、補電話都會讀）。檔案是 [{ taxId, tel, conf, note, src }]
const FOUND_PHONES = opt('found-phones', '');
// 版本 493：使用者給的成交客戶補記成交日。檔案是 [{ taxId, dealWon: 'YYYY-MM-DD', note?（版本 497：來源與用途，寫進訪談內容）}]
const DEALS = opt('deals', '');
const WEB_CHECK = opt('web-check', '');   // 版本 496：新名單上網查到在做什麼 [{ taxId, ok, what, opener, src, parent }]
const COMPANY_INFO = opt('company-info', '');   // 版本 738：主力名單的公司介紹與消息 [{ taxId, ok, what, cust, news, src, deep }]，樣子見 assets/js/company-info.js
const CREDIT_FILES = opt('credit-files', '');   // 版本 682：送件表帶回來的 [{ taxId｜id, url, name, rev, revNote, ask, docs, facts }]（整筆換掉；什麼都沒有或 clear＝拿掉），併進設定 credit-files
const MASCOT = opt('mascot', '');   // 版本 712：吉祥物換成大尺寸的那張 { data, was }
const FIT_RULES = opt('fit-rules', '');   // 版本 666：「能不能做」的規則（只在使用者的同步設定，不進 repo）
const CALL_BRIEF = opt('call-brief', '');   // 版本 616：名單逐家整理的通話重點 [{ id, v, when, why, stuck, opener, boss, bw }]
// 版本 642：通話重點自動更新（tools/call-brief.mjs）。只用專用金鑰 CALL_BRIEF_API_KEY（有促銷額度的那個組織建的），沒設就不跑
const BRIEF_AUTO = opt('brief-auto', 'no') === 'yes';
const BRIEF_KEY_ENV = (process.env.CALL_BRIEF_API_KEY || '').trim();
const BRIEF_MAX = Math.max(1, Math.min(200, Number(process.env.BRIEF_MAX || opt('brief-max', '')) || 40));
const POOL_INDUSTRIES = opt('pool-industries', 'no') === 'yes';
const QUEUE_REPLACE = opt('queue-replace', 'no') === 'yes';   // 預設把新的排在前面、舊的還沒帶完的接在後面；yes＝整份換掉
const QUEUE_LIMIT = Math.max(1, Math.min(1000, Number(opt('queue-limit', '1000')) || 1000));   // 這次最多放幾家（檔裡的順序，前面的先）
const IMPORT_NAME = opt('import-name', '') || `後台匯入-${new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)}.csv`;
const REDO_RAW = (process.env.REDO || opt('redo', 'no')).toLowerCase();
// 版本 467（使用者 12/01：「今天的名單重新挑選」，重挑只換掉當天挑的 2 家，其餘是前幾天挑的、排到今天還沒打的 → 選「舊的拿掉」）：
// redo=old 連「以前挑的、下次聯絡日在今天以前、還沒打過」的也一起換掉。report 模式只印家數（空跑），write 才真的刪。
const REDO_OLD = REDO_RAW === 'old';
const REDO = (REDO_RAW === 'yes' || REDO_OLD) && MODE === 'write';   // 重挑今天的（版本 428；使用者：「今天的電話也重挑給我」）：只在 write 模式
const REDO_PREVIEW = REDO_OLD && MODE !== 'write';
const RECHECK_MAX = Math.max(1, Math.min(2000, Number(process.env.RECHECK_MAX || opt('recheck-max', '260')) || 260));   // 主力客戶一次查幾家（版本 348；版本 351 預設 260）
// 主力客戶用哪個模型（版本 351；使用者選「做 2」：主力客戶改用 Opus）：預設 opus，跟每日新名單的 --model 分開
// 104 池子裡沒電話的，每天讓 Claude 找幾家（版本 442；0＝關）；這段每月估價到上限就停（使用者 11/18：點數每月送 US$100、不儲值、別浪費）
const HUNT104 = Math.max(0, Math.min(200, Number(process.env.HUNT104 || opt('hunt104', '0')) || 0));   // 版本 451：預設 0＝停掉（使用者 11/29「照你說的做看看」：120 家找到 20 家、每支約 US$0.75，而只靠徵才挑的 13 家 0 約訪）；要再開用 --hunt104 N 或環境變數
const HUNT104_USD = Math.max(0, Number(process.env.HUNT104_USD || opt('hunt104-usd', '50')) || 0);
const RECHECK_MODEL = (process.env.RECHECK_MODEL || opt('recheck-model', 'opus')).toLowerCase() === 'sonnet' ? 'sonnet' : 'opus';
const PLACES_KEY = (process.env.PLACES_API_KEY || '').trim();
const ANTHROPIC_KEY = (process.env.ANTHROPIC_API_KEY || '').trim();
// Workload Identity 聯合（不用金鑰）：四個變數都有才算設好；SDK 自己拿 OIDC token 去換存取權杖
const ANTHROPIC_WIF = ['ANTHROPIC_FEDERATION_RULE_ID', 'ANTHROPIC_ORGANIZATION_ID', 'ANTHROPIC_SERVICE_ACCOUNT_ID', 'ANTHROPIC_IDENTITY_TOKEN_FILE'].every((k) => (process.env[k] || '').trim());
const CLAUDE_ON = !!ANTHROPIC_KEY || ANTHROPIC_WIF;
// Google 金鑰的「網站限制」看 Referer：假裝是從網站本身送出的
const SITE_URL = (process.env.SITE_URL || (process.env.GITHUB_REPOSITORY ? `https://${process.env.GITHUB_REPOSITORY.split('/')[0].toLowerCase()}.github.io/${process.env.GITHUB_REPOSITORY.split('/')[1]}/` : '')).trim();

const SETUP = '還沒設定 Google 的存取（Actions 變數 GCP_WIF_PROVIDER＋GCP_SERVICE_ACCOUNT，或 Secrets 的 GDRIVE_SERVICE_ACCOUNT 都沒有），這次沒有挑。設定步驟見 README「重點推廣名單：商工登記更新改在後台跑」。';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

/** 把 repo 當靜態網站開在本機（跟 tests/e2e 的做法一樣） */
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((rq, rs) => {
      const rel = decodeURIComponent((rq.url || '/').split('?')[0]);
      const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
      if (!file.startsWith(ROOT)) { rs.writeHead(403); rs.end(); return; }
      fs.readFile(file, (e, b) => {
        if (e) { rs.writeHead(404); rs.end(); return; }
        rs.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
        rs.end(b);
      });
    }).listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const taipeiDate = () => new Date(Date.now() + 8 * 3600000);
/*
 * 晚上就挑好明天的（版本 539；使用者 12/08「那要不要等改晚上先挑好名單？」「你查完之後先挑完」）：
 * --day next（或環境變數 FEED_DAY=next）＝挑「明天」的名單（明天放假就不挑），晚上 21:07 那次排程用；
 * 清晨 03:17 那次照舊挑今天的，當備援——晚上已經挑滿了它看到排滿就不動。也可以給 YYYY-MM-DD。
 */
const FEED_DAY_RAW = String(process.env.FEED_DAY || opt('day', 'today')).trim();
/*
 * next 是晚上 21:07 那次用的；GitHub 常把它拖到過了午夜才跑（12/17～12/23 七天有六天落在 01:34～05:39），
 * 那時候的「明天」已經是後天，今天那份反而沒人挑（版本 611）。台灣時間中午以前跑到的 next 就當成挑今天的。
 */
const FEED_DAY = feedDayOf(FEED_DAY_RAW, Date.now());

async function main() {
  const summary = [];
  const out = (line) => { console.log(line); summary.push(line); };
  const auth = await resolveAuth();
  // 版本 611：在 Actions 上拿不到 Google 的存取要算失敗（以前印完說明就綠燈結束，看門狗以為成功、名單沒挑也沒人知道）
  if (!auth) { out(SETUP); await writeSummary(summary); if (process.env.GITHUB_ACTIONS && MODE === 'write') process.exitCode = 1; return; }
  const { token, saEmail } = auth;
  const file = await findFile(token);
  if (!file) throw new Error(`雲端硬碟裡找不到「${FILE_NAME}」，或還沒分享給服務帳號 ${saEmail || '（見設定）'}（要給「編輯者」權限）`);
  const doNoPhone = NOPHONE === 'yes' || (NOPHONE === 'auto' && taipeiDate().getUTCDate() === 1);
  const doRecheck = RECHECK === 'yes' || (RECHECK === 'auto' && taipeiDate().getUTCDate() === 1);
  out(`同步檔雲端最後修改 ${file.modifiedTime}；模式 ${MODE}${PLACES_KEY ? '，有 Google 金鑰' : '，沒有 Google 金鑰（沒電話的只能靠公開資料）'}${CLAUDE_ON ? `，Claude 用${ANTHROPIC_WIF ? '身分聯合' : '金鑰'}（${RESEARCH ? '候選先上網查擴張訊號' : '每日新名單不上網查，research=yes 才查'}；模型 ${MODEL_NAME === 'opus' ? 'Opus' : 'Sonnet'}）` : '，沒設 Claude（不上網查訊號）'}${COMPARE ? '；比較模式：再挑一批、不寫回' : ''}${doNoPhone ? '，這次順便幫找不到電話的再查 Google' : ''}`);

  const { chromium } = require('playwright');
  const { srv, port } = await serve();
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  let pageErrors = 0;
  try {
    const ctx = await browser.newContext({ timezoneId: 'Asia/Taipei', locale: 'zh-TW', viewport: { width: 1300, height: 1000 } });
    // 1. 假的 Google 登入元件：要權杖就給服務帳號的那把；網站的設定只留這次要的
    await ctx.addInitScript(({ tok, key }) => {
      window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: tok, expires_in: 3000 }), 0) }) } } };
      try {
        localStorage.setItem('driveClientId', 'backend');   // DriveSync.isConfigured() 看這個
        localStorage.setItem('device-id', 'backend');
        // 後台模式（版本 323）：網站一開不要自己跑每日那串，全部由這支照順序叫；使用者的設定同步下來照樣算數
        localStorage.setItem('backend-run', '1');
        if (key) localStorage.setItem('places-api-key', key); else localStorage.removeItem('places-api-key');
      } catch (e) { /* 不會發生 */ }
    }, { tok: token, key: PLACES_KEY });
    await ctx.route('https://accounts.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    if (SITE_URL) await ctx.route('https://places.googleapis.com/**', (r) => r.continue({ headers: { ...r.request().headers(), referer: SITE_URL } }));
    // report 模式：上傳一律攔下來假裝成功，雲端硬碟一個字都不會動
    if (MODE !== 'write') await ctx.route('https://www.googleapis.com/upload/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: file.id }) }));
    const page = await ctx.newPage();
    page.on('pageerror', () => { pageErrors += 1; });
    // 同步失敗時網站只在 console 印原因（runSync 的 catch）：留最後一句，失敗時印出來才知道是下載、合併還是寫回壞掉（版本 359）。
    // Drive 的錯誤訊息只有 HTTP 狀態與 Google 的說明，不會有名單內容。
    let lastConsoleError = '';
    page.on('console', (m) => { if (m.type() === 'error') lastConsoleError = String(m.text() || '').replace(/\s+/g, ' ').slice(0, 300); });
    const why = () => (lastConsoleError ? `：${lastConsoleError}` : '');
    // 網站挑名單時把候選丟過來，這邊用 Claude＋網路搜尋查擴張訊號（沒金鑰就不掛，網站照舊）
    const researchStats = { asked: 0, withSignals: 0, failed: 0, usage: emptyUsage() };
    let researchModel = MODEL_NAME;   // 主力客戶那段切成 RECHECK_MODEL（版本 351），費用各自算
    const recheckStats = { asked: 0, usage: emptyUsage() };
    if (CLAUDE_ON) {
      await page.exposeFunction('backendResearch', async (items) => {
        const model = researchModel;
        const r = await researchCompanies(items || [], { apiKey: ANTHROPIC_KEY, model, log: (m) => console.log(`  ${m}`) });
        const stats = model === RECHECK_MODEL && researchModel !== MODEL_NAME ? recheckStats : researchStats;
        stats.asked += r.asked; if (stats === researchStats) { researchStats.withSignals += r.withSignals; researchStats.failed += r.failed; }
        for (const k of Object.keys(stats.usage)) stats.usage[k] += r.usage[k] || 0;
        return r.results;
      });
    }
    // 第四關找電話（版本 352）：名單來源、Google 地圖都沒有的，讓 Claude 上網找；跟每日新名單要不要查訊號（RESEARCH）無關
    const huntStats = { asked: 0, found: 0, usage: emptyUsage() };
    if (CLAUDE_ON) {
      await page.exposeFunction('backendPhoneHunt', async (items) => {
        const r = await findPhones(items || [], { apiKey: ANTHROPIC_KEY, model: MODEL_NAME, log: (m) => console.log(`  ${m}`) });
        huntStats.asked += r.asked; huntStats.found += r.found;
        for (const k of Object.keys(huntStats.usage)) huntStats.usage[k] += r.usage[k] || 0;
        return r.results;
      });
    }
    page.on('dialog', (d) => d.accept());
    await page.goto(`http://127.0.0.1:${port}/index.html`);
    await page.waitForFunction(() => typeof window.dailyFeed === 'function' && typeof window.runSync === 'function' && window.Store, null, { timeout: 60000 });

    // 2. 先同步：把雲端的名單拉下來（網站一開也會自己同步，DriveSync 同時只跑一次）
    const first = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => (r ? { ok: true, firstTime: !!r.firstTime } : { ok: false })));
    if (!first.ok) throw new Error(`雲端硬碟同步失敗（看網站的同步設定與服務帳號的分享）${why()}`);
    if (first.firstTime) throw new Error('網站找不到同步檔、想新建一個：服務帳號沒有儲存空間，不能這樣。請確認同步檔已分享給服務帳號');
    const n = await page.evaluate(async () => (await window.Store.allRecords()).length);
    out(`同步完成：名單 ${n} 筆`);

    // 2-0. 時事優先（版本 458）：看找名單裡各行業幾家、或把主題寫進設定 topic-boost，後面每日新名單那一串都不跑
    if (POOL_INDUSTRIES || BOOST_TOPIC || BOOST_CLEAR) {
      const todayTw = taipeiDate().toISOString().slice(0, 10);
      const pool = await page.evaluate(async () => (await window.mergedFeedPreview()).filter((x) => !x.old && x.sizeOk).map((x) => ({ t: `${x.industry || ''} ${x.name || ''}`, ind: x.industry || '（沒寫行業）' })));
      if (POOL_INDUSTRIES) {
        const by = new Map(); pool.forEach((x) => by.set(x.ind, (by.get(x.ind) || 0) + 1));
        out(`找名單裡成立 10 年內、規模合的 ${pool.length} 家，各行業（前 40）：${[...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${v}`).join('、')}`);
      }
      if (BOOST_TOPIC || BOOST_CLEAR) {
        let re = null;
        if (BOOST_TOPIC) { if (!BOOST_RE) throw new Error('時事優先要給 --boost-re（行業或公司名稱的正規式）'); re = new RegExp(BOOST_RE); }
        const old = await page.evaluate(() => { try { const q = JSON.parse(localStorage.getItem('topic-boost') || 'null'); return q && Array.isArray(q.themes) ? q.themes : []; } catch (e) { return []; } });
        // 還沒過期的舊主題留著（同名的換掉），新的排最前，最多三個
        const keepOld = BOOST_CLEAR ? [] : old.filter((t) => t && t.topic && t.re && t.topic !== BOOST_TOPIC && (!t.until || todayTw <= t.until));
        const themes = [...(BOOST_TOPIC ? [{ topic: BOOST_TOPIC, re: BOOST_RE, until: BOOST_UNTIL }] : []), ...keepOld].slice(0, 3);
        await page.evaluate(({ v }) => window.Store.setSetting('topic-boost', v), { v: themes.length ? JSON.stringify({ at: Date.now(), perDay: BOOST_PER_DAY, themes }) : '' });
        out(BOOST_TOPIC
          ? `時事優先「${BOOST_TOPIC}」${BOOST_UNTIL ? `（到 ${BOOST_UNTIL}）` : ''}：找名單裡現在對到 ${pool.filter((x) => re.test(x.t)).length} 家，一天最多先挑 ${BOOST_PER_DAY} 家；目前有效的主題 ${themes.length} 個`
          : '時事優先已清掉');
        if (MODE === 'write') {
          const pinned = await pinCurrentRevision(token, file.id);
          const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
          if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
          await nap(6000);
          await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
          out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。明天挑新名單就照這個先挑。`);
        } else out('（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      }
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-000. 補記成交日（版本 493）：只動檔裡那幾家的成交日就寫回，其他都不跑。只印家數
    if (DEALS) {
      const list = JSON.parse(fs.readFileSync(DEALS, 'utf8'));
      if (!Array.isArray(list)) throw new Error('--deals 的檔案要是陣列 [{ taxId, dealWon }]');
      const res = await page.evaluate((rows) => window.markDeals(rows), list);
      out(`補記成交日：檔裡 ${list.length} 家，寫進 ${res.set} 家、本來就一樣 ${res.same}、名單上找不到 ${res.missing}${res.bad ? `、格式不對略過 ${res.bad}` : ''}；訪談內容寫上來源與用途 ${res.noted || 0} 家；記上怎麼來的 ${res.channeled || 0} 家`);
      if (MODE === 'write' && (res.set || res.noted || res.channeled)) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。下次網站同步後，摘要檔就算得到這些成交。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-0000. 新名單上網查到在做什麼（版本 496）：併進設定 web-check 就寫回，其他都不跑。只印家數，不印公司
    if (WEB_CHECK) {
      const list = JSON.parse(fs.readFileSync(WEB_CHECK, 'utf8'));
      if (!Array.isArray(list)) throw new Error('--web-check 的檔案要是陣列 [{ taxId, ok, what, opener, src, parent }]');
      const res = await page.evaluate(async ({ rows }) => {
        let by = {};
        try { const j = JSON.parse(localStorage.getItem('web-check') || 'null'); if (j && j.by && typeof j.by === 'object') by = { ...j.by }; } catch (e) { by = {}; }
        const before = Object.keys(by).length;
        let set = 0; let bad = 0; let ok = 0; let no = 0;
        const now = Date.now();
        for (const r of rows) {
          const tax = String((r && r.taxId) || '').replace(/\D/g, '');
          if (tax.length !== 8 || typeof r.ok !== 'boolean') { bad += 1; continue; }
          const src = (Array.isArray(r.src) ? r.src : [r.src]).map((u) => String(u || '').trim()).filter((u) => /^https:\/\/[^\s"'<>]+$/.test(u)).slice(0, 3);
          by[tax] = { ok: r.ok, what: String(r.what || '').slice(0, 80), opener: r.ok ? String(r.opener || '').slice(0, 120) : '', src, at: now, ...(r.ok && ['listed', 'old'].includes(r.parent) ? { parent: r.parent } : {}), ...(r.ok ? {} : { why: ['沒資料', '讀不到', '分不清'].includes(r.why) ? r.why : '沒資料' }) };   // why：查不到的原因（網路上沒資料／網站讀不進去／同名分不清），之後統計要不要接別的抓網頁工具
          set += 1; if (r.ok) ok += 1; else no += 1;
        }
        // 半年前查的拿掉（公司會變，過一陣子可以再查）
        for (const [k, v] of Object.entries(by)) if (!v || !(now - Number(v.at || 0) < 183 * 86400000)) delete by[k];
        const n = Object.keys(by).length;
        if (set) await window.Store.setSetting('web-check', n ? JSON.stringify({ at: now, by }) : '');
        return { before, n, set, ok, no, bad };
      }, { rows: list });
      out(`新名單上網查：檔裡 ${list.length} 家，寫進 ${res.set} 家（查得到 ${res.ok}、查不到 ${res.no}）${res.bad ? `、格式不對略過 ${res.bad}` : ''}；設定裡 ${res.before} → ${res.n} 家`);
      if (MODE === 'write' && res.set) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。明天挑新名單時，查不到的會跳過。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-0000b. 主力名單的公司介紹與消息（版本 738）：併進設定 company-info 就寫回，其他都不跑。只印家數，不印公司
    if (COMPANY_INFO) {
      const list = JSON.parse(fs.readFileSync(COMPANY_INFO, 'utf8'));
      if (!Array.isArray(list)) throw new Error('--company-info 的檔案要是陣列 [{ taxId, ok, what, cust, news, src, deep }]');
      const res = await page.evaluate(async ({ rows }) => {
        const C = window.CompanyInfo; const now = Date.now();
        const old = C.all(); const before = Object.keys(old).length;
        const { by, n } = C.merge(old, rows, now);
        // 名單上已經沒有、又放了半年以上的拿掉，同步檔不會一直長大
        const have = new Set(window.customerViews().map((v) => String(v.taxId || '').replace(/\D/g, '')));
        for (const [k, v] of Object.entries(by)) if (!have.has(k) && !(now - Number(v && v.at || 0) < 183 * 86400000)) delete by[k];
        const after = Object.keys(by).length;
        if (n.set || n.cleared) await window.Store.setSetting(C.KEY, after ? JSON.stringify({ at: now, by }) : '');
        return { before, after, ...n };
      }, { rows: list });
      out(`公司介紹與消息：檔裡 ${list.length} 家，寫進 ${res.set} 家（查得到 ${res.ok}、查不到 ${res.no}、有拜訪內容 ${res.deep}）${res.cleared ? `、拿掉 ${res.cleared}` : ''}${res.bad ? `、格式不對略過 ${res.bad}` : ''}；設定裡 ${res.before} → ${res.after} 家`);
      if (MODE === 'write' && (res.set || res.cleared)) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。打開詳細頁就看得到。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-0001. 通話重點自動更新（版本 642）：上次整理後又記了通話的、還沒整理過的，交給 Claude 重寫那幾家，併進設定 call-brief 就寫回。只印家數與金額
    if (BRIEF_AUTO) {
      if (!BRIEF_KEY_ENV) { out('通話重點自動更新：沒設 Secrets CALL_BRIEF_API_KEY，這次不跑。'); await writeSummary(summary); return; }
      const dump = await page.evaluate(() => window.Store.exportAll());
      const builtAt = Date.now();   // 小卡的 at 用「讀資料的時間」：跑的途中又記了通話，那家下次再重寫
      const brief = settingJson(dump.settings, CB_KEY, { at: 0, by: {} });
      const briefBy = brief.by && typeof brief.by === 'object' ? brief.by : {};
      const spend = settingJson(dump.settings, SPEND_KEY, { total: 0, days: {} });
      const budget = budgetLeft(spend, builtAt, { dailyUsd: Number(process.env.BRIEF_DAILY_USD) || CB_DEFAULTS.dailyUsd, cycleUsd: Number(process.env.BRIEF_CYCLE_USD) || CB_DEFAULTS.cycleUsd });
      const tg = pickTargets(dump, briefBy, { max: MODE === 'write' ? BRIEF_MAX : Math.min(BRIEF_MAX, 3) });   // report 也是真的問 Claude（會花錢、不記帳）：最多 3 家
      out(`通話重點自動更新：整理後又記了通話 ${tg.changed} 家、還沒整理過 ${tg.fresh} 家，這次最多 ${tg.ids.length} 家；這一期（${cycleStart(builtAt)} 起）已估 US$${cycleSpent(spend, builtAt).toFixed(2)}、今天 US$${(Number((spend.days || {})[taipeiDay(builtAt)]) || 0).toFixed(2)}`);
      if (!tg.ids.length) { out('（沒有要重寫的，沒有寫回。）'); await writeSummary(summary); return; }
      if (!budget.usd) { out(`不跑：${budget.why}`); await writeSummary(summary); return; }
      const packets = tg.ids.map((id) => packetOf(dump, id, briefBy[id])).filter(Boolean);
      const r = await rewriteBriefs(packets, { apiKey: BRIEF_KEY_ENV, budgetUsd: budget.usd, today: taipeiDay(builtAt), log: (m) => console.log(`  ${m}`) });
      out(`問了 ${r.asked} 家：寫好 ${r.ok}、失敗 ${r.failed}${r.stopped ? `；停在：${r.stopped}` : ''}；這次估 US$${r.usd.toFixed(2)}（輸入 ${r.usage.input}、輸出 ${r.usage.output}、快取讀 ${r.usage.cacheRead} token，搜尋 ${r.usage.searches} 次）`);
      const nextSpend = addSpend(spend, builtAt, r.usd);
      const res = await page.evaluate(async ({ results, at, spendV, briefKey, spendKey }) => {
        let cur = { at: 0, by: {} };
        try { const j = JSON.parse(localStorage.getItem(briefKey) || 'null'); if (j && j.by && typeof j.by === 'object') cur = j; } catch (e) { /* 壞掉就從空的開始 */ }
        const have = new Set(window.customerViews().map((v) => v.id));
        const by = { ...cur.by }; let set = 0;
        for (const [id, b] of Object.entries(results)) { if (!have.has(id)) continue; by[id] = { ...b, at, auto: 1 }; set += 1; }
        if (set) await window.Store.setSetting(briefKey, JSON.stringify({ at: cur.at || at, by }));
        await window.Store.setSetting(spendKey, JSON.stringify(spendV));   // 花了就要記（寫好 0 家也一樣）
        return { set, n: Object.keys(by).length };
      }, { results: r.results, at: builtAt, spendV: nextSpend, briefKey: CB_KEY, spendKey: SPEND_KEY });
      out(`寫進 ${res.set} 家（設定裡共 ${res.n} 家）；這一期估 US$${cycleSpent(nextSpend, builtAt).toFixed(2)}`);
      if (MODE === 'write' && (res.set || r.usd)) {
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((x) => !!x));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out('已寫回雲端硬碟。打開詳細頁就看得到新的通話重點。');
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動；花費也沒記進去。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-000. 通話重點（版本 616）：整份換成檔裡的（名單上已經沒有的不寫）就寫回，其他都不跑。只印家數，不印公司
    if (CALL_BRIEF) {
      const list = JSON.parse(fs.readFileSync(CALL_BRIEF, 'utf8'));
      if (!Array.isArray(list)) throw new Error('--call-brief 的檔案要是陣列 [{ id, v, when, why, stuck, opener, boss, bw }]');
      const res = await page.evaluate(async ({ rows }) => {
        let before = 0;
        try { const j = JSON.parse(localStorage.getItem('call-brief') || 'null'); if (j && j.by && typeof j.by === 'object') before = Object.keys(j.by).length; } catch (e) { before = 0; }
        const have = new Set(window.customerViews().map((v) => v.id));
        const V = ['現在打', '等到期再打', '排後面', '先放掉', '成交客戶'];
        const cut = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
        const by = {}; let set = 0; let bad = 0; let gone = 0;
        const now = Date.now();
        for (const r of rows) {
          const id = String((r && r.id) || '');
          if (!id || !V.includes(r.v)) { bad += 1; continue; }
          if (!have.has(id)) { gone += 1; continue; }
          by[id] = { v: r.v, when: /^\d{4}-\d{2}$/.test(r.when || '') ? r.when : '', why: cut(r.why, 60), stuck: cut(r.stuck, 80), opener: cut(r.opener, 120), boss: ['會', '可能', '不太會'].includes(r.boss) ? r.boss : '', bw: cut(r.bw, 30), at: now };
          set += 1;
        }
        if (set) await window.Store.setSetting('call-brief', JSON.stringify({ at: now, by }));
        return { before, set, bad, gone };
      }, { rows: list });
      out(`通話重點：檔裡 ${list.length} 家，寫進 ${res.set} 家${res.gone ? `、名單上已經沒有的略過 ${res.gone}` : ''}${res.bad ? `、格式不對略過 ${res.bad}` : ''}；設定裡 ${res.before} → ${res.set} 家`);
      if (MODE === 'write' && res.set) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。打開詳細頁就看得到。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-00b. 送件表連結（版本 682）：併進設定 credit-files 就寫回，其他都不跑。只印家數，不印公司與連結
    if (CREDIT_FILES) {
      const list = JSON.parse(fs.readFileSync(CREDIT_FILES, 'utf8'));
      if (!Array.isArray(list)) throw new Error('--credit-files 的檔案要是陣列 [{ taxId 或 id, url, name, rev, revNote, ask, docs, facts }]');
      const res = await page.evaluate(async ({ list: L }) => {
        const P = window.Pack; const KEY = P.LINKS_KEY;
        const before = localStorage.getItem(KEY) || '';
        const recs = await window.Store.allRecords();
        let raw = before; let set = 0; let drop = 0; let bad = 0; let miss = 0;
        for (const x of L) {
          const tax = String((x && x.taxId) || '').replace(/\D/g, '');
          const rec = recs.find((r) => (x && x.id && r.id === String(x.id)) || (tax.length === 8 && String(r.taxId || '').replace(/\D/g, '') === tax));
          if (!rec) { miss += 1; continue; }
          const next = P.sheetSet(raw, rec, x, Date.now());
          if (next == null) { bad += 1; continue; }
          if (P.sheetOf(next, rec)) set += 1; else drop += 1;
          raw = next;
        }
        const strip = (t) => { try { const j = JSON.parse(t || '{"by":{}}'); Object.values(j.by || {}).forEach((v) => { delete v.at; }); return JSON.stringify(j); } catch (e) { return ''; } };
        const changed = strip(raw) !== strip(before);
        if (changed) await window.Store.setSetting(KEY, raw);
        return { set, drop, bad, miss, changed };
      }, { list });
      out(`送件表帶回來的：寫進 ${res.set} 家${res.drop ? `、拿掉 ${res.drop} 家` : ''}${res.miss ? `、名單上找不到 ${res.miss} 家` : ''}${res.bad ? `、連結格式不對 ${res.bad} 筆（只收 Google 雲端硬碟的 https 連結）` : ''}${res.changed ? '' : '（跟現在的一樣）'}`);
      if (MODE === 'write' && res.changed) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。打開那家的詳細頁就看得到。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-000. 吉祥物換成大尺寸（版本 712）：只在現在那張還是同一張（長度一樣）時換，免得蓋掉他剛換的。只印長度
    if (MASCOT) {
      const inp = JSON.parse(fs.readFileSync(MASCOT, 'utf8'));
      const res = await page.evaluate(async ({ data, was }) => {
        const now = localStorage.getItem('mascot-photo') || '';
        if (typeof data !== 'string' || data.length > 390000 || !/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(data)) return { ok: false };
        if (now === data) return { ok: true, changed: false, why: '已經是這張' };
        if (now.length !== was) return { ok: true, changed: false, why: '他換過照片了，不動' };
        await window.Store.setSetting('mascot-photo', data);
        return { ok: true, changed: true };
      }, inp);
      if (!res.ok) throw new Error('--mascot 的檔案格式不對');
      out(res.changed ? `吉祥物：換成大尺寸的（${inp.was} → ${inp.data.length} 字）` : `吉祥物：沒動（${res.why}）`);
      if (MODE === 'write' && res.changed) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-00a. 「能不能做」的規則（版本 666）：整份換進設定 fit-rules 就寫回，其他都不跑。只印條數，不印內容
    if (FIT_RULES) {
      const cfg = JSON.parse(fs.readFileSync(FIT_RULES, 'utf8'));
      const res = await page.evaluate(async ({ cfg: c }) => {
        const before = localStorage.getItem('fit-rules') || '';
        if (c && c.clear === true) { if (before) await window.Store.setSetting('fit-rules', ''); return { ok: true, clear: true, changed: !!before }; }
        const parsed = window.Fit && window.Fit.parse(c);
        if (!parsed) return { ok: false };
        const next = JSON.stringify({ ...c, at: Date.now() });
        const same = (() => { try { const b = JSON.parse(before || 'null'); if (!b) return false; delete b.at; const n = { ...c }; delete n.at; return JSON.stringify(b) === JSON.stringify(n); } catch (e) { return false; } })();
        if (!same) await window.Store.setSetting('fit-rules', next);
        return { ok: true, rules: parsed.rules.length, changed: !same };
      }, { cfg });
      if (!res.ok) throw new Error('--fit-rules 的檔案格式不對（要有 rules 陣列與 heads.ok／cond／no）');
      out(res.clear ? `能不能做的規則：清掉${res.changed ? '' : '（本來就沒有）'}` : `能不能做的規則：${res.rules} 條${res.changed ? '' : '（跟現在的一樣）'}`);
      if (MODE === 'write' && res.changed) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-00. 上網查到的電話（版本 473）：併進設定 found-phones 就寫回，其他都不跑。只印家數，不印公司與電話
    if (FOUND_PHONES) {
      const list = JSON.parse(fs.readFileSync(FOUND_PHONES, 'utf8'));
      if (!Array.isArray(list)) throw new Error('--found-phones 的檔案要是陣列 [{ taxId, tel, conf, note, src }]');
      const res = await page.evaluate(async ({ rows }) => {
        let by = {};
        try { const j = JSON.parse(localStorage.getItem('found-phones') || 'null'); if (j && j.by && typeof j.by === 'object') by = { ...j.by }; } catch (e) { by = {}; }
        const before = Object.keys(by).length;
        let added = 0; let changed = 0; let removed = 0; let bad = 0;
        for (const r of rows) {
          const tax = String((r && r.taxId) || '').replace(/\D/g, '');
          if (tax.length !== 8) { bad += 1; continue; }
          const tel = String((r && r.tel) || '').trim();
          if (!tel) { if (by[tax]) { delete by[tax]; removed += 1; } continue; }
          if (String(tel).replace(/\D/g, '').length < 8) { bad += 1; continue; }
          const next = { tel, conf: r.conf === '確定' ? '確定' : '可能', note: String(r.note || '').slice(0, 60), src: String(r.src || '').slice(0, 300), at: Date.now() };
          if (!by[tax]) added += 1; else if (by[tax].tel !== tel || by[tax].conf !== next.conf || by[tax].note !== next.note) changed += 1; else continue;
          by[tax] = next;
        }
        const n = Object.keys(by).length;
        if (added || changed || removed) await window.Store.setSetting('found-phones', n ? JSON.stringify({ at: Date.now(), by }) : '');
        return { before, n, added, changed, removed, bad, sure: Object.values(by).filter((x) => x.conf === '確定').length };
      }, { rows: list });
      out(`上網查到的電話：檔裡 ${list.length} 筆，新增 ${res.added}、更新 ${res.changed}、拿掉 ${res.removed}${res.bad ? `、格式不對略過 ${res.bad}` : ''}；設定裡 ${res.before} → ${res.n} 家（確定 ${res.sure}、可能 ${res.n - res.sure}）`);
      if (MODE === 'write' && (res.added || res.changed || res.removed)) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。開網站同步後，找名單就看得到這些電話。`);
      } else out(MODE === 'write' ? '（沒有變動，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-0. 只改每天的新名單幾家（版本 471）：寫設定 new-quota 就寫回，今天已經挑的不動，明天起照新的量挑
    if (SET_QUOTA !== null) {
      const old = await page.evaluate(() => localStorage.getItem('new-quota') || '');
      await page.evaluate(({ v }) => window.Store.setSetting('new-quota', v), { v: String(SET_QUOTA) });
      const now = await page.evaluate(() => localStorage.getItem('new-quota') || '');
      out(`每天的新名單：${old === '' ? '沒設過（用預設）' : `${old} 家`} → ${now} 家`);
      if (MODE === 'write' && now === String(SET_QUOTA) && old !== now) {
        const pinned = await pinCurrentRevision(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        out(`已寫回雲端硬碟${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。今天已經挑的不動，明天起照這個量挑。`);
      } else out(MODE === 'write' ? '（跟原本一樣，沒有寫回。）' : '（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 2-1. 直接匯入（版本 454）：只匯這一份就寫回，後面每日新名單那一串都不跑
    if (IMPORT_JSON) {
      const data = JSON.parse(fs.readFileSync(IMPORT_JSON, 'utf8'));
      const head = data.head || []; const rows = data.rows || [];
      const taxCol = head.indexOf('統編');
      if (taxCol < 0 || !head.includes('公司名稱')) throw new Error('匯入檔的欄名要有「公司名稱」「統編」');
      const known = await page.evaluate(async () => {
        const digits = (s) => String(s || '').replace(/\D/g, '');
        const have = (await window.Store.allRecords()).map((r) => digits(r.taxId)).filter(Boolean);
        const tombs = (await window.Store.getMeta('tombstones')) || {};
        const gone = Object.values(tombs.companies || {}).map((x) => digits(x && x.taxId)).filter(Boolean);
        return { have, gone };
      });
      const have = new Set(known.have); const gone = new Set(known.gone); const seen = new Set();
      let dupHave = 0; let dupGone = 0; let dupSelf = 0;
      const keep = rows.filter((r) => {
        const k = String(r[taxCol] || '').replace(/\D/g, '');
        if (k && have.has(k)) { dupHave += 1; return false; }
        if (k && gone.has(k)) { dupGone += 1; return false; }
        if (k && seen.has(k)) { dupSelf += 1; return false; }
        if (k) seen.add(k);
        return true;
      });
      out(`直接匯入「${IMPORT_NAME}」：檔裡 ${rows.length} 家，名單上已經有 ${dupHave}、以前刪掉過 ${dupGone}、檔裡重複 ${dupSelf}，要匯 ${keep.length} 家`);
      let added = 0;
      if (QUEUE_TOPIC) {
        // 時事名單：整份放進設定 topic-queue，網站每天挑新名單時從前面帶 perDay 家（app.js 的 topicTake）
        const fresh = keep.slice(0, QUEUE_LIMIT).map((r) => ({ key: String(r[taxCol] || '').replace(/\D/g, ''), row: r.slice(0, 15) }));
        // 舊的時事名單還沒帶完的接在後面（新的時事先帶）；同一家只留一次
        const old = QUEUE_REPLACE ? null : await page.evaluate(() => { try { const q = JSON.parse(localStorage.getItem('topic-queue') || 'null'); return q && Array.isArray(q.list) ? { until: String(q.until || ''), list: q.list } : null; } catch (e) { return null; } });
        const keys = new Set(fresh.map((x) => x.key).filter(Boolean));
        const rest = old ? old.list.filter((x) => x && Array.isArray(x.row) && !(x.key && keys.has(x.key))) : [];
        const list = [...fresh, ...rest];
        const until = old && old.until > QUEUE_UNTIL && QUEUE_UNTIL ? old.until : QUEUE_UNTIL;
        if (fresh.length) await page.evaluate(({ v }) => window.Store.setSetting('topic-queue', v), { v: JSON.stringify({ at: Date.now(), topic: QUEUE_TOPIC, perDay: QUEUE_PER_DAY, until, list }) });
        added = fresh.length;
        out(`放進時事名單「${QUEUE_TOPIC}」：這次 ${fresh.length} 家排在前面${rest.length ? `，之前還沒帶完的 ${rest.length} 家接在後面` : ''}，每天帶 ${QUEUE_PER_DAY} 家${until ? `，到 ${until}` : ''}（沒有直接匯進名單）`);
      } else if (keep.length) {
        const q = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
        const text = `\uFEFF${[head, ...keep].map((r) => r.map(q).join(',')).join('\n')}\n`;
        await page.evaluate(async ({ text: t, name }) => { await window.importQuiet(new File([t], name, { type: 'text/csv' })); }, { text, name: IMPORT_NAME });
        await nap(3000);
        const n2 = await page.evaluate(async () => (await window.Store.allRecords()).length);
        added = n2 - n;
        out(`匯入後名單 ${n2} 筆（多了 ${added} 筆）`);
        if (added !== keep.length) out(`※ 多出來的筆數（${added}）跟要匯的（${keep.length}）不一樣，請開網站看「管理已匯入名單」`);
      }
      if (MODE === 'write' && added > 0) {
        const pinned = await pinCurrentRevision(token, file.id);
        const before = await modifiedTimeOf(token, file.id);
        const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
        if (!last) throw new Error(`寫回雲端硬碟失敗${why()}`);
        await nap(6000);
        await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
        const after = await modifiedTimeOf(token, file.id);
        out(after !== before ? `已寫回雲端硬碟（${after}）${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。${QUEUE_TOPIC ? '明天起每天挑新名單時會帶進來。' : '開網站同步就看得到，放在「未排定」。'}`
          : '※ 雲端硬碟的修改時間沒變，寫回可能沒成功，請看 Actions 紀錄。');
      } else if (MODE !== 'write') out('（report 模式：上傳都攔下來了，雲端硬碟沒動。）');
      if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印）`);
      await writeSummary(summary);
      return;
    }

    // 3. 挑今天的新名單（跟網站一模一樣的那條，照使用者的設定：自動挑關著就不挑、今天挑過就不重挑），等補電話跑完
    await page.evaluate((on) => { window.researchDaily = on; }, CLAUDE_ON && RESEARCH);
    // 3-0. 重挑（版本 428）：今天挑的、還沒打過的（沒結果、沒聯絡日）整批刪掉（不記墓碑，讓它們照新邏輯還有機會被挑回來），打過的留著；再用 force 補滿額度
    if (REDO || REDO_PREVIEW) {
      const todayTw = FEED_DAY;   // 版本 539：晚上挑明天的時候，重挑的也是明天那份
      const rd = await page.evaluate(async ({ d, old, dry }) => {
        const dayOf = (v) => (/^每日新名單-(\d{4}-\d{2}-\d{2})/.exec(String(v.source || '')) || [])[1] || '';
        // 今天挑的；old＝再加上以前挑的、下次聯絡日排在今天以前的（佔著今天額度的那些）
        const views = window.customerViews().filter((v) => { const day = dayOf(v); return day && (day === d || (old && v.nextDate && v.nextDate <= d)); });
        const gone = views.filter((v) => (!v.outcome || v.outcome === 'new') && !v.lastDate && !v.dueDoneOn);
        const byDay = {}; gone.forEach((v) => { const k = dayOf(v).slice(5).replace('-', '/'); byDay[k] = (byDay[k] || 0) + 1; });
        if (!dry && gone.length) {
          const ids = gone.map((v) => v.id);
          await window.Store.deleteRecordsById(ids);
          // 記「這一筆刪了」的墓碑（版本 467）：不記的話，接著同步時雲端那份會把它們原封不動補回來，等於沒刪。
          // 只記這一筆的 id，不記公司——之後照新邏輯再被挑到會是新匯入（比墓碑新），照樣進得來。
          await window.Store.addTombstones('records', ids);
          // id 墓碑會被匯入那一關當成「以前刪掉過的公司」擋下來、還會補一張公司墓碑（app.js dropDeletedCompanies），
          // 所以同時把這幾家標成「已收回」（liftCompanyTombstones force）：這一筆刪了，但公司之後照新邏輯還可以再挑進來
          const keys = [...new Set(gone.flatMap((v) => window.Normalize.companyKeys({ company: v.company, taxId: v.taxId || '' })))];
          await window.Store.liftCompanyTombstones(keys, undefined, { force: true });
        }
        return { total: views.length, gone: gone.length, byDay };
      }, { d: todayTw, old: REDO_OLD, dry: REDO_PREVIEW });
      const days = Object.entries(rd.byDay).sort().map(([k, n]) => `${k} 挑的 ${n} 家`).join('、');
      if (REDO_PREVIEW) out(`重挑（空跑，沒有刪）：今天挑的＋以前挑的排在今天以前的共 ${rd.total} 家，其中沒打過的 ${rd.gone} 家會被換掉${days ? `（${days}）` : ''}，打過的 ${rd.total - rd.gone} 家留著`);
      else out(`重挑${REDO_OLD ? '（含以前挑的、排在今天以前的）' : ''}：${REDO_OLD ? '共' : '今天挑的'} ${rd.total} 家裡，沒打過的 ${rd.gone} 家刪掉${days && REDO_OLD ? `（${days}）` : ''}，打過的 ${rd.total - rd.gone} 家留著；照現在的邏輯補滿`);
      if (REDO) {
        await page.reload(); await page.waitForFunction(() => typeof window.dailyFeed === 'function' && window.Store, null, { timeout: 60000 });
        // 等名單真的讀進來（版本 467）：重新載入後馬上挑，名單還沒讀完會被當成「名單是空的」而不挑（12/01 撞到）
        await page.waitForFunction(() => typeof window.customerViews === 'function' && window.customerViews().length > 0, null, { timeout: 60000 }).catch(() => null);
        await page.evaluate((on) => { window.researchDaily = on; }, CLAUDE_ON && RESEARCH);
      }
    }
    const res = await page.evaluate(({ more, force, forDay }) => window.dailyFeed({ awaitPhones: true, more, force, forDay }), { more: COMPARE, force: REDO, forDay: FEED_DAY });
    // 3b. 主力名單從公開資料補電話、補手機（版本 363）：清冊這裡都載好了，整份在後台跑，裝置不用每天下載清冊。只印家數。
    const pp = await page.evaluate(() => (window.publicPhones ? window.publicPhones('') : null)).catch(() => null);
    if (pp && (pp.found || pp.mobiles)) out(`公開資料補到電話：${pp.found} 家填了電話、${pp.mobiles} 家多了手機`);
    const today = FEED_DAY;   // 版本 539：回報寫的是名單那天
    let line;
    if (!res) line = `${today} 後台沒有挑（網站的每日新名單沒跑）`;
    else if (res.off) line = `${today} 網站設定裡「自動挑新名單」是關的，沒挑`;
    else if (res.done) line = `${today} 今天已經挑過了（另一台裝置或上一輪），沒重挑`;
    else if (res.notSynced) line = `${today} 今天還沒同步成功，沒挑`;
    else if (res.empty) line = `${today} 名單是空的，沒挑`;
    else if (res.notReady || res.busy) line = `${today} 清冊沒載好或正在挑，沒挑`;
    else if (res.holiday) line = `${today} 放假（${await page.evaluate((d) => (window.Holidays ? window.Holidays.holidayName(d) : ''), today) || '週末'}），今天不挑`;
    else if (res.full) line = `${today} 今天的 ${res.quota} 家新名單已經排滿（已有 ${res.have} 家），沒挑`;
    else if (!res.picked) line = `${today} 候選裡沒有可以補的${res.skippedNoPhone ? `（${res.skippedNoPhone} 家沒電話、Google 地圖也查不到）` : ''}`;
    else {
      const src = Object.entries(res.bySrc || {}).map(([k, v]) => `${k} ${v}`).join('、');
      const ph = res.phones || {};
      line = `${today} 後台挑了 ${res.picked} 家（${src}${res.biz ? `；商行／企業社 ${res.biz}` : ''}${res.hiringPicked != null ? `；其中 104 徵才中 ${res.hiringPicked} 家` : ''}${res.area ? `；本命區 ${res.area[0]}、鄰近分公司 ${res.area[1]}、其他 ${res.area[2]}` : ''}${res.topic ? `；時事名單 ${res.topic.n} 家（${res.topic.name}，還剩 ${res.topic.left} 家）` : ''}${res.boost ? `；時事優先 ${res.boost.n} 家（${res.boost.names || '今天沒挑到'}；找名單裡對到 ${res.boost.matched} 家）` : ''}），排在 ${res.day}`
        + `${res.excluded ? `；剔除：成立 10 年以上 ${res.excluded.old}、規模不合 ${res.excluded.capital}、沒電話 ${res.excluded.phone}、不是目標的行業 ${res.excluded.industry}、營造／擴張 ${res.excluded.signal}、沒有需求證據 ${res.excluded.hiring}、收現金的商行 ${res.excluded.cash || 0}、拒絕往來／欠薪 ${res.excluded.risk || 0}、北北桃以外 ${res.excluded.area || 0}、網路查不到在做什麼 ${res.excluded.web || 0}、先暫停的四種籤 ${res.excluded.paused || 0}、有營造牌 ${res.excluded.builder || 0}` : ''}`
        + `${res.push ? `；主推（剛做進出口、剛拿到補助）挑 ${res.push.picked} 家、還能挑的主推 ${res.push.pool} 家（本命區 ${res.push.poolArea[0]}、鄰近 ${res.push.poolArea[1]}、其他 ${res.push.poolArea[2]}）、其他有證據的 ${res.push.rest} 家；資本額 10,000 仟以下 ${res.push.small} 家` : ''}`
        + `${res.later ? `；排最後（非必要不給）：運輸倉儲 ${res.later.logistics}、母公司是大企業 ${res.later.group}${res.later.person ? `、個人／診所名義第 2 家起 ${res.later.person}` : ''}${res.later.eng ? `、工程類第 4 家起 ${res.later.eng}` : ''}${res.later.web ? `、網路大概查不到 ${res.later.web}` : ''}${res.later.oldParent ? `、母公司是老公司 ${res.later.oldParent}` : ''}${res.later.groupReg ? `；查董監事換掉 ${res.later.groupReg} 家（母公司是上市櫃或外商）` : ''}${res.later.groupOld ? `；查董監事換掉 ${res.later.groupOld} 家（母公司成立 12 年以上）` : ''}${res.later.builder ? `、有營造牌 ${res.later.builder}` : ''}${res.later.builderReg ? `；查商工登記換掉 ${res.later.builderReg} 家（有營造牌，一般組不能做）` : ''}` : ''}`
        + `${res.lost > 0 ? `；${res.lost} 家匯入時比對到已在名單上，略過` : ''}`
        + `${ph.trade ? `；出進口電話表對到 ${ph.trade.found}/${ph.trade.tried}` : ''}${ph.google ? `，Google 地圖找到 ${ph.google.found}/${ph.google.tried}` : ''}`
        + `${res.gate ? `；挑的時候 Google 地圖查了 ${res.gate.tried} 家、查到 ${res.gate.found} 家${res.gate.error ? `（第一個錯：${res.gate.error}）` : ''}` : ''}`
        + `${res.hunt && res.hunt.tried ? `；Claude 找電話查了 ${res.hunt.tried} 家、找到 ${res.hunt.found} 家` : ''}`
        + `${res.research ? `；網路查了 ${res.research.asked} 家，${res.research.strong} 家有明確擴張訊號（弱訊號 ${res.research.withSignals - res.research.strong}）${researchStats.failed ? `（${researchStats.failed} 家查失敗）` : ''}；挑進來的 ${res.picked} 家裡 ${res.research.pickedStrong} 家有明確訊號` : ''}`;
    }
    out(line);
    // 放假那天排著的全部挪到下個上班日（版本 373；使用者：「今天要打的電話也要因為颱風假順延啊」）
    if (res && res.holiday) {
      const hd = await page.evaluate(() => window.holidayDefer());
      out(hd.moved ? `放假順延：今天排著的 ${hd.moved} 家挪到 ${hd.next}` : '放假順延：今天沒有排著要打的');
    }
    // 3a. 今天排著的新名單裡還沒查過訊號的補查（版本 331：額度被別處挑的排滿時，後台沒挑也沒查，10/12 第一次正式跑就是這樣）
    if (CLAUDE_ON && RESEARCH) {
      const fi = await page.evaluate(() => window.fillTodayIntel());
      if (fi.asked) out(`今天排著、還沒查過訊號的 ${fi.asked} 家補查：${fi.withSignals} 家有擴張訊號（明確 ${fi.strong}）`);
    }

    // 3b. 照上限重排（使用者點頭的第 4 項）：照網站的設定（關著就不排、今天排過就不重排），超過上限的把最不急的往後挪
    const moved = await page.evaluate(() => window.autoRebalance());
    out(moved ? `照上限重排：往後挪了 ${moved} 家` : '照上限重排：不用動（沒超過上限、關著、或今天排過了）');
    // 3c. 104 候選池（版本 387）：排序接下來的 45 家寫進同步檔的設定，Mac 早上在使用者的 Chrome 裡逐家查 104，有徵才的加進當天名單
    try {
      const hc = await page.evaluate(() => window.hiringCandidates(45));
      out(hc && hc.n ? `104 候選池：${hc.n} 家（寫在同步檔的設定裡，Mac 早上拿去查）` : '104 候選池：清冊沒載好，這次沒寫');
    } catch (err) { out(`104 候選池沒寫成：${err && err.message ? err.message : err}`); }

    // 4. 每月一次：找不到電話的再查 Google
    if (doNoPhone) {
      const pb = await page.evaluate(() => window.phoneBackGoogle());
      out(`找不到電話的：Google 地圖查了 ${pb.tried} 家、查到 ${pb.found} 家；以前查到還留著的 ${pb.kept} 家、公開資料有的 ${pb.skipped} 家`);
    }
    // 4b. 每月一次：主力客戶上網查擴張訊號（版本 328；要有 Claude）
    if (doRecheck) {
      if (!CLAUDE_ON) out('主力客戶查訊號：沒設 Claude，跳過');
      else {
        researchModel = RECHECK_MODEL;
        /*
         * 一次 40 家、查完就寫回雲端再查下一批（版本 353）：後台模式下網站自己排的同步不會跑（busy），只有這裡叫 runSync 才寫。
         * 10/17 用 Opus 查 380 家，40 分鐘逾時被砍，查到的一家都沒存到、點數白花。現在被砍最多丟 40 家。
         */
        const ci = { asked: 0, withSignals: 0, strong: 0, skipped: 0, left: 0 };
        for (let left = RECHECK_MAX; left > 0;) {
          const n = Math.min(40, left);
          const part = await page.evaluate((max) => window.customerIntel({ max }), n);
          ci.asked += part.asked || 0; ci.withSignals += part.withSignals || 0; ci.strong += part.strong || 0; ci.skipped = part.skipped || ci.skipped; ci.left = part.left || 0;
          if (!part.asked) break;
          left -= part.asked;
          if (MODE === 'write') { const ok = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r)); console.log(`  主力客戶查到 ${ci.asked} 家，${ok ? '已' : '沒'}寫回雲端`); }
          if (!part.left) break;
        }
        researchModel = MODEL_NAME;
        out(`主力客戶查訊號（${RECHECK_MODEL === 'opus' ? 'Opus' : 'Sonnet'}）：查了 ${ci.asked} 家，${ci.withSignals} 家有擴張訊號（明確 ${ci.strong}）；60 天內查過跳過 ${ci.skipped} 家${ci.left ? `，還有 ${ci.left} 家下個月輪到` : ''}`);
        if (recheckStats.asked) out(`主力客戶這段 Claude 約 US$${estimateUsd(recheckStats.usage, RECHECK_MODEL).toFixed(2)}（${recheckStats.asked} 家：搜尋 ${recheckStats.usage.searches} 次）`);
      }
    }

    // 4c. 今天 Claude 花了多少（版本 334；使用者：「每天妳上網花了多少美金我看的到嗎」）：三處（挑名單、補查、主力客戶）加總，照牌價估
    let costNote = '';
    if (CLAUDE_ON && researchStats.asked) {
      const u = researchStats.usage;
      costNote = `Claude${MODEL_NAME === 'opus' ? '（Opus）' : ''} 約 US$${estimateUsd(u, MODEL_NAME).toFixed(2)}`;
      out(`${costNote}（查 ${researchStats.asked} 家：搜尋 ${u.searches} 次、輸入 ${Math.round((u.input + u.cacheRead + u.cacheWrite) / 1000)}k、輸出 ${Math.round(u.output / 1000)}k token；照牌價估，帳單以 Anthropic 後台為準）`);
    }

    if (huntStats.asked) out(`Claude 找電話約 US$${estimateUsd(huntStats.usage, MODEL_NAME).toFixed(2)}（${huntStats.asked} 家：搜尋 ${huntStats.usage.searches} 次）`);
    // 4c-2. 104 池子裡沒電話的（版本 442）：Mac 每週記在設定 hiring-pool-104-nophone；這裡每天拿 HUNT104 家（資本額符合且新北先、查過的不重查）
    // 讓 Claude 上網找，找到的搬進池子（網站的 Hire104.adoptHunted），沒找到的記查過；每月估價累計到 HUNT104_USD 就停。只在 write 模式跑（report 不花錢）。
    let hunt104Note = '';
    if (CLAUDE_ON && MODE === 'write' && HUNT104 > 0) {
      const month = taipeiDate().toISOString().slice(0, 7);
      const spent = await page.evaluate((m) => (window.Hire104 && window.Hire104.huntSpent ? window.Hire104.huntSpent(m) : 0), month);
      const huntedToday = await page.evaluate(() => (window.Hire104 && window.Hire104.huntedToday ? window.Hire104.huntedToday() : false));
      if (spent >= HUNT104_USD) out(`104 池子找電話：本月已約 US$${Number(spent).toFixed(2)}，到上限 US$${HUNT104_USD}，今天不查`);
      else if (huntedToday) out('104 池子找電話：今天找過了，不再找（一天一次）');
      else {
        const batch = await page.evaluate((n) => (window.Hire104 && window.Hire104.huntBatch ? window.Hire104.huntBatch(n) : []), HUNT104);
        if (batch.length) {
          const r = await findPhones(batch, { apiKey: ANTHROPIC_KEY, model: MODEL_NAME, maxSearches: 3, log: (m) => console.log(`  ${m}`) });
          const usd = estimateUsd(r.usage, MODEL_NAME);
          const ad = await page.evaluate(({ results, usd, month }) => window.Hire104.adoptHunted(results, { usd, month }), { results: r.results, usd, month });
          hunt104Note = `104 找電話 ${r.asked} 家找到 ${ad.found} 家 US$${usd.toFixed(2)}`;
          out(`104 池子找電話：查了 ${r.asked} 家、找到 ${ad.found} 家（搬進池子）、沒找到 ${ad.tried} 家（記著不重查）；約 US$${usd.toFixed(2)}，本月累計約 US$${(Number(spent) + usd).toFixed(2)}／上限 ${HUNT104_USD}`);
        } else out('104 池子找電話：沒有待找的（或都查過了）');
      }
    }
    // 4d. Google 地圖本月查了幾次（版本 349）
    const gm = await page.evaluate(() => (window.googleMonth ? window.googleMonth() : null));
    if (gm && gm.n) out(`Google 地圖本月查了 ${gm.n}／1,000 次（免費額度）`);

    // 5. 寫回：把這次的結果留一句在同步檔的設定（網站名單最上面那條「今天的新名單」下面會顯示，三天內的才顯示），釘住雲端目前的版本，再同步一次
    if (MODE === 'write') {
      const stamp = `${taipeiDate().toISOString().slice(5, 16).replace('T', ' ')} ${line.replace(/^\d{4}-\d{2}-\d{2} /, '')}${costNote ? `；${costNote}` : ''}${hunt104Note ? `；${hunt104Note}` : ''}`;
      await page.evaluate((s) => window.Store.setSetting('feed-drive-summary', s), stamp);
      await page.evaluate((d) => window.Store.setSetting('feed-backend-last', d), today);   // 只有後台會寫：網站三天內看到就不自己挑（版本 331）
      const pinned = await pinCurrentRevision(token, file.id);
      const before = await modifiedTimeOf(token, file.id);
      const last = await page.evaluate(() => window.runSync({ quiet: true }).then((r) => !!r));
      if (!last) throw new Error(`最後寫回雲端硬碟失敗${why()}`);
      // 網站匯入後自己排的那次同步（4 秒後）可能還沒跑完：等它，別關到一半
      await nap(6000);
      await page.waitForFunction(() => !document.querySelector('#btnSync.is-busy'), null, { timeout: 60000 }).catch(() => null);
      const after = await modifiedTimeOf(token, file.id);
      out(after !== before || !res || !res.picked
        ? `已寫回雲端硬碟（${after}）${pinned ? '；寫回前的版本已釘在版本紀錄（可退回）' : ''}。使用者開網站同步就會看到，網站今天不會再挑一次。`
        : '※ 雲端硬碟的修改時間沒變，寫回可能沒成功，請看 Actions 紀錄。');
      /*
       * 過一會兒再同步一次當保險（版本 611）。後台寫回的那幾秒如果剛好有裝置也在上傳，後台寫的會被蓋掉，
       * 而這個瀏覽器一關就沒有人能補（12/07 匯入的 4 家就是寫回後一分鐘被蓋掉）。這裡的資料還在，
       * 等 40 秒再同步一次：雲端上還是完整的就只下載不寫；被蓋掉了，這一次會補回去。
       */
      await nap(40000);
      const again = await page.evaluate(() => window.DriveSync.sync({ interactive: false }).then((r) => ({ up: !!r.uploaded }), (e) => ({ err: String((e && e.message) || e) })));
      if (again.err) out(`※ 寫回後再確認的那次同步失敗：${again.err.slice(0, 80)}`);
      else if (again.up) out('寫回後 40 秒再看：雲端上的跟這裡不一樣（這段時間有別台寫過），已經再合併、補寫一次。');
      else out('寫回後 40 秒再看：雲端上的還是完整的。');
    } else {
      out('（report 模式：上傳都攔下來了，雲端硬碟沒動。確認筆數對了就把排程的模式改成 write。）');
    }
  } finally {
    await browser.close().catch(() => null);
    srv.close();
  }
  if (pageErrors) out(`※ 網站跑的時候有 ${pageErrors} 個 JS 錯誤（內容不印，自己開網站看 console）`);
  await writeSummary(summary);
}

async function writeSummary(lines) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  await fs.promises.appendFile(process.env.GITHUB_STEP_SUMMARY, `${['## 每日新名單（後台）', '', ...lines.map((l) => `- ${l}`)].join('\n')}\n`);
}

main().catch(async (err) => {
  console.error(`✗ ${err && err.message ? err.message : err}`);
  await writeSummary([`✗ ${err && err.message ? err.message : err}`]);
  process.exitCode = 1;
});

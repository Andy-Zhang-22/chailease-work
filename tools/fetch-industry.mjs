/**
 * 產業名單：車輛相關業者、食品工廠、環保列管工廠、營造業（有工地）→ 新北市、臺北市 → leads/industry/。
 *
 * 使用者：「還有什麼資料是能幫我能找到更多客戶的？」→「這些資料都做，同個統編的公司依資料都合在一起」。
 * 探路（2026/10，見 README）：車輛相關的營業項目每月一份，有統編、資本額、地址、公司狀態，跟中租的車輛租賃最對口：
 *   data.gov.tw 36719 汽車貨運業、36720 遊覽車客運業、36711 計程車客運業、36715 小客車租賃業。
 *   CSV 表頭："統一編號","公司名稱","公司地址","資本總額","實收資本額","在境內營運資金","公司狀態","產製日期"。**沒有設立日期。**
 * 同一個統編可能在好幾份（又做貨運又做租車）→ 合成一家，類別記在一起。
 * 誰是「剛出現」：跟電子發票一樣自己記首見年月（leads/industry/seen.csv）；第一次跑全部記成起算月。
 * 成立日期、組織別、行業：拿統編對財政部稅籍檔（fetch-einv.mjs 同一套串流）。電話：貿易署電話表。
 *
 * 第二批（版本 308）：
 *   食品工廠：食藥署「食品業者登錄」（data.gov.tw 8938，每月 zip，沒有登錄日期）登錄項目是「工廠/製造場所」的。
 *   環保列管：環境部「環境保護許可管理系統（暨解除列管）對象」（118447，API 每頁 1000 筆翻完）：
 *     行業是營造／工程的＝營造業（有工地）；其他有空污或水污列管、沒解除的＝環保列管工廠。只有廢棄物的（餐廳、清潔）不收。
 *   這兩份的地址是工廠／工地的，名稱也可能是工地名 → 名稱、地址都改用稅籍檔（總公司），稅籍檔沒有的、分公司、縣市外的不收。
 *   新廠／新工地：每個場所（食品登錄字號、環境部管制編號）記首見年月（seen-sites.csv），這家多了新場所就標出來。
 *   探路時試過水污染源許可（106598）的許可起始日：多半是展延，分不出新廠，沒用。
 * industry.csv：統編,名稱,類別,地址,資本額,實收資本額,首見年月,設立日期,組織別,行業代號,行業,電話,場所,新場所年月,新場所,建照年月,建照用途,建照造價,建照種類,建照地址
 *   （建照種類「進駐」＝第四批：這家登記在近 6 年蓋好的商辦，建照年月是那棟的使照年月、建照地址是大樓門牌）
 *   補助年月,補助金額,補助計畫（第五批，版本 433：SBIR 核定的年月、金額加總〔元〕、最新那個計畫名）
 *   補助來源（第六批，版本 435：SBIR，或「臺北市＋領域」如臺北市創業補助）
 * 用法：node tools/fetch-industry.mjs [--out leads/industry] [--cities 新北市,臺北市] [--phones leads/trade/phones.csv] [--reset-baseline]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { spawn } from 'node:child_process';
import { parseLine, taxFields, halfWidth, inCity, districtOf, ymOf, updateSeen } from './fetch-einv.mjs';
import { MOVE_KIND, BUY_KIND, fetchOfficeDeals, moveMatcher, readMovesCsv, movesCsvOf, mergeChangeDirs } from './office-move.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const OUT = opt('out', 'leads/industry');
const CITIES = opt('cities', '新北市,臺北市').split(/[,，]/).map((s) => s.trim()).filter(Boolean);
const PHONES = opt('phones', 'leads/trade/phones.csv');
const MOVES = !process.argv.includes('--no-moves');
const monthsAgoYm = (ym, now) => (now.getFullYear() - +String(ym).slice(0, 4)) * 12 + (now.getMonth() + 1 - +String(ym).slice(4, 6));   // 剛搬進新租辦公室（版本 502）
const MOVES_HIST = opt('moves-hist', '');   // 另外抓到的舊變更清冊資料夾（fetch-leads --out 的那一個；清冊主機擋 Actions，平常不用）
const RESET = args.includes('--reset-baseline');
const TPE_NEWS_ONLY = args.includes('--tpe-news-only');   // 版本 445：只更新臺北市核定公告的快取（幾十秒），其他來源不動、industry.csv 不重寫
const TAX_SOURCE = 'https://eip.fia.gov.tw/data/BGMOPEN1.csv';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
/*
 * 公司的 Windows 電腦當備援時（版本 404）：公司網路攔 HTTPS、把憑證換成公司自己的 CA，Node 的 OpenSSL 驗不過（--use-system-ca、
 * NODE_EXTRA_CA_CERTS 都試過，2026/11/05），Windows 自己的憑證引擎可以。industry-monthly.ps1 設 CHAILEASE_FETCH_VIA=curl，這裡就改用
 * Windows 內建的 curl.exe（Schannel）下載——跟瀏覽器同一套信任，不是關掉驗證；Mac、Actions 沒設就照舊走 fetch。
 * 回傳一樣是 Response（.ok／.body／.json()／.text()／.arrayBuffer() 都能用）；curl 失敗（HTTP 4xx、5xx、逾時）在讀內容時丟出來，fetchRetry 照樣重試。
 */
const fetch = process.env.CHAILEASE_FETCH_VIA === 'curl' ? curlFetch : globalThis.fetch;
export function curlFetch(url, { signal } = {}) {
  const exe = process.platform === 'win32' ? 'curl.exe' : 'curl';
  const child = spawn(exe, ['-sS', '-L', '--fail', '-A', UA, '--max-time', '1800', '--', String(url)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  if (signal) signal.addEventListener('abort', () => child.kill(), { once: true });
  const closed = new Promise((ok) => { child.on('error', (e) => ok(e.message)); child.on('close', (code, sig) => ok(code === 0 ? 0 : `結束代碼 ${code == null ? sig : code}`)); });
  const chunks = child.stdout[Symbol.asyncIterator]();
  const body = new ReadableStream({
    async pull(ctrl) {   // 讀多少拉多少（不會整個檔先吞進記憶體）；等 curl 真的結束了才收尾，HTTP 錯誤不會被當成空檔案
      const { value, done } = await chunks.next();
      if (!done) { ctrl.enqueue(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)); return; }
      const why = await closed;
      if (why === 0) ctrl.close(); else ctrl.error(new Error(`curl ${why}：${err.trim()}`));
    },
    cancel() { child.kill(); },
  });
  return Promise.resolve(new Response(body, { status: 200 }));
}
/** 要抓的營業項目：data.gov.tw 資料集編號 → 類別名稱 */
export const KINDS = [
  { id: 36719, kind: '汽車貨運業' },
  { id: 36720, kind: '遊覽車客運業' },
  { id: 36711, kind: '計程車客運業' },
  { id: 36715, kind: '小客車租賃業' },
];
/** 第二批：食品工廠、環保列管（類別名稱） */
export const FOOD = { id: 8938, kind: '食品製造業' };
export const ENV = { id: 118447, factory: '環保列管工廠', site: '營造業' };
/*
 * 第三批（版本 365）：新北市建築執照存查（data.gov.tw 123639，新北市工務局，每 3 月）。探路 2026/10/21：14,343 列，起造人沒遮罩、
 * 一半以上是公司名，有用途、工程造價、發照日。沒有統編 → 起造人名字對稅籍檔的營業人名稱（總公司、縣市內的才留）。
 * 使用者：「來源越多參考的資訊越好」→ 做成訊號「正在蓋廠房／辦公室（造價 N 萬）」收進產業名單。住宅、農舍（建商）不收。
 * 存查裡建造執照（建字）、使用執照（使字）都有：建照＝正在蓋，使照＝剛蓋好（版本 366）。
 */
export const PERMIT = { id: 123639, kind: '新建廠房', months: 24 };   // 類別名版本 367 從「正在蓋廠房」改：存查裡幾乎都是使照（剛蓋好）
/*
 * 第四批（版本 426）：近 6 年蓋好的商辦大樓裡登記了哪些公司（使用者 11/11：「查新北、台北市所有進駐到近 6 年蓋好的商辦大樓名單」→「照建議做」）。
 * 沒有資料直接寫哪棟樓進駐了誰：使用執照（用途有辦公、沒有住宅）拿到大樓門牌 → 稅籍檔營業地址在那些門牌的總公司（探路 2026/11/11 見 README）。
 * 新北用上面那份存查（使字、house_address，一張一個門牌）；臺北用 data.taipei「臺北市歷年使用執照摘要」（XML 65 MB，建管處每年更新、收到前一年底，
 * 每張列全部門牌、每層的用途；網址是探路時從公司電腦下載確認過的）。市場、商場、百貨不收（攤商、零售一棟幾百家）；住商混合先不收（約 960 家，第二批）。
 */
export const OFFICE = { kind: '進駐新商辦', months: 72, tpeUrl: 'https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid=0f3f9675-8356-4f1a-9908-1ce8892012fa', tpePage: 'https://data.taipei/dataset/detail?id=c876ff02-af2e-4eb8-bd33-d444f5052733' };
const OFFICE_USE = /辦公|事務所|G2/; const OFFICE_RES = /住宅|住家|住商|集合住|H2/; const OFFICE_MARKET = /市場|攤|商場|百貨/;
/*
 * 第五批（版本 433）：SBIR 研發補助核定名單（data.gov.tw 26131，中小企業署，一年度一個 CSV）。使用者 11/17「你來做」（Mac 那邊探路看到舊年度沒統編、Actions 403）。
 * 公司電腦 11/17 探路：113 年度起的檔是產創條例的標準格式——有統一編號、縣市、核准日期、補助金額（元）；114、115 兩個檔重疊（115 的包含 114 的），要去重。
 * 檔案在 www.sme.gov.tw，Actions 連過去 403 → 抓到就存 sbir-cache.json，抓不到（Actions）就沿用快取；公司電腦跑一次就更新。
 * 只收核准 24 個月內的；拿到補助＝接下來要花錢買設備、而且 SBIR 要自籌一半以上（缺的是錢，不是便宜的錢）。
 */
export const SBIR = { id: 26131, kind: '研發補助', months: 24 };
/*
 * 第六批（版本 435）：臺北市產業發展獎勵補助核定名單（data.gov.tw 121519，臺北市產業發展局，一年更新一次，Big5）。使用者 11/17「做吧」。
 *   原本要找的投資臺灣三大方案（三年新北 13 家）、新北地方型 SBIR、低碳化智慧化補助都沒有逐家的核定名單（探路見 README），這份是 data.gov.tw 目錄裡翻到的。
 *   欄位：獲補助年度,領域,公司名稱,計畫名稱,負責人姓名,登記地址-行政區,核定日期（民國七碼）,…,核定補助款-元,…,資本額-申請時。沒統編 → 公司名稱對稅籍檔的營業人名稱（臺北市內；探路 159 家對到 151）。
 *   領域有「研發」的算研發補助，其餘（創業補助、新創拔尖、品牌建立、創新育成…）算創業補助；補助來源寫「臺北市＋領域」。只收核定 24 個月內的，跟 SBIR 一樣放 sbir 欄位。
 */
export const TPE_GRANT = { id: 121519, url: 'https://data.taipei/api/dataset/3e78bffa-3fa3-46d5-a632-df99447de695/resource/014c6c34-efdb-4aab-9715-50711f14562e/download', city: '臺北市', months: 24, kinds: { rd: '研發補助', startup: '創業補助' } };
/** 對名稱用：全半形、去空白、台→臺 */
export const nameKey = (s) => halfWidth(s).replace(/\s+/g, '').replace(/台/g, '臺');
export const HEAD = ['統編', '名稱', '類別', '地址', '資本額', '實收資本額', '首見年月', '設立日期', '組織別', '行業代號', '行業', '電話', '場所', '新場所年月', '新場所', '建照年月', '建照用途', '建照造價', '建照種類', '建照地址', '補助年月', '補助金額', '補助計畫', '補助來源', '遷入年月', '遷入月租', '遷入坪數', '買入年月', '買入總價', '買入坪數'];
const BRANCH_NAME = /分公司$/;
const csvCell = (v) => { const t = String(v == null ? '' : v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const num = (s) => Number(String(s || '').replace(/[^\d.]/g, '')) || 0;

/** 依營業項目別那一列 → { taxId, name, address, capital, paid }；不是核准設立、不在縣市、分公司、沒統編回 null */
export function normalize(o, { cities = CITIES } = {}) {
  const tax = String(o['統一編號'] || '').replace(/\D/g, '');
  if (tax.length !== 8) return null;
  const status = String(o['公司狀態'] || '').trim();
  if (status && !/核准設立/.test(status)) return null;
  const name = halfWidth(o['公司名稱']);
  if (!name || BRANCH_NAME.test(name)) return null;
  const address = halfWidth(o['公司地址']);
  if (!inCity(address, cities)) return null;
  return { taxId: tax, name, address, capital: num(o['資本總額']), paid: num(o['實收資本額']) };
}
/** 同一個統編在好幾份：類別合在一起，其餘取第一次看到的 */
export function addKind(byTax, r, kind) {
  const have = byTax.get(r.taxId);
  if (have) { if (!have.kinds.includes(kind)) have.kinds.push(kind); return have; }
  const x = { ...r, kinds: [kind] };
  byTax.set(r.taxId, x);
  return x;
}

/** 食品業者登錄一列 → { taxId, site }；不是工廠／製造場所、沒統編回 null（名稱、地址之後用稅籍檔的） */
export function foodRow(o) {
  if (!/工廠|製造/.test(String(o['登錄項目'] || ''))) return null;
  const tax = String(o['公司統一編號'] || '').replace(/\D/g, '');
  const site = String(o['食品業者登錄字號'] || '').trim();
  return tax.length === 8 && site ? { taxId: tax, site } : null;
}
const CONSTRUCTION = /營造|工程業|整地|基礎及結構/;
/** 環境部列管對象一列 → { taxId, site, type: 'site'（工地）|'factory'（工廠）, flags }；解除列管、只有廢棄物的非營造、沒統編回 null */
export function envRow(o) {
  const tax = String(o.uniformno || '').replace(/\D/g, '');
  const site = String(o.emsno || '').trim();
  if (tax.length !== 8 || !site) return null;
  const on = (k) => String(o[`is${k}`] || '').trim() === '1' && !String(o[`${k}releasedate`] || '').trim();
  const flags = [['air', '空污'], ['water', '水污']].filter(([k]) => on(k)).map(([, t]) => t);
  if (CONSTRUCTION.test(String(o.industryname || ''))) return ['air', 'water', 'waste', 'toxic', 'soil'].some(on) ? { taxId: tax, site, type: 'site', flags } : null;
  return flags.length ? { taxId: tax, site, type: 'factory', flags } : null;
}
/** 這家的場所 → 「食品工廠 1 處；工地 3 處；列管廠 1 處（空污、水污）」 */
export function sitesText(x) {
  const food = x.sites.filter((s) => s.type === 'food').length;
  const site = x.sites.filter((s) => s.type === 'site').length;
  const fac = x.sites.filter((s) => s.type === 'factory');
  const flags = [...new Set(fac.flatMap((s) => s.flags || []))];
  return [food ? `食品工廠 ${food} 處` : '', site ? `工地 ${site} 處` : '', fac.length ? `列管廠 ${fac.length} 處${flags.length ? `（${flags.join('、')}）` : ''}` : ''].filter(Boolean).join('；');
}
/** 場所首見年月 → 這家最近一次多了新場所（起算月之後才算）：{ ym, what: '新工地'|'新廠' } 或 null */
export function newSiteOf(x, seenSites, siteBaseline) {
  let best = null;
  x.sites.forEach((s) => {
    const ym = seenSites.get(s.key);
    if (!ym || !(ym > siteBaseline)) return;
    if (!best || ym > best.ym) best = { ym, what: s.type === 'site' ? '新工地' : '新廠' };
  });
  return best;
}
const PERMIT_COMPANY = /公司|企業|商行|工業|實業|科技|股份|工廠|開發|事業|農場|合作社/;
const PERMIT_RESIDENTIAL = /住宅|農舍|宿舍|公寓|透天/;
const PERMIT_BUSINESS = /工廠|廠房|廠|辦公|事務所|商業|店舖|店鋪|商場|倉儲|倉庫|物流|停車|旅館|醫院|診所|學校|幼兒園|運動|展示|研發|實驗/;
/** 用途文字 → 短名（訊號用）：廠房／辦公室／倉儲／新建物 */
export const permitUse = (use) => (/工廠|廠房|廠/.test(use) ? '廠房' : /倉儲|倉庫|物流/.test(use) ? '倉儲' : /辦公|事務所|商業|店舖|店鋪|商場/.test(use) ? '辦公室' : '新建物');
/**
 * 建築執照存查一列 → { names, ym, use, cost, district, lic }；起造人不像公司、純住宅／農舍、發照日缺或太舊回 null。
 * 起造人好幾個用「、」並列；發照日民國 yyyMMdd。
 */
export function permitRow(o, { now = new Date(), months = PERMIT.months } = {}) {
  const useRaw = halfWidth(o.use_of_buildings || '').trim();
  if (PERMIT_RESIDENTIAL.test(useRaw) && !PERMIT_BUSINESS.test(useRaw)) return null;
  // 起造人欄位八成長這樣「○○股份有限公司 負責人:王○○」（探路：295 個名字裡 229 個），負責人以後的拿掉才對得到稅籍檔
  const names = halfWidth(o.proprietor || '').replace(/[(（]?\s*(負責人|代表人).*$/, '').split(/[、,，;；]/).map((x) => x.replace(/[(（][^)）]*[)）]/g, '').trim()).filter((x) => x && PERMIT_COMPANY.test(x) && !BRANCH_NAME.test(x));
  if (!names.length) return null;
  const d = String(o.date_the_permit || o.date_licensing || '').replace(/\D/g, '');
  if (d.length !== 7) return null;
  const y = Number(d.slice(0, 3)) + 1911; const m = Number(d.slice(3, 5));
  if (!(m >= 1 && m <= 12)) return null;
  const age = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  if (age < 0 || age > months) return null;
  const site = halfWidth(o.building_site || o.house_address || '');
  const district = (site.match(/新北市(..區)/) || site.match(/^(..區)/) || [])[1] || '';
  // 執照字號：「115土建字第…號」建造執照＝正在蓋；「115土使字第…號」使用執照＝剛蓋好（使用者 10/22 指出存查裡兩種都有）；
  // 拆除、雜項（圍牆、廣告塔）不收
  const lic = String(o.license_number || '').trim();
  const stage = /使字/.test(lic) ? '使照' : /建字/.test(lic) ? '建照' : '';
  if (!stage) return null;
  // 建築地點（版本 367；使用者：「有辦法抓到建照的地址嗎」）：門牌有就用門牌，沒有用建築地點（地段地號）
  const address = (halfWidth(o.house_address || '').trim() || site).replace(/\s+/g, ' ').slice(0, 60);
  return { names, ym: `${y}${String(m).padStart(2, '0')}`, use: permitUse(useRaw), cost: num(o.project_cost), district, lic, stage, address };
}
/** 民國七碼發照日 → 'YYYYMM'；不是日期、未來、超過 months 個月回 null */
function rocYm(d, now, months) {
  if (!/^\d{7}$/.test(d)) return null;
  const y = Number(d.slice(0, 3)) + 1911; const m = Number(d.slice(3, 5));
  if (!(m >= 1 && m <= 12)) return null;
  const age = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  return age < 0 || age > months ? null : `${y}${String(m).padStart(2, '0')}`;
}
const CN_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
/**
 * 門牌 → 「區＋路＋段＋巷＋弄＋號」的鍵（可能好幾個：「中正路100、102號」）。使照跟稅籍檔的寫法不一樣，比對前都拿掉：
 * 里、鄰（使照有）、樓層、之 X、括號、空白；「三段」→「3段」；台→臺。探路 2026/11/11：沒對齊時 287 個門牌只對到 7 個。
 */
export function addressKeys(addr) {
  let a = halfWidth(addr).replace(/\s+/g, '').replace(/台/g, '臺').replace(/^新北市|^臺北市/, '').replace(/[(（][^)）]*[)）]/g, '');
  a = a.replace(/^(..區)[^\d區鄰]{1,5}里/, '$1').replace(/\d+鄰/, '').replace(/([一二三四五六七八九十]+)段/g, (m, c) => `${c.length === 1 ? CN_NUM[c] : 10 + (CN_NUM[c[1]] || 0)}段`);
  const out = new Set();
  const re = /(..區)?([^\d、,，;；及]{1,12}?(?:路|街|大道|道))(\d+段)?(\d+巷)?(\d+弄)?(\d+)(?:之\d+|-\d+)?號/g;
  let m; let prefix = '';
  while ((m = re.exec(a))) { prefix = `${m[1] || ''}${m[2]}${m[3] || ''}${m[4] || ''}${m[5] || ''}`; out.add(prefix + m[6]); }
  // 「忠孝東路五段68號、70號」：後面只有號的，接前一個路段
  if (prefix) for (const x of a.matchAll(/[、,，;；及](\d+)(?:之\d+|-\d+)?號/g)) out.add(prefix + x[1]);
  return out;
}
/** 新北存查一列 → 近 6 年、用途有辦公沒有住宅的使照門牌 { keys, ym, address }；不是就 null */
export function officeNtpc(o, { now = new Date(), months = OFFICE.months } = {}) {
  if (!/使字/.test(String(o.license_number || ''))) return null;
  const use = halfWidth(o.use_of_buildings || '');
  if (!OFFICE_USE.test(use) || OFFICE_RES.test(use) || OFFICE_MARKET.test(use)) return null;
  const ym = rocYm(String(o.date_the_permit || '').replace(/\D/g, ''), now, months);
  if (!ym) return null;
  const address = halfWidth(o.house_address || '').replace(/\s+/g, ' ').replace(/(區)[^\d]{1,5}里\d+鄰/, '$1').trim();
  const keys = addressKeys(address);
  return keys.size ? { keys, ym, address: address.slice(0, 60) } : null;
}
const unesc = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/**
 * 臺北使照摘要（XML）→ 門牌鍵 → { ym, address }。只收近 6 年、新建、每層用途（<樓層>／<說明>）有辦公沒有住宅、不是市場商場的；
 * <建築地點> 底下每個 <地址> 都算。回 { by, n, kept }
 */
export function officeTpe(xml, { now = new Date(), months = OFFICE.months } = {}) {
  const by = new Map(); let n = 0; let kept = 0;
  const tag = (block, t) => [...block.matchAll(new RegExp(`<${t}>([^<]*)</${t}>`, 'g'))].map((m) => unesc(m[1]));
  for (const block of xml.split('</Data>')) {
    if (!block.includes('<Data>')) continue;
    n++;
    const ym = rocYm((tag(block, '發照日期')[0] || '').replace(/\D/g, ''), now, months);
    if (!ym || (tag(block, '建造類別')[0] || '').trim() !== '新建') continue;
    const text = halfWidth([...tag(block, '樓層'), ...tag(block, '說明')].join(' '));
    if (!OFFICE_USE.test(text) || OFFICE_RES.test(text) || OFFICE_MARKET.test(text)) continue;
    const addrs = tag(block, '地址').map((x) => halfWidth(x).replace(/\s+/g, ' ').trim()).filter(Boolean);
    const keys = new Set(); addrs.forEach((x) => addressKeys(x).forEach((k) => keys.add(k)));
    if (!keys.size) continue;
    kept++;
    const address = addrs[0].slice(0, 60);
    keys.forEach((k) => { if (!by.has(k) || by.get(k).ym < ym) by.set(k, { ym, address }); });
  }
  return { by, n, kept };
}
/** 稅籍檔的營業地址對到哪個新商辦門牌（沒有回 null） */
export const officeOf = (by, address) => { for (const k of addressKeys(address)) { if (by.has(k)) return by.get(k); } return null; };
/** 臺北使照摘要下載＋解析；抓不到就回空的（新北那份照收，其餘照常） */
async function fetchOfficeTpe(officeBy, now) {
  console.log(`臺北市歷年使用執照摘要下載 ${OFFICE.tpeUrl}`);
  try {
    const xml = await fetchRetry(OFFICE.tpeUrl, (r) => r.text(), 10 * 60000);
    const { by, n, kept } = officeTpe(xml, { now });
    by.forEach((v, k) => { if (!officeBy.has(k)) officeBy.set(k, v); });
    console.log(`  ${n.toLocaleString()} 張，近 ${OFFICE.months} 個月新建、純商辦 ${kept.toLocaleString()} 張、${by.size.toLocaleString()} 個門牌`);
  } catch (err) {
    console.log(`  臺北使照抓不到（${err && err.message ? err.message : err}），這個月進駐新商辦只有新北`);
  }
}
/**
 * SBIR 核定名單一列（產創條例標準格式）→ { taxId, ym, amount, title }；沒統編、沒核准日期、超過 months 個月回 null。
 * 統編有的少了前面的 0（探路：510 列裡 10 列不到 8 碼）→ 補到 8 碼。
 */
export function sbirRow(o, { now = new Date(), months = SBIR.months } = {}) {
  const tax = String(o['統一編號'] || '').replace(/\D/g, '');
  if (!tax || tax.length > 8) return null;
  const d = String(o['核准日期'] || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(d)) return null;
  const y = Number(d.slice(0, 4)); const m = Number(d.slice(4, 6));
  if (!(m >= 1 && m <= 12)) return null;
  const age = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  if (age < 0 || age > months) return null;
  return { taxId: tax.padStart(8, '0'), ym: `${y}${String(m).padStart(2, '0')}`, amount: num(o['補助金額(元)'] || o['補助金額']), title: halfWidth(o['獎補助事項'] || '').replace(/\s+/g, ' ').slice(0, 40) };
}
/** 同一家好幾筆（好幾個檔重疊、好幾個計畫）：留最新核定的，金額加總、算幾筆；同統編同年月同金額當同一筆 */
export function sbirMerge(by, r) {
  const have = by.get(r.taxId);
  if (!have) { by.set(r.taxId, { ym: r.ym, amount: r.amount, title: r.title, n: 1, keys: new Set([`${r.ym}:${r.amount}`]) }); return; }
  const k = `${r.ym}:${r.amount}`;
  if (have.keys.has(k)) return;
  have.keys.add(k); have.n += 1; have.amount += r.amount;
  if (r.ym > have.ym) { have.ym = r.ym; have.title = r.title; }
}
/** 臺北市獎勵補助一列 → { name, district, ym, amount, title, prog, kind }；沒名稱、核定日期不是民國七碼、超過 months 個月回 null */
export function tpeGrantRow(o, { now = new Date(), months = TPE_GRANT.months } = {}) {
  const name = nameKey(o['公司名稱']);
  if (!name) return null;
  const d = String(o['核定日期'] || '').replace(/\D/g, '');
  if (!/^\d{7}$/.test(d)) return null;
  const y = Number(d.slice(0, 3)) + 1911; const m = Number(d.slice(3, 5));
  if (!(m >= 1 && m <= 12)) return null;
  const age = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  if (age < 0 || age > months) return null;
  const field = halfWidth(o['領域'] || '').replace(/\s+/g, '');
  return { name, district: halfWidth(o['登記地址-行政區'] || '').replace(/\s+/g, ''), ym: `${y}${String(m).padStart(2, '0')}`, amount: num(o['核定補助款-元']),
    title: halfWidth(o['計畫名稱'] || '').replace(/\s+/g, ' ').slice(0, 40), prog: `臺北市${field || '獎勵補助'}`, kind: /研發/.test(field) ? TPE_GRANT.kinds.rd : TPE_GRANT.kinds.startup };
}
/** 同一家好幾筆：留最新核定的（領域、計畫名跟著），金額加總、算幾筆；同年月同金額當同一筆 */
export function tpeGrantMerge(by, r) {
  const have = by.get(r.name);
  if (!have) { by.set(r.name, { ...r, n: 1, keys: new Set([`${r.ym}:${r.amount}`]) }); return; }
  const k = `${r.ym}:${r.amount}`;
  if (have.keys.has(k)) return;
  have.keys.add(k); have.n += 1; have.amount += r.amount;
  if (r.ym > have.ym) Object.assign(have, { ym: r.ym, title: r.title, prog: r.prog, kind: r.kind, district: r.district });
}
/** 臺北市獎勵補助：整份下載（Big5）→ 公司名稱 → { ym, amount, title, prog, kind, n } */
async function fetchTpeGrant(now) {
  console.log(`臺北市產業發展獎勵補助（${TPE_GRANT.id}）下載 ${TPE_GRANT.url}`);
  const buf = await fetchRetry(TPE_GRANT.url, (r) => r.arrayBuffer(), 5 * 60000);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('big5').decode(buf); }
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const head = parseLine(lines[0] || '').map((h) => h.trim());
  if (!head.includes('公司名稱') || !head.includes('核定日期')) throw new Error(`表頭對不上：${head.join(',')}`);
  const by = new Map(); let n = 0; let rows = 0;
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    rows++;
    const cells = parseLine(lines[i]); const o = {}; head.forEach((h, k) => { o[h] = cells[k] || ''; });
    const r = tpeGrantRow(o, { now }); if (r) { tpeGrantMerge(by, r); n++; }
  }
  console.log(`  ${rows.toLocaleString()} 列，核定 ${TPE_GRANT.months} 個月內 ${n.toLocaleString()} 列、${by.size.toLocaleString()} 家（之後對稅籍檔的營業人名稱）`);
  return by;
}
/*
 * 第六批補充（版本 445）：臺北市產業發展獎勵補助網站每月的「審議委員大會核定結果」公告。
 *   使用者 11/19 貼公司電腦那邊的提案（開放資料慢一年，網站每月有核定公告）問「你做得到嗎」。
 *   開放資料（121519）一年才更新一次（最新核定 2025/12）；網站公告每月一則、一次 2～18 家，兩年 25 則約 206 家。
 *   探路（Actions 連得到；公司電腦 TLS 連不上）：列表 /news?p=N 一頁 5 則，最新一則有時只在首頁；公告內文一張表——
 *   第 160 次起是「序｜類型（rowspan）｜公司」，之前是單欄（類型一列、底下幾列公司）。沒統編、沒金額 → 跟開放資料一樣用公司名對稅籍檔。
 *   核定年月用內文的開會日（民國），抓不到用公告日。抓過的公告存 tpe-news-cache.json，下次只抓新的；連不到就整份用快取。
 */
export const TPE_NEWS = { base: 'https://www.industry-incentive.taipei', months: 24, maxPages: 40, maxDetails: 60, gap: 500 };
const tpeNoScript = (h) => String(h || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
const tpeText = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t\r\n　]+/g, ' ').trim();
const TPE_CO_RE = /公司|商行|企業社|工作室|事務所/;
const TPE_TYPE_RE = /補助|獎勵|補貼|主題式|研發|創業|品牌|育成|拔尖/;
const TPE_HEAD_RE = /^(序|序號|編號|項次|類型|類別|公司|公司名稱|廠商|廠商名稱|申請單位|單位名稱|獲補助單位)$/;
export const tpeNewsIsResult = (title) => /核定/.test(title || '') && /審議|委員/.test(title || '');
/** 首頁、列表頁 → [{ id, title, date }]：連到 news_detail/N 的連結（title 屬性或連結文字當標題，文字裡的 YYYY-MM-DD 當公告日） */
export function tpeNewsList(html) {
  const out = []; const seen = new Set();
  for (const m of tpeNoScript(html).matchAll(/<a\b([^>]*href\s*=\s*["'][^"']*news_detail\/(\d+)["'][^>]*)>([\s\S]*?)<\/a>/gi)) {
    const id = Number(m[2]); const text = tpeText(m[3]);
    const title = halfWidth((m[1].match(/title\s*=\s*["']([^"']*)["']/i) || [])[1] || text.replace(/\s*20\d{2}-\d{2}-\d{2}[\s\S]*$/, '')).trim();
    if (seen.has(id) || !title) continue;
    seen.add(id);
    out.push({ id, title, date: (text.match(/20\d{2}-\d{2}-\d{2}/) || [''])[0] });
  }
  return out;
}
/** 公告頁 → { title, date（公告日）, ym（核定年月：內文「於 115 年 10 月 22 日…召開」，沒有就用公告日） } */
export function tpeNewsMeta(html) {
  const body = tpeText(tpeNoScript(html));
  const title = halfWidth(tpeText((String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1])).trim();
  const date = (body.match(/20\d{2}-\d{2}-\d{2}/) || [''])[0];
  const m = halfWidth(body).match(/於\s*(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日[^。]{0,12}召開/);
  let ym = date ? date.slice(0, 7).replace('-', '') : '';
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) ym = `${Number(m[1]) + 1911}${String(Number(m[2])).padStart(2, '0')}`;
  return { title, date, ym };
}
/** 公告裡的表 → [{ type, name }]。新格式類型那格 rowspan 跨好幾列；舊格式單欄，類型自己一列。表頭、序號不算 */
export function tpeNewsRows(html) {
  const out = []; let type = '';
  for (const tbl of tpeNoScript(html).matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    for (const tr of tbl[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi)) {
      const cells = [...tr[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => halfWidth(tpeText(c[1])).trim()).filter((t) => t && !/^\d+$/.test(t) && !TPE_HEAD_RE.test(t));
      for (const t of cells) {
        if (TPE_TYPE_RE.test(t) && !TPE_CO_RE.test(t)) type = t.replace(/\s+/g, '');
        else if (t.length >= 3) out.push({ type, name: t });
      }
    }
  }
  return out;
}
/** 公告的一家 → 跟 tpeGrantRow 同形（沒金額、沒計畫名）：類型去掉「計畫」當補助來源，有「研發」算研發補助 */
export function tpeNewsRow(x, ym) {
  const name = nameKey(x.name);
  if (!name || !/^\d{6}$/.test(String(ym || ''))) return null;
  const type = String(x.type || '').replace(/計畫/g, '');
  return { name, district: '', ym: String(ym), amount: 0, title: '', prog: `臺北市${type || '獎勵補助'}`, kind: /研發/.test(type) ? TPE_GRANT.kinds.rd : TPE_GRANT.kinds.startup };
}
const ymDiff = (a, b) => (Number(String(a).slice(0, 4)) - Number(String(b).slice(0, 4))) * 12 + (Number(String(a).slice(4, 6)) - Number(String(b).slice(4, 6)));
/** 公告的一家併進開放資料那份：同一次核定（核定年月差一個月內）開放資料已經有就不重複算；比較新的才換成這次的類型、年月。回有沒有加進去 */
export function tpeNewsMerge(by, r) {
  const have = by.get(r.name);
  if (!have) { by.set(r.name, { ...r, n: 1, keys: new Set([`${r.ym}:news`]) }); return true; }
  if ([...have.keys].some((k) => Math.abs(ymDiff(String(k).split(':')[0], r.ym)) <= 1)) return false;
  have.keys.add(`${r.ym}:news`); have.n += 1;
  if (r.ym > have.ym) Object.assign(have, { ym: r.ym, title: r.title, prog: r.prog, kind: r.kind, district: r.district });
  return true;
}
/** 快取：抓過的公告 { 編號: { date, ym, title, rows: [[類型, 公司], …] } } */
export function tpeNewsCacheOf(seen, generatedAt = new Date().toISOString()) {
  const out = {};
  [...seen.keys()].sort((a, b) => a - b).forEach((id) => { const v = seen.get(id); out[id] = { date: v.date, ym: v.ym, title: v.title, rows: v.rows.map((x) => [x.type, x.name]) }; });
  return { generatedAt, total: Object.keys(out).length, source: `${TPE_NEWS.base}/news`, seen: out };
}
export function tpeNewsCacheToMap(j) {
  const seen = new Map();
  Object.entries((j && j.seen) || {}).forEach(([id, v]) => { seen.set(Number(id), { date: String(v.date || ''), ym: String(v.ym || ''), title: String(v.title || ''), rows: (v.rows || []).map((x) => ({ type: String(x[0] || ''), name: String(x[1] || '') })) }); });
  return seen;
}
/** 抓過的公告 → 公司名稱 → 一筆（只收核定 months 個月內的），併進 by。回 { rows, added } */
export function tpeNewsApply(by, seen, { now = new Date(), months = TPE_NEWS.months } = {}) {
  let rows = 0; let added = 0;
  const nowYm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  [...seen.keys()].sort((a, b) => a - b).forEach((id) => {
    const v = seen.get(id); const age = /^\d{6}$/.test(v.ym) ? ymDiff(nowYm, v.ym) : -1;
    if (age < 0 || age > months) return;
    v.rows.forEach((x) => { const r = tpeNewsRow(x, v.ym); if (!r) return; rows += 1; if (tpeNewsMerge(by, r)) added += 1; });
  });
  return { rows, added };
}
/** 網站公告：首頁＋列表往後翻，找「審議委員大會核定結果」；快取裡有的不再抓。回更新後的 seen（Map） */
async function fetchTpeNews(now, cache) {
  const seen = new Map(cache);
  const wait = () => new Promise((ok) => setTimeout(ok, TPE_NEWS.gap));
  const text = (url) => fetchRetry(url, (r) => r.text(), 60000, 2);
  const cut = new Date(now.getTime()); cut.setMonth(cut.getMonth() - TPE_NEWS.months - 1);
  const cutDate = cut.toISOString().slice(0, 10);
  console.log(`臺北市產業發展獎勵補助網站的核定公告 ${TPE_NEWS.base}/news（快取 ${cache.size} 則）`);
  const found = new Map(); const listed = new Set();
  const take = (items) => { let fresh = 0; items.forEach((x) => { if (!listed.has(x.id)) { listed.add(x.id); fresh += 1; if (tpeNewsIsResult(x.title)) found.set(x.id, x); } }); return fresh; };
  take(tpeNewsList(await text(`${TPE_NEWS.base}/`)));
  let pages = 0;
  for (let p = 1; p <= TPE_NEWS.maxPages; p += 1) {
    await wait();
    const items = tpeNewsList(await text(`${TPE_NEWS.base}/news?p=${p}`));
    pages += 1;
    if (!take(items) && p > 1) break;   // 翻到底（或 ?p= 沒作用）
    const oldest = items.map((x) => x.date).filter(Boolean).sort()[0] || '';
    if (oldest && oldest < cutDate) break;
    if (items.some((x) => tpeNewsIsResult(x.title) && cache.has(x.id))) break;   // 這頁以前抓過了，更舊的都在快取
  }
  const todo = [...found.values()].filter((x) => !seen.has(x.id) && (!x.date || x.date >= cutDate)).sort((a, b) => b.id - a.id).slice(0, TPE_NEWS.maxDetails);
  let got = 0; let empty = 0;
  for (const x of todo) {
    await wait();
    const html = await text(`${TPE_NEWS.base}/news_detail/${x.id}`);
    const meta = tpeNewsMeta(html); const rows = tpeNewsRows(html);
    if (!rows.length) { empty += 1; continue; }   // 格式變了或沒附名單：不存，下次再試
    seen.set(x.id, { date: meta.date || x.date, ym: meta.ym, title: x.title || meta.title, rows }); got += 1;
  }
  console.log(`  翻了 ${pages} 頁、看過 ${listed.size} 則，核定公告 ${found.size} 則，這次新抓 ${got} 則${empty ? `、${empty} 則拆不出名單` : ''}；累計 ${seen.size} 則、${[...seen.values()].reduce((a, v) => a + v.rows.length, 0)} 列`);
  return seen;
}
/** data.gov.tw 資料集的全部 CSV 檔（網址、說明） */
async function datasetFiles(id) {
  const r = await fetch(`https://data.gov.tw/api/v2/rest/dataset/${id}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
  const j = await r.json();
  return ((j.result && j.result.distribution) || []).filter((x) => /csv/i.test(String(x.resourceFormat || x.format || '')) && (x.resourceDownloadUrl || x.downloadURL)).map((x) => ({ url: x.resourceDownloadUrl || x.downloadURL, desc: String(x.resourceDescription || '') }));
}
/** SBIR：只抓最近三個年度的檔（更早的格式沒統編、也超過 24 個月）→ 統編 → { ym, amount, title, n } */
async function fetchSbir(now) {
  const files = await datasetFiles(SBIR.id);
  const rocNow = now.getFullYear() - 1911;
  const recent = files.filter((f) => { const m = f.desc.match(/(\d{3})年度/); return m && Number(m[1]) >= rocNow - 2; });
  if (!recent.length) throw new Error(`資料集 ${SBIR.id} 找不到最近三個年度的檔（共 ${files.length} 個）`);
  const by = new Map(); let n = 0;
  for (const f of recent) {
    console.log(`SBIR 研發補助（${SBIR.id}）下載 ${f.url}`);
    const text = await fetchRetry(f.url, (r) => r.text(), 120000);
    let head = null; let rows = 0;
    for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const cells = parseLine(line);
      if (!head) { head = cells.map((h) => h.trim().replace(/['"]/g, '')); continue; }
      rows++;
      const o = {}; head.forEach((h, i) => { o[h] = cells[i] || ''; });
      const r = sbirRow(o, { now }); if (r) { sbirMerge(by, r); n++; }
    }
    if (!head || !head.includes('統一編號')) throw new Error(`SBIR 表頭對不上（舊格式沒統編）：${(head || []).join(',')}`);
    console.log(`  ${rows.toLocaleString()} 列，核准 ${SBIR.months} 個月內 ${n.toLocaleString()} 列（累計）`);
  }
  console.log(`  去重後 ${by.size.toLocaleString()} 家（全國，之後對稅籍檔留縣市內的）`);
  return by;
}
export function sbirCacheOf(by, generatedAt = new Date().toISOString()) {
  const out = {};
  by.forEach((v, tax) => { out[tax] = { ym: v.ym, amount: v.amount, title: v.title, n: v.n }; });
  return { generatedAt, total: Object.keys(out).length, by: out };
}
export function sbirCacheToMap(j) {
  const by = new Map();
  Object.entries((j && j.by) || {}).forEach(([tax, v]) => { by.set(tax, { ym: String(v.ym || ''), amount: Number(v.amount) || 0, title: String(v.title || ''), n: Number(v.n) || 1 }); });
  return by;
}
/** 建照存查 → 起造人名字 → 最近一張（ym 最新；同月取造價高的） */
async function fetchPermits() {
  const url = await csvUrlOf(PERMIT.id);
  console.log(`新北市建築執照存查（${PERMIT.id}）下載 ${url}`);
  const text = await fetchRetry(url, (r) => r.text());
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const head = parseLine(lines[0]).map((h) => h.trim());
  if (!head.includes('proprietor') || !head.includes('date_the_permit')) throw new Error(`建築執照表頭對不上：${head.join(',')}`);
  const by = new Map(); const officeBy = new Map(); let n = 0; let kept = 0; let offices = 0;
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    n++;
    const cells = parseLine(lines[i]); const o = {}; head.forEach((h, k) => { o[h] = cells[k] || ''; });
    const of = officeNtpc(o);   // 第四批：近 6 年純商辦的使照門牌（版本 426）
    if (of) { offices++; of.keys.forEach((k) => { if (!officeBy.has(k) || officeBy.get(k).ym < of.ym) officeBy.set(k, { ym: of.ym, address: of.address }); }); }
    const r = permitRow(o);
    if (!r) continue;
    kept++;
    r.names.forEach((name) => { const have = by.get(name); if (!have || r.ym > have.ym || (r.ym === have.ym && r.cost > have.cost)) by.set(name, { ym: r.ym, use: r.use, cost: r.cost, district: r.district, stage: r.stage, address: r.address, n: (have ? have.n : 0) + 1 }); else have.n += 1; });
  }
  console.log(`  ${n.toLocaleString()} 列，最近 ${PERMIT.months} 個月、起造人像公司、不是純住宅的 ${kept.toLocaleString()} 張，起造人 ${by.size.toLocaleString()} 個名字（之後對稅籍檔留縣市內的）；近 ${OFFICE.months} 個月純商辦的使照 ${offices.toLocaleString()} 張、${officeBy.size.toLocaleString()} 個門牌`);
  return { by, officeBy };
}
export const toRow = (r) => [r.taxId, r.name, r.kinds.join('、'), r.address, r.capital || '', r.paid || '', r.firstYm, r.founded || '', r.org || '', r.indCode || '', r.industry || '', r.tel || '', r.sites && r.sites.length ? sitesText(r) : '', r.newSite ? r.newSite.ym : '', r.newSite ? r.newSite.what : '', r.permit ? r.permit.ym : '', r.permit ? r.permit.use : '', r.permit ? r.permit.cost || '' : '', r.permit ? r.permit.stage || '建照' : '', r.permit ? r.permit.address || '' : '', r.sbir ? r.sbir.ym : '', r.sbir ? r.sbir.amount || '' : '', r.sbir ? r.sbir.title || '' : '', r.sbir ? r.sbir.prog || 'SBIR' : '',
  r.moveIn ? r.moveIn.ym : '', r.moveIn ? r.moveIn.rent || '' : '', r.moveIn ? Math.round(r.moveIn.area) || '' : '',
  r.buyIn ? r.buyIn.ym : '', r.buyIn ? r.buyIn.price || '' : '', r.buyIn ? Math.round(r.buyIn.area) || '' : ''];

async function readSeen(file, keyOk = (k) => /^\d{8}$/.test(k)) {
  const m = new Map();
  try {
    const text = await fs.readFile(file, 'utf8');
    text.replace(/^﻿/, '').split(/\r?\n/).slice(1).forEach((line) => { const c = parseLine(line); if (keyOk(c[0] || '') && /^\d{6}$/.test(c[1] || '')) m.set(c[0], c[1]); });
  } catch (e) { /* 第一次 */ }
  return m;
}
/** data.gov.tw 資料集的 CSV 下載網址（看詮釋資料，不自己猜） */
async function csvUrlOf(id) {
  const r = await fetch(`https://data.gov.tw/api/v2/rest/dataset/${id}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
  const j = await r.json();
  const ds = (j.result && j.result.distribution) || [];
  const d = ds.find((x) => /csv/i.test(String(x.resourceFormat || x.format || ''))) || ds.find((x) => x.resourceDownloadUrl || x.downloadURL);
  if (!d) throw new Error(`資料集 ${id} 找不到下載網址`);
  return d.resourceDownloadUrl || d.downloadURL;
}

/**
 * 整份下載（連內容一起讀完）失敗就重來：食藥署的伺服器常在傳到一半斷線。
 * 版本 549：2026/11/14 排程在商工登記的汽車貨運業檔連 4 次 HTTP 504（前後才 30 秒）就整支失敗、那個月的產業名單 11/19 才補跑出來。
 * 預設改 6 次，前三次照舊 4、8、16 秒，後面等 60、120 秒（全部約 3.5 分鐘），給對方伺服器時間恢復。
 */
export function retryWaitSec(i) { return i <= 3 ? 2 * 2 ** i : 60 * 2 ** (i - 4); }
async function fetchRetry(url, read, ms = 10 * 60000, tries = 6) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms), redirect: 'follow' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await read(r);
    } catch (e) {
      if (i >= tries) throw e;
      console.log(`  下載失敗（${e.message}），${retryWaitSec(i)} 秒後第 ${i + 1} 次`);
      await new Promise((ok) => setTimeout(ok, retryWaitSec(i) * 1000));
    }
  }
}
/** zip 第一個檔解成文字（食藥署的 zip 是串流產生的，沒有中央目錄，unzip 打不開，照本地檔頭自己解） */
export function unzipFirst(buf) {
  if (buf.readUInt32LE(0) !== 0x04034b50) return buf.toString('utf8');
  const method = buf.readUInt16LE(8); const nlen = buf.readUInt16LE(26); const xlen = buf.readUInt16LE(28);
  const body = buf.subarray(30 + nlen + xlen);
  if (method === 0) return body.toString('utf8');
  return zlib.inflateRawSync(body, { finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString('utf8');
}
/** 食品業者登錄 → 統編 → 場所（只要工廠／製造場所） */
async function fetchFood() {
  const url = await csvUrlOf(FOOD.id);
  console.log(`食品業者登錄（${FOOD.id}）下載 ${url}`);
  const text = unzipFirst(await fetchRetry(url, async (r) => Buffer.from(await r.arrayBuffer())));
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const head = parseLine(lines[0]).map((h) => h.trim());
  if (!head.includes('公司統一編號') || !head.includes('登錄項目')) throw new Error(`食品業者登錄表頭對不上：${head.join(',')}`);
  const by = new Map(); let n = 0;
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    n++;
    const cells = parseLine(lines[i]); const o = {}; head.forEach((h, k) => { o[h] = cells[k] || ''; });
    const r = foodRow(o);
    if (!r) continue;
    if (!by.has(r.taxId)) by.set(r.taxId, new Map());
    by.get(r.taxId).set(`F:${r.site}`, { key: `F:${r.site}`, type: 'food' });
  }
  console.log(`  ${n.toLocaleString()} 列，工廠／製造場所有統編的 ${by.size.toLocaleString()} 家（全國，之後對稅籍檔留縣市內的）`);
  return by;
}
/** 環境部列管對象（API 每頁 1000 筆翻到底）→ 統編 → 場所 */
async function fetchEnv() {
  const u = new URL(await csvUrlOf(ENV.id));
  ['limit', 'offset', 'sort'].forEach((k) => u.searchParams.delete(k));
  u.searchParams.set('format', 'CSV');
  console.log(`環保列管（${ENV.id}）${u.origin}${u.pathname}`);
  const by = new Map(); let n = 0; let pages = 0; let head = null;
  for (let off = 0; off < 3000000; off += 1000) {
    u.searchParams.set('limit', '1000'); u.searchParams.set('offset', String(off));
    const lines = (await fetchRetry(u.toString(), (r) => r.text(), 120000)).replace(/^\uFEFF/, '').split(/\r?\n/).filter((x) => x.trim());
    pages++;
    if (!lines.length) break;
    const h = parseLine(lines[0]).map((x) => x.trim());
    if (!head) { head = h; if (!head.includes('uniformno') || !head.includes('emsno')) throw new Error(`環保列管表頭對不上：${head.join(',')}`); }
    for (let i = 1; i < lines.length; i++) {
      n++;
      const cells = parseLine(lines[i]); const o = {}; h.forEach((k, j) => { o[k] = cells[j] || ''; });
      const r = envRow(o);
      if (!r) continue;
      if (!by.has(r.taxId)) by.set(r.taxId, new Map());
      by.get(r.taxId).set(`E:${r.site}`, { key: `E:${r.site}`, type: r.type, flags: r.flags });
    }
    if (lines.length - 1 < 1000) break;
    await new Promise((ok) => setTimeout(ok, 200));
  }
  console.log(`  ${pages} 頁 ${n.toLocaleString()} 列，有統編、還在列管的工地或工廠 ${by.size.toLocaleString()} 家（全國）`);
  if (n < 10000) throw new Error('環保列管筆數太少，API 可能變了');
  return by;
}

/*
 * 環保列管的快取（版本 375）：環境部 API 一天 5,000 次的額度跟別人共用、也常連不上，一掛整輪白跑（10/22～23 五次失敗四次）。
 * 每次抓成功就把「留下來的公司」的列管場所存成 env-cache.json（只有縣市內的幾千家，不是全國）；抓不到就沿用，其餘六份照常更新。
 */
export function envCacheOf(byTax, generatedAt = new Date().toISOString()) {
  const by = {};
  byTax.forEach((r, tax) => {
    const sites = (r.sites || []).filter((st) => /^E:/.test(st.key)).map((st) => ({ key: st.key, type: st.type, flags: st.flags || [] }));
    if (sites.length) by[tax] = sites;
  });
  return { generatedAt, total: Object.keys(by).length, by };
}
export function envCacheToMap(j) {
  const by = new Map();
  Object.entries((j && j.by) || {}).forEach(([tax, sites]) => { by.set(tax, new Map(sites.map((st) => [st.key, { key: st.key, type: st.type, flags: st.flags || [] }]))); });
  return by;
}

async function main() {
  const now = new Date();
  const ym = ymOf(now);
  await fs.mkdir(OUT, { recursive: true });
  if (TPE_NEWS_ONLY) {
    let j = null;
    try { j = JSON.parse(await fs.readFile(path.join(OUT, 'tpe-news-cache.json'), 'utf8')); } catch (e) { j = null; }
    const seen = await fetchTpeNews(now, tpeNewsCacheToMap(j));
    const by = new Map(); const ap = tpeNewsApply(by, seen, { now });
    const byYm = {}; const byKind = {};
    seen.forEach((v) => { byYm[v.ym] = (byYm[v.ym] || 0) + v.rows.length; });
    by.forEach((v) => { byKind[v.kind] = (byKind[v.kind] || 0) + 1; });
    console.log(`  核定 ${TPE_NEWS.months} 個月內 ${ap.rows} 列、不重複 ${by.size} 家（${Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join('、')}）`);
    console.log(`  各核定年月的家數：${Object.keys(byYm).sort().map((k) => `${k} ${byYm[k]}`).join('、')}`);
    if (seen.size) await fs.writeFile(path.join(OUT, 'tpe-news-cache.json'), `${JSON.stringify(tpeNewsCacheOf(seen))}\n`, 'utf8');
    console.log('只更新核定公告的快取；產業名單要等下次整份跑才會帶進去');
    return;
  }
  let prevIndex = {};
  try { prevIndex = JSON.parse(await fs.readFile(path.join(OUT, 'index.json'), 'utf8')); } catch (e) { prevIndex = {}; }
  const prevSeen = RESET ? new Map() : await readSeen(path.join(OUT, 'seen.csv'));
  console.log(`首見表：${prevSeen.size.toLocaleString()} 個統編；起算月 ${prevIndex.baseline || '（這次）'}`);

  // 1. 各營業項目
  const byTax = new Map(); const perKind = {};
  for (const { id, kind } of KINDS) {
    const url = await csvUrlOf(id);
    console.log(`${kind}（${id}）下載 ${url}`);
    // 整份讀進來（每份不到 1 MB）再逐行：經濟部偶爾回空回應（2026/11/05 公司電腦 20 次有 2 次），fetchRetry 會重來；以前是串流、沒重試，一次斷整輪白跑
    const text = await fetchRetry(url, (r) => r.text(), 10 * 60000);
    let head = null; let n = 0; let kept = 0;
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const cells = parseLine(line.replace(/^﻿/, ''));
      if (!head) { head = cells.map((h) => h.trim()); continue; }
      n++;
      const o = {}; head.forEach((h, i) => { o[h] = cells[i] || ''; });
      const r = normalize(o, { cities: CITIES });
      if (!r) continue;
      addKind(byTax, r, kind); kept++;
    }
    if (!head || !head.includes('統一編號')) throw new Error(`${kind} 表頭對不上：${(head || []).join(',')}`);
    perKind[kind] = kept;
    console.log(`  ${n.toLocaleString()} 列，${CITIES.join('、')} 核准設立 ${kept.toLocaleString()} 家`);
  }
  console.log(`車輛相關合計（同統編合併）${byTax.size.toLocaleString()} 家`);
  if (byTax.size < 100) throw new Error('留下來的太少，欄位或縣市對不上');

  // 2. 食品工廠、環保列管（全國，名稱地址等對稅籍檔再決定留不留）
  const extra = new Map();   // 統編 → { kinds:Set, sites:Map }
  const addExtra = (by, kindOf) => by.forEach((sites, tax) => {
    if (!extra.has(tax)) extra.set(tax, { kinds: new Set(), sites: new Map() });
    const x = extra.get(tax);
    sites.forEach((st, k) => { x.sites.set(k, st); x.kinds.add(kindOf(st)); });
  });
  addExtra(await fetchFood(), () => FOOD.kind);
  let envBy; let envCachedFrom = '';
  try { envBy = await fetchEnv(); } catch (err) {
    let j = null;
    try { j = JSON.parse(await fs.readFile(path.join(OUT, 'env-cache.json'), 'utf8')); } catch (e) { j = null; }
    if (!j) throw err;
    envBy = envCacheToMap(j); envCachedFrom = String(j.generatedAt || '');
    console.log(`  環保列管抓不到（${err && err.message ? err.message : err}），沿用 ${envCachedFrom.slice(0, 10)} 的快取 ${envBy.size.toLocaleString()} 家，其餘照常更新`);
  }
  addExtra(envBy, (st) => (st.type === 'site' ? ENV.site : ENV.factory));
  // 2b. 新北建照：起造人名字（沒統編），對稅籍檔的營業人名稱
  const { by: permitByName, officeBy } = await fetchPermits();
  let permitHit = 0;
  // 2c. 近 6 年純商辦的門牌（新北上面已收；臺北再抓一份），對稅籍檔的營業地址（版本 426）
  await fetchOfficeTpe(officeBy, now);
  let officeHit = 0;
  // 2d. SBIR 研發補助（版本 433）：中小企業署擋 Actions → 抓不到就沿用 sbir-cache.json（公司電腦抓得到，跑過就更新）
  let sbirBy; let sbirCachedFrom = '';
  try { sbirBy = await fetchSbir(now); } catch (err) {
    let j = null;
    try { j = JSON.parse(await fs.readFile(path.join(OUT, 'sbir-cache.json'), 'utf8')); } catch (e) { j = null; }
    sbirBy = sbirCacheToMap(j); sbirCachedFrom = j ? String(j.generatedAt || '') : '（沒有快取）';
    console.log(`  SBIR 抓不到（${err && err.message ? err.message : err}），沿用 ${sbirCachedFrom.slice(0, 10)} 的快取 ${sbirBy.size.toLocaleString()} 家，其餘照常更新`);
  }
  let sbirHit = 0;
  // 2e. 臺北市產業發展獎勵補助（版本 435）：沒統編，公司名稱對稅籍檔（臺北市內）；抓不到就這個月沒有這一類（下個月再來）
  let tpeBy = new Map();
  if (inCity(TPE_GRANT.city, CITIES)) {
    try { tpeBy = await fetchTpeGrant(now); } catch (err) { console.log(`  臺北市獎勵補助抓不到（${err && err.message ? err.message : err}），這個月沒有這一類`); }
  }
  // 2f. 臺北市網站每月的核定公告（版本 445）：比開放資料快一年；Actions 連得到、公司電腦連不上 → 抓到就存 tpe-news-cache.json，抓不到沿用快取
  let tpeNewsSeen = new Map(); let tpeNewsCachedFrom = ''; let tpeNewsAdded = 0;
  if (inCity(TPE_GRANT.city, CITIES)) {
    let j = null;
    try { j = JSON.parse(await fs.readFile(path.join(OUT, 'tpe-news-cache.json'), 'utf8')); } catch (e) { j = null; }
    const cache = tpeNewsCacheToMap(j);
    try { tpeNewsSeen = await fetchTpeNews(now, cache); } catch (err) {
      tpeNewsSeen = cache; tpeNewsCachedFrom = j ? String(j.generatedAt || '') : '（沒有快取）';
      console.log(`  臺北市核定公告抓不到（${err && err.message ? err.message : err}），沿用 ${tpeNewsCachedFrom.slice(0, 10)} 的快取 ${cache.size} 則`);
    }
    const ap = tpeNewsApply(tpeBy, tpeNewsSeen, { now }); tpeNewsAdded = ap.added;
    console.log(`  核定 ${TPE_NEWS.months} 個月內 ${ap.rows.toLocaleString()} 列，開放資料沒有的 ${ap.added.toLocaleString()} 列；合計 ${tpeBy.size.toLocaleString()} 家（之後對稅籍檔的營業人名稱）`);
  }
  let tpeHit = 0;
  // 2g. 剛搬進新租辦公室（版本 502，tools/office-move.mjs）：實價登錄近三年北北桃的辦公室租約；遷址紀錄 moves.csv 累積變更清冊
  //     剛買辦公室／廠辦（版本 504）：同一套，用實價登錄的買賣，遷址在交易前 3～後 12 個月
  let moveM = null; let buyM = null; let moves = new Map();
  if (MOVES) {
    try { moves = readMovesCsv(await fs.readFile(path.join(OUT, 'moves.csv'), 'utf8')); } catch (e) { moves = new Map(); }
    const before = moves.size;
    const periods = await mergeChangeDirs(moves, ['leads', ...(MOVES_HIST ? [MOVES_HIST] : [])]);
    console.log(`剛搬進新租辦公室：遷址紀錄 ${before.toLocaleString()} → ${moves.size.toLocaleString()} 家（這次併進 ${periods.join('、') || '無'}）`);
    const deals = await fetchOfficeDeals({ now, ua: UA });
    if (deals) {
      moveM = moveMatcher(deals.leases, moves); buyM = moveMatcher(deals.buys, moves, { after: 12 });
      console.log(`  辦公室租約 ${deals.leases.length.toLocaleString()} 筆、${moveM.size.toLocaleString()} 棟；辦公室／廠辦買賣 ${deals.buys.length.toLocaleString()} 筆、${buyM.size.toLocaleString()} 棟`);
    } else console.log('  實價登錄一季都抓不到（公司電腦跑的時候會這樣），沿用上次的 moves-hit.json、buys-hit.json');
  }

  // 3. 稅籍：成立日期、組織別、行業
  console.log(`對稅籍檔 ${TAX_SOURCE}（串流）`);
  const tres = await fetch(TAX_SOURCE, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20 * 60000) });
  if (!tres.ok || !tres.body) throw new Error(`稅籍檔 HTTP ${tres.status}`);
  const trl = readline.createInterface({ input: Readable.fromWeb(tres.body) });
  let tn = 0; let hit = 0; let fileDate = '';
  for await (const line of trl) {
    tn++;
    if (tn === 1) continue;
    const cells = parseLine(line);
    if (tn === 2 && cells[0] && !cells[1]) { fileDate = cells[0]; continue; }
    if (moveM) moveM.see(cells);
    if (buyM) buyM.see(cells);
    const tax = String(cells[1] || '').replace(/\D/g, '');
    let r = byTax.get(tax);
    const x = extra.get(tax);
    const pm = permitByName.size ? permitByName.get(halfWidth(cells[3])) : null;
    const of = officeBy.size && inCity(halfWidth(cells[0]), CITIES) ? officeOf(officeBy, cells[0]) : null;
    const sb = sbirBy.size ? sbirBy.get(tax) : null;
    const tg = tpeBy.size && !sb && inCity(halfWidth(cells[0]), [TPE_GRANT.city]) ? tpeBy.get(nameKey(cells[3])) : null;
    if (!r && !x && !pm && !of && !sb && !tg) continue;
    const t = taxFields(cells);
    if (!t) continue;
    if (!r) {
      // 食品、環保那兩份的地址是工廠／工地的 → 用稅籍檔的總公司名稱、地址；分公司、縣市外不收。建照只有起造人名字，也走這條
      const name = halfWidth(cells[3]); const address = halfWidth(cells[0]);
      if (t.branch || !name || BRANCH_NAME.test(name) || !inCity(address, CITIES)) continue;
      r = { taxId: tax, name, address, capital: t.capital, paid: 0, kinds: [] };
      byTax.set(tax, r);
    }
    if (x) { x.kinds.forEach((k) => { if (!r.kinds.includes(k)) r.kinds.push(k); }); r.sites = [...x.sites.values()]; }
    if (pm && !t.branch && !r.permit) { if (!r.kinds.includes(PERMIT.kind)) r.kinds.push(PERMIT.kind); r.permit = pm; permitHit++; }
    // 登記在近 6 年蓋好的商辦：這家自己是起造人（上一行）就不另標；分公司在建 r 那步已經跳過
    if (of && !r.permit) { if (!r.kinds.includes(OFFICE.kind)) r.kinds.push(OFFICE.kind); r.permit = { ym: of.ym, use: '辦公室', cost: 0, stage: '進駐', address: of.address }; officeHit++; }
    if (sb && !r.sbir) { if (!r.kinds.includes(SBIR.kind)) r.kinds.push(SBIR.kind); r.sbir = { ym: sb.ym, amount: sb.amount, title: sb.title, n: sb.n, prog: 'SBIR' }; sbirHit++; }   // 研發補助（版本 433）
    if (tg && !t.branch && !r.sbir) { if (!r.kinds.includes(tg.kind)) r.kinds.push(tg.kind); r.sbir = { ym: tg.ym, amount: tg.amount, title: tg.title, n: tg.n, prog: tg.prog }; tpeHit++; }   // 臺北市獎勵補助（版本 435）
    hit++;
    r.founded = t.founded; r.org = t.org; r.indCode = t.indCode; r.industry = t.industry;
  }
  // 3b. 剛搬進新租辦公室、剛買辦公室／廠辦：一戶 3 家以上（商務中心）、前後沒有遷址的不算；北北桃都收（不受 --cities 限制），分公司本來就沒進來
  if (MOVES) {
    const apply = async (matcher, cacheName, kind, field, valOf, label) => {
      let by; let crowded = 0; let noMove = 0; let cand = 0; let added = 0;
      if (matcher) ({ by, crowded, noMove, cand } = await matcher.result());
      else {
        by = new Map();
        try { Object.entries(JSON.parse(await fs.readFile(path.join(OUT, cacheName), 'utf8')).by || {}).forEach(([k, v]) => by.set(k, v)); } catch (e) { /* 沒有快取 */ }
        by.forEach((m, k) => { if (monthsAgoYm(m.ym, now) > 36) by.delete(k); });
      }
      by.forEach((m, tax) => {
        let r = byTax.get(tax);
        if (!r) {
          const t = m.cells ? taxFields(m.cells) : null; if (!t || t.branch || BRANCH_NAME.test(m.name)) return;
          r = { taxId: tax, name: m.name, address: m.address, capital: t.capital, paid: 0, kinds: [], founded: t.founded, org: t.org, indCode: t.indCode, industry: t.industry };
          byTax.set(tax, r); added += 1;
        }
        if (!r.kinds.includes(kind)) r.kinds.push(kind);
        r[field] = valOf(m);
      });
      // 快取比對結果（統編→年月、金額、坪數、稅籍的那一列），實價登錄抓不到時沿用；裡面都是公開資料
      if (matcher) await fs.writeFile(path.join(OUT, cacheName), `${JSON.stringify({ generatedAt: new Date().toISOString(), by: Object.fromEntries([...by].map(([k, m]) => [k, { ...valOf(m), area: Math.round(m.area), name: m.name, address: m.address, cells: m.cells }])) })}\n`, 'utf8');
      console.log(`  ${label}：同一戶的公司 ${cand.toLocaleString()} 筆，商務中心 ${crowded.toLocaleString()}、前後沒遷址 ${noMove.toLocaleString()}；${kind} ${by.size.toLocaleString()} 家（新加進產業名單 ${added}）`);
    };
    await apply(moveM, 'moves-hit.json', MOVE_KIND, 'moveIn', (m) => ({ ym: m.ym, rent: m.rent, area: m.area }), '租約');
    await apply(buyM, 'buys-hit.json', BUY_KIND, 'buyIn', (m) => ({ ym: m.ym, price: m.price, area: m.area }), '買賣');
    await fs.writeFile(path.join(OUT, 'moves.csv'), movesCsvOf(moves), 'utf8');
  }

  // 4. 首見年月（公司）、場所首見（新廠／新工地）
  const { seen, baseline, newIds } = updateSeen(prevSeen, [...byTax.keys()], ym, prevIndex.baseline);
  byTax.forEach((r, id) => { r.firstYm = seen.get(id); r.isNew = r.firstYm > baseline; });
  console.log(`起算月 ${baseline}；這個月（${ym}）新出現 ${newIds.size.toLocaleString()} 家`);
  const prevSites = RESET ? new Map() : await readSeen(path.join(OUT, 'seen-sites.csv'), (k) => /^[FE]:/.test(k));
  const siteKeys = [...byTax.values()].flatMap((r) => (r.sites || []).map((st) => st.key));
  const sitesSeen = updateSeen(prevSites, siteKeys, ym, prevIndex.siteBaseline);
  byTax.forEach((r) => { r.newSite = r.sites ? newSiteOf(r, sitesSeen.seen, sitesSeen.baseline) : null; });
  console.log(`場所 ${siteKeys.length.toLocaleString()} 處（起算月 ${sitesSeen.baseline}）；這個月新場所 ${sitesSeen.newIds.size.toLocaleString()} 處`);
  console.log(`稅籍檔 ${tn.toLocaleString()} 列（出檔 ${fileDate || '?'}），對到 ${hit.toLocaleString()} 家；建照起造人對到 ${permitHit.toLocaleString()} 家；新商辦門牌 ${officeBy.size.toLocaleString()} 個對到 ${officeHit.toLocaleString()} 家；研發補助對到 ${sbirHit.toLocaleString()} 家；臺北市獎勵補助 ${tpeBy.size.toLocaleString()} 家對到 ${tpeHit.toLocaleString()} 家`);

  // 5. 電話
  let phones = null;
  try {
    const text = await fs.readFile(PHONES, 'utf8');
    phones = new Map();
    text.replace(/^﻿/, '').split(/\r?\n/).slice(1).forEach((line) => { const c = line.split(','); if (c[0] && c[1]) phones.set(c[0].trim(), c[1].trim()); });
  } catch (e) { console.log(`沒有電話表 ${PHONES}（${e.message}），電話先空著`); }

  const list = [...byTax.values()];
  list.forEach((r) => { r.tel = phones ? (phones.get(r.taxId) || '') : ''; });
  list.sort((a, b) => b.firstYm.localeCompare(a.firstYm) || b.capital - a.capital || a.name.localeCompare(b.name, 'zh-Hant'));
  const byDist = {}; const byKind = {};
  list.forEach((r) => { const d = districtOf(r.address); byDist[d] = (byDist[d] || 0) + 1; r.kinds.forEach((k) => { byKind[k] = (byKind[k] || 0) + 1; }); });
  await fs.writeFile(path.join(OUT, 'industry.csv'), `﻿${[HEAD, ...list.map(toRow)].map((r) => r.map(csvCell).join(',')).join('\n')}\n`, 'utf8');
  await fs.writeFile(path.join(OUT, 'seen.csv'), `統編,首見年月\n${[...seen.entries()].sort().map(([k, v]) => `${k},${v}`).join('\n')}\n`, 'utf8');
  await fs.writeFile(path.join(OUT, 'seen-sites.csv'), `場所,首見年月\n${[...sitesSeen.seen.entries()].sort().map(([k, v]) => `${csvCell(k)},${v}`).join('\n')}\n`, 'utf8');
  const index = {
    generatedAt: new Date().toISOString(), source: [...[...KINDS.map((k) => k.id), FOOD.id, ENV.id, PERMIT.id, SBIR.id, TPE_GRANT.id].map((id) => `https://data.gov.tw/dataset/${id}`), OFFICE.tpePage],
    kinds: [...KINDS.map((k) => k.kind), FOOD.kind, ENV.factory, ENV.site, PERMIT.kind, OFFICE.kind, SBIR.kind, TPE_GRANT.kinds.startup, MOVE_KIND, BUY_KIND], cities: CITIES, permitTotal: list.filter((r) => r.permit && r.permit.stage !== '進駐').length, officeTotal: list.filter((r) => r.permit && r.permit.stage === '進駐').length, moveInTotal: list.filter((r) => r.moveIn).length, buyInTotal: list.filter((r) => r.buyIn).length, sbirTotal: list.filter((r) => r.sbir && r.sbir.prog === 'SBIR').length, tpeGrantTotal: list.filter((r) => r.sbir && r.sbir.prog !== 'SBIR').length,
    baseline, siteBaseline: sitesSeen.baseline, newSiteTotal: list.filter((r) => r.newSite).length, dataYm: ym, taxFileDate: fileDate, total: list.length, newTotal: list.filter((r) => r.isNew).length, newThisMonth: list.filter((r) => r.isNew && r.firstYm === ym).length,
    withPhone: list.filter((r) => r.tel).length, byKind, byDist: Object.fromEntries(Object.entries(byDist).sort((a, b) => b[1] - a[1])),
    files: [{ path: 'industry.csv', rows: list.length }],
  };
  if (envCachedFrom) index.envCachedFrom = envCachedFrom;
  else await fs.writeFile(path.join(OUT, 'env-cache.json'), `${JSON.stringify(envCacheOf(byTax, index.generatedAt))}\n`, 'utf8');
  index.tpeNewsTotal = tpeNewsSeen.size; index.tpeNewsAdded = tpeNewsAdded;
  if (tpeNewsCachedFrom) index.tpeNewsCachedFrom = tpeNewsCachedFrom;
  else if (tpeNewsSeen.size) await fs.writeFile(path.join(OUT, 'tpe-news-cache.json'), `${JSON.stringify(tpeNewsCacheOf(tpeNewsSeen, index.generatedAt))}\n`, 'utf8');
  if (sbirCachedFrom) index.sbirCachedFrom = sbirCachedFrom;
  else await fs.writeFile(path.join(OUT, 'sbir-cache.json'), `${JSON.stringify(sbirCacheOf(sbirBy, index.generatedAt))}\n`, 'utf8');
  await fs.writeFile(path.join(OUT, 'index.json'), `${JSON.stringify(index, null, 1)}\n`, 'utf8');
  console.log(`\n留 ${list.length.toLocaleString()} 家（${Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join('、')}；剛出現 ${index.newTotal}；有電話 ${index.withPhone}）→ ${OUT}`);
}

if (process.argv[1] && /fetch-industry\.mjs$/.test(process.argv[1])) {
  main().catch((err) => { console.error(err); process.exit(1); });
}

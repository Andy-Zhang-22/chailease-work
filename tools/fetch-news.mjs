/**
 * 每天的生意新聞（版本 647）→ leads/news/index.json，網站「新聞」分頁讀。
 *
 * 使用者 2026/12/25：「另外我想要系統裡也可以提供當天跟我生意有關的新聞或資訊欄」，位置「可以新增在這後面」（分頁列名單池後面）。
 * 探路（分支 claude/probe-news，不合併）在 Actions 上試過：Google 新聞 RSS 的關鍵字搜尋、中央社財經、工商時報政策、經濟日報、
 * 自由財經、中央銀行新聞稿都回 200；經濟部新聞 RSS 回 403（不用）。
 *
 * 做法：七個跟他生意有關的主題，各用 Google 新聞 RSS 搜近兩天（when:2d）；另外抓中央社財經、工商時報政策、自由財經、
 * 經濟日報、中央銀行新聞稿當「名單比對池」（網站拿標題比對他名單上的公司名，比對在他自己的裝置上做，名單不出裝置）。
 * 每則只存標題、媒體、時間、原文連結、主題、一句「可以怎麼用在電話裡」（照關鍵字的固定說法，不花 API）。不轉貼內文。
 *
 * 用法：node tools/fetch-news.mjs [--out leads] [--dry]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const HOUR = 3600000;
export const KEEP_HOURS = 48;       // 只留兩天內的
export const PER_TOPIC = 6;         // 每個主題最多幾則
export const POOL_MAX = 400;        // 比對池最多幾則

const gnews = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;

/* ---------------- 主題與「可以怎麼用」（純資料，tests/news.test.js 測） ---------------- */

export const TOPICS = [
  { key: 'rate', kw: /央行|升息|降息|利率|放款|授信|銀行.{0,6}(緊|鬆|額度|借)|信用管制|逾放/,  name: '利率與銀行', q: '(央行 OR 升息 OR 降息 OR 銀行 放款 OR 授信 OR 信用管制) when:2d',
    hint: '銀行鬆緊會直接影響老闆借不借得到錢：開場可以問「最近銀行那邊額度有沒有變？」' },
  { key: 'sme', kw: /中小企業|中小微|信保|週轉金|紓困貸款|融資/,  name: '中小企業融資', q: '(中小企業 OR 中小微企業) (貸款 OR 融資 OR 資金 OR 銀行 OR 信保) when:3d',
    hint: '中小企業借錢的話題，可以接「銀行那邊最近好借嗎？我們可以補銀行做不到的那一塊」。' },
  { key: 'build', kw: /營造|公共工程|工程款|統包|缺工|建案|捷運|輕軌|標案|決標/,  name: '營造與公共工程', q: '(營造業 OR 公共工程 OR 工程款 OR 統包 OR 缺工 工程) when:2d',
    hint: '工程要墊料、墊工、等估驗款，打營造、裝潢、機電名單時可以用這則開場。' },
  { key: 'trade', kw: /外銷訂單|出口|進口|匯率|新台幣|關稅|轉單|貿易/,  name: '進出口與匯率', q: '(外銷訂單 OR 出口 年增 OR 新台幣 匯率 OR 關稅 台灣 廠商) when:2d',
    hint: '接單變多或匯率在動，貿易商的備貨與應收帳款會拉長；做外幣（撥 OBU）也能從這裡切入。' },
  { key: 'ai', kw: /AI|伺服器|半導體|晶片|散熱|機櫃|供應鏈|擴產/,  name: 'AI 與電子供應鏈', q: '(AI伺服器 OR 伺服器 供應鏈 OR 半導體 擴產 OR 散熱 機櫃 訂單) when:2d',
    hint: 'AI 供應鏈在擴產，二、三線協力廠要買設備、備料，打 AI 硬體名單時用得上。' },
  { key: 'local', kw: /廠房|工業區|產業園區|招商|設廠|新廠|航空城|科學園區/,  name: '北北桃產業動態', q: '(新北 OR 桃園 OR 台北) (廠房 OR 工業區 OR 產業園區 OR 招商 OR 投資 設廠) when:3d',
    must: /新北|桃園|臺北|台北|北市|新莊|五股|泰山|林口|三重|蘆洲|板橋|土城|樹林|鶯歌|三峽|汐止|淡水|八里|中和|永和|新店|龜山|中壢|蘆竹|大園|觀音|楊梅|平鎮|八德|大溪|航空城|內湖|南港|北投/,
    hint: '北北桃有新廠區、新招商，進駐的公司要裝修、買設備，留意名單池裡剛買／剛租廠房的。' },
  { key: 'gov', kw: /補助|SBIR|紓困|最低工資|基本工資|經濟部.{0,6}(推|新制|方案)/,  name: '補助與政策', q: '(經濟部 補助 企業 OR SBIR OR 紓困 貸款 OR 企業 補助 申請 OR 最低工資) when:3d',
    hint: '補助多半是先做後撥、政策改變常讓公司先墊錢，拿到補助或受影響的公司常要過渡資金。' },
];

/** 標題裡有這些詞，就換成更貼的那一句（由上往下，第一個對到的算） */
export const HINT_RULES = [
  { re: /升息|緊縮|收緊|限貸|信用管制|放款.{0,4}(減|縮|降)|抽銀根/, hint: '銀行在收緊：問老闆「續約或增貸有沒有被砍？」被銀行卡住的正是我們的客人。' },
  { re: /逾放|呆帳|違約|不良放款/, hint: '銀行逾放升高時，常先收緊中小企業的額度：問老闆「銀行最近有沒有要你補擔保或降額度？」' },
  { re: /新承做.{0,6}利率|放款.{0,4}利率/, hint: '這是銀行的利率行情：被嫌利率時別硬比，改講額度、撥款速度和動用彈性。' },
  { re: /降息|寬鬆|放款.{0,4}(增|成長|創高)/, hint: '銀行比較鬆的時候別比利率，主打速度、彈性、銀行做不到的動用方式。' },
  { re: /工程款|估驗|欠款|追討|倒閉|跳票/, hint: '工程款慢、被欠款，下游包商最缺週轉：打營造與裝潢名單時可以問「工程款都有準時撥嗎？」' },
  { re: /缺工|工資|最低工資|基本工資|加薪|年終/, hint: '人事成本往上，年初與發年終前要多準備現金，可以問「年後薪資和貨款都排好了嗎？」' },
  { re: /外銷訂單|出口.{0,6}(增|成長|創|旺)|接單/, hint: '接單變多＝要先備料、應收帳款拉長，問貿易與製造業「訂單多了，週轉跟得上嗎？」' },
  { re: /擴產|擴廠|新廠|設廠|動土|上樑|買地|購地/, hint: '擴產、蓋新廠要買設備、付工程款，協力廠與承包商的資金需求都會跟著來。' },
  { re: /匯率|新台幣|升值|貶值/, hint: '匯率在動：收付美金的公司可以談外幣週轉（撥到 OBU），也可以問他們怎麼避險。' },
  { re: /關稅|轉單|移轉產能|供應鏈.{0,4}(移|轉)/, hint: '關稅與轉單會讓廠商提前出貨或另設產線，短期資金需求跟著變大。' },
  { re: /標案|決標|得標|預算|前瞻|統包/, hint: '公共工程預算與標案變多，得標廠商要墊料墊工，正是週轉金的時機。' },
  { re: /補助|SBIR|獎勵|紓困/, hint: '補助先做後撥、拿到補助的公司常要過渡資金；也可以問老闆有沒有在申請。' },
  { re: /信保|中小企業.{0,6}(貸|融資|借)/, hint: '中小企業借錢的話題，可以接「銀行那邊最近好借嗎？我們可以補銀行做不到的那一塊」。' },
];

/** 跟生意無關、只會吵的（個股漲跌、ETF、房市個人房貸、娛樂） */
export const NOISE_RE = /房市|房價|都更|人民網|人民网|陸股|A股|港股|聯交所|韓國|韓元|\.(SH|SZ|HK)\)|房貸|預售屋|新青安|家電|汰舊換新|現領|發錢|消費券|\d{4}-\d{2}-\d{2} \d{2}:\d{2}|ETF|漲停|跌停|目標價|法說|股價|台股.{0,4}(收|盤|漲|跌)|美股|加權指數|00\d{3,4}|首購|房貸族|買房|彩券|統一發票|明星|演唱會|星座|股東會紀念品/;

/** 這些來源多半是部落格、對岸或股票平台，不列 */
export const NOISE_SRC_RE = /vocus|CMoney|TradingView|人民|新華|香港電台|AASTOCKS|BigGo|翻爆|MoneyDJ理財網.*股/;

/** 比對池：整份財經新聞（不分主題），網站拿標題比對名單上的公司名 */
export const POOL_FEEDS = [
  { name: '中央社', url: 'https://feeds.feedburner.com/rsscna/finance' },
  { name: '工商時報', url: 'https://www.ctee.com.tw/rss_web/livenews/policy' },
  { name: '經濟日報', url: 'https://money.udn.com/rssfeed/news/1001/5591?ch=money' },
  { name: '自由財經', url: 'https://news.ltn.com.tw/rss/business.xml' },
];
export const CBC_FEED = 'https://www.cbc.gov.tw/tw/rss-302-1.xml';   // 中央銀行新聞稿（一份 500 則，只取兩天內）

/* ---------------- 解析（純函式） ---------------- */

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => (ENT[n.toLowerCase()] ?? m))
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const tag = (block, name) => { const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]) : ''; };

/** 標題尾巴的「｜財經｜某媒體」「- 頭條新聞 - 新聞」「-財經焦點情報站」這類欄目字拿掉（最多拿三段，標題本身留至少 8 個字） */
export function cleanTitle(t) {
  let s = String(t || '').trim();
  for (let i = 0; i < 3; i += 1) {
    const m = s.match(/^(.{8,}?)\s*(?:[|｜]|\s-\s?|-(?=[^-\s]{2,12}$))\s*[^|｜]{1,16}$/);
    if (!m) break;
    s = m[1].trim();
  }
  return s;
}

/** RSS 文字 → [{ title, src, url, at }]。Google 新聞的標題結尾「 - 媒體」拆成 src */
export function parseRss(xml, fallbackSrc = '') {
  const out = [];
  for (const m of String(xml || '').matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const b = m[0];
    let title = tag(b, 'title').replace(/^中文版-最新消息-新聞稿-/, '');
    let src = tag(b, 'source') || fallbackSrc;
    const dash = title.match(/^(.*\S)\s+-\s+([^-]{1,30})$/);
    if (dash && (!src || dash[2].trim() === src || fallbackSrc === '')) { title = dash[1]; src = src || dash[2].trim(); }
    title = cleanTitle(title);
    const url = tag(b, 'link');
    const at = Date.parse(tag(b, 'pubDate') || tag(b, 'dc:date') || '') || 0;
    if (title && /^https:\/\//.test(url)) out.push({ title, src: src || fallbackSrc, url, at });
  }
  return out;
}

/** 這則用哪一句：標題對到 HINT_RULES 的才給（跟主題那句一樣就不重複給）；沒對到回空字串，畫面只在主題底下寫一次主題的那句 */
export function hintOf(title, topic) {
  for (const r of HINT_RULES) if (r.re.test(title)) return topic && r.hint === topic.hint ? '' : r.hint;
  return '';
}

/** 標題正規化（比重複用）：去標點與空白 */
export const normTitle = (t) => String(t || '').replace(/[\s「」『』【】《》〈〉（）()、，,。．.！!？?：:；;｜|"'‘’“”…·\-—]/g, '').slice(0, 40);

/** 兩則標題的二字組重疊（0～1），同一件事不同媒體寫的會很高 */
const grams = (t) => { const n = normTitle(t); const g = new Set(); for (let i = 0; i < n.length - 1; i += 1) g.add(n.slice(i, i + 2)); return g; };
export function similar(a, b) {
  const A = grams(a); const B = grams(b);
  if (!A.size || !B.size) return 0;
  let k = 0; for (const x of A) if (B.has(x)) k += 1;
  return k / Math.min(A.size, B.size);
}
export const SAME_STORY = 0.5;

/**
 * 各主題挑最新的 PER_TOPIC 則：兩天內、不是雜訊、跨主題不重複（先排的主題先拿）。
 * raw＝{ 主題 key: [{ title, src, url, at }] }（Google 新聞搜到的）；pool＝各家財經 RSS，標題對到主題關鍵字 kw 的補在後面
 * （Google 新聞偶爾會擋 Actions，擋到時主題靠這份補）；prev＝上一次的檔案，某個主題這次一則都沒有就沿用兩天內的舊的。
 */
export function pickTopics(raw, now, { perTopic = PER_TOPIC, keepHours = KEEP_HOURS, pool = [], prev = null } = {}) {
  const seen = new Set();
  const seenTitles = new Set();
  const topics = [];
  const ok = (t) => (x) => x.at && now - x.at <= keepHours * HOUR && x.at <= now + HOUR && !NOISE_RE.test(x.title) && !NOISE_SRC_RE.test(x.src || '') && (!t.must || t.must.test(x.title));
  for (const t of TOPICS) {
    const fromSearch = (raw[t.key] || []).filter(ok(t)).sort((a, b) => b.at - a.at);
    const fromPool = (t.kw ? pool.filter((x) => t.kw.test(x.title)) : []).filter(ok(t)).sort((a, b) => b.at - a.at);
    let items = [...fromSearch, ...fromPool];
    if (!items.length && prev && Array.isArray(prev.topics)) {
      const old = prev.topics.find((y) => y.key === t.key);
      items = ((old && old.items) || []).filter(ok(t));
    }
    const got = [];
    for (const x of items) {
      const k = normTitle(x.title);
      if (!k || seen.has(k) || [...seenTitles].some((y) => similar(y, x.title) >= SAME_STORY)) continue;   // 同一件事只留最新那則
      seen.add(k); seenTitles.add(x.title);
      got.push({ title: x.title, src: x.src, url: x.url, at: x.at, hint: hintOf(x.title, t) });
      if (got.length >= perTopic) break;
    }
    topics.push({ key: t.key, name: t.name, hint: t.hint, items: got });
  }
  return topics;
}

/** 比對池：兩天內、不重複、新的在前，最多 POOL_MAX 則（主題裡的也放進來，網站一起比對） */
export function buildPool(lists, now, { keepHours = KEEP_HOURS, max = POOL_MAX } = {}) {
  const seen = new Set();
  const out = [];
  for (const x of lists.flat().filter((y) => y.at && now - y.at <= keepHours * HOUR).sort((a, b) => b.at - a.at)) {
    const k = normTitle(x.title);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push({ title: x.title, src: x.src, url: x.url, at: x.at });
    if (out.length >= max) break;
  }
  return out;
}

/* ---------------- 抓 ---------------- */

async function get(url) {
  let last = '';
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/xml, text/xml, */*' }, signal: AbortSignal.timeout(25000) });
      if (r.ok) return await r.text();
      last = `HTTP ${r.status}`;
      if (r.status < 500 && r.status !== 429) throw new Error(last);
    } catch (e) { last = e.message; if (i === 2 || /^HTTP 4(?!29)/.test(last)) throw e; }
    await new Promise((res) => setTimeout(res, (/429/.test(last) ? 15000 : 3000) * (i + 1)));
  }
  throw new Error(`抓不到（${last}）`);
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
  const OUT = opt('out', 'leads');
  const DRY = args.includes('--dry');
  const FILE = path.join(OUT, 'news', 'index.json');
  const now = Date.now();
  const raw = {}; const fails = [];
  for (const t of TOPICS) {
    if (t !== TOPICS[0]) await new Promise((res) => setTimeout(res, 2500));   // Google 新聞連續問會被擋：一個主題隔 2.5 秒
    try { raw[t.key] = parseRss(await get(gnews(t.q))); } catch (e) { raw[t.key] = []; fails.push(`${t.name}：${e.message}`); }
    console.log(`主題 ${t.name}：${raw[t.key].length} 則`);
  }
  const poolLists = [];
  for (const f of POOL_FEEDS) {
    try { const l = parseRss(await get(f.url), f.name).map((x) => ({ ...x, src: f.name })); poolLists.push(l); console.log(`${f.name}：${l.length} 則`); } catch (e) { fails.push(`${f.name}：${e.message}`); }
  }
  let cbc = [];
  try { cbc = parseRss(await get(CBC_FEED), '中央銀行').map((x) => ({ ...x, src: '中央銀行' })).filter((x) => now - x.at <= KEEP_HOURS * HOUR); console.log(`中央銀行：兩天內 ${cbc.length} 則`); } catch (e) { fails.push(`中央銀行：${e.message}`); }

  let prev = null;
  try { prev = JSON.parse(await fs.readFile(FILE, 'utf8')); } catch (e) { prev = null; }
  const poolAll = buildPool(poolLists, now);
  const topics = pickTopics(raw, now, { pool: poolAll, prev });
  // 央行自己的新聞稿放在「利率與銀行」最前面（最多 2 則）
  const rate = topics.find((t) => t.key === 'rate');
  if (rate && cbc.length) {
    const have = new Set(rate.items.map((x) => normTitle(x.title)));
    const add = cbc.filter((x) => !have.has(normTitle(x.title)) && !/定期存單|標售|人事/.test(x.title)).slice(0, 2)
      .map((x) => ({ ...x, hint: hintOf(x.title, TOPICS[0]) }));
    rate.items = [...add, ...rate.items].slice(0, PER_TOPIC + 2);
  }
  const pool = buildPool([...poolLists, ...Object.values(raw), cbc], now);
  const total = topics.reduce((s, t) => s + t.items.length, 0);
  console.log(`挑出 ${total} 則（${topics.map((t) => `${t.name} ${t.items.length}`).join('、')}）；比對池 ${pool.length} 則${fails.length ? `；失敗：${fails.join('；')}` : ''}`);
  if (!total) { console.log('一則都沒挑到，不覆蓋舊檔'); process.exitCode = fails.length ? 1 : 0; return; }
  const doc = { generatedAt: new Date(now).toISOString(), topics, pool, fails };
  if (DRY) return;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `${JSON.stringify(doc)}\n`);
  console.log(`寫進 ${FILE}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}

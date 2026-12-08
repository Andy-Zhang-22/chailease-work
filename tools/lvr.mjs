/**
 * 剛買廠房：內政部實價登錄（不動產買賣）× 工廠登記地址（版本見 README「剛買廠房」）。
 *
 * 使用者：「公司跟銀行近期有借款的話，可以從哪邊看到線索」「不是指設備」→「工廠登記證的廠房去看呢」
 *   →「我的想法是這樣透過政府實價登陸的系統跟工廠登記的公開資料去交叉比對」→ 試算後「找近三年的」。
 * 想法：買廠房多半跟銀行辦房貸、剛付完頭期款，現金比較緊，是週轉金的時機。
 *
 * 來源（2026/12/05 在 Actions 上探路確認，雲端開發環境連不到）：
 *   https://plvr.land.moi.gov.tw/DownloadSeason?season=115S3&type=zip&fileName=lvr_landcsv.zip（一季一個 zip，約 15 MB）
 *   裡面 a_lvr_land_a.csv＝臺北市買賣、f_lvr_land_a.csv＝新北市買賣；第一列中文表頭、第二列英文表頭。
 *   欄位：鄉鎮市區,交易標的,土地位置建物門牌,…,交易年月日,交易筆棟數,…,建物型態,主要用途,…,總價元,…,備註,…
 *   沒有買方名稱，門牌到樓層（實價登錄 2.0 起完整揭露）。只賣土地的只有地號，對不到門牌。
 * 比對：交易的主要用途是工業、或建物型態是工廠／廠辦，門牌（到號、之幾）＋樓層跟工廠登記地址完全一樣，
 *   而且工廠是成交後 0～36 個月內才登記的（買了才搬進去登記，很可能買方就是這家）。
 *   雙北的廠房多半是廠辦大樓，只比到號會對到同棟別層（試算時一半以上），所以一定要比樓層。
 *   試算（12 季、雙北 23.7 萬筆，工業用 3,486 筆）：對最近 12 個月登記的 824 家工廠，同一戶的約 80 筆。
 */

const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 二十三 → 23；本來就是數字的照回 */
export function cnNum(s) {
  if (/^\d+$/.test(s)) return +s;
  if (/^[0-9〇零一二三四五六七八九]{2,}$/.test(s)) return +[...s].map((c) => (c in CN ? CN[c] : c)).join('');   // 一０七、二〇一 這種逐位寫的
  let n = 0; let cur = 0;
  for (const c of s) { if (c === '十') { n += (cur || 1) * 10; cur = 0; } else if (c === '百') { n += (cur || 1) * 100; cur = 0; } else if (c in CN) cur = CN[c]; }
  return n + cur;
}
const half = (s) => String(s || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '').replace(/台/g, '臺').replace(/（/g, '(').replace(/）/g, ')');
const DIGIT = '0-9〇零一二三四五六七八九十百';

/** 地址 → { dist, key }；key＝區｜路街巷弄｜號（含之幾），不含里、鄰、樓層。拆不出回 null */
export function addrKey(a) {
  let s = half(a).replace(/\(.*?\)/g, '').replace(/^(新北市|臺北市)/, '');
  const dm = s.match(/^(.{1,3}?區)/); if (!dm) return null;
  const dist = dm[1]; s = s.slice(dist.length);
  s = s.replace(/^[^路街道巷]{1,4}里(?![路街])/, '').replace(/^\d+鄰/, '');
  s = s.replace(new RegExp(`([${DIGIT}]+)(段|巷|弄|號)`, 'g'), (m, n, u) => `${cnNum(n)}${u}`);
  s = s.replace(new RegExp(`之([${DIGIT}]+)號`), (m, n) => `之${cnNum(n)}號`);
  const m = s.match(/^(.*?)(\d+)(?:之(\d+))?號(?:之([0-9]+|[一二三四五六七八九十]+))?/);
  if (!m) return null;
  const street = m[1].replace(/\d+鄰/, '').replace(/^[^路街道]{1,6}工業區/, '');
  if (!street) return null;
  const sub = m[3] || (m[4] ? String(cnNum(m[4])) : '');
  return { dist, key: `${dist}|${street}|${m[2]}${sub ? `-${sub}` : ''}` };
}

/** 地址裡「號」後面的樓層 → Set('8-2', 'F8')（'8-2'＝8 樓之 2，'F8'＝8 樓不管之幾）；沒寫樓層回空 Set */
export function floorsOf(a) {
  const t = half(a); const at = t.indexOf('號');
  const after = at >= 0 ? t.slice(at + 1).replace(/^之[0-9一二三四五六七八九十]+/, '') : '';
  const out = new Set();
  const re = new RegExp(`(地下)?([${DIGIT}]+)[樓層](?:之([${DIGIT}]+))?`, 'g'); let m;
  while ((m = re.exec(after))) { const n = `${m[1] ? 'B' : ''}${cnNum(m[2])}`; out.add(`F${n}`); if (m[3]) out.add(`${n}-${cnNum(m[3])}`); else out.add(n); }
  return out;
}

/** 同一戶：樓層＋之幾都一樣；交易沒寫樓層（整棟透天）時，工廠也沒寫或寫 1 樓才算 */
export function sameUnit(dealAddr, factoryAddr) {
  const d = floorsOf(dealAddr); const f = floorsOf(factoryAddr);
  if (!d.size) return !f.size || f.has('F1');
  return [...d].some((x) => !x.startsWith('F') && f.has(x));
}

/** 實價登錄這一筆是不是廠房／廠辦 */
export const isFactoryDeal = (d) => /工廠|廠辦/.test(d.type || '') || /工業|廠房|工廠/.test(d.use || '');
/** 交易年月日 1150422 → '202604' */
export const dealYm = (s) => { const t = String(s || '').replace(/\D/g, ''); return t.length >= 6 ? `${+t.slice(0, t.length - 4) + 1911}${t.slice(-4, -2)}` : ''; };
const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(4, 6) - +a.slice(4, 6));

/** 最近幾季的季別（115S3 這樣）：從今天往回推，最新那季可能還沒發布，抓不到就跳過 */
export function recentSeasons(n, now = new Date()) {
  let y = now.getFullYear() - 1911; let q = Math.floor(now.getMonth() / 3) + 1;
  const out = [];
  for (let i = 0; i < n; i++) { out.push(`${y}S${q}`); q -= 1; if (!q) { q = 4; y -= 1; } }
  return out;
}

/* ---------------- 季檔＋每 10 天的當期檔（版本 521） ---------------- */
// 使用者 2026/12/08 問「實價登錄名單是多久更新一次」「每天嗎」→ 只抓季檔時最新只到上一季（12 月時只到 9 月底的申報），
// 改抓每 10 天的當期檔「好啊」「你試試」。2026/12/08 在 Actions 上探路確認：
//   季檔 DownloadSeason?season=115S3 ＝那一季（7/1～9/21）每 10 天發布的合起來；之後的發布在季檔出來前只有：
//   DownloadHistory?type=history&fileName=YYYYMMDD（每月 1、11、21 日發布的，最新那一期要等下一期發布後才有，之前回 441 bytes 的「系統訊息」頁）
//   Download?type=zip&fileName=lvr_landcsv.zip（最新那一期）。格式跟季檔一樣（a／f／h_lvr_land_a／c.csv，有「編號」欄）。
//   跟 115S3 的編號重複 0 筆；租賃檔是發布前 1～2 個旬的起租日（12/01 那期是 10/11～10/20 起租），買賣多半是前 1～3 個月成交。
export const LVR_SEASON = (season) => `https://plvr.land.moi.gov.tw/DownloadSeason?season=${season}&type=zip&fileName=lvr_landcsv.zip`;
export const LVR_RELEASE = (ymd) => `https://plvr.land.moi.gov.tw/DownloadHistory?type=history&fileName=${ymd}`;
export const LVR_LATEST = 'https://plvr.land.moi.gov.tw/Download?type=zip&fileName=lvr_landcsv.zip';

/** 季別（115S3）的下一季第一天之後、到 now 為止的每 10 天發布日（YYYYMMDD，西元） */
export function releasesAfter(season, now = new Date()) {
  const m = /^(\d+)S([1-4])$/.exec(season || '');
  if (!m) return [];
  let y = Number(m[1]) + 1911; let mo = Number(m[2]) * 3 + 1;   // 下一季第一個月
  if (mo > 12) { mo = 1; y += 1; }
  const out = [];
  const end = Number(`${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`);
  for (;;) {
    for (const d of [1, 11, 21]) {
      const ymd = `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}`;
      if (Number(ymd) > end) return out;
      out.push(ymd);
    }
    mo += 1; if (mo > 12) { mo = 1; y += 1; }
  }
}

/** 是不是 zip（抓不到時網站回 200 的 HTML「系統訊息」頁） */
const isZip = (buf) => buf && buf.length > 1000 && buf[0] === 0x50 && buf[1] === 0x4b;

/**
 * 最近 n 季的季檔，加上最新那季之後還沒進季檔的每 10 天發布檔 → [{ label, buf, season }]（season：是季檔就是季別）。
 * 每個抓不到的印一行跳過；全部抓不到回 []。同一筆交易可能同時在當期檔與日後的季檔，用 freshRows 以「編號」去重。
 */
export async function fetchLvrZips({ seasons = 13, now = new Date(), ua = 'Mozilla/5.0', log = console.log, get = fetch } = {}) {
  const out = [];
  const grab = async (label, url) => {
    try {
      const res = await get(url, { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(300000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok || !isZip(buf)) { log(`實價登錄 ${label}：HTTP ${res.status}（${buf.length} bytes），還沒發布，跳過`); return null; }
      return buf;
    } catch (e) { log(`實價登錄 ${label}：${e.message}，跳過`); return null; }
  };
  let newest = '';
  for (const s of recentSeasons(seasons, now)) {
    const buf = await grab(s, LVR_SEASON(s));
    if (buf) { out.push({ label: s, buf, season: s }); if (!newest) newest = s; }
  }
  if (!newest) return out;
  for (const ymd of releasesAfter(newest, now)) {
    const buf = await grab(`${ymd} 那期`, LVR_RELEASE(ymd));
    if (buf) out.push({ label: `${ymd} 那期`, buf, season: '' });
  }
  const latest = await grab('最新一期', LVR_LATEST);
  if (latest) out.push({ label: '最新一期', buf: latest, season: '' });
  return out;
}

/** 表格只留沒看過的「編號」（第一列中文表頭、第二列英文表頭照留）；seen 會被加進去。沒有編號欄的照原樣回 */
export function freshRows(table, seen) {
  const h = (table[0] || []).map((x) => String(x).trim());
  const i = h.indexOf('編號');
  if (i < 0) return table;
  return table.filter((r, k) => {
    if (k < 2) return true;
    const id = String(r[i] || '').trim();
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id); return true;
  });
}

/** 實價登錄買賣 CSV 的表格 → 交易（只留廠房／廠辦） */
export function dealsOf(table, city) {
  const h = (table[0] || []).map((x) => String(x).trim());
  const g = (r, n) => String(r[h.indexOf(n)] || '').trim();
  for (const need of ['土地位置建物門牌', '交易年月日', '建物型態', '主要用途', '總價元']) if (!h.includes(need)) throw new Error(`實價登錄表頭少了「${need}」，格式變了`);
  const out = [];
  table.slice(1).forEach((r) => {
    if (r.length < 10 || /^[A-Za-z]/.test(String(r[0] || ''))) return;   // 第二列是英文表頭
    const d = { loc: g(r, '土地位置建物門牌'), date: g(r, '交易年月日'), type: g(r, '建物型態'), use: g(r, '主要用途'), price: Number(g(r, '總價元')) || 0, note: g(r, '備註') };
    if (!isFactoryDeal(d)) return;
    d.addr = `${city}${d.loc.replace(/^(新北市|臺北市|台北市)/, '')}`;
    d.ym = dealYm(d.date);
    out.push(d);
  });
  return out;
}

/**
 * 交易 × 工廠 → Map(統編 → { ym, price, type, facAddr })：同一戶、工廠在成交後 0～maxGap 個月內登記。
 * factories：[{ taxId, address, ym: '202604' }]（fetch-factory 的 normalize 結果）；一家對到好幾筆時留最近成交的那筆。
 */
export function matchBought(deals, factories, { maxGap = 36 } = {}) {
  const byKey = new Map();
  factories.forEach((f) => { const k = addrKey(f.address); if (!k) return; if (!byKey.has(k.key)) byKey.set(k.key, []); byKey.get(k.key).push(f); });
  const out = new Map();
  deals.forEach((d) => {
    const k = addrKey(d.addr); if (!k || !d.ym) return;
    (byKey.get(k.key) || []).forEach((f) => {
      if (!f.ym || !sameUnit(d.addr, f.address)) return;
      const gap = monthsBetween(d.ym, f.ym);
      if (gap < 0 || gap > maxGap) return;
      const have = out.get(f.taxId);
      if (!have || d.ym > have.ym) out.set(f.taxId, { ym: d.ym, price: d.price, type: d.type, facAddr: f.address });
    });
  });
  return out;
}

/*
 * 剛租廠房（版本 490；使用者 12/06 試算後選「做 4＋2＋1 的工廠段」）：實價登錄的「租賃」檔（x_lvr_land_c.csv）也有門牌到樓層，
 * 廠房／廠辦的租約跟工廠登記比到同一戶、工廠在起租後 0～12 個月內才登記的，很可能就是這家租的（試算：雙北一季多約 20 家）。
 * 租賃檔欄位：…,土地位置建物門牌,…,租賃年月日,…,建物型態,主要用途,…,總額元（月租）,…；沒有承租人名稱。
 * 只有經仲介或包租代管的租約才要申報，自己找房東簽的不在裡面，所以會漏很多，對到的才算數。
 */
export function rentalsOf(table, city) {
  const h = (table[0] || []).map((x) => String(x).trim());
  const g = (r, n) => String(r[h.indexOf(n)] || '').trim();
  for (const need of ['土地位置建物門牌', '租賃年月日', '建物型態', '主要用途', '總額元']) if (!h.includes(need)) throw new Error(`實價登錄租賃表頭少了「${need}」，格式變了`);
  const out = [];
  table.slice(1).forEach((r) => {
    if (r.length < 10 || /^[A-Za-z]/.test(String(r[0] || ''))) return;   // 第二列是英文表頭
    const d = { loc: g(r, '土地位置建物門牌'), date: g(r, '租賃年月日'), type: g(r, '建物型態'), use: g(r, '主要用途'), price: Number(g(r, '總額元')) || 0 };
    if (!isFactoryDeal(d)) return;
    d.addr = `${city}${d.loc.replace(/^(新北市|臺北市|台北市)/, '')}`;
    d.ym = dealYm(d.date);
    out.push(d);
  });
  return out;
}

/**
 * 新設工廠：經濟部「生產中工廠清冊」→ 新北市、臺北市，最近幾個月登記的工廠 → leads/factory/。
 *
 * 使用者：「還有什麼能讓我做的嗎」→ 選「新設立或變更的工廠」（剛登記工廠＝在擴廠、買設備，接動產擔保那條線）。
 *
 * 來源（2026/10 用 Actions 探路確認）：data.gov.tw 資料集 6569「登記工廠名錄」，每月更新。
 *   詮釋資料 https://data.gov.tw/api/v2/rest/dataset/6569 → 下載網址 https://www.ida.gov.tw/opendata/02/SDD6569.csv
 *   那個 CSV 只是索引（序號,年份,名稱,檔案格式,下載連結），真正的檔是索引裡的 zip：
 *   https://serv.gcis.nat.gov.tw/RDownLoad/Data/statistical/生產中工廠清冊.zip（裡面一個 11508.csv，UTF-8，約 10 萬列、28 MB）。
 *   欄位：工廠名稱,工廠登記編號,工廠設立許可案號,工廠地址,工廠市鎮鄉村里,工廠負責人姓名,統一編號,工廠組織型態,
 *         工廠設立核准日期,工廠登記核准日期,工廠登記狀態,產業類別,主要產品（日期是民國 1150818 這樣）。
 *   探路時：新北市 18,621 家、臺北市 863 家，統編都有；新北市每月 60～90 家新登記。
 *
 * 沒有電話：拿統編對貿易署的出進口廠商電話表（leads/trade/phones.csv）填；資本額、公司成立日留給 fill-founded.mjs 查商工登記。
 * 同一家公司好幾個廠：只留最近登記的那一個，另外記「工廠數」。
 * 寫 factory.csv（統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態,租廠年月,租廠月租,租廠型態）與 index.json。
 * 剛租廠房（版本 490）：同一批季檔裡的租賃檔（x_lvr_land_c.csv），起租 36 個月內（版本 502 從 18 個月拉長，使用者 12/06「統一都是近三年」）、工廠在起租後 12 個月內登記的，記上起租年月、月租、建物型態。
 *
 * 剛買廠房（tools/lvr.mjs）：實價登錄最近 13 季（約三年）的廠房／廠辦買賣，跟縣市內「全部」生產中工廠的地址比到同一戶，
 * 工廠在成交後 0～36 個月內登記的，記上買廠年月、總價、建物型態；不在最近 12 個月名單裡的也加進來（卡片才看得到）。
 * 實價登錄抓不到時沿用上一版的買廠資料。
 * 清冊從 Actions 下載被擋（2026/12/05 起 403）：改用 registry.csv（上次抓到、或使用者下載給 Claude 的清冊裡縣市內生產中的那幾欄，
 * 不含負責人），也可以 --zip 指定本機的清冊 zip。
 * 用法：node tools/fetch-factory.mjs [--out leads/factory] [--cities 新北市,臺北市] [--months 12] [--phones leads/trade/phones.csv]
 *       [--zip 生產中工廠清冊.zip] [--seasons 13（0＝不抓實價登錄）] [--registry-only（只把 --zip 轉成 registry.csv）]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { zipEntries, zipRead, inCity, districtOf, monthsAgo } from './fetch-nhi.mjs';
import { recentSeasons, dealsOf, rentalsOf, matchBought } from './lvr.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const OUT = opt('out', 'leads/factory');
const CITIES = opt('cities', '新北市,臺北市').split(/[,，]/).map((s) => s.trim()).filter(Boolean);
const MONTHS = Number(opt('months', '12')) || 12;
const PHONES = opt('phones', 'leads/trade/phones.csv');
const INDEX_CSV = 'https://www.ida.gov.tw/opendata/02/SDD6569.csv';
const KNOWN_ZIP = 'https://serv.gcis.nat.gov.tw/RDownLoad/Data/statistical/%E7%94%9F%E7%94%A2%E4%B8%AD%E5%B7%A5%E5%BB%A0%E6%B8%85%E5%86%8A.zip';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const HEAD = ['統編', '名稱', '地址', '行業代號', '行業', '成立日期', '登記年月', '電話', '資本額', '主要產品', '組織型態', '工廠數', '買廠年月', '買廠總價', '買廠型態', '租廠年月', '租廠月租', '租廠型態'];
const ZIP = opt('zip', '');
const SEASONS = Number(opt('seasons', '13'));
const RENT_SEASONS = 13;   // 剛租廠房：租賃檔跟買賣一樣看最近 13 季（起租 36 個月內、工廠在起租後 12 個月內登記；版本 502 從 6 季拉長）
const REGISTRY_ONLY = args.includes('--registry-only');
// registry.csv 留的欄位（不含負責人、許可案號）
const REG_HEAD = ['工廠名稱', '工廠地址', '統一編號', '工廠組織型態', '工廠登記核准日期', '工廠登記狀態', '產業類別', '主要產品'];
const LVR = (season) => `https://plvr.land.moi.gov.tw/DownloadSeason?season=${season}&type=zip&fileName=lvr_landcsv.zip`;
const LVR_CITY = { 臺北市: 'a', 新北市: 'f' };

const csvCell = (v) => { const t = String(v == null ? '' : v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
/** 逐字元的 CSV（主要產品那欄常有逗號、被引號包起來） */
export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i += 1; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/** 民國 1150818／115/08/18 → { ym: '202608', roc: '115/08/18' }；壞的回 null */
export function rocDate(s) {
  const t = String(s || '').replace(/\D/g, '');
  if (t.length !== 7 && t.length !== 6) return null;
  const y = +t.slice(0, t.length - 4) + 1911; const m = t.slice(-4, -2); const d = t.slice(-2);
  if (y < 1912 || +m < 1 || +m > 12 || +d < 1 || +d > 31) return null;
  return { ym: `${y}${m}`, roc: `${y - 1911}/${m}/${d}` };
}
/** 產業類別「25金屬製品製造業、29機械設備製造業」→ { code: '25', name: '金屬製品製造業' }（取第一個） */
export function industryOf(s) {
  const first = String(s || '').split(/[、,，]/)[0].trim();
  const m = first.match(/^(\d{2})\s*(.*)$/);
  return m ? { code: m[1], name: m[2].trim() } : { code: '', name: first };
}
/** 主要產品「251金屬模具、259其他金屬製品」→「金屬模具、其他金屬製品」（去掉代碼，最多 4 項） */
export const productsOf = (s) => String(s || '').split(/[、,，]/).map((x) => x.trim().replace(/^\d+\s*/, '')).filter(Boolean).slice(0, 4).join('、');

/** 清冊一列（照表頭對好的物件）→ 我們的一列；不在縣市、沒統編、不是生產中、太久以前登記的回 null */
export function normalize(o, { cities = CITIES, phones = null, months = MONTHS, now = new Date() } = {}) {
  const address = String(o['工廠地址'] || '').trim();
  if (!inCity(address, cities)) return null;
  let tax = String(o['統一編號'] || '').replace(/\D/g, '');
  if (tax.length === 7) tax = `0${tax}`;
  if (tax.length !== 8) return null;
  if (o['工廠登記狀態'] && !/生產中/.test(o['工廠登記狀態'])) return null;
  const reg = rocDate(o['工廠登記核准日期']);
  if (!reg || monthsAgo(reg.ym, now) >= months || monthsAgo(reg.ym, now) < 0) return null;
  const ind = industryOf(o['產業類別']);
  const p = phones ? phones.get(tax) : null;
  return { taxId: tax, name: String(o['工廠名稱'] || '').trim(), address, indCode: ind.code, industry: ind.name, founded: '', ym: reg.ym,
    tel: p ? p.tel : '', capital: '', products: productsOf(o['主要產品']), org: String(o['工廠組織型態'] || '').trim(), factories: 1 };
}
export const toRow = (r) => [r.taxId, r.name, r.address, r.indCode, r.industry, r.founded, r.ym, r.tel, r.capital, r.products, r.org, r.factories,
  r.bought ? r.bought.ym : '', r.bought ? r.bought.price : '', r.bought ? r.bought.type : '',
  r.rented ? r.rented.ym : '', r.rented ? r.rented.price : '', r.rented ? r.rented.type : ''];

/** 實價登錄最近幾季 → 雙北的廠房／廠辦買賣（deals）＋最近 RENT_SEASONS 季的租賃（rents，版本 490）；一季都抓不到回 null */
async function fetchDeals(cities) {
  const deals = []; const rents = []; let got = 0; let rentGot = 0;
  const rentSeasons = new Set(recentSeasons(RENT_SEASONS));
  for (const s of recentSeasons(SEASONS)) {
    try {
      const res = await fetch(LVR(s), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(300000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok || buf.length < 1000) { console.log(`實價登錄 ${s}：HTTP ${res.status}（${buf.length} bytes），跳過`); continue; }
      const ents = zipEntries(buf); let n = 0;
      for (const city of cities) {
        const L = LVR_CITY[city]; if (!L) continue;
        const e = ents.find((x) => x.name.toLowerCase() === `${L}_lvr_land_a.csv`);
        if (!e) { console.log(`實價登錄 ${s}：沒有 ${L}_lvr_land_a.csv`); continue; }
        const part = dealsOf(parseCsv(zipRead(buf, e).toString('utf8')), city); n += part.length; deals.push(...part);
      }
      let rn = 0;
      if (rentSeasons.has(s)) {
        for (const city of cities) {
          const L = LVR_CITY[city]; if (!L) continue;
          const e = ents.find((x) => x.name.toLowerCase() === `${L}_lvr_land_c.csv`);
          if (!e) { console.log(`實價登錄 ${s}：沒有 ${L}_lvr_land_c.csv`); continue; }
          const part = rentalsOf(parseCsv(zipRead(buf, e).toString('utf8')), city); rn += part.length; rents.push(...part);
        }
        rentGot += 1;
      }
      got += 1; console.log(`實價登錄 ${s}：廠房／廠辦買賣 ${n} 筆${rentSeasons.has(s) ? `、租賃 ${rn} 筆` : ''}`);
    } catch (e) { console.log(`實價登錄 ${s}：${e.message}，跳過`); }
  }
  return got ? { deals, rents: rentGot ? rents : null } : null;
}

async function main() {
  const now = new Date();
  // 下載網址：先看索引 CSV，拿不到用探路時的網址
  let zipUrl = KNOWN_ZIP;
  try {
    const r = await fetch(INDEX_CSV, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
    const found = (await r.text()).split(/\r?\n/).map((l) => (l.match(/https?:\/\/\S+\.zip/) || [])[0]).find(Boolean);
    if (found) zipUrl = found;
    console.log(`索引 ${INDEX_CSV} → ${zipUrl}`);
  } catch (e) { console.log(`拿不到索引（${e.message}），用備援網址`); }
  const REGISTRY = path.join(OUT, 'registry.csv');
  let table = null; let period = ''; let fromRegistry = false;
  try {
    let buf;
    if (ZIP) buf = await fs.readFile(ZIP);
    else {
      const res = await fetch(zipUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(300000), redirect: 'follow' });
      if (!res.ok) throw new Error(`下載工廠清冊：HTTP ${res.status}`);
      buf = Buffer.from(await res.arrayBuffer());
    }
    const entry = zipEntries(buf).find((e) => /\.csv$/i.test(e.name));
    if (!entry) throw new Error('zip 裡沒有 CSV');
    period = (entry.name.match(/(\d{5})/) || [])[1] || '';
    table = parseCsv(zipRead(buf, entry).toString('utf8'));
    console.log(`${ZIP || zipUrl} → ${entry.name}：${(table.length - 1).toLocaleString()} 列；表頭：${(table[0] || []).join(',')}`);
  } catch (e) {
    if (ZIP) throw e;
    console.log(`::warning::工廠清冊抓不到（${e.message}），改用上次存的 ${REGISTRY}`);
    let text; try { text = await fs.readFile(REGISTRY, 'utf8'); } catch (e2) { throw new Error(`工廠清冊抓不到，也沒有 ${REGISTRY}：${e.message}`); }
    table = parseCsv(text); fromRegistry = true;
    try { period = JSON.parse(await fs.readFile(path.join(OUT, 'registry.json'), 'utf8')).period || ''; } catch (e3) {
      try { period = JSON.parse(await fs.readFile(path.join(OUT, 'index.json'), 'utf8')).period || ''; } catch (e4) { /* 沒有就空著 */ } }
  }
  const head = (table[0] || []).map((h) => h.trim());
  for (const need of ['工廠名稱', '工廠地址', '統一編號', '工廠登記核准日期', '產業類別', '主要產品']) if (!head.includes(need)) throw new Error(`表頭少了「${need}」，清冊格式變了`);
  // 縣市內生產中的存成 registry.csv（下次抓不到時用；實價登錄要跟全部工廠比）
  if (!fromRegistry) {
    const keep = table.slice(1).map((cells) => { const o = {}; head.forEach((h, i) => { o[h] = cells[i] || ''; }); return o; })
      .filter((o) => inCity(String(o['工廠地址'] || '').trim(), CITIES) && (!o['工廠登記狀態'] || /生產中/.test(o['工廠登記狀態'])));
    await fs.mkdir(OUT, { recursive: true });
    await fs.writeFile(REGISTRY, `﻿${[REG_HEAD, ...keep.map((o) => REG_HEAD.map((h) => o[h] || ''))].map((r) => r.map(csvCell).join(',')).join('\n')}\n`, 'utf8');
    console.log(`${REGISTRY}：縣市內生產中 ${keep.length.toLocaleString()} 列`);
    await fs.writeFile(path.join(OUT, 'registry.json'), `${JSON.stringify({ period, rows: keep.length })}\n`, 'utf8');
    if (REGISTRY_ONLY) return;
  }

  let phones = null;
  try {
    const text = await fs.readFile(PHONES, 'utf8');
    phones = new Map();
    text.replace(/^﻿/, '').split(/\r?\n/).slice(1).forEach((line) => { const c = line.split(','); if (c[0] && c[1]) phones.set(c[0].trim(), { tel: c[1].trim() }); });
    console.log(`電話表 ${PHONES}：${phones.size.toLocaleString()} 個統編`);
  } catch (e) { console.log(`沒有電話表 ${PHONES}（${e.message}），電話先空著`); }

  // 上一版的資本額、成立日留著（fill-founded 查過的不用重查）
  const prev = new Map();
  try {
    const old = parseCsv(await fs.readFile(path.join(OUT, 'factory.csv'), 'utf8'));
    const h = old[0] || []; const it = h.indexOf('統編'); const ic = h.indexOf('資本額'); const iF = h.indexOf('成立日期');
    const iby = h.indexOf('買廠年月'); const ibp = h.indexOf('買廠總價'); const ibt = h.indexOf('買廠型態');
    const iry = h.indexOf('租廠年月'); const irp = h.indexOf('租廠月租'); const irt = h.indexOf('租廠型態');
    old.slice(1).forEach((r) => { if (r[it]) prev.set(r[it], { capital: ic >= 0 ? r[ic] : '', founded: iF >= 0 ? r[iF] : '', bought: iby >= 0 && r[iby] ? { ym: r[iby], price: Number(r[ibp]) || 0, type: r[ibt] || '' } : null,
      rented: iry >= 0 && r[iry] ? { ym: r[iry], price: Number(r[irp]) || 0, type: r[irt] || '' } : null }); });
  } catch (e) { /* 第一次 */ }

  const byTax = new Map(); let inCityN = 0; const all = [];
  table.slice(1).forEach((cells) => {
    const o = {}; head.forEach((h, i) => { o[h] = cells[i] || ''; });
    if (inCity(String(o['工廠地址'] || '').trim(), CITIES)) inCityN += 1;
    const any = normalize(o, { cities: CITIES, phones, months: 1e9, now });
    if (any) all.push(any);
    const r = normalize(o, { cities: CITIES, phones, months: MONTHS, now });
    if (!r) return;
    const have = byTax.get(r.taxId);
    if (!have) { byTax.set(r.taxId, r); return; }
    have.factories += 1;
    if (r.ym > have.ym) { r.factories = have.factories; byTax.set(r.taxId, r); }
  });
  // 剛買廠房：實價登錄 × 全部工廠
  let bought = null; let rented = null;
  if (SEASONS > 0) {
    const got = await fetchDeals(CITIES);
    // 季檔是「申報」的季別，成交日可能更早；只留最近 36 個月成交的（使用者：「找近三年的」）
    const deals = got ? got.deals.filter((d) => d.ym && monthsAgo(d.ym, now) <= 36) : null;
    if (deals) { bought = matchBought(deals, all, { maxGap: 36 }); console.log(`實價登錄廠房／廠辦 ${deals.length.toLocaleString()} 筆 × 工廠 ${all.length.toLocaleString()} 家 → 剛買廠房 ${bought.size} 家`); }
    else console.log('::warning::實價登錄一季都抓不到，沿用上一版的買廠資料');
    // 剛租廠房（版本 490）：起租 36 個月內（版本 502）、工廠在起租後 12 個月內登記；同一家也剛買的，只標剛買
    const rents = got && got.rents ? got.rents.filter((d) => d.ym && monthsAgo(d.ym, now) <= 36) : null;
    if (rents) { rented = matchBought(rents, all, { maxGap: 12 }); console.log(`實價登錄廠房／廠辦租賃 ${rents.length.toLocaleString()} 筆 × 工廠 → 剛租廠房 ${rented.size} 家`); }
    else console.log('::warning::實價登錄租賃檔抓不到，沿用上一版的租廠資料');
  }
  if (!bought) { bought = new Map(); prev.forEach((p, tax) => { if (p.bought) bought.set(tax, p.bought); }); }
  if (!rented) { rented = new Map(); prev.forEach((p, tax) => { if (p.rented) rented.set(tax, { ...p.rented, keep: true }); }); }
  else rented.forEach((r, tax) => { if (bought.has(tax)) rented.delete(tax); });
  // 不在最近 12 個月名單裡的：用成交（起租）那一戶的工廠（同一家好幾個廠時找地址對得上的，找不到用最近登記的）
  const attach = (map, field) => map.forEach((b, tax) => {
    const v = { ym: b.ym, price: b.price, type: b.type };
    if (byTax.has(tax)) { byTax.get(tax)[field] = v; return; }
    const mine = all.filter((x) => x.taxId === tax);
    if (!mine.length) return;
    const pick = mine.find((x) => x.address === b.facAddr) || mine.sort((a, c) => c.ym.localeCompare(a.ym))[0];
    byTax.set(tax, { ...pick, factories: mine.length, [field]: v });
  });
  attach(bought, 'bought');
  // 沿用上一版的租廠資料時，超過 36 個月的就不留了
  attach(new Map([...rented].filter(([, r]) => !r.keep || monthsAgo(r.ym, now) <= 36)), 'rented');
  const list = [...byTax.values()].map((r) => { const p = prev.get(r.taxId); if (p) { r.capital = p.capital || ''; r.founded = p.founded || ''; } return r; })
    .sort((a, b) => b.ym.localeCompare(a.ym) || a.name.localeCompare(b.name, 'zh-Hant'));
  const byYm = {}; const byDist = {};
  list.forEach((r) => { byYm[r.ym] = (byYm[r.ym] || 0) + 1; const d = districtOf(r.address); byDist[d] = (byDist[d] || 0) + 1; });
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(path.join(OUT, 'factory.csv'), `﻿${[HEAD, ...list.map(toRow)].map((r) => r.map(csvCell).join(',')).join('\n')}\n`, 'utf8');
  const index = {
    generatedAt: new Date().toISOString(), source: 'https://data.gov.tw/dataset/6569', file: zipUrl, period, cities: CITIES, months: MONTHS,
    inCity: inCityN, total: list.length, withPhone: list.filter((r) => r.tel).length, bought: list.filter((r) => r.bought).length, boughtMonths: 36, rented: list.filter((r) => r.rented).length, rentedMonths: 36,
    ...(fromRegistry ? { registryOnly: true } : {}),
    latestYm: list.length ? `${list[0].ym.slice(0, 4)}/${list[0].ym.slice(4)}` : '',
    byYm, byDist: Object.fromEntries(Object.entries(byDist).sort((a, b) => b[1] - a[1])), files: [{ path: 'factory.csv', rows: list.length }],
  };
  await fs.writeFile(path.join(OUT, 'index.json'), `${JSON.stringify(index, null, 1)}\n`, 'utf8');
  console.log(`${CITIES.join('、')} 生產中 ${inCityN.toLocaleString()} 家；最近 ${MONTHS} 個月登記的 ${list.length.toLocaleString()} 家（有電話 ${index.withPhone.toLocaleString()}）→ ${OUT}/factory.csv\n各月：${Object.entries(byYm).sort().map(([k, v]) => `${k} ${v}`).join('、')}`);
}

if (process.argv[1] && /fetch-factory\.mjs$/.test(process.argv[1])) {
  main().catch((err) => { console.error(err); process.exit(1); });
}

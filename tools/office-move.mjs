/**
 * 剛搬進新租辦公室（版本 502）：內政部實價登錄的「租賃」× 公司的稅籍營業地址 × 公司變更登記的遷址。fetch-industry.mjs 呼叫。
 *
 * 使用者 2026/12/06：「我記得內政部的實價登錄網站有每月租賃及買賣的名單，可以去交叉比對公司的設立地址」→「你試試看」，
 * 範圍「統一都是近三年」。想法：搬進新租的辦公室多半在擴張，押金、裝潢、添設備都要錢。
 *
 * 試算（2026/12/06，探路分支 claude/probe-cross）：實價登錄沒有承租人名稱，只能拿門牌＋樓層跟稅籍地址比同一戶。
 *   只比同一戶會對到很多不相干的：一戶擠 3 家以上公司的多半是商務中心、會計師事務所代登記；其他的分不出剛搬來還是續租
 *   （稅籍不記搬家日期）。所以再加一條：公司變更登記清冊（leads/1YYMM/*-change.csv，案由有「公司所在地」「遷址」「遷入」）
 *   在起租前 3 個月～起租後 6 個月有遷址，才算這家剛搬進去。
 * 變更清冊網站只留 6 期（fetch-leads --prune 6），所以遷址紀錄另外累積在 leads/industry/moves.csv（統編,遷址年月…），每月把 leads/ 裡的那幾期併進去。
 *   試過清冊對不到的改查商工登記開放 API 的「最近核准變更日」：拿清冊涵蓋的月份對答案，對到的 103 家清冊上全都不是遷址
 *   （是改選董監、增資之類），等於一半以上是續租的舊房客，所以不用，只認清冊上的遷址。
 *   清冊的主機（serv.gcis.nat.gov.tw）2026/12 起擋 Actions（403），改由公司電腦每月下載（版本 503，tools/gcis-monthly.ps1）。
 * 範圍：臺北市、新北市、桃園市（使用者只要北北桃），跟產業名單其他類別的縣市設定無關。
 *
 * 剛買辦公室／廠辦（版本 504，使用者 2026/12/06「做成籤」）：同一套，改用實價登錄的「買賣」（_a.csv），辦公室、店面、廠辦，
 *   遷址在交易前 3 個月～交易後 12 個月（買了要交屋、裝修，搬得比租的晚）。試算 96 筆。工廠的買賣是新設工廠那邊的「剛買廠房」。
 *
 * 實價登錄季檔：https://plvr.land.moi.gov.tw/DownloadSeason?season=115S3&type=zip&fileName=lvr_landcsv.zip（Actions 探路確認）
 *   a_／f_／h_lvr_land_c.csv＝臺北／新北／桃園的租賃；欄位 土地位置建物門牌,租賃年月日,建物型態,主要用途,建物總面積平方公尺,總額元（月租）…
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { zipEntries, zipRead } from './fetch-nhi.mjs';
import { parseCsv } from './fetch-factory.mjs';
import { addrKey, floorsOf, sameUnit, dealYm, recentSeasons, isFactoryDeal } from './lvr.mjs';

export const MOVE_KIND = '剛搬進新租辦公室';
export const BUY_KIND = '剛買辦公室／廠辦';
export const MOVE_CITIES = { 臺北市: 'a', 新北市: 'f', 桃園市: 'h' };
export const MOVE_MONTHS = 36;
const LVR = (season) => `https://plvr.land.moi.gov.tw/DownloadSeason?season=${season}&type=zip&fileName=lvr_landcsv.zip`;
const PING = 3.30579;   // 1 坪＝3.30579 平方公尺

const half = (s) => String(s || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '').replace(/台/g, '臺');
const cityOf = (a) => (half(a).match(/^(臺北市|新北市|桃園市)/) || [])[1] || '';
const mdiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(4, 6) - +a.slice(4, 6));
const monthsAgo = (ym, now) => (now.getFullYear() - +ym.slice(0, 4)) * 12 + (now.getMonth() + 1 - +ym.slice(4, 6));

/** 北北桃的地址 → 同一棟的鑰匙（縣市｜區｜路｜號）；不在北北桃或拆不出回 '' */
export function unitKey(address) {
  const t = half(address); const c = cityOf(t);
  if (!c) return '';
  const k = addrKey(t.slice(c.length).replace(/^\d{3,6}/, ''));
  return k ? `${c}|${k.key}` : '';
}

/** 辦公室／商業用的租約（住家、工廠不要；工廠是新設工廠那邊的「剛租廠房」） */
export const isOfficeLease = (d) => !isFactoryDeal(d) && (/商業|辦公|事務所|店舖|店鋪|一般服務|研究發展|工商/.test(d.use || '') || /辦公商業|店面/.test(d.type || ''));

/** 實價登錄租賃 CSV 的表格 → 辦公室租約 [{ addr, ym, rent, area(坪), k }] */
export function officeLeasesOf(table, city) {
  const h = (table[0] || []).map((x) => String(x).trim());
  const g = (r, n) => String(r[h.indexOf(n)] || '').trim();
  for (const need of ['土地位置建物門牌', '租賃年月日', '建物型態', '主要用途', '總額元']) if (!h.includes(need)) throw new Error(`實價登錄租賃表頭少了「${need}」，格式變了`);
  const out = [];
  table.slice(1).forEach((r) => {
    if (r.length < 10 || /^[A-Za-z]/.test(String(r[0] || ''))) return;
    const d = { loc: g(r, '土地位置建物門牌'), type: g(r, '建物型態'), use: g(r, '主要用途') };
    if (!isOfficeLease(d)) return;
    const addr = `${city}${d.loc.replace(/^(新北市|臺北市|台北市|桃園市)/, '')}`;
    const k = unitKey(addr); const ym = dealYm(g(r, '租賃年月日'));
    if (!k || !ym) return;
    out.push({ addr, ym, rent: Number(g(r, '總額元')) || 0, area: (Number(g(r, '建物總面積平方公尺')) || 0) / PING, k });
  });
  return out;
}

/** 辦公室／商業用、廠辦的買賣（純工廠不要：那是「剛買廠房」） */
export const isOfficeBuy = (d) => /商業|辦公|事務所|店舖|店鋪|一般服務|研究發展|工商/.test(d.use || '') || /辦公商業|店面|廠辦/.test(d.type || '');

/** 實價登錄買賣 CSV 的表格 → [{ addr, ym, price(總價元), area(坪), k }] */
export function officeBuysOf(table, city) {
  const h = (table[0] || []).map((x) => String(x).trim());
  const g = (r, n) => String(r[h.indexOf(n)] || '').trim();
  for (const need of ['土地位置建物門牌', '交易年月日', '建物型態', '主要用途', '總價元']) if (!h.includes(need)) throw new Error(`實價登錄買賣表頭少了「${need}」，格式變了`);
  const out = [];
  table.slice(1).forEach((r) => {
    if (r.length < 10 || /^[A-Za-z]/.test(String(r[0] || ''))) return;
    const d = { loc: g(r, '土地位置建物門牌'), type: g(r, '建物型態'), use: g(r, '主要用途') };
    if (!isOfficeBuy(d)) return;
    const addr = `${city}${d.loc.replace(/^(新北市|臺北市|台北市|桃園市)/, '')}`;
    const k = unitKey(addr); const ym = dealYm(g(r, '交易年月日'));
    if (!k || !ym) return;
    out.push({ addr, ym, price: Number(g(r, '總價元')) || 0, area: (Number(g(r, '建物移轉總面積平方公尺')) || 0) / PING, k });
  });
  return out;
}

/** 實價登錄最近 seasons 季 → 北北桃的辦公室租約（起租 MOVE_MONTHS 個月內）；一季都抓不到回 null */
export async function fetchOfficeLeases(opts = {}) { const r = await fetchOfficeDeals(opts); return r ? r.leases : null; }

/** 同上，一次抓租賃與買賣 → { leases, buys }；一季都抓不到回 null */
export async function fetchOfficeDeals({ seasons = 13, now = new Date(), ua = 'Mozilla/5.0' } = {}) {
  const out = []; const buys = []; let got = 0;
  for (const s of recentSeasons(seasons, now)) {
    try {
      const res = await fetch(LVR(s), { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(300000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok || buf.length < 1000) { console.log(`  實價登錄 ${s}：HTTP ${res.status}（${buf.length} bytes），跳過`); continue; }
      const ents = zipEntries(buf); let n = 0; let b = 0;
      for (const [city, L] of Object.entries(MOVE_CITIES)) {
        const e = ents.find((x) => x.name.toLowerCase() === `${L}_lvr_land_c.csv`);
        if (e) {
          const part = officeLeasesOf(parseCsv(zipRead(buf, e).toString('utf8')), city).filter((d) => monthsAgo(d.ym, now) <= MOVE_MONTHS);
          n += part.length; out.push(...part);
        }
        const ea = ents.find((x) => x.name.toLowerCase() === `${L}_lvr_land_a.csv`);
        if (ea) {
          const part = officeBuysOf(parseCsv(zipRead(buf, ea).toString('utf8')), city).filter((d) => monthsAgo(d.ym, now) <= MOVE_MONTHS);
          b += part.length; buys.push(...part);
        }
      }
      got += 1; console.log(`  實價登錄 ${s}：辦公室／商業用租約 ${n} 筆、辦公室／廠辦買賣 ${b} 筆`);
    } catch (e) { console.log(`  實價登錄 ${s}：${e.message}，跳過`); }
  }
  return got ? { leases: out, buys } : null;
}

/* ---------------- 遷址紀錄 ---------------- */

const MOVE_RE = /所在地|遷址|遷入/;
/** 一份變更清冊（表格）→ [[統編, 遷址年月]]：案由有公司所在地／遷址／遷入的 */
export function movesOfChangeCsv(table) {
  const h = (table[0] || []).map((x) => String(x).replace(/^﻿/, '').trim());
  const iId = h.indexOf('統一編號'); const iWhy = h.indexOf('案由或變更事項'); const iDate = h.indexOf('核准變更日期');
  if (iId < 0 || iWhy < 0 || iDate < 0) return [];
  const out = [];
  table.slice(1).forEach((r) => { const id = String(r[iId] || '').replace(/\D/g, ''); const ym = dealYm(r[iDate]); if (id.length === 8 && ym && MOVE_RE.test(r[iWhy] || '')) out.push([id, ym]); });
  return out;
}
/** moves.csv（統編,遷址年月；同一家好幾次就好幾列）→ Map(統編 → Set(年月)) */
export function readMovesCsv(text) {
  const m = new Map();
  String(text || '').replace(/^﻿/, '').split(/\r?\n/).slice(1).forEach((line) => {
    const [id, ym] = line.split(','); if (!/^\d{8}$/.test(id || '') || !/^\d{6}$/.test(ym || '')) return;
    if (!m.has(id)) m.set(id, new Set()); m.get(id).add(ym);
  });
  return m;
}
export const movesCsvOf = (m) => `統編,遷址年月\n${[...m].sort((a, b) => a[0].localeCompare(b[0])).flatMap(([id, s]) => [...s].sort().map((ym) => `${id},${ym}`)).join('\n')}\n`;

/** 把資料夾（leads/ 或補抓的暫存）裡各期北北桃的變更清冊併進 moves；回併進的期別 */
export async function mergeChangeDirs(moves, dirs) {
  const periods = new Set();
  for (const base of dirs) {
    let names = []; try { names = await fs.readdir(base); } catch (e) { continue; }
    for (const d of names.filter((x) => /^1\d{4}$/.test(x))) {
      let files = []; try { files = await fs.readdir(path.join(base, d)); } catch (e) { continue; }
      for (const f of files.filter((x) => /^(臺北市|新北市|桃園市)-change\.csv$/.test(x))) {
        movesOfChangeCsv(parseCsv(await fs.readFile(path.join(base, d, f), 'utf8'))).forEach(([id, ym]) => { if (!moves.has(id)) moves.set(id, new Set()); moves.get(id).add(ym); });
        periods.add(d);
      }
    }
  }
  return [...periods].sort();
}

/* ---------------- 比對 ---------------- */

/**
 * 稅籍檔一列一列餵進來（see），最後 result 回 Map(統編 → { ym, rent, area, name, address, cells })。
 * 同一戶（門牌＋樓層）的公司（總公司）數 ≥ crowd 的當商務中心不算；遷址在起租前 before 個月～後 after 個月內才算。
 */
export function moveMatcher(leases, moves, { crowd = 3, before = 3, after = 6 } = {}) {
  const byKey = new Map();
  leases.forEach((d) => { if (!byKey.has(d.k)) byKey.set(d.k, []); byKey.get(d.k).push(d); });
  const unitCos = new Map(); const cand = [];
  return {
    size: byKey.size,
    see(cells) {
      const addr = cells[0]; if (!addr || !byKey.has(unitKey(addr))) return;
      const id = String(cells[1] || '').replace(/\D/g, '');
      if (id.length !== 8 || String(cells[2] || '').replace(/\D/g, '') || !/公司/.test(cells[6] || '')) return;   // 只看總公司的公司
      const a = half(addr);
      byKey.get(unitKey(addr)).forEach((d) => {
        if (!sameUnit(d.addr, a)) return;
        const u = `${d.k}|${[...floorsOf(d.addr)].sort().join('/')}`;
        if (!unitCos.has(u)) unitCos.set(u, new Set());
        unitCos.get(u).add(id);
        cand.push({ id, d, u, cells });
      });
    },
    /** 回 { by: Map(統編 → …), crowded, noMove, cand } */
    result() {
      const out = new Map(); let crowded = 0; let noMove = 0;
      cand.forEach(({ id, d, u, cells }) => {
        if (unitCos.get(u).size >= crowd) { crowded += 1; return; }
        const mv = moves.get(id);
        if (!mv || ![...mv].some((ym) => { const x = mdiff(d.ym, ym); return x >= -before && x <= after; })) { noMove += 1; return; }
        const have = out.get(id);
        if (!have || d.ym > have.ym) out.set(id, { ym: d.ym, rent: d.rent, price: d.price, area: d.area, name: half(cells[3]), address: half(cells[0]), cells });
      });
      return { by: out, crowded, noMove, cand: cand.length };
    },
  };
}

/**
 * 探路（不合併）：近三年 實價登錄 租賃／買賣 × 公司（稅籍）地址，用公司變更清冊的遷址核對。只印筆數與統計。
 * 用法：node tools/probe-office.mjs <歷史清冊資料夾>
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { zipEntries, zipRead } from './fetch-nhi.mjs';
import { parseCsv } from './fetch-factory.mjs';
import { parseLine } from './fetch-einv.mjs';
import { addrKey, floorsOf, sameUnit, dealYm, recentSeasons, isFactoryDeal } from './lvr.mjs';

const HIST = process.argv[2] || '/tmp/hist';
const UA = 'Mozilla/5.0 (probe)';
const CITY = { 臺北市: 'a', 新北市: 'f', 桃園市: 'h' };
const LVR = (s) => `https://plvr.land.moi.gov.tw/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`;
const half = (s) => String(s || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '').replace(/台/g, '臺');
const cnt = (m, k) => m.set(k, (m.get(k) || 0) + 1);
const top = (m, n = 15) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}:${v}`).join('  ');
const cityOf = (a) => (half(a).match(/^(臺北市|新北市|桃園市)/) || [])[1];
const key = (a) => { const t = half(a); const c = cityOf(t); if (!c) return null; const k = addrKey(t.slice(c.length).replace(/^\d{3,6}/, '')); return k ? `${c.slice(0, 2)}|${k.key}` : null; };
const mdiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(4, 6) - +a.slice(4, 6));
const NOW = '202612';
const RES_RE = /住家|住宅|集合住宅|多戶|農舍/;
const isBiz = (d) => (/工業|商業|辦公|廠房|工廠|店舖|店鋪|事務所|一般服務|研究發展|工商/.test(d.use) || /工廠|廠辦|辦公商業|店面/.test(d.type));
const PRI = /^(4[1-3]|4[56]|26[1-9]|27[12]|2928|7112)/;

async function seasons() {
  const rent = []; const buy = [];
  for (const s of recentSeasons(13)) {
    try {
      const res = await fetch(LVR(s), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(300000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok || buf.length < 1000) { console.log(`${s}: 沒資料`); continue; }
      const ents = zipEntries(buf); let nr = 0; let nb = 0;
      for (const [city, L] of Object.entries(CITY)) {
        for (const [suffix, out, dateCol, priceCol] of [['c', rent, '租賃年月日', '總額元'], ['a', buy, '交易年月日', '總價元']]) {
          const e = ents.find((x) => x.name.toLowerCase() === `${L}_lvr_land_${suffix}.csv`); if (!e) continue;
          const t = parseCsv(zipRead(buf, e).toString('utf8')); const h = t[0].map((x) => x.trim());
          const g = (r, n) => String(r[h.indexOf(n)] ?? '').trim();
          t.slice(1).forEach((r) => {
            if (r.length < 10 || /^[A-Za-z]/.test(r[0] || '')) return;
            const d = { city, loc: g(r, '土地位置建物門牌'), ym: dealYm(g(r, dateCol)), type: g(r, '建物型態'), use: g(r, '主要用途'), area: Number(g(r, '建物移轉總面積平方公尺') || g(r, '建物總面積平方公尺')) || 0, price: Number(g(r, priceCol)) || 0 };
            if (!d.ym || mdiff(d.ym, NOW) > 36 || !isBiz(d)) return;
            d.factory = isFactoryDeal(d) && !/辦公|商業/.test(d.use);
            d.addr = `${city}${d.loc.replace(/^(新北市|臺北市|台北市|桃園市)/, '')}`; d.k = key(d.addr);
            if (d.k) { out.push(d); if (suffix === 'c') nr += 1; else nb += 1; }
          });
        }
      }
      console.log(`${s}: 非住家租賃 ${nr}、買賣 ${nb}`);
    } catch (e) { console.log(`${s}: ${e.message}`); }
  }
  return { rent, buy };
}

async function moves() {
  const mv = new Map(); const periods = new Set();
  const dirs = [];
  for (const base of ['leads', HIST]) { try { for (const d of await fs.readdir(base)) if (/^1\d{4}$/.test(d)) dirs.push(path.join(base, d)); } catch (e) { /* 沒有 */ } }
  for (const dir of dirs) {
    for (const f of (await fs.readdir(dir)).filter((x) => /(臺北市|新北市|桃園市)-change\.csv$/.test(x))) {
      periods.add(path.basename(dir));
      const t = parseCsv(await fs.readFile(path.join(dir, f), 'utf8')); const hh = t[0].map((x) => x.replace(/^﻿/, ''));
      const iId = hh.indexOf('統一編號'); const iWhy = hh.indexOf('案由或變更事項'); const iDate = hh.indexOf('核准變更日期');
      t.slice(1).forEach((r) => { if (/所在地|遷址|遷入/.test(r[iWhy] || '')) { const ym = dealYm(r[iDate]); if (!mv.has(r[iId])) mv.set(r[iId], new Set()); mv.get(r[iId]).add(ym); } });
    }
  }
  console.log(`遷址紀錄：期別 ${[...periods].sort().join(',')}（${periods.size} 期），遷址公司 ${mv.size} 家`);
  return { mv, first: [...periods].sort()[0] };
}

async function main() {
  const { rent, buy } = await seasons();
  const { mv, first } = await moves();
  const firstYm = first ? `${+first.slice(0, 3) + 1911}${first.slice(3)}` : NOW;
  const phones = new Set((await fs.readFile('leads/trade/phones.csv', 'utf8')).split(/\r?\n/).map((l) => l.split(',')[0].replace(/^﻿/, '')));
  const groups = { 租辦公室: rent.filter((d) => !d.factory), 買辦公室廠辦: buy.filter((d) => !d.factory) };
  const bk = new Map(); Object.entries(groups).forEach(([g, list]) => list.forEach((d) => { if (!bk.has(d.k)) bk.set(d.k, []); bk.get(d.k).push([g, d]); }));
  const res = await fetch('https://eip.fia.gov.tw/data/BGMOPEN1.csv', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20 * 60000) });
  const rl = readline.createInterface({ input: Readable.fromWeb(res.body) });
  const hits = { 租辦公室: new Map(), 買辦公室廠辦: new Map() }; const unitCos = new Map();
  for await (const line of rl) {
    const c = parseLine(line); if (c.length < 10) continue;
    const [addr, id, head, , capRaw, setup, org, , code] = c;
    if (head || !/公司/.test(org)) continue;
    const k = key(addr); if (!k || !bk.has(k)) continue;
    const a = half(addr);
    for (const [g, d] of bk.get(k)) {
      if (!sameUnit(d.addr, a)) continue;
      const u = `${d.k}|${[...floorsOf(d.addr)].sort().join('/')}`;
      if (!unitCos.has(u)) unitCos.set(u, new Set()); unitCos.get(u).add(id);
      const h = hits[g].get(id) || { id, cap: Number(capRaw) || 0, sy: dealYm(setup), code, deals: [] };
      h.deals.push({ ...d, u }); hits[g].set(id, h);
    }
  }
  for (const [g, m] of Object.entries(hits)) {
    const H = [...m.values()];
    const ok = H.filter((h) => h.cap >= 5e6 && h.cap < 5e8);
    const solo = ok.filter((h) => h.deals.some((d) => unitCos.get(d.u).size < 3));
    const lo = g === '租辦公室' ? -3 : -3; const hi = g === '租辦公室' ? 6 : 12;
    const moved = solo.filter((h) => mv.has(h.id) && h.deals.some((d) => unitCos.get(d.u).size < 3 && [...mv.get(h.id)].some((ym) => { const x = mdiff(d.ym, ym); return x >= lo && x <= hi; })));
    const yr = (h) => +String(h.sy).slice(0, 4);
    const dealIn = (h, a, b) => h.deals.some((d) => { const x = mdiff(d.ym, NOW); return x >= a && x <= b; });
    console.log(`\n== ${g}（近 36 個月）：同一戶的公司 ${H.length} 家；資本額 500 萬～5 億 ${ok.length}；扣掉商務中心（一戶 3 家以上）${solo.length}`);
    console.log(`   遷址紀錄期間（${firstYm} 起）可以核對的交易：${solo.filter((h) => h.deals.some((d) => mdiff(firstYm, d.ym) >= -3)).length} 家`);
    console.log(`   ⇒ 交易前後（${lo}～+${hi} 個月）有遷址：${moved.length} 家；10 年內 ${moved.filter((h) => yr(h) >= 2016).length}；優先行業 ${moved.filter((h) => PRI.test(h.code)).length}；電話表有 ${moved.filter((h) => phones.has(h.id)).length}`);
    console.log(`     交易在近 18 個月 ${moved.filter((h) => dealIn(h, 0, 18)).length}、19～36 個月 ${moved.filter((h) => dealIn(h, 19, 36) && !dealIn(h, 0, 18)).length}`);
    const ar = moved.flatMap((h) => h.deals.map((d) => d.area)).sort((a, b) => a - b); if (ar.length) console.log(`     面積中位 ${ar[ar.length >> 1]} ㎡；城市 ${top(moved.reduce((m, h) => cnt(m, h.deals[0].city) && m, new Map()))}`);
    const tp = new Map(); moved.forEach((h) => cnt(tp, h.deals[0].use || h.deals[0].type)); console.log(`     用途 ${top(tp, 8)}`);
    if (g !== '租辦公室') { const pr = moved.flatMap((h) => h.deals.map((d) => d.price)).sort((a, b) => a - b); if (pr.length) console.log(`     總價中位 ${pr[pr.length >> 1]}`); }
    console.log(`   沒有遷址核對時（只看同一戶、非商務中心、公司在交易前就成立）：${solo.filter((h) => h.deals.some((d) => mdiff(h.sy || '190001', d.ym) >= 0)).length} 家`);
  }
  // 剛租廠房拉到三年
  const reg = parseCsv(await fs.readFile('leads/factory/registry.csv', 'utf8')); const rh = reg[0];
  const fac = reg.slice(1).map((r) => ({ id: r[rh.indexOf('統一編號')], addr: r[rh.indexOf('工廠地址')], ym: dealYm(r[rh.indexOf('工廠登記核准日期')]) }));
  const fk = new Map(); fac.forEach((f) => { const k = key(f.addr); if (k) { if (!fk.has(k)) fk.set(k, []); fk.get(k).push(f); } });
  const fr = new Map();
  rent.filter((d) => d.factory && d.city !== '桃園市').forEach((d) => (fk.get(d.k) || []).forEach((f) => { if (!sameUnit(d.addr, f.addr) || !f.ym) return; const x = mdiff(d.ym, f.ym); if (x >= 0 && x <= 12) { const p = fr.get(f.id); if (!p || d.ym > p) fr.set(f.id, d.ym); } }));
  const by = new Map(); fr.forEach((ym) => cnt(by, mdiff(ym, NOW) <= 18 ? '近18月' : '19～36月'));
  console.log(`\n== 剛租廠房近三年：${fr.size} 家（${top(by)}）`);
}
main().catch((e) => { console.error(e); process.exit(1); });

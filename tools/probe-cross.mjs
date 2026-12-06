/**
 * 探路（不合併）：實價登錄「租賃」× 工廠登記／稅籍地址；貿易署實績級距查得到嗎。只印筆數與統計，不印公司名、地址、電話。
 */
import fs from 'node:fs/promises';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { zipEntries, zipRead } from './fetch-nhi.mjs';
import { parseCsv } from './fetch-factory.mjs';
import { parseLine } from './fetch-einv.mjs';
import { addrKey, floorsOf, sameUnit, dealYm, recentSeasons } from './lvr.mjs';

const UA = 'Mozilla/5.0 (probe)';
const CITY = { 臺北市: 'a', 新北市: 'f', 桃園市: 'h' };
const LVR = (s) => `https://plvr.land.moi.gov.tw/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`;
const half = (s) => String(s || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '').replace(/台/g, '臺');
const cnt = (m, k) => m.set(k, (m.get(k) || 0) + 1);
const top = (m, n = 15) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}:${v}`).join('  ');
const cityOf = (a) => (half(a).match(/^(臺北市|新北市|桃園市|桃園縣)/) || [])[1];
const key = (a) => { const t = half(a); const c = cityOf(t); if (!c) return null; const k = addrKey(t.slice(c.length).replace(/^\d{3,6}/, '')); return k ? `${c.slice(0, 2)}|${k.key}` : null; };
const mdiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(4, 6) - +a.slice(4, 6));

async function rentals() {
  const out = [];
  for (const s of recentSeasons(5)) {
    try {
      const res = await fetch(LVR(s), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(300000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok || buf.length < 1000) { console.log(`${s}: HTTP ${res.status}`); continue; }
      const ents = zipEntries(buf);
      if (s === recentSeasons(5)[1]) console.log('zip 內檔名（前 40）:', ents.map((e) => e.name).filter((n) => /^[afh]_/i.test(n)).join(' '));
      for (const [city, L] of Object.entries(CITY)) {
        const e = ents.find((x) => x.name.toLowerCase() === `${L}_lvr_land_c.csv`);
        if (!e) { console.log(`${s} ${city}: 沒有 ${L}_lvr_land_c.csv`); continue; }
        const t = parseCsv(zipRead(buf, e).toString('utf8'));
        const h = t[0].map((x) => x.trim());
        if (!out.headerShown) { console.log('租賃表頭:', h.join(',')); out.headerShown = 1; }
        const g = (r, n) => String(r[h.indexOf(n)] ?? '').trim();
        let n = 0;
        t.slice(1).forEach((r) => {
          if (r.length < 10 || /^[A-Za-z]/.test(r[0] || '')) return;
          n += 1;
          out.push({ city, season: s, loc: g(r, '土地位置建物門牌'), ym: dealYm(g(r, '租賃年月日')), type: g(r, '建物型態'), use: g(r, '主要用途'), target: g(r, '交易標的'),
            area: Number(g(r, '建物總面積平方公尺')) || 0, rent: Number(g(r, '總額元')) || 0, kind: g(r, '出租型態'), svc: g(r, '租賃住宅服務'), period: g(r, '租賃期間') });
        });
        console.log(`${s} ${city}: 租賃 ${n} 筆`);
      }
    } catch (e) { console.log(`${s}: ${e.message}`); }
  }
  return out;
}

const isBiz = (d) => /工業|商業|辦公|廠房|工廠|店舖|店鋪|事務所/.test(d.use) || /工廠|廠辦|辦公商業|店面/.test(d.type);

async function main() {
  // ===== 1. 租賃 =====
  const all = await rentals();
  console.log(`\n== 租賃總筆數 ${all.length}`);
  const byUse = new Map(); const byType = new Map(); all.forEach((d) => { cnt(byUse, d.use || '(空)'); cnt(byType, d.type || '(空)'); });
  console.log('主要用途:', top(byUse, 20)); console.log('建物型態:', top(byType, 15));
  const biz = all.filter(isBiz);
  const bc = new Map(); biz.forEach((d) => cnt(bc, `${d.city}/${d.use || d.type}`));
  console.log(`商業／工業／辦公用租賃 ${biz.length} 筆:`, top(bc, 20));
  const big = biz.filter((d) => d.area >= 165); console.log(`其中面積 ≥ 50 坪 ${big.length}，≥ 100 坪 ${biz.filter((d) => d.area >= 330).length}；有樓層 ${biz.filter((d) => floorsOf(d.loc).size).length}；拆得出門牌 ${biz.filter((d) => key(`${d.city}${d.loc.replace(/^(新北市|臺北市|台北市|桃園市)/, '')}`)).length}`);
  const rents = big.map((d) => d.rent).sort((a, b) => a - b); if (rents.length) console.log('≥50 坪月租中位', rents[rents.length >> 1]);
  const kinds = new Map(); biz.forEach((d) => cnt(kinds, d.kind || '(空)')); console.log('出租型態:', top(kinds));
  biz.forEach((d) => { d.addr = `${d.city}${d.loc.replace(/^(新北市|臺北市|台北市|桃園市)/, '')}`; d.k = key(d.addr); });

  // 1a. × 工廠登記（雙北全部生產中工廠，登記核准在租約後 0～12 個月）
  const reg = parseCsv(await fs.readFile('leads/factory/registry.csv', 'utf8')); const rh = reg[0];
  const fac = reg.slice(1).map((r) => ({ id: r[rh.indexOf('統一編號')], addr: r[rh.indexOf('工廠地址')], ym: dealYm(r[rh.indexOf('工廠登記核准日期')]) })).filter((f) => f.id);
  const fk = new Map(); fac.forEach((f) => { const k = key(f.addr); if (k) { if (!fk.has(k)) fk.set(k, []); fk.get(k).push(f); } });
  const hitF = new Map(); let sameNo = 0;
  biz.forEach((d) => (fk.get(d.k) || []).forEach((f) => { sameNo += 1; if (!sameUnit(d.addr, f.addr)) return; const gap = f.ym && d.ym ? mdiff(d.ym, f.ym) : null; cnt(hitF, gap == null ? '無日期' : gap < 0 ? '租之前就登記' : gap <= 12 ? '租後0～12月登記' : '租後超過12月'); }));
  console.log(`\n== 租賃 × 工廠登記（${fac.length} 家）：同門牌號 ${sameNo} 次，同一戶:`, top(hitF));

  // 1b. × 稅籍（北北桃的公司）
  const res = await fetch('https://eip.fia.gov.tw/data/BGMOPEN1.csv', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20 * 60000) });
  console.log(`\nBGMOPEN1 HTTP ${res.status}`);
  const bk = new Map(); biz.forEach((d) => { if (d.k) { if (!bk.has(d.k)) bk.set(d.k, []); bk.get(d.k).push(d); } });
  const rl = readline.createInterface({ input: Readable.fromWeb(res.body) });
  let seen = 0; const hits = new Map();
  for await (const line of rl) {
    const c = parseLine(line); if (c.length < 10) continue;
    const [addr, id, head, , capRaw, setup, org, , code] = c;
    if (head || !/公司/.test(org)) continue;
    const k = key(addr); if (!k || !bk.has(k)) continue; seen += 1;
    for (const d of bk.get(k)) {
      if (!sameUnit(d.addr, half(addr))) continue;
      const cap = Number(capRaw) || 0; const sy = dealYm(setup);
      const h = hits.get(id) || { id, cap, sy, code, ym: d.ym, area: d.area, rent: d.rent, n: 0, unit: `${d.k}|${[...floorsOf(d.addr)].join('/')}` };
      h.n += 1; if (d.ym > h.ym) h.ym = d.ym; hits.set(id, h);
    }
  }
  const H = [...hits.values()];
  const ok = H.filter((h) => h.cap >= 5e6 && h.cap < 5e8);
  const yr = (h) => +String(h.sy).slice(0, 4);
  console.log(`== 租賃 × 稅籍公司：同門牌號的公司 ${seen} 家，同一戶 ${H.length} 家；資本額 500 萬～5 億 ${ok.length} 家；其中成立 10 年內 ${ok.filter((h) => yr(h) >= 2016).length}`);
  const setupGap = new Map(); ok.forEach((h) => cnt(setupGap, !h.sy ? '?' : mdiff(h.sy, h.ym) >= 0 ? '租約前公司就成立（搬過去或續租）' : '租約後才成立（新公司）'));
  console.log('  資本額合格的：', top(setupGap));
  const ind = new Map(); ok.forEach((h) => cnt(ind, String(h.code).slice(0, 2))); console.log('  稅籍行業前兩碼:', top(ind, 20));
  const pri = ok.filter((h) => /^(4[1-3]|4[56]|26[1-9]|27[12]|2928|7112)/.test(h.code)); console.log(`  優先行業（工程 41-43／批發 45-46／AI 硬體）${pri.length} 家`);

  // 驗證：同一戶擠幾家（商務中心）、跟變更清冊「公司所在地／遷址／遷入」對得上幾家、電話
  const per = new Map(); H.forEach((h) => cnt(per, h.unit));
  const crowd = ok.filter((h) => per.get(h.unit) >= 3).length;
  console.log(`  驗證：同一戶有 3 家以上公司（像商務中心）${crowd} 家；扣掉後 ${ok.length - crowd} 家`);
  const moved = new Map();
  for (const dir of (await fs.readdir('leads')).filter((d) => /^1\d{4}$/.test(d))) {
    for (const f of (await fs.readdir(`leads/${dir}`)).filter((f) => /(臺北市|新北市|桃園市)-change\.csv$/.test(f))) {
      const t = parseCsv(await fs.readFile(`leads/${dir}/${f}`, 'utf8')); const hh = t[0].map((x) => x.replace(/^﻿/, ''));
      const iId = hh.indexOf('統一編號'); const iWhy = hh.indexOf('案由或變更事項'); const iDate = hh.indexOf('核准變更日期');
      t.slice(1).forEach((r) => { if (/所在地|遷址|遷入/.test(r[iWhy] || '')) { const ym = dealYm(r[iDate]); if (!moved.has(r[iId]) || ym > moved.get(r[iId])) moved.set(r[iId], ym); } });
    }
  }
  console.log(`  變更清冊（11505～11510 北北桃）有遷址的公司 ${moved.size} 家`);
  const gaps = new Map(); let mv = 0; const mvList = [];
  ok.forEach((h) => { if (!moved.has(h.id)) return; mv += 1; const g = mdiff(h.ym, moved.get(h.id)); cnt(gaps, g < -3 ? '遷址早於租約3月以上' : g <= 6 ? '租約前後3月內～租後6月內遷址' : '租後6月以上才遷址'); if (g >= -3 && g <= 6 && per.get(h.unit) < 3) mvList.push(h); });
  console.log(`  資本額合格的 ${ok.length} 家中，變更清冊有遷址 ${mv} 家：`, top(gaps));
  console.log(`  ⇒ 租約前後遷址、非商務中心：${mvList.length} 家；10 年內 ${mvList.filter((h) => yr(h) >= 2016).length}；面積 ≥50 坪 ${mvList.filter((h) => h.area >= 165).length}；優先行業 ${mvList.filter((h) => /^(4[1-3]|4[56]|26[1-9]|27[12]|2928|7112)/.test(h.code)).length}`);
  const phones = new Set((await fs.readFile('leads/trade/phones.csv', 'utf8')).split(/\r?\n/).map((l) => l.split(',')[0].replace(/^﻿/, '')));
  console.log(`  電話（貿易署電話表）：合格 ${ok.filter((h) => phones.has(h.id)).length} / ${ok.length}；遷址那批 ${mvList.filter((h) => phones.has(h.id)).length} / ${mvList.length}`);
  const tot = ok.filter((h) => mdiff(h.ym, '202612') <= 12).length; console.log(`  合格的租約在最近 12 個月內 ${tot} 家`);
  { const A = new Set(ok.filter((h) => yr(h) >= 2016).map((h) => h.id)); const B = new Set(ok.filter((h) => /^(4[1-3]|4[56]|26[1-9]|27[12]|2928|7112)/.test(h.code)).map((h) => h.id)); const C = new Set(ok.filter((h) => per.get(h.unit) < 3).map((h) => h.id));
    const and = (x, y) => [...x].filter((i) => y.has(i)).length; const yrs = new Map(); ok.forEach((h) => cnt(yrs, String(yr(h)).slice(0, 3)));
    console.log(`  核對：10年內 ${A.size}、優先行業 ${B.size}、非商務中心 ${C.size}；10年內∩優先 ${and(A, B)}、10年內∩非商務 ${and(A, C)}、優先∩非商務 ${and(B, C)}；成立年代 ${top(yrs)}`); }
  const ar = ok.map((h) => h.area).sort((a, b) => a - b); if (ar.length) console.log('  租的面積中位（平方公尺）', ar[ar.length >> 1]);

}
main().catch((e) => { console.error(e); process.exit(1); });

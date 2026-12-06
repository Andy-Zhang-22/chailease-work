/**
 * 探路（不合併）：近三年 實價登錄 租賃／買賣（辦公室、商業、廠辦）× 稅籍地址 × 遷址（變更清冊＋商工登記最近核准變更日）。只印統計。
 */
import fs from 'node:fs/promises';
import readline from 'node:readline';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { zipEntries, zipRead } from './fetch-nhi.mjs';
import { parseCsv } from './fetch-factory.mjs';
import { parseLine } from './fetch-einv.mjs';
import { dealYm, recentSeasons, isFactoryDeal, sameUnit } from './lvr.mjs';
import { unitKey, isOfficeLease, moveMatcher, mergeChangeDirs } from './office-move.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const CITY = { 臺北市: 'a', 新北市: 'f', 桃園市: 'h' };
const LVR = (s) => `https://plvr.land.moi.gov.tw/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`;
const now = new Date(); const ago = (ym) => (now.getFullYear() - +ym.slice(0, 4)) * 12 + (now.getMonth() + 1 - +ym.slice(4, 6));
const cnt = (m, k) => m.set(k, (m.get(k) || 0) + 1);
const top = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join('  ');
const PRI = /^(4[1-3]|4[56]|26[1-9]|27[12]|2928|7112)/;

async function getZip(s) {
  for (let i = 0; i < 3; i++) {
    try { const res = await fetch(LVR(s), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120000) }); const buf = Buffer.from(await res.arrayBuffer()); if (res.ok && buf.length > 1000) return buf; if (res.ok) return null; } catch (e) { console.log(`  ${s} 第 ${i + 1} 次：${e.message}`); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return null;
}

async function main() {
  const rent = []; const buy = []; const facRent = [];
  for (const s of recentSeasons(13)) {
    const buf = await getZip(s); if (!buf) { console.log(`${s}: 沒資料`); continue; }
    const ents = zipEntries(buf); let a = 0; let b = 0;
    for (const [city, L] of Object.entries(CITY)) {
      for (const [suf, dateCol, priceCol] of [['c', '租賃年月日', '總額元'], ['a', '交易年月日', '總價元']]) {
        const e = ents.find((x) => x.name.toLowerCase() === `${L}_lvr_land_${suf}.csv`); if (!e) continue;
        const t = parseCsv(zipRead(buf, e).toString('utf8')); const h = t[0].map((x) => x.trim()); const g = (r, n) => String(r[h.indexOf(n)] ?? '').trim();
        t.slice(1).forEach((r) => {
          if (r.length < 10 || /^[A-Za-z]/.test(r[0] || '')) return;
          const d = { loc: g(r, '土地位置建物門牌'), type: g(r, '建物型態'), use: g(r, '主要用途') };
          const addr = `${city}${d.loc.replace(/^(新北市|臺北市|台北市|桃園市)/, '')}`; const ym = dealYm(g(r, dateCol)); const k = unitKey(addr);
          if (!k || !ym || ago(ym) > 36) return;
          const x = { addr, ym, rent: Number(g(r, priceCol)) || 0, area: (Number(g(r, '建物總面積平方公尺') || g(r, '建物移轉總面積平方公尺')) || 0) / 3.30579, k, city };
          if (suf === 'c' && isFactoryDeal(d) && city !== '桃園市') facRent.push(x);
          const office = suf === 'c' ? isOfficeLease(d) : (/商業|辦公|事務所|店舖|店鋪|一般服務|研究發展|工商/.test(d.use) || /辦公商業|店面|廠辦/.test(d.type));
          if (!office) return;
          if (suf === 'c') { rent.push(x); a += 1; } else { buy.push(x); b += 1; }
        });
      }
    }
    console.log(`${s}: 辦公室／商業租約 ${a}、買賣（含廠辦）${b}`);
  }
  const moves = new Map(); const periods = await mergeChangeDirs(moves, ['leads']);
  console.log(`遷址紀錄（變更清冊 ${periods.join(',')}）${moves.size} 家`);
  const mR = moveMatcher(rent, moves); const mB = moveMatcher(buy, moves, { after: 12 });
  const res = await fetch('https://eip.fia.gov.tw/data/BGMOPEN1.csv', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20 * 60000) });
  const rl = readline.createInterface({ input: Readable.fromWeb(res.body) });
  const caps = new Map();
  for await (const line of rl) { const c = parseLine(line); if (c.length < 10) continue; mR.see(c); mB.see(c); }
  const { Registry } = createRequire(import.meta.url)('../tests/load.js').loadModules(['registry'], { fetch: (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA }, signal: init.signal || AbortSignal.timeout(30000) }) });
  let fails = 0; const chg = new Map();
  const lookup = async (id) => {
    const r = await Registry.lookupCompany({ taxId: id }, { useMirror: true });
    if (!r || !r.ok || !r.data) { fails += 1; return null; }
    const m = String(r.data.regChanged || '').match(/^(\d{4})\/(\d{1,2})/);
    const out = { address: r.data.address || '', changeYm: m ? `${m[1]}${m[2].padStart(2, '0')}` : '' }; chg.set(id, out.changeYm); return out;
  };
  const lookupIf = (c) => (Number(String(c[4] || '').replace(/\D/g, '')) || 0) >= 3000000;
  const phones = new Set((await fs.readFile('leads/trade/phones.csv', 'utf8')).split(/\r?\n/).map((l) => l.split(',')[0].replace(/^﻿/, '')));
  for (const [name, m] of [['租辦公室', mR], ['買辦公室／廠辦', mB]]) {
    const t0 = Date.now(); fails = 0;
    const r = await m.result({ lookup, lookupIf, concurrency: 6 });
    const H = [...r.by.entries()].map(([id, x]) => ({ id, ...x, cap: Number(String(x.cells[4] || '').replace(/\D/g, '')) || 0, yr: (+String(x.cells[5] || '').slice(0, 3) || 0) + 1911, code: x.cells[8] || '' }));
    const ok = H.filter((h) => h.cap >= 5e6 && h.cap < 5e8);
    const city = new Map(); ok.forEach((h) => cnt(city, h.address.slice(0, 3)));
    const age = new Map(); ok.forEach((h) => cnt(age, ago(h.ym) <= 18 ? '近18月' : '19～36月'));
    console.log(`\n== ${name}（近 36 個月）：同一戶的公司 ${r.cand} 筆；商務中心 ${r.crowded}；遷址紀錄對到 ${r.viaReg}；查商工登記 ${r.asked} 家（查不到 ${fails}）對到 ${r.viaApi}；沒對到 ${r.noMove}；${Math.round((Date.now() - t0) / 1000)} 秒`);
    console.log(`   ⇒ ${H.length} 家；資本額 500 萬～5 億 ${ok.length}（成立 10 年內 ${ok.filter((h) => h.yr >= 2016).length}、優先行業 ${ok.filter((h) => PRI.test(h.code)).length}、雙北電話表有 ${ok.filter((h) => phones.has(h.id)).length}）`);
    console.log(`     縣市 ${top(city)}；${top(age)}`);
    // 準度：最近核准變更日落在變更清冊涵蓋的月份（202605～202610）的，清冊上有沒有記遷址
    const covered = H.filter((h) => chg.has(h.id) && chg.get(h.id) >= '202605' && chg.get(h.id) <= '202610' && !(moves.get(h.id)));
    const coveredAll = H.filter((h) => chg.has(h.id) && chg.get(h.id) >= '202605' && chg.get(h.id) <= '202610');
    console.log(`     準度核對：商工登記對到、最近變更在 202605～202610 的 ${coveredAll.length} 家，清冊上有遷址 ${coveredAll.length - covered.length} 家、沒有 ${covered.length} 家`);
    const ar = ok.map((h) => h.area).sort((a, b) => a - b); const pr = ok.map((h) => h.rent).sort((a, b) => a - b);
    if (ok.length) console.log(`     坪數中位 ${Math.round(ar[ar.length >> 1])}；${name === '租辦公室' ? '月租' : '總價'}中位 ${pr[pr.length >> 1]}`);
  }
  // 剛租廠房近三年
  const reg = parseCsv(await fs.readFile('leads/factory/registry.csv', 'utf8')); const rh = reg[0];
  const fac = reg.slice(1).map((r) => ({ id: r[rh.indexOf('統一編號')], addr: r[rh.indexOf('工廠地址')], ym: dealYm(r[rh.indexOf('工廠登記核准日期')]) }));
  const fk = new Map(); fac.forEach((f) => { const k = unitKey(f.addr); if (k) { if (!fk.has(k)) fk.set(k, []); fk.get(k).push(f); } });
  const fr = new Map();
  facRent.forEach((d) => (fk.get(d.k) || []).forEach((f) => { if (!f.ym || !sameUnit(d.addr, f.addr)) return; const x = (+f.ym.slice(0, 4) - +d.ym.slice(0, 4)) * 12 + (+f.ym.slice(4) - +d.ym.slice(4)); if (x >= 0 && x <= 12) { const p = fr.get(f.id); if (!p || d.ym > p) fr.set(f.id, d.ym); } }));
  const by = new Map(); fr.forEach((ym) => cnt(by, ago(ym) <= 18 ? '近18月' : '19～36月'));
  console.log(`\n== 剛租廠房近三年：${fr.size} 家（${top(by)}）`);
}
main().catch((e) => { console.error(e); process.exit(1); });

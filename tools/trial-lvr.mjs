/**
 * 試算（不進系統）：實價登錄的廠房／廠辦買賣 × 工廠登記地址，看對得上幾家、準不準。
 * 只印統計與地址（地址是公開登記資料），不印公司名稱。
 * 用法：node tools/trial-lvr.mjs --seasons 114S4,115S1,115S2,115S3
 */
import { zipEntries, zipRead, inCity } from './fetch-nhi.mjs';
import { parseCsv, rocDate } from './fetch-factory.mjs';
import fs from 'node:fs/promises';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const SEASONS = opt('seasons', '114S4,115S1,115S2,115S3').split(',');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const FACTORY_ZIP = 'https://serv.gcis.nat.gov.tw/RDownLoad/Data/statistical/%E7%94%9F%E7%94%A2%E4%B8%AD%E5%B7%A5%E5%BB%A0%E6%B8%85%E5%86%8A.zip';
const CITY_FILES = { F: '新北市', A: '臺北市' };
const out = [];
const log = (...a) => { const s = a.join(' '); console.log(s); out.push(s); };

async function get(url) {
  for (let i = 0; i < 3; i++) { try { return await get1(url); } catch (e) { log(`  第 ${i + 1} 次失敗：${e.message}`); await new Promise((r) => setTimeout(r, 20000)); } }
  throw new Error(`抓不到 ${url}`);
}
async function get1(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(600000), redirect: 'follow' });
  const b = Buffer.from(await r.arrayBuffer());
  log(`GET ${url} → HTTP ${r.status}, ${b.length.toLocaleString()} bytes, ${r.headers.get('content-type')}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return b;
}
const decode = (b) => { const u = b.toString('utf8'); if (u.includes('鄉鎮市區') || u.includes('土地')) return u; return new TextDecoder('big5').decode(b); };

const CN = { 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const cnNum = (s) => { // 二十三 → 23
  if (/^\d+$/.test(s)) return +s;
  let n = 0; let cur = 0;
  for (const c of s) { if (c === '十') { n += (cur || 1) * 10; cur = 0; } else if (c === '百') { n += (cur || 1) * 100; cur = 0; } else if (c in CN) cur = CN[c]; }
  return n + cur;
};
/** 地址 → { dist, street, no, key }；key 只到「號」（含之 N），不含樓層 */
export function addrKey(a) {
  let s = String(a || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '').replace(/台/g, '臺').replace(/（/g, '(').replace(/）/g, ')');
  s = s.replace(/\(.*?\)/g, '');
  s = s.replace(/^(新北市|臺北市)/, '');
  const dm = s.match(/^(.{1,3}?[區])/); if (!dm) return null; const dist = dm[1]; s = s.slice(dist.length);
  s = s.replace(/^[^路街道巷]{1,4}里(?=[^路街])/, '').replace(/^\d+鄰/, '').replace(/^[^路街道]{1,4}里\d*鄰?/, (m) => (/[路街]/.test(m) ? m : ''));
  s = s.replace(/(\d+|[一二三四五六七八九十]+)段/g, (m, n) => `${cnNum(n)}段`);
  const m = s.match(/^(.*?)(\d+)(?:之(\d+))?號(?:之(\d+))?/);
  if (!m) return null;
  const street = m[1].replace(/\d+鄰/, '').replace(/^[^路街道]{1,6}工業區/, '');
  const sub = m[3] || m[4] || '';
  return { dist, street, no: m[2], sub, key: `${dist}|${street}|${m[2]}${sub ? `-${sub}` : ''}`, keyNoSub: `${dist}|${street}|${m[2]}` };
}

/** 地址裡的樓層 → Set('8-2','8')；沒寫樓層回空 Set */
export function floorsOf(a) {
  const t = String(a || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/號之\d+/, '號');
  const out = new Set(); const re = /(地下)?([0-9一二三四五六七八九十]+)[樓層](?:之([0-9一二三四五六七八九十]+))?/g; let m;
  const after = t.slice(t.indexOf('號') + 1);
  while ((m = re.exec(after))) { const n = `${m[1] ? 'B' : ''}${cnNum(m[2])}`; out.add(m[3] ? `${n}-${cnNum(m[3])}` : n); out.add(`F${n}`); }
  return out;
}
async function main() {
  // 1. 工廠登記：新北、臺北全部生產中
  let ft;
  try { const fz = await get1(FACTORY_ZIP); const fe = zipEntries(fz).find((e) => /\.csv$/i.test(e.name)); ft = parseCsv(zipRead(fz, fe).toString('utf8')); }
  catch (e) { // 退而用系統現有的新設工廠名單（最近 12 個月登記）
    log(`清冊抓不到，改用 leads/factory/factory.csv（只有最近 12 個月新登記的）`);
    const c = parseCsv(await fs.readFile('leads/factory/factory.csv', 'utf8'));
    ft = [['工廠地址', '統一編號', '工廠登記核准日期', '產業類別', '工廠登記狀態'], ...c.slice(1).filter((r) => r[0]).map((r) => [r[2], r[0], `${+r[6].slice(0, 4) - 1911}${r[6].slice(4)}01`, r[4], '生產中'])];
  }
  const fh = ft[0].map((h) => h.trim());
  const ix = (n) => fh.indexOf(n);
  const factories = [];
  for (const r of ft.slice(1)) {
    const addr = (r[ix('工廠地址')] || '').trim();
    if (!inCity(addr, ['新北市', '臺北市'])) continue;
    if (r[ix('工廠登記狀態')] && !/生產中/.test(r[ix('工廠登記狀態')])) continue;
    const k = addrKey(addr); const reg = rocDate(r[ix('工廠登記核准日期')]);
    factories.push({ tax: (r[ix('統一編號')] || '').replace(/\D/g, ''), addr, k, ym: reg ? reg.ym : '', ind: r[ix('產業類別')] || '' });
  }
  const fKeyOk = factories.filter((f) => f.k);
  log(`工廠登記 新北＋臺北 生產中 ${factories.length.toLocaleString()} 家；地址能拆到「號」的 ${fKeyOk.length.toLocaleString()}（${(fKeyOk.length / factories.length * 100).toFixed(1)}%）`);
  const fBad = factories.filter((f) => !f.k).slice(0, 8).map((f) => f.addr); log(`拆不出的例子：${fBad.join(' ／ ')}`);
  const byKey = new Map(); const byKeyNoSub = new Map();
  for (const f of fKeyOk) { (byKey.get(f.k.key) || byKey.set(f.k.key, []).get(f.k.key)).push(f); (byKeyNoSub.get(f.k.keyNoSub) || byKeyNoSub.set(f.k.keyNoSub, []).get(f.k.keyNoSub)).push(f); }
  log(`工廠地址不同門牌 ${byKey.size.toLocaleString()} 個；同一門牌多家工廠的 ${[...byKey.values()].filter((v) => v.length > 1).length.toLocaleString()} 個`);

  // 2. 實價登錄
  const deals = [];
  for (const s of SEASONS) {
    let z;
    try { z = await get(`https://plvr.land.moi.gov.tw/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`); } catch (e) { log(`${s} 抓不到：${e.message}`); continue; }
    let ents; try { ents = zipEntries(z); } catch (e) { log(`${s} 不是 zip：${z.subarray(0, 200).toString()}`); continue; }
    if (s === SEASONS[0]) log(`zip 內檔名（前 20）：${ents.slice(0, 20).map((e) => e.name).join(', ')}`);
    for (const [L, city] of Object.entries(CITY_FILES)) {
      const e = ents.find((x) => x.name.toLowerCase() === `${L.toLowerCase()}_lvr_land_a.csv`);
      if (!e) { log(`${s} 沒有 ${L}_lvr_land_A.csv`); continue; }
      const t = parseCsv(decode(zipRead(z, e))); const h = t[0].map((x) => x.trim());
      if (s === SEASONS[0] && L === 'F') { log(`表頭：${h.join(',')}`); }
      const g = (r, n) => (r[h.indexOf(n)] || '').trim();
      for (const r of t.slice(2)) {
        if (r.length < 5) continue;
        deals.push({ season: s, city, dist: g(r, '鄉鎮市區'), target: g(r, '交易標的'), loc: g(r, '土地位置建物門牌'), date: g(r, '交易年月日'), type: g(r, '建物型態'), use: g(r, '主要用途'),
          zone: g(r, '都市土地使用分區') + g(r, '非都市土地使用分區'), price: +g(r, '總價元') || 0, area: +g(r, '建物移轉總面積平方公尺') || 0, note: g(r, '備註'), n: g(r, '交易筆棟數') });
      }
    }
  }
  log(`實價登錄（買賣）新北＋臺北 共 ${deals.length.toLocaleString()} 筆`);
  const isFac = (d) => /工廠|廠辦/.test(d.type) || /工業|廠房|工廠/.test(d.use);
  const fac = deals.filter(isFac);
  const tally = (arr, f) => Object.entries(arr.reduce((o, d) => { const k = f(d); o[k] = (o[k] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k || '(空)'} ${v}`).join('、');
  log(`其中廠房／廠辦（建物型態或主要用途）${fac.length.toLocaleString()} 筆；建物型態：${tally(fac, (d) => d.type)}`);
  log(`交易標的：${tally(fac, (d) => d.target)}`);
  log(`廠房交易總價分布：${tally(fac, (d) => (d.price >= 1e8 ? '1億以上' : d.price >= 3e7 ? '3千萬~1億' : d.price >= 1e7 ? '1千萬~3千萬' : '1千萬以下'))}`);
  log(`區：${tally(fac, (d) => d.dist)}`);
  const landOnly = deals.filter((d) => d.target === '土地' && /工/.test(d.zone));
  log(`純土地、工業區 ${landOnly.length.toLocaleString()} 筆（只有地號，對不到門牌）；例：${landOnly.slice(0, 3).map((d) => d.loc).join(' ／ ')}`);
  const facKey = fac.map((d) => ({ ...d, k: addrKey(`${d.city}${d.loc.replace(/^(新北市|臺北市)/, '')}`) }));
  const facKeyOk = facKey.filter((d) => d.k);
  log(`廠房交易門牌能拆到「號」的 ${facKeyOk.length}/${fac.length}；拆不出的例子：${facKey.filter((d) => !d.k).slice(0, 6).map((d) => d.loc).join(' ／ ')}`);
  log(`廠房交易門牌例子：${fac.slice(0, 6).map((d) => d.loc).join(' ／ ')}`);
  log(`備註例子：${tally(fac.filter((d) => d.note), (d) => d.note.slice(0, 30))}`);

  // 3. 比對
  const hitsExact = []; const hitsLoose = [];
  for (const d of facKeyOk) {
    const ex = byKey.get(d.k.key); if (ex) { hitsExact.push({ d, fs: ex }); continue; }
    const lo = byKeyNoSub.get(d.k.keyNoSub); if (lo) hitsLoose.push({ d, fs: lo });
  }
  const uniq = (hs) => new Set(hs.flatMap((h) => h.fs.map((f) => f.tax))).size;
  log(`\n=== 比對結果 ===`);
  log(`門牌完全相同（到號、之幾）：${hitsExact.length} 筆交易 → ${uniq(hitsExact)} 家公司（統編）`);
  log(`只差「之幾」：${hitsLoose.length} 筆交易 → ${uniq(hitsLoose)} 家`);
  const dYm = (d) => { const t = d.date.replace(/\D/g, ''); return t.length >= 6 ? `${+t.slice(0, t.length - 4) + 1911}${t.slice(-4, -2)}` : ''; };
  const after = hitsExact.filter((h) => h.fs.some((f) => f.ym >= dYm(h.d)));
  log(`其中工廠登記日在交易後（買了才登記＝很可能買方就是這家）：${after.length} 筆 → ${uniq(after.map((h) => ({ ...h, fs: h.fs.filter((f) => f.ym >= dYm(h.d)) })))} 家`);
  log(`工廠登記早於交易（原本就在這裡生產，買方可能是它，也可能是房東換人、或它賣掉）：${hitsExact.length - after.length} 筆`);
  const multi = hitsExact.filter((h) => h.fs.length > 1).length; log(`一筆交易對到多家工廠（同門牌多家）：${multi} 筆`);
  // 樓層也要對：同一棟廠辦大樓不同樓層不算
  const lvl = (h) => {
    const df = floorsOf(h.d.loc);
    let best = 0; // 3=樓層＋之幾都同 2=同樓層 1=只同門牌
    for (const f of h.fs) { const ff = floorsOf(f.addr);
      if (!df.size) { if (!ff.size || ff.has('1') || ff.has('F1')) best = Math.max(best, 3); continue; }
      if ([...df].some((x) => !x.startsWith('F') && ff.has(x))) best = Math.max(best, 3); else if ([...df].some((x) => x.startsWith('F') && ff.has(x))) best = Math.max(best, 2); else best = Math.max(best, 1); }
    return best; };
  const gap = (h) => h.fs.map((f) => { const a = dYm(h.d); return (+f.ym.slice(0, 4) - +a.slice(0, 4)) * 12 + (+f.ym.slice(4) - +a.slice(4)); });
  for (const L of [3, 2, 1]) { const hs = hitsExact.filter((h) => lvl(h) === L); log(`樓層比對 ${['', '只同棟不同樓', '同樓層、之幾不同', '同一戶（同樓層同之幾，或整棟透天）'][L]}：${hs.length} 筆 → ${uniq(hs)} 家`); }
  const strict = hitsExact.filter((h) => lvl(h) === 3 && gap(h).some((g) => g >= 0 && g <= 36));
  const before = hitsExact.filter((h) => lvl(h) === 3 && !strict.includes(h));
  log(`同一戶但工廠先登記、後成交（原本租、後來買下，或房東賣給別人）：${before.length} 筆 → ${uniq(before)} 家`);
  const byYear = {}; strict.forEach((h) => { const y = dYm(h.d).slice(0, 4); byYear[y] = (byYear[y] || 0) + 1; }); log(`★ 依成交年：${JSON.stringify(byYear)}`);
  log(`★ 同一戶＋工廠在買後 0～36 個月內登記：${strict.length} 筆 → ${uniq(strict)} 家（總價：${strict.map((h) => Math.round(h.d.price / 1e4)).sort((a, b) => a - b).join('、')} 萬）`);
  log(`  其中建物型態：${tally(strict, (h) => h.d.type)}；親友特殊關係交易 ${strict.filter((h) => /親友|特殊關係/.test(h.d.note)).length} 筆、含租約 ${strict.filter((h) => /租約/.test(h.d.note)).length} 筆`);
  log(`  買到登記相隔月數：${strict.map((h) => Math.min(...gap(h).filter((g) => g >= 0))).sort((a, b) => a - b).join(',')}`);
  log(`\n★ 樣本：`); for (const h of strict.slice(0, 25)) log(`[${h.d.date} ${h.d.type} ${Math.round(h.d.price / 1e4)}萬 ${h.d.note.slice(0, 12)}] ${h.d.loc} ⇄ ${h.fs.map((f) => `${f.addr}（${f.ym}）`).join('；')}`);
  log(`\n=== 對中的樣本（交易門牌 ⇄ 工廠登記地址；不列公司名）===`);
  for (const h of [...after.slice(0, 15), ...hitsExact.filter((x) => !after.includes(x)).slice(0, 15)]) {
    log(`[${h.d.date} ${h.d.type}/${h.d.use} 總價${Math.round(h.d.price / 1e4)}萬 ${h.d.n}] ${h.d.loc} ⇄ ${h.fs.map((f) => `${f.addr}（登記${f.ym}，${f.ind.slice(0, 10)}）`).join('；')}`);
  }
  log(`\n只差之幾樣本：`); for (const h of hitsLoose.slice(0, 8)) log(`${h.d.loc} ⇄ ${h.fs.map((f) => f.addr).join('；')}`);
  // 系統現有「新設工廠」名單（最近 12 個月登記）有幾家對中
  try {
    const cur = parseCsv(await fs.readFile('leads/factory/factory.csv', 'utf8')).slice(1).map((r) => r[0]);
    const hitTax = new Set(hitsExact.flatMap((h) => h.fs.map((f) => f.tax)));
    log(`\n系統「新設工廠」名單 ${cur.length} 家，其中對中廠房買賣的 ${cur.filter((t) => hitTax.has(t)).length} 家`);
  } catch (e) { log(e.message); }
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${out.join('\n')}\n\`\`\`\n`);
}
main().catch((e) => { console.error(e); process.exit(1); });

// 一次性探路：只印網址狀態、zip 檔名、北北桃 a／c 筆數、編號與日期範圍
import { zipEntries, zipRead } from './fetch-nhi.mjs';
import { parseCsv } from './fetch-factory.mjs';
const UA = 'Mozilla/5.0';
const urls = [
  'https://plvr.land.moi.gov.tw/DownloadSeason?season=115S3&type=zip&fileName=lvr_landcsv.zip',
  'https://plvr.land.moi.gov.tw/Download?type=zip&fileName=lvr_landcsv.zip',
  'https://plvr.land.moi.gov.tw/DownloadHistory?type=history&fileName=20261201',
  'https://plvr.land.moi.gov.tw/DownloadHistory?type=history&fileName=20261121',
  'https://plvr.land.moi.gov.tw/DownloadHistory?type=history&fileName=20261011',
  'https://plvr.land.moi.gov.tw/DownloadHistory?type=history&fileName=20261001',
];
const ids3 = new Set();
for (const u of urls) {
  try {
    const res = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(300000) });
    const buf = Buffer.from(await res.arrayBuffer());
    console.log(`\n${u} → HTTP ${res.status} ${res.headers.get('content-type')} ${buf.length} bytes`);
    if (buf.length < 1000) { console.log('  內容：', buf.toString('utf8').slice(0, 200).replace(/\s+/g, ' ')); continue; }
    let ents; try { ents = zipEntries(buf); } catch (e) { console.log('  不是 zip：', buf.toString('utf8').slice(0, 120)); continue; }
    console.log('  檔數', ents.length, '例：', ents.slice(0, 6).map((e) => e.name).join(' '));
    for (const n of ['a_lvr_land_a.csv', 'f_lvr_land_a.csv', 'h_lvr_land_a.csv', 'a_lvr_land_c.csv', 'f_lvr_land_c.csv', 'h_lvr_land_c.csv']) {
      const e = ents.find((x) => x.name.toLowerCase() === n); if (!e) { console.log(`  ${n} 沒有`); continue; }
      const t = parseCsv(zipRead(buf, e).toString('utf8')); const h = t[0].map((x) => String(x).trim());
      const di = h.indexOf(n.endsWith('_c.csv') ? '租賃年月日' : '交易年月日'); const ii = h.indexOf('編號');
      const rows = t.slice(2); const ds = rows.map((r) => String(r[di] || '').trim()).filter(Boolean).sort();
      let dup = 0; for (const r of rows) { const id = String(r[ii] || '').trim(); if (u.includes('115S3')) ids3.add(id); else if (ids3.has(id)) dup++; }
      console.log(`  ${n}：${rows.length} 筆，日期 ${ds[0]}～${ds[ds.length - 1]}，中位 ${ds[Math.floor(ds.length / 2)]}，編號欄 ${ii >= 0 ? '有' : '沒有'}${u.includes('115S3') ? '' : `，跟 115S3 重複 ${dup}`}`);
    }
  } catch (e) { console.log(`${u} → ${e.message}`); }
}

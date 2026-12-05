// 一次性探路（看完就刪）：排除訊號的公開資料有哪些、欄位與筆數。只印標題、機關、欄位、筆數，不印任何一列內容。
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const IDS = (process.env.IDS || '').split(/[ ,]+/).filter(Boolean);
const QS = (process.env.QS || '').split(',').map((s) => s.trim()).filter(Boolean);
const get = async (u, ms = 60000) => fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
async function meta(id) {
  try {
    const r = await get(`https://data.gov.tw/api/v2/rest/dataset/${id}`);
    if (!r.ok) { console.log(`#${id} 詮釋資料 HTTP ${r.status}`); return; }
    const j = (await r.json()).result || {};
    console.log(`#${id}｜${j.title}｜${j.publisher || j.agency || ''}｜更新：${j.updateFrequency || j.accrualPeriodicity || ''}｜欄位說明：${String(j.fieldDescription || j.columnDescription || '').slice(0, 200).replace(/\s+/g, ' ')}`);
    const dist = (j.distribution || []).slice(0, 2);
    for (const d of dist) {
      const url = d.resourceDownloadUrl || d.downloadURL; const fmt = d.resourceFormat || d.format;
      if (!url) continue;
      try {
        const rr = await get(url, 90000);
        const t = await rr.text();
        const lines = t.replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim());
        const head = /csv/i.test(String(fmt)) ? lines[0].slice(0, 300) : t.slice(0, 160).replace(/[\r\n]+/g, ' ').replace(/[一-鿿]{2,}(股份有限公司|有限公司)/g, '○○公司');
        console.log(`   ${fmt}｜HTTP ${rr.status}｜${lines.length} 行｜表頭：${head}｜有統編欄：${/統一編號|統編/.test(lines[0] || '')}`);
      } catch (e) { console.log(`   ${fmt}｜下載失敗 ${e.message}`); }
    }
  } catch (e) { console.log(`#${id} 失敗 ${e.message}`); }
}
async function search(q) {
  for (const u of [`https://data.gov.tw/api/v2/rest/dataset?q=${encodeURIComponent(q)}`, `https://data.gov.tw/api/v2/rest/dataset/search?q=${encodeURIComponent(q)}`]) {
    try {
      const r = await get(u); const t = await r.text();
      console.log(`搜尋「${q}」${u.includes('/search') ? '(search)' : ''} HTTP ${r.status}｜${t.slice(0, 300).replace(/\s+/g, ' ')}`);
    } catch (e) { console.log(`搜尋「${q}」失敗 ${e.message}`); }
  }
}
for (const q of QS) await search(q);
for (const id of IDS) await meta(id);

// 一次性探路（看完就刪）：排除訊號的公開資料，第二輪。只印欄位名、筆數、統計，不印任何一列內容。
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const get = async (u, ms = 90000) => fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
const metaOf = async (id) => ((await (await get(`https://data.gov.tw/api/v2/rest/dataset/${id}`)).json()).result || {});
const csvRows = (t) => { const L = t.replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim()); const head = L[0].split(','); return L.slice(1).map((l) => { const c = l.split(','); const o = {}; head.forEach((h, i) => { o[h.trim()] = c[i] || ''; }); return o; }); };
{
  const j = await metaOf(5988);
  console.log('#5988 機關欄位：', Object.keys(j).join(','), '｜', JSON.stringify(j.publisherOrgName || j.publisher || j.organization || '').slice(0, 80));
  const d = (j.distribution || [])[0]; const t = await (await get(d.resourceDownloadUrl)).text(); const o = JSON.parse(t);
  const list = (o.Rvlmd_List && o.Rvlmd_List.Rvlmd) || [];
  console.log('#5988 筆數', list.length, '｜欄位', Object.keys(list[0] || {}).join(','));
  const codeKey = Object.keys(list[0] || {}).find((k) => /Code|Id|No/i.test(k) && list.some((x) => /^\d{8}$/.test(String(x[k]))));
  console.log('#5988 像統編的欄位', codeKey, '｜8 碼的筆數', list.filter((x) => /^\d{8}$/.test(String(x[codeKey] || ''))).length);
  const endKey = Object.keys(list[0] || {}).find((k) => /End|Expir|Until|Stop/i.test(k));
  console.log('#5988 期限欄位', endKey, '｜例：', String((list[0] || {})[endKey] || '').slice(0, 20));
}
for (const id of [29235, 176868]) {
  const j = await metaOf(id);
  console.log(`#${id}`, j.title, '｜機關', JSON.stringify(j.publisherOrgName || j.publisher || '').slice(0, 60), '｜更新', JSON.stringify(j.updateFrequency || '').slice(0, 60));
  for (const d of (j.distribution || []).slice(0, 3)) {
    const t = await (await get(d.resourceDownloadUrl)).text(); const rows = csvRows(t);
    const k = Object.keys(rows[0] || {}).find((x) => /條款/.test(x)); const nk = Object.keys(rows[0] || {}).find((x) => /名稱/.test(x));
    const wage = rows.filter((r) => /第\s*2[23]\s*條/.test(r[k] || '')).length;
    const lb = rows.filter((r) => /勞動基準法/.test(r[k] || '')).length;
    const corp = rows.filter((r) => /公司/.test(r[nk] || '')).length;
    const city = {}; rows.forEach((r) => { const m = String(r['備註'] || '').match(/(新北|臺北|台北|桃園)/); if (m) city[m[1]] = (city[m[1]] || 0) + 1; });
    console.log(`   ${d.resourceDescription || ''}｜${rows.length} 列｜勞基法 ${lb}｜第22、23條（工資）${wage}｜名稱有「公司」${corp}｜備註提到縣市 ${JSON.stringify(city)}`);
  }
}

// 一次性探路（看完就刪）第三輪：只印欄位名、筆數、統計。
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const get = async (u, ms = 120000) => fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
const metaOf = async (id) => ((await (await get(`https://data.gov.tw/api/v2/rest/dataset/${id}`)).json()).result || {});
const parseLine = (line) => { const out = []; let cur = ''; let q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const csvRows = (t) => { const L = t.replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim()); const head = parseLine(L[0]).map((h) => h.trim()); return { head, rows: L.slice(1).map((l) => { const c = parseLine(l); const o = {}; head.forEach((h, i) => { o[h] = c[i] || ''; }); return o; }) }; };
{
  const j = await metaOf(5988); const d = (j.distribution || [])[0]; const o = JSON.parse(await (await get(d.resourceDownloadUrl)).text());
  const list = (o.Rvlmd_List && o.Rvlmd_List.Rvlmd) || [];
  const eight = list.filter((x) => /^\d{8}$/.test(String(x.Corporation_Number || ''))).length;
  const nowRoc = (new Date().getFullYear() - 1911) * 10000 + (new Date().getMonth() + 1) * 100 + new Date().getDate();
  const active = list.filter((x) => Number(String(x.Expire_Date || '').slice(0, 7)) >= nowRoc).length;
  console.log(`#5988 ${list.length} 筆｜Corporation_Number 8 碼 ${eight}｜還沒到期 ${active}｜Corporation_Country 例 ${[...new Set(list.map((x) => x.Corporation_Country))].slice(0, 5).join('/')}｜其他欄位 ${Object.keys(list[0] || {}).slice(17).join(',')}`);
}
for (const id of [121435, 123116, 91306]) {
  try {
    const j = await metaOf(id);
    console.log(`#${id} ${j.title}｜更新 ${JSON.stringify(j.updateFrequency || '').slice(0, 60)}｜檔 ${(j.distribution || []).length}`);
    for (const d of (j.distribution || []).slice(0, 2)) {
      const r = await get(d.resourceDownloadUrl); const buf = Buffer.from(await r.arrayBuffer());
      let t = buf.toString('utf8'); if (/�/.test(t.slice(0, 200))) t = new TextDecoder('big5').decode(buf);
      if (!/csv/i.test(String(d.resourceFormat))) { console.log(`   ${d.resourceFormat}｜${t.length} 字`); continue; }
      const { head, rows } = csvRows(t);
      const k = head.find((x) => /條款|法條|違反法令/.test(x)); const nk = head.find((x) => /名稱/.test(x));
      const wage = rows.filter((r) => /第\s*2[23]\s*條/.test(r[k] || '')).length;
      const corp = rows.filter((r) => /公司/.test(r[nk] || '')).length;
      const dk = head.find((x) => /處分日期|公告日期|日期/.test(x));
      const years = {}; rows.forEach((r) => { const m = String(r[dk] || '').match(/^(\d{2,4})/); if (m) years[m[1]] = (years[m[1]] || 0) + 1; });
      console.log(`   ${d.resourceFormat}｜表頭 ${head.join(',').slice(0, 200)}｜${rows.length} 列｜第22、23條 ${wage}｜公司 ${corp}｜統編欄 ${head.some((h) => /統一編號|統編/.test(h))}｜年份 ${JSON.stringify(years).slice(0, 160)}`);
    }
  } catch (e) { console.log(`#${id} 失敗 ${e.message}`); }
}

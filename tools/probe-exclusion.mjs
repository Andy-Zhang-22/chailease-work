// 一次性探路（看完就刪）第四輪：只印欄位名、筆數、統計。
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const get = async (u, ms = 120000) => fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
const metaOf = async (id) => ((await (await get(`https://data.gov.tw/api/v2/rest/dataset/${id}`)).json()).result || {});
const parseLine = (line) => { const out = []; let cur = ''; let q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const csvRows = (t) => { const L = t.replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim()); const head = parseLine(L[0]).map((h) => h.trim()); return { head, rows: L.slice(1).map((l) => { const c = parseLine(l); const o = {}; head.forEach((h, i) => { o[h] = c[i] || ''; }); return o; }) }; };
{
  const id = 123116; const j = await metaOf(id);
  for (const d of (j.distribution || []).slice(0, 2)) {
    const r = await get(d.resourceDownloadUrl); const buf = Buffer.from(await r.arrayBuffer());
    let t = buf.toString('utf8'); if (/�/.test(t.slice(0, 200))) t = new TextDecoder('big5').decode(buf);
    if (!/csv/i.test(String(d.resourceFormat))) { console.log(`#${id} ${d.resourceFormat}｜${t.length} 字`); continue; }
    const { head, rows } = csvRows(t);
    const pat = (s) => String(s || '').replace(/\d/g, '9').replace(/[A-Za-z]/g, 'a').slice(0, 20);
    const cnt = (f) => { const m = {}; rows.forEach((r) => { const k = f(r); m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12); };
    console.log(`#${id} ${rows.length} 列`);
    console.log(' id 格式', JSON.stringify(cnt((r) => pat(r.id))));
    console.log(' date 格式', JSON.stringify(cnt((r) => pat(r.date))));
    console.log(' law 前 12', JSON.stringify(cnt((r) => String(r.law || '').slice(0, 40))));
    console.log(' name 含公司', rows.filter((r) => /公司/.test(r.name || '')).length, '含 ** 遮', rows.filter((r) => /\*|○|Ｏ/.test(r.name || '')).length);
    console.log(' 22/23 寬鬆', rows.filter((r) => /2[23]/.test(r.law || '')).length);
  }
}

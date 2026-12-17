#!/usr/bin/env node
// 一次性探路（看完就刪）：只印欄位、筆數、統計，不印公司名。
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const get = (u, o = {}) => fetch(u, { headers: { 'User-Agent': UA, ...(o.headers || {}) }, signal: AbortSignal.timeout(o.ms || 120000), ...o });
const sec = (t) => console.log(`\n===== ${t} =====`);
const tryIt = async (t, f) => { sec(t); try { await f(); } catch (e) { console.log(`失敗：${e.message}${e.cause ? `（${e.cause.code || e.cause.message}）` : ''}`); } };
const mask = (s) => String(s == null ? '' : s).replace(/[\u4e00-\u9fff]/g, '○').slice(0, 40);
const shape = (v) => { const s = String(v == null ? '' : v); return /^\d+$/.test(s) ? `數字${s.length}碼` : /^[\d/\-.: ]+$/.test(s) && s ? `日期樣(${s})` : `文字${s.length}字`; };
const isCo = (s) => /公司|營造|工程|企業|商行|工業|建設|實業|土木包工/.test(String(s || ''));

async function ntpcJson(id, label, analyse) {
  await tryIt(`新北 ${label} ${id}`, async () => {
    let all = []; let page = 0;
    for (; page < 400; page += 1) {
      const r = await get(`https://data.ntpc.gov.tw/api/datasets/${id}/json?page=${page}&size=1000`);
      if (!r.ok) { console.log(`HTTP ${r.status}（第 ${page} 頁）`); break; }
      const j = await r.json();
      if (!Array.isArray(j) || !j.length) break;
      all = all.concat(j);
      if (j.length < 1000) break;
    }
    console.log(`筆數 ${all.length}，頁數 ${page + 1}`);
    if (!all.length) return;
    console.log('欄位：', Object.keys(all[0]).join(', '));
    console.log('第一筆的樣子：', Object.fromEntries(Object.entries(all[0]).map(([k, v]) => [k, shape(v)])));
    await analyse(all);
  });
}
const rocToIso = (s) => { const d = String(s || '').replace(/\D/g, ''); if (d.length === 7) return `${+d.slice(0, 3) + 1911}-${d.slice(3, 5)}-${d.slice(5, 7)}`; if (d.length === 6) return `${+d.slice(0, 2) + 1911}-${d.slice(2, 4)}-${d.slice(4, 6)}`; if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`; return ''; };
const hist = (arr) => { const m = {}; arr.forEach((x) => { m[x] = (m[x] || 0) + 1; }); return Object.fromEntries(Object.entries(m).sort()); };

await ntpcJson('6e1ce5fa-3976-4e3e-b981-83990d58502e', '營造業工程登記', async (all) => {
  const s = all.map((o) => rocToIso(o.sdate)).filter(Boolean).sort();
  console.log('開工日期範圍', s[0], '～', s[s.length - 1], '有開工日期', s.length);
  console.log('開工年份分布', hist(s.map((x) => x.slice(0, 4)).filter((y) => y >= '2022')));
  console.log('近 12 個月各月', hist(s.filter((x) => x >= '2025-12').map((x) => x.slice(0, 7))));
  const ss = all.map((o) => rocToIso(o.ssdate)).filter(Boolean).sort();
  console.log('開工登錄日期範圍', ss[0], '～', ss[ss.length - 1]);
  const recent = all.filter((o) => rocToIso(o.sdate) >= '2025-12-17');
  console.log('近一年開工', recent.length, '筆，不同公司', new Set(recent.map((o) => o.name)).size, '，名稱像公司', recent.filter((o) => isCo(o.name)).length, '，還沒竣工', recent.filter((o) => !rocToIso(o.fdate)).length);
  console.log('名稱長度分布', hist(all.slice(0, 3000).map((o) => String(o.name || '').length)));
  console.log('建照號碼的樣子', mask(all[0].number), '｜', mask(all[all.length - 1].number));
});

await ntpcJson('c1487d7b-fff1-43d3-a2ce-4716eab4d286', '建築執照存查', async (all) => {
  const has = (k) => all.filter((o) => String(o[k] || '').trim()).length;
  console.log('有承造人', has('constructor'), '有開工日期', has('commencement_date'), '有造價', has('project_cost'));
  const kind = hist(all.map((o) => (String(o.license_number || '').match(/[建使雜拆]字?/) || ['?'])[0]));
  console.log('執照種類', kind);
  const d = all.map((o) => rocToIso(o.date_licensing)).filter(Boolean).sort();
  console.log('發照日期範圍', d[0], '～', d[d.length - 1], '年份', hist(d.map((x) => x.slice(0, 4)).filter((y) => y >= '2022')));
  const c = all.map((o) => rocToIso(o.commencement_date)).filter(Boolean).sort();
  console.log('開工日期範圍', c[0], '～', c[c.length - 1], '年份', hist(c.map((x) => x.slice(0, 4)).filter((y) => y >= '2022')));
  const recent = all.filter((o) => rocToIso(o.commencement_date) >= '2025-12-17' || rocToIso(o.date_licensing) >= '2025-12-17');
  console.log('近一年發照或開工', recent.length, '；有承造人', recent.filter((o) => String(o.constructor || '').trim()).length, '；承造人像公司', recent.filter((o) => isCo(o.constructor)).length, '；不同承造人', new Set(recent.map((o) => o.constructor)).size);
  console.log('承造人的樣子', all.slice(0, 5).map((o) => mask(o.constructor)), '造價的樣子', all.slice(0, 3).map((o) => shape(o.project_cost)), '開工日期的樣子', all.slice(0, 3).map((o) => shape(o.commencement_date)));
});

await tryIt('桃園 建築執照存根 API 文件', async () => {
  for (const u of ['https://building.tycg.gov.tw/opendata/docs/a1.html', 'https://building.tycg.gov.tw/opendata/docs/', 'https://building.tycg.gov.tw/opendata/']) {
    const r = await get(u, { ms: 30000 }); const t = await r.text();
    console.log(u, r.status, t.length);
    console.log(t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 2500));
    console.log('連結：', [...t.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).slice(0, 40).join(' | '));
  }
});

await tryIt('國土署 CKAN（營造業登記、室內裝修）', async () => {
  for (const base of ['https://bmckan.cpami.gov.tw', 'http://bmckan.cpami.gov.tw']) {
    try {
      for (const q of ['營造業', '室內裝修', '開工', '建造執照']) {
        const r = await get(`${base}/api/3/action/package_search?q=${encodeURIComponent(q)}&rows=30`, { ms: 30000 });
        console.log(base, q, r.status);
        if (!r.ok) continue;
        const j = await r.json();
        console.log('  共', j.result.count);
        j.result.results.forEach((p) => console.log('  -', p.name, '｜', p.title, '｜', p.metadata_modified, '｜', (p.resources || []).map((x) => `${x.format}:${x.url}`).join(' , ').slice(0, 400)));
      }
      break;
    } catch (e) { console.log(base, '失敗', e.message, e.cause ? e.cause.code : ''); }
  }
});

await tryIt('data.gov.tw 目錄搜尋', async () => {
  for (const q of ['營造業登記', '營造業', '室內裝修', '開工', '建造執照 桃園', '建築執照 桃園', '破產', '重整', '債權人']) {
    try {
      const r = await get('https://data.gov.tw/api/front/dataset/list', { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json' }, body: JSON.stringify({ bool: [{ fulltext: { value: q } }], filter: [], page_num: 1, page_limit: 40, tids: [], sort: '_score_desc' }), ms: 30000 });
      console.log(`「${q}」`, r.status);
      if (!r.ok) continue;
      const j = await r.json();
      const list = (j.payload && j.payload.search_result) || [];
      console.log('  共', j.payload && j.payload.search_count);
      list.forEach((d) => console.log('  -', d.nid, d.title, '｜', d.agency_name, '｜', d.changed || d.updatefreq || ''));
    } catch (e) { console.log(q, '失敗', e.message); }
  }
});

await tryIt('國土署營造業資訊系統', async () => {
  for (const u of ['https://cpabm.nlma.gov.tw/', 'https://cpabm.nlma.gov.tw/cers/SearchLicForm.do', 'https://www.nlma.gov.tw/', 'https://cloudbm.nlma.gov.tw/CPTL/', 'https://domestic.judicial.gov.tw/judbp/wkw/WHD9A01/V2.htm', 'https://domestic.judicial.gov.tw/abbs/wkw/WHD6K00.jsp']) {
    try { const r = await get(u, { ms: 25000 }); const t = await r.text(); console.log(u, r.status, t.length, (t.match(/<title>([^<]*)/) || [])[1] || ''); } catch (e) { console.log(u, '失敗', e.message, e.cause ? e.cause.code : ''); }
  }
});

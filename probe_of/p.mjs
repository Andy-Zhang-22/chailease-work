// 探路（不合併、看完刪）：歐噴幾份資料集的欄位與筆數。只印欄位名、筆數、分組統計，不印公司名或人名。
const T = (process.env.OPENFUN_TOKEN || '').trim();
const H = { Authorization: `Bearer ${T}`, 'User-Agent': 'Mozilla/5.0' };
const B = 'https://data.openfun.tw/api/v1/datasets/';
const get = async (u) => { const r = await fetch(u, { headers: H }); const t = await r.text(); try { return { s: r.status, j: JSON.parse(t) }; } catch (e) { return { s: r.status, j: null, t: t.slice(0, 200) }; } };
const enc = encodeURIComponent;
const NBT = /^(臺北|台北|新北|桃園)/;
async function recs(slug, qs = '') { return get(`${B}${slug}/records?per_page=100${qs}`); }
async function agg(slug, f, qs = '') { const r = await get(`${B}${slug}/agg?group_by=${enc(f)}${qs}`); return r.j ? (r.j.groups || []).slice(0, 25).map((g) => `${g.key}:${g.stats ? g.stats.count : g.count}`).join('｜') : `HTTP ${r.s} ${r.t || ''}`; }
const keysOf = (o, p = '') => Object.entries(o || {}).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keysOf(v, `${p}${k}.`) : [`${p}${k}`]));
async function main() {
  const sets = ['tw.gov.mol~txn~labor-sanction', 'tw.gov.judicial~txn~court-notice', 'tw.gov.judicial~txn~debt-bankruptcy-notice', 'tw.gov.mof~txn~major-tax-arrears', 'tw.gov.fsc~txn~major-sanction', 'tw.gov.moi.land~ref~plvr-presale-filing', 'tw.openfun~txn~tw-country-grants'];
  for (const s of sets) {
    const r = await recs(s);
    console.log(`\n== ${s}：HTTP ${r.s}，total ${r.j && r.j.total}`);
    if (r.j && r.j.schema) console.log('schema：' + r.j.schema.map((x) => `${x.name || x.field || x.key}:${x.type || ''}`).join('，'));
    if (r.j && r.j.records && r.j.records[0]) console.log('一筆的鍵：' + keysOf(r.j.records[0]).join('，'));
  }
  const L = 'tw.gov.mol~txn~labor-sanction';
  console.log('\n勞動 法規：' + await agg(L, '法規'));
  console.log('勞動 縣市／單位別：' + await agg(L, '縣市／單位別'));
  const lr = await recs(L, `&${enc('處分日期')}%3E%3D2025-12-01&${enc('法規')}=${enc('勞動基準法')}`);
  console.log(`勞動 勞基法 近一年 total ${lr.j && lr.j.total}；這頁有統編 ${lr.j ? lr.j.records.filter((x) => x['事業單位名稱(負責人)自然人姓名.統一編號'] || (x['事業單位名稱(負責人)自然人姓名'] && x['事業單位名稱(負責人)自然人姓名'].統一編號)).length : '-'}/${lr.j ? lr.j.records.length : '-'}；條款樣式：${lr.j ? [...new Set(lr.j.records.map((x) => String(x['違反法規條款'] || '').slice(0, 30)))].slice(0, 8).join('｜') : ''}`);
  const C = 'tw.gov.judicial~txn~court-notice';
  console.log('\n法院公告 類別：' + await agg(C, '類別'));
  const D = 'tw.gov.judicial~txn~debt-bankruptcy-notice';
  const dr = await recs(D); if (dr.j && dr.j.records[0]) console.log('消債破產 一筆鍵：' + keysOf(dr.j.records[0]).join('，'));
  const X = 'tw.gov.mof~txn~major-tax-arrears';
  console.log('\n欠稅 type：' + await agg(X, 'type') + '；year：' + await agg(X, 'year'));
  const xr = await recs(X, `&type=${enc('營利事業')}`);
  if (xr.j) console.log(`欠稅 營利事業 total ${xr.j.total}；這頁地址北北桃 ${xr.j.records.filter((x) => NBT.test(String(x.addresses || ''))).length}/${xr.j.records.length}；taxpayers 鍵：${keysOf((xr.j.records[0] || {}).taxpayers?.[0] || {}).join(',')}`);
  const F = 'tw.gov.fsc~txn~major-sanction';
  const fr = await recs(F); if (fr.j && fr.j.records[0]) console.log('\n金管會 一筆鍵：' + keysOf(fr.j.records[0]).join('，'));
  const P = 'tw.gov.moi.land~ref~plvr-presale-filing';
  const pk = await recs(P); if (pk.j && pk.j.records[0]) { const k = keysOf(pk.j.records[0]); console.log('\n預售 一筆鍵：' + k.join('，')); }
  for (const f of ['縣市', '縣市別', '縣市代碼']) console.log(`預售 ${f}：` + await agg(P, f));
  const G = 'tw.openfun~txn~tw-country-grants';
  console.log('\n補助 縣市：' + await agg(G, '縣市') + '\n補助 會計年度：' + await agg(G, '會計年度'));
  // 公司變更歷程（g0v，免金鑰）：用 skill.md 範例的公開統編，只印鍵與事件數
  const cg = await fetch('https://company.g0v.ronny.tw/api/show/22099131?with_changelog=true', { headers: { 'User-Agent': 'Mozilla/5.0' } }).then((r) => r.json()).catch((e) => ({ e: String(e) }));
  const d = cg.data || {};
  const cl = d._change_logs || {};
  console.log('\n變更歷程：鍵 ' + Object.keys(cl).map((k) => `${k}(${(cl[k] || []).length})`).join('，'));
  const anyK = Object.keys(cl)[0]; if (anyK) console.log('一筆事件的鍵：' + Object.keys(cl[anyK][0] || {}).join(',') + '；時間樣式：' + String((cl[anyK][0] || {}).db_updated_at).slice(0, 25) + '；最早 ' + (cl[anyK].map((x) => x.db_updated_at).sort()[0] || ''));
  console.log('_version_map 筆數：' + ((d._version_map || []).length) + '；一筆鍵：' + Object.keys((d._version_map || [])[0] || {}).join(','));
}
main().catch((e) => { console.log('失敗', String(e).slice(0, 300)); process.exit(1); });

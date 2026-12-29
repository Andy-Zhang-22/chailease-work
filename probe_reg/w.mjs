// 只印資料集說明與欄位名、統編類欄位是不是 8 碼，不印資料
const B = 'https://data.openfun.tw/api/v1/datasets/', e = encodeURIComponent;
const H = { Authorization: `Bearer ${process.env.OPENFUN_TOKEN}`, 'User-Agent': 'Mozilla/5.0' };
const get = async (u) => { const r = await fetch(u, { headers: H, signal: AbortSignal.timeout(30000) }); const t = await r.text(); return { s: r.status, j: (() => { try { return JSON.parse(t); } catch (x) { return null; } })(), t }; };
const shape = (v) => (v === null ? 'null' : Array.isArray(v) ? `[${v.length ? shape(v[0]) : ''}]` : typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `${k}:${shape(x)}`).join(',')}}` : /^\d{8}$/.test(String(v)) ? '8碼' : typeof v);
for (const [d, q] of [['tw.gov.mol~txn~labor-sanction', `&${e('法規')}=${e('勞動基準法')}&${e('處分日期')}%3E%3D2026-10-01`], ['tw.openfun~txn~tw-country-grants', `&${e('縣市')}=${e('新北市')}&${e('會計年度')}=115&q=${e('公司')}`]]) {
  const m = await get(B + d); const s = m.t;
  console.log('欄位 說明', d, m.s, (s.match(/.{0,160}統一編號.{0,160}/g) || []).slice(0, 6).join(' ⏐ ').slice(0, 1800));
  console.log('欄位 說明鍵', m.j && shape(m.j).slice(0, 900));
  const r = await get(`${B}${d}/records?per_page=5&page=1${q}`);
  console.log('欄位 整筆', r.s, 'total', r.j && r.j.total, r.j && Object.keys(r.j).join(','), (r.j && r.j.records || []).slice(0, 5).map((x) => shape(x)).join('\n欄位   ').slice(0, 2500));
}
const f = await get(`${B}tw.gov.mol~txn~labor-sanction/records?per_page=2&page=1&fields=${e('處分日期,違反法規條款,事業單位名稱(負責人)自然人姓名.統一編號')}`);
console.log('欄位 指定fields', f.s, f.j ? (f.j.records || []).map(shape).join(' ') + ' ' + Object.entries(f.j).filter(([k]) => k !== 'records').map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' ').slice(0, 700) : f.t.slice(0, 300));

// 只印狀態碼、錯誤訊息與限額標頭，不印資料
import fs from 'node:fs';
const src = fs.readFileSync('tools/fetch-openfun.mjs', 'utf8');
const base = (src.match(/https:\/\/[a-z.]*openfun\.tw[^'"`\s]*?\/datasets/) || ['https://data.openfun.tw/api/v1/datasets'])[0];
console.log('資料集 base', base);
const H = { Authorization: `Bearer ${process.env.OPENFUN_TOKEN}`, 'User-Agent': 'Mozilla/5.0' };
const show = async (n, u) => { try { const r = await fetch(u, { headers: H, signal: AbortSignal.timeout(30000) }); const b = await r.text(); const h = [...r.headers].filter(([k]) => /rate|limit|quota|retry|location/i.test(k)).map(([k, v]) => `${k}=${v}`).join(' '); console.log('資料集', n, r.status, h, r.ok ? `len=${b.length}` : b.replace(/\s+/g, ' ').slice(0, 350)); } catch (e) { console.log('資料集', n, e.name, e.cause && e.cause.code); } };
for (const d of ['tw.gov.mol~txn~labor-sanction', 'tw.gov.mof~txn~major-tax-arrears', 'tw.openfun~txn~tw-country-grants']) { await show(d, `${base}/${d}/records?limit=1`); await show(d + ' 說明', `${base}/${d}`); }
await show('公司單筆', 'https://company.g0v.ronny.tw/api/show/22099131');

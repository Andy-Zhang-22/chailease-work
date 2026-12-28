// 只印時間與狀態：網頁那條路（官方、歐噴匿名）現在通不通、被限流時有沒有 CORS 標頭
import { createRequire } from 'node:module';
const { loadModules } = createRequire(import.meta.url)('../tests/load.js');
const O = 'https://andy-zhang-22.github.io', ids = ['22099131', '04541302', '23060248', '03540099'];
const go = async (u) => { const t = Date.now(); try { const r = await fetch(u, { headers: { Origin: O, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); const b = await r.text(); return `${r.status} ${Date.now() - t}ms cors=${r.headers.get('access-control-allow-origin')} retry=${r.headers.get('retry-after')} len=${b.length}${r.status === 200 ? '' : ' ' + b.slice(0, 160)}`; } catch (e) { return `${e.name} ${Date.now() - t}ms`; } };
const B = 'https://data.gcis.nat.gov.tw/od/data/api/', F = '?$format=json&$skip=0&$top=1&$filter=Business_Accounting_NO eq ';
for (const id of ids) for (const d of ['5F64D864-61CB-4D0D-8AD9-492047CC1EA6', '7E6AFA72-AD6A-46D3-8681-ED77951D912D']) console.log('官方', d.slice(0, 4), await go(encodeURI(`${B}${d}${F}${id}`)));
for (let i = 0; i < 40; i++) { const s = await go(`https://company.g0v.ronny.tw/api/show/${ids[i % 4]}`); if (i < 4 || !s.startsWith('200')) { console.log('歐噴', i, s); if (!s.startsWith('200') && i > 6) break; } }

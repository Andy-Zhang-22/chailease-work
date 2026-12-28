// 只印狀態、時間、欄位名稱與筆數
import fs from 'node:fs';
const O = 'https://andy-zhang-22.github.io';
const go = async (u) => { const t = Date.now(); try { const r = await fetch(u, { headers: { Origin: O, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36' }, signal: AbortSignal.timeout(20000) }); const b = await r.text(); return { s: `${r.status} ${Date.now() - t}ms cors=${r.headers.get('access-control-allow-origin')} type=${r.headers.get('content-type')} len=${b.length}`, st: r.status, b }; } catch (e) { return { s: `${e.name} ${e.message}`, st: 0, b: '' }; } };
for (const h of ['twcompany.openfun.app', 'company.g0v.ronny.tw', 'twcompany.openfun.app']) console.log('歐噴', h, (await go(`https://${h}/api/show/22099131`)).s);
const rows = fs.readFileSync('leads/pcc/pcc.csv', 'utf8').split('\n').slice(1, 400).filter((l) => /[^份]有限公司/.test(l)).map((l) => (l.match(/(?<!\d)\d{8}(?!\d)/) || [])[0]).filter(Boolean).slice(0, 25);
const r = await go(`https://twcompany.openfun.app/api/bulkquery?ids=${rows.join(';')}`); console.log('歐噴 整批', rows.length, r.s);
let j = {}; try { j = JSON.parse(r.b); } catch (e) { /* */ }
const L = Array.isArray(j) ? j : Array.isArray(j.data) ? j.data : Object.values(j.data || j); const c = {}; L.forEach((x) => Object.keys((x && x.data) || x || {}).forEach((k) => { c[k] = (c[k] || 0) + 1; }));
console.log('歐噴 欄位', L.length, JSON.stringify(c));
await new Promise((x) => setTimeout(x, 15000));
let ok = 0, bad = 0; const p = [];
for (let i = 0; i < 40; i++) { const x = await go(`https://${i % 2 ? 'twcompany.openfun.app' : 'company.g0v.ronny.tw'}/api/show/22099131`); if (x.st === 200) ok++; else { bad++; if (p.length < 4) p.push(i + ' ' + (i % 2 ? 'tw ' : 'g0v ') + x.s); } }
console.log('歐噴 交替連打', ok, bad, p.join(' | '));
for (const w of [3, 6, 10, 20, 30]) { await new Promise((x) => setTimeout(x, w * 1000)); console.log('歐噴 等', w, (await go('https://twcompany.openfun.app/api/show/22099131')).s); }

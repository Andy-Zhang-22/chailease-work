// 探路：歐噴一次查 50 家（只印筆數、秒數、欄位名）
import fs from 'node:fs'; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = Object.keys(JSON.parse(fs.readFileSync('leads/changes/index.json')).checked).filter((_, i) => i % 18 === 5).slice(0, 970);
const T = process.env.OPENFUN_TOKEN || ''; const K = {}, S = {}; let got = 0; const st = {}; const t0 = Date.now(); let shape = '';
{ const r = await fetch(`https://company.g0v.ronny.tw/api/bulkquery?ids=${ids.slice(0, 50).join(';')}`, { headers: { Authorization: `Bearer ${T}`, 'User-Agent': 'Mozilla/5.0' } }); console.log('帶金鑰', r.status); await r.text(); }
for (let i = 0; i < ids.length; i += 50) { const b = ids.slice(i, i + 50); const s = Date.now(); const r = await fetch(`https://company.g0v.ronny.tw/api/bulkquery?ids=${b.join(';')}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(60000) }); st[r.status] = (st[r.status] || 0) + 1; const t = await r.text(); if (!r.ok) { console.log(r.status, t.slice(0, 200)); continue; }
  const j = JSON.parse(t); if (!shape) { const e = Object.entries(j)[0]; shape = `${Object.keys(j).length} 鍵 ${/^\d{8}$/.test(e[0]) ? '統編' : e[0]} → ${Object.keys(e[1] || {}).slice(0, 30)}`; console.log(shape, Date.now() - s, 'ms'); }
  for (const v of Object.values(j)) { const d = (v && v.data) || v; if (!d) continue; got++; for (const [k, x] of Object.entries(d)) { K[k] = (K[k] || 0) + 1; if (/狀|現況|停業/.test(k)) { const y = `${k}=${JSON.stringify(x).slice(0, 60)}`; S[y] = (S[y] || 0) + 1; } } } await nap(1300); }
console.log('匿名', st, '查到', got, '/', ids.length, Math.round((Date.now() - t0) / 1000), '秒'); console.log('欄位', JSON.stringify(K)); console.log('現況', JSON.stringify(S));

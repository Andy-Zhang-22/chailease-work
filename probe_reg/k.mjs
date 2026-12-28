// 探路：歐噴公司資料的欄位名稱（只印欄位名、次數與登記現況的值）
import fs from 'node:fs'; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = Object.keys(JSON.parse(fs.readFileSync('leads/changes/index.json')).checked).filter((_, i) => i % 911 === 5).slice(0, 18); const K = {}, S = {};
for (const id of ids) { const r = await fetch(`https://company.g0v.ronny.tw/api/show/${id}`, { headers: { 'User-Agent': 'Mozilla/5.0' } }); if (!r.ok) { K[r.status] = (K[r.status] || 0) + 1; continue; } const d = (await r.json()).data || {}; for (const [k, v] of Object.entries(d)) { K[k] = (K[k] || 0) + 1; if (/狀|現況|停業|解散/.test(k)) { const x = `${k}=${JSON.stringify(v).slice(0, 60)}`; S[x] = (S[x] || 0) + 1; } } await nap(1400); }
console.log('欄位', JSON.stringify(K)); console.log('現況', JSON.stringify(S));

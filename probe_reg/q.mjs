// 探路：帶金鑰為什麼 429（只印狀態、標頭名稱與限流相關的值、錯誤訊息；不印金鑰）
import fs from 'node:fs';
const T = process.env.OPENFUN_TOKEN || ''; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = Object.keys(JSON.parse(fs.readFileSync('leads/changes/index.json')).checked).filter((_, i) => i % 211 === 9);
const clean = (s) => String(s).split(T || '\u0000').join('***').replace(/\s+/g, ' ').slice(0, 300);
const one = async (id, auth, verbose, ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36') => { const s = Date.now(); const r = await fetch(`https://company.g0v.ronny.tw/api/show/${id}`, { headers: { 'User-Agent': ua, ...(auth ? { Authorization: `Bearer ${T}` } : {}) }, signal: AbortSignal.timeout(20000) }); const t = await r.text();
  if (verbose || r.status !== 200) console.log(r.status, Date.now() - s, 'ms', [...r.headers].filter(([k]) => /limit|retry|remain|reset|cf-|server/i.test(k)).map(([k, v]) => `${k}=${clean(v)}`).join(' '), r.status !== 200 ? clean(t) : `ok ${t.length}`); return r.status; };
console.log('金鑰長度>0', !!T);
await one(ids[0], true, true); await nap(3000); await one(ids[1], true, true); await nap(3000);
for (const gap of [1200, 600, 300]) { const c = {}; for (const id of ids.slice(2, 22)) { const s = await one(id, true, false); c[s] = (c[s] || 0) + 1; if ((c[429] || 0) >= 3) break; await nap(gap); } console.log('帶金鑰 間隔', gap, c); await nap(8000); }

// 探路：歐噴（匿名、慢慢查）跟官方回的欄位一不一樣（只印次數與日期差，不印公司資料）
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { loadModules } = createRequire(import.meta.url)('../tests/load.js');
const nap = (ms) => new Promise((r) => setTimeout(r, ms)); const part = Number(process.argv[2]);
const all = Object.keys(JSON.parse(fs.readFileSync('leads/changes/index.json')).checked);
const ids = all.filter((_, i) => i % 191 === 3 + part * 40).slice(0, 60);
const f = (u, i = {}) => fetch(u, { ...i, headers: { ...(i.headers || {}), 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
const { Registry } = loadModules(['normalize', 'registry'], { fetch: f });
const C = {}; const add = (k) => { C[k] = (C[k] || 0) + 1; }; const t0 = Date.now(); let gms = 0;
const F = ['capital', 'capitalPaid', 'owner', 'address', 'founded', 'regChanged', 'status', 'name'];
const norm = (s) => String(s || '').replace(/臺/g, '台').replace(/[\s　]/g, '').normalize('NFKC');
await Promise.all([0, 1, 2].map(async (k) => { for (let i = k; i < ids.length; i += 3) { if (Date.now() - t0 > 150000) return;
  const o = await Registry.lookupCompany({ taxId: ids[i], name: '' }, {}); let g; const s = Date.now();
  try { const l = await Registry.lookupByTaxId(ids[i], { mirrorFirst: true }); g = l; } catch (e) { add('歐噴丟錯'); continue; } gms = Math.max(gms, Date.now() - s);
  if (!o.ok || !g.ok || g.source !== 'g0v') { add(`官方${o.ok ? '有' : '無'}／歐噴${g.ok ? g.source : '無'}`); continue; }
  add('兩邊都有');
  for (const x of F) { const a = String(o.data[x] || ''), b = String(g.data[x] || ''); if (a !== b) add(`${x} 不同${norm(a) === norm(b) ? '（只差寫法）' : !b ? '（歐噴空白）' : !a ? '（官方空白）' : ''}`); }
  if (o.data.regChanged !== g.data.regChanged) console.log('最近異動 官方', o.data.regChanged, '歐噴', g.data.regChanged);
  await nap(300); } }));
console.log(JSON.stringify(C, null, 1), Math.round((Date.now() - t0) / 1000), '秒');

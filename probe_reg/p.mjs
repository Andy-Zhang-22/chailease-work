// 探路：商工登記慢在哪個來源（只印次數與秒數；統編取自公開的 leads/changes）
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { loadModules } = createRequire(import.meta.url)('../tests/load.js');
const T = process.env.OPENFUN_TOKEN || ''; const mode = process.argv[2];
const ids = Object.keys(JSON.parse(fs.readFileSync('leads/changes/index.json')).checked).filter((_, i) => i % 211 === 7).slice(0, 60);
const hosts = {}; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const f = async (url, init = {}) => {
  const u = new URL(url); const g = u.host.includes('ronny'); const k = g ? 'g0v' : u.pathname.split('/').pop().slice(0, 8); const s = Date.now(); let tag;
  try { const r = await fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': 'Mozilla/5.0', ...(g && mode.includes('token') && T ? { Authorization: `Bearer ${T}` } : {}) }, signal: AbortSignal.timeout(20000) });
    const t = await r.text(); tag = `${r.status}${t.trim() ? '' : '空白'}`; return new Response(t, { status: r.status, headers: r.headers });
  } catch (e) { tag = e.name + '/' + ((e.cause && e.cause.code) || ''); throw e; } finally { const h = hosts[`${k} ${tag}`] ||= { n: 0, ms: 0, max: 0 }; const d = Date.now() - s; h.n++; h.ms += d; h.max = Math.max(h.max, d); }
};
const { Registry } = loadModules(['normalize', 'registry'], { fetch: f });
const t0 = Date.now(); let ok = 0, n = 0; const label = {};
for (const id of ids) { if (Date.now() - t0 > 150000) break; n++;
  if (mode.startsWith('g0v')) { try { const r = await f(`https://company.g0v.ronny.tw/api/show/${id}`); if (r.ok) ok++; } catch {} }
  else { const r = await Registry.lookupCompany({ taxId: id, name: '' }, { useMirror: true, mirrorFirst: mode.includes('first') }); if (r.ok) { ok++; label[r.label] = (label[r.label] || 0) + 1; } }
  await nap(300); }
console.log(`${mode}：查 ${n} 家、成功 ${ok}、${((Date.now() - t0) / 1000).toFixed(0)} 秒；有金鑰 ${!!T}`, label);
for (const [k, h] of Object.entries(hosts)) console.log(`  ${k}：${h.n} 次，平均 ${Math.round(h.ms / h.n)} 毫秒，最久 ${h.max}`);

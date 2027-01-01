/**
 * 探路（不合併）：名單上登記現況不是「核准設立」的那幾筆，官方各資料集實際回什麼。
 * repo 與 Actions 紀錄是公開的：只印機關代碼、登記現況、日期、欄位名稱，不印名稱、統編、負責人、地址。
 */
import { createRequire } from 'node:module';
import { openfunFetch, openfunBulk } from '../openfun-key.mjs';
import { resolveAuth, findFile, download } from '../drive-lib.mjs';

const require = createRequire(import.meta.url);
const { loadModules } = require('../../tests/load.js');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const fetchLikeBrowser = (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': UA }, signal: init.signal || AbortSignal.timeout(45000) });
const ofFetch = openfunFetch(fetchLikeBrowser);
const { Registry } = loadModules(['normalize', 'registry', 'sync'], { fetch: ofFetch });

const auth = await resolveAuth();
if (!auth) { console.log('拿不到 Google 存取'); process.exit(1); }
const file = await findFile(auth.token);
const dump = await download(auth.token, file.id);
const states = new Map((dump.states || []).map((s) => [s.recordId, s]));
const odd = (dump.records || []).filter((r) => { const s = String((states.get(r.id) || {}).regStatus || ''); return s && s !== '核准設立'; });
console.log(`登記現況不是核准設立的：${odd.length} 筆`);
const odata = (base, filter, top) => `${base}?$format=json&$filter=${encodeURIComponent(filter)}&$skip=0&$top=${top}`;
const A3 = 'https://data.gcis.nat.gov.tw/od/data/api/426D5542-5F05-43EB-83F9-F1300F14E1F1';
const A1 = 'https://data.gcis.nat.gov.tw/od/data/api/7E6AFA72-AD6A-46D3-8681-ED77951D912D';
const get = async (url) => { try { const r = await fetchLikeBrowser(url, { headers: { Accept: 'application/json' } }); const t = await r.text(); return { status: r.status, rows: t.trim() ? JSON.parse(t) : [] }; } catch (e) { return { status: `ERR ${e.message}`, rows: [] }; } };
const SAFE = /Status|Agency|Date|現況|狀|日期|機關|停業|Organization/;
const safe = (row) => Object.fromEntries(Object.entries(row || {}).filter(([k, v]) => SAFE.test(k) && typeof v !== 'object' || /日期|Date/.test(k)).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v]));
const bulk = await openfunBulk(ofFetch, odd.map((r) => String(r.taxId || '').replace(/\D/g, '')));
console.log(ofFetch.note());
let n = 0;
for (const r of odd) {
  n += 1;
  const st = states.get(r.id) || {};
  const id = String(({ ...r, ...(st.edits || {}) }).taxId || '').replace(/\D/g, '');
  const isCorp = /公司$/.test(String(r.company || '').replace(/\s/g, ''));
  console.log(`\n#${n} 名單記的現況＝${st.regStatus}｜${isCorp ? '公司' : '商業'}｜統編 ${id.length} 碼`);
  const a3 = await get(odata(A3, `President_No eq ${id}`, 20));
  console.log(`  應用三：HTTP ${a3.status}，${a3.rows.length} 列`);
  (Array.isArray(a3.rows) ? a3.rows : []).forEach((row, i) => console.log(`    列${i + 1}`, JSON.stringify(safe(row)), '欄位：', Object.keys(row).join(',')));
  const ags = [...new Set((Array.isArray(a3.rows) ? a3.rows : []).map((x) => x && x.Agency).filter(Boolean))];
  for (const ag of ags) {
    const a1 = await get(odata(A1, `President_No eq ${id} and Agency eq ${ag}`, 5));
    console.log(`  應用一（${ag}）：HTTP ${a1.status}，${a1.rows.length} 列`);
    (Array.isArray(a1.rows) ? a1.rows : []).forEach((row, i) => console.log(`    列${i + 1}`, JSON.stringify(safe(row))));
  }
  const biz = await Registry.lookupBusiness(id, {});
  console.log(`  lookupBusiness：ok=${biz.ok} 現況=${biz.ok ? biz.data.status : ''} 異動=${biz.ok ? biz.data.regChanged : ''} ${biz.ok ? '' : String(biz.reason).replace(/\d{8}/g, '#').slice(0, 200)}`);
  for (const useMirror of [false, true]) {
    const res = await Registry.lookupCompany({ taxId: id, name: r.company }, { useMirror });
    console.log(`  lookupCompany（鏡像 ${useMirror}）：ok=${res.ok} 來源=${res.label || ''} 現況=${res.ok ? res.data.status : ''} 異動=${res.ok ? res.data.regChanged : ''}`);
  }
  const of = bulk.get(id);
  console.log('  歐噴：', of ? JSON.stringify(safe(of)) : '沒有', of ? `欄位：${Object.keys(of).join(',')}` : '');
  if (of) { const m = Registry.mapRow(of); console.log(`  歐噴 mapRow：現況=${m.status} 異動=${m.regChanged}`); }
}

// 第二段：模擬正式跑的情況（三線同時問官方），看同一家重複查 40 次各回什麼
console.log('\n—— 三線同時、重複查 ——');
const multi = odd.filter((r) => true);
const tally = new Map();
const jobs = [];
for (let k = 0; k < 40; k += 1) multi.forEach((r, i) => jobs.push({ r, i }));
const lane = async () => {
  while (jobs.length) {
    const { r, i } = jobs.shift();
    const st = states.get(r.id) || {};
    const id = String(({ ...r, ...(st.edits || {}) }).taxId || '').replace(/\D/g, '');
    const res = await Registry.lookupCompany({ taxId: id, name: r.company }, { useMirror: true });
    const why = (res.attempts || []).map((a) => `${String(a.label).replace(/\d{8}/g, '#')}:${String(a.reason).slice(0, 40)}`).join('；');
    const key = `#${i + 1} ok=${res.ok} 來源=${res.label || ''} 現況=${res.ok ? res.data.status : ''}${why ? `｜途中：${why}` : ''}`;
    tally.set(key, (tally.get(key) || 0) + 1);
    await new Promise((d) => setTimeout(d, 300));
  }
};
await Promise.all([lane(), lane(), lane()]);
[...tally.entries()].sort().forEach(([k, v]) => console.log(`${v} 次　${k}`));

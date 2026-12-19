// 探路（不合併、看完刪）：上市櫃公司當「法人董監事」的公司有幾家（g0v /api/fund）。只印家數統計，不印公司名。
import fs from 'node:fs/promises';
const UA = { 'User-Agent': 'Mozilla/5.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DEADLINE = Date.now() + 40 * 60000;
function parseCsv(t) { const rows = []; let row = []; let c = ''; let q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(c); c = ''; } else if (ch === '\n') { row.push(c); rows.push(row); row = []; c = ''; } else if (ch !== '\r') c += ch; } if (c || row.length) { row.push(c); rows.push(row); } return rows; }
const t = parseCsv((await fs.readFile('leads/listed/companies.csv', 'utf8')).replace(/^\uFEFF/, ''));
const H = t[0]; const L = t.slice(1).filter((r) => r.length > 5).map((r) => Object.fromEntries(H.map((h, i) => [h, r[i]])));
const listed = new Set(L.map((r) => r['統一編號']));
const owners = JSON.parse(await fs.readFile('leads/listed/owners.json', 'utf8'));
const known = new Set(Object.values(owners).flat().map((x) => String(x.taxId)));
const { buildPool } = await import('../tools/fetch-fx.mjs');
const pool = await buildPool();
const NBT = /^(臺北|台北|新北|桃園)/;
const num = (x) => Number(String(x || '').replace(/[,\s]/g, '')) || 0;
async function fund(name, page) {
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(`https://company.g0v.ronny.tw/api/fund?q=${encodeURIComponent(name)}&page=${page}`, { headers: UA, signal: AbortSignal.timeout(30000) }); if (r.ok) return r.json(); } catch (e) { /* retry */ }
    await sleep(1500 * (k + 1));
  }
  return null;
}
const kids = new Map(); let done = 0; let fail = 0; let parentsWith = 0; let trunc = 0; let dbg = 0;
for (const p of L) {
  if (Date.now() > DEADLINE) break;
  let got = 0; let found = 0;
  for (let page = 1; page <= 6; page++) {
    const j = await fund(p['公司名稱'], page);
    if (!j) { fail++; break; }
    found = j.found || 0;
    const arr = Array.isArray(j.data) ? j.data : Object.values(j.data || {});
    if (dbg < 1 && arr.length) { console.log('一筆的鍵：' + Object.keys(arr[0]).join(',')); dbg++; }
    for (const d of arr) {
      got++;
      const id = String(d['統一編號'] || '');
      if (!/^\d{8}$/.test(id) || listed.has(id)) continue;
      const board = d['董監事名單'] || [];
      const reps = board.filter((x) => { const c = x['所代表法人']; const cn = Array.isArray(c) ? c[1] : c; return String(cn || '') === p['公司名稱']; }).length;
      if (!reps) continue;   // 名稱要完全一樣（搜尋是模糊的）
      const f = d['核准設立日期'] || {};
      const k = kids.get(id) || { id, addr: d['公司所在地'] || '', cap: num(d['資本總額(元)']), y: f.year || 0, status: d['登記現況'] || '', mk: new Set(), full: false };
      k.mk.add(p['市場別']);
      if (reps === board.length) k.full = true;   // 董監全是這家上市櫃派的＝幾乎百分之百子公司
      kids.set(id, k);
    }
    if (arr.length === 0 || got >= found) break;
    await sleep(200);
  }
  if (found > got) trunc++;
  if (found) parentsWith++;
  done++;
  if (done % 300 === 0) console.log(`…查了 ${done} 家上市櫃`);
  await sleep(200);
}
const all = [...kids.values()];
const alive = all.filter((k) => !/解散|廢止|撤銷/.test(k.status));
const yNow = new Date().getUTCFullYear();
const nbt = alive.filter((k) => NBT.test(k.addr));
const capOk = nbt.filter((k) => k.cap >= 5e6 && k.cap < 5e8);
const q = capOk.filter((k) => k.y && yNow - k.y <= 15);
const cnt = (list, f) => list.filter(f).length;
console.log(`上市櫃 ${L.length} 家，查了 ${done}、失敗 ${fail}；有當別家法人董監的 ${parentsWith} 家（超過 6 頁沒翻完 ${trunc}）`);
console.log(`被投資公司（名稱完全相符、非上市櫃）${all.length} 家；存續 ${alive.length}；北北桃 ${nbt.length}；再加資本額 500 萬～5 億 ${capOk.length}；再加成立 15 年內 ${q.length}`);
for (const [nm, list] of [['北北桃＋資本額合格（不限成立年）', capOk], ['再加成立 15 年內', q]]) {
  console.log(`${nm} ${list.length} 家：已在「董事長名下其他公司」${cnt(list, (k) => known.has(k.id))}；在找名單裡 ${cnt(list, (k) => pool.has(k.id))}；董監全由上市櫃指派（純子公司）${cnt(list, (k) => k.full)}、只佔部分席次（合資／轉投資）${cnt(list, (k) => !k.full)}；母公司含興櫃 ${cnt(list, (k) => k.mk.has('興櫃'))}、上櫃 ${cnt(list, (k) => k.mk.has('上櫃'))}、上市 ${cnt(list, (k) => k.mk.has('上市'))}`);
}

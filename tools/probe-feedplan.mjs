// 一次性探路（看完就刪）：每日新名單「現在」跟「提議」的規則各挑得到幾家、組成。只印統計，不印公司。
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const ROOT = path.resolve('.');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv' };
const srv = http.createServer((rq, rs) => { const u = decodeURIComponent(rq.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(9811);
const br = await chromium.launch(); const pg = await (await br.newContext({ timezoneId: 'Asia/Taipei' })).newPage();
await pg.goto('http://127.0.0.1:9811/index.html'); await pg.waitForFunction(() => window.mergedFeedPreview && window.Chattel, null, { timeout: 60000 });
await pg.evaluate(async () => { await Promise.all([window.Chattel, window.Pcc, window.Factory, window.Industry, window.Trade].map((m) => (m && m.ensureData ? m.ensureData().catch(() => {}) : null))); });
const all = await pg.evaluate(async () => {
  const mods = [window.Chattel, window.Leads, window.Trade, window.Nhi, window.Einv, window.Factory, window.Industry, window.Pcc];
  const facts = new Map();
  for (const m of mods) {
    const list = await m.dailyCandidates().catch(() => []);
    list.forEach((r) => { const f = m.dailyFacts ? m.dailyFacts(r) : null; if (!f || !f.key) return; const p = facts.get(f.key) || { ph: false, age: 9, br: 99, city: '' };
      p.ph = p.ph || !!f.phone; p.age = Math.min(p.age, f.ageRank); p.br = Math.min(p.br, f.branchRank);
      if (!p.city && m.cardFacts) { const cf = m.cardFacts(r); if (cf && cf.address) p.city = String(cf.address).replace(/^台/, '臺').slice(0, 3); }
      facts.set(f.key, p); });
  }
  return (await window.mergedFeedPreview()).map((x) => { const p = facts.get(x.key) || {}; return { s: x.signals, old: x.old, ok: x.sizeOk, ph: !!p.ph, ind: x.indRank, tier: x.tier, rec: x.recurring, combo: x.combo, age: p.age, mob: x.mobile, br: p.br, city: p.city, cap: x.capital, loan: x.loanMax }; });
});
await br.close(); srv.close();
const has = (c, re) => c.s.some((x) => re.test(x));
const PEER = /^跟同業借/; const GROW = /^(半年內增資|本期增資|徵才擴編|104 徵財務主管|剛有新|進駐新商辦|正在蓋|辦公室剛蓋好|廠房剛蓋好|新建物剛蓋好|最近買設備|剛買廠房)/;
const EXCL = /^(營造業|本期擴張)/; const RISK = /^⚠ /; const GRANT = /^剛拿到(研發|創業)補助/;
const area = (c) => (c.br <= 1 ? 0 : c.br < 8 ? 1 : 2);
const nbt = (c) => /^(臺北|新北|桃園)/.test(c.city || '');
const sizeNew = (c) => { const cap = c.cap || 0; if (cap >= 5e8) return false; return cap >= (has(c, GRANT) ? 3e6 : 5e6) || (c.loan || 0) >= 8e6; };
const base = (c) => !c.old && c.ph && c.ind !== 2 && !has(c, EXCL) && !has(c, RISK);
const youngGrow = (c) => c.age === 0 && has(c, GROW);
const cur = all.filter((c) => base(c) && c.ok && (c.tier < 5 || c.rec));
const neu = all.filter((c) => base(c) && sizeNew(c) && nbt(c) && (c.tier < 5 || c.rec || youngGrow(c)));
const curSort = (a, b) => area(a) - area(b) || (b.rec - a.rec) || (b.combo - a.combo) || a.tier - b.tier || ((b.age === 0) - (a.age === 0)) || (b.mob - a.mob);
const grp = (c) => (c.rec ? 0 : has(c, PEER) ? 1 : youngGrow(c) ? 2 : 3);
const neuSort = (a, b) => area(a) - area(b) || grp(a) - grp(b) || (b.combo - a.combo) || a.tier - b.tier || ((b.age === 0) - (a.age === 0)) || (b.mob - a.mob);
const cnt = (arr, f) => arr.filter(f).length;
const desc = (label, list, n) => {
  const top = list.slice(0, n);
  console.log(`${label}：合格 ${list.length} 家｜本命區 ${cnt(list, (c) => area(c) === 0)}、鄰近 ${cnt(list, (c) => area(c) === 1)}、其他 ${cnt(list, (c) => area(c) === 2)}｜北北桃以外 ${cnt(list, (c) => !nbt(c))}`);
  console.log(`  全部：循環型 ${cnt(list, (c) => c.rec)}、跟同業借 ${cnt(list, (c) => has(c, PEER))}、成立 2～7 年＋擴張 ${cnt(list, youngGrow)}、資本額 500～1,000 萬 ${cnt(list, (c) => c.cap >= 5e6 && c.cap < 1e7)}`);
  console.log(`  前 ${n} 家（約兩週）：循環型 ${cnt(top, (c) => c.rec)}、跟同業借 ${cnt(top, (c) => has(c, PEER))}、成立 2～7 年＋擴張 ${cnt(top, youngGrow)}、成立 2～7 年 ${cnt(top, (c) => c.age === 0)}、資本額未達 1,000 萬 ${cnt(top, (c) => c.cap < 1e7)}、有手機 ${cnt(top, (c) => c.mob)}、本命區 ${cnt(top, (c) => area(c) === 0)}`);
};
console.log(`候選總數 ${all.length}（公開資料，不含 104 池子與名單上的狀態）；城市分布 ${JSON.stringify(Object.entries(all.reduce((m, c) => { m[c.city || '?'] = (m[c.city || '?'] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 6))}`);
desc('現在', cur.sort(curSort), 100);
desc('提議', neu.sort(neuSort), 100);
const added = neu.filter((c) => !(c.ok && (c.tier < 5 || c.rec)));
console.log(`提議多出來的 ${added.length} 家：資本額放寬進來 ${cnt(added, (c) => !c.ok)}、成立 2～7 年＋擴張（原本沒證據）${cnt(added, (c) => c.ok && youngGrow(c))}`);
console.log(`提議拿掉的（北北桃以外）${cnt(cur, (c) => !nbt(c))}`);

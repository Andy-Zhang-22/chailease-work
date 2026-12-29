// 版本 733：沒在看的來源頁不畫，切過去才畫；合併頁分段算的結果跟一口氣算一樣
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9933;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined }); const pg = await br.newPage({ viewport: { width: 1910, height: 1006 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); await pg.route(/^https:/, (r) => r.abort());
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async () => { await window.Store.saveRecords([{ id: '1', source: 'A.csv', company: '假名第1有限公司', aliases: [], taxId: '30000011', grade: '', phoneRaw: '', phones: [], owner: '', keyman: '', industry: '', address: '', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' }]); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0'); });
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
  await pg.click('#tabs [data-tab="sources"]'); await pg.waitForFunction(() => document.querySelectorAll('#paneMix .card').length > 5, null, { timeout: 60000 }); await pg.evaluate(() => window.ensureSourcesLoaded());
  const PANES = { leads: 'paneLeads', chattel: 'paneChattel', trade: 'paneTrade', nhi: 'paneNhi', factory: 'paneFactory', industry: 'paneIndustry', pcc: 'panePcc', biz: 'paneBiz' };
  const n = (id) => pg.evaluate((i) => document.querySelectorAll(`#${i} .cards > *`).length, id);
  for (const [k, id] of Object.entries(PANES)) chk(await n(id) === 0, `${k}：沒在看，沒有畫卡片`);
  for (const [k, id] of Object.entries(PANES)) { await pg.evaluate((t) => window.switchTab(t), k); const ok = await pg.waitForFunction((i) => !document.getElementById(i).hidden && document.querySelectorAll(`#${i} .cards > *`).length > 0, id, { timeout: 20000 }).then(() => true, () => false); chk(ok, `${k}：切過去就畫出來（${await n(id)} 張）`); }
  chk(await pg.evaluate(async () => { const l = Array.from({ length: 5000 }, (_, i) => i); const r = await window.mapSoft(l, (x) => x * 2); return r.length === 5000 && r.every((x, i) => x === i * 2); }), '分段算：順序、數量都一樣');
  chk(!errs.length, `沒有錯誤 ${errs.slice(0, 2)}`);
  await br.close(); console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

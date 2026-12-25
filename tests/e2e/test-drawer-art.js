// 版本 655：詳細頁右下角的背圖改成寫實分層圖裁的一角，白天／黃昏／夜晚跟著天色換
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9869;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const SEED = [{ id: 'd1', source: 'A.csv', company: '測試背圖有限公司', aliases: [], taxId: '30000001', grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '', keyman: '', industry: '', address: '新北市新莊區中正路1號', city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', updatedAt: 1 }];
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  for (const [tod, want] of [[0, 'day'], [0.5, 'dusk'], [1, 'night']]) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.addInitScript(`window.__forceRitual=false; window.__tod=${tod};`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    const bad = []; pg.on('response', (r) => { if (/drawer-/.test(r.url()) && r.status() !== 200) bad.push(r.url()); });
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); localStorage.setItem('registry-auto', '0'); localStorage.setItem('daily-feed-auto', '0'); }, SEED);
    await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => { const cs = getComputedStyle(document.querySelector('#drawer .drawer-panel'), '::after'); return { sky: document.documentElement.dataset.pano, bg: cs.backgroundImage, op: +cs.opacity }; });
    chk(r.sky === want && r.bg.includes(`drawer-${want}.webp`) && !/svg/.test(r.bg) && r.op < 0.9, `${want}：詳細頁背圖用寫實的那張、淡淡的 ${JSON.stringify(r).slice(0, 160)}`);
    await pg.evaluate(() => fetch(getComputedStyle(document.querySelector('#drawer .drawer-panel'), '::after').backgroundImage.slice(5, -2)).then((x) => x.status)).then((s) => chk(s === 200, `${want}：圖檔載得到（${s}）`));
    chk(!errs.length && !bad.length, `${want}：沒有錯誤 ${errs.join(' | ')} ${bad.join(' ')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

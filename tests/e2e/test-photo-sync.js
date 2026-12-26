// 版本 640：我的照片放一次、手機電腦都有——每張照片另外存成雲端硬碟的一個檔（這裡用假的雲端：兩台裝置共用 node 這邊的一個物件）
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9864;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const cloud = new Map(); let seq = 0;   // 假的雲端硬碟：fileId → { pid, b64 }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const device = async () => {
    const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    await ctx.exposeFunction('__cloudList', () => [...cloud].map(([id, v]) => ({ id, pid: v.pid })));
    await ctx.exposeFunction('__cloudPut', (pid, b64) => { const id = `f${seq += 1}`; cloud.set(id, { pid, b64 }); return id; });
    await ctx.exposeFunction('__cloudGet', (id) => (cloud.get(id) || {}).b64 || '');
    await ctx.exposeFunction('__cloudDel', (id) => { cloud.delete(id); });
    await ctx.addInitScript(() => {
      const hook = () => {
        const DS = window.DriveSync; if (!DS) return setTimeout(hook, 5);
        DS.isConfigured = () => true;
        DS.sync = async () => ({ gained: { records: 0, logs: 0 }, firstTime: false });
        DS.photoList = () => window.__cloudList();
        DS.photoUpload = async (pid, b) => { if (window.__failNext > 0) { window.__failNext -= 1; throw new Error('網路斷了'); } const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; u8.forEach((x) => { s += String.fromCharCode(x); }); return window.__cloudPut(pid, btoa(s)); };
        DS.photoDownload = async (id) => { const s = atob(await window.__cloudGet(id)); const u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return new Blob([u8], { type: 'image/jpeg' }); };
        DS.photoDelete = (id) => window.__cloudDel(id);
      };
      hook();
    });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.waitForSelector('#mascot');
    return { ctx, pg, errs };
  };
  const mk = async (pg, n) => Promise.all(Array.from({ length: n }, (_, i) => pg.evaluate((k) => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = `hsl(${k * 70},70%,55%)`; g.fillRect(0, 0, 600, 800); return c.toDataURL('image/png').split(',')[1]; }, i)))
    .then((a) => a.map((b, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') })));
  const count = (pg) => pg.evaluate(async () => ((await window.Store.getMeta('my-photos')) || []).length);
  const A = await device();
  await A.pg.evaluate(() => { document.querySelector('#mascot').click(); document.querySelector('#editorBody .mascot-photos').click(); }) /* 版本 688：加照片改從吉祥物進去 */;
  await A.pg.setInputFiles('#editorBody input[type=file]', await mk(A.pg, 3));
  await A.pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 3, null, { timeout: 20000 });
  await A.pg.evaluate(() => window.syncPhotos());
  chk(cloud.size === 3, `電腦放 3 張 → 雲端有 3 個檔：${cloud.size}`);
  const B = await device();
  const r = await B.pg.evaluate(() => window.syncPhotos());
  const nb = await count(B.pg);
  await B.pg.waitForFunction(() => ((document.getElementById('cardPhotoStyle') || { textContent: '' }).textContent.match(/nth-child/g) || []).length === 3, null, { timeout: 15000 }).catch(() => {});
  const cap = `卡片上 ${await B.pg.evaluate(() => ((document.getElementById('cardPhotoStyle') || { textContent: '' }).textContent.match(/nth-child/g) || []).length)} 張`;
  chk(nb === 3 && r && /3 張/.test(cap), `手機打開同步後也有 3 張（開網站時的同步就會抓下來）：${nb} ${JSON.stringify(r)} ${cap}`);
  await B.pg.evaluate(() => window.syncPhotos());
  chk(cloud.size === 3 && (await count(B.pg)) === 3, `再同步一次不會重複：雲端 ${cloud.size}`);
  // 手機刪一張 → 雲端刪掉 → 電腦同步後也拿掉
  await B.pg.evaluate(() => { document.querySelector('#mascot').click(); document.querySelector('#editorBody .mascot-photos').click(); }) /* 版本 688：加照片改從吉祥物進去 */;
  await B.pg.waitForSelector('#editorBody .pf-thumb');
  await B.pg.click('#editorBody .pf-thumb .pf-del');
  await B.pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 2);
  await B.pg.evaluate(() => window.syncPhotos());
  chk(cloud.size === 2, `手機刪一張 → 雲端剩 2：${cloud.size}`);
  await A.pg.evaluate(() => window.syncPhotos());
  chk((await count(A.pg)) === 2, `電腦同步後也剩 2 張：${await count(A.pg)}`);
  // 版本 644：一次傳很多張時，中間某張失敗不會讓後面的都不傳；下一輪會補上
  if (await A.pg.evaluate(() => document.querySelector('#editor').hidden)) await A.pg.evaluate(() => { document.querySelector('#mascot').click(); document.querySelector('#editorBody .mascot-photos').click(); }) /* 版本 688：加照片改從吉祥物進去 */;
  await A.pg.setInputFiles('#editorBody input[type=file]', await mk(A.pg, 5));
  await A.pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 7, null, { timeout: 20000 });
  await A.pg.evaluate(() => { window.__failNext = 1; });
  const r1 = await A.pg.evaluate(() => window.syncPhotos());
  chk(cloud.size === 6 && r1.failed === 1, `5 張裡 1 張失敗，其他 4 張照樣傳上去：雲端 ${cloud.size} ${JSON.stringify(r1)}`);
  const r2 = await A.pg.evaluate(() => window.syncPhotos());
  chk(cloud.size === 7 && r2.failed === 0, `下一輪補上那 1 張：雲端 ${cloud.size}`);
  const note = await A.pg.evaluate(() => [...document.querySelectorAll('.pf-sync')].every((n) => n.hidden));
  chk(note, '傳完之後「雲端同步中」的字收起來');
  const settings = await A.pg.evaluate(async () => JSON.stringify((await window.Store.getMeta('settings')) || {}).includes('my-photo'));
  chk(!settings, '照片不進名單的同步設定');
  chk(!A.errs.length && !B.errs.length, `沒有錯誤：${A.errs.concat(B.errs).join('|')}`);
  await A.ctx.close(); await B.ctx.close(); await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();

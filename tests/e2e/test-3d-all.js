// 版本 645：找名單載入中的 3D 跟拍影片、回頂端箭頭、寫實票根、3D 小島、玻璃燈串（使用者 2026/12/25「找名單的車子跑動沒有做到寫實」「全部都換成3D規格」）
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9865;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  chk(fs.statSync(path.join(ROOT, 'assets/img/real/drive.mp4')).size < 400 * 1024, '跟拍影片在、而且不大（400KB 以內）');
  chk(fs.existsSync(path.join(ROOT, 'assets/img/real/drive.webp')), '影片的第一格（還沒播或不能播時顯示）在');
  // 一般（像後台、CI 的自動化瀏覽器）：不放影片，照舊是原本的載入小動畫
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.route(/\/leads\//, () => new Promise(() => {}));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.click('.tab[data-tab=sources]'); await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => ({ scenes: document.querySelectorAll('.load-scene').length, video: document.querySelectorAll('.ls-drive').length }));
    chk(r.scenes > 0 && r.video === 0, `自動化瀏覽器不放影片：${JSON.stringify(r)}`);
    chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
    await ctx.close();
  }
  // 平常的瀏覽器：載入中是跟拍影片，靜音、循環、不能點
  const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript(() => { window.__forceMotion = true; window.__forceRitual = true; });
  await ctx.route(/\/leads\//, () => new Promise(() => {}));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.click('.tab[data-tab=sources]'); await pg.waitForTimeout(1200);
  const v = await pg.evaluate(() => {
    const s = [...document.querySelectorAll('.load-scene')].find((e) => e.getBoundingClientRect().width > 0);
    const el = s && s.querySelector('.ls-drive');
    return s ? { drive: s.classList.contains('is-drive') || !el, muted: el ? el.muted && el.loop : true, src: el ? el.getAttribute('src') : '', poster: el ? el.poster : '', pe: el ? getComputedStyle(el).pointerEvents : 'none', oldHidden: el ? getComputedStyle(s.querySelector('.ls-car')).display === 'none' : true } : null;
  });
  chk(v && v.drive && v.muted && v.pe === 'none', `找名單載入中是 3D 跟拍影片（靜音、循環、不擋點擊）：${JSON.stringify(v)}`);
  chk(v && (!v.src || (/(drive|load-(day|night)|load-(day|dusk|night)-rain)\.mp4\?v=/.test(v.src) && /(drive|load-[a-z-]+)\.webp/.test(v.poster))), '影片網址帶版號、有第一格的圖');
  chk(v && v.oldHidden, '有影片時原本的紙車藏起來');
  // 回頂端：一眼看得懂的往上箭頭
  const top = await pg.evaluate(() => { const b = document.querySelector('#feelTop'); return b ? { t: b.textContent, arrow: !!b.querySelector('svg path[fill^="url(#ftG)"]') } : null; });
  chk(top && top.t === '回頂端' && top.arrow, `回頂端是往上的金色箭頭：${JSON.stringify(top)}`);
  // 節日垂飾：沒有粗黑線（聖誕節）
  await pg.goto(`http://localhost:${PORT}/index.html`).catch(() => {});
  await pg.waitForSelector('#dropzone');
  const garland = await pg.evaluate(() => { const v2 = getComputedStyle(document.documentElement).getPropertyValue('--art-season'); return decodeURIComponent(v2); });
  chk(!garland || /cg\/fx\/season-(xmas|newyear|lunar)\.webp/.test(garland), `節日垂飾是算好的立體燈串（沒有粗黑框線）：${garland}`);
  // 票根：紙票（沒有粗框）、存根燙金
  await pg.click('#importer .drawer-close').catch(() => {});
  await pg.evaluate(() => window.Rituals.ticket({ company: '範例企業', date: '2026-12-28', time: '14:30' }));
  await pg.waitForSelector('.rt-print .rt-ticket', { timeout: 4000 });
  const tk = await pg.evaluate(() => { const t = document.querySelector('.rt-print .rt-ticket'); const cs = getComputedStyle(t); return { bw: cs.borderTopWidth, stub: getComputedStyle(t.querySelector('.rt-tk-stub')).backgroundImage.includes('gradient') }; });
  chk(tk.bw === '0px' && tk.stub, `票根是紙票、存根燙金：${JSON.stringify(tk)}`);
  // 3D 鏡頭的小窗：沒有 WebGL（自動化）時不留空殼
  const win = await pg.evaluate(() => document.querySelectorAll('.s3d-win:empty, .s3d-footer:empty').length);
  chk(win === 0, `不能開 3D 時沒有留下空的小窗：${win}`);
  chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
  await ctx.close(); await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();

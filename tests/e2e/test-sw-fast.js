// 版本 677：開網頁變快（使用者 2026/12/26 在 Mac：「電腦開啟網頁的速度好像有點慢」）
// 帶版本號的檔存過就直接用、不再問網路；新版第一次開，內容沒變的檔主機只回「沒變」；本機開發（localhost）照舊每次問網路
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9986;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
let serveVer = VER;            // 伺服器現在「上線」的版本：換掉就等於上了新版
let hits = [];                 // 每個請求：{ url, inm（有沒有帶 If-None-Match）, status }
const srv = http.createServer((rq, rs) => {
  const rel = rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0]).replace(/^\//, '');
  fs.readFile(path.join(ROOT, rel), (e, b) => {
    if (e) { rs.writeHead(404); return rs.end(); }
    // 新版：首頁、版本檔、app.js 裡的版本號換成新的（其他檔內容不變）
    if (serveVer !== VER && (rel === 'index.html' || rel === 'version.json' || rel === 'assets/js/app.js')) b = Buffer.from(b.toString('utf8').split(VER).join(serveVer));
    const etag = `"${crypto.createHash('md5').update(b).digest('hex')}"`;
    const inm = rq.headers['if-none-match'] || '';
    const status = inm === etag ? 304 : 200;
    hits.push({ url: rq.url, inm: !!inm, status });
    rs.writeHead(status, { 'Content-Type': T[path.extname(rel)] || 'application/octet-stream', ETag: etag, 'Cache-Control': 'max-age=0' });
    rs.end(status === 304 ? undefined : b);
  });
}).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const versioned = (h) => /[?&]v=/.test(h.url) && !/^\/(index\.html)?\?/.test(h.url);
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const open = async (host) => {
    const ctx = await br.newContext({ viewport: { width: 1920, height: 1000 } });
    await ctx.addInitScript(() => { try { ['registry-auto', 'daily-feed-auto', 'auto-rebalance'].forEach((k) => localStorage.setItem(k, '0')); } catch (e) { /* 無痕 */ } });
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    const load = async () => { hits = []; await pg.goto(`http://${host}:${PORT}/index.html`); await pg.waitForFunction(() => window.__bootOkSeen || (window.Store && document.querySelector('#menuVersion') && /版本/.test(document.querySelector('#menuVersion').textContent))); await pg.waitForTimeout(1500); };
    return { ctx, pg, errs, load };
  };

  // 一、正式網址（這裡用 app.localhost 當替身）：第一次開把檔存起來
  const a = await open('app.localhost');
  await a.load();
  await a.pg.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  await a.load();   // 這次由離線快取接手，把每個檔存一份
  chk(await a.pg.evaluate(() => !!navigator.serviceWorker.controller), '離線快取已接手');
  await a.load();
  const again = hits.filter(versioned);
  chk(again.length === 0, `再開一次：帶版本號的檔一個都不問網路（問了 ${again.length} 個：${again.slice(0, 3).map((h) => h.url).join(' ')}）`);
  chk(hits.some((h) => /^\/index\.html/.test(h.url)), '首頁本身照舊問網路（新版才換得到）');
  chk(await a.pg.evaluate((v) => document.querySelector('#menuVersion').textContent.includes(v), VER), '畫面照常開起來');
  const looks = await a.pg.evaluate(async () => { const im = new Image(); im.src = `assets/img/real/sunset-bg.webp?v=${window.RealData.scenes.sunset.bg.split('v=')[1]}`; await im.decode().catch(() => {}); return { css: [...document.styleSheets].filter((x) => { try { return x.cssRules.length > 0; } catch (e) { return false; } }).length, img: im.naturalWidth }; });
  chk(looks.css >= 5 && looks.img > 0, `樣式和寫實圖都在：${JSON.stringify(looks)}`);

  // 二、上了新版：程式檔網址的版本號全換；內容沒變的檔帶 ETag 去問、主機只回「沒變」
  serveVer = VER.replace(/-(\d+)$/, (m, n) => `-${+n + 1}`);
  await a.load();
  const nv = hits.filter((h) => h.url.includes(`v=${serveVer}`));
  const same = nv.filter((h) => h.status === 304); const full = nv.filter((h) => h.status === 200);
  chk(nv.length > 50, `新版第一次開：新網址都去問了主機（${nv.length} 個）`);
  chk(same.length >= nv.length - 3 && full.every((h) => /app\.js/.test(h.url)), `內容沒變的只回「沒變」（${same.length} 個），整個重抓的只有改過的（${full.map((h) => h.url.split('?')[0]).join(' ')}）`);
  chk(await a.pg.evaluate((v) => document.querySelector('#menuVersion').textContent.includes(v), serveVer), `畫面是新版（${serveVer}）`);
  await a.load();
  chk(hits.filter(versioned).length === 0, '新版再開一次：又是一個都不問');
  const kept = await a.pg.evaluate(async () => { const c = await caches.open('shell-v1'); const ks = (await c.keys()).map((k) => k.url).filter((u) => /assets\/js\/rules\.js/.test(u)); return ks; });
  chk(kept.length === 1 && kept[0].includes(serveVer), `舊版那份清掉、每個檔只留一份：${kept.join(' ')}`);
  chk(!a.errs.length, `沒有錯誤：${a.errs.join('|')}`);
  await a.ctx.close(); serveVer = VER;

  // 三、本機開發（localhost）：照舊每次問網路，改了檔馬上看得到
  const b = await open('localhost');
  await b.load(); await b.pg.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {}); await b.load(); await b.load();
  chk(hits.filter(versioned).length > 50, `localhost：帶版本號的檔照舊問網路（${hits.filter(versioned).length} 個）`);
  await b.ctx.close();

  await br.close(); srv.close();
  console.log(fail ? `${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

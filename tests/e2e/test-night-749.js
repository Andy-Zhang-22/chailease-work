// 跨年期間白天、黃昏放真實影片、晚上放實拍的跨年晚上（版本 760；752 時是電腦算的；749 過渡期是整天晚上版），頁首、三格、其他分頁、最下面一起；沒有自己風景的區照平常；1/9 起回到平常的白天風景，不會跑回各區
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '../..'); const PORT = 9748;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { rs.writeHead(e ? 404 : 200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(e ? '' : b); }); });
let bad = 0; const chk = (ok, m) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) bad += 1; };
(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [name, vp, at, wx, want] of [
    ['公司電腦白天 10 點', { width: 1910, height: 1006 }, '2026-12-30T10:00:00', '', { tod: 'day', season: 'newyear', sky: 'sky-ny-day' }],
    ['公司電腦晚上 20 點', { width: 1910, height: 1006 }, '2026-12-30T20:00:00', '', { tod: 'night', season: 'newyear', sky: 'sky-r-night' }],
    ['手機黃昏 17 點', { width: 393, height: 852 }, '2027-01-08T17:00:00', '', { tod: 'dusk', season: 'newyear', sky: 'sky-ny-dusk' }],
    ['公司電腦白天下雨', { width: 1910, height: 1006 }, '2026-12-30T10:00:00', 'rain', { tod: 'day', season: 'newyear-rain', sky: 'sky-ny-day-rain' }],
    ['1/9 白天', { width: 1910, height: 1006 }, '2027-01-09T10:00:00', '', { tod: 'day', season: '', sky: 'sky-r-day' }],
  ]) {
    const ctx = await br.newContext({ viewport: vp });
    // 當成真人的瀏覽器（自動化預設不換節慶）；今天去的、前一次記的都是沒有自己風景的區
    await ctx.addInitScript(`Object.defineProperty(navigator, 'webdriver', { get: () => false }); window.__noSlow = 1; window.__forceRitual = false; { const real = Date; const t0 = new real('${at}').getTime() - performance.now(); class D extends real { constructor(...a) { if (!a.length) super(t0 + performance.now()); else super(...a); } static now() { return t0 + performance.now(); } } Date = D; localStorage.setItem('sf-area', new Date().toDateString() + '|taichung'); }`);
    await ctx.route((u) => u.hostname !== 'localhost', (r) => r.abort()); await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('.sf-still-sky', { state: 'attached' });
    const got = await pg.evaluate(async (w) => {
      if (w) document.documentElement.dataset.weather = w; else document.documentElement.dataset.weather = 'sun'; const S = window.StreetFilm; S.area('taichung'); S.refresh(); const p = S.begin(); const sky = document.querySelector('.sf-still-sky').dataset.src;
      return { scene: p.dataset.scene, src: p.dataset.src, season: p.dataset.season, tod: S.todNow(), pano: document.documentElement.dataset.pano, sky, isArea: window.Area.has(p.dataset.scene), hud: S.hudScene, hudArea: window.Area.has(S.hudScene) };
    }, wx);
    chk(got.tod === want.tod && got.pano === want.tod && got.src.includes(`-${want.tod}-`), `${name}：整頁一起是 ${want.tod} ${JSON.stringify(got)}`);
    chk(got.season === want.season && got.sky === want.sky, `${name}：三格 ${got.season || '平常'}、頁首 ${got.sky}`);
    chk(!got.isArea && !got.hudArea, `${name}：沒有自己風景的區照平常`); chk(!errs.length, `${name}：沒有程式錯誤 ${errs.join('｜')}`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();

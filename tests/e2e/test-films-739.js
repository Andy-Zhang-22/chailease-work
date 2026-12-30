// 影片照時段和下雨挑（使用者 2026/12/29「所有影片都有早中晚的版本嗎」「天氣也都有嗎」→「全做」）：
//   開場、收工、成交、名單載入各自要到對的那一支；一次只載一支；那一支載不到就換平常的，全部載不到也不會卡住。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9739;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); return rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (vp, mobile, hm, season, block) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1; window.__forceMotion=1; window.__season=${JSON.stringify(season)}; window.__noSlow=1;`);
    await ctx.addInitScript(`{ const real=Date; const off=new real('2026-12-30T${hm}:00').getTime()-real.now(); class D extends real { constructor(...a){ if(!a.length) super(real.now()+off); else super(...a); } static now(){ return real.now()+off; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.films = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    // 影片不真的給：看它要哪一支、載不到有沒有往下換
    await ctx.route(/\.mp4/, (r) => { const n = path.basename(r.request().url().split('?')[0], '.mp4'); if (!/^load-/.test(n) && pg.films[pg.films.length - 1] !== n) pg.films.push(n); if (block === 'hang') return undefined; return r.fulfill({ status: 404, body: '' }); });
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close'); await pg.waitForSelector('.sf-still-sky');
    await pg.evaluate(async () => { document.documentElement.classList.remove('no-motion'); window.StreetFilm.hud('city'); for (let i = 0; i < 80; i += 1) { await new Promise((q) => setTimeout(q, 100)); const F = document.querySelector('#hudBar > .sfilm'); if (F && F.dataset.scene === 'city' && F.dataset.src && F.querySelector('.sf-box')) return; } }); return { ctx, pg };
  };
  const V = { m: [{ width: 393, height: 852 }, true], d: [{ width: 1910, height: 1006 }, false] };
  for (const [f, hm, t, season, tag] of [['m', '10:00', 'day', '', ''], ['d', '10:00', 'day', 'rain', '-rain'], ['m', '17:30', 'dusk', 'rain', '-rain'], ['d', '20:00', 'night', 'rain', '-rain'], ['m', '10:00', 'day', 'newday', '-newyear'], ['d', '17:30', 'dusk', 'newday-rain', '-rain-newyear'], ['m', '20:00', 'night', 'newyear', '-newyear'], ['m', '20:00', 'night', 'newyear-rain', '-rain-newyear']]) {
    const { ctx, pg } = await open(...V[f], hm, season); const wet = /rain/.test(tag); const what = `${f === 'm' ? '手機' : '公司電腦'} ${t}${tag}`; const k = `city-${t}-${f}`;
    const real = `real-${t}-${f}`; const ny = /newyear/.test(tag) && t === 'night';   // 版本 758：平常、跨年白天和黃昏是真的雲海空拍；跨年晚上先播自己那支
    const plain = [...(ny && wet ? [`${k}-rain-newyear`] : []), ...(ny ? [`${k}-newyear`] : []), ...(wet ? [`${real}-rain`] : []), real];
    pg.films.length = 0; await pg.evaluate(async () => { window.Epic.play(); while (document.querySelector('.ep-title')) await new Promise((q) => setTimeout(q, 40)); });
    chk(pg.films.join() === plain.map((x) => `fly-${x}`).join(), `${what} 開場：由最合適的往下換 ${pg.films.join('、')}`);
    pg.films.length = 0; const r = await pg.evaluate(async () => { scrollTo(0, 0); const t0 = performance.now(); const v = await new Promise((ok) => window.Epic.ascend(ok)); return { v: v === null, ms: Math.round(performance.now() - t0) }; });
    chk(r.v && r.ms < 1600 && pg.films.join() === plain.map((x) => `rise-${x}`).join(), `${what} 收工：同一套、載不到 ${r.ms} 毫秒就交給卡片 ${pg.films.join('、')}`);
    pg.films.length = 0; const d = await pg.evaluate(async () => { const n = new Date(); const p = (x) => String(x).padStart(2, '0'); window.Epic.deal({ key: 'x', name: '假名晨光有限公司', date: `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`, amount: 12000 }); await new Promise((q) => setTimeout(q, 1500)); const e = document.querySelector('.ep-deal'); const i = e.querySelector('img'); const o = { on: e.classList.contains('is-on'), img: i && i.naturalWidth > 0 ? i.src.split('/').pop() : '' }; e.querySelector('.ep-deal-x').click(); return o; });
    const deal = [wet && `deal-${t}-rain-${f}`, t !== 'night' && `deal-${t}-${f}`, `deal-${f}`].filter(Boolean); chk(pg.films.join() === deal.join() && d.on && d.img === `${deal[0]}.webp`, `${what} 成交：${pg.films.join('、')}，都載不到就放同一套的圖 ${d.img}`);
    chk(!pg.errs.length, `${what}：沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  { // 一次只載一支：影片一直載不完也不會去要別支，畫面照樣讓開（影片永遠不會來，會讓開就是對的；測試機忙的時候計時器會晚好幾秒，秒數放寬）
    const { ctx, pg } = await open(...V.d, '10:00', 'rain', 'hang'); pg.films.length = 0; const ms = await pg.evaluate(async () => { const t0 = performance.now(); window.Epic.play(); while (document.querySelector('.ep-title') && performance.now() - t0 < 30000) await new Promise((q) => setTimeout(q, 40)); return performance.now() - t0; });
    chk(pg.films.join() === 'fly-real-day-d-rain' && ms < 25000, `載得很慢：只要了 ${pg.films.join('、')}，${Math.round(ms)} 毫秒就讓開`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(fail ? `有 ${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

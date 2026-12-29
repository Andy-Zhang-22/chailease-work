// 空拍開場（使用者 2026/12/28 選「做」）：鏡頭從雲上面降下來，最後縮進首頁那張圖；白天、黃昏、晚上各一次、點一下跳過、載不到就照原本的片頭。
//   下雨版風景：下雨時大圖換成積水反光那一套，雨停換回來；下雨版的圖都在。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9718;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); return rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (vp, mobile, init) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1;${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('2026-10-07T10:00:00').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    pg.on('console', (m) => { if (m.type() === 'error' && /煙火|場景/.test(m.text())) pg.errs.push(m.text()); });
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.waitForSelector('.sf-still-sky');
    return { ctx, pg };
  };
  const hudOn = (pg, s) => pg.evaluate(async (k) => { document.documentElement.classList.remove('no-motion'); window.StreetFilm.hud(k); for (let i = 0; i < 60; i += 1) { await new Promise((q) => setTimeout(q, 100)); const F = document.querySelector('#hudBar > .sfilm'); if (F && F.dataset.scene === k && F.querySelector('.sf-box')) return F.dataset.src; } return ''; }, s);

  { // 短片：每一支都在、夠小、大小跟程式寫的一樣
    const { ctx, pg } = await open({ width: 393, height: 852 }, true);
    // 版本 739（使用者 2026/12/29「全做」）：每個場景 × 早中晚 × 有沒有下雨都有自己的一支，開場、收工各一；成交、約到拜訪、名單載入也是
    const TT = ['day', 'dusk', 'night']; const F = await pg.evaluate(() => window.Epic.FLY); const L = F.flatMap((k) => TT.flatMap((t) => ['m', 'd'].flatMap((f) => ['', '-rain'].flatMap((w) => [`fly-${k}-${t}-${f}${w}`, `rise-${k}-${t}-${f}${w}`]))));
    TT.forEach((t) => ['m', 'd'].forEach((f) => ['', '-rain'].forEach((w) => { L.push(`fly-city-${t}-${f}${w}-newyear`, `rise-city-${t}-${f}${w}-newyear`, t === 'night' && !w ? `deal-${f}` : `deal-${t}${w}-${f}`); }))); TT.forEach((t) => { L.push(`booked-${t}`, `booked-${t}-rain`, `load-${t}-rain`); if (t !== 'dusk') L.push(`load-${t}`); });
    const bad = L.filter((k) => { const f = path.join(ROOT, `assets/img/real/cg/${k}.mp4`); return !fs.existsSync(f) || fs.statSync(f).size > (/^(deal|booked)/.test(k) ? 2.9e6 : 1.9e6); });
    chk(F.length === 7 && !bad.length, `影片 ${L.length} 支都在、夠小 ${bad.slice(0, 8).join('、')}${bad.length > 8 ? `…共 ${bad.length} 支` : ''}`);
    // 真的播一次：落地時短片的左右跟首頁那張圖一樣、剪到三格的框
    await hudOn(pg, 'isles');
    const r = await pg.evaluate(async () => {
      const t0 = performance.now(); window.Epic.play(); let fly = false; let land = null;
      while (performance.now() - t0 < 9000) {
        await new Promise((q) => requestAnimationFrame(q)); const d = document.querySelector('.ep-title'); if (!d) break;
        if (d.classList.contains('is-fly')) fly = true;
        if (d.classList.contains('is-land')) { const v = d.querySelector('.ep-fly'); const b = document.querySelector('#hudBar .sf-box').getBoundingClientRect(); const m = new DOMMatrix(v.style.transform); const w = parseFloat(v.style.width) * m.a; const hh = parseFloat(v.style.height) * m.a; land = { x: Math.abs(m.e - b.left), w: Math.abs(w - b.width), y: Math.abs(m.f + hh / 2 - (b.top + b.height / 2)) }; }
      }
      return { fly, land, ms: performance.now() - t0, left: document.querySelectorAll('.ep-title').length };
    });
    chk(r.left === 0 && r.ms < 8000, `片頭自己會收掉 ${JSON.stringify(r)}`);
    chk(!r.fly || (r.land && r.land.x < 1 && r.land.w < 1 && r.land.y < 1), r.fly ? '最後一格對準首頁那張圖' : '這台瀏覽器播不動短片：照原本的片頭');
    await pg.evaluate(() => { window.Epic.play(); }); await pg.waitForTimeout(400); await pg.mouse.click(200, 300); await pg.waitForTimeout(900);
    chk(!(await pg.locator('.ep-title').count()), '點一下就跳過');
    chk(!pg.errs.length, `沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  { // 短片載不到：照原本的片頭，時間也照原本
    const { ctx, pg } = await open({ width: 393, height: 852 }, true); await ctx.route(/fly-.*\.mp4/, (r) => r.fulfill({ status: 404, body: '' })); await hudOn(pg, 'isles');
    const ms = await pg.evaluate(async () => { const t0 = performance.now(); window.Epic.play(); while (document.querySelector('.ep-title') && performance.now() - t0 < 9000) await new Promise((q) => setTimeout(q, 30)); return { ms: performance.now() - t0 }; });
    chk(ms.ms > 1400 && ms.ms < 3600, `短片載不到就照原本的片頭 ${Math.round(ms.ms)} 毫秒`); await ctx.close();
  }
  for (const [name, vp, mob] of [['手機', { width: 393, height: 852 }, true], ['公司電腦', { width: 1910, height: 1006 }, false]]) {
    const { ctx, pg } = await open(vp, mob, "window.__season='rain'; window.__weather='rain'; window.__noSlow=1;");
    const miss = await pg.evaluate(async () => { const bad = []; for (const s of window.Season.WET) for (const f of ['m', 'd', 'w']) for (const n of [`${s}-${f}-wet`, ...['day', 'dusk', 'night'].flatMap((t) => ['', '-c1', '-c2', '-c3'].map((c) => `${s}-${t}-${f}-rain${c}`))]) { const r = await fetch(`assets/img/real/cg/${n}.webp`, { method: 'HEAD' }); if (!r.ok) bad.push(n); } return bad; });
    chk(!miss.length, `${name}：下雨版的圖都在 ${miss.slice(0, 6).join('、')}${miss.length > 6 ? `…共 ${miss.length} 張` : ''}`);
    const w = await hudOn(pg, 'road'); chk(/^road-day-[mdw]-rain$/.test(w), `${name}：下雨時三格換成下雨那一套 ${w}`);
    await pg.evaluate(() => { window.__season = ''; window.StreetFilm.refresh(); }); const d = await hudOn(pg, 'road'); chk(!/rain/.test(d) && !!d, `${name}：雨停換回來 ${d}`);
    chk(!pg.errs.length, `${name}：沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(fail ? `有 ${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

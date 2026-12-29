// 版本 737（使用者 2026/12/29「還是白天也有跨年版的?」→「好」）：12/28～1/8 的白天、黃昏，風景上疊金色氣球排的年份、氣球、彩旗；晚上照舊是煙火夜景。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9737;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); return rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (vp, mobile, when, init) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1; window.__noSlow=1; ${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('${when}').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.waitForSelector('.s3d-footer > .sfilm', { state: 'attached' });
    return { ctx, pg };
  };
  /* 換到某個場景，等圖好了，看裝飾在不在 */
  const look = async (pg, s, on) => {
    await pg.evaluate((k) => window.StreetFilm.foot(k), s);
    await pg.waitForFunction(([k, on]) => { const F = document.querySelector('.s3d-footer > .sfilm'); const d = F && F.querySelector('.sf-deco'); return F && F.dataset.scene === k && F.classList.contains('is-ready') && d.classList.contains('is-on') === on && (!on || (d.dataset.src.startsWith(`${k === 'hills' ? 'sea' : k}-`) && d.complete && d.naturalWidth > 0)); }, [s, on], { timeout: 15000 }).catch(() => {});
    return pg.evaluate(() => { const F = document.querySelector('.s3d-footer > .sfilm'); const d = F.querySelector('.sf-deco'); return { scene: F.dataset.scene, src: F.dataset.src, on: d.classList.contains('is-on'), pic: (d.src.match(/([\w-]+)\.webp/) || [])[1] || '', w: d.naturalWidth, inside: d.offsetWidth === d.parentNode.offsetWidth && d.offsetHeight === d.parentNode.offsetHeight, z: getComputedStyle(d).visibility }; });
  };
  { // 每一張圖都在
    const { ctx, pg } = await open({ width: 1910, height: 1006 }, false, '2026-12-31T10:00:00');
    const miss = await pg.evaluate(async () => { const bad = []; for (const s of ['road', 'sea', 'city', 'palms', 'drive']) for (const t of ['day', 'dusk']) for (const f of ['m', 'd', 'w']) { const r = await fetch(`assets/img/real/cg/${s}-${t}-${f}-ny.webp`); if (!r.ok) bad.push(`${s}-${t}-${f}`); } return bad; });
    chk(!miss.length, `白天、黃昏三種寬度的裝飾圖都在 ${miss.join('、')}`);
    const r = await look(pg, 'city', false); chk(!r.on && r.z === 'hidden', `平常的日子沒有裝飾 ${JSON.stringify(r)}`); await ctx.close();
  }
  for (const [name, vp, mob, when, tod] of [['手機白天', { width: 393, height: 852 }, true, '2026-12-31T10:00:00', 'day'], ['公司電腦黃昏', { width: 1910, height: 1006 }, false, '2026-12-31T17:30:00', 'dusk']]) {
    const { ctx, pg } = await open(vp, mob, when, "window.__season='newday';");
    for (const s of ['city', 'road', 'hills']) {
      const r = await look(pg, s, true); const f = r.src.split('-').pop();
      chk(r.on && r.src === `${s}-${tod}-${f}` && r.pic === `${s === 'hills' ? 'sea' : s}-${tod}-${f}-ny` && r.w > 1000 && r.inside, `${name}：${s} 用平常的風景，上面有裝飾 ${JSON.stringify(r)}`);
    }
    await look(pg, 'city', true); chk(await pg.evaluate(() => { const s = document.querySelector('.s3d-footer .sf-site'); return s.classList.contains('is-on') && s.compareDocumentPosition(document.querySelector('.s3d-footer .sf-deco')) === 4; }), `${name}：城市的塔吊照樣看得到`);
    chk(await pg.evaluate(() => { document.documentElement.classList.remove('no-motion'); document.querySelector('.s3d-footer > .sfilm').classList.remove('is-off'); const d = document.querySelector('.s3d-footer .sf-deco'); const a = getComputedStyle(d).animationPlayState; document.documentElement.classList.add('is-still'); const b = getComputedStyle(d).animationPlayState; document.documentElement.classList.remove('is-still'); return a === 'running' && b === 'paused'; }), `${name}：裝飾慢慢飄，畫面要停時跟著停`);
    // 晚上換煙火夜景，裝飾收掉
    await pg.evaluate(() => { window.__season = 'newyear'; window.StreetFilm.refresh(); }); const n = await look(pg, 'road', false);
    chk(!n.on && /-night-/.test(n.src), `${name}：晚上是煙火夜景，沒有白天的裝飾 ${JSON.stringify(n)}`);
    chk(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}：沒有撐破版面`); chk(!pg.errs.length, `${name}：沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  { // 別的年份：圖上寫的不是那一年，就不掛
    const { ctx, pg } = await open({ width: 1910, height: 1006 }, false, '2027-12-31T10:00:00', "window.__season='newday';");
    const r = await look(pg, 'city', false); chk(!r.on, `下一個跨年還沒重算之前不會掛錯年份 ${JSON.stringify(r)}`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(fail ? `有 ${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

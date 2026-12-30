// 版本 752（使用者 2026/12/30「我都要影片且真實度要高」→ 選「真實照片會動，跨年白天先上」）：12/28～1/8 的白天、黃昏放真的空拍做成的影片（晴、雨各一支）；晚上照舊是煙火夜景。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9737;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); return rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (vp, mobile, when, init, broken) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1; window.__noSlow=1; ${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('${when}').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    if (broken) await ctx.route(/cg\/ny-/, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.waitForSelector('.s3d-footer > .sfilm', { state: 'attached' });
    return { ctx, pg };
  };
  /* 換到某個場景，等圖好了，看最下面那張放什麼 */
  const look = async (pg, s, src) => {
    await pg.evaluate((k) => window.StreetFilm.foot(k), s);
    await pg.waitForFunction(([k, src]) => { const F = document.querySelector('.s3d-footer > .sfilm'); return F && F.dataset.scene === k && F.classList.contains('is-ready') && (F.dataset.real || F.dataset.src) === src && F.classList.contains('is-real') === src.startsWith('ny-'); }, [s, src], { timeout: 25000 }).catch(() => {});
    return pg.evaluate(() => { const F = document.querySelector('.s3d-footer > .sfilm'); const v = F.querySelector('.sf-vid'); const c = document.querySelector('.s3d-footer > .sf-credit'); const b = v.parentNode; return { scene: F.dataset.scene, src: F.dataset.real || F.dataset.src, key: F.dataset.src, real: F.classList.contains('is-real'), film: v.dataset.src || '', url: (v.getAttribute('src') || '').split('/').pop().split('?')[0], loop: v.loop && v.muted, vid: getComputedStyle(v).display, old: getComputedStyle(F.querySelector('.sf-site')).display, credit: c ? c.textContent : '', still: document.querySelector('.s3d-footer > .sf-still').dataset.src, sky: document.querySelector('.sf-still-sky').dataset.src, cover: b.offsetWidth >= F.clientWidth && b.offsetHeight >= F.clientHeight }; });
  };
  { // 每一支影片、不會動的那張、頁首都在；影片要小
    const { ctx, pg } = await open({ width: 1910, height: 1006 }, false, '2026-12-31T10:00:00');
    const miss = await pg.evaluate(async () => { const bad = []; for (const t of ['day', 'dusk']) for (const r of ['', '-rain']) { for (const f of ['m', 'd', 'w']) for (const x of ['mp4', 'webp']) { const q = await fetch(`assets/img/real/cg/ny-${t}-${f}${r}.${x}`); const n = q.ok ? (await q.arrayBuffer()).byteLength : 0; if (!n || n > 3e6) bad.push(`ny-${t}-${f}${r}.${x} ${n}`); } if (!(await fetch(`assets/img/real/cg/sky-ny-${t}${r}.webp`)).ok) bad.push(`sky-ny-${t}${r}`); } return bad; });
    chk(!miss.length, `白天、黃昏 × 晴、雨 × 三種寬度的影片都在，每支 3 MB 以內 ${miss.join('、')}`);
    const r = await look(pg, 'city', 'city-day-w'); chk(!r.real && r.vid === 'none' && !/Bob Tan/.test(r.credit) && r.sky === 'sky-r-day', `平常的日子不放 ${JSON.stringify(r)}`); await ctx.close();
  }
  for (const [name, vp, mob, when, tod, wet] of [['手機白天', { width: 393, height: 852 }, true, '2026-12-31T10:00:00', 'day', ''], ['公司電腦黃昏', { width: 1910, height: 1006 }, false, '2026-12-31T17:30:00', 'dusk', ''], ['公司電腦白天下雨', { width: 1910, height: 1006 }, false, '2026-12-31T10:00:00', 'day', '-rain']]) {
    const { ctx, pg } = await open(vp, mob, when, `window.__season='newday${wet}';`); const got = []; pg.on('request', (q) => { if (/ny-.*\.mp4/.test(q.url())) got.push(q.url()); });
    const f = mob ? 'd' : 'w'; const src = `ny-${tod}-${f}${wet}`;
    for (const s of ['city', 'road']) { const r = await look(pg, s, src); chk(r.real && r.src === src && r.film === src && r.loop && r.cover && r.old === 'none' && r.still === src && r.sky === `sky-ny-${tod}${wet}` && /Bob Tan/.test(r.credit), `${name}：${s} 放真實影片、頁首跟著換、有寫照片出處 ${JSON.stringify(r)}`); }
    chk(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}：沒有撐破版面`);
    // 看得到才載影片；整頁停住就不播
    await pg.evaluate(() => { document.documentElement.classList.remove('no-motion', 'is-still'); document.querySelector('.s3d-footer').scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(1500);
    chk(got.some((u) => u.includes(`${src}.mp4`)) || (await look(pg, 'road', src)).url === `${src}.mp4`, `${name}：看得到時載這一支 ${got.length}`);
    await pg.evaluate(() => document.documentElement.classList.add('is-still')); await pg.waitForTimeout(300); chk(await pg.evaluate(() => document.querySelector('.s3d-footer .sf-vid').paused), `${name}：整頁停住時不播`); await pg.evaluate(() => document.documentElement.classList.remove('is-still'));
    // 晚上換煙火夜景，影片收掉
    await pg.evaluate(() => { window.__season = 'newyear'; window.StreetFilm.refresh(); }); const n = await look(pg, 'road', `road-night-${f}`);
    chk(!n.real && !n.film && /-night-/.test(n.src) && !n.credit && n.sky === 'sky-night', `${name}：晚上照舊是跨年晚上版 ${JSON.stringify(n)}`); chk(!pg.errs.length, `${name}：沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  { // 圖載不到：退回平常的風景，不會空白
    const { ctx, pg } = await open({ width: 1910, height: 1006 }, false, '2026-12-31T10:00:00', "window.__season='newday';", true); const r = await look(pg, 'city', 'city-day-w'); chk(!r.real && r.src === 'city-day-w', `載不到就放平常的風景 ${JSON.stringify(r)}`); await ctx.close();
  }
  { // 別的年份：影片裡寫的不是那一年，就不放
    const { ctx, pg } = await open({ width: 1910, height: 1006 }, false, '2027-12-31T10:00:00', "window.__season='newday';");
    const r = await look(pg, 'city', 'city-day-w'); chk(!r.real && r.sky === 'sky-r-day', `下一個跨年還沒重做之前不會放錯年份 ${JSON.stringify(r)}`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(fail ? `有 ${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

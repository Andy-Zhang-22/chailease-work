// 版本 716（使用者 2026/12/28「四季、天氣、節慶版風景」選「做」；跨年樣張看了說「可以」；「頁首的圖會變嗎？」）：
//   12/31、1/1 整天，三格、最下面、頁首都換成煙火夜景；前後一天、別的天氣照舊。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9716;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); return rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const SCENES = ['road', 'sea', 'city', 'hills', 'isles', 'palms', 'drive'];
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (vp, mobile, init) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1;${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('2026-12-31T10:00:00').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    pg.on('console', (m) => { if (m.type() === 'error' && /煙火|場景/.test(m.text())) pg.errs.push(m.text()); });
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.waitForSelector('.sf-still-sky');
    return { ctx, pg };
  };
  const head = (pg) => pg.evaluate(() => { const v = document.querySelector('.sf-still-sky'); return { src: v.dataset.src, n: v.querySelectorAll('.sky-fw > b').length, h: document.querySelector('.topbar').offsetHeight }; });

  { // 哪幾天、哪些圖
    const { ctx, pg } = await open({ width: 1910, height: 1006 }, false);
    const d = await pg.evaluate(() => { const f = (s, w) => window.Season.on(new Date(`${s}T12:00:00`), w); return [f('2026-12-30'), f('2026-12-31'), f('2027-01-01', 'rain'), f('2027-01-02'), f('2027-12-31')].join(','); });
    chk(d === ',newyear,newyear,,newyear', `只有 12/31、1/1 換成跨年，每年都會 ${d}`);
    chk(await pg.evaluate(() => window.Season.pick() === '') && (await head(pg)).n === 0, '自動化瀏覽器預設不換');
    const day = await head(pg); chk(day.src === 'sky-day', `平常的頁首照舊 ${day.src}`);
    const miss = await pg.evaluate(async (S) => { const bad = []; for (const s of S) for (const f of ['m', 'd', 'w']) { const p = (window.Season.POS[s] || {})[f]; if (!p || p.length !== 3) bad.push(`${s}-${f} 位置`); const r = await fetch(`assets/img/real/cg/${s}-${f}-fw.webp`); if (!r.ok) bad.push(`${s}-${f}-fw`); } for (const x of ['sky-fw', 'fw-1', 'fw-2', 'fw-3', 'sky-night']) if (!(await fetch(`assets/img/real/cg/${x}.webp`)).ok) bad.push(x); return bad; }, SCENES);
    chk(!miss.length, `七個場景三種寬度的煙火都有圖、有位置 ${miss.join('、')}`);
    const w = await pg.evaluate(() => { window.__season = 'rain'; const r = window.Season.of('road'); window.__season = ''; return r; });
    chk(!w.wet && !w.key, '下雨版還沒上：下雨時大圖照舊');
    chk(!pg.errs.length, `沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  for (const [name, vp, mob] of [['手機', { width: 393, height: 852 }, true], ['公司電腦', { width: 1910, height: 1006 }, false]]) {
    const { ctx, pg } = await open(vp, mob, "window.__season='newyear'; window.__noSlow=1; window.__filmT=11;");
    const h = await head(pg); chk(h.src === 'sky-night' && h.n === 6, `${name}：頁首換成夜空、有煙火 ${JSON.stringify(h)}`);
    await pg.waitForFunction(() => { const F = document.querySelector('.s3d-footer > .sfilm'); return F && F.dataset.stage === '3'; }, null, { timeout: 20000 }).catch(() => {});
    for (const s of ['city', 'road']) {
      const r = await pg.evaluate(async (k) => { window.StreetFilm.foot(k); for (let i = 0; i < 60; i += 1) { await new Promise((q) => setTimeout(q, 150)); const F = document.querySelector('.s3d-footer > .sfilm'); if (F && F.dataset.scene === k && F.dataset.season === 'newyear' && F.classList.contains('is-ready') && F.dataset.stage === '3') return { ...F.dataset }; } const F = document.querySelector('.s3d-footer > .sfilm'); return F ? { ...F.dataset, late: 1 } : null; }, s);
      chk(!!r && !r.late && r.tod === 'night' && /-night-/.test(r.src), `${name}：最下面的${s} 白天也是夜景、城市長滿 ${JSON.stringify(r)}`);
    }
    // 換回平常：頁首要收乾淨
    await pg.evaluate(() => { window.__season = ''; window.StreetFilm.refresh(); });
    const b = await head(pg); chk(b.src === 'sky-day' && b.n === 0 && b.h === h.h, `${name}：過了就換回來 ${JSON.stringify(b)}`);
    chk(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}：沒有撐破版面`);
    chk(!pg.errs.length, `${name}：沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(fail ? `有 ${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

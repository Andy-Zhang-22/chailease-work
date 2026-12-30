// 節慶前後一週換風景（日期、重疊用近的那個）、節慶的圖和短片都在；清晨薄霧只在一大早；收工升空：播完、點一下跳過、載不到都不擋總結
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '../..'); const PORT = 9724;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { rs.writeHead(e ? 404 : 200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(e ? '' : b); }); });
let bad = 0; const chk = (ok, m) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) bad += 1; };
const open = async (br, vp, hm, init, block) => {
  const ctx = await br.newContext({ viewport: vp });
  await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1; window.__noSlow=1; ${init || ''} { const real=Date; window.__now=new real('2026-10-07T${hm}:00').getTime(); class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' })); if (block) await ctx.route(block, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close'); await pg.waitForSelector('.sf-still-sky');
  await pg.evaluate(() => document.documentElement.classList.remove('no-motion')); return { ctx, pg };
};
const hud = (pg, s) => pg.evaluate(async (k) => { window.StreetFilm.hud(k); for (let i = 0; i < 80; i += 1) { await new Promise((q) => setTimeout(q, 100)); const F = document.querySelector('#hudBar .sfilm'); if (F && F.dataset.scene === k && F.classList.contains('is-ready')) { await new Promise((q) => setTimeout(q, 500)); return F.dataset.src; } } return ''; }, s);

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  { // 日期（全部節慶都當成已上線來算）
    const { ctx, pg } = await open(br, { width: 1910, height: 1006 }, '10:00');
    const got = await pg.evaluate(() => {
      const S = window.Season; const keep = S.READY.slice(); S.READY.splice(0, 99, ...Object.keys(S.FEST)); const f = (s) => S.near(new Date(`${s}T12:00:00`));
      const r = ['2026-12-17', '2026-12-18', '2026-12-28', '2026-12-29', '2027-01-08', '2027-01-09', '2027-01-29', '2027-02-05', '2027-02-10', '2027-02-15', '2027-02-16', '2027-02-27', '2027-02-28', '2027-06-09', '2027-08-12', '2027-08-13', '2027-10-10', '2027-04-05', '2027-02-28'].map(f).join(','); S.READY.splice(0, 99, ...keep); return r;
    });
    chk(got === ',xmas,newyear,newyear,newyear,,lunar,lunar,lunar,yuanxiao,yuanxiao,yuanxiao,,duanwu,zhongyuan,zhongyuan,guoqing,,', `前後各 7 天、重疊用近的 ${got}`);
    const miss = await pg.evaluate(async () => {
      const no = []; const S = window.Season; const has = async (u) => (await fetch(`assets/img/real/cg/${u}`, { method: 'HEAD' })).ok;
      for (const k of S.READY) { const [s, t] = S.FEST[k]; const L = [`fly-${s}-${t}-m-${k}.mp4`, `fly-${s}-${t}-d-${k}.mp4`]; if (k !== 'newyear') { L.push(`sky-${k}.webp`); for (const f of ['m', 'd', 'w']) L.push(`${s}-${t}-${f}-${k}.webp`, `${s}-${f}-k-${k}.webp`, `${s}-${t}-${f}-${k}-c1.webp`, `${s}-${t}-${f}-${k}-c2.webp`, `${s}-${t}-${f}-${k}-c3.webp`); } for (const u of L) if (!(await has(u))) no.push(u); }
      for (const s of Object.keys(S.POS)) for (const t of ['day', 'dusk', 'night']) for (const f of ['m', 'd']) if (!(await has(`rise-${s}-${t}-${f}.mp4`)) && t !== 'day') no.push(`rise-${s}-${t}-${f}.mp4`); return no;
    });
    chk(!miss.length, `已上線的節慶、收工升空的圖和短片都在 ${miss.slice(0, 5).join('、')}${miss.length > 5 ? `…共 ${miss.length}` : ''}`);
    for (const k of await pg.evaluate(() => window.Season.READY.filter((x) => x !== 'newyear'))) {
      const s = await pg.evaluate((x) => { window.__season = x; window.__tod = { day: 0, dusk: 0.6, night: 1 }[window.Season.FEST[x][1]]; window.StreetFilm.refresh(); return window.Season.FEST[x][0]; }, k); const src = await hud(pg, s); chk(src.endsWith(`-${k}`), `${k}：三格換成節慶版 ${src}`);
      chk(await pg.evaluate(() => document.querySelector('.sf-still-sky').dataset.src) === `sky-${k}`, `${k}：頁首跟著換`);
    }
    const gone = await pg.evaluate(async () => { const no = []; const S = window.Season; for (const k of S.DAYLONG) { const s = S.FEST[k][0]; for (const t of ['day', 'dusk', 'night']) for (const r of ['', '-rain']) for (const u of ['m', 'd', 'w'].flatMap((f) => [`${s}-${t}-${f}${r}-${k}.webp`, ...[1, 2, 3].map((i) => `${s}-${t}-${f}${r}-${k}-c${i}.webp`)]).concat(['m', 'd'].flatMap((f) => [`fly-${s}-${t}-${f}${r}-${k}.mp4`, `rise-${s}-${t}-${f}${r}-${k}.mp4`]))) if (!(await fetch(`assets/img/real/cg/${u}`, { method: 'HEAD' })).ok) no.push(u); } return no; });
    chk(!gone.length, `整天都用的節慶：每個時段、晴雨的圖和短片都在 ${gone.slice(0, 4).join('、')}`);
    for (const k of await pg.evaluate(() => window.Season.DAYLONG)) for (const [t, v] of [['day', 0], ['dusk', 0.6], ['night', 1]]) for (const r of ['', '-rain']) { const s = await pg.evaluate(([x, v]) => { window.__season = x; window.__tod = v; window.StreetFilm.hud('city'); window.StreetFilm.refresh(); return window.Season.FEST[x.replace('-rain', '')][0]; }, [k + r, v]); await pg.waitForTimeout(300); const src = await hud(pg, s); chk(src.startsWith(`${s}-${t}-`) && src.endsWith(`${r}-${k}`), `${k}：${t}${r ? '、下雨' : ''} ${src}`); }
    chk(!pg.errs.length, `沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  { // 薄霧：自動化瀏覽器預設不出；指定時出現，下雨、節慶不出
    const { ctx, pg } = await open(br, { width: 393, height: 852 }, '06:30', 'window.__dawn=1;'); await hud(pg, 'hills');
    const on = () => pg.evaluate(() => document.querySelector('#hudBar .sf-mist').classList.contains('is-on'));
    chk(await on(), '清晨：有薄霧'); await pg.evaluate(() => { window.__season = 'rain'; window.StreetFilm.refresh(); }); await pg.waitForTimeout(400); chk(!(await on()), '換成下雨那一套就沒有霧'); await pg.evaluate(() => { window.__season = ''; window.__dawn = 0; window.StreetFilm.refresh(); }); await pg.waitForTimeout(400); chk(!(await on()), '過了清晨就收起來'); await ctx.close();
  }
  for (const [name, block] of [['播得出來', null], ['短片載不到', /rise-.*\.mp4/]]) {
    const { ctx, pg } = await open(br, { width: 1910, height: 1006 }, '18:00', 'window.__forceMotion=1;', block); let asked = 0; pg.on('request', (r) => { if (/rise-.*\.mp4/.test(r.url())) asked += 1; }); await hud(pg, 'sea'); console.log(await pg.evaluate(() => { const F = document.querySelector('#hudBar > .sfilm'); const r = F.getBoundingClientRect(); return JSON.stringify([F.dataset.src, r.top, r.bottom, document.querySelectorAll('.ep-title').length]); }));
    const ms = await pg.evaluate(() => new Promise((q) => { const t0 = performance.now(); window.Epic.ascend(() => q(performance.now() - t0)); setTimeout(() => q(99999), 12000); }));
    chk(asked && ms > (block ? 0 : 600) && ms < 9000, `收工升空（${name}）：${Math.round(ms)} 毫秒內交給收工總結`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();

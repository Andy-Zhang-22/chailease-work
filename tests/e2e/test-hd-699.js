// 版本 699（使用者 2026/12/27「我希望圖片的畫質細膩度提升到4K水準，特效也是」「我想要8K的畫素」「請自己檢查好」）：
//   手機、電腦各讀自己那種構圖的圖（版本 706 起每種螢幕各算一套），清楚到裝置的像素、又不多下載別的尺寸；三格是一整幅
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9899;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: '300000' + String(10 + i), grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-33' + String(10 + i), phones: [{ digits: '02222233' + String(10 + i), ext: '', note: '' }], owner: '', keyman: '', industry: '', address: `新北市新莊區中正路${i}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
const SEED = Array.from({ length: 12 }, (_, i) => mk(i + 1));
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const open = async (vp, mobile, init) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1;${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0');
      const now = Date.now(); for (let i = 1; i <= 5; i += 1) await window.Store.setState({ recordId: String(i), nextDate: '2026-10-07', outcome: 'new', updatedAt: now }); }, SEED);
    await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
    return { ctx, pg };
  };

  const reqs = (pg) => { const r = []; pg.on('request', (q) => { const m = /real\/cg\/([a-z]+-(?:day|dusk|night)-[mdw])(?:[.-])/.exec(q.url()); if (m) r.push(m[1]); }); return r; };
  const info = async (pg, sc) => { await pg.evaluate((k) => window.StreetFilm.foot(k), sc); await pg.waitForFunction((k) => { const f = document.querySelector('.s3d-footer > .sfilm'); return f && f.classList.contains('is-ready') && f.dataset.src.startsWith(k); }, sc, { timeout: 12000 }).catch(() => {});
    return pg.evaluate(() => { const one = (f) => { const c = f.querySelector('.sf-cv'); const b = f.querySelector('.sf-box').getBoundingClientRect(); return { src: f.dataset.src, px: c.width, css: Math.round(b.width), k: +(c.width / b.width).toFixed(2) }; }; return { hud: one(document.querySelector('#hudBar .sfilm')), foot: one(document.querySelector('.s3d-footer > .sfilm')) }; }); };
  {
    const { ctx, pg } = await open({ width: 393, height: 852 }, true);
    const m = await info(pg, 'city');
    chk(/-m$/.test(m.hud.src) && m.hud.k >= 2, `手機：三格讀直的那一套，比畫面細 ${m.hud.k} 倍（${JSON.stringify(m.hud)}）`);
    chk(/-[md]$/.test(m.foot.src) && m.foot.k >= 2, `手機：最下面的場景也夠細（${JSON.stringify(m.foot)}）`);
    const got = reqs(pg); await pg.reload(); await pg.waitForSelector('#hudBar .sfilm.is-ready', { timeout: 15000 }); await pg.waitForTimeout(800);
    const kinds = [...new Set(got)]; chk(kinds.length <= 3 && !kinds.some((k) => /-w$/.test(k)), `手機：只下載正在看的那幾張，不載電腦用的長條 ${kinds.join(' ')}`);
    chk(await pg.evaluate(() => [...document.querySelectorAll('#hudBar .hud-cell')].every((c) => getComputedStyle(c, '::after').backgroundImage === 'none') && /gradient/.test(getComputedStyle(document.querySelector('#hudBar'), '::after').backgroundImage)), '手機：三格也是一整幅（每格沒有自己的壓暗，整幅底下那道還在）');
    chk(pg.errs.length === 0, `手機沒有錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  {
    const { ctx, pg } = await open({ width: 1920, height: 1080 }, false);
    const m = await info(pg, 'city');
    chk(/-[dw]$/.test(m.hud.src) && m.hud.k >= 1, `電腦：三格的圖不比畫面粗（${JSON.stringify(m.hud)}）`);
    chk(/-w$/.test(m.foot.src) && m.foot.k >= 1, `電腦：最下面讀長條那一套（${JSON.stringify(m.foot)}）`);
    await pg.click('.tab[data-tab="cal"]'); await pg.waitForFunction(() => document.querySelector('#epHero > .sfilm.is-ready'), null, { timeout: 12000 }).catch(() => {});
    chk(await pg.evaluate(() => { const f = document.querySelector('#epHero > .sfilm'); return !!f && /-w$/.test(f.dataset.src) && f.querySelector('.sf-cv').width >= f.clientWidth; }), '電腦：行事曆開頭的海報也讀長條那一套、不比畫面粗');
    // 版本 701（使用者 2026/12/27「我想要電腦板上面三格的不要分的那麼明顯」）：電腦上每格不再各蓋一層漸層，整幅只留底下那道壓暗
    await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(600);
    const seam = await pg.evaluate(() => { const cs = [...document.querySelectorAll('#hudBar .hud-cell')]; return { cell: cs.map((c) => getComputedStyle(c, '::after').backgroundImage), bar: getComputedStyle(document.querySelector('#hudBar'), '::after').backgroundImage.length > 40,
      shadow: getComputedStyle(document.querySelector('#hudBar .hud-txt')).textShadow !== 'none', click: cs.length === 3 }; });
    chk(seam.cell.every((b) => b === 'none') && seam.bar && seam.shadow && seam.click, `電腦：三格是一整幅連續的畫面（每格沒有自己的漸層、整幅的壓暗還在、字有陰影） ${JSON.stringify(seam.cell)}`);
    chk(pg.errs.length === 0, `電腦沒有錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `\n${fail} 項沒過` : '\n全部通過'); process.exit(fail ? 1 : 0);
})();

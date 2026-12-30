// 版本 754：平常的七種風景、頁首、最下面、其他分頁都放實拍影片；跨年晚上照舊；載不到退回原本的圖。假名假地址
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9954;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (id, city, district) => ({ id, source: 'A.csv', company: `假名第${id}有限公司`, aliases: [], taxId: `3000001${id}`, grade: '', founded: '2018', capital: '8,000', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: `${city}${district}測試路${id}號`, city, district, notesRaw: '', timeline: [], outcome: 'contacted', nextDate: '', lastDate: '2026-10-02', addedDate: '2026-09-01' });
const SEED = [mk('1', '新北市', '三重區'), mk('2', '臺北市', '北投區'), mk('3', '臺中市', '大安區')];
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const open = async (vp, mobile, HM, visits, init, block) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1; window.__areas=1; ${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T${HM}:00').getTime(); class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' })); if (block) await ctx.route(block, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async ([r, visits, d]) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0');
      for (const [recordId, text, at] of visits) { await window.Store.addLog({ recordId, date: '2026-10-02', text, outcome: 'contacted', meeting: true, meetingDate: d, meetingArrive: at, meetingDepart: '', createdAt: Date.now() - 9000 + Number(recordId) }); await window.Store.setState({ recordId, nextDate: d, lastDate: '2026-10-02', outcome: 'contacted', updatedAt: Date.now() }); } }, [SEED, visits, TODAY]);
    await pg.reload(); await pg.waitForSelector('#btnImport'); return { ctx, pg };
  };
  const src = (pg) => pg.evaluate(() => { const f = document.querySelector('#hudBar > .sfilm'); return f ? `${f.dataset.scene}|${f.dataset.src}` : ''; });
  const is = async (pg, re) => { await pg.waitForFunction((s) => { const f = document.querySelector('#hudBar > .sfilm.is-ready'); return f && new RegExp(s).test(f.dataset.src || ''); }, re, { timeout: 9000 }).catch(() => {}); return new RegExp(re).test((await src(pg)).split('|')[1] || ''); };
  const PC = { width: 1910, height: 1006 }; const go = [['1', '約週三上午到公司拜訪', '10:30']];

  const real = (pg) => pg.evaluate(() => { const f = document.querySelector('#hudBar > .sfilm.is-ready'); return f ? [f.dataset.scene, f.dataset.real, f.classList.contains('is-real'), f.querySelector('.sf-vid').getAttribute('src') || ''].join('|') : ''; });
  const isR = async (pg, re) => { for (let i = 0; i < 30; i += 1) { if (new RegExp(re).test(await real(pg))) return true; await pg.waitForTimeout(300); } return false; };
  const ME = "Object.defineProperty(navigator,'webdriver',{get:()=>false}); window.__areas=0;";
  const FOOTS = ['road', 'sea', 'city', 'hills', 'isles', 'palms', 'drive']; const have = (k) => ['mp4', 'webp'].every((x) => fs.existsSync(path.join(ROOT, `assets/img/real/cg/${k}.${x}`)));
  for (const [vp, m, hm, t, wx] of [[PC, false, '09:00', 'day', ''], [{ width: 393, height: 852 }, true, '17:30', 'dusk', '-rain'], [{ width: 2450, height: 1300 }, false, '21:00', 'night', '']]) {
    const { ctx, pg } = await open(vp, m, hm, [], `${ME} window.__season='${wx ? 'rain' : 'none'}';`); const name = `${vp.width} 寬、${t}${wx}`;
    const all = await pg.evaluate(([F, t]) => F.map((s) => [s, window.StreetFilm.realOf(s, t, 'd')]), [FOOTS, t]);
    chk(all.every(([, k]) => new RegExp(`^r-[a-z]+-${t}${wx}$`).test(k) && have(k)), `${name}：七種風景都有實拍影片（${all.map((x) => x.join('＝')).join('、')}）`);
    chk(new Set(all.map((x) => x[1])).size >= 4, `${name}：至少四支不一樣`);
    chk(await isR(pg, `\\|r-[a-z]+-${t}${wx}\\|true\\|.*\\.mp4`), `${name}：三格放實拍影片（${await real(pg)}）`);
    const look = await pg.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); window.StreetFilm.refresh(); const s = document.querySelector('.sf-still-sky'); const a = document.querySelector('.sf-credit'); return [s.dataset.src, a ? a.textContent : '', a ? a.href : '', (document.querySelector('.sf-still-shore') || { dataset: {} }).dataset.src].join('|'); });
    chk(new RegExp(`^sky-r-${t}(-cloud|-rain)?\\|頁首照片：.+CC BY.+commons\\.wikimedia\\.org.+\\|r-`).test(look), `${name}：頁首、最下面也是真的，寫出處（${look}）`);
    chk(!pg.errs.length, `${name}：沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', [], `${ME} window.__season='none';`, /\/r-[a-z]+-day\.(webp|mp4)/); await pg.waitForFunction(() => document.querySelector('#hudBar > .sfilm.is-ready'), null, { timeout: 15000 }).catch(() => {}); const g = await real(pg); chk(/^\w+\|\|false/.test(g), `影片載不到：退回原本的風景，不會空白（${g}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '21:00', [], `${ME} window.__season='newyear';`); const g = await pg.evaluate(() => ['city', 'sea'].map((s) => window.StreetFilm.realOf(s, 'night', 'd')).join('') + document.querySelector('.sf-still-sky').dataset.src); chk(g === 'sky-night', `跨年晚上照舊是跨年晚上版（${g}）`); await ctx.close(); }
  // 版本 758：節慶也是真的實拍；過年白天、黃昏、晚上、下雨都有，其他的是夜景；載不到退回原本算好的那一張
  for (const [f, hm, t, sc] of [['lunar', '09:00', 'day', 'drive'], ['lunar-rain', '17:30', 'dusk', 'drive'], ['lunar', '21:00', 'night', 'drive'], ['yuanxiao', '21:00', 'night', 'hills'], ['xmas-rain', '21:00', 'night', 'palms']]) { const { ctx, pg } = await open(PC, false, hm, [], `${ME} window.__season='${f}';`); const k = `r-f-${f.replace('-rain', '')}-${t}${/rain/.test(f) ? '-rain' : ''}`; const ok = await isR(pg, `^${sc}\\|${k}\\|true\\|.*\\.mp4`); const fly = await pg.evaluate(() => window.Season.real(window.Season.pick())); chk(ok && fly && have(k) && !pg.errs.length, `節慶 ${f} ${t}：三格放 ${k}（${await real(pg)}）${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '17:30', [], ME, null); const miss = await pg.evaluate(() => Object.entries(window.Season.REAL).flatMap(([k, L]) => L.flatMap((t) => ['', '-rain'].map((r) => `r-f-${k}-${t}${r}`)))); const no = miss.filter((k) => !/^r-f-(qixi|zhongqiu)-night-rain$/.test(k) && !have(k)); chk(!no.length, `節慶的影片 ${miss.length - 2} 支都在 ${no}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '17:30', [], `${ME} window.__season='lunar';`, /\/r-f-.*\.(webp|mp4)/); await pg.waitForFunction(() => { const f = document.querySelector('#hudBar > .sfilm.is-ready'); return f && /drive-dusk-.-lunar/.test(f.dataset.src); }, null, { timeout: 15000 }).catch(() => {}); const g = `${await real(pg)}｜${await src(pg)}`; chk(/^drive\|\|false.*drive-dusk-.-lunar$/.test(g), `節慶影片載不到：退回原本的過年那一張（${g}）`); await ctx.close(); }
  console.log(fail ? `FAIL ${fail}` : '全部通過'); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
})();

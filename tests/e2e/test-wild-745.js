// 版本 745：偶爾才看得到的鯨魚、海豚；雷雨的閃電；颱風天換成大浪、吹彎的樹（載不到用下雨那一套）
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9945;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (id, city, district) => ({ id, source: 'A.csv', company: `假名第${id}有限公司`, aliases: [], taxId: `3000001${id}`, grade: '', founded: '2018', capital: '8,000', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: `${city}${district}測試路${id}號`, city, district, notesRaw: '', timeline: [], outcome: 'contacted', nextDate: '', lastDate: '2026-10-02', addedDate: '2026-09-01' });
const SEED = [mk('1', '臺北市', '北投區'), mk('2', '新北市', '新莊區'), mk('3', '臺中市', '大安區')];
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
 

  const F = (pg, k) => pg.evaluate((k) => { window.StreetFilm.foot(k === 'city' ? 'road' : 'city'); window.StreetFilm.hud(k); }, k); const go = (pg) => pg.evaluate(() => { document.documentElement.classList.remove('no-motion'); }); const PC = { width: 1910, height: 1006 };
  const wild = async (pg, k) => { await pg.waitForTimeout(600); const r = await pg.evaluate((k) => window.StreetFilm.wild(k), k); const ok = await pg.waitForFunction((k) => document.querySelector(`#hudBar .sf-ev.${k}.go`), k, { timeout: 5000 }).then(() => true, () => false); return { r: r[0], ok, at: ok ? await pg.evaluate((k) => { const e = document.querySelector(`#hudBar .sf-ev.${k}.go`).getBoundingClientRect(); const b = document.querySelector('#hudBar > .sfilm').getBoundingClientRect(); const J = document.querySelector('#hudBar .sf-box').getBoundingClientRect(); return { in: e.left >= b.left - 1 && e.right <= b.right + 1, low: (e.bottom - J.top) / J.height, w: e.width }; }, k) : null }; };
  for (const [name, vp, mob, hm, tod] of [['手機、白天', { width: 393, height: 852 }, true, '10:00', 'day'], ['公司電腦、黃昏', PC, false, '17:40', 'dusk'], ['寬螢幕、晚上', { width: 2500, height: 1300 }, false, '21:00', 'night']]) {
    const { ctx, pg } = await open(vp, mob, hm, []); await go(pg); await F(pg, 'sea'); chk(await is(pg, `^sea-${tod}-`), `${name}：海邊`);
    for (const k of ['whale', 'dolphin']) { const m = await wild(pg, k); chk(m.r && m.ok && m.at.in && m.at.low > 0.5, `${name}：${k === 'whale' ? '鯨魚' : '海豚'}出來了，整隻在畫面裡、在水面上 ${JSON.stringify(m.at)}`); await pg.evaluate((k) => document.querySelector(`#hudBar .sf-ev.${k}`).getAnimations().forEach((a) => a.finish()), k); }
    chk(!pg.errs.length, `${name}：沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '10:00', []); await go(pg); await F(pg, 'drive'); await is(pg, '^drive-'); chk((await pg.evaluate(() => window.StreetFilm.wild('whale')))[0] === false, '不靠海的場景沒有鯨魚'); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '10:00', [], "window.__season='rain'; window.__weather='storm';"); await go(pg); await F(pg, 'sea'); chk(await is(pg, '^sea-day-[dw]-rain$'), '雷雨：下雨的海'); chk((await pg.evaluate(() => window.StreetFilm.wild('whale')))[0] === false, '下雨沒有鯨魚');
    chk(await pg.evaluate(() => window.Season.bolt()), '天氣是雷雨才打雷'); chk((await pg.evaluate(() => { const r = window.StreetFilm.strike(); return [r[0], document.querySelectorAll('#hudBar .sf-storm canvas').length, document.querySelectorAll('#hudBar .sf-flash').length]; })).join() === 'true,1,1', '閃電：一道光＋天空亮一下'); await pg.waitForFunction(() => !document.querySelector('#hudBar .sf-storm').children.length, null, { timeout: 5000 }).catch(() => {}); chk(await pg.evaluate(() => !document.querySelector('#hudBar .sf-storm').children.length), '閃完就收掉'); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  for (const k of ['palms', 'city', 'sea', 'hills', 'isles', 'drive', 'road']) { const { ctx, pg } = await open(PC, false, '10:00', [], "window.__season='rain'; window.__wind='gale';"); await F(pg, k); chk(await is(pg, `^${k}-day-[dw]-gale$`), `颱風天：${k}（${await src(pg)}）`); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '10:00', [], "window.__season='rain'; window.__wind='gale';", /-gale/); await F(pg, 'palms'); chk(await is(pg, '^palms-day-[dw]-rain$'), '颱風的圖載不到：用下雨那一套'); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '10:00', []); const g = await pg.evaluate(() => [window.Weather.galeOf(12, 18), window.Weather.galeOf(5, 25), window.Weather.galeOf(9, 20), window.Weather.galeOf(null, null)]); chk(g.join() === 'true,true,false,false', `颱風天的門檻 ${g}`); await ctx.close(); }
  { const D = path.join(ROOT, 'assets/img/real/cg'); const miss = []; ['city', 'sea', 'palms', 'hills', 'isles', 'drive', 'road'].forEach((s) => ['m', 'd', 'w'].forEach((f) => { [`${s}-${f}-k-gale.webp`].concat(['day', 'dusk', 'night'].map((t) => `${s}-${t}-${f}-gale.webp`), ['isles', 'palms', 'road', 'drive'].includes(s) ? [`${s}-${f}-f-gale.webp`] : []).forEach((n) => { if (!fs.existsSync(path.join(D, n))) miss.push(n); }); })); chk(!miss.length, `颱風天的圖都在 ${miss.slice(0, 5)}`); }
  console.log(fail ? `FAIL ${fail}` : 'ALL PASS'); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
})();

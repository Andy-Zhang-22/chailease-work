// 版本 747：今天去哪一區，三格後面就是哪一區（約在哪裡優先、沒寫看公司地址；晴、雨、時段都對；圖載不到就照平常；晚上節慶優先；開場影片借最像的場景）。假名假地址
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9944;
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
  const PC = { width: 1910, height: 1006 }; const go = [['1', '約週三上午到公司拜訪', '10:30']];

  { const { ctx, pg } = await open(PC, false, '09:00', go); chk(await is(pg, '^beitou-day-[dw]$'), `公司電腦、白天：今天去北投就是北投（${await src(pg)}）`);
    chk(await pg.evaluate(() => window.StreetFilm.area(undefined)) === 'beitou', '重畫名單頁還是北投');
    chk(await pg.evaluate(() => { const f = document.querySelector('#hudBar > .sfilm'); const c = window.Epic.clips(f); return !!c && c.s === "hills" && c.soft; }), '開場影片借最像的場景、直接淡過去');
    await pg.evaluate(() => { window.StreetFilm.area(''); }); await pg.waitForFunction(() => !window.Area.has(document.querySelector('#hudBar > .sfilm').dataset.scene), null, { timeout: 8000 }).catch(() => {});
    chk(!/beitou/.test(await src(pg)), '沒有拜訪了就換回平常的場景'); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open({ width: 393, height: 852 }, true, '09:00', go, "window.__season='rain';"); chk(await is(pg, '^beitou-day-[mdw]-rain$'), `手機、下雨：北投的雨天（${await src(pg)}）`); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', [['2', '約週三上午訪場（在門市新北市三芝區測試街5號）', '10:30']]); chk(await is(pg, '^sanzhi-day-'), `約在別的地方：看約的那一區，不是公司那一區（${await src(pg)}）`); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', [['3', '約週三上午到公司拜訪', '10:30']]); await pg.waitForTimeout(2500); chk(!(await pg.evaluate(() => window.Area.has(document.querySelector('#hudBar > .sfilm').dataset.scene))), `臺中大安不會變成臺北大安（${await src(pg)}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', go, '', /cg\/(r-)?beitou-/); chk(await is(pg, '^(city|sea|palms|hills|isles|drive|road)-day-'), `那一區的圖載不到：照平常的場景（${await src(pg)}）`); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '21:00', go, "window.__season='newyear';"); await pg.waitForTimeout(2500); chk(!/beitou/.test(await src(pg)), `晚上遇到節慶：節慶優先（${await src(pg)}）`); await ctx.close(); }
  // 版本 759：人在哪一區就是哪一區（真的定位或自己選的）；先後＝人在哪裡 → 今天拜訪的區 → 平常
  { const { ctx, pg } = await open(PC, false, '09:00', go); await is(pg, '^beitou-day-'); const wx0 = (o) => pg.evaluate(async (v) => { localStorage.removeItem('weather-place'); localStorage.setItem('weather-now', JSON.stringify({ at: Date.now(), kind: 'clear', ...v })); await window.Weather.refresh(); }, o);
    await wx0({ near: true, area: '新北市板橋區' }); await pg.waitForTimeout(600); chk(await is(pg, '^beitou-day-') && await pg.evaluate(() => window.StreetFilm.area()) === 'beitou', `版本 768：今天還有沒去的拜訪（北投），人在板橋也先放下一站（${await src(pg)}）`);
    await pg.evaluate(() => { window.Area.next = () => ''; window.StreetFilm.area('beitou', ''); });   // 下面照「今天的拜訪都去完了」來看：人在哪裡就放哪裡
    const wx = (o) => pg.evaluate(async (v) => { localStorage.removeItem('weather-place'); localStorage.setItem('weather-now', JSON.stringify({ at: Date.now(), kind: 'clear', ...v })); await window.Weather.refresh(); }, o);
    await wx({ near: true, area: '新北市板橋區' }); chk(await is(pg, '^banqiao-day-'), `拜訪都去完、人在板橋：換成板橋（${await src(pg)}）`);
    for (const [ar, k] of [['宜蘭縣蘇澳鎮', 'suao'], ['宜蘭縣大同鄉', 'ydatong'], ['宜蘭縣宜蘭市', 'yilan'], ['宜蘭縣頭城鎮', 'toucheng']]) { await wx({ near: true, area: ar }); chk(await is(pg, `^${k}-day-`), `版本 761：人在${ar}就放那個鄉鎮（${await src(pg)}）`); const hs = await pg.evaluate(() => (document.querySelector('.sf-still-sky') || { dataset: {} }).dataset.src || ''); chk(hs.startsWith(`r-${k}-day`), `版本 766：頁首也換成那個鄉鎮（${hs}）`); }
    await wx({ near: true, area: '宜蘭縣五結鄉' }); chk(await is(pg, '^luodong-day-'), `版本 768：五結的照片普通，改放隔壁羅東的（${await src(pg)}）`);
    { const st = await pg.evaluate(() => { const v = document.querySelector('.sf-still-sky'); return [v.style.backgroundPosition, getComputedStyle(v, '::before').animationName, v.parentNode.style.getPropertyValue('--sky-dim') !== '', getComputedStyle(v).filter].join('|'); }); chk(/^50% \d+%\|sky-push\|/.test(st), `版本 768：頁首照天際線裁、極慢推近（${st}）`); }
    await wx({ near: true, area: '基隆市仁愛區' }); chk(await is(pg, '^keelung-day-'), `移動到基隆：跟著換（${await src(pg)}）`);
    chk(/^\d+\|keelung$/.test(await pg.evaluate(() => localStorage.getItem('sf-here'))), '這台裝置只記區的代號，沒有座標');
    await wx({ why: 'timeout' }); chk(await pg.evaluate(() => window.StreetFilm.area()) === 'keelung', '這次等不到定位：先照上一次的');
    await wx({ why: 'rough' }); chk(await is(pg, '^beitou-day-'), `電腦定位不準（天氣用預設新莊）：不當成人在新莊，照今天拜訪的區（${await src(pg)}）`);
    await wx({ near: true, area: '臺中市大安區' }); chk(await is(pg, '^beitou-day-') && await pg.evaluate(() => window.StreetFilm.area()) === 'beitou', '人在外縣市：照今天拜訪的區');
    await pg.evaluate(async () => { localStorage.setItem('weather-place', '新北市淡水區'); localStorage.setItem('weather-now', JSON.stringify({ at: Date.now(), kind: 'clear', near: true, area: '新北市淡水區', pick: '新北市淡水區' })); await window.Weather.refresh(); });
    chk(await is(pg, '^tamsui-day-'), `自己選了淡水：就是淡水（${await src(pg)}）`); await pg.reload(); chk(await is(pg, '^tamsui-day-'), `重開一打開就是那一區（${await src(pg)}）`);
    chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '21:00', [], "window.__season='newyear'; localStorage.setItem('sf-here', window.__now + '|banqiao');"); await pg.waitForTimeout(2500); chk(!/banqiao/.test(await src(pg)), `晚上遇到節慶：節慶還是優先（${await src(pg)}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', go, 'window.__areas=0;'); await pg.waitForTimeout(1500); chk(!/beitou/.test(await src(pg)), '自動化瀏覽器預設不換'); await ctx.close(); }
  console.log(fail ? `FAIL ${fail}` : '全部通過'); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
})();

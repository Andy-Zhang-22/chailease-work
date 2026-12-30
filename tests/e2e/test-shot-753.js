// 版本 753～758：北北基桃每一區都放自己的實拍影片，時段、下雨都對；別的縣市照平常。假名假地址
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9953;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (id, city, district) => ({ id, source: 'A.csv', company: `假名第${id}有限公司`, aliases: [], taxId: `3000001${id}`, grade: '', founded: '2018', capital: '8,000', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: `${city}${district}測試路${id}號`, city, district, notesRaw: '', timeline: [], outcome: 'contacted', nextDate: '', lastDate: '2026-10-02', addedDate: '2026-09-01' });
const SEED = [mk('1', '新北市', '三重區'), mk('2', '臺北市', '中正區'), mk('3', '臺中市', '大安區'), mk('4', '新北市', '八里區'), mk('5', '新北市', '三峽區'), mk('6', '臺北市', '信義區')];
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
  const ME = "Object.defineProperty(navigator,'webdriver',{get:()=>false}); window.__areas=0;";   // 照真的瀏覽器：只放有實拍影片的區
  for (const [vp, m, hm, t] of [[PC, false, '09:00', 'day'], [{ width: 393, height: 852 }, true, '17:30', 'dusk'], [{ width: 2450, height: 1300 }, false, '21:00', 'night']]) {
    const { ctx, pg } = await open(vp, m, hm, go, `${ME} window.__season='none';`); chk(await isR(pg, `^sanchong\\|r-sanchong-${t}\\|true\\|.*r-sanchong-${t}\\.mp4`), `今天去三重、${vp.width} 寬、${t}：放三重的實拍影片（${await real(pg)}）`); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', go, `${ME} window.__season='rain';`); chk(await isR(pg, '^sanchong\\|r-sanchong-day-rain\\|true'), `下雨放雨天那支（${await real(pg)}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', go, `${ME} window.__season='newday';`); chk(await isR(pg, '^sanchong\\|r-sanchong-day\\|true'), `跨年白天有拜訪：看要去的那一區（${await real(pg)}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '21:00', go, `${ME} window.__season='newyear';`); await pg.waitForTimeout(3000); chk(!/sanchong/.test(await real(pg)), `跨年晚上照舊是跨年晚上版（${await real(pg)}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '09:00', [['3', '約週三上午到公司拜訪', '10:30']], `${ME} window.__season='none';`); await pg.waitForTimeout(3000); chk(!(await pg.evaluate(() => window.Area.has(document.querySelector('#hudBar > .sfilm').dataset.scene))), `北北基桃以外照平常的風景（${await real(pg)}）`); await ctx.close(); }
  { // 版本 755：其他八區
    const E = ['xinzhuang', 'luzhou', 'bali', 'wugu', 'tamsui', 'linkou', 'shulin', 'taishan', 'banqiao', 'zhonghe', 'tucheng', 'xindian', 'sanxia', 'xizhi', 'ruifang', 'yonghe', 'daan', 'beitou', 'shilin', 'songshan', 'neihu', 'wanhua', 'zhongshan', 'wenshan', 'datong', 'nangang', 'taoyuan', 'zhongli', 'pingzhen', 'luzhu', 'keelung', 'yingge', 'shenkeng', 'shiding', 'pinglin', 'wulai', 'sanzhi', 'shimen', 'jinshan', 'wanli', 'gongliao', 'shuangxi', 'pingxi', 'zhongzheng', 'bade', 'yangmei', 'daxi', 'longtan', 'guishan', 'dayuan', 'guanyin', 'xinwu', 'fuxing']; const { ctx, pg } = await open(PC, false, '17:30', [['4', '約週三上午到公司拜訪', '10:30']], `${ME} window.__season='none';`);
    const miss = []; for (const k of E) for (const t of ['day', 'dusk', 'night']) for (const w of ['', '-rain']) for (const x of ['mp4', 'webp']) if (!fs.existsSync(path.join(ROOT, `assets/img/real/cg/r-${k}-${t}${w}.${x}`))) miss.push(`${k}-${t}${w}.${x}`);
    chk(!miss.length, `${E.length} 區的影片檔都在（缺 ${miss.join('、') || '0'}）`);
    const all = await pg.evaluate((E) => E.map((k) => window.StreetFilm.realOf(k, 'dusk', 'd')), E); chk(all.every((k, i) => k === `r-${E[i]}-dusk`), `${E.length} 區都放自己的（${all.filter((k, i) => k !== `r-${E[i]}-dusk`).join('、') || '都對'}）`);
    chk(await isR(pg, '^bali\\|r-bali-dusk\\|true'), `今天去八里：放八里的影片（${await real(pg)}）`); await pg.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); window.StreetFilm.refresh(); }); const c = await pg.evaluate(() => { const a = document.querySelector('.sf-credit-area'); return a ? `${a.textContent}|${a.href}` : ''; });
    chk(/^首頁照片：Ludovic.+CC BY-SA.+commons\.wikimedia/.test(c), `寫出處（${c}）`); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  { // 版本 757：黃昏用另一張真的照片，出處要跟著換；信義放臺北 101
    const cr = (pg) => pg.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); window.StreetFilm.refresh(); const a = document.querySelector('.sf-credit-area'); return a ? `${a.textContent}|${decodeURIComponent(a.href)}` : ''; });
    for (const [season, who, f] of [['none', 'Samuel', 'r-sanxia-dusk'], ['rain', '曾成訓', 'r-sanxia-dusk-rain']]) { const { ctx, pg } = await open(PC, false, '17:30', [['5', '約週三上午到公司拜訪', '10:30']], `${ME} window.__season='${season}';`); chk(await isR(pg, `^sanxia\\|${f}\\|true`), `三峽黃昏（${season}）：${await real(pg)}`); const c = await cr(pg); chk(c.includes(who), `出處是那一張的（${c}）`); await ctx.close(); }
    const { ctx, pg } = await open(PC, false, '09:00', [['6', '約週三上午到公司拜訪', '10:30']], `${ME} window.__season='none';`); chk(await isR(pg, '^xinyi\\|r-taipei-day\\|true'), `信義放臺北 101 的實拍（${await real(pg)}）`); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await ctx.close(); }
  console.log(fail ? `FAIL ${fail}` : '全部通過'); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
})();

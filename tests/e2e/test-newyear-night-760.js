// 版本 760：跨年晚上也是實拍（真的臺北 101 夜景＋真的煙火），手機、電腦、寬螢幕、下雨各一支；頁首是真的夜景；載不到退回原本算的。假名假地址
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9960;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-12-31';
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
  const NY = `${ME} window.__season='newyear';`;
  for (const [name, vp, mob, se, want] of [['公司電腦', PC, 0, 'newyear', 'ny-night-w'], ['Mac 寬螢幕', { width: 2450, height: 1300 }, 0, 'newyear', 'ny-night-w'], ['手機', { width: 393, height: 852 }, 1, 'newyear', 'ny-night-m'], ['公司電腦下雨', PC, 0, 'newyear-rain', 'ny-night-w-rain'], ['手機下雨', { width: 393, height: 852 }, 1, 'newyear-rain', 'ny-night-m-rain']]) {
    const { ctx, pg } = await open(vp, mob, '21:00', [], `${ME} window.__season='${se}';`); const ok = await isR(pg, `\\|${want}\\|true`);
    const g = await pg.evaluate(() => ({ sky: document.querySelector('.sf-still-sky').dataset.src, credit: [...document.querySelectorAll('.sf-credit')].map((e) => e.textContent).join(''), flags: document.querySelectorAll('.sf-festoon').length }));
    chk(ok, `${name}：跨年晚上放實拍 ${want}（${await real(pg)}）`); chk(/^sky-r-night/.test(g.sky), `${name}：頁首是真的夜景（${g.sky}）`); chk(!/Bob Tan/.test(g.credit), `${name}：出處不寫白天那張的攝影者`); chk(!pg.errs.length, `${name}：沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  { const { ctx, pg } = await open(PC, false, '21:00', go.map((v) => v), NY); const ok = await isR(pg, '\\|ny-night-d\\|true'); chk(ok, `有拜訪時左邊那一格放 ny-night-d（${await real(pg)}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '21:00', [], NY, /ny-night-.*\.(mp4|webp)/); await pg.waitForTimeout(2500); const s = await src(pg); chk(/-night-/.test(s) && !pg.errs.length, `影片載不到退回原本算的跨年晚上（${s}）`); await ctx.close(); }
  { const { ctx, pg } = await open(PC, false, '21:00', [], "window.__season='newyear';"); await pg.waitForTimeout(1500); const g = await pg.evaluate(() => window.StreetFilm.realOf('city', 'night', 'w')); chk(g === '', `自動化瀏覽器照舊不放實拍（${g}）`); await ctx.close(); }
  for (const f of ['w', 'd', 'm']) for (const r of ['', '-rain']) { const p = path.join(ROOT, `assets/img/real/cg/ny-night-${f}${r}`); const ok = fs.existsSync(`${p}.mp4`) && fs.existsSync(`${p}.webp`) && fs.statSync(`${p}.mp4`).size < 3e6; chk(ok, `ny-night-${f}${r} 有影片和封面、小於 3 MB`); }
  await br.close(); srv.close(); console.log(fail ? `\n${fail} 項失敗` : '\n全部通過'); process.exit(fail ? 1 : 0);
})();

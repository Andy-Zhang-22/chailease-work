// 版本 731（使用者 2026/12/29「趕快做塔吊」）：城市場景右邊的工地——本月每多一場拜訪，樓多一層；塔吊的底在水面上、整支在畫面裡、不壓到字；別的場景不出現
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9931;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: '300000' + String(10 + i), grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-33' + String(10 + i), phones: [{ digits: '02222233' + String(10 + i), ext: '', note: '' }], owner: '', keyman: '', industry: '', address: `新北市新莊區中正路${i}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
const SEED = Array.from({ length: 12 }, (_, i) => mk(i + 1));
SEED.forEach((r) => { r.owner = '王小明'; });   // 有負責人，詳細頁才有那張海報
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const open = async (vp, mobile, HM, init) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1;${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T${HM}:00').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0');
      const now = Date.now(); for (let i = 1; i <= 5; i += 1) await window.Store.setState({ recordId: String(i), nextDate: '2026-10-07', outcome: 'new', updatedAt: now });
      // 今天兩通（第 6、7 家）、三天前一通（第 8 家）、這週約到一場拜訪（第 6 家，明天去）
      await window.Store.addLog({ recordId: '6', date: '2026-10-07', text: '老闆說想了解，約明天過去', outcome: 'contacted', meeting: true, meetingDate: '2026-10-08', createdAt: now - 3000 });
      await window.Store.setState({ recordId: '6', nextDate: '2026-10-08', outcome: 'contacted', updatedAt: now });
      await window.Store.addLog({ recordId: '7', date: '2026-10-07', text: '會計接的，老闆不在', outcome: 'contacted', createdAt: now - 2000 });
      await window.Store.setState({ recordId: '7', nextDate: '2026-10-20', outcome: 'contacted', updatedAt: now });
      await window.Store.addLog({ recordId: '8', date: '2026-10-04', text: '老闆說月底再聯絡', outcome: 'contacted', createdAt: now - 9000 });
      await window.Store.setState({ recordId: '8', nextDate: '2026-10-30', outcome: 'contacted', updatedAt: now }); }, SEED);
    await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
    return { ctx, pg };
  };


  const wait = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
  const setStats = (pg, o) => pg.evaluate((o) => { const f = window.__realStats || (window.__realStats = window.StreetFilm.stats); window.StreetFilm.stats = () => f(o); f(o); }, o);

  const show = async (pg, k, month, goal) => { await setStats(pg, { calls: 5, week: 1, month, goalMonth: goal || 18, lastMonth: 0 }); await pg.evaluate((x) => { window.StreetFilm.foot(x === 'city' ? 'road' : 'city'); window.StreetFilm.hud(x); }, k); };
  const at = (pg) => pg.evaluate(() => { const f = document.querySelector('#hudBar > .sfilm'); const s = f.querySelector('.sf-site'); const i = s.querySelector('img'); const r = i.getBoundingClientRect(); const b = f.getBoundingClientRect(); const box = f.querySelector('.sf-box').getBoundingClientRect();
    const words = [...document.querySelectorAll('#hudBar .hud-cell *')].filter((e) => !e.children.length && e.textContent.trim()).map((e) => e.getBoundingClientRect()).filter((q) => q.width > 2 && q.height > 2);
    return { on: s.classList.contains('is-on'), floor: s.dataset.floor, src: i.src.split('/').pop().split('?')[0], ok: i.naturalWidth > 0, tod: f.dataset.tod, red: s.querySelectorAll('.sf-red i').length, in: r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom < b.bottom, sea: r.bottom - (box.top + 0.55 * box.height), h: b.height, hit: words.some((q) => q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1), hook: [...s.querySelectorAll('.sf-hook')].map((e) => e.getBoundingClientRect().height) }; });
  const up = (pg, n) => wait(pg, (n) => { const s = document.querySelector('#hudBar > .sfilm .sf-site'); return s && s.classList.contains('is-on') && s.dataset.floor === n && s.querySelector('img').complete && s.querySelector('img').naturalWidth > 0; }, String(n));

  const DIR = path.join(ROOT, 'assets/img/real/cg'); const J = JSON.parse(fs.readFileSync(path.join(DIR, 'site.json'), 'utf8'));
  chk(J.lv.length === 19 && ['day', 'dusk', 'night'].every((t) => J.lv.every((_, i) => fs.existsSync(path.join(DIR, `site-${t}-${i}.webp`)))), '三個時段、0～18 層的圖都在');
  chk(J.lv.every((l, i) => !i || l.hook[0][1] <= J.lv[i - 1].hook[0][1]) && J.lv[18].hook[0][1] < J.lv[0].hook[0][1] - 0.2, '樓越高，塔吊越高');

  for (const [name, vp, mob, hm, tod] of [['手機、白天', { width: 393, height: 852 }, true, '10:00', 'day'], ['公司電腦、黃昏', { width: 1910, height: 1006 }, false, '17:40', 'dusk'], ['寬螢幕、晚上', { width: 2500, height: 1300 }, false, '21:00', 'night']]) {
    const { ctx, pg } = await open(vp, mob, hm); await wait(pg, () => document.querySelector('#hudBar > .sfilm.is-ready'));
    await show(pg, 'city', 0); chk(await up(pg, 0), `${name}：還沒拜訪＝0 層，塔吊已經立起來`);
    await show(pg, 'city', 1); chk(await up(pg, 1), `${name}：1 場＝1 層`);
    await show(pg, 'city', 11); await up(pg, 11); const m = await at(pg);
    chk(m.on && m.floor === '11' && m.src === `site-${tod}-11.webp`, `${name}：11 場＝11 層（${m.src}）`);
    chk(m.in && Math.abs(m.sea) < m.h * 0.08, `${name}：工地整座在畫面裡，底貼著水面（差 ${m.sea.toFixed(1)}px）`);
    chk(!m.hit, `${name}：沒有壓到三格的字`); chk(m.hook.every((v) => v > 10), `${name}：兩條吊索都在`);
    chk(tod === 'day' ? m.red === 0 : m.red > 0, `${name}：紅燈 ${m.red} 顆（白天不亮）`);
    await show(pg, 'city', 30); chk(await up(pg, 18), `${name}：超過目標＝蓋滿 18 層`); const top = await at(pg); chk(top.in && !top.hit, `${name}：蓋滿也不壓字、不超出去`);
    if (mob) {
      await show(pg, 'city', 9, 10); chk(await up(pg, 16), '目標 10 場、去了 9 場＝16 層'); await show(pg, 'city', 29, 30); chk(await up(pg, 17), '差一場不算蓋滿（17 層）');
      await show(pg, 'sea', 11); await wait(pg, () => document.querySelector('#hudBar > .sfilm').dataset.scene === 'sea' && !document.querySelector('#hudBar > .sfilm .sf-site').classList.contains('is-on')); chk(!(await at(pg)).on, '換到別的場景：工地收起來');
    }
    chk(!pg.errs.length, `${name}：沒有程式錯誤 ${pg.errs.join('；')}`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(fail ? `有 ${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

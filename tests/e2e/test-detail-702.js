// 版本 702（使用者 2026/12/27「我想要多塞一些細節進去系統」→「全都做」）：場景上的細節跟著戰績——
//   城市拆層長高、亮的窗＝今天通數、樓頂紅燈、海面碎光、停的船＝本週拜訪場數；卡片「幾天前聯絡」；詳細頁海報的底色跟著熟悉度；其他分頁海報的滑鼠視差
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9902;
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
  const dt = (pg) => pg.evaluate(() => {
    const q = (root, s) => [...document.querySelectorAll(`${root} ${s}`)];
    const bg = (e) => (e ? getComputedStyle(e).backgroundImage : '');
    const foot = document.querySelector('.s3d-footer'); const fr = foot ? foot.getBoundingClientRect() : null;
    return { d: window.StreetFilm.detail, back: bg(document.querySelector('#hudBar .sf-back')), sky: bg(document.querySelector('#hudBar .sf-sky')), ghost: bg(document.querySelector('#hudBar .sf-ghost')),
      win: q('#hudBar', '.sf-win i').length, bcn: q('#hudBar', '.sf-bcn i').length, spk: q('#hudBar', '.sf-spk').length,
      fBack: bg(document.querySelector('.s3d-footer .sf-still')), fSky: bg(document.querySelector('.s3d-footer .sf-sky')), fWin: q('.s3d-footer', '.sf-win i').length, fSpk: q('.s3d-footer', '.sf-spk').length,
      boats: q('.s3d-footer', '.sf-mb').map((b) => { const r = b.getBoundingClientRect(); return { in: r.left >= fr.left - 1 && r.right <= fr.right + 1 && r.top >= fr.top - 1 && r.bottom <= fr.bottom + 1, cx: (r.left + r.right) / 2, w: r.width }; }),
      fw: fr ? fr.width : 0, fl: fr ? fr.left : 0 };
  });
  const setStats = (pg, o) => pg.evaluate((o) => { const f = window.__realStats || (window.__realStats = window.StreetFilm.stats); window.StreetFilm.stats = () => f(o); f(o); }, o);

  // 一、手機、黃昏：城市拆層、亮的窗＝今天通數、樓頂紅燈、停的船＝本週拜訪
  {
    const { ctx, pg } = await open({ width: 393, height: 852 }, true, '17:40');
    chk(await wait(pg, () => window.StreetFilm.detail.ready && window.StreetFilm.detail.stage >= 0), '位置資料（detail.json）載到了，app 有把數字給場景');
    let m = await dt(pg);
    chk(m.d.calls === 2 && m.d.week === 1, `今天 2 通、本週拜訪 1 場 → 場景拿到的是 ${m.d.calls} 通、${m.d.week} 場`);
    chk(/pano\/dusk-base/.test(m.back) && /pano\/dusk-sky0/.test(m.sky), `三格後面：遠景用沒有天際線的底＋天際線一層（這個月 1/18 場＝第 0 階段）${m.sky.slice(-40)}`);
    chk(m.win === 2 && m.bcn > 0, `黃昏：亮的窗 ${m.win} 扇＝今天 2 通；樓頂紅燈 ${m.bcn} 顆`);
    chk(!/2x/.test(m.back + m.sky), '手機讀一倍的那一套');
    await pg.evaluate(() => window.StreetFilm.foot('sea')); await pg.waitForTimeout(500); m = await dt(pg);
    chk(m.boats.length === 1 && m.boats.every((b) => b.in), `最下面（海）：停 ${m.boats.length} 艘＝本週拜訪 1 場，整艘都在圖裡`);
    chk(m.fSpk === 2, '最下面（海）：太陽正下方有碎光（兩張交替）');
    chk(m.boats.every((b) => Math.abs((b.cx - m.fl) / m.fw - 0.5) > 0.08), '停的船不壓在太陽的光路上');
    await setStats(pg, { calls: 200, week: 12, month: 18, goalMonth: 18, lastMonth: 0 }); await pg.waitForTimeout(300); m = await dt(pg);
    chk(m.boats.length >= 4 && m.boats.length <= 7 && m.boats.every((b) => b.in), `本週 12 場：最多 7 艘（手機放得下 ${m.boats.length} 艘），都在圖裡`);
    chk(m.boats.every((b) => (b.cx + b.w / 2 - m.fl) / m.fw < 0.86), '手機：船不停到右下角「回頂端」後面');
    chk(m.win === 90 && /sky3/.test(m.sky) && !m.ghost, `200 通最多亮 90 扇（${m.win}）；這個月達標＝長滿（第 3 階段），沒有淡影`);
    await setStats(pg, { calls: 0, week: 0, month: 0, goalMonth: 18, lastMonth: 18 }); await pg.waitForTimeout(300); m = await dt(pg);
    chk(m.boats.length === 0 && m.win === 0, '0 場 0 通：沒有船、沒有多亮的窗');
    chk(/sky0/.test(m.sky) && /sky3/.test(m.ghost), '月初（7 日以前）這個月還沒拜訪、上個月達標：城市從頭長，後面留上個月的淡影');
    await setStats(pg, { calls: 5, week: 3, month: 12, goalMonth: 18, lastMonth: 0 });
    await pg.evaluate(() => window.StreetFilm.foot('city')); await pg.waitForTimeout(500); m = await dt(pg);
    chk(/foot\/citybase-dusk/.test(m.fBack) && /dusk-citysky2/.test(m.fSky) && m.fWin === 5 && m.boats.length === 3, `最下面（城市）：底＋天際線第 2 階段、亮 ${m.fWin} 扇、停 ${m.boats.length} 艘`);
    await pg.evaluate(() => window.StreetFilm.foot('palms')); await pg.waitForTimeout(400); m = await dt(pg);
    chk(m.boats.length === 0, '樹畫在圖裡的場景（棕櫚）不停船');
    await pg.evaluate(() => window.StreetFilm.foot('road')); await pg.waitForTimeout(400);
    chk(await pg.evaluate(() => !document.querySelector('.s3d-footer .sf-still > .sf-dt')), '換回大道：那層細節拿掉');
    chk(await pg.evaluate(() => [...document.querySelectorAll('.sf-dt')].every((d) => getComputedStyle(d).pointerEvents === 'none')), '細節層不擋點擊');
    // 名單卡片：上次聯絡幾天前
    const ago = await pg.evaluate(() => { const of = (id) => { const c = document.querySelector(`.card[data-rid="${id}"]`); const a = c && c.querySelector('.card-ago'); if (!c) return null; const tel = c.querySelector('.card-due a'); const r1 = a ? a.getBoundingClientRect() : null; const r2 = tel ? tel.getBoundingClientRect() : null;
      return { t: a ? a.textContent : '', hit: !!(r1 && r2 && r1.right > r2.left + 1 && r1.left < r2.right - 1 && r1.bottom > r2.top + 1 && r1.top < r2.bottom - 1), cut: !!(r1 && (r1.right > c.getBoundingClientRect().right + 1)) }; }; return { a: of('8'), b: of('7'), c: of('2') }; });
    chk(ago.a && ago.a.t === '3 天前聯絡' && ago.b && ago.b.t === '今天聯絡過' && ago.c && ago.c.t === '', `卡片小字：${ago.a && ago.a.t}／${ago.b && ago.b.t}／沒聯絡過的不寫`);
    chk(ago.a && !ago.a.hit && !ago.a.cut && !ago.b.hit && !ago.b.cut, '手機：小字沒有壓到電話、沒有超出卡片');
    // 詳細頁海報：熟悉度
    const known = async (id) => { await pg.evaluate((i) => document.querySelector(`.card[data-rid="${i}"]`).scrollIntoView({ block: "center" }), id); await pg.waitForTimeout(300); const b = await (await pg.$(`.card[data-rid="${id}"]`)).boundingBox(); await pg.mouse.click(b.x + 14, b.y + 8); await pg.waitForSelector("#drawerBody .detail-poster", { timeout: 5000 }); const k = await pg.evaluate(() => { const p = document.querySelector('#drawerBody .detail-poster'); return { k: p.dataset.known, bg: getComputedStyle(p).backgroundImage }; }); await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(400); return k; };
    const k8 = await known('8'); const k2 = await known('2');
    chk(k8.k === '1' && k2.k === '0' && k8.bg !== k2.bg && /gradient/.test(k8.bg), `詳細頁海報：講過一次＝${k8.k}、沒講過＝${k2.k}，底色不一樣`);
    chk(pg.errs.length === 0, `手機沒有錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  // 二、白天：窗燈、紅燈不亮
  {
    const { ctx, pg } = await open({ width: 393, height: 852 }, true, '10:00');
    await wait(pg, () => window.StreetFilm.detail.ready && window.StreetFilm.detail.stage >= 0);
    const m = await dt(pg);
    chk(m.win === 0 && m.bcn === 0 && /day-sky/.test(m.sky), '白天：城市照樣拆層，但窗燈、紅燈都不亮');
    await ctx.close();
  }
  // 三、電腦、晚上：讀兩倍的那一套；圖都在；其他分頁的海報有滑鼠視差
  {
    const { ctx, pg } = await open({ width: 1600, height: 900 }, false, '20:30', 'window.__forceMotion=1;');
    await wait(pg, () => window.StreetFilm.detail.ready && window.StreetFilm.detail.stage >= 0);
    const m = await dt(pg);
    chk(/pano2x\/night-base/.test(m.back) && /pano2x\/night-sky/.test(m.sky), `電腦：兩倍的底與天際線 ${m.sky.slice(-44)}`);
    const files = await pg.evaluate(async () => { const out = []; for (const f of ['pano/day-base', 'pano/dusk-sky0', 'pano/night-sky3', 'pano/night-citysky1', 'pano2x/day-base', 'pano2x/dusk-sky2', 'pano2x/night-citysky3', 'foot/citybase-day', 'foot2x/citybase-night']) { const r = await fetch(`assets/img/real/${f}.webp`); if (!r.ok) out.push(f); } const j = await (await fetch('assets/img/real/pano/detail.json')).json(); return { miss: out, win: j.win.pano.map((x) => x.length), bcn: j.bcn.city.map((x) => x.length) }; });
    chk(files.miss.length === 0, `拆層的圖兩套都在 ${files.miss.join(' ')}`);
    chk(files.win.every((n) => n === 90) && files.bcn.every((n) => n >= 4), `每個階段都有 90 扇可以亮的窗、樓頂紅燈 ${files.bcn.join('／')} 顆`);
    await pg.click('#tabs .tab[data-tab="cal"]').catch(() => {}); await pg.waitForTimeout(600);
    const look = await pg.evaluate(async () => { const h = document.getElementById('epHero'); if (!h || h.hidden) return null; window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: innerWidth - 10, clientY: 200 })); await new Promise((r) => setTimeout(r, 700)); return { mx: h.style.getPropertyValue('--ep-mx'), tx: h.style.getPropertyValue('--ep-tx') }; });
    chk(!!look && parseFloat(look.mx) > 0.3 && parseFloat(look.tx) < -0.5, `其他分頁的海報：滑鼠往右，遠景與字各偏一點（${look && look.mx}、${look && look.tx}）`);
    chk(pg.errs.length === 0, `電腦沒有錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `\n${fail} 項失敗` : '\n全部通過');
  process.exit(fail ? 1 : 0);
})();

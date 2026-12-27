// 版本 703（使用者 2026/12/27「我想要多塞一些細節進去系統」→「全都做」）：場景上的細節跟著戰績——
//   城市拆層長高、亮的窗＝今天通數、樓頂紅燈、海面碎光、停的船＝本週拜訪場數；卡片「幾天前聯絡」；詳細頁海報的底色跟著熟悉度；其他分頁海報的滑鼠視差
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9903;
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
    const at = (root) => { const f = document.querySelector(`${root} > .sfilm`); return f ? { ...f.dataset, win: f.querySelectorAll('.sf-win i').length, bcn: f.querySelectorAll('.sf-bcn i').length } : {}; };
    return { d: window.StreetFilm.detail, hud: at('#hudBar'), foot: at('.s3d-footer') };
  });
  // 最下面換到某個場景、等它畫好
  const go = async (pg, k) => { await pg.evaluate((x) => window.StreetFilm.foot(x), k); await wait(pg, (x) => { const f = document.querySelector('.s3d-footer > .sfilm'); return f && f.dataset.src.startsWith(x) && f.dataset.moor !== undefined && f.classList.contains('is-ready') && !f.querySelector('.sf-old'); }, k); await pg.waitForTimeout(300); };
  // 那一塊畫面平均差多少（城市那塊、第幾艘船那塊）
  const px = (pg, key, n) => pg.evaluate(async ([key, n]) => { const f = document.querySelector('.s3d-footer > .sfilm'); const J = await (await fetch(`assets/img/real/cg/${f.dataset.scene}-${f.dataset.fmt}.json`)).json(); const q = key === 'city' ? J.cb : J.boats[n]; const c = f.querySelector('.sf-cv'); const x = Math.round(q[0] * c.width); const y = Math.round(q[1] * c.height); const d = c.getContext('2d').getImageData(x, y, Math.max(1, Math.round((q[2] - q[0]) * c.width)), Math.max(1, Math.round((q[3] - q[1]) * c.height))).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2]) % 1000000007; return h; }, [key, n]);
  const inside = (pg, n) => pg.evaluate(async (n) => { const f = document.querySelector('.s3d-footer > .sfilm'); const r = f.getBoundingClientRect(); const b = f.querySelector('.sf-box').getBoundingClientRect(); const J = await (await fetch(`assets/img/real/cg/${f.dataset.scene}-${f.dataset.fmt}.json`)).json(); return J.boats.slice(0, n).map((q) => { const l = b.left + q[0] * b.width; const w = (q[2] - q[0]) * b.width; const top = b.top + q[1] * b.height; const bot = b.top + q[3] * b.height; return { cx: (l + w / 2 - r.left) / r.width, in: l + w * 0.2 >= r.left && l + w * 0.8 <= r.right && bot <= r.bottom + 1 && top >= r.top - (bot - top) * 0.25 }; }); }, n);
  const setStats = (pg, o) => pg.evaluate((o) => { const f = window.__realStats || (window.__realStats = window.StreetFilm.stats); window.StreetFilm.stats = () => f(o); f(o); }, o);

  // 一、手機、黃昏：城市拆層、亮的窗＝今天通數、樓頂紅燈、停的船＝本週拜訪
  {
    const { ctx, pg } = await open({ width: 393, height: 852 }, true, '17:40');
    chk(await wait(pg, () => window.StreetFilm.detail.ready && window.StreetFilm.detail.stage >= 0), '位置資料（detail.json）載到了，app 有把數字給場景');
    await wait(pg, () => { const f = document.querySelector('#hudBar > .sfilm'); return f && f.dataset.stage !== undefined; }); let m = await dt(pg);
    chk(m.d.calls === 2 && m.d.week === 1, `今天 2 通、本週拜訪 1 場 → 場景拿到的是 ${m.d.calls} 通、${m.d.week} 場`);
    chk(/^road-dusk-m$/.test(m.hud.src) && m.hud.stage === '0', `三格後面：這個月 1/18 場＝城市第 0 階段（${m.hud.src}）`);
    chk(m.hud.win === 2, `黃昏：亮的窗 ${m.hud.win} 扇＝今天 2 通`);
    await go(pg, 'sea'); m = await dt(pg); const one = [await px(pg, 'boat', 0), await px(pg, 'boat', 3)];
    chk(m.foot.moor === '1' && (await inside(pg, 1)).every((b) => b.in), `最下面（海）：停 ${m.foot.moor} 艘＝本週拜訪 1 場，整艘都在圖裡`);
    await setStats(pg, { calls: 200, week: 12, month: 18, goalMonth: 18, lastMonth: 0 }); await wait(pg, () => +document.querySelector('.s3d-footer > .sfilm').dataset.moor > 1); m = await dt(pg);
    const all = await inside(pg, 7); const many = [await px(pg, 'boat', 0), await px(pg, 'boat', 3)];
    chk(+m.foot.moor >= 4 && +m.foot.moor <= 7 && all.slice(0, 4).every((b) => b.in), `本週 12 場：最多 7 艘（停了 ${m.foot.moor} 艘），前四艘整艘都在手機畫面裡 ${JSON.stringify(all.map((b) => +b.cx.toFixed(2)))}`);
    chk(one[1] !== many[1], '多停的船真的畫上去了');
    chk(m.hud.win === 90 && m.hud.stage === '3' && !m.hud.ghost && m.hud.bcn > 0, `高樓蓋起來後樓頂有紅燈（${m.hud.bcn} 顆）；200 通最多亮 90 扇（${m.hud.win}）；這個月達標＝長滿（第 3 階段），沒有淡影`);
    await setStats(pg, { calls: 0, week: 0, month: 0, goalMonth: 18, lastMonth: 18 }); await wait(pg, () => document.querySelector('.s3d-footer > .sfilm').dataset.moor === '0'); await pg.waitForTimeout(300); m = await dt(pg);
    chk(m.foot.moor === '0' && m.hud.win === 0 && (await px(pg, 'boat', 0)) !== many[0], '0 場 0 通：沒有船、沒有多亮的窗');
    chk(m.hud.stage === '0' && m.hud.ghost === '3', '月初（7 日以前）這個月還沒拜訪、上個月達標：城市從頭長，後面留上個月的淡影');
    await go(pg, 'city'); const low = await px(pg, 'city');
    await setStats(pg, { calls: 5, week: 3, month: 12, goalMonth: 18, lastMonth: 0 }); await wait(pg, () => document.querySelector('.s3d-footer > .sfilm').dataset.stage === '2'); await pg.waitForTimeout(200); m = await dt(pg);
    chk(m.foot.stage === '2' && (await px(pg, 'city')) !== low && m.foot.win === 5 && m.foot.moor === '3', `最下面（城市）：天際線長到第 2 階段、亮 ${m.foot.win} 扇、停 ${m.foot.moor} 艘`);
    await go(pg, 'road'); m = await dt(pg);
    chk(m.foot.moor === '0' || await pg.evaluate(async () => { const f = document.querySelector('.s3d-footer > .sfilm'); const J = await (await fetch(`assets/img/real/cg/road-${f.dataset.fmt}.json`)).json(); return (J.boats || []).length > 0; }), '大道：算圖時有留停船的位置才停');
    chk(await pg.evaluate(() => [...document.querySelectorAll('.sfilm')].every((d) => getComputedStyle(d).pointerEvents === 'none' || getComputedStyle(d.querySelector('.sf-cam')).pointerEvents === 'none')), '風景那幾層不擋點擊');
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
    chk(m.hud.win === 0 && m.hud.bcn === 0 && /^road-day-/.test(m.hud.src), '白天：窗燈、紅燈都不亮');
    await ctx.close();
  }
  // 三、電腦、晚上：讀兩倍的那一套；圖都在；其他分頁的海報有滑鼠視差
  {
    const { ctx, pg } = await open({ width: 1600, height: 900 }, false, '20:30', 'window.__forceMotion=1;');
    await wait(pg, () => window.StreetFilm.detail.ready && window.StreetFilm.detail.stage >= 0);
    const m = await dt(pg);
    chk(/^road-night-[dw]$/.test(m.hud.src), `電腦、晚上：讀電腦那種構圖的夜景（${m.hud.src}）`);
    const files = await pg.evaluate(async () => { const out = []; for (const s of ['road', 'drive', 'city', 'sea']) for (const f of ['m', 'd', 'w']) { for (const c of ['c1', 'c2', 'c3']) if (!(await fetch(`assets/img/real/cg/${s}-dusk-${f}-${c}.webp`)).ok) out.push(`${s}-${f}-${c}`); const J = await (await fetch(`assets/img/real/cg/${s}-${f}.json`)).json(); if (!J.win.every((w) => w.length >= 90)) out.push(`${s}-${f} 窗 ${J.win.map((w) => w.length)}`); if (s === 'city' && !J.bcn.slice(1).every((b) => b.length >= 4)) out.push(`${s}-${f} 紅燈 ${J.bcn.map((b) => b.length)}`); } return out; });
    chk(files.length === 0, `每個階段的天際線都在、都有 90 扇可以亮的窗 ${files.join('｜')}`);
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

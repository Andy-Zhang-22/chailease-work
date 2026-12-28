// 版本 690（使用者 2026/12/26「系統還有什麼特效或功能可以再提升細膩度的地方嗎」→ 十項「全都做，一次做完」）：
//   1 選中的按鈕點完字不見  2 三格後面的路牌壓到字  3 彩帶換金箔  4 「⋯」看得到、＋吉祥物不壓搜尋欄  5 行事曆圖例不壓圖
//   6 返回／左緣滑動關詳細頁  7 約到拜訪自動帶日期  8 記錄欄排整齊  9 手機頁首往下滑收起來  10 電腦詳細頁左右並排
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9890;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: '300000' + String(10 + i), grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-33' + String(10 + i), phones: [{ digits: '02222233' + String(10 + i), ext: '', note: '' }], owner: '', keyman: '', industry: '', address: `新北市新莊區中正路${i}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
const SEED = Array.from({ length: 24 }, (_, i) => mk(i + 1));
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const open = async (vp, mobile) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript('window.__forceRitual=false; window.__forceFilm=1;');
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0');
      const now = Date.now();
      await window.Store.addLog({ recordId: '1', date: '2026-10-06', text: '約好過去', outcome: 'contacted', meeting: true, meetingDate: '2026-10-08', createdAt: now - 1000 });
      await window.Store.setState({ recordId: '1', nextDate: '2026-10-08', outcome: 'contacted', updatedAt: now });
      for (let i = 2; i <= 5; i += 1) await window.Store.setState({ recordId: String(i), nextDate: '2026-10-07', outcome: 'new', updatedAt: now }); }, SEED);
    await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
    return { ctx, pg };
  };
  const btn = (pg, re) => pg.evaluateHandle((s) => [...document.querySelectorAll('#drawer button')].find((b) => new RegExp(s).test(b.textContent)), re);
  const openOnes = (pg) => pg.evaluate(() => [...document.querySelectorAll('.drawer')].filter((d) => !d.hidden).map((d) => d.id));
  const lum = (c) => { const m = (c.match(/[\d.]+/g) || []).map(Number); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };

  // ── 手機 ──
  {
    const { ctx, pg } = await open({ width: 393, height: 852 }, true);
    chk(await pg.evaluate(() => [...document.styleSheets].some((x) => /polish\.css/.test(x.href || '')) && !!window.Polish), 'polish.css、polish.js 有載到');
    // 4 頁首
    const top = await pg.evaluate(() => { const r = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : null; }; const m = r('#mascot.is-empty'); const s = r('.topbar .search-wrap'); const cs = getComputedStyle(document.querySelector('#btnMenu'));
      return { mascotTop: m ? m.top : -1, searchBottom: s.bottom, menuBg: cs.backgroundColor, menuColor: cs.color, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
    chk(top.mascotTop < 0 || top.mascotTop >= top.searchBottom - 1, `還沒放吉祥物時那顆鈕不壓到搜尋欄 ${JSON.stringify(top)}`);
    chk(!/rgba\(0, 0, 0, 0\)|transparent/.test(top.menuBg) && lum(top.menuColor) > 200 && top.sw <= top.iw, '「⋯」有底色、白字，看得到；不撐破版面');
    // 2 路牌
    chk(await pg.evaluate(() => { const s = document.querySelector('#hudBar .sf-signs'); return !s || getComputedStyle(s).display === 'none'; }), '手機：三格後面不立路牌（不會壓在「下一個行程」的字底下）');
    // 9 頁首收合
    await pg.mouse.wheel(0, 900); await pg.waitForTimeout(500);
    const up = await pg.evaluate(() => ({ cls: document.documentElement.classList.contains('hdr-up'), tb: document.querySelector('.topbar').getBoundingClientRect().bottom, tabs: document.querySelector('#tabs').getBoundingClientRect().top }));
    chk(up.cls && up.tb <= 1 && up.tabs <= 1, `往下滑：頁首收起來，分頁那排貼到最上面 ${JSON.stringify(up)}`);
    await pg.mouse.wheel(0, -120); await pg.waitForTimeout(500);
    const dn = await pg.evaluate(() => ({ cls: document.documentElement.classList.contains('hdr-up'), tb: document.querySelector('.topbar').getBoundingClientRect().top }));
    chk(!dn.cls && dn.tb >= 0, `往上滑一點：頁首回來 ${JSON.stringify(dn)}`);
    await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(300);
    const h0 = await pg.evaluate(() => document.querySelector('.topbar').offsetHeight);
    await pg.tap('.tab[data-tab="cal"]'); await pg.waitForTimeout(500);
    const cal = await pg.evaluate(() => ({ search: getComputedStyle(document.querySelector('.topbar .search-wrap')).display, h: document.querySelector('.topbar').offsetHeight, tabs: Math.round(document.querySelector('#tabs').getBoundingClientRect().top) }));
    chk(cal.search === 'none' && cal.h < h0 && Math.abs(cal.tabs - cal.h) <= 2, `沒有搜尋的分頁不留那條搜尋欄，分頁那排跟著貼上去 ${JSON.stringify(cal)}（原本 ${h0}）`);
    await pg.tap('.tab[data-tab="all"]'); await pg.waitForTimeout(400);
    chk(await pg.evaluate(() => getComputedStyle(document.querySelector('.topbar .search-wrap')).display !== 'none'), '回到主力名單：搜尋欄回來');
    // 6 返回＝關詳細頁
    await pg.evaluate(() => document.querySelector('#paneList article.card').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300);
    await pg.tap('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(500);
    chk(await pg.evaluate(() => window.Polish.pushed), '開詳細頁：瀏覽紀錄墊一格');
    await pg.goBack(); await pg.waitForTimeout(400);
    chk((await openOnes(pg)).length === 0 && /index\.html/.test(pg.url()) && (await pg.evaluate(() => document.querySelectorAll('#paneList article.card').length)) > 0, '按返回：只關詳細頁，人還在系統裡');
    await pg.tap('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(400);
    await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(400);
    chk((await openOnes(pg)).length === 0 && !(await pg.evaluate(() => window.Polish.pushed)), '按叉叉關：墊的那一格收回去');
    await pg.goForward().catch(() => {}); await pg.waitForTimeout(300);
    chk(/index\.html/.test(pg.url()) && (await openOnes(pg)).length === 0 && !(await pg.evaluate(() => window.Polish.pushed)), '關完再按「下一頁」不會把剛才那一格重播成開視窗');
    // 6 左緣往右滑
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
    await pg.evaluate(() => document.querySelector('#paneList article.card').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300);
    await pg.tap('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(500);
    const swipe = (x0, x1) => pg.evaluate(async ([a, b]) => { const p = document.querySelector('#drawer .drawer-panel'); const t = (x) => new Touch({ identifier: 1, target: p, clientX: x, clientY: 400 });
      const fire = (type, x, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: end ? [] : [t(x)], changedTouches: [t(x)] }));
      fire('touchstart', a); for (let i = 1; i <= 6; i += 1) { fire('touchmove', a + ((b - a) * i) / 6); await new Promise((r) => setTimeout(r, 60)); }   /* 版本 704 起放手看手速：慢慢拖（每步 60 毫秒）才是在驗距離 */
      const mid = p.style.transform; fire('touchend', b, true); await new Promise((r) => setTimeout(r, 350)); return mid; }, [x0, x1]);
    let mid = await swipe(8, 60);
    chk(/translateX\(5\d/.test(mid) && (await openOnes(pg)).join() === 'drawer', `從左緣滑一小段：視窗跟著手指走、放開彈回去 ${mid}`);
    mid = await swipe(200, 380);
    chk(!mid && (await openOnes(pg)).join() === 'drawer', '不是從左緣開始的滑動不理（不干擾裡面的操作）');
    await swipe(8, 240); await pg.waitForTimeout(200);
    chk((await openOnes(pg)).length === 0, '從左緣滑過三分之一：關掉詳細頁');
    // 1 選中的按鈕、7 自動帶日期、8 排列
    await pg.tap('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(500);
    const who = (await btn(pg, '老闆／決策者')).asElement(); await who.scrollIntoViewIfNeeded(); await who.tap(); await pg.waitForTimeout(400);
    const meetB = (await btn(pg, '約到拜訪')).asElement(); await meetB.tap(); await pg.waitForTimeout(400);
    const on = await pg.evaluate(() => [...document.querySelectorAll('#drawer .logform .btn.is-on')].map((b) => { const cs = getComputedStyle(b); return [b.textContent.trim(), cs.color, cs.backgroundColor]; }));
    chk(on.length >= 2 && on.every(([, c, bg]) => Math.abs(lum(c) - lum(bg)) > 90), `點完「誰接的」「結果」：選中的按鈕字看得到（手指還停在上面也一樣） ${JSON.stringify(on)}`);
    const before = await pg.evaluate(() => document.querySelector('#drawer .logform input[type=date]').value);
    await pg.fill('#drawer .logform textarea', '老闆說 10/20 下午兩點可以過去'); await pg.waitForTimeout(400);
    const f = await pg.evaluate(() => ({ d: document.querySelector('#drawer .logform input[type=date]').value, a: document.querySelector('#drawer .logform .meet-arrive').value, chip: document.querySelector('#drawer .when-chip').hidden, pin: document.querySelector('#drawer .pin-check').checked }));
    chk(!before && f.d === '2026-10-20' && f.a === '14:00' && f.chip, `按了約到拜訪、紀錄寫了哪天去：下次聯絡自動帶好，不用再點一下 ${JSON.stringify(f)}`);
    const lay = await pg.evaluate(() => { const form = document.querySelector('#drawer .logform'); const fr = form.getBoundingClientRect(); const r = (q) => form.querySelector(q).getBoundingClientRect(); const save = form.querySelector('.log-save'); const sr = save.getBoundingClientRect();
      const dep = r('.meet-depart'); const arr = r('.meet-arrive'); const chks = [...form.querySelectorAll('.log-checks .meet-label')].map((l) => l.getBoundingClientRect());
      return { last: form.lastElementChild.classList.contains('log-savebar'), saveW: sr.width / fr.width, depIn: dep.left >= fr.left && dep.right <= fr.right, arrIn: arr.left >= fr.left && arr.right <= fr.right, sameLeft: Math.abs(dep.left - arr.left) < 2, n: chks.length, cols: new Set(chks.map((c) => Math.round(c.left))).size, rows: new Set(chks.map((c) => Math.round(c.top))).size, sticky: getComputedStyle(form.querySelector('.log-savebar')).position, over: form.scrollWidth <= form.clientWidth + 1 }; });
    chk(lay.last && lay.saveW > 0.85 && lay.sticky === 'sticky', `儲存鈕在表單最後、一整條、黏在畫面下緣 ${JSON.stringify(lay)}`);
    chk(lay.depIn && lay.arrIn && lay.sameLeft && lay.n === 4 && lay.cols === 2 && lay.rows === 2 && lay.over, '出發、抵達對齊不斷行；四個勾選排成兩排兩欄；不撐破');
    // 自己選過日期就不動它
    await pg.fill('#drawer .logform input[type=date]', '2026-10-22'); await pg.dispatchEvent('#drawer .logform input[type=date]', 'change');
    await pg.fill('#drawer .logform textarea', '老闆說 10/20 下午兩點可以過去，帶型錄'); await pg.waitForTimeout(300);
    chk((await pg.evaluate(() => document.querySelector('#drawer .logform input[type=date]').value)) === '2026-10-22', '自己在日期欄選過別天：不蓋掉，照舊只出提示');
    await pg.fill('#drawer .logform input[type=date]', '2026-10-20'); await pg.dispatchEvent('#drawer .logform input[type=date]', 'change');
    const sv = (await btn(pg, '儲存紀錄')).asElement(); await sv.scrollIntoViewIfNeeded(); await sv.tap(); await pg.waitForTimeout(900);
    const saved = await pg.evaluate(() => window.visitProgress().month);
    chk(saved === 2 && (await openOnes(pg)).length === 0, `存得進去，本月拜訪從 1 場變 2 場（${saved}）`);
    chk(pg.errs.length === 0, `手機沒有錯誤：${pg.errs.join(' | ')}`);
    await ctx.close();
  }
  // 沒先按約到拜訪、日期空白就按儲存：內容有寫日期就帶進去，不擋
  // ── 電腦 ──
  {
    const { ctx, pg } = await open({ width: 1920, height: 1000 }, false);
    const sign = await pg.evaluate(() => { window.StreetFilm.hud && window.StreetFilm.hud('road'); window.StreetFilm.signs(['假名第一有限公司', '假名第二', '假名第三']); const h = document.querySelector('#hudBar').getBoundingClientRect(); const s = [...document.querySelectorAll('#hudBar .sf-sign')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect());
      const txt = [...document.querySelectorAll('#hudBar .hud-cell')].map((c) => { const t = c.querySelector('.hud-txt') || c; const rs = [...t.children].map((x) => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect(); }).filter((x) => x.width); return { l: Math.min(...rs.map((x) => x.left)), r: Math.max(...rs.map((x) => x.right)) }; });
      return { n: s.length, hit: s.filter((b) => txt.some((t) => b.left < t.r - 2 && b.right > t.l + 2)).length, w: Math.round(h.width), s: s.map((b) => [Math.round(b.left - h.left), Math.round(b.right - h.left)]), t: txt.map((t) => [Math.round(t.l - h.left), Math.round(t.r - h.left)]) }; });
    chk(sign.hit === 0, `電腦：路牌不壓到三格的字 ${JSON.stringify(sign)}`);
    await pg.click('.tab[data-tab="cal"]'); await pg.waitForTimeout(600);
    const leg = await pg.evaluate(() => { const l = document.querySelector('.cal-legend').getBoundingClientRect(); const h = document.querySelector('.cal-head').getBoundingClientRect(); const w = document.querySelector('.cal-head > .s3d-win'); const wl = w ? w.getBoundingClientRect().left : h.right - Math.min(h.width * 0.46, 300); return { right: Math.round(l.right), picLeft: Math.round(wl) }; });
    chk(leg.right <= leg.picLeft + 2, `行事曆圖例不壓在右上角那張圖上 ${JSON.stringify(leg)}`);
    await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(400);
    await pg.click('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(500);
    const two = await pg.evaluate(() => { const p = document.querySelector('#drawer .drawer-panel').getBoundingClientRect(); const head = document.querySelector('#drawerBody .detail-head').getBoundingClientRect(); const log = document.querySelector('#drawerBody .log-section').getBoundingClientRect(); return { w: Math.round(p.width), side: log.left >= head.right - 1, top: Math.round(log.top - head.top), fits: log.bottom <= innerHeight + 1 || document.querySelector('#drawerBody .log-section').scrollHeight > 0 }; });
    // 版本 711：回撥提醒、往來情形在記錄欄下面，不用捲就看得到，也不壓到儲存鈕
    const folds = await pg.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(); const s = b('#drawerBody .log-save'); const r = b('#drawerBody .log-folds > .remind-section'); const d = b('#drawerBody .log-folds > .dealing-fold'); return { ok: r.top >= s.bottom && d.top >= r.bottom && d.bottom <= innerHeight, save: Math.round(s.bottom), remind: Math.round(r.top), deal: Math.round(d.bottom), vh: innerHeight }; });
    chk(folds.ok, `回撥提醒、往來情形在儲存紀錄下面、一直看得到：${JSON.stringify(folds)}`);
    chk(two.w >= 900 && two.side && Math.abs(two.top) < 40, `寬螢幕：詳細頁加寬，公司資料在左、記錄欄在右 ${JSON.stringify(two)}`);
    const whoD = (await btn(pg, '財務／會計')).asElement(); await whoD.click(); await pg.waitForTimeout(350);
    const onD = await pg.evaluate(() => { const b = [...document.querySelectorAll('#drawer .logform .btn.is-on')][0]; const cs = getComputedStyle(b); return [cs.color, cs.backgroundColor]; });
    chk(Math.abs(lum(onD[0]) - lum(onD[1])) > 90, `電腦：滑鼠還停在選中的按鈕上，字一樣看得到 ${JSON.stringify(onD)}`);
    // 日期空白直接存：內容寫了哪天去就帶進去
    await pg.evaluate(() => { const c = document.querySelector('#drawer .logform .meet-check'); if (!c.checked) c.click(); const d = document.querySelector('#drawer .logform input[type=date]'); d.value = ''; d.dispatchEvent(new Event('change')); });
    await pg.fill('#drawer .logform textarea', '財務說 10/21 早上十點過去'); await pg.waitForTimeout(300);
    chk((await pg.evaluate(() => document.querySelector('#drawer .logform input[type=date]').value)) === '2026-10-21', '勾了約到拜訪、日期欄空的：內容寫的日期直接帶進去');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    await pg.setViewportSize({ width: 1100, height: 900 }); await pg.waitForTimeout(300);
    await pg.click('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(400);
    chk(await pg.evaluate(() => document.querySelector('#drawer .drawer-panel').offsetWidth <= 600 && getComputedStyle(document.querySelector('#drawerBody')).display === 'block'), '螢幕不夠寬（1100）：照舊一欄');
    chk(pg.errs.length === 0, `電腦沒有錯誤：${pg.errs.join(' | ')}`);
    await ctx.close();
  }
  // 3 彩帶：金箔、不描邊（程式裡不再畫框）
  const fx = fs.readFileSync(path.join(ROOT, 'assets/js/effects.js'), 'utf8');
  chk(/part\('ribbon'\)/.test(fx) && !/strokeRect|fillRect\(-/.test(fx) && /kind: 'star'/.test(fx) && fs.existsSync(path.join(ROOT, 'assets/img/real/cg/fx/ribbon.webp')), '約到拜訪的彩帶：算好的金箔片、沒有描邊、多一層小金星');
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

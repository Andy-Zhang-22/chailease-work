// 版本 703（使用者 2026/12/27「另外滑的部分沒那麼絲滑請修正」）：邊緣滑動跟手、放手看手速、擋掉系統的邊緣手勢（邊緣上的點擊自己補）、
// 關掉時暗幕跟著淡、回上一層／往前一層換頁後從另一邊滑進來，結束後不留任何 inline 樣式。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9897;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const NAMES = ['甲', '乙', '丙', '丁', '戊', '己'];
const mk = (i) => ({ id: `n${i}`, source: 'A.csv', company: `假名${NAMES[i]}有限公司`, aliases: [], taxId: '3000001' + i, grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-333' + i, phones: [{ digits: '022222333' + i, ext: '', note: '' }], owner: '', keyman: '', industry: '', address: `新北市新莊區中正路${100 + i * 10}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
const SEED = NAMES.map((_, i) => mk(i));
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript('window.__forceRitual=false; window.__forceFilm=1;');
  await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
    class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async (r) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0'); }, SEED);
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);

  const title = () => pg.evaluate(() => (document.querySelector('#drawerBody h2') || {}).textContent || '');
  const backTxt = () => pg.evaluate(() => { const b = document.querySelector('#drawerBody > .detail-back'); return b ? b.textContent : ''; });
  const isOpen = () => pg.evaluate(() => !document.querySelector('#drawer').hidden);
  const nearOpen = () => pg.evaluate(() => { const d = document.querySelector('#drawerBody details.nearby'); return !!d && d.open; });
  const seen = () => pg.evaluate(() => [...document.querySelectorAll('#drawerBody .nearby-row.is-seen .nearby-name')].map((e) => e.textContent.trim()).join('|'));
  const openOf = (re) => pg.evaluate((s) => window.openCustomer(window.customerViews().find((v) => new RegExp(s).test(v.company)).id), re);
  const goNear = async (re) => {
    await pg.evaluate(() => { const d = document.querySelector('#drawerBody details.nearby'); if (!d.open) d.querySelector('summary').click(); }); await pg.waitForTimeout(300);
    await pg.evaluate((s) => { const n = [...document.querySelectorAll('#drawerBody .nearby-row .nearby-name')].find((e) => new RegExp(s).test(e.textContent)); n.scrollIntoView({ block: 'center' }); n.click(); }, re); await pg.waitForTimeout(400);
  };
  const swipe = async () => { await pg.evaluate(async () => { const p = document.querySelector('#drawer .drawer-panel'); const t = (x) => new Touch({ identifier: 1, target: p, clientX: x, clientY: 400 });
    const fire = (type, x, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: end ? [] : [t(x)], changedTouches: [t(x)] }));
    fire('touchstart', 8); for (let i = 1; i <= 6; i += 1) { fire('touchmove', 8 + (240 * i) / 6); await new Promise((r) => setTimeout(r, 16)); }
    fire('touchend', 248, true); }); await pg.waitForTimeout(800); };


  // 手指：from → to，分 n 步、每步隔 gap 毫秒；回傳放手前視窗的位移
  const drag = (from, to, n, gap, wait = 700) => pg.evaluate(async ([a, b, steps, ms, w]) => { const p = document.querySelector('#drawer .drawer-panel'); const t = (x) => new Touch({ identifier: 3, target: p, clientX: x, clientY: 400 });
    const fire = (type, x, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t(x)], changedTouches: [t(x)] }));
    fire('touchstart', a); for (let i = 1; i <= steps; i += 1) { fire('touchmove', a + ((b - a) * i) / steps); await new Promise((r) => setTimeout(r, ms)); }
    const mid = p.style.transform; const cls = p.className; const bd = document.querySelector('#drawer .drawer-backdrop').style.opacity;
    fire('touchend', b, true); await new Promise((r) => setTimeout(r, w)); return { mid, cls, bd }; }, [from, to, n, gap, wait]);
  const clean = () => pg.evaluate(() => { const p = document.querySelector('#drawer .drawer-panel'); const b = document.querySelector('#drawer .drawer-backdrop'); return !p.style.transform && !p.style.transitionDuration && !p.classList.contains('is-snapping') && !p.classList.contains('is-swiping') && !b.style.opacity && !b.style.transition; });

  await openOf('假名甲'); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(500);
  // 跟手：位移＝手指走的距離；滑的期間升成合成層
  let r = await drag(6, 66, 6, 70);
  chk(/translateX\(60px\)/.test(r.mid) && /is-swiping/.test(r.cls) && await isOpen() && await clean(), `慢慢拖 60px 放手：視窗跟著手指（${r.mid}），沒過三分之一、手速不快 → 彈回去，樣式清乾淨`);
  chk(await pg.evaluate(() => { const p = document.querySelector('#drawer .drawer-panel'); p.classList.add('is-swiping'); const w = getComputedStyle(p).willChange; p.classList.remove('is-swiping'); return w; }) === 'transform', '滑的期間視窗升成合成層（will-change: transform），只動 transform');
  chk(Number(r.bd) > 0.7 && Number(r.bd) < 1, `關掉的那種：後面的暗幕跟著手指變淡（${r.bd}）`);
  // 輕輕一撥（快）就完成
  await pg.waitForTimeout(1300);
  r = await drag(6, 56, 4, 12);
  chk(!(await isOpen()), `很快地撥一小段（50px、約 50 毫秒）：照手速算完成，關掉詳細頁（放手前 ${r.mid}）`);
  // 拖很遠但最後往回拉：彈回
  await openOf('假名甲'); await pg.waitForTimeout(500);
  await pg.evaluate(async () => { const p = document.querySelector('#drawer .drawer-panel'); const t = (x) => new Touch({ identifier: 4, target: p, clientX: x, clientY: 400 });
    const fire = (type, x, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t(x)], changedTouches: [t(x)] }));
    fire('touchstart', 6); for (const x of [60, 120, 180, 240, 200, 160, 150]) { fire('touchmove', x); await new Promise((q) => setTimeout(q, 20)); } fire('touchend', 150, true); await new Promise((q) => setTimeout(q, 700)); });
  chk(await isOpen() && await clean(), '拖過三分之一但放手前是往回拉：不關，彈回去');
  // 系統取消這次觸控（來電、系統手勢搶走）：彈回
  await pg.evaluate(async () => { const p = document.querySelector('#drawer .drawer-panel'); const t = (x) => new Touch({ identifier: 5, target: p, clientX: x, clientY: 400 });
    const fire = (type, x, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t(x)], changedTouches: [t(x)] }));
    fire('touchstart', 6); for (const x of [80, 160, 240]) { fire('touchmove', x); await new Promise((q) => setTimeout(q, 16)); } fire('touchcancel', 240, true); await new Promise((q) => setTimeout(q, 700)); });
  chk(await isOpen() && await clean(), '觸控被系統取消：彈回去，不當成完成');
  // 上下動不算
  r = await pg.evaluate(async () => { const p = document.querySelector('#drawer .drawer-panel'); const t = (x, y) => new Touch({ identifier: 6, target: p, clientX: x, clientY: y });
    const fire = (type, x, y, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t(x, y)], changedTouches: [t(x, y)] }));
    fire('touchstart', 6, 400); for (const y of [420, 450, 480]) { fire('touchmove', 9, y); await new Promise((q) => setTimeout(q, 16)); } const mid = p.style.transform; fire('touchend', 9, 480, true); return mid; });
  chk(!r && await isOpen(), '從邊緣起手但是上下動：不理');
  // 邊緣起手會擋掉系統手勢（preventDefault），所以邊緣上的「點一下」要自己補 click：叉叉靠左邊，點它的左半邊照樣關得掉
  const xb = await pg.evaluate(() => { const b = document.querySelector('#drawer .drawer-close').getBoundingClientRect(); return { l: b.left, r: b.right, y: b.top + b.height / 2 }; });
  const prevented = await pg.evaluate(() => { const p = document.querySelector('#drawer .drawer-panel'); const mk = (x) => new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [new Touch({ identifier: 7, target: p, clientX: x, clientY: 400 })], changedTouches: [new Touch({ identifier: 7, target: p, clientX: x, clientY: 400 })] });
    const a = mk(6); document.dispatchEvent(a); const b = mk(120); document.dispatchEvent(b); document.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true, touches: [], changedTouches: [] })); return [a.defaultPrevented, b.defaultPrevented]; });
  chk(prevented[0] === true && prevented[1] === false, `邊緣起手那一下擋掉系統手勢、不是邊緣的不擋（${prevented}）`);
  const tapX = Math.max(2, Math.min(18, xb.l + 3));
  if (xb.l < 20) { await pg.touchscreen.tap(tapX, xb.y); await pg.waitForTimeout(500); chk(!(await isOpen()), `點叉叉落在邊緣 20px 內的那一側（x=${tapX.toFixed(0)}）：照樣關得掉`); }
  if (!(await isOpen())) { await openOf('假名甲'); await pg.waitForTimeout(500); }
  { await pg.evaluate(() => { window.__hit = 0; const b = document.createElement('button'); b.id = 'edgeProbe'; b.style.cssText = 'position:fixed;left:0;top:300px;width:18px;height:40px;z-index:9999'; b.onclick = () => { window.__hit += 1; }; document.body.append(b); });
    await pg.touchscreen.tap(8, 320); await pg.waitForTimeout(400); chk((await pg.evaluate(() => window.__hit)) === 1, '邊緣 20px 內的按鈕點一下：剛好觸發一次（不漏、不重複）'); await pg.evaluate(() => document.querySelector('#edgeProbe').remove()); }
  // 回上一層／往前一層：換成那一家之後從另一邊滑進來，結束後樣式清乾淨
  if (!(await isOpen())) { await openOf('假名甲'); await pg.waitForTimeout(500); }
  await goNear('假名乙'); await pg.waitForTimeout(1300);
  r = await drag(6, 246, 6, 16, 120);
  const during = await pg.evaluate(() => ({ h: document.querySelector('#drawerBody h2').textContent, snapping: document.querySelector('#drawer .drawer-panel').classList.contains('is-snapping') }));
  await pg.waitForTimeout(800);
  chk(/假名甲/.test(await title()) && await isOpen() && await clean(), `乙往右滑回甲：滑完樣式清乾淨（放手後 120 毫秒：${JSON.stringify(during)}）`);
  r = await drag(387, 147, 6, 16);
  chk(/假名乙/.test(await title()) && await clean(), '甲從右緣往左滑回到乙：一樣順著滑進來、樣式清乾淨');
  r = await drag(387, 337, 4, 12);
  chk(/假名乙/.test(await title()), '沒得往前時右緣快撥：不動');
  await pg.waitForTimeout(1300); await drag(6, 56, 4, 12); 
  chk(/假名甲/.test(await title()) && await isOpen(), '回上一層也吃手速：快撥一小段就回到甲');
  r = await drag(387, 337, 4, 12);
  chk(/假名乙/.test(await title()), '往前一層也吃手速：右緣快撥一小段就回到乙');
  chk(errs.length === 0, `沒有錯誤：${errs.join(' | ')}`);
  await br.close(); srv.close();
  if (fail) { console.log(`${fail} 項沒過`); process.exit(1); }
  console.log('全部通過');
})();

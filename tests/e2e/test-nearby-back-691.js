// 版本 691（使用者 2026/12/27「我發現我把附近可順訪的名單往右滑掉，沒辦法回到上一層公司，請調整」）：
// 從甲的「附近可以順訪的」點進乙、乙的名單再點進丙——手機從左緣往右滑、按返回，都是回上一層那家（等於按「← 回到…」），
// 一層一層回去、名單展開停在剛看的那一列；回到最底那家再滑才是關掉。叉叉照舊整個關。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9891;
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

  await openOf('假名甲'); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(400);
  await goNear('假名乙');
  chk(/假名乙/.test(await title()) && /回到「假名甲/.test(await backTxt()), `甲的名單點進乙：上面有「${await backTxt()}」`);

  // 一層：往右滑＝回到甲
  await swipe();
  chk(await isOpen() && /假名甲/.test(await title()), `在乙從左緣往右滑：回到甲的詳細頁，不是關掉回名單（現在是「${await title()}」、開著 ${await isOpen()}）`);
  chk(await nearOpen() && (await seen()) === '假名乙有限公司' && !(await backTxt()), `回到甲：順訪名單是展開的、乙標「看過」、上面沒有回去的按鈕（${await seen()}）`);
  chk(await pg.evaluate(() => { const p = document.querySelector('#drawer .drawer-panel'); return !p.style.transform && !p.classList.contains('is-snapping') && !p.classList.contains('is-swiping'); }), '滑完視窗回到原位，沒有留下位移');

  // 兩層：甲 → 乙 → 丙
  await goNear('假名乙'); await goNear('假名丙');
  chk(/假名丙/.test(await title()) && /回到「假名乙/.test(await backTxt()), `乙的名單再點進丙：上面是「${await backTxt()}」`);
  await pg.evaluate(() => window.openCustomer(document.querySelector('#drawerBody').dataset.id)); await pg.waitForTimeout(300);
  chk(/回到「假名乙/.test(await backTxt()), '丙的畫面重畫（記完一通之類）：回去的按鈕還在');
  await swipe();
  chk(await isOpen() && /假名乙/.test(await title()) && /回到「假名甲/.test(await backTxt()) && await nearOpen() && (await seen()) === '假名丙有限公司', `在丙往右滑：回到乙，名單展開、丙標看過，上面接著是「${await backTxt()}」`);
  // 手機的返回手勢／返回鍵也一樣回上一層（隔一下再按：版本 692 起滑動後 1.2 秒內的返回算同一下）
  await pg.waitForTimeout(700); await pg.goBack(); await pg.waitForTimeout(500);
  chk(await isOpen() && /假名甲/.test(await title()) && !(await backTxt()) && await nearOpen() && /index\.html/.test(pg.url()), `在乙按返回：回到甲（「${await title()}」），人還在系統裡`);
  chk(await pg.evaluate(() => window.Polish.pushed), '回上一層後瀏覽紀錄那一格還墊著（再按返回不會離開系統）');
  await pg.waitForTimeout(1300); await swipe();
  chk(!(await isOpen()), '回到最底那家（甲）再往右滑：關掉詳細頁');

  // 按鈕照舊；叉叉照舊整個關、下次打開是乾淨的
  await openOf('假名甲'); await pg.waitForTimeout(400); await goNear('假名乙'); await goNear('假名丙');
  await pg.tap('#drawerBody > .detail-back'); await pg.waitForTimeout(400);
  chk(/假名乙/.test(await title()) && /回到「假名甲/.test(await backTxt()), '按「← 回到」按鈕：一樣一層一層回去');
  await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(400);
  chk(!(await isOpen()), '按叉叉：整個關掉');
  await openOf('假名乙'); await pg.waitForTimeout(400);
  chk(!(await backTxt()) && !(await seen()), '關掉後再開：沒有回去的按鈕、沒有「看過」（忘掉了）');
  // 甲 → 乙 → 甲（乙的名單裡也有甲）：也回得去
  await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(300);
  await openOf('假名甲'); await pg.waitForTimeout(400); await goNear('假名乙'); await goNear('假名甲');
  chk(/假名甲/.test(await title()) && /回到「假名乙/.test(await backTxt()), '甲 → 乙 → 再點回甲：上面是回到乙');
  await swipe(); await swipe();
  chk(await isOpen() && /假名甲/.test(await title()) && !(await backTxt()), '滑兩次回到最一開始的甲');
  await swipe();
  chk(!(await isOpen()), '再滑一次關掉');
  // 版本 692（使用者 2026/12/27 在 iPhone 主畫面版試了：「還是一樣，沒有回到上一層」）：
  // 系統的上一頁手勢跟我們接的左緣滑動同一下都觸發——不管誰先，只回一層，也不會把回到的那一家關掉
  const fireSwipe = () => pg.evaluate(async () => { const p = document.querySelector('#drawer .drawer-panel'); const t = (x) => new Touch({ identifier: 1, target: p, clientX: x, clientY: 400 });
    const fire = (type, x, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: end ? [] : [t(x)], changedTouches: [t(x)] }));
    fire('touchstart', 8); for (let i = 1; i <= 6; i += 1) { fire('touchmove', 8 + (240 * i) / 6); await new Promise((r) => setTimeout(r, 16)); }
    fire('touchend', 248, true); });
  await pg.waitForTimeout(1400);
  await openOf('假名甲'); await pg.waitForTimeout(400); await goNear('假名乙'); await goNear('假名丙');
  await fireSwipe(); await pg.waitForTimeout(450); await pg.goBack(); await pg.waitForTimeout(900);   // 我們的滑動先、系統的上一頁後到
  chk(await isOpen() && /假名乙/.test(await title()) && /回到「假名甲/.test(await backTxt()), `丙：滑動先、系統上一頁後到——只回一層到乙（現在「${await title()}」、開著 ${await isOpen()}）`);
  chk(await pg.evaluate(() => window.Polish.pushed) && /index\.html/.test(pg.url()), '瀏覽紀錄那一格補回去了，人還在系統裡');
  await pg.waitForTimeout(1400);
  await fireSwipe(); await pg.evaluate(() => history.back()); await pg.waitForTimeout(1200);   // 系統的上一頁先、我們的滑動後到
  chk(await isOpen() && /假名甲/.test(await title()) && !(await backTxt()) && await nearOpen(), `乙：系統上一頁先、滑動後到——回到甲而且甲還開著（現在「${await title()}」、開著 ${await isOpen()}）`);
  chk(await pg.evaluate(() => { const p = document.querySelector('#drawer .drawer-panel'); return !p.style.transform && !p.classList.contains('is-snapping') && !p.classList.contains('is-swiping'); }), '視窗回到原位');
  await pg.waitForTimeout(1400);
  await fireSwipe(); await pg.evaluate(() => history.back()); await pg.waitForTimeout(1200);
  chk(!(await isOpen()) && /index\.html/.test(pg.url()), '回到最底那家再滑（兩個一起觸發）：關掉詳細頁，人還在系統裡');
  await pg.waitForTimeout(300); await openOf('假名甲'); await pg.waitForTimeout(400);
  await pg.goBack(); await pg.waitForTimeout(300); await openOf('假名甲'); await pg.waitForTimeout(300); await pg.goBack(); await pg.waitForTimeout(400);
  chk(!(await isOpen()), '同一種方式連按（開、返回、再開、再返回）不受影響');
  chk(errs.length === 0, `沒有錯誤：${errs.join(' | ')}`);
  await br.close(); srv.close();
  if (fail) { console.log(`${fail} 項沒過`); process.exit(1); }
  console.log('全部通過');
})();

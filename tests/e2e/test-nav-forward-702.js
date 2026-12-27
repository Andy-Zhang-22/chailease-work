// 版本 702（使用者 2026/12/27「再做一個往右滑回下一層」→ 選「滑回上一層之後，想再滑一下回到剛剛那一家」）：
// 回上一層之後，從右緣往左滑（或按「剛剛看的「某公司」→」）回到剛離開的那一家，一層一層往前；在上一層點了別家、開了別的公司、按叉叉就清掉。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9894;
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


  const fwdTxt = () => pg.evaluate(() => { const b = document.querySelector('#drawerBody > .detail-fwd'); return b ? b.textContent : ''; });
  const swipeL = async (x0 = 386) => { await pg.evaluate(async (a) => { const p = document.querySelector('#drawer .drawer-panel') || document.body; const t = (x) => new Touch({ identifier: 2, target: p, clientX: x, clientY: 400 });
    const fire = (type, x, end) => document.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: end ? [] : [t(x)], changedTouches: [t(x)] }));
    fire('touchstart', a); for (let i = 1; i <= 6; i += 1) { fire('touchmove', a - (240 * i) / 6); await new Promise((r) => setTimeout(r, 16)); }
    fire('touchend', a - 240, true); }, x0); await pg.waitForTimeout(800); };
  const clean = () => pg.evaluate(() => { const p = document.querySelector('#drawer .drawer-panel'); return !p.style.transform && !p.classList.contains('is-snapping') && !p.classList.contains('is-swiping'); });

  await openOf('假名甲'); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(400);
  chk(!(await fwdTxt()) && !(await pg.evaluate(() => window.NavFwd.can())), '剛打開：沒有往前的按鈕');
  await swipeL();
  chk(/假名甲/.test(await title()) && await clean(), '沒有得往前時從右緣往左滑：不理、視窗不動');
  await goNear('假名乙'); await goNear('假名丙');
  chk(/假名丙/.test(await title()) && !(await fwdTxt()), '甲 → 乙 → 丙：一路往前點，沒有往前的按鈕');

  // 回上一層 → 往前一層
  await swipe(); 
  chk(/假名乙/.test(await title()) && /剛剛看的「假名丙有限公司」→/.test(await fwdTxt()) && /回到「假名甲/.test(await backTxt()), `丙往右滑回到乙：多一顆「${await fwdTxt()}」，回去的按鈕照舊`);
  await pg.evaluate(() => window.openCustomer(document.querySelector('#drawerBody').dataset.id)); await pg.waitForTimeout(300);
  chk(/假名丙/.test(await fwdTxt()), '乙的畫面重畫：往前的按鈕還在');
  await swipeL();
  chk(/假名丙/.test(await title()) && /回到「假名乙/.test(await backTxt()) && !(await fwdTxt()) && await clean(), `在乙從右緣往左滑：回到剛剛的丙（「${await title()}」），上面是回到乙，視窗回到原位`);

  // 一層一層：回兩層、往前兩層
  await pg.waitForTimeout(1300); await swipe(); await swipe();
  chk(/假名甲/.test(await title()) && !(await backTxt()) && /假名乙/.test(await fwdTxt()), `連回兩層到甲：往前是「${await fwdTxt()}」`);
  await swipeL();
  chk(/假名乙/.test(await title()) && /回到「假名甲/.test(await backTxt()) && /假名丙/.test(await fwdTxt()), `往前一層到乙：再往前是「${await fwdTxt()}」`);
  await swipeL();
  chk(/假名丙/.test(await title()) && /回到「假名乙/.test(await backTxt()) && !(await fwdTxt()), '再往前一層到丙：到底了，沒有往前的按鈕');
  await swipeL();
  chk(/假名丙/.test(await title()) && await clean(), '到底再滑：不動');

  // 返回鍵回上一層也記得；按鈕也能往前
  await pg.waitForTimeout(1300); await pg.goBack(); await pg.waitForTimeout(500);
  chk(/假名乙/.test(await title()) && /假名丙/.test(await fwdTxt()), '按返回回到乙：一樣記得剛剛的丙');
  await pg.tap('#drawerBody > .detail-fwd'); await pg.waitForTimeout(400);
  chk(/假名丙/.test(await title()) && /回到「假名乙/.test(await backTxt()), '按「剛剛看的…→」按鈕：一樣往前');
  await pg.tap('#drawerBody > .detail-back'); await pg.waitForTimeout(400);
  chk(/假名乙/.test(await title()) && /假名丙/.test(await fwdTxt()), '按「← 回到」按鈕回去：也記得');

  // 在上一層點了別家：往前的紀錄清掉
  await goNear('假名丁');
  chk(/假名丁/.test(await title()) && !(await fwdTxt()), '在乙改點丁：往前的紀錄清掉');
  await pg.waitForTimeout(1300); await swipe();
  chk(/假名乙/.test(await title()) && /假名丁/.test(await fwdTxt()) && !/假名丙/.test(await fwdTxt()), `回到乙：往前只剩丁（${await fwdTxt()}）`);
  // 不是從右緣開始的往左滑不理
  await swipeL(300);
  chk(/假名乙/.test(await title()) && await clean(), '不是從右緣開始的滑動不理（不干擾裡面的操作）');
  // 叉叉關掉：全部忘掉
  await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(400);
  chk(!(await isOpen()) && !(await pg.evaluate(() => window.NavFwd.can())), '按叉叉關掉：往前的紀錄也忘掉');
  await swipeL();
  chk(!(await isOpen()), '關掉後從右緣往左滑：不會打開任何東西');
  await openOf('假名乙'); await pg.waitForTimeout(400);
  chk(!(await fwdTxt()) && !(await backTxt()), '再開乙：乾淨的');
  // 回上一層後開了別的公司（不是從名單點的）：也清掉
  await goNear('假名丙'); await pg.waitForTimeout(1300); await swipe();
  chk(/假名丙/.test(await fwdTxt()), '乙 → 丙 → 回乙：有往前');
  await openOf('假名戊'); await pg.waitForTimeout(400); await openOf('假名乙'); await pg.waitForTimeout(400);
  chk(!(await fwdTxt()), '中間開了別的公司再回來：往前的紀錄清掉');
  chk(errs.length === 0, `沒有錯誤：${errs.join(' | ')}`);
  await br.close(); srv.close();
  if (fail) { console.log(`${fail} 項沒過`); process.exit(1); }
  console.log('全部通過');
})();

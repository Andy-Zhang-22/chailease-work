// 成交大場面：自己剛記的成交日才播、同一家只播一次、補登舊的不播；金額可填可不填；短片放不出來換成圖；長名字不溢出
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '../..'); const PORT = 9726; const TODAY = '2026-12-29';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { rs.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(e ? '' : b); }); }).listen(PORT);
let bad = 0; const chk = (ok, m) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) bad += 1; };
const LONG = '假名遠帆國際精密自動化設備股份有限公司新莊分公司';
const mk = (id, company) => ({ id, source: 'A.csv', company, aliases: [], taxId: `3000001${id}`, grade: '', founded: '2019', capital: '12,000', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '', keyman: '', industry: '', address: '新北市新莊區假路1號', district: '新莊區', notes: [], extra: {} });
const open = async (br, vp, motion, noVideo) => {
  const ctx = await br.newContext({ viewport: vp, reducedMotion: motion ? 'no-preference' : 'reduce' });
  await ctx.addInitScript(`${motion ? 'window.__forceMotion=1;' : ''}{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime(); class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; } try { for (const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0'); localStorage.setItem('dealing-fold-open','1'); localStorage.setItem('detail-more-open','1'); } catch (e) {}`);
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' })); if (noVideo) await ctx.route(/deal-[^/]*\.mp4/, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate((r) => window.Store.saveRecords(r), [mk('1', '假名晨光有限公司'), mk('2', LONG), mk('3', '假名舊單有限公司')]);
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
  if (motion) await pg.evaluate(() => document.documentElement.classList.remove('no-motion'));
  return { ctx, pg };
};
const detail = async (pg, name) => { await pg.evaluate((n) => [...document.querySelectorAll('#cards .card')].find((c) => c.textContent.includes(n)).querySelector('.card-name').click(), name); await pg.waitForSelector('#drawerBody .deal-won', { state: 'attached' }); };
const won = (pg, v) => pg.evaluate((d) => { const i = document.querySelector('#drawerBody .deal-won'); i.value = d; i.dispatchEvent(new Event('change')); }, v);
const state = (pg, name) => pg.evaluate((n) => { const v = window.customerViews().find((x) => x.company === n); return [v.dealWon, v.dealAmt]; }, name);
(async () => {
  const br = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  let { ctx, pg } = await open(br, { width: 1910, height: 1006 }, true);
  await detail(pg, '假名舊單'); await won(pg, '2026-11-20'); await pg.waitForTimeout(600);
  chk(await pg.locator('.ep-deal').count() === 0 && /提醒回訪/.test(await pg.textContent('#toast')), '補登以前的成交：不播，照舊提示');
  await detail(pg, '假名晨光'); await won(pg, '2026-12-29'); await pg.waitForSelector('.ep-deal.is-on', { timeout: 8000 });
  chk(await pg.locator('.ep-deal video, .ep-deal img').count() === 1 && await pg.textContent('.ep-deal-tx b') === '假名晨光有限公司', '剛記的成交：畫面出來、寫公司名稱');
  await pg.waitForTimeout(2800); await pg.fill('.ep-deal-amt input', '12000'); await pg.press('.ep-deal-amt input', 'Enter'); await pg.waitForTimeout(400);
  chk(await pg.textContent('.ep-deal-amt') === '12,000 仟元', `填了金額就寫出來：${await pg.textContent('.ep-deal-amt')}`);
  chk((await state(pg, '假名晨光有限公司')).join() === '2026-12-29,12000', '成交日和金額都存起來');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(800); chk(await pg.locator('.ep-deal').count() === 0 && await pg.locator('#drawer:not([hidden])').count() === 1, '按 Esc 只關這一幕，詳細頁還在');
  await won(pg, ''); await pg.waitForTimeout(300); await won(pg, '2026-12-28'); await pg.waitForTimeout(700); chk(await pg.locator('.ep-deal').count() === 0, '同一家改日期不再播'); chk(!pg.errs.length, `沒有錯誤 ${pg.errs.join('；')}`); await ctx.close();
  for (const [vp, nv, mo] of [[{ width: 320, height: 640 }, false, false], [{ width: 393, height: 852 }, true, true], [{ width: 2400, height: 1300 }, false, false]]) {
    ({ ctx, pg } = await open(br, vp, mo, nv)); await detail(pg, LONG); await won(pg, '2026-12-29'); await pg.waitForSelector('.ep-deal.is-on', { timeout: 8000 }); await pg.waitForTimeout(2800);
    if (!mo) await pg.waitForTimeout(1500);
    const g = await pg.evaluate(() => { const a = document.querySelector('.ep-deal-tx').getBoundingClientRect(); const x = document.querySelector('.ep-deal-x').getBoundingClientRect(); const i = document.querySelector('.ep-deal > img'); return { ok: a.left >= 0 && a.right <= innerWidth && x.bottom <= innerHeight, img: !!(i && i.naturalWidth), video: !!document.querySelector('.ep-deal > video') }; });
    chk(g.ok && g.img && !g.video, `${JSON.stringify(g)} ${vp.width} 寬${nv ? '、短片載不到' : '、關動畫'}：換成圖，長名字和按鈕都在畫面裡`);
    await pg.click('.ep-deal-x'); await pg.waitForTimeout(800); chk(await pg.locator('.ep-deal').count() === 0 && /提醒回訪/.test(await pg.textContent('#toast')) && (await state(pg, LONG))[1] === 0, '沒填金額也關得掉'); chk(!pg.errs.length, `沒有錯誤 ${pg.errs.join('；')}`); await ctx.close();
  }
  await br.close(); srv.close(); console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();

// 版本 649：我的照片工作時也看得到——電腦右邊直幅相框、手機右下角小圓框（點放大、可拖）、詳細頁上方一張、一鍵收起
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9867;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const SEED = [{ id: 'd1', source: 'A.csv', company: '測試相框有限公司', aliases: [], taxId: '30000001', grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '', keyman: '', industry: '', address: '新北市新莊區測試路1號', notes: '', extra: {} }];
async function addPhotos(pg, n) {
  const files = await Promise.all(Array.from({ length: n }, (_, i) => pg.evaluate((k) => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = `hsl(${k * 67},70%,55%)`; g.fillRect(0, 0, 600, 800); return c.toDataURL('image/png').split(',')[1]; }, i)));
  await pg.click('#photoFrame .pf-frame');
  await pg.setInputFiles('#editorBody input[type=file]', files.map((b, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') })));
  await pg.waitForFunction((k) => document.querySelectorAll('#editorBody .pf-thumb').length === k, n, { timeout: 20000 });
  await pg.evaluate(() => { const d = document.getElementById('editor'); if (d) d.hidden = true; document.body.style.overflow = ''; });
}
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  for (const vp of [{ name: '電腦', width: 1400, height: 900 }, { name: '手機', width: 390, height: 760 }]) {
    const ctx = await br.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.name === '手機' });
    await ctx.addInitScript('window.__forceRitual=false');
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); localStorage.setItem('registry-auto', '0'); localStorage.setItem('daily-feed-auto', '0'); }, SEED);
    await pg.reload(); await pg.waitForSelector('#photoFrame .pf-frame');
    chk(!(await pg.$('#photoDock')), `${vp.name}：還沒放照片不出現`);
    await addPhotos(pg, 3);
    await pg.waitForSelector('#photoDock .pd-pic img');
    const box = await pg.evaluate(() => { const r = document.querySelector('#photoDock .pd-pic').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, pos: getComputedStyle(document.getElementById('photoDock')).position }; });
    if (vp.name === '電腦') { const cr = await pg.evaluate(() => Math.max(...[...document.querySelectorAll('#cards .card')].map((c) => c.getBoundingClientRect().right))); chk(box.pos === 'fixed' && box.r > vp.width - 40 && box.h > box.w * 1.2 && cr < box.l, `電腦：右邊固定直幅、不擋名單 ${JSON.stringify(box)} 名單右緣 ${cr}`); }
    else chk(box.pos === 'fixed' && Math.abs(box.w - box.h) < 2 && box.w < 80 && box.b > vp.height - 260, `手機：右下角小圓框 ${JSON.stringify(box)}`);
    // 捲動後還在
    await pg.mouse.wheel(0, 600); await pg.waitForTimeout(200);
    const still = await pg.evaluate(() => { const r = document.querySelector('#photoDock .pd-pic').getBoundingClientRect(); return r.top; });
    chk(Math.abs(still - box.t) < 2, `${vp.name}：捲動後位置不變`);
    if (vp.name === '手機') {
      await pg.tap('#photoDock .pd-pic'); await pg.waitForSelector('#photoBig img');
      chk(true, '手機：點一下放大');
      await pg.click('#photoBig'); chk(!(await pg.$('#photoBig')), '手機：再點縮回去');
      // 拖動
      const c = { x: box.l + box.w / 2, y: box.t + box.h / 2 };
      await pg.mouse.move(c.x, c.y); await pg.mouse.down(); await pg.mouse.move(c.x - 120, c.y - 200, { steps: 8 }); await pg.mouse.up();
      const moved = await pg.evaluate(() => { const r = document.querySelector('#photoDock .pd-pic').getBoundingClientRect(); return { l: r.left, t: r.top, saved: !!localStorage.getItem('photo-dock-pos') }; });
      chk(moved.l < box.l - 80 && moved.t < box.t - 150 && moved.saved, `手機：可以拖、位置記住 ${JSON.stringify(moved)}`);
      chk(!(await pg.$('#photoBig')), '手機：拖完不會誤放大');
    }
    // 詳細頁：上方一張，右邊的藏起來
    await pg.evaluate(() => window.switchTab('all')); await pg.waitForTimeout(300);
    await pg.locator('#cards .card:has-text("測試相框") .card-name, #cards .card:has-text("測試相框") h3').first().click().catch(async () => { await pg.locator('#cards .card:has-text("測試相框")').first().click(); });
    await pg.waitForSelector('#drawerBody .pd-detail img');
    const hid = await pg.evaluate(() => getComputedStyle(document.getElementById('photoDock')).display);
    chk(hid === 'none', `${vp.name}：詳細頁打開時右邊／右下角的藏起來（${hid}），詳細頁上方有一張`);
    await pg.evaluate(() => { document.getElementById('drawer').hidden = true; document.body.style.overflow = ''; });
    // 一鍵收起
    await pg.click('#photoDock .pd-hide');
    const off = await pg.evaluate(() => ({ off: document.getElementById('photoDock').classList.contains('is-off'), pic: getComputedStyle(document.querySelector('#photoDock .pd-pic')).display, show: getComputedStyle(document.querySelector('#photoDock .pd-show')).display, ls: localStorage.getItem('photo-dock-off') }));
    chk(off.off && off.pic === 'none' && off.show !== 'none' && off.ls === '1', `${vp.name}：一鍵收起，剩小相機鈕 ${JSON.stringify(off)}`);
    await pg.click('#photoDock .pd-show');
    chk(!(await pg.evaluate(() => document.getElementById('photoDock').classList.contains('is-off'))), `${vp.name}：再按相機鈕打開`);
    chk(!errs.length, `${vp.name}：沒有錯誤 ${errs.join(' | ')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

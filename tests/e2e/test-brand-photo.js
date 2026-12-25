// 版本 653：我的照片放在左上角系統名稱旁那一格（取代電話圖示），點一下放大；手機上「企業融資開發系統」八個字完整顯示
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9867;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const SEED = [{ id: 'd1', source: 'A.csv', company: '測試相框有限公司', aliases: [], taxId: '30000001', grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '', keyman: '', industry: '', address: '新北市新莊區測試路1號', notes: '', extra: {} }];
async function addPhotos(pg, n) {
  const files = await Promise.all(Array.from({ length: n }, (_, i) => pg.evaluate((k) => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = `hsl(${k * 67},70%,55%)`; g.fillRect(0, 0, 600, 800); return c.toDataURL('image/png').split(',')[1]; }, i)));
  await pg.evaluate(() => { document.querySelector('.topbar .brand-mark').click(); const b = document.querySelector('#photoBig .pb-manage'); if (b) b.click(); }) /* 版本 659：大相框拿掉，從頁首那格進去 */;
  await pg.setInputFiles('#editorBody input[type=file]', files.map((b, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') })));
  await pg.waitForFunction((k) => document.querySelectorAll('#editorBody .pf-thumb').length === k, n, { timeout: 20000 });
  await pg.evaluate(() => { const d = document.getElementById('editor'); if (d) d.hidden = true; document.body.style.overflow = ''; });
}
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const fullTitle = (pg) => pg.evaluate(() => { const h = document.querySelector('.brand h1'); const r = h.getBoundingClientRect(); const a = document.querySelector('.topbar-actions'); const ar = a ? a.getBoundingClientRect() : { left: 1e9, top: 0 }; return { text: h.textContent, sw: h.scrollWidth, cw: h.clientWidth, right: r.right, actL: ar.left, sameRow: Math.abs(ar.top - r.top) < 40, lines: Math.round(r.height / parseFloat(getComputedStyle(h).lineHeight || 20)), fs: getComputedStyle(h).fontSize }; });
  for (const vp of [{ name: '電腦', width: 1400, height: 900 }, { name: '手機', width: 390, height: 760 }, { name: '最窄的 iPhone', width: 320, height: 568 }]) {
    const ctx = await br.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.name !== '電腦' });
    await ctx.addInitScript('window.__forceRitual=false');
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); localStorage.setItem('registry-auto', '0'); localStorage.setItem('daily-feed-auto', '0'); }, SEED);
    await pg.reload(); await pg.waitForSelector('.topbar .brand-mark[role="button"]');
    // 有開雲端同步時右邊多一顆 ⟳，最擠的情況一起量
    await pg.evaluate(() => { document.getElementById('btnSync').hidden = false; });
    const t0 = await fullTitle(pg);
    chk(t0.text === '企業融資開發系統' && t0.sw <= t0.cw + 1 && t0.right <= t0.actL + 1 && t0.sameRow, `${vp.name}：系統名稱八個字完整、不被按鈕擋 ${JSON.stringify(t0)}`);
    const icon = await pg.evaluate(() => { const m = document.querySelector('.topbar .brand-mark'); return { svg: !!m.querySelector('svg'), img: !!m.querySelector('img') }; });
    chk(icon.svg && !icon.img, `${vp.name}：還沒放照片是電話圖示 ${JSON.stringify(icon)}`);
    await addPhotos(pg, 3);
    await pg.waitForSelector('.topbar .brand-mark img.bm-photo');
    const box = await pg.evaluate(() => { const m = document.querySelector('.topbar .brand-mark'); const r = m.getBoundingClientRect(); const i = m.querySelector('img'); return { w: r.width, h: r.height, l: r.left, t: r.top, svg: !!m.querySelector('svg'), src: (i.getAttribute('src') || '').slice(0, 5), nat: i.naturalWidth }; });
    chk(!box.svg && box.src === 'blob:' && box.w >= 36 && Math.abs(box.w - box.h) < 1 && box.l < 40 && box.t < 40 && box.nat >= 300, `${vp.name}：照片放進左上角那一格（取代電話圖示、夠清楚） ${JSON.stringify(box)}`);
    chk(!(await pg.$('#photoDock')) && !(await pg.$('.pd-detail')), `${vp.name}：右邊直幅／右下角小圓框都拿掉了`);
    const t1 = await fullTitle(pg);
    chk(t1.sw <= t1.cw + 1 && t1.right <= t1.actL + 1 && t1.sameRow, `${vp.name}：放了照片名稱一樣完整 ${JSON.stringify(t1)}`);
    await pg.waitForTimeout(600);   // 剛放照片時會換一張（淡出淡入 0.38 秒），等它換好
    if (vp.name !== '電腦') await pg.tap('.topbar .brand-mark'); else await pg.click('.topbar .brand-mark');
    await pg.waitForSelector('#photoBig img');
    const same = await pg.evaluate(() => document.querySelector('#photoBig img').getAttribute('src') === document.querySelector('.topbar .brand-mark img').getAttribute('src'));
    chk(same, `${vp.name}：點一下放大看同一張`);
    await pg.click('#photoBig'); chk(!(await pg.$('#photoBig')), `${vp.name}：再點縮回去`);
    if (vp.name === '電腦') {
      // 隨機輪播：跟名單頁的相框一起換
      const seen = await pg.evaluate(async () => { const s = new Set(); for (let i = 0; i < 4; i++) { s.add(document.querySelector('.topbar .brand-mark img').getAttribute('src')); await new Promise((r) => setTimeout(r, 9600)); } return s.size; });
      chk(seen >= 2, `左上角的照片會隨機換：看到 ${seen} 張`);
      // 全部刪掉回到電話圖示
      await pg.evaluate(() => { document.querySelector('.topbar .brand-mark').click(); const b = document.querySelector('#photoBig .pb-manage'); if (b) b.click(); }) /* 版本 659：大相框拿掉，從頁首那格進去 */;
      await pg.waitForSelector('#editorBody .pf-del');
      for (let i = 0; i < 3; i++) { await pg.click('#editorBody .pf-del'); await pg.waitForTimeout(250); }
      await pg.waitForFunction(() => !!document.querySelector('.topbar .brand-mark svg'), null, { timeout: 5000 }).catch(() => {});
      const back = await pg.evaluate(() => { const m = document.querySelector('.topbar .brand-mark'); return { svg: !!m.querySelector('svg'), img: !!m.querySelector('img'), cls: m.className }; });
      chk(back.svg && !back.img, `照片都刪掉後回到電話圖示 ${JSON.stringify(back)}`);
    }
    chk(!errs.length, `${vp.name}：沒有錯誤 ${errs.join(' | ')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

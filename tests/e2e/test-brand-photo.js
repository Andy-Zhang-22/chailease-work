// 版本 688：左上角那一格（電話圖示／照片）拿掉了，系統名稱靠左；加照片改從吉祥物進去（原本版本 653：我的照片放在左上角系統名稱旁那一格（取代電話圖示），點一下放大；手機上「企業融資開發系統」八個字完整顯示
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9867;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const SEED = [{ id: 'd1', source: 'A.csv', company: '測試相框有限公司', aliases: [], taxId: '30000001', grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '', keyman: '', industry: '', address: '新北市新莊區測試路1號', notes: '', extra: {} }];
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
    await pg.reload(); await pg.waitForSelector('#mascot');
    // 有開雲端同步時右邊多一顆 ⟳，最擠的情況一起量
    await pg.evaluate(() => { document.getElementById('btnSync').hidden = false; });
    const t0 = await fullTitle(pg);
    chk(t0.text === '企業融資開發系統' && t0.sw <= t0.cw + 1 && t0.right <= t0.actL + 1 && t0.sameRow, `${vp.name}：系統名稱八個字完整、不被按鈕擋 ${JSON.stringify(t0)}`);
    const gone = await pg.evaluate(() => { const h = document.querySelector('.brand h1').getBoundingClientRect(); const b = document.querySelector('.brand').getBoundingClientRect(); return { mark: !!document.querySelector('.topbar .brand-mark'), big: !!document.querySelector('#photoBig'), gap: Math.round(h.left - b.left) }; });
    chk(!gone.mark && !gone.big && gone.gap <= 2, `${vp.name}：左上角那一格拿掉了，名稱直接靠左 ${JSON.stringify(gone)}`);
    chk(!(await pg.$('#photoDock')) && !(await pg.$('.pd-detail')), `${vp.name}：右邊直幅／右下角小圓框都拿掉了`);
    const entry = await pg.evaluate(async () => { document.querySelector('#mascot').click(); await new Promise((x) => setTimeout(x, 300)); const b = document.querySelector('#editorBody .mascot-photos'); const r = { btn: !!b, txt: b ? b.textContent : '' }; if (b) b.click(); await new Promise((x) => setTimeout(x, 300)); r.add = !!document.querySelector('#editorBody .pf-add input[type=file]'); const d = document.getElementById('editor'); d.hidden = true; document.body.style.overflow = ''; return r; });
    chk(entry.btn && /名單卡片的照片/.test(entry.txt) && entry.add, `${vp.name}：加照片從吉祥物進去 ${JSON.stringify(entry)}`);
    chk(!errs.length, `${vp.name}：沒有錯誤 ${errs.join(' | ')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

// 版本 688：名單卡片右下角的小圖換成他自己的照片（每張卡片輪流、沒有張數上限）；加照片從吉祥物進去
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9873;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const SEED = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, source: 'A.csv', company: `測試卡片${i}有限公司`, aliases: [], taxId: `3000001${i % 10}`, grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: `新北市新莊區測試路${i + 1}號`, notes: i % 2 ? '這是一段比較長的訪談內容，用來確認最後一行字不會疊到右下角的照片上面，所以要寫長一點' : '', extra: {} }));
const mk = (pg, n, from) => Promise.all(Array.from({ length: n }, (_, i) => pg.evaluate((k) => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = `hsl(${100 + k * 4},70%,55%)`; g.fillRect(0, 0, 600, 800); g.fillStyle = '#00ff00'; g.fillRect(0, 0, 600, 90); return c.toDataURL('image/png').split(',')[1]; }, i + (from || 0)))).then((a) => a.map((b, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') })));
const openMgr = (pg) => pg.evaluate(() => { document.querySelector('#mascot').click(); document.querySelector('#editorBody .mascot-photos').click(); });
const closeMgr = (pg) => pg.evaluate(() => { const d = document.getElementById('editor'); if (d) d.hidden = true; document.body.style.overflow = ''; });
const rules = (pg) => pg.evaluate(() => ((document.getElementById('cardPhotoStyle') || { textContent: '' }).textContent.match(/nth-child/g) || []).length);
const waitRules = (pg, n) => pg.waitForFunction((k) => ((document.getElementById('cardPhotoStyle') || { textContent: '' }).textContent.match(/nth-child/g) || []).length === k, n, { timeout: 30000 });
const cardBg = (pg) => pg.evaluate(() => { const cs = [...document.querySelectorAll('#cards .card')]; const bgs = cs.map((c) => getComputedStyle(c).backgroundImage); return { on: document.documentElement.classList.contains('has-card-photo'), blob: bgs.filter((b) => /blob:/.test(b)).length, n: cs.length, kinds: new Set(bgs).size, imgs: document.querySelectorAll('#cards .card img').length, order: bgs.join('|') }; });
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  for (const vp of [{ name: '電腦', width: 1400, height: 900 }, { name: '手機', width: 390, height: 760 }]) {
    const ctx = await br.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.name !== '電腦' });
    await ctx.addInitScript('window.__forceRitual=false');
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); localStorage.setItem('registry-auto', '0'); localStorage.setItem('daily-feed-auto', '0'); }, SEED);
    await pg.reload(); await pg.waitForSelector('#mascot'); await pg.waitForSelector('#cards .card');
    const b0 = await cardBg(pg);
    chk(!b0.on && b0.blob === 0, `${vp.name}：沒放照片，卡片照舊是風景小圖 ${JSON.stringify({ on: b0.on, blob: b0.blob })}`);
    // 放 5 張：12 張卡片輪流
    await openMgr(pg); await pg.waitForSelector('#editorBody .pf-add');
    await pg.setInputFiles('#editorBody input[type=file]', await mk(pg, 5));
    await pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 5, null, { timeout: 20000 });
    await closeMgr(pg); await waitRules(pg, 5);
    const b1 = await cardBg(pg);
    chk(b1.on && b1.blob === b1.n && b1.kinds === 5 && b1.imgs === 0, `${vp.name}：每張卡片右下角是照片、5 張輪流、卡片裡沒有另外塞圖 ${JSON.stringify({ on: b1.on, blob: b1.blob, n: b1.n, kinds: b1.kinds, imgs: b1.imgs })}`);
    // 版本 689：找不到臉的照片從最上面取（測試照片最上面有一條綠帶，小圓圖的頂端要看得到；原本往下 30% 起會切掉頭頂）
    const top = await pg.evaluate(async () => { const m = /url\("?(blob:[^")]+)/.exec(getComputedStyle(document.querySelector('#cards .card')).backgroundImage); const im = new Image(); im.src = m[1]; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(Math.round(c.width / 2), Math.round(c.height * 0.09), 1, 1).data; return [d[0], d[1], d[2]]; });
    chk(top[1] > 180 && top[0] < 120 && top[2] < 120, `${vp.name}：小圓圖從照片最上面取，頭頂不會被切掉 ${JSON.stringify(top)}`);
    // 字和電話按鈕不疊到照片（右下角 62×62 那一塊）
    const hit = await pg.evaluate(() => { let bad = 0; document.querySelectorAll('#cards .card').forEach((c) => { const r = c.getBoundingClientRect(); const zone = { l: r.right - 62, t: r.bottom - 62 }; c.querySelectorAll('.card-notes, .card-due a, .card-next, .badge').forEach((x) => { const rg = document.createRange(); rg.selectNodeContents(x); for (const q of rg.getClientRects()) { if (q.right > zone.l + 1 && q.bottom > zone.t + 1 && q.width > 0) bad += 1; } }); }); return bad; });
    chk(hit === 0, `${vp.name}：字和電話按鈕沒有疊到照片上（疊到 ${hit} 處）`);
    if (vp.name === '電腦') {
      // 沒有張數上限：再加 38 張共 43 張，每一張都有自己的小圖；原本排好的不會整頁洗牌
      await openMgr(pg); await pg.waitForSelector('#editorBody .pf-add');
      await pg.setInputFiles('#editorBody input[type=file]', await mk(pg, 38, 5));
      await pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 43, null, { timeout: 90000 });
      await closeMgr(pg); await waitRules(pg, 43);
      const b2 = await cardBg(pg);
      chk(b2.blob === b2.n && b2.kinds === b2.n, `43 張照片：沒有上限，12 張卡片各放不同張 ${JSON.stringify({ blob: b2.blob, n: b2.n, kinds: b2.kinds })}`);
      await pg.reload(); await pg.waitForSelector('#cards .card'); await waitRules(pg, 43);
      chk((await rules(pg)) === 43, '重新整理後 43 張都還在');
    }
    // 版本 699：詳細頁海報右上角的小圓圖也是照片，而且跟這家卡片上的是同一張；刪光照片回到風景
    {
      const want = await pg.evaluate(() => { const c = document.querySelectorAll('#cards .card')[2]; return { rid: c.dataset.rid, url: (/url\("?(blob:[^")]+)/.exec(getComputedStyle(c).backgroundImage) || [])[1] || '' }; });
      await pg.click('#cards .card >> nth=2', { position: { x: 40, y: 14 } }); await pg.waitForSelector('#drawerBody h2');
      const got = await pg.evaluate(() => { const p = document.querySelector('#drawerBody .detail-poster'); if (!p) return null; const cs = getComputedStyle(p); return { url: (/url\("?(blob:[^")]+)/.exec(cs.backgroundImage) || [])[1] || '', size: cs.backgroundSize.split(',')[0].trim() }; });
      chk(!!got && !!want.url && got.url === want.url && got.size === '54px 54px', `${vp.name}：詳細頁海報的小圓圖是照片，跟卡片同一張 ${JSON.stringify({ same: got && got.url === want.url, size: got && got.size })}`);
      await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(300);
    }
    // 全部刪掉，回到風景小圖
    await openMgr(pg); await pg.waitForSelector('#editorBody .pf-del');
    const n = await pg.evaluate(() => document.querySelectorAll('#editorBody .pf-thumb').length);
    for (let i = 0; i < n; i++) { await pg.click('#editorBody .pf-del'); await pg.waitForFunction((k) => document.querySelectorAll('#editorBody .pf-thumb').length === k, n - i - 1); }
    await closeMgr(pg);
    await pg.waitForFunction(() => !document.documentElement.classList.contains('has-card-photo'), null, { timeout: 10000 });
    const b4 = await cardBg(pg);
    chk(!b4.on && b4.blob === 0, `${vp.name}：照片刪光，回到風景小圖 ${JSON.stringify({ on: b4.on, blob: b4.blob })}`);
    {
      await pg.click('#cards .card >> nth=2', { position: { x: 40, y: 14 } }); await pg.waitForSelector('#drawerBody h2');
      const bg = await pg.evaluate(() => { const p = document.querySelector('#drawerBody .detail-poster'); return p ? getComputedStyle(p).backgroundImage : ''; });
      chk(!!bg && !/blob:/.test(bg), `${vp.name}：照片刪光，詳細頁海報回到風景小圖`);
      await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(300);
    }
    // 版本 689：臉在右下角的照片，小圓圖要對準臉（正中間是膚色）；原本固定取上面那一塊，正中間會是背景
    await openMgr(pg); await pg.waitForSelector('#editorBody .pf-add');
    const face = await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#1e3a8a'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#e8b89a'; g.beginPath(); g.ellipse(420, 520, 85, 110, 0, 0, Math.PI * 2); g.fill(); return c.toDataURL('image/png').split(',')[1]; });
    await pg.setInputFiles('#editorBody input[type=file]', [{ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(face, 'base64') }]);
    await pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 1, null, { timeout: 20000 });
    await closeMgr(pg); await waitRules(pg, 1);
    const mid = await pg.evaluate(async () => { const m = /url\("?(blob:[^")]+)/.exec(getComputedStyle(document.querySelector('#cards .card')).backgroundImage); const im = new Image(); im.src = m[1]; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(Math.round(c.width / 2), Math.round(c.height / 2), 1, 1).data; return [d[0], d[1], d[2]]; });
    chk(mid[0] > 190 && mid[1] > 140 && mid[2] > 110, `${vp.name}：臉偏右下的照片，小圓圖對準臉 ${JSON.stringify(mid)}`);
    await openMgr(pg); await pg.waitForSelector('#editorBody .pf-del'); await pg.click('#editorBody .pf-del'); await pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 0); await closeMgr(pg);
    chk(!errs.length, `${vp.name}：沒有錯誤 ${errs.join(' | ')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `有 ${fail} 項沒過` : '全部通過');
  process.exit(fail ? 1 : 0);
})();

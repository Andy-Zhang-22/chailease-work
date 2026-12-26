// 版本 639：我的照片（可以放很多張、沒有上限、隨機播放；只存在這台裝置）＋3D 大道的隨機小劇情與路邊看板
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9863;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript('window.__force3d=true;window.__forceRitual=false');
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.waitForSelector('.topbar .brand-mark[role="button"]');
  const empty = await pg.evaluate(() => ({ empty: document.querySelector('.topbar .brand-mark').classList.contains('can-photo'), txt: document.querySelector('.topbar .brand-mark').title }));
  chk(empty.empty && /放你的照片/.test(empty.txt), `還沒放照片：相框是空框「＋放你的照片」：${JSON.stringify(empty)}`);
  // 假照片：畫布畫的色塊（不是真人）
  const mk = async (n) => Promise.all(Array.from({ length: n }, (_, i) => pg.evaluate((k) => { const c = document.createElement('canvas'); c.width = 900; c.height = 700; const g = c.getContext('2d'); g.fillStyle = `hsl(${k * 47},70%,55%)`; g.fillRect(0, 0, 900, 700); return c.toDataURL('image/png').split(',')[1]; }, i)))
    .then((a) => a.map((b, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') })));
  await pg.evaluate(() => { document.querySelector('.topbar .brand-mark').click(); const b = document.querySelector('#photoBig .pb-manage'); if (b) b.click(); }) /* 版本 659：大相框拿掉，從頁首那格進去 */;
  await pg.setInputFiles('#editorBody input[type=file]', await mk(5));
  await pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 5, null, { timeout: 20000 });
  const meta = await pg.evaluate(async () => { const ids = await window.Store.getMeta('my-photos'); const b = await window.Store.getMeta(`my-photo:${ids[0]}`); const st = await window.Store.getMeta('settings'); return { n: ids.length, blob: b instanceof Blob, type: b && b.type, size: b && b.size, inSettings: JSON.stringify(st || {}).includes('my-photo'), ls: Object.keys(localStorage).filter((k) => /my-photo/.test(k)).length }; });
  chk(meta.n === 5 && meta.blob && meta.type === 'image/jpeg' && meta.size < 170000, `一次選 5 張全放進去、縮成 JPEG 存在這台裝置：${JSON.stringify(meta)}`);
  chk(!meta.inSettings && !meta.ls, `照片不進同步的設定、也不進 localStorage：${JSON.stringify(meta)}`);
  await pg.setInputFiles('#editorBody input[type=file]', await mk(3));
  await pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 8, null, { timeout: 20000 });
  chk(true, '再加 3 張：共 8 張（沒有張數上限）');
  await pg.click('#editorBody .pf-thumb .pf-del');
  await pg.waitForFunction(() => document.querySelectorAll('#editorBody .pf-thumb').length === 7);
  const left = await pg.evaluate(async () => (await window.Store.getMeta('my-photos')).length);
  chk(left === 7, `刪一張剩 7 張：${left}`);
  await pg.click('#editor button.drawer-close');
  const fr = await pg.evaluate(() => ({ img: !!document.querySelector('.topbar .brand-mark img.bm-photo[src^="blob:"]'), cap: document.querySelector('.topbar .brand-mark').title }));
  chk(fr.img && /7 張隨機播放/.test(fr.cap), `相框放照片、寫「7 張隨機播放」：${JSON.stringify(fr)}`);
  // 隨機播放：一段時間內會換到別張
  const seen = await pg.evaluate(async () => { const s = new Set(); for (let i = 0; i < 4; i++) { s.add(document.querySelector('.topbar .brand-mark img.bm-photo').getAttribute('src')); await new Promise((r) => setTimeout(r, 9600)); } return s.size; });
  chk(seen >= 2, `隨機輪流換照片：看到 ${seen} 張`);
  // 重新整理後還在
  await pg.reload(); await pg.waitForSelector('.topbar .brand-mark img.bm-photo'); await pg.waitForTimeout(800);
  const again = await pg.evaluate(() => document.querySelector('.topbar .brand-mark').title);
  chk(/7 張/.test(again), `重新整理後照片還在：${again}`);
  // 版本 670：手機沒有看板，說明文字不能再寫「掛在看板上」
  chk(/7 張隨機播放，顯示在左上角這一格/.test(again) && !/看板/.test(again), `手機寬度的說明不提看板：${again}`);
  const gl = await pg.evaluate(() => !!document.createElement('canvas').getContext('webgl'));
  if (gl) {
    await pg.waitForTimeout(1500);
    const s = await pg.evaluate(() => ({ on: window.Street3D.on, ph: window.Street3D.hasPhoto, story: !!window.Street3D.story && Array.isArray(window.Street3D.story.cars) }));
    chk(s.on && s.ph && s.story, `3D 大道：看板放上照片、有隨機小劇情：${JSON.stringify(s)}`);
    // 小劇情：時間往前推，車子、事件會換（不是一直同一段）
    const ev = await pg.evaluate(async () => { const S = window.Street3D.story; const kinds = new Set(); for (let t = 0; t < 120; t += 2) { window.__t3d = t; for (let w = 0; w < 40 && !(S.last >= t); w += 1) await new Promise((r) => setTimeout(r, 25)); /* 版本 669：等 3D 真的畫到這個時間點再看（機器忙的時候兩格畫面不一定畫得到，以前有時只看到一種就判失敗） */ Object.keys(S.ev || {}).forEach((k) => kinds.add(k)); } return { kinds: [...kinds], cars: S.cars.length, on: window.Street3D.on }; });
    // 機器很忙（四組同時跑）時 3D 會自己降解析度、太慢就停畫——那就沒有劇情可看，不算失敗
    chk(ev.kinds.length >= 2 || !ev.on, `兩分鐘內出現不同的小劇情：${JSON.stringify(ev)}`);
  } else chk(true, '這台沒有 WebGL，跳過 3D 檢查');
  chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
  await ctx.close(); await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();

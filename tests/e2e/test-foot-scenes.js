// 版本 669：每個分頁最下面那張圖換場景（使用者 2026/12/26「不要都同一個場景」「每個分頁都隨機換一下」）
// 七個場景、白天／黃昏／夜晚、三種寬度的圖都在；換分頁就抽下一張，一輪七張不重複；時段跟著換；我的照片在帆、熱氣球、看板上
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9873;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const SCENES = ['road', 'sea', 'city', 'hills', 'isles', 'palms', 'drive']; const CG = path.join(ROOT, 'assets/img/real/cg');
  const files = SCENES.flatMap((k) => ['m', 'd', 'w'].flatMap((f) => ['day', 'dusk', 'night'].map((t) => path.join(CG, `${k}-${t}-${f}.webp`)).concat(path.join(CG, `${k}-${f}.json`), path.join(CG, `${k}-${f}-k.webp`))));
  chk(files.every((f) => fs.existsSync(f)), `七個場景、三個時段、三種寬度的圖與位置資料都在 ${files.filter((f) => !fs.existsSync(f)).map((f) => path.basename(f)).join(' ')}`);
  const big = files.filter((f) => fs.existsSync(f) && fs.statSync(f).size > 420 * 1024); chk(!big.length, `一次只讀一張，每張不到 420KB ${big.map((f) => path.basename(f)).join(' ')}`);
  const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript(() => { window.__forceFilm = 1; window.__tod = 0.5; });
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const missing = []; pg.on('response', (r) => { if (/real\/cg\//.test(r.url()) && r.status() !== 200) missing.push(r.url()); });
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close'); await pg.waitForTimeout(1200);
  const foot = () => pg.evaluate(() => { const v = document.querySelector('.s3d-footer .sf-still'); const f = document.querySelector('.s3d-footer > .sfilm'); return v ? { scene: v.dataset.scene, tod: v.dataset.tod, bg: v.style.backgroundImage, film: f ? f.dataset.src : '', same: !!f && f.dataset.scene === v.dataset.scene } : null; });
  const first = await foot();
  chk(first && (await pg.evaluate(() => window.StreetFilm.FOOTS)).includes(first.scene), `最下面有場景：${JSON.stringify(first && first.scene)}`);
  // 換七次分頁：七張都不一樣，而且跟前一張不同
  const seq = [];
  for (const t of ['cal', 'mix', 'news', 'all', 'cal', 'mix', 'news']) { await pg.evaluate((x) => window.switchTab(x), t); seq.push((await foot()).scene); }
  chk(new Set(seq).size === 7, `換七次分頁，七個場景各出現一次：${seq.join(',')}`);
  const more = []; let prev = seq[6];
  for (const t of ['all', 'cal', 'mix', 'news', 'all', 'cal', 'mix', 'news']) { await pg.evaluate((x) => window.switchTab(x), t); const s = (await foot()).scene; more.push(s !== prev); prev = s; }
  chk(more.every(Boolean), '下一輪也不會連著兩個分頁同一張');
  // 底下那張不會動的（圖還沒好、載不到時看到的）跟會動的那一份是同一個場景、同一張圖
  for (const k of SCENES) { await pg.evaluate((x) => window.StreetFilm.foot(x), k); const f = await foot(); chk(new RegExp(`cg/${k}-dusk-[mdw]\\.webp`).test(f.bg) && f.same && f.bg.includes(`${f.film}.webp`), `${k}：底圖與會動的那份同一張（${f.film}）`); }
  // 時段跟著換
  await pg.evaluate(() => { window.__tod = 1; window.StreetFilm.foot('isles'); window.StreetFilm.refresh(); }); const f = await foot();
  chk(/cg\/isles-night-[mdw]\.webp/.test(f.bg) && /^isles-night-/.test(f.film), `夜晚換成夜晚那張：${f.bg}`);
  // 版本 675：我的照片融進場景（看板／帆／熱氣球）；沒照片不加、不會動
  const pic = async () => pg.evaluate(() => { const p = document.querySelector('.s3d-footer .sf-pic'); if (!p) return null; const im = p.querySelector('img'); return { cls: p.className, src: (im.getAttribute('src') || '').slice(0, 5), anim: getComputedStyle(p).animationName + getComputedStyle(im).animationName, pe: getComputedStyle(p).pointerEvents }; });
  await pg.evaluate(() => window.StreetFilm.scenePhoto(''));
  chk((await pic()) === null, '沒放照片：場景裡什麼都不加');
  await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; c.getContext('2d').fillRect(0, 0, 30, 40); return new Promise((r) => c.toBlob((b) => { window.StreetFilm.scenePhoto(URL.createObjectURL(b)); r(); })); });
  const want = { sea: 'boat', hills: 'boat', isles: 'boat', city: 'balloon', palms: 'balloon' };
  for (const sc of Object.keys(want)) {
    await pg.evaluate((x) => window.StreetFilm.foot(x), sc); const p = await pic();
    const mv = { boat: 'sf-sailnone', balloon: 'sf-floatnone' }[want[sc]];   // 版本 687：帆船、熱氣球慢慢漂
    chk(p && p.cls === `sf-pic is-${want[sc]}` && p.src === 'blob:' && p.anim === mv && p.pe === 'none', `${sc}：照片掛在${want[sc]}、是裝置上的網址、慢慢漂：${JSON.stringify(p)}`);
  }
  // 大道、公路：照片貼在路邊的看板上（算圖時立好的位置），不會動、不擋點擊
  for (const sc of ['road', 'drive']) {
    await pg.evaluate((x) => window.StreetFilm.foot(x), sc); await pg.waitForFunction((x) => document.querySelector('.s3d-footer > .sfilm').dataset.src.startsWith(x) && document.querySelector('.s3d-footer > .sfilm .sf-bill').style.left, sc, { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(500);
    const b = await pg.evaluate(() => { const x = document.querySelector('.s3d-footer > .sfilm .sf-bill'); const r = x.getBoundingClientRect(); const f = document.querySelector('.s3d-footer').getBoundingClientRect(); return { src: (x.querySelector('img').getAttribute('src') || '').slice(0, 5), show: getComputedStyle(x).display !== 'none', in: r.left >= f.left - 1 && r.right <= f.right + 1 && r.top >= f.top - 1, w: Math.round(r.width), extra: !!document.querySelector('.s3d-footer .sf-pic') }; });
    chk(b.src === 'blob:' && b.show && b.in && b.w >= 30 && !b.extra, `${sc}：照片貼在路邊的看板上、整塊都在畫面裡 ${JSON.stringify(b)}`);
  }
  // 沒輪到放照片：船、熱氣球還在（白帆、條紋球皮），看板照樣放
  await pg.evaluate(() => window.StreetFilm.foot('sea'));
  const u = await pg.evaluate(() => document.querySelector('.s3d-footer .sf-pic img').getAttribute('src'));
  await pg.evaluate((x) => window.StreetFilm.scenePhoto(x, true), u);
  for (const sc of ['sea', 'city']) {
    await pg.evaluate((x) => window.StreetFilm.foot(x), sc);
    const q = await pg.evaluate(() => { const p = document.querySelector('.s3d-footer .sf-pic'); return { cls: p.className, img: getComputedStyle(p.querySelector('img')).display, bg: getComputedStyle(p.querySelector('.sp-top')).backgroundImage }; });
    chk(/ is-plain$/.test(q.cls) && q.img === 'none' && /cg\/o-(boat|balloon)-/.test(q.bg), `${sc}：東西還在、這次沒有照片：${JSON.stringify(q)}`);
  }
  await pg.evaluate(() => window.StreetFilm.scenePhoto(''));
  chk((await pic()) === null, '照片拿掉：場景裡的也收掉');
  // 版本 674：頁首那張天空在寬螢幕也要鋪滿，不露出兩邊的底色
  for (const w of [390, 1470, 1920, 2400]) {
    await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(250);
    const sk = await pg.evaluate(() => { const v = document.querySelector('.topbar > .sf-still-sky'); if (!v) return null; const r = v.getBoundingClientRect(); const t = v.parentElement.getBoundingClientRect(); return { size: getComputedStyle(v).backgroundSize, full: r.left <= t.left + 1 && r.right >= t.right - 1, img: /cg\/sky-/.test(v.style.backgroundImage) }; });
    chk(sk && sk.size === 'cover' && sk.full && sk.img, `寬 ${w}：天空鋪滿整條頁首：${JSON.stringify(sk)}`);
  }
  await pg.waitForTimeout(500);
  chk(!missing.length, `圖都載得到：${missing.join('|')}`);
  chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

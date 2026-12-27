// 版本 669：每個分頁最下面那張圖換場景（使用者 2026/12/26「不要都同一個場景」「每個分頁都隨機換一下」）
// 七個場景、白天／黃昏／夜晚各一張圖都在；換分頁就抽下一張，一輪七張不重複；是一張不會動的圖（不疊海面閃光）；時段跟著換
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9873;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const SCENES = ['sea', 'city', 'hills', 'isles', 'palms', 'drive'];
  const files = SCENES.flatMap((k) => ['day', 'dusk', 'night'].map((t) => path.join(ROOT, 'assets/img/real/foot', `${k}-${t}.webp`)));
  chk(files.every((f) => fs.existsSync(f)), '六個新場景、三個時段的圖都在');
  chk(files.reduce((n, f) => n + (fs.existsSync(f) ? fs.statSync(f).size : 0), 0) < 700 * 1024, '十八張圖合計不到 700KB');
  const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript(() => { window.__forceFilm = 1; window.__tod = 0.5; });
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const missing = []; pg.on('response', (r) => { if (/\/foot\//.test(r.url()) && r.status() !== 200) missing.push(r.url()); });
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close'); await pg.waitForTimeout(1200);
  const foot = () => pg.evaluate(() => { const v = document.querySelector('.s3d-footer .sf-still'); return v ? { scene: v.dataset.scene, tod: v.dataset.tod, bg: v.style.backgroundImage, glint: [...v.querySelectorAll('.sf-sg')].filter((g) => getComputedStyle(g).display !== 'none').length, isScene: v.classList.contains('is-scene') } : null; });
  const first = await foot();
  chk(first && (await pg.evaluate(() => window.StreetFilm.FOOTS)).includes(first.scene), `最下面有場景：${JSON.stringify(first && first.scene)}`);
  // 換七次分頁：七張都不一樣，而且跟前一張不同
  const seq = [];
  for (const t of ['cal', 'mix', 'news', 'all', 'cal', 'mix', 'news']) { await pg.evaluate((x) => window.switchTab(x), t); seq.push((await foot()).scene); }
  chk(new Set(seq).size === 7, `換七次分頁，七個場景各出現一次：${seq.join(',')}`);
  const more = []; let prev = seq[6];
  for (const t of ['all', 'cal', 'mix', 'news', 'all', 'cal', 'mix', 'news']) { await pg.evaluate((x) => window.switchTab(x), t); const s = (await foot()).scene; more.push(s !== prev); prev = s; }
  chk(more.every(Boolean), '下一輪也不會連著兩個分頁同一張');
  // 新場景：一整張圖鋪滿、不疊大道那張的海面閃光；原本的大道照舊三層
  await pg.evaluate(() => window.StreetFilm.foot('city')); let f = await foot();
  chk(f.isScene && /foot\/city(base)?-dusk\.webp/.test(f.bg) && f.glint === 0, `城市與熱氣球：遠景是一張圖（不疊大道的海面閃光）：${f.bg}`);
  await pg.evaluate(() => window.StreetFilm.foot('road')); f = await foot();
  chk(!f.isScene && /pano\/dusk-near/.test(f.bg) && /pano\/dusk-back/.test(f.bg) && f.glint === 2, '海濱大道照舊（三層＋海面閃光）');
  // 時段跟著換
  await pg.evaluate(() => { window.__tod = 1; window.StreetFilm.foot('isles'); window.StreetFilm.refresh(); }); f = await foot();
  chk(/foot\/isles-night\.webp/.test(f.bg), `夜晚換成夜晚那張：${f.bg}`);
  // 版本 675：我的照片融進場景（看板／帆／熱氣球）；沒照片不加、不會動
  const pic = async () => pg.evaluate(() => { const p = document.querySelector('.s3d-footer .sf-pic'); if (!p) return null; const im = p.querySelector('img'); return { cls: p.className, src: (im.getAttribute('src') || '').slice(0, 5), anim: getComputedStyle(p).animationName + getComputedStyle(im).animationName, pe: getComputedStyle(p).pointerEvents }; });
  await pg.evaluate(() => window.StreetFilm.scenePhoto(''));
  chk((await pic()) === null, '沒放照片：場景裡什麼都不加');
  await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; c.getContext('2d').fillRect(0, 0, 30, 40); return new Promise((r) => c.toBlob((b) => { window.StreetFilm.scenePhoto(URL.createObjectURL(b)); r(); })); });
  const want = { road: 'board', drive: 'board', sea: 'boat', hills: 'boat', isles: 'boat', city: 'balloon', palms: 'balloon' };
  for (const sc of Object.keys(want)) {
    await pg.evaluate((x) => window.StreetFilm.foot(x), sc); const p = await pic();
    const mv = { board: 'nonenone', boat: 'sf-sailnone', balloon: 'sf-floatnone' }[want[sc]];   // 版本 687：帆船、熱氣球慢慢漂（看板不動）
    chk(p && p.cls === `sf-pic is-${want[sc]}` && p.src === 'blob:' && p.anim === mv && p.pe === 'none', `${sc}：照片掛在${want[sc]}、是裝置上的網址、${want[sc] === 'board' ? '不會動' : '慢慢漂'}：${JSON.stringify(p)}`);
  }
  // 沒輪到放照片：船、熱氣球還在（白帆、條紋球皮），看板照樣放
  const u = await pg.evaluate(() => document.querySelector('.s3d-footer .sf-pic img').getAttribute('src'));
  await pg.evaluate((x) => window.StreetFilm.scenePhoto(x, true), u);
  for (const sc of ['sea', 'city', 'drive']) {
    await pg.evaluate((x) => window.StreetFilm.foot(x), sc);
    const q = await pg.evaluate(() => { const p = document.querySelector('.s3d-footer .sf-pic'); return { cls: p.className, img: getComputedStyle(p.querySelector('img')).display, bg: getComputedStyle(p.querySelector('.sp-body')).backgroundImage.slice(0, 14) }; });
    if (sc === 'drive') chk(q.cls === 'sf-pic is-board' && q.img !== 'none', `看板固定放照片：${JSON.stringify(q)}`);
    else chk(/ is-plain$/.test(q.cls) && q.img === 'none' && q.bg !== 'none', `${sc}：東西還在、這次沒有照片：${JSON.stringify(q)}`);
  }
  await pg.evaluate(() => window.StreetFilm.scenePhoto(''));
  chk((await pic()) === null, '照片拿掉：場景裡的也收掉');
  // 版本 674：頁首那張天空在寬螢幕也要鋪滿（原本固定高度的 170%，圖只有約 1,374px 寬，再寬就露出兩邊的底色）
  const skyW = async () => pg.evaluate(() => { const v = document.querySelector('.topbar > .sf-still-sky'); if (!v) return null; const m = /max\(100%, (\d+)px\)/.exec(v.style.backgroundSize); return { el: v.clientWidth, min: m ? +m[1] : 0, size: v.style.backgroundSize }; });
  let sk = await skyW();
  chk(sk && sk.min > sk.el, `手機：照舊用高度決定大小（比頁首寬）：${JSON.stringify(sk)}`);
  for (const w of [1470, 1920, 2400]) {
    await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(250); sk = await skyW();
    chk(sk && sk.el > 1400 && /^max\(100%, \d+px\) auto$/.test(sk.size), `寬 ${w}：天空至少跟頁首一樣寬：${JSON.stringify(sk)}`);
  }
  await pg.waitForTimeout(500);
  chk(!missing.length, `圖都載得到：${missing.join('|')}`);
  chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

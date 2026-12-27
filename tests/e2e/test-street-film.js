// 版本 657：三格後面的海濱大道改成預先精算的高畫質分層圖（street-film.js）
// 圖都載得到、白天／黃昏／夜晚換圖、中景左右重複的間距跟著高度、我的照片原圖貼在看板上、點燈、招牌、滑鼠視差、約到拜訪那幾秒才開即時 3D
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9868;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
let miss = 0;
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { if (/pano/.test(rq.url)) miss += 1; rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 1458, height: 820 } });
  await ctx.addInitScript('window.__forceFilm=true;window.__forceRitual=false;window.__tod=0');
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.waitForSelector('#hudBar .sfilm.is-ready', { timeout: 15000 });
  const a = await pg.evaluate(() => {
    const f = document.querySelector('#hudBar .sfilm'); const bg = (k) => getComputedStyle(f.querySelector(`.sf-${k}`)).backgroundImage;
    const mid = getComputedStyle(f.querySelector('.sf-mid'));
    return { tod: f.dataset.tod, back: bg('back'), mid: bg('mid'), near: bg('near'), hero: getComputedStyle(f.querySelector('.sf-hero')).backgroundImage, size: mid.backgroundSize, p: f.style.getPropertyValue('--p'), h: f.clientHeight, has3d: document.documentElement.classList.contains('has-3d'), canvas: !!document.querySelector('#hudBar canvas'), cellArt: getComputedStyle(document.querySelector('#hudBar .hud-art')).display };
  });
  chk(a.tod === 'day' && /day-(back|base)\.webp/.test(a.back) && /day-mid/.test(a.mid) && /day-near/.test(a.near) && /day-hero/.test(a.hero), `白天的四層圖都掛上 ${a.back.slice(-40)}`);
  const want = 2104 / 400 * a.h;
  chk(Math.abs(parseFloat(a.p) - want) < 1 && a.size.startsWith(a.p.trim()), `中景一段的寬度跟著高度（${a.p}，高 ${a.h}）`);
  chk(a.has3d && !a.canvas && a.cellArt === 'none', '平常不開即時 3D 畫布，三格的插畫藏起來');
  for (const [t, name] of [[0.5, 'dusk'], [1, 'night']]) {
    const r = await pg.evaluate((t) => { window.__tod = t; window.StreetFilm.refresh(); const f = document.querySelector('#hudBar .sfilm'); return { tod: f.dataset.tod, back: getComputedStyle(f.querySelector('.sf-back')).backgroundImage }; }, t);
    chk(r.tod === name && new RegExp(`${name}-(back|base)`).test(r.back), `${name}：換成那個時段的圖`);
  }
  // 光暈是 1.2 秒淡入；雲端機器忙的時候畫面更新慢，等到亮了為止（最多 10 秒）
  await pg.waitForFunction(() => +getComputedStyle(document.querySelector('#hudBar .sf-glow')).opacity > 0.9, null, { timeout: 10000 }).catch(() => {});
  const glow = await pg.evaluate(() => getComputedStyle(document.querySelector('#hudBar .sf-glow')).opacity);
  chk(+glow > 0.9, `夜晚路燈的光暈亮著（${glow}）`);
  // 我的照片：原圖貼上看板
  const ph = await pg.evaluate(async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#3a8'; g.fillRect(0, 0, 600, 800); const u = c.toDataURL('image/jpeg'); window.Street3D.photo(u); for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 250)); const bb = document.querySelector('#hudBar .sf-bill'); if (bb && bb.classList.contains('is-empty')) window.Street3D.photo(u);   /* 網站自己讀完照片（這裡沒有）會把看板收掉一次，機器慢時會晚到，再放一次 */
 if (i > 1 && bb && bb.getBoundingClientRect().height > 80 && bb.querySelector('img') && bb.querySelector('img').naturalWidth) break; } const b = document.querySelector('#hudBar .sf-bill'); const img = b.querySelector('img'); const r = b.getBoundingClientRect(); return { same: img.getAttribute('src') === u, shown: getComputedStyle(b).display !== 'none', h: r.height, nat: img.naturalWidth }; });
  chk(ph.same && ph.shown && ph.nat === 600 && ph.h > 80, `我的照片原圖（600 寬）貼在看板上，看板高 ${Math.round(ph.h)}px`);
  // 點燈、招牌
  const ls = await pg.evaluate(() => { window.__tod = 0; window.StreetFilm.refresh(); window.Street3D.lights(true); window.Street3D.signs(['測試甲公司', '測試乙公司']); const f = document.querySelector('#hudBar .sfilm'); return { lit: f.classList.contains('is-lit'), signs: [...f.querySelectorAll('.sf-sign b')].map((x) => x.textContent) }; });
  await pg.waitForTimeout(1400);
  const lg = await pg.evaluate(() => getComputedStyle(document.querySelector('#hudBar .sf-glow')).opacity);
  chk(ls.lit && +lg > 0.9 && ls.signs.join() === '測試甲公司,測試乙公司', `點燈（白天也亮 ${lg}）、路邊招牌 ${ls.signs.join('、')}`);
  // 滑鼠視差：近的動得比遠的多
  await pg.mouse.move(1400, 300); await pg.waitForTimeout(1200);
  const px = await pg.evaluate(() => { const m = (k) => new DOMMatrix(getComputedStyle(document.querySelector(`#hudBar .sf-${k}`)).transform).m41; return { back: m('back'), near: m('near') }; });
  chk(px.near < px.back && px.near < -5, `滑鼠往右，近景往左移得比遠景多 ${JSON.stringify(px)}`);
  // 重畫三格（renderHud）後還是同一份、照片還在
  await pg.evaluate(() => window.switchTab('all')); await pg.waitForTimeout(300);
  const again = await pg.evaluate(() => ({ n: document.querySelectorAll('#hudBar .sfilm').length, inBar: !!document.querySelector('#hudBar > .sfilm') }));
  chk(again.n === 1 && again.inBar, '換頁重畫三格：三格後面的分層圖只有一份、還掛在三格後面（版本 687：最下面抽到大道時另有自己的一份）');
  // 約到拜訪的一鏡到底：那幾秒才開即時 3D，播完拿掉
  const sh = await pg.evaluate(async () => { window.__shot = 0.3; const ok = window.Street3D.shot(); await new Promise((r) => setTimeout(r, 400)); const cv = document.querySelector('#hudBar canvas.street3d.is-shot'); return { ok, cv: !!cv }; });
  chk(sh.ok && sh.cv, '約到拜訪：即時 3D 畫布蓋上來');
  await pg.evaluate(() => { delete window.__shot; });
  await pg.waitForFunction(() => !document.querySelector('#hudBar canvas.street3d.is-shot'), null, { timeout: 15000 }).then(() => chk(true, '播完淡出拿掉，回到分層圖')).catch(() => chk(false, '播完沒有拿掉'));
  chk(!miss, `圖都載得到（找不到 ${miss} 張）`);
  chk(!errs.length, `沒有錯誤 ${errs.join(' | ')}`);
  // 手機：吉祥物掛在頁首下緣（不擠進頁首那排、不蓋住「⋯」）；三格佔滿寬度，不立照片看板（不壓字）
  {
    const c2 = await br.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true });
    await c2.addInitScript('window.__forceFilm=true;window.__forceRitual=false;window.__tod=0.5');
    await c2.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const p2 = await c2.newPage();
    await p2.goto(`http://localhost:${PORT}/index.html`); await p2.waitForSelector('#dropzone'); await p2.click('#importer .drawer-close');
    await p2.waitForSelector('#hudBar .sfilm.is-ready', { timeout: 15000 });
    await p2.evaluate(() => { document.getElementById('btnSync').hidden = false; window.StreetFilm.photo('data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='); });
    await p2.waitForTimeout(300);
    const m = await p2.evaluate(() => {
      const r = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : null; };
      const tb = r('.topbar'); const ma = r('#mascot'); const me = r('#btnMenu'); const h = document.querySelector('.brand h1');
      const hit = ma && me && !(ma.right <= me.left || ma.left >= me.right || ma.bottom <= me.top || ma.top >= me.bottom);
      const bill = document.querySelector('.sfilm .sf-bill');
      return { sky: document.documentElement.classList.contains('has-3d-sky'), mascotTop: ma ? Math.round(ma.top) : null, tbBottom: Math.round(tb.bottom), hit, menuRight: Math.round(me.right), vw: innerWidth, title: h.scrollWidth <= h.clientWidth + 1, bill: bill ? getComputedStyle(bill).display : 'none' };
    });
    chk(m.sky && m.mascotTop !== null && m.mascotTop > m.tbBottom - 30 && !m.hit && m.menuRight <= m.vw, `手機：吉祥物掛在頁首下緣、不蓋「⋯」 ${JSON.stringify(m)}`);
    chk(m.title && m.bill === 'none', '手機：系統名稱完整、三格不立照片看板');
    // 頁首是天氣圖：只有天空（不是大道），下雨時疊雨雲與雨絲
    const wx = await p2.evaluate(async () => { const v = document.querySelector('.topbar > .sf-still-sky'); if (!v) return null; const g = (ps) => getComputedStyle(v, ps); const size = v.style.backgroundSize; const dry = g('::after').opacity; document.documentElement.dataset.weather = 'rain'; for (let i = 0; i < 40 && !(+g('::after').opacity > 0.9 && +g('::before').opacity > 0.9); i++) await new Promise((r) => setTimeout(r, 250)); const out = { size, n: v.style.backgroundImage.split('url(').length - 1, dry, wet: g('::after').opacity, cloud: g('::before').opacity, anim: g('::after').animationName }; delete document.documentElement.dataset.weather; return out; });
    chk(wx && wx.n === 1 && /^max\(100%, \d{4}px\) auto$/.test(wx.size) /* 版本 659：取景照預覽，帶到地平線與一點海；版本 674：至少跟頁首一樣寬 */ && +wx.dry === 0 && +wx.wet > 0.7 && +wx.cloud > 0.9 && wx.anim === 'sf-rain', `頁首是天空到地平線的天氣圖、下雨疊雨雲與雨絲 ${JSON.stringify(wx)}`);
    await c2.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

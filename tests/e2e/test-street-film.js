// 三格後面的風景（版本 657 起；版本 706 換成光線追蹤算好的圖 street-film.js、assets/img/real/cg/）
// 圖都載得到、白天／黃昏／夜晚換圖、車照著路面的位置開、我的照片原圖貼在看板上、點燈、滑鼠視差、約到拜訪放短片（播不了才開即時 3D）
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9868;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
let miss = 0;
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { if (/real\/cg\//.test(rq.url)) miss += 1; rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 1458, height: 820 } });
  await ctx.addInitScript('window.__forceFilm=true;window.__forceMotion=true;window.__forceRitual=false;window.__tod=0');
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.waitForSelector('#hudBar .sfilm.is-ready', { timeout: 15000 });
  const look = () => pg.evaluate(() => {
    const f = document.querySelector('#hudBar .sfilm'); const cv = f.querySelector('.sf-cv'); const b = f.querySelector('.sf-box').getBoundingClientRect(); const r = f.getBoundingClientRect(); const g = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < g.length; i += 4004) n += g[i] + g[i + 1] + g[i + 2]; const k = Math.ceil(g.length / 4004) * 3;
    return { tod: f.dataset.tod, src: f.dataset.src, w: cv.width, h: cv.height, lum: Math.round(n / k), fills: b.left <= r.left + 1 && b.right >= r.right - 1 && b.top <= r.top + 1 && b.bottom >= r.bottom - 1, ratio: +(b.width / b.height).toFixed(3), has3d: document.documentElement.classList.contains('has-3d'), canvas3d: !!document.querySelector('#hudBar canvas.is-shot, #hudBar canvas.street3d'), cellArt: getComputedStyle(document.querySelector('#hudBar .hud-art')).display };
  });
  const a = await look();
  chk(a.tod === 'day' && /^road-day-[mdw]$/.test(a.src) && a.w >= 1100 && a.lum > 60, `白天的大道那張畫上去了（${a.src}，${a.w}×${a.h}，平均亮度 ${a.lum}）`);
  chk(a.fills && Math.abs(a.ratio - a.w / a.h) < 0.01, `圖鋪滿三格、比例沒有被拉歪（${a.ratio}）`);
  chk(a.has3d && !a.canvas3d && a.cellArt === 'none', '平常不開即時 3D 畫布，三格的插畫藏起來');
  let last = a.lum;
  for (const [t, name] of [[0.5, 'dusk'], [1, 'night']]) {
    await pg.evaluate((t) => { window.__tod = t; window.StreetFilm.refresh(); }, t);
    await pg.waitForFunction((n) => { const F = document.querySelector('#hudBar .sfilm'); return F.dataset.src.includes(n) && !F.querySelector('.sf-old'); }, name, { timeout: 10000 }); await pg.waitForTimeout(500); const r = await look();
    chk(r.tod === name && r.src.startsWith(`road-${name}-`) && r.lum !== last, `${name}：換成那個時段的圖（平均亮度 ${r.lum}）`); last = r.lum;
  }
  // 光暈是 1.2 秒淡入；雲端機器忙的時候畫面更新慢，等到亮了為止（最多 10 秒）
  await pg.waitForFunction(() => +getComputedStyle(document.querySelector('#hudBar .sf-glow')).opacity > 0.9, null, { timeout: 10000 }).catch(() => {});
  const glow = await pg.evaluate(() => getComputedStyle(document.querySelector('#hudBar .sf-glow')).opacity);
  chk(+glow > 0.9, `夜晚路燈的光暈亮著（${glow}）`);
  // 我的照片：原圖貼上看板
  const ph = await pg.evaluate(async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#3a8'; g.fillRect(0, 0, 600, 800); const u = c.toDataURL('image/jpeg'); window.Street3D.photo(u); for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 250)); const bb = document.querySelector('#hudBar .sf-bill'); if (bb && bb.classList.contains('is-empty')) window.Street3D.photo(u);   /* 網站自己讀完照片（這裡沒有）會把看板收掉一次，機器慢時會晚到，再放一次 */
 if (i > 1 && bb && bb.getBoundingClientRect().height > 80 && bb.querySelector('img') && bb.querySelector('img').naturalWidth) break; } const b = document.querySelector('#hudBar .sf-bill'); const img = b.querySelector('img'); const r = b.getBoundingClientRect(); return { same: img.getAttribute('src') === u, shown: getComputedStyle(b).display !== 'none', h: r.height, nat: img.naturalWidth }; });
  chk(ph.same && ph.shown && ph.nat === 600 && ph.h > 80, `我的照片原圖（600 寬）貼在看板上，看板高 ${Math.round(ph.h)}px`);
  // 點燈：先換回白天的圖，再同一口氣點燈量亮度（名單頁重畫時會照達標與否把燈改回來，隔一段時間再量不準）
  await pg.evaluate(() => { window.__tod = 0; window.StreetFilm.refresh(); });
  await pg.waitForFunction(() => { const F = document.querySelector('#hudBar .sfilm'); return F.dataset.tod === 'day' && F.dataset.src.includes('day'); }, null, { timeout: 10000 });
  const ls = await pg.evaluate(() => { const f = document.querySelector('#hudBar .sfilm'); const g = f.querySelector('.sf-glow'); g.style.transition = 'none'; const op = (on) => { window.Street3D.lights(on); return getComputedStyle(g).opacity; }; const off = op(false); const on = op(true); g.style.transition = ''; return { lit: f.classList.contains('is-lit'), off, on, signs: f.querySelectorAll('.sf-signs, .sf-sign').length }; });
  const lg = ls.on;
  chk(ls.lit && +ls.off < 0.1 && +lg > 0.9 && ls.signs === 0, `點燈（白天也亮 ${lg}）、路邊沒有寫公司名的牌子（版本 736 拿掉）`);
  // 滑鼠視差
  await pg.mouse.move(1400, 300); await pg.waitForTimeout(1200);
  const px = await pg.evaluate(() => { const m = (k) => new DOMMatrix(getComputedStyle(document.querySelector(`#hudBar .sf-${k}`)).transform).m41; return { cam: m('cam'), w: document.querySelector('#hudBar .sfilm').getBoundingClientRect(), box: document.querySelector('#hudBar .sf-box').getBoundingClientRect() }; });
  chk(px.cam < -1 && px.box.left <= px.w.left + 1 && px.box.right >= px.w.right - 1, `滑鼠往右，整幅往左偏一點、兩邊不露底（${px.cam}）`);
  // 重畫三格（renderHud）後還是同一份、照片還在
  await pg.evaluate(() => window.switchTab('all')); await pg.waitForTimeout(300);
  const again = await pg.evaluate(() => ({ n: document.querySelectorAll('#hudBar .sfilm').length, inBar: !!document.querySelector('#hudBar > .sfilm') }));
  chk(again.n === 1 && again.inBar, '換頁重畫三格：三格後面的風景只有一份、還掛在三格後面（版本 687：最下面抽到大道時另有自己的一份）');
  // 車照著路面開：輪子落在算圖時投影出來的車道上
  const car = await pg.evaluate(async () => {
    const f = document.querySelector('#hudBar .sfilm'); for (let i = 0; i < 80 && !f.querySelector('.sf-lane.a.go'); i += 1) await new Promise((r) => setTimeout(r, 250));
    const c = f.querySelector('.sf-lane.a.go .sf-car'); if (!c) return null; const J = await (await fetch(`assets/img/real/cg/road-${f.dataset.fmt}.json`)).json(); const b = f.querySelector('.sf-box').getBoundingClientRect(); const r = c.getBoundingClientRect();
    return { wheel: (r.top + r.height * 0.9331 - b.top) / b.height, lane: J.lanes.near[0], w: r.width / b.width, want: 4.7 * J.lanes.near[1] / 0.914 };
  });
  chk(car && Math.abs(car.wheel - car.lane) < 0.01 && Math.abs(car.w - car.want) < 0.02, `車的輪子在路面上、大小跟路合得起來 ${JSON.stringify(car)}`);
  // 大道的看板立在對面人行道：車從前面過（疊在看板上面），車頂不高過看板的框，不擋照片（版本 707）
  const bd = await pg.evaluate(async () => {
    const f = document.querySelector('#hudBar .sfilm'); const z = (q) => +getComputedStyle(f.querySelector(q)).zIndex || 0; const out = { front: z('.sf-bill') <= z('.sf-lane.b') && !!(f.querySelector('.sf-bill').compareDocumentPosition(f.querySelector('.sf-road')) & 4), gap: {} };
    for (const k of ['m', 'd', 'w']) { const J = await (await fetch(`assets/img/real/cg/road-${k}.json`)).json(); const [, y0, , y1] = J.board; const photo = y0 + (y1 - y0) * 0.6556; const roof = Math.min(...['near', 'far'].map((l) => J.lanes[l][0] - 4.7 * J.lanes[l][1] / 0.914 * 0.329 * J.w / J.h * 0.9331)); out.gap[k] = +(roof - photo).toFixed(3); }
    return out;
  });
  chk(bd.front && Object.values(bd.gap).every((v) => v > -0.045), `看板在車後面、照片不被車擋到（寬螢幕的車頂最多擦到照片最下緣） ${JSON.stringify(bd)}`);
  // 海鷗、熱氣球、船、流星會經過；詳細頁打開時整幅停下來，關掉才繼續
  const life = await pg.evaluate(async () => {
    const f = document.querySelector('#hudBar .sfilm'); const live = () => document.getAnimations().filter((a) => a.effect && a.effect.target && f.contains(a.effect.target) && a.effect.target.closest('.sf-ev, .sf-lane')); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 100 && !f.querySelector('.sf-ev.go'); i += 1) await wait(250);
    const ev = f.querySelector('.sf-ev.go'); const run = live().filter((a) => a.playState === 'running').length; const root = document.documentElement;
    root.classList.add('is-still'); await wait(600); const still = live().filter((a) => a.playState === 'running').length; root.classList.remove('is-still'); await wait(600);
    return { ev: ev ? ev.className : '', run, still, back: live().filter((a) => a.playState === 'running').length };
  });
  chk(life.ev && life.run > 0 && life.still === 0 && life.back > 0, `會動的東西有經過、詳細頁打開時停下來、關掉繼續 ${JSON.stringify(life)}`);
  // 約到拜訪：放算好的短片，字照樣在上面；這台播不了影片就改開即時 3D
  const sh = await pg.evaluate(async () => { window.__shot = 0.3; const ok = window.Street3D.shot(); await new Promise((r) => setTimeout(r, 600)); const v = document.querySelector('#hudBar > video.sf-shot'); const cv = document.querySelector('#hudBar canvas.street3d.is-shot');
    return { ok, video: !!v, cv: !!cv, can: !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.4d401f"'), pe: v ? getComputedStyle(v).pointerEvents : 'none' }; });
  chk(sh.ok && (sh.can ? sh.video : sh.cv) && sh.pe === 'none', `約到拜訪：${sh.video ? '短片' : '即時 3D 畫布'}蓋上來、不擋點擊 ${JSON.stringify(sh)}`);
  await pg.evaluate(() => { delete window.__shot; });
  await pg.waitForFunction(() => !document.querySelector('#hudBar canvas.street3d.is-shot, #hudBar > video.sf-shot'), null, { timeout: 30000 }).then(() => chk(true, '播完淡出拿掉，回到原本的風景')).catch(() => chk(false, '播完沒有拿掉'));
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
    const wx = await p2.evaluate(async () => { const v = document.querySelector('.topbar > .sf-still-sky'); if (!v) return null; const g = (ps) => getComputedStyle(v, ps); const dry = { img: v.style.backgroundImage, rain: g('::after').opacity }; document.documentElement.dataset.weather = 'rain'; for (let i = 0; i < 40 && !(+g('::after').opacity > 0.7); i++) await new Promise((r) => setTimeout(r, 250)); const out = { size: getComputedStyle(v).backgroundSize, dry, wet: g('::after').opacity, img: v.style.backgroundImage, anim: g('::after').animationName }; delete document.documentElement.dataset.weather; return out; });
    chk(wx && wx.size === 'cover' && /cg\/sky-r-dusk\.webp/.test(wx.dry.img) && +wx.dry.rain === 0 && /cg\/sky-r-dusk-rain\.webp/.test(wx.img) && +wx.wet > 0.7 && wx.anim === 'sf-rain', `頁首是天空到地平線的天氣圖、下雨換成雨雲那張再加雨絲 ${JSON.stringify(wx)}`);
    await c2.close();
  }
  { // 版本 739：這台太慢、降三次後停下來的那一格不能再畫（以前會丟錯誤）。把每一格的時間假造成隔 100 毫秒
    const c3 = await br.newContext({ viewport: { width: 1200, height: 800 } });
    await c3.addInitScript(`window.__forceFilm=true;window.__forceMotion=true;window.__forceRitual=false;window.__tod=0.5;{ const raf=window.requestAnimationFrame.bind(window); let t=0; window.requestAnimationFrame=(f)=>raf(()=>f(t+=100)); }`);
    await c3.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const p3 = await c3.newPage(); const e3 = []; p3.on('pageerror', (e) => e3.push(e.message));
    await p3.goto(`http://localhost:${PORT}/index.html`); await p3.waitForSelector('#dropzone'); await p3.click('#importer .drawer-close');
    await p3.waitForSelector('#hudBar .sfilm.is-ready', { timeout: 15000 });
    const off = await p3.waitForFunction(() => !document.querySelector('#hudBar .sf-gl').classList.contains('is-on') && window.StreetFilm.detail.slow > 2, null, { timeout: 40000 }).then(() => true, () => false); await p3.waitForTimeout(300);
    chk(off && !e3.length, `太慢：風景自己停下來，沒有程式錯誤（停了 ${off}，${e3.slice(0, 2)}）`); await c3.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

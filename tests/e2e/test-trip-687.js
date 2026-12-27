// 版本 687（使用者 2026/12/26）：
//   1.「跳島我想要換別的主題…沒有讓我驚訝的感覺」→ 選「丙 神秘旅程」：一站一張風景、沒到的蓋問號、達標是煙火之夜；場數算法不動
//   2.「下面那個圖我希望他像3Ｄ大道一樣」「場景多一點，不要只是大道」→ 最下面七個場景都活起來（大道／公路掛分層大道，其他加會經過的東西）
//   3.「上面那個3Ｄ大道也是」→ 三格後面也換場景；看不到時要停
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9886;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  chk(fs.existsSync(path.join(ROOT, 'assets/img/real/trip-fw.webp')) && fs.statSync(path.join(ROOT, 'assets/img/real/trip-fw.webp')).size < 200 * 1024, '煙火圖在、不到 200KB');
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { window.__forceFilm = 1; window.__tod = 0.5; });
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const missing = []; pg.on('response', (r) => { if (/\/img\/real\//.test(r.url()) && r.status() !== 200) missing.push(r.url()); });
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close'); await pg.waitForTimeout(1200);

  // ── 本月旅程 ──
  const strip = (o) => pg.evaluate((x) => { const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:0;top:0;width:900px;z-index:99999'; h.id = 'tripHost'; document.querySelectorAll('#tripHost').forEach((e) => e.remove()); document.body.append(h); h.append(window.Effects.islands(x));
    const fs2 = [...h.querySelectorAll('.trip-f.isle')]; const now = h.querySelector('.trip-f.is-now');
    return { n: fs2.length, seen: fs2.filter((e) => e.classList.contains('is-seen')).length, q: fs2.filter((e) => e.classList.contains('is-q')).map((e) => e.textContent).join(''), done: h.querySelectorAll('.is-done').length, booked: h.querySelectorAll('.is-booked').length,
      now: now ? { i: now.dataset.i || '', w: now.offsetWidth, bg: now.style.backgroundImage, name: (now.querySelector('.trip-plate b') || {}).textContent, sub: (now.querySelector('.trip-plate small') || {}).textContent, me: !!now.querySelector('.isle-me img'), fw: now.querySelectorAll('.trip-fw i').length, veil: !!now.querySelector('.trip-veil'), start: now.classList.contains('is-start') } : null,
      thumbs: fs2.filter((e) => e.classList.contains('is-seen') && !e.classList.contains('is-now')).map((e) => e.style.backgroundImage), small: fs2[fs2.length - 2] ? fs2[fs2.length - 2].offsetWidth : 0, leak: fs2.filter((e) => e.classList.contains('is-q')).some((e) => e.style.backgroundImage) }; }, o);
  let t = await strip({ n: 0, done: 0, goal: 18, ym: '2026-12' });
  chk(t.n === 18 && t.seen === 0 && t.q === `${'?'.repeat(17)}★` && t.now && t.now.start && t.now.me && /第一場/.test(t.now.sub), `還沒約到：18 站都蓋著、達標那一站是金星（版本 694，不寫「終」）、吉祥物在出發那一格 ${JSON.stringify(t.now)}`);
  t = await strip({ n: 7, done: 5, goal: 18, ym: '2026-12', labels: ['12/01', '12/02', '12/03', '12/04', '12/05', '12/29', '12/30'] });
  chk(t.n === 18 && t.seen === 7 && t.done === 5 && t.booked === 2 && t.q === `${'?'.repeat(10)}★`, `約到 7 場（去過 5）：7 站揭曉、11 站蓋著 ${JSON.stringify({ seen: t.seen, done: t.done, booked: t.booked, q: t.q })}`);
  chk(t.now && t.now.i === '7' && /foot\/[a-z]+-(day|dusk|night)\.webp/.test(t.now.bg) && t.now.name && t.now.sub === '第 7 站・12/30' && t.now.me && t.now.w > t.small * 2.5 && !t.now.fw, `現在這一站是一大張風景、寫站名與日期、吉祥物站在裡面 ${JSON.stringify(t.now)}`);
  chk(t.thumbs.length === 6 && t.thumbs.every((b) => /real\/(card|foot)\//.test(b)) && !t.leak, '走過的是小張風景；還沒到的不放圖（看不出下一站是哪裡）');
  chk(!t.now.veil, '減少動態（自動化瀏覽器）時不放掀開的動畫，直接是揭曉後的樣子');
  {   // 會動的瀏覽器：比上一次多約到才有掀開問號那一下，放完就是揭曉的樣子
    const c2 = await br.newContext({ viewport: { width: 1280, height: 900 } });
    await c2.addInitScript(() => { window.__forceFilm = 1; window.__forceMotion = 1; window.__tod = 0.5; });
    await c2.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const p2 = await c2.newPage(); await p2.goto(`http://localhost:${PORT}/index.html`); await p2.waitForSelector('#dropzone'); await p2.click('#importer .drawer-close'); await p2.waitForTimeout(800);
    const v = await p2.evaluate(async () => { const mk = (n) => { const w = window.Effects.islands({ n, done: 0, goal: 18, ym: '2026-12' }); document.body.append(w); const r = { veil: !!w.querySelector('.is-now .trip-veil'), an: w.querySelector('.trip-veil') ? getComputedStyle(w.querySelector('.trip-veil')).animationName : '' }; return [r, w]; }; const [a, wa] = mk(5); wa.remove(); const [b, wb] = mk(6); await new Promise((r) => setTimeout(r, 1800)); const end = getComputedStyle(wb.querySelector('.trip-veil')).opacity; wb.remove(); const [c, wc] = mk(6); wc.remove(); return { a, b, end, c }; });
    chk(v.b.veil && v.b.an === 'trip-open' && v.end === '0' && !v.c.veil, `比上一次多約到一場：問號掀開（放完看不到），沒變就不重播 ${JSON.stringify(v)}`);
    await c2.close();
  }
  const again = await strip({ n: 7, done: 5, goal: 18, ym: '2026-12' });
  chk(!again.now.veil && again.now.bg === t.now.bg, '場數沒變再畫一次：不重播掀開，那一站還是同一個地方');
  const order = await pg.evaluate(() => { const f = (ym, g) => Array.from({ length: g }, (_, i) => window.__tripPlace(i + 1, g, ym).name); const a = f('2026-12', 18); const b = f('2027-01', 18); const c = f('2026-12', 18); return { same: a.join() === c.join(), diff: a.join() !== b.join(), uniq: new Set(a).size, end: a[17], endB: b[17], extra: window.__tripPlace(19, 18, '2026-12').name }; });
  chk(order.same && order.diff && order.uniq === 18 && order.end === '煙火之夜' && order.endB === '煙火之夜' && order.extra !== '煙火之夜', `同一個月每台裝置同一套、換月份換順序、18 站不重複、終點固定煙火之夜 ${JSON.stringify(order)}`);
  t = await strip({ n: 18, done: 18, goal: 18, ym: '2026-12' });
  chk(t.seen === 18 && t.q === '' && t.now.i === '18' && t.now.name === '煙火之夜' && /city-night/.test(t.now.bg) && t.now.fw === 2, `達標：最後一站是煙火之夜、疊兩層煙火 ${JSON.stringify(t.now)}`);
  const fwAnim = await pg.evaluate(() => { const i = document.querySelector('#tripHost .trip-fw i'); const cs = getComputedStyle(i); document.documentElement.classList.add('is-still'); const st = getComputedStyle(i).animationPlayState; document.documentElement.classList.remove('is-still'); return { name: cs.animationName, still: st }; });
  chk(fwAnim.name === 'trip-fw' && fwAnim.still === 'paused', `煙火只動 opacity、詳細頁打開時停住 ${JSON.stringify(fwAnim)}`);
  t = await strip({ n: 20, done: 20, goal: 18, ym: '2026-12' });
  chk(t.n === 20 && t.seen === 20 && t.now.i === '20', '超過目標：多的場次接著排');
  await pg.evaluate(() => document.querySelectorAll('#tripHost').forEach((e) => e.remove()));
  const cap = await pg.evaluate(() => { const c = document.querySelector('#visitGoalBar .isle-cap'); return c ? c.textContent : ''; });
  chk(/本月旅程/.test(cap) && !/跳島|島／/.test(cap), `本週拜訪那張卡寫的是本月旅程：${cap}`);
  // 手機：一排放不下，可以左右滑，捲到現在這一站
  await pg.setViewportSize({ width: 390, height: 760 }); await pg.waitForTimeout(200);
  const mob = await pg.evaluate(async () => { const h = document.createElement('div'); h.id = 'tripHost'; h.style.cssText = 'position:fixed;left:0;top:0;width:350px;z-index:99999'; document.body.append(h); const w = window.Effects.islands({ n: 9, done: 9, goal: 18, ym: '2026-12' }); h.append(w); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const now = w.querySelector('.is-now'); const r = now.getBoundingClientRect(); const out = { sw: w.scrollWidth, cw: w.clientWidth, left: Math.round(r.left), right: Math.round(r.right), body: document.documentElement.scrollWidth <= innerWidth }; h.remove(); return out; });
  chk(mob.sw > mob.cw && mob.left >= 0 && mob.right <= 360 && mob.body, `手機：可以左右滑、自動捲到現在這一站、不撐破版面 ${JSON.stringify(mob)}`);
  await pg.setViewportSize({ width: 1280, height: 900 }); await pg.waitForTimeout(200);

  // ── 最下面那張圖：七個場景都活起來 ──
  const foot = () => pg.evaluate(() => { const f = document.querySelector('.s3d-footer'); if (!f) return null; const film = f.querySelector(':scope > .sfilm'); const over = f.querySelector(':scope > .sf-over'); return { live: f.dataset.live, scene: f.dataset.scene, h: f.clientHeight, film: !!film, filmScene: film ? film.dataset.scene : '', lanes: film ? film.querySelectorAll('.sf-lane').length : 0, over: !!over && !over.hidden, ev: over ? over.querySelectorAll('.sf-ev').length : 0, still: !!f.querySelector(':scope > .sf-still'), pe: getComputedStyle(f).pointerEvents }; });
  for (const sc of ['road', 'drive']) {
    await pg.evaluate((k) => window.StreetFilm.foot(k), sc); await pg.waitForTimeout(150); const f = await foot();
    chk(f && f.live === 'film' && f.film && f.filmScene === sc && f.lanes === 2 && !f.over && f.still && f.h >= 150 && f.pe === 'none', `${sc}：最下面掛一份分層大道（兩線道、不擋點擊），原本那張墊在底下 ${JSON.stringify(f)}`);
  }
  for (const sc of ['sea', 'city', 'hills', 'isles', 'palms']) {
    await pg.evaluate((k) => window.StreetFilm.foot(k), sc); await pg.waitForTimeout(100); const f = await foot();
    chk(f && f.live === 'over' && !f.film && f.over && f.ev === 5 && f.still, `${sc}：原本那張當遠景，上面一層會經過的東西 ${JSON.stringify(f)}`);
  }
  chk((await pg.evaluate(() => document.querySelectorAll('.sfilm').length)) === 1 && (await pg.evaluate(() => !!document.querySelector('#hudBar > .sfilm'))), '三格後面那一份還在原位，沒有被搬到最下面');
  // 看不到、詳細頁打開：全部停住
  const off = await pg.evaluate(async () => { window.StreetFilm.foot('sea'); const f = document.querySelector('.s3d-footer'); window.scrollTo(0, 0); await new Promise((r) => setTimeout(r, 400)); const a = f.classList.contains('is-off'); f.scrollIntoView(); await new Promise((r) => setTimeout(r, 400)); const b = f.classList.contains('is-off'); const p = document.createElement('i'); p.className = 'sf-pic is-boat'; f.querySelector('.sf-still').append(p); const run = getComputedStyle(p).animationName; document.documentElement.classList.add('is-still'); const st = getComputedStyle(p).animationPlayState; document.documentElement.classList.remove('is-still'); p.remove(); window.scrollTo(0, 0); return { a, b, run, st }; });
  chk(off.a && !off.b && off.run === 'sf-sail' && off.st === 'paused', `捲到看不到就停、捲回來才動；詳細頁打開時帆船不漂 ${JSON.stringify(off)}`);
  // 看板沒照片：不立空看板
  await pg.evaluate(() => { window.StreetFilm.scenePhoto(''); window.StreetFilm.foot('road'); }); await pg.waitForTimeout(150);
  chk(await pg.evaluate(() => { const b = document.querySelector('.s3d-footer > .sfilm .sf-bill'); return !!b && getComputedStyle(b).display === 'none'; }), '沒放照片：最下面的大道不立空看板');
  await pg.setViewportSize({ width: 390, height: 760 }); await pg.waitForTimeout(250);
  await pg.evaluate(() => new Promise((r) => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; c.getContext('2d').fillRect(0, 0, 30, 40); c.toBlob((b) => { window.StreetFilm.scenePhoto(URL.createObjectURL(b)); r(); }); })); await pg.waitForTimeout(500);
  chk(await pg.evaluate(() => { const b = document.querySelector('.s3d-footer > .sfilm .sf-bill'); const hb = document.querySelector('#hudBar > .sfilm .sf-bill'); return !!b && getComputedStyle(b).display !== 'none' && (!hb || getComputedStyle(hb).display === 'none') && document.documentElement.scrollWidth <= innerWidth; }), '手機：最下面的看板有照片（三格那邊照舊不立，免得擋字）、不撐破版面');
  await pg.evaluate(() => window.StreetFilm.scenePhoto('')); await pg.setViewportSize({ width: 1280, height: 900 }); await pg.waitForTimeout(200);

  // ── 三格後面也換場景 ──
  const hud = () => pg.evaluate(() => { const r = document.querySelector('#hudBar > .sfilm'); if (!r) return null; const vis = (s) => { const e = r.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }; return { scene: r.dataset.scene, back: r.querySelector('.sf-back').style.backgroundImage, mid: vis('.sf-mid'), road: vis('.sf-road'), life: vis('.sf-life'), veil: getComputedStyle(r, '::after').backgroundImage.slice(0, 15), txt: !!document.querySelector('#hudBar .hud-txt') }; });
  let h = await hud();
  chk(h && h.scene === 'road' && /pano(2x)?\/dusk-(back|base)/.test(h.back) && h.mid && h.road && (await pg.evaluate(() => window.StreetFilm.hudScene)) === 'road', `自動化瀏覽器裡三格固定是大道（舊測試不受影響） ${JSON.stringify(h)}`);
  for (const sc of ['sea', 'city', 'hills', 'isles', 'palms']) {
    await pg.evaluate((k) => window.StreetFilm.hud(k), sc); await pg.waitForTimeout(80); h = await hud();
    chk(h.scene === sc && new RegExp(`foot(2x)?/${sc}(base)?-dusk\\.webp`).test(h.back) && !h.mid && !h.road && h.life && /linear-gradient/.test(h.veil) && h.txt, `三格換成 ${sc}：遠景換圖、馬路收起來、會經過的東西還在、下緣壓暗讓字清楚 ${JSON.stringify(h).slice(0, 170)}`);
  }
  // 換場景時正在開的車要收掉，換回大道會再發車
  const lane = await pg.evaluate(async () => { window.StreetFilm.hud('road'); const l = document.querySelector('#hudBar .sf-lane.a'); l.classList.add('go'); window.StreetFilm.hud('sea'); const stuck = l.classList.contains('go'); window.StreetFilm.hud('drive'); const r = document.querySelector('#hudBar > .sfilm'); return { stuck, drive: r.classList.contains('is-drive') && getComputedStyle(r.querySelector('.sf-road')).display !== 'none' }; });
  chk(!lane.stuck && lane.drive, `換到沒有馬路的場景：開到一半的車收掉不卡住；公路是另一個方向的大道 ${JSON.stringify(lane)}`);
  // 換分頁會輪流換（要它輪流時）
  const rot = await pg.evaluate(() => { window.__hudScenes = 1; const seen = []; for (const tab of ['cal', 'all', 'mix', 'all', 'news', 'all', 'cal', 'all']) { window.switchTab(tab); seen.push([window.StreetFilm.hudScene, document.querySelector('.s3d-footer').dataset.scene]); } delete window.__hudScenes; return seen; });
  chk(new Set(rot.map((x) => x[0])).size >= 5 && rot.every((x) => x[0] !== x[1]), `換分頁時三格的場景輪流換，而且不跟最下面同一張：${rot.map((x) => x.join('/')).join(' ')}`);
  await pg.waitForTimeout(400);
  chk(!missing.length, `圖都載得到：${missing.join('|')}`);
  chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

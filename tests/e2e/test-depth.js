// 版本 659：特效與換頁的分層（薄霧、光暈、微塵、門滑開）、跳島寫實海景、標題筆觸字、開工卡的寫實天空、載入影片播不了時放靜態圖
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9874;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 } });
  await ctx.addInitScript('window.__forceRitual=false; window.__forceDepth=true; window.__forceFilm=true; window.__tod=0.5;');
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async () => { await window.Store.saveRecords([{ id: 'd1', source: 'A.csv', company: '測試分層有限公司', aliases: [], taxId: '30000001', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], notesRaw: '', timeline: [], outcome: 'new', nextDate: '', updatedAt: 1 }]); localStorage.setItem('registry-auto', '0'); localStorage.setItem('daily-feed-auto', '0'); });
  await pg.reload(); await pg.waitForSelector('.isle-map', { timeout: 15000 }); await pg.waitForTimeout(600);
  // 分層
  const d = await pg.evaluate(() => { const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px'; document.body.append(h); const a = window.Depth.layer(h, 'gold'); const again = window.Depth.layer(h, 'gold'); const r = { ok: !!a, once: again === null, layers: h.querySelectorAll('.dp-l').length, fog: h.querySelectorAll('.dp-fog').length, bloom: h.querySelectorAll('.dp-bloom').length, dust: h.querySelectorAll('.dp-near b').length, pe: getComputedStyle(a).pointerEvents, anim: getComputedStyle(h.querySelector('.dp-near b')).animationName }; h.remove(); return r; });
  chk(d.ok && d.once && d.layers === 3 && d.fog === 2 && d.bloom === 1 && d.dust === 14 && d.pe === 'none' && d.anim === 'dp-dust', `特效分層：遠霧、中光暈、近微塵各一層、不擋點擊 ${JSON.stringify(d)}`);
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/cinema.js'), 'utf8');
  chk((src.match(/Depth\.layer\(/g) || []).length === 3, '字卡、頁首煙火、開工收工三種特效都疊上分層');
  // 換頁：門滑開
  const door = await pg.evaluate(async () => { const first = window.Depth.door(); const second = window.Depth.door(); const el = document.querySelector('.dp-door'); const r = { first, second, leaves: el ? el.querySelectorAll('.dp-leaf').length : 0, push: document.documentElement.classList.contains('dp-push'), bg: el ? getComputedStyle(el.querySelector('.dp-leaf')).backgroundImage.slice(0, 30) : '' }; await new Promise((x) => setTimeout(x, 1000)); r.gone = !document.querySelector('.dp-door') && !document.documentElement.classList.contains('dp-push'); return r; });
  chk(door.first === false && door.second === true && door.leaves === 2 && door.push && door.gone, `換頁：剛開那次不放，之後兩扇門滑開、內容往前推，不到一秒收掉 ${JSON.stringify(door)}`);
  chk(/Depth\.door\(\)/.test(fs.readFileSync(path.join(ROOT, 'assets/js/effects.js'), 'utf8')), '換分頁時會叫門滑開');
  // 版本 687：跳島換成本月旅程（寫實風景一站一張）
  const isle = await pg.evaluate(() => { const r = document.querySelector('.trip-row'); if (!r) return null; const fs2 = [...r.querySelectorAll('.trip-f.isle')]; const seen = fs2.filter((x) => x.classList.contains('is-seen')); return { n: fs2.length, seen: seen.length, img: seen[0] ? seen[0].style.backgroundImage : '', h: r.clientHeight, old: !!document.querySelector('.isle-row-art') }; });
  chk(isle && isle.n === 18 && isle.h >= 100 && !isle.old && (!isle.seen || /real\/card\/[a-z]+-(day|dusk|night)\.webp/.test(isle.img)), `本月旅程：18 站一排、走過的是寫實風景圖 ${JSON.stringify(isle).slice(0, 200)}`);
  for (const f of ['balloon', 'boat', 'car', 'isle', 'palm', 'city', 'hills'].flatMap((k) => ['day', 'dusk', 'night'].map((t) => `card/${k}-${t}`))) if (!fs.existsSync(path.join(ROOT, 'assets/img/real', `${f}.webp`))) chk(false, `少了圖檔：${f}.webp`);
  // 標題筆觸字、開工卡的天空
  const css = await pg.evaluate(() => { const h = document.createElement('b'); h.className = 'section-title'; document.body.append(h); const ff = getComputedStyle(h).fontFamily; h.remove(); const h2 = document.createElement('h2'); document.body.append(h2); const ff2 = getComputedStyle(h2).fontFamily; h2.remove(); const s = document.createElement('div'); s.className = 'rt-sky'; document.body.append(s); const bg = getComputedStyle(s).backgroundImage; const sun = document.createElement('i'); sun.className = 'rt-sun'; s.append(sun); const bw = getComputedStyle(sun).borderTopWidth; s.remove(); const b = document.querySelector('.brand h1'); const c = document.querySelector('.card-name, .card h3'); return { ff, ff2, bg, bw, h1: getComputedStyle(b).fontFamily }; });
  chk(/LXGW WenKai TC/.test(css.ff) && /Noto/.test(css.ff), `區塊標題用筆觸楷體、載不到有原本的字墊著：${css.ff.slice(0, 60)}`);
  chk(!/LXGW/.test(css.ff2), `版本 661：會放公司名、人名的標題（h2）不用筆觸字，免得罕用字缺字掉成另一種字：${css.ff2.slice(0, 50)}`);
  chk(/cg\/[a-z]+-day-[dw]\.webp/.test(css.bg) && css.bw === '0px', '開工卡上面是寫實的海上天空、太陽沒有粗框');
  // 載入影片播不了 → 放同一段的靜態圖，不退回卡通藏寶圖
  const hs = fs.readFileSync(path.join(ROOT, 'assets/js/hud-art.js'), 'utf8');
  chk(/im\.src = file\(DRIVE, .webp.\)/.test(hs) && /v\.replaceWith\(im\)/.test(hs), '載入影片播不了時換成靜態的寫實圖');
  // 版本 659：超跑與小劇情開回大道；大相框拿掉、照片從頁首那格進去
  const go = await pg.evaluate(async () => { document.documentElement.classList.remove('no-motion');   /* 自動化瀏覽器預設不動，看車的時候打開 */ for (let i = 0; i < 60; i++) { if (document.querySelector('.sf-lane.go')) return true; await new Promise((x) => setTimeout(x, 250)); } return false; });
  const road = await pg.evaluate(() => { const r = document.querySelector('.sfilm'); if (!r) return null; const car = r.querySelector('.sf-lane.go .sf-car') || r.querySelector('.sf-lane.a .sf-car'); return { lanes: r.querySelectorAll('.sf-lane').length, ev: [...r.querySelectorAll('.sf-ev')].map((e) => e.className.replace('sf-ev ', '').split(' ')[0]).join(','), bg: getComputedStyle(car).backgroundImage, cw: car.style.width, pe: getComputedStyle(r).pointerEvents }; });
  chk(road && road.lanes === 2 && road.ev === 'boat,gulls,balloon,shoot,whale,dolphin' && /cg\/o-(super|sedan)-[a-z]+-dusk-side\.webp/.test(road.bg) && parseFloat(road.cw) > 40 && road.pe === 'none', `大道有兩線道的超跑與帆船、海鷗、熱氣球、流星 ${JSON.stringify(road)}`);
  chk(go, '開頁十幾秒內就有車開過去');
  for (const f of ['o-super-red-day-side', 'o-super-red-day-away', 'o-super-red-day-come', 'o-boat-dusk', 'o-gulls-dusk', 'o-balloon-night']) chk(fs.existsSync(path.join(ROOT, 'assets/img/real/cg', `${f}.webp`)), `圖檔在：cg/${f}.webp`);
  const ph = await pg.evaluate(async () => { const r = { frame: !!document.querySelector('#photoFrame'), mark: !!document.querySelector('.topbar .brand-mark') }; document.querySelector('#mascot').click(); await new Promise((x) => setTimeout(x, 300)); const b = document.querySelector('#editorBody .mascot-photos'); r.btn = !!b; if (b) b.click(); await new Promise((x) => setTimeout(x, 300)); r.editor = !document.querySelector('#editor').hidden && !!document.querySelector('#editorBody .pf-add'); return r; });
  chk(!ph.frame && !ph.mark && ph.btn && ph.editor, `名單頁沒有大相框、左上角那格拿掉了（版本 688）；點吉祥物進去就能加照片 ${JSON.stringify(ph)}`);
  for (const f of ['day', 'dusk', 'night'].flatMap((t) => [`sky-${t}`, `sky-${t}-cloud`, `sky-${t}-rain`]).concat('rain')) chk(fs.existsSync(path.join(ROOT, 'assets/img/real/cg', `${f}.webp`)), `圖檔在：cg/${f}.webp`);
  const wx = await pg.evaluate(async () => { const v = document.querySelector('.sf-still-sky'); if (!v) return null; const r = {}; for (const w of ['cloud', 'rain']) { document.documentElement.dataset.weather = w; await new Promise((x) => setTimeout(x, 60)); r[w] = getComputedStyle(v).backgroundImage; } r.streak = getComputedStyle(v, '::after').backgroundImage; delete document.documentElement.dataset.weather; return r; });
  chk(wx && /sky-r-dusk-cloud\.webp/.test(wx.cloud) && /sky-r-dusk-rain\.webp/.test(wx.rain) && /cg\/rain\.webp/.test(wx.streak), `頁首多雲、下雨換成算好的那張天空，下雨再加雨絲（黃昏那組） ${JSON.stringify(wx).slice(0, 160)}`);
  // 版本 661：貼紙換成小風景、浪與傘換圖、分頁列釘在頁首下緣
  const v661 = await pg.evaluate(() => { const st = getComputedStyle(document.documentElement); const c2 = decodeURIComponent(st.getPropertyValue('--art-card2')); const tb = document.querySelector('.topbar').getBoundingClientRect().height; return { sunImg: /<image /.test(c2) && !/snG|RAYS/.test(c2), tbh: st.getPropertyValue('--tb-h').trim(), tb: Math.round(tb), tabsTop: getComputedStyle(document.querySelector('.tabs')).top }; });
  chk(v661.sunImg && v661.tbh === `${v661.tb}px` && Math.abs(parseFloat(v661.tabsTop) - (v661.tb - 1)) <= 1, `卡片角落的太陽是寫實小圖、分頁列釘在頁首實際下緣 ${JSON.stringify(v661)}`);
  chk(fs.existsSync(path.join(ROOT, 'assets/img/real/cg/tide.webp')), '圖檔在：cg/tide.webp');
  chk(!errs.length, `沒有錯誤 ${errs.join(' | ')}`);
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

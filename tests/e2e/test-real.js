// 版本 635：劇場版動畫質感（film-art.js、film.css）；版本 636 改成寫實畫法（real-art.js、real-data.js、real.css）＋超跑
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9851;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript('window.__forceMotion=true');   // 自動化瀏覽器預設不動（hud-art.js AUTO），這裡要看圖裡的動態
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async () => {
    const mk = (i) => ({ id: String(i), source: 'A.csv', company: `甲山精密${i}有限公司`, aliases: [], taxId: `300000${10 + i}`, grade: '', founded: '2018', capital: '1,500', phoneRaw: `02-2222-33${10 + i}`, phones: [{ digits: `02222233${10 + i}`, ext: '', note: '' }], owner: '', keyman: '', industry: '', address: '新北市新莊區中正路1號', city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
    await window.Store.saveRecords([mk(1), mk(2)]);
    for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0');
  });
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);

  const s = await pg.evaluate(async () => {
    const cs = getComputedStyle(document.documentElement); const dec = (k) => decodeURIComponent(cs.getPropertyValue(`--art-${k}`));
    const hud = document.querySelector('#hudBar .hud-art svg');
    const imgs = Array.from(document.querySelectorAll('#hudBar .hud-art image'));
    const loaded = await Promise.all(imgs.map((im) => new Promise((r) => { const x = new Image(); x.onload = () => r(x.naturalWidth > 0); x.onerror = () => r(false); x.src = im.getAttribute('href'); })));
    return {
      real: !!(window.Film && window.Film.real && window.RealData), sheet: Array.from(document.styleSheets).some((x) => /real\.css/.test(x.href || '')),
      hudImgs: imgs.length, hudLoaded: loaded.every(Boolean), sway: document.querySelectorAll('#hudBar .hud-art .fx-sway image').length, car: !!document.querySelector('#hudBar .hud-art .fx-car image'),
      filter: !!document.querySelector('#hudBar .hud-art filter, #hudBar .hud-art [filter]'), noStyle: !!hud && !hud.querySelector('style'),
      noInk: !/stroke="#2b1457"/.test(dec('tabs')) && /linearGradient|<image /.test(dec('tabs')),   // 版本 661：分頁列的貼紙全換成寫實小風景（圖），沒有向量太陽了
      footer: /class="a-sail"/.test(dec('footer')) && /<image/.test(dec('footer')) && /@keyframes/.test(dec('footer')),
      top: /a-fly/.test(dec('top')) && /<image/.test(dec('top')) && /@keyframes/.test(dec('top')),
      sticker: /data:image\/webp/.test(decodeURIComponent(window.HudArt.sticker('pop'))), day: /class="a-|<image/.test(dec('day')),
      mini: /<image/.test(dec('mini')), roadCar: !!document.querySelector('.road-car image') || !document.querySelector('.road-car'),
    };
  });
  chk(s.real && s.sheet, `寫實畫法的圖與樣式有載到：${JSON.stringify([s.real, s.sheet])}`);
  chk(s.hudImgs >= 10 && s.hudLoaded && s.sway >= 3 && s.car && !s.filter && s.noStyle, `三格是預先畫好的圖（會動的棕櫚、超跑各自一張、都載得到），沒有濾鏡、沒有全域 <style>：${JSON.stringify(s)}`);
  chk(s.noInk && s.footer && s.top && s.sticker && s.mini && s.roadCar, `小圖拿掉深紫粗線改受光漸層、頁首頁尾貼紙小車換成寫實圖，圖裡的動態還在：${JSON.stringify(s)}`);

  // 換畫法不經過量版面（getTotalLength）而且夠快、同一張只換一次
  const p = await pg.evaluate(() => {
    let measured = 0; const o = SVGGeometryElement.prototype.getTotalLength; SVGGeometryElement.prototype.getTotalLength = function () { measured += 1; return o.call(this); };
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>.a{animation:x 1s}</style><g stroke="#2b1457" stroke-width="3"><circle cx="32" cy="32" r="14" fill="#ffd978"/><path d="M10,50 q10,-8 20,0 t20,0" fill="none"/><rect x="4" y="40" width="20" height="10" fill="#ff5c98"/></g></svg>';
    const t = performance.now(); let out = ''; for (let i = 0; i < 20; i += 1) out = window.Film.ink(svg.replace('64 64', `64 ${64 + i}`)); const ms = performance.now() - t;
    SVGGeometryElement.prototype.getTotalLength = o;
    return { measured, ms, grad: /fill="url\(#r[0-9a-z]+g/.test(out), thin: !/stroke="#2b1457"/.test(out), style: out.includes('<style>.a{animation:x 1s}</style>'), same: window.Film.ink(svg) === window.Film.ink(svg) };
  });
  chk(p.measured === 0 && p.ms < 300 && p.grad && p.thin && p.style && p.same, `寫實上色：受光漸層、沒有粗輪廓、動態原樣保留、二十張不到 0.3 秒、同一張只換一次：${JSON.stringify(p)}`);

  // 大特效有電影層（自動化瀏覽器預設不放動態，這裡打開）
  const f = await pg.evaluate(() => { window.__forceMotion = true; const d = window.Cinema.card({ tone: 'gold', kicker: '約到拜訪', title: '約到了！', sub: '甲山精密1', ms: 3000 }); const minor = window.Cinema.frame({ tone: 'sea', minor: true, bars: false, ms: 2000 });
    return { big: !!(d && d.querySelector('.cine-film .is-real .fll path') && d.querySelectorAll('.cine-film .flr').length === 3 && d.querySelector('.cine-film .flk circle') && !d.querySelector('.cine-film [fill="#2b1457"]')), minorSkip: minor === null }; });
  chk(f.big && f.minorSkip, `約到拜訪的字卡有柔光束、三道鏡頭光條、散景光斑（沒有墨線）；次要的不搶：${JSON.stringify(f)}`);
  const m = await pg.evaluate(async () => { await new Promise((r) => setTimeout(r, 3200)); const d = window.Cinema.frame({ tone: 'sea', minor: true, bars: false, ms: 1500 }); return !!(d && d.querySelector('.cine-film .is-minor .flk') && !d.querySelector('.cine-film .fll')); });
  chk(m, '次要的（被拒絕的海浪）只飄散景光斑，不放光束');
  chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過');
  process.exit(fail ? 1 : 0);
})();

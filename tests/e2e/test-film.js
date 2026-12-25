// 版本 635：畫風改成劇場版動畫質感（film-art.js、film.css）
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9847;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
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

  const s = await pg.evaluate(() => {
    const cs = getComputedStyle(document.documentElement); const dec = (k) => decodeURIComponent(cs.getPropertyValue(`--art-${k}`));
    const hud = document.querySelector('#hudBar .hud-art svg');
    return {
      film: !!window.Film, sheet: Array.from(document.styleSheets).some((x) => /film\.css/.test(x.href || '')),
      hudLayers: document.querySelectorAll('#hudBar .hud-art .fm-near, #hudBar .hud-art .fm-mid').length,
      rays: document.querySelectorAll('#hudBar .hud-art .fm-ray').length, ghost: document.querySelectorAll('#hudBar .hud-art .fm-ghost').length,
      filter: !!document.querySelector('#hudBar .hud-art filter, #hudBar .hud-art [filter]'), noStyle: !!hud && !hud.querySelector('style'),
      inked: /clip-path="url\(#k/.test(dec('footer')) && /stroke="none"/.test(dec('footer')), anim: /@keyframes/.test(dec('footer')) && /class="a-sail"/.test(dec('footer')),
      top: /a-fly/.test(dec('top')) && /@keyframes/.test(dec('top')),
      sticker: /clip-path/.test(decodeURIComponent(window.HudArt.sticker('pop'))),
    };
  });
  chk(s.film && s.sheet, `film-art.js 與 film.css 有載到：${JSON.stringify([s.film, s.sheet])}`);
  chk(s.hudLayers >= 6 && s.rays >= 9 && s.ghost >= 1 && !s.filter && s.noStyle, `三格是新畫法（前中景、光束、車子殘像），沒有濾鏡、沒有全域 <style>：${JSON.stringify(s)}`);
  chk(s.inked && s.anim && s.top && s.sticker, `背景圖與貼紙換成墨線＋陰影，圖裡的動態還在：${JSON.stringify(s)}`);

  // 換畫法不經過量版面（getTotalLength）而且夠快
  const p = await pg.evaluate(() => {
    let measured = 0; const o = SVGGeometryElement.prototype.getTotalLength; SVGGeometryElement.prototype.getTotalLength = function () { measured += 1; return o.call(this); };
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#2b1457" stroke-width="3"><circle cx="32" cy="32" r="14" fill="#ffd978"/><path d="M10,50 q10,-8 20,0 t20,0 M8,8 l6,6" fill="none"/><rect x="4" y="40" width="20" height="10" rx="3" fill="#ff5c98"/><path d="M40,10 a8,8 0 1 1 10,10Z" fill="#22bdb6"/></g></svg>';
    const t = performance.now(); let out = ''; for (let i = 0; i < 20; i += 1) out = window.Film.ink(svg.replace('64 64', `64 ${64 + i}`)); const ms = performance.now() - t;
    SVGGeometryElement.prototype.getTotalLength = o;
    return { measured, ms, paths: (out.match(/<path/g) || []).length, same: window.Film.ink(svg) === window.Film.ink(svg) };
  });
  chk(p.measured === 0 && p.ms < 400 && p.paths >= 4 && p.same, `換畫法自己算折線、二十張不到 0.4 秒、同一張只換一次：${JSON.stringify(p)}`);

  // 大特效有電影層（自動化瀏覽器預設不放動態，這裡打開）
  const f = await pg.evaluate(() => { window.__forceMotion = true; const d = window.Cinema.card({ tone: 'gold', kicker: '約到拜訪', title: '約到了！', sub: '甲山精密1', ms: 3000 }); const minor = window.Cinema.frame({ tone: 'sea', minor: true, bars: false, ms: 2000 });
    return { big: !!(d && d.querySelector('.cine-film .fll path') && d.querySelectorAll('.cine-film .flr').length === 3 && d.querySelector('.cine-film .flk')), minorSkip: minor === null }; });
  chk(f.big && f.minorSkip, `約到拜訪的字卡有集中線、三道光帶（殘影）、霞雲；次要的不搶：${JSON.stringify(f)}`);
  const m = await pg.evaluate(async () => { await new Promise((r) => setTimeout(r, 3200)); const d = window.Cinema.frame({ tone: 'sea', minor: true, bars: false, ms: 1500 }); return !!(d && d.querySelector('.cine-film .is-minor .flk') && !d.querySelector('.cine-film .fll')); });
  chk(m, '次要的（被拒絕的海浪）只飄霞雲，不放集中線');
  chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過');
  process.exit(fail ? 1 : 0);
})();

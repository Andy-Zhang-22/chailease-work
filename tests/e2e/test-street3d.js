// 版本 637：三格後面的即時 3D 大道（assets/js/street3d.js）——自動化瀏覽器預設不開、開了掛在三格裡、打一通亮一扇窗、約到拜訪一鏡到底、詳細頁打開停畫
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9861;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const seed = async (pg) => {
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async () => {
    const mk = (i) => ({ id: String(i), source: 'A.csv', company: `甲山精密${i}有限公司`, aliases: [], taxId: `300000${10 + i}`, grade: '', founded: '2018', capital: '1,500', phoneRaw: `02-2222-33${10 + i}`, phones: [{ digits: `02222233${10 + i}`, ext: '', note: '' }], owner: '', keyman: '', industry: '', address: '新北市新莊區中正路1號', city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
    await window.Store.saveRecords([mk(1), mk(2)]);
    for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0');
  });
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
};
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // 一、自動化瀏覽器（後台、CI）預設不開：三格照舊是寫實圖
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await seed(pg);
    const s = await pg.evaluate(() => ({ api: !!window.Street3D, on: window.Street3D && window.Street3D.on, cv: !!document.querySelector('#hudBar canvas.street3d'), cls: document.documentElement.classList.contains('has-3d'), art: document.querySelectorAll('#hudBar .hud-art image').length }));
    chk(s.api && !s.on && !s.cv && !s.cls && s.art >= 10 && !errs.length, `自動化瀏覽器不開 3D，三格照舊是圖：${JSON.stringify(s)} ${errs.join('|')}`);
    await ctx.close();
  }
  // 二、開起來（__force3d）：掛在三格裡、重畫三格還是同一張畫布、打一通亮一扇窗、約到拜訪一鏡到底、詳細頁打開停畫
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.addInitScript('window.__force3d=true;window.__forceRitual=false');
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await seed(pg);
    const gl = await pg.evaluate(() => { const c = document.createElement('canvas'); return !!c.getContext('webgl'); });
    if (!gl) {
      const s = await pg.evaluate(() => ({ on: window.Street3D.on, cls: document.documentElement.classList.contains('has-3d'), art: document.querySelectorAll('#hudBar .hud-art image').length }));
      chk(!s.on && !s.cls && s.art >= 10 && !errs.length, `這台沒有 WebGL → 不開 3D，三格退回圖：${JSON.stringify(s)}`);
    } else {
      const a = await pg.evaluate(() => {
        const cv = document.querySelector('#hudBar canvas.street3d'); const r = cv && cv.getBoundingClientRect(); const hb = document.querySelector('#hudBar').getBoundingClientRect();
        return { on: window.Street3D.on, cv: !!cv, first: cv && cv.parentNode.firstElementChild === cv, cls: document.documentElement.classList.contains('has-3d'), fixed: cv && getComputedStyle(cv).position, pe: cv && getComputedStyle(cv).pointerEvents,
          inBar: !!r && Math.abs(r.top - hb.top) < 2 && Math.abs(r.height - hb.height) < 2, w: cv && cv.width, cells: document.querySelectorAll('#hudBar .hud-cell').length, artHidden: getComputedStyle(document.querySelector('#hudBar .hud-art')).display === 'none' };
      });
      chk(a.on && a.cv && a.first && a.cls && a.fixed === 'absolute' && a.pe === 'none' && a.inBar && a.w > 0 && a.cells === 3 && a.artHidden, `3D 掛在三格那一塊後面（不是固定在整頁背後、不擋點擊），三格的字還在：${JSON.stringify(a)}`);
      const scale = await pg.evaluate(() => { const cv = document.querySelector('#hudBar canvas.street3d'); return { k: cv.width / cv.getBoundingClientRect().width, px: cv.width * cv.height }; });
      chk(scale.k <= 2.01 && scale.px <= 400000, `解析度最多 2 倍、總共不超過 40 萬點（版本 639）：${JSON.stringify(scale)}`);
      const b = await pg.evaluate(async () => {
        const cv = document.querySelector('#hudBar canvas.street3d');
        window.renderAll ? window.renderAll() : document.dispatchEvent(new Event('visibilitychange'));
        window.Street3D.stats({ calls: 7 });
        const lit = window.Street3D.lit; const same = document.querySelector('#hudBar canvas.street3d') === cv;
        const shot = window.Street3D.shot(); const shooting = window.Street3D.shooting;
        return { lit, same, shot, shooting };
      });
      chk(b.lit === 7 && b.same && b.shot && b.shooting, `打 7 通亮 7 扇窗、重畫三格還是同一張畫布、約到拜訪開始一鏡到底：${JSON.stringify(b)}`);
      // 約到拜訪的特效流程會叫 shot（effects.js）
      const src = fs.readFileSync(path.join(ROOT, 'assets/js/effects.js'), 'utf8');
      chk(/Street3D\.shot\(\)/.test(src), '約到拜訪時特效會叫 3D 一鏡到底');
      // 詳細頁打開：html.is-still → 不畫（看 requestAnimationFrame 有沒有在跑）
      const c = await pg.evaluate(async () => {
        document.documentElement.classList.add('is-still');
        let n = 0; const raf = window.requestAnimationFrame; const cv = document.querySelector('#hudBar canvas.street3d');
        const g = cv.getContext('webgl'); const orig = g.drawArrays.bind(g); g.drawArrays = (...x) => { n += 1; return orig(...x); };
        // 開頁時還有幾格補畫（照片、招牌貼圖載好時各補一格）在排隊，機器忙時會晚到；等到連續 600 毫秒都沒畫（最多 8 秒）才算停了
        let last = -1; for (let i = 0; i < 40 && last !== n; i++) { last = n; await new Promise((r) => setTimeout(r, 600)); }
        const base = n; await new Promise((r) => setTimeout(r, 600)); const still = n - base;
        document.documentElement.classList.remove('is-still');
        await new Promise((r) => setTimeout(r, 600)); const moving = n - still;
        g.drawArrays = orig; return { still, moving, raf: !!raf };
      });
      // 迴圈要停；重畫三格、照片貼圖載好時各自補畫的那一格不算（雲端機器上 600 毫秒內會碰到一兩格），所以看「比關掉後少很多」
      chk(c.still * 4 <= c.moving && c.moving > 0, `詳細頁打開時迴圈停畫、關掉才接著畫：${JSON.stringify(c)}`);
      chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
    }
    await ctx.close();
  }
  await br.close(); srv.close();
  if (fail) { console.log(`${fail} 項沒過`); process.exit(1); }
  console.log('全部通過');
})().catch((e) => { console.error(e); srv.close(); process.exit(1); });

// 每月獎盃的展示櫃：十二格從 12 月起算、三種獎盃照場數、點了拿出來能轉、關得掉、圖都在、窄螢幕不溢出
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '../..'); const PORT = 9717;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { rs.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(e ? '' : b); }); }).listen(PORT);
let bad = 0; const chk = (ok, m) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) bad += 1; };
(async () => {
  const br = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  for (const vp of [{ width: 320, height: 640 }, { width: 1920, height: 1006 }]) {
    const ctx = await br.newContext({ viewport: vp }); await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); const miss = []; pg.on('response', (r) => { if (/trophy\//.test(r.url()) && r.status() !== 200) miss.push(r.url()); });
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#stickerChip', { state: 'attached' });
    await pg.evaluate(() => {
      const imp = document.querySelector('#importer'); if (imp) imp.hidden = true;
      const visits = []; const add = (m, n) => { for (let i = 0; i < n; i += 1) visits.push({ date: `${m}-05` }); }; add('2026-11', 8); add('2026-12', 12); add('2027-01', 18); add('2027-02', 11); add('2027-03', 12);
      window.Rituals.tick({ today: '2027-03-20', calls: { '2026-11-03': 9, '2026-12-03': 5, '2027-02-01': 7 }, visits, goalMonth: 18, goalWeek: 5, ready: false, wFrom: '2027-03-15', wTo: '2027-03-21' });
      document.querySelector('#stickerChip').click();
    });
    await pg.waitForSelector('.tp-case');
    const read = () => pg.evaluate(() => ({ year: document.querySelector('.tp-title').textContent, all: [...document.querySelectorAll('.tp-slot')].map((x) => x.querySelector('.tp-tag').textContent).join(' '), got: [...document.querySelectorAll('button.tp-slot')].map((x) => x.className.replace(/tp-slot |is-/g, '')).join(',') }));
    const a = await read();
    chk(a.year === '2026/12～2027/11' && a.all === '12月 1月 2月 3月 4月 5月 6月 7月 8月 9月 10月 11月', `${vp.width}：十二格從 12 月到隔年 11 月：${JSON.stringify(a)}`);
    chk(a.got === 'silver,gold,sea,silver live', `${vp.width}：達標金、三分之二銀、其他銅，這個月半透明：${a.got}`);
    await pg.click('.tp-year >> nth=0'); const b = await read(); chk(b.year === '2025/12～2026/11' && b.got === 'sea', `${vp.width}：可以看上一年度：${JSON.stringify(b)}`);
    await pg.click('.tp-year >> nth=1');
    const over = await pg.evaluate(() => { const box = document.querySelector('#editorBody').parentElement.getBoundingClientRect(); return [...document.querySelectorAll('.tp-head > *, .tp-case, .tp-slot')].filter((e) => getComputedStyle(e).visibility !== 'hidden').filter((e) => { const r = e.getBoundingClientRect(); return r.right > box.right + 1 || r.left < box.left - 1; }).map((e) => `${e.className} ${Math.round(e.getBoundingClientRect().left)}~${Math.round(e.getBoundingClientRect().right)}／${Math.round(box.left)}~${Math.round(box.right)}`); });
    chk(!over.length, `${vp.width}：展示櫃沒有超出視窗：${over}`);
    await pg.click('button.tp-slot >> nth=1'); await pg.waitForSelector('.tp-turn.is-on', { timeout: 15000 });
    const look = () => pg.evaluate(() => { const p = document.querySelector('.tp-plate'); const c = document.querySelector('.tp-cv'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 401) s = (s * 31 + d[i]) % 1e9; return { t: p.textContent, tf: p.style.transform, s }; });
    const p0 = await look(); await pg.focus('.tp-turn'); for (let i = 0; i < 4; i += 1) await pg.keyboard.press('ArrowRight'); const p1 = await look();
    chk(p0.t === '一月達標' && p0.s !== p1.s && p0.tf !== p1.tf && /matrix3d/.test(p1.tf), `${vp.width}：可以轉，牌子上的月份跟著轉：${p0.t}`);
    chk(/拜訪 18 場（目標 18 場）/.test(await pg.textContent('.tp-cap')), `${vp.width}：寫出場數與通數`);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); chk(!(await pg.locator('.tp-show').count()) && await pg.locator('.tp-case').isVisible(), `${vp.width}：按 Esc 放回櫃子，貼紙簿還開著`);
    await pg.click('button.tp-slot >> nth=3'); chk(/再 6 場換金盃/.test(await pg.textContent('.tp-cap')), `${vp.width}：進行中的寫還差幾場`); await pg.click('.tp-x'); await pg.waitForTimeout(400);
    chk(!errs.length && !miss.length, `${vp.width}：沒有錯誤、圖都在：${errs.concat(miss).join('；')}`);
    await ctx.close();
  }
  const s = fs.readdirSync(path.join(ROOT, 'assets/img/real/cg/trophy')); chk(['gold', 'silver', 'bronze'].every((k) => s.includes(`${k}.webp`) && s.includes(`${k}-turn.webp`)), `三種獎盃都有轉圈圖：${s}`);
  await br.close(); srv.close(); console.log(bad ? `失敗 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
})();

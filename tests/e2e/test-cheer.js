// 版本 647：開網站的天氣字卡多一句隨機的鼓勵話，最近出現過的不重複
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9866;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript(() => { window.__forceMotion = true; window.__weather = 'clear'; window.__temp = 21; });
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone');
  const info = await pg.evaluate(() => { const L = window.Cheer.lines(); return { n: L.length, uniq: new Set(L).size, simp: L.filter((s) => /[这们说时会还对没发样]/.test(s)).length }; });
  chk(info.n >= 100 && info.uniq === info.n, `至少 100 句、沒有重複：${JSON.stringify(info)}`);
  chk(info.simp === 0, '都是繁體字');
  const seq = await pg.evaluate(() => { localStorage.removeItem('cheer-recent'); return Array.from({ length: 60 }, () => window.Cheer.pick()); });
  chk(new Set(seq).size === 60, `連抽 60 次都不一樣：${new Set(seq).size}`);
  await pg.waitForSelector('.cine-lt .cine-cheer', { timeout: 8000 });
  const card = await pg.evaluate(() => ({ top: document.querySelector('.cine-lt small').textContent, cheer: document.querySelector('.cine-lt .cine-cheer').textContent }));
  chk(/晴天/.test(card.top) && /21°C/.test(card.top) && card.cheer.length > 4, `晴天也跳天氣字卡，下面一句鼓勵話：${JSON.stringify(card)}`);
  chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
  await ctx.close(); await br.close(); srv.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();

// 版本 700（使用者 2026/12/27「這個文字被照片吃掉了，請保留照片的前提下幫我處理好」）：
//   詳細頁海報右上角的小圓圖（照片 54px／貼紙 40px）不能蓋到任何字：很長的紀錄、兩行、沒有紀錄，手機 320／393、電腦 1920 都量
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9900;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: '300000' + String(10 + i), grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-33' + String(10 + i), phones: [{ digits: '02222233' + String(10 + i), ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: `新北市新莊區中正路${i}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
const SEED = Array.from({ length: 12 }, (_, i) => mk(i + 1));
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const open = async (vp, mobile, init) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1;${init || ''}`);
    await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
      class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0');
      const now = Date.now(); for (let i = 1; i <= 5; i += 1) await window.Store.setState({ recordId: String(i), nextDate: '2026-10-07', outcome: 'new', updatedAt: now }); }, SEED);
    await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
    return { ctx, pg };
  };


  const LONG = '李小姐婉拒，說目前不考慮往來，久久連絡一次吧，另外提到明年第二季可能會買新機台到時候再看看有沒有需要';
  const measure = (pg) => pg.evaluate(() => { const p = document.querySelector('#drawerBody .detail-poster'); if (!p) return null; const pr = p.getBoundingClientRect(); const cs = getComputedStyle(p); const sz = parseFloat(cs.backgroundSize); const bl = parseFloat(cs.borderRightWidth) || 0; const bt = parseFloat(cs.borderTopWidth) || 0;
    const pic = { l: pr.right - bl - 8 - sz, r: pr.right - bl - 8, t: pr.top + bt + 8, b: pr.top + bt + 8 + sz }; let hit = 0; let out = 0; let n = 0;
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let nd; while ((nd = w.nextNode())) { if (!nd.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(nd);
      for (const q of rg.getClientRects()) { n += 1; if (q.right > pic.l + 1 && q.left < pic.r - 1 && q.bottom > pic.t + 1 && q.top < pic.b - 1) hit += 1; if (q.right > pr.right + 1 || q.left < pr.left - 1) out += 1; } }
    return { hit, out, n, sz, last: (p.querySelector('.dp-last p') || {}).textContent || '' }; });
  for (const [name, vp, mobile] of [['手機 320', { width: 320, height: 700 }, true], ['手機 393', { width: 393, height: 852 }, true], ['電腦 1920', { width: 1920, height: 1080 }, false]]) {
    const { ctx, pg } = await open(vp, mobile);
    await pg.evaluate(async (LONG) => { const now = Date.now();
      await window.Store.addLog({ recordId: '1', date: '2026-10-06', text: LONG, outcome: 'contacted', createdAt: now - 900 });
      await window.Store.addLog({ recordId: '2', date: '2026-10-06', text: LONG.slice(0, 26), outcome: 'contacted', createdAt: now - 800 }); }, LONG);
    await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
    await pg.addStyleTag({ content: '.cine,.fx-newsticker,.cine-lt,.toast,.wx-here,.ep-title{display:none!important}' });
    for (const photo of [false, true]) {
      await pg.evaluate((on) => document.documentElement.classList.toggle('has-card-photo', on), photo);
      for (const [id, what] of [['1', '很長的紀錄'], ['2', '兩行的紀錄'], ['3', '沒有紀錄']]) {
        await pg.evaluate((i) => document.querySelector(`.card[data-rid="${i}"]`).scrollIntoView({ block: 'center' }), id); await pg.waitForTimeout(150);
        const b = await (await pg.$(`.card[data-rid="${id}"]`)).boundingBox(); await pg.mouse.click(b.x + 14, b.y + 8); await pg.waitForSelector('#drawerBody .detail-poster'); await pg.waitForTimeout(500);
        const m = await measure(pg);
        chk(m && m.n >= 3 && m.hit === 0 && m.out === 0 && m.sz === (photo ? 54 : 40) && (id === '3' || m.last.length > 10), `${name}・${photo ? '放了照片' : '沒放照片'}・${what}：海報上沒有任何字被右上角的圖蓋到、也沒有字跑出卡片 ${JSON.stringify(m)}`);
        await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(350);
      }
    }
    chk(pg.errs.length === 0, `${name} 沒有錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `\n${fail} 項沒過` : '\n全部通過'); process.exit(fail ? 1 : 0);
})();

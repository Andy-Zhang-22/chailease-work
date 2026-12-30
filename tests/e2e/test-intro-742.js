// 開場影片每次打開都播（使用者 2026/12/30「請修正從每次開網站都要有，但不要每次都是開工鈕」）：
//   加上網路延遲、照一般使用者的瀏覽器開；開工那張一天一次、等影片收掉才出；點一下馬上跳過；載不到、不給播不會卡住；離開一小時再回來也播。
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9742;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); return rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const REC = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: `3000000${i}`, grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-3333', phones: [{ digits: '0222223333', ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: `新北市新莊區中正路${i}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '2026-10-07', lastDate: '', addedDate: '2026-10-01' });
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--disable-blink-features=AutomationControlled', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const probe = await br.newPage(); const can = await probe.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"')); await probe.close();
  const open = async (vp, ua, init, slow) => {
    const ctx = await br.newContext({ viewport: vp, userAgent: ua, timezoneId: 'Asia/Taipei' });
    // 影片 3.5 秒內沒開始播，網站就直接讓開（下面「影片一直沒來」另外驗）。測試機器忙的時候常常超過，這裡把那個時限放寬，驗的是順序不是機器快慢
    if (slow) await ctx.addInitScript('{ const st=window.setTimeout; window.setTimeout=(f,ms,...a)=>st(f,ms===3500||ms===1700?ms*4:ms,...a); }');
    await ctx.addInitScript(`{ const real=Date; let off=new real('2026-10-07T10:00:00').getTime()-real.now(); window.__shift=(m)=>{ off+=m; };
      class D extends real { constructor(...a){ if(!a.length) super(real.now()+off); else super(...a); } static now(){ return real.now()+off; } } Date=D; }
      window.__ev=[]; window.__t=[]; new MutationObserver((l)=>l.forEach((m)=>{ m.addedNodes.forEach((n)=>{ if(n.nodeType===1&&n.matches('.ep-title')) __t[0]=performance.now(); }); m.removedNodes.forEach((n)=>{ if(n.nodeType===1&&n.matches('.ep-title')) __t[1]=performance.now(); }); })).observe(document,{childList:true,subtree:true}); new MutationObserver((l)=>l.forEach((m)=>m.addedNodes.forEach((n)=>{ if(n.nodeType!==1) return; if(n.matches('.ep-title')) __ev.push('片頭'); if(n.matches('.rt-sheet.is-open')) __ev.push(document.querySelector('.ep-title:not(.is-out)')?'開工蓋在影片上':'開工');
        const v=n.matches('video')?n:n.querySelector('video'); if(v&&!v.__w){ v.__w=1; v.addEventListener('playing',()=>{ if(!document.querySelector('.ep-title.is-out')) __ev.push('播'); },{once:true}); } }))).observe(document,{childList:true,subtree:true});${init || ''}`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' })); await ctx.route(/^https:/, (r) => r.abort());
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message));
    const c = await ctx.newCDPSession(pg); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 70, downloadThroughput: 25e5, uploadThroughput: 1e6 });
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone', { state: 'attached' });
    await pg.evaluate(async (r) => { for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0'); await window.Store.saveRecords(r); }, [1, 2, 3].map(REC));
    await pg.evaluate(() => localStorage.removeItem('ritual-open')); return { ctx, pg };
  };
  const over = (pg) => pg.waitForFunction(() => window.Epic && !document.querySelector('.ep-title'), null, { timeout: 25000 }).then(() => true, () => false);
  const again = async (pg) => { await pg.reload(); await pg.waitForSelector('.ep-title', { timeout: 8000 }).catch(() => {}); const ok = await over(pg); await pg.waitForTimeout(1200); return { ok, ev: await pg.evaluate(() => window.__ev) }; };
  const played = (r) => r.ok && r.ev.filter((x) => x === '片頭').length === 1 && (!can || r.ev.includes('播'));
  if (!can) console.log('這台瀏覽器播不動短片：只驗片頭');
  for (const [name, vp, ua] of [['手機', { width: 393, height: 852 }, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'], ['公司電腦', { width: 1910, height: 1006 }, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0'], ['Mac', { width: 2400, height: 1250 }, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0']]) {
    const { ctx, pg } = await open(vp, ua, '', true);
    const a = await again(pg); chk(played(a) && a.ev.filter((x) => x === '開工').length === 1 && !a.ev.includes('開工蓋在影片上'), `${name}：今天第一次打開，影片播完才出開工那張 ${a.ev}`);
    const b = await again(pg); chk(played(b) && !b.ev.some((x) => x.startsWith('開工')), `${name}：再打開，影片照播、開工那張不再出 ${b.ev}`);
    await pg.evaluate(() => window.scrollTo(0, 500)); await pg.waitForTimeout(300); const d = await again(pg); chk(played(d), `${name}：捲到下面再重新整理，一樣播 ${d.ev}`); await pg.evaluate(() => window.scrollTo(0, 0));
    if (name === '手機') {
      // 量的是「點下去到開始讓開」，不是整層拿掉的時間：雲端機器慢，淡出那半秒會拖長
      await pg.reload({ waitUntil: 'commit' }); await pg.waitForSelector('.ep-title');
      await pg.evaluate(() => { document.addEventListener('click', () => { const t = performance.now(); setTimeout(() => { window.__skip = [!window.Epic.showing, !!document.querySelector('.ep-title.is-out'), !document.querySelector('.ep-title:not(.is-out)'), Math.round(performance.now() - t)]; }, 0); }, { capture: true, once: true }); });
      const was = await pg.evaluate(() => window.Epic.showing); await pg.mouse.click(200, 400); await pg.waitForFunction(() => window.__skip, null, { timeout: 10000 }).catch(() => {}); const sk = await pg.evaluate(() => window.__skip);
      chk(was && !!sk && sk[0] && sk[2] && await over(pg), `點一下馬上跳過 ${was}／${sk}`);
      const hide = (min) => pg.evaluate(async (m) => { window.__ev.length = 0; let h = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); window.__shift(m * 6e4); await new Promise((q) => setTimeout(q, 300)); h = false; document.dispatchEvent(new Event('visibilitychange')); await new Promise((q) => setTimeout(q, 500)); return window.__ev.includes('片頭'); }, min);
      await pg.waitForSelector('#hudBar > .sfilm.is-ready', { timeout: 20000, state: 'attached' });
      chk(!(await hide(10)), '切到別的 App 10 分鐘再回來：不播'); chk(await hide(70), '離開超過一小時再回來：播'); await over(pg);
    }
    chk(!pg.errs.length, `${name}：沒有程式錯誤 ${pg.errs.join('｜')}`); await ctx.close();
  }
  { // 不給自動播放（iPhone 省電模式）、影片一直載不到：都不會卡住
    const { ctx, pg } = await open({ width: 393, height: 852 }, undefined, "HTMLMediaElement.prototype.play=function(){ return Promise.reject(new DOMException('x','NotAllowedError')); };");
    const a = await again(pg); chk(a.ok && a.ev.includes('片頭') && !a.ev.includes('播'), `不給自動播放：照平面片頭，自己收掉 ${a.ev}`); await ctx.close();
    const b = await open({ width: 393, height: 852 }); await b.ctx.route(/fly-.*\.mp4/, () => {});
    await b.pg.reload({ waitUntil: 'commit' }); await b.pg.waitForSelector('.ep-title'); const ok = await over(b.pg); const ms = await b.pg.evaluate(() => window.__t[1] - window.__t[0]); chk(ok && ms > 3000 && ms < 8000, `影片一直沒來：等 3.5 秒就收 ${Math.round(ms)} 毫秒`); await b.ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})();

// 版本 638：特效的即時光影（assets/js/fx3d.js）——自動化瀏覽器不畫、開了蓋在字卡那一層最底下、播完拿掉、跑不動或沒有 WebGL 退回原本的 SVG 光影
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const PORT = 9862;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const open = async (ctx) => {
  await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.waitForTimeout(500);
  return { pg, errs };
};
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // 一、自動化瀏覽器只開電影感（__forceMotion）、不開即時光影 → 照舊是 SVG 光影
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.addInitScript('window.__forceMotion=true;window.__forceRitual=false');
    const { pg, errs } = await open(ctx);
    const s = await pg.evaluate(() => { window.Cinema.card({ tone: 'gold', kicker: '約到拜訪', title: '任務完成', ms: 3000 }); const d = document.querySelector('.cine'); return { api: !!window.FX3D, live: !!d.querySelector('.fx3d'), cls: d.classList.contains('has-fx3d'), svg: !!d.querySelector('.cine-film svg') }; });
    chk(s.api && !s.live && !s.cls && s.svg && !errs.length, `自動化瀏覽器不畫即時光影，照舊用 SVG 光影：${JSON.stringify(s)} ${errs.join('|')}`);
    await ctx.close();
  }
  // 二、開起來（__force3d）
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.addInitScript('window.__force3d=true;window.__forceMotion=true;window.__forceRitual=false');
    const { pg, errs } = await open(ctx);
    const gl = await pg.evaluate(() => !!document.createElement('canvas').getContext('webgl'));
    if (!gl) {
      const s = await pg.evaluate(() => { window.Cinema.card({ tone: 'gold', title: '任務完成', ms: 3000 }); const d = document.querySelector('.cine'); return { live: !!d.querySelector('.fx3d'), svg: !!d.querySelector('.cine-film svg') }; });
      chk(!s.live && s.svg, `這台沒有 WebGL → 退回 SVG 光影：${JSON.stringify(s)}`);
    } else {
      for (const [tone, minor] of [['gold', false], ['sea', false], ['sea', true], ['night', false], ['dawn', false]]) {
        const s = await pg.evaluate(async ([tone, minor]) => {
          document.querySelectorAll('.cine').forEach((x) => x.remove());
          const d = minor ? window.Cinema.frame({ tone, ms: 1600, bars: false, dust: false, minor: true }) : window.Cinema.card({ tone, kicker: '測試', title: '任務完成', ms: 1600 });
          // 一開就量：軟體畫圖的慢機器過幾格就會照設計退回 SVG（下面另外驗）
          const cv = d.querySelector('.fx3d'); const cls = d.classList.contains('has-fx3d'); const r = cv && cv.getBoundingClientRect();
          const first = cv && d.firstElementChild === cv; const svg = !!d.querySelector('.cine-film'); const card = !!d.querySelector('.cine-card');
          const pe = cv ? getComputedStyle(cv).pointerEvents : '';
          await new Promise((r2) => setTimeout(r2, 2100)); const scale = cv ? cv.width / r.width : 0;
          return { live: !!cv, cls, first, svg, card: card || minor, full: !!r && r.width >= 360 && r.height >= 750, scale: +scale.toFixed(2), pe, gone: !!cv && !cv.isConnected };
        }, [tone, minor]);
        chk(s.live && s.cls && s.first && !s.svg && s.card && s.full && s.scale <= 0.61 && s.pe === 'none' && s.gone, `${tone}${minor ? '（次要）' : ''}：即時光影蓋在那一層最底下、字卡在上面、不擋點擊、0.6 倍解析度、播完拿掉：${JSON.stringify(s)}`);
      }
      // 跑不動 → 停下來退回 SVG（假裝每格都要 60 毫秒）
      const slow = await pg.evaluate(async () => {
        document.querySelectorAll('.cine').forEach((x) => x.remove());
        const now = performance.now.bind(performance); let k = 0; performance.now = () => now() + (k++) * 60;
        const d = window.Cinema.card({ tone: 'gold', title: '任務完成', ms: 3000 });
        // 機器忙的時候第一格要等著色器編譯完才開始算，最多等 5 秒看它停下來
        for (let i = 0; i < 50 && d.querySelector('.fx3d'); i += 1) await new Promise((r) => setTimeout(r, 100));
        await new Promise((r) => setTimeout(r, 100)); performance.now = now;
        return { live: !!d.querySelector('.fx3d'), svg: !!d.querySelector('.cine-film svg'), cls: d.classList.contains('has-fx3d') };
      });
      chk(!slow.live && slow.svg && !slow.cls, `一格太慢就停、退回 SVG 光影：${JSON.stringify(slow)}`);
      // 頁首晚間煙火（版本 708 起）是算好的一朵十六格、染成各種顏色
      const sky = await pg.evaluate(() => { window.Cinema.skyShow(2000); const b = [...document.querySelectorAll('.topbar .cine-sky .cine-burst')]; const m = b[0] ? getComputedStyle(b[0]).maskImage || getComputedStyle(b[0]).webkitMaskImage : ''; return { n: b.length, art: /cg\/fx\/burst\.webp/.test(m), colors: new Set(b.map((e) => getComputedStyle(e).backgroundColor)).size }; });
      chk(sky.n === 7 && sky.art && sky.colors >= 4, `頁首的晚間煙火用算好的煙火：${JSON.stringify(sky)}`);
      chk(/FX3D\.play\(wrap, kind === 'open' \? 'dawn' : 'dusk'/.test(fs.readFileSync(path.join(ROOT, 'assets/js/cinema.js'), 'utf8')), '開工是海上日出、收工是夕陽');
      chk(!errs.length, `沒有錯誤：${errs.join('|')}`);
    }
    await ctx.close();
  }
  await br.close(); srv.close();
  if (fail) { console.log(`${fail} 項沒過`); process.exit(1); }
  console.log('全部通過');
})().catch((e) => { console.error(e); srv.close(); process.exit(1); });

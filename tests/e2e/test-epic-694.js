// 版本 694（使用者 2026/12/27「我想要我的系統也達到好萊塢等級的」→ 看了樣張選「三個都做」）：
//   1 全幅電影海報（三格拉高、手機滿版、字在左下）  2 開場片頭（白天、黃昏、晚上各一次、點一下跳過、鎖著不出）  3 景深聚光（詳細頁後面壓暗，電腦才退焦）
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9894;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const TODAY = '2026-10-07';
const mk = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: '300000' + String(10 + i), grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-33' + String(10 + i), phones: [{ digits: '02222233' + String(10 + i), ext: '', note: '' }], owner: '', keyman: '', industry: '', address: `新北市新莊區中正路${i}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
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
  const hud = (pg) => pg.evaluate(() => { const h = document.querySelector('#hudBar'); const r = h.getBoundingClientRect(); const t = h.querySelector('.hud-a .hud-txt').getBoundingClientRect(); const b = h.querySelector('.hud-a .hud-txt b');
    const tabs = document.querySelector('#tabs').getBoundingClientRect(); const cells = [...h.querySelectorAll('.hud-cell .hud-txt')].map((x) => x.getBoundingClientRect());
    return { h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), tabsBottom: Math.round(tabs.bottom), txtBottom: Math.round(r.bottom - t.bottom), txtTop: Math.round(t.top - r.top), num: parseFloat(getComputedStyle(b).fontSize),
      after: getComputedStyle(h, '::after').backgroundImage.length > 40, sw: document.documentElement.scrollWidth, iw: innerWidth, inside: cells.every((c) => c.left >= r.left - 1 && c.right <= r.right + 1 && c.top >= r.top && c.bottom <= r.bottom) }; });

  // ── 手機 ──
  {
    const { ctx, pg } = await open({ width: 393, height: 852 }, true);
    chk(await pg.evaluate(() => [...document.styleSheets].some((x) => /epic\.css/.test(x.href || '')) && !!window.Epic), 'epic.css、epic.js 有載到');
    const m = await hud(pg);
    chk(m.h >= 250 && m.h <= 372 && m.left === 0 && m.right === m.iw && m.sw <= m.iw, `手機：三格變成滿版大海報（左右貼邊、不撐破版面） ${JSON.stringify(m)}`);
    chk(m.txtBottom >= 8 && m.txtBottom <= 40 && m.txtTop > m.h * 0.4 && m.num >= 52 && m.inside, '字壓在海報左下、數字放大，三格的字都在海報裡');
    chk(m.after, '海報上有調光那一層');
    chk(await pg.evaluate(() => { const t = document.querySelector('#ticker'); if (!t || t.hidden) return true; const a = t.getBoundingClientRect(); const h = document.querySelector('#hudBar').getBoundingClientRect(); const tabs = document.querySelector('#tabs').getBoundingClientRect(); return a.top >= tabs.bottom - 1 && a.bottom > h.top && a.bottom < h.top + 80; }), '即時戰況那條浮在海報最上面、沒有被分頁那排蓋住');
    chk(!(await pg.evaluate(() => document.querySelector('.ep-title'))), '自動化的瀏覽器不出片頭');
    // 點三格照舊有反應
    await pg.tap('#hudBar .hud-c'); await pg.waitForTimeout(300);
    chk(await pg.evaluate(() => document.querySelector('#hudBar .hud-c').getAttribute('aria-expanded') !== null), '海報上的三格照舊可以點');
    // 3 景深：手機只壓暗、不模糊
    await pg.evaluate(() => document.querySelector('#paneList article.card').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300);
    await pg.tap('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(500);
    const bd = await pg.evaluate(() => { const cs = getComputedStyle(document.querySelector('#drawer .drawer-backdrop')); return { bg: cs.backgroundImage, bf: cs.backdropFilter || cs.webkitBackdropFilter || 'none' }; });
    chk(/radial-gradient/.test(bd.bg) && bd.bf === 'none', `手機：詳細頁後面只壓暗、不做模糊 ${JSON.stringify(bd).slice(0, 120)}`);
    // 提示出現時，左下字幕條往上讓；新貼紙在上面
    chk(await pg.evaluate(() => { const t = document.querySelector('#toast'); t.textContent = '測試'; t.hidden = false; const lt = document.createElement('div'); lt.className = 'cine-lt'; document.body.append(lt); const tr = getComputedStyle(lt).transform; const n = document.createElement('div'); n.className = 'fx-newsticker'; n.style.animation = 'none'; document.body.append(n); const top = n.getBoundingClientRect().top; const tb = t.getBoundingClientRect().top; lt.remove(); n.remove(); t.hidden = true; return tr !== 'none' && top < tb - 200; }), '手機：提示、新貼紙、字幕條各走各的位置，不疊在一起');
    chk(!pg.errs.length, `手機沒有程式錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  // ── 小手機 320 ──
  {
    const { ctx, pg } = await open({ width: 320, height: 640 }, true);
    const m = await hud(pg);
    chk(m.inside && m.sw <= m.iw && m.h >= 250, `320 寬：字沒有跑出海報、沒有撐破 ${JSON.stringify(m)}`);
    await ctx.close();
  }
  // ── 電腦 ──
  {
    const { ctx, pg } = await open({ width: 1920, height: 1080 }, false, 'window.__forceEpic=1;');
    // 2 片頭：有設 __forceEpic 才出；每個時段一次
    await pg.waitForSelector('.ep-title', { timeout: 3000 }).catch(() => {});
    const t = await pg.evaluate(() => { const d = document.querySelector('.ep-title'); if (!d) return null; return { tx: d.querySelector('.ep-tx b').textContent, date: d.querySelector('.ep-tx small').textContent, cls: d.className, mark: localStorage.getItem('epic-title') }; });
    chk(!!t && t.tx === '企業融資開發系統' && /10 月 7 日　星期三/.test(t.date) && /ep-day/.test(t.cls) && t.mark === `${TODAY} day`, `每個時段第一次打開出片頭：日期、系統名字、跟著天色 ${JSON.stringify(t)}`);
    await pg.waitForFunction(() => { const b = document.querySelector('.ep-title .ep-bt'); return b && b.textContent; }, null, { timeout: 3000 }).catch(() => {});
    chk(/^5家等你打/.test(await pg.evaluate(() => (document.querySelector('.ep-title .ep-bt') || {}).textContent || '')), '片頭寫今天幾家等你打（跟三格同一個數字）');
    // 「點一下跳過」另外放一次、放久一點來點：開頁那次 1.7 秒就自己收，機器忙的時候點下去剛好在淡出會點不到
    await pg.waitForFunction(() => !document.querySelector('.ep-title'), null, { timeout: 6000 }).catch(() => {});
    await pg.evaluate(() => window.Epic.play({ ms: 60000 })); await pg.waitForTimeout(400);
    await pg.click('.ep-title'); await pg.waitForTimeout(900);
    chk(!(await pg.evaluate(() => document.querySelector('.ep-title'))) && !(await pg.evaluate(() => window.Epic.showing)), '點一下就跳過，整層拿掉');
    await pg.evaluate(() => { window.Epic.play({ ms: 300 }); }); await pg.waitForFunction(() => !document.querySelector('.ep-title'), null, { timeout: 8000 }).catch(() => {});   // 空拍短片已經開始播的話，要播完才收（約 4 秒，最多 6 秒）
    chk(!(await pg.evaluate(() => document.querySelector('.ep-title'))), '不點也會自己收掉');
    await pg.evaluate(() => { window.__forceEpic = 0; });
    const d = await hud(pg);
    chk(d.h === 330 && d.inside && d.num >= 60, `電腦：海報 330 高、字在裡面 ${JSON.stringify(d)}`);
    // 3 景深：電腦退焦
    await pg.click('#paneList article.card', { position: { x: 60, y: 24 } }); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(500);
    const bd = await pg.evaluate(() => { const cs = getComputedStyle(document.querySelector('#drawer .drawer-backdrop')); return { bg: cs.backgroundImage, bf: cs.backdropFilter || cs.webkitBackdropFilter || 'none', still: document.documentElement.classList.contains('is-still') }; });
    chk(/radial-gradient/.test(bd.bg) && /blur/.test(bd.bf) && bd.still, `電腦：詳細頁後面退焦＋壓暗，後面的動畫是停的 ${JSON.stringify(bd).slice(0, 160)}`);
    await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(400);
    // 4 其他分頁的海報
    for (const [tab, title] of [['cal', '行事曆'], ['sources', '名單池'], ['news', '新聞']]) {
      await pg.click(`.tab[data-tab="${tab}"]`); await pg.waitForTimeout(500);
      const hh = await pg.evaluate(() => { const e = document.querySelector('#epHero'); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return { t: e.querySelector('b').textContent, h: Math.round(r.height), sub: e.querySelector('span').textContent, kick: e.querySelector('small').textContent }; });
      chk(!!hh && hh.t === title && hh.h === 200 && hh.sub.length > 4 && /10 月 7 日/.test(hh.kick), `${title}：開頭有同規格的海報 ${JSON.stringify(hh)}`);
    }
    chk(/本週拜訪 \d+ \/ \d+ 場/.test(await pg.evaluate(() => { document.querySelector('.tab[data-tab="cal"]').click(); return new Promise((r) => setTimeout(() => r(document.querySelector('#epHero span').textContent), 200)); })), '行事曆的海報寫本週、本月拜訪幾場');
    await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(500);
    chk(await pg.evaluate(() => document.querySelector('#epHero').hidden), '回主力名單：那張收起來（這頁用三格大海報）');
    // 5 提示三兄弟同一套、手機各走各的位置（在手機那段驗）
    chk(await pg.evaluate(() => { const t = document.querySelector('#toast'); t.textContent = '測試'; t.hidden = false; const cs = getComputedStyle(t); const ok = /213, 138|255, 213/.test(cs.borderLeftColor) && parseFloat(cs.borderLeftWidth) === 3; t.hidden = true; return ok; }), '底下的提示：深紫霧面＋金線');
    await pg.click('#drawer .drawer-close').catch(() => {}); await pg.waitForTimeout(300);
    chk(!pg.errs.length, `電腦沒有程式錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  // ── 這個時段出過就不再出；鎖著不出 ──
  {
    const ctx = await br.newContext({ viewport: { width: 393, height: 852 } });
    await ctx.addInitScript(`window.__forceRitual=false; Object.defineProperty(navigator,'webdriver',{get:()=>false});`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForTimeout(1200);
    const once = () => pg.evaluate(() => !!document.querySelector('.ep-title'));
    await pg.evaluate(() => localStorage.setItem('epic-title', window.Epic.mark())); await pg.reload(); await pg.waitForTimeout(1200);
    chk(!(await once()), '這個時段出過片頭，再打開不會再出');
    await pg.evaluate(() => localStorage.setItem('epic-title', '2026-01-01 day')); await pg.reload(); await pg.waitForSelector('.ep-title', { timeout: 3000 }).catch(() => {});
    chk(await once(), '換了時段，第一次打開再出一次');
    const m = await pg.evaluate(() => ['2026-10-07T09:00', '2026-10-07T16:29', '2026-10-07T16:30', '2026-10-07T19:00', '2026-10-08T01:00', '2026-10-08T05:00'].map((t) => window.Epic.mark(new Date(t))));
    chk(m.join('、') === '2026-10-07 day、2026-10-07 day、2026-10-07 dusk、2026-10-07 night、2026-10-07 night、2026-10-08 day', `一天三段：白天、黃昏、晚上，半夜算前一晚 ${m.join('、')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `${fail} 項沒過` : '全部通過');
  process.exit(fail ? 1 : 0);
})();

// 版本 705（使用者 2026/12/27「除了主力名單那頁，其他分頁上方的風景也要隨機更換跟會移動啊」）：
//   行事曆、名單池、新聞開頭那張海報後面掛一份跟三格同一套的場景——換分頁就換一張、不跟最下面那張同一個、會動；字照舊、手機不撐寬
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9905;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
const mk = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: '300000' + String(10 + i), grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-33' + String(10 + i), phones: [{ digits: '02222233' + String(10 + i), ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: '新北市新莊區測試路 1 號', notes: '', district: '新莊區', branch: '新莊分公司', country: '' });
const SEED = Array.from({ length: 8 }, (_, i) => mk(i + 1));
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
  const open = async (vp, mobile, init) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.addInitScript(`window.__forceRitual=false; window.__forceFilm=1;${init || ''}`);
    await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' }));
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('dialog', (d) => d.accept());
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0'); }, SEED);
    await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
    return { ctx, pg };
  };
  const tab = async (pg, k) => { await pg.click(`#tabs .tab[data-tab="${k}"]`); await pg.waitForTimeout(450); };
  const look = (pg) => pg.evaluate(() => {
    const h = document.getElementById('epHero'); const f = h && h.querySelector(':scope > .sfilm'); const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
    return { hidden: !h || h.hidden, n: h ? h.querySelectorAll('.sfilm').length : 0, first: !!f && h.firstElementChild === f, same: !!f && r(h).join() === r(f).join(), scene: window.StreetFilm.pageScene, data: f ? f.dataset.scene : '', on: window.StreetFilm.pageOn,
      foot: (document.querySelector('.s3d-footer') || { dataset: {} }).dataset.scene || '', title: h ? h.querySelector(':scope > div:not(.sfilm) b').textContent : '', sub: h ? h.querySelector(':scope > div:not(.sfilm) span').textContent : '', sw: document.documentElement.scrollWidth };
  });

  // ── 1. 自動化瀏覽器（不輪）：行事曆開頭那張後面有一份場景，固定是海；字照舊 ──
  {
    const { ctx, pg } = await open({ width: 1280, height: 900 }, false);
    let s = await look(pg);
    chk(s.hidden, '主力名單那一頁：沒有這張海報（三格自己有場景）');
    await tab(pg, 'cal'); s = await look(pg);
    chk(!s.hidden && s.n === 1 && s.first && s.on, '行事曆：海報後面掛了一份場景，只有一份、墊在字的後面');
    chk(s.same, '場景鋪滿整張海報（不會被當成字那一塊縮進去）');
    chk(s.scene === 'sea' && s.data === 'sea', `自動化瀏覽器固定是海（${s.scene}）`);
    chk(s.title === '行事曆' && /拜訪/.test(s.sub), `字照舊：${s.title}／${s.sub}`);
    await tab(pg, 'sources'); s = await look(pg);
    chk(!s.hidden && s.n === 1 && s.title === '名單池', '名單池：同一份場景、字換成名單池');
    // 指定場景（測試用的入口）
    const set = await pg.evaluate(() => window.StreetFilm.page(document.getElementById('epHero'), 'city'));
    s = await look(pg); chk(set === 'city' && s.data === 'city', '可以指定場景（遠方的城市）');
    await pg.waitForFunction(() => document.querySelector('#epHero > .sfilm.is-ready'), null, { timeout: 8000 }).then(() => chk(true, '圖載好了才顯示')).catch(() => chk(false, '場景的圖沒載好'));
    const bg = await pg.evaluate(() => { const h = document.getElementById('epHero'); return { hero: getComputedStyle(h).backgroundImage, back: h.querySelector('.sfilm').dataset.src, shade: getComputedStyle(h.querySelector('.sfilm'), '::after').backgroundImage }; });
    chk(bg.hero === 'none' && /^city-/.test(bg.back), '場景載好後，原本那張不會動的不再另外載；畫的是城市那張');
    chk(/gradient/.test(bg.shade), '場景上面有一層柔的壓暗，白字在亮的場景也讀得到');
    await tab(pg, 'all'); s = await look(pg);
    const off = await pg.evaluate(() => document.querySelector('#epHero > .sfilm').classList.contains('is-off'));
    chk(s.hidden && off, '回主力名單：海報收起來、那一份場景停住不動');
    chk(pg.errs.length === 0, `沒有程式錯誤 ${pg.errs.join('；')}`);
    await ctx.close();
  }

  // ── 2. 真的輪：每換一個分頁換一張、不跟最下面那張同一個；會動 ──
  {
    const { ctx, pg } = await open({ width: 1280, height: 900 }, false, 'window.__hudScenes=1; window.__forceMotion=1;');
    const seen = []; let clash = 0; let stay = 0; let prev = '';
    for (let i = 0; i < 15; i += 1) {
      await tab(pg, ['cal', 'sources', 'news'][i % 3]); const s = await look(pg);
      if (s.scene === s.foot) clash += 1; if (s.scene === prev) stay += 1; prev = s.scene; seen.push(s.scene);
    }
    chk(stay === 0, `每換一個分頁都換一張（${seen.join(' ')}）`);
    chk(clash === 0, '不跟同一頁最下面那張同一個場景');
    chk(new Set(seen).size >= 5 && seen.every((k) => ['road', 'sea', 'city', 'hills', 'isles', 'palms', 'drive'].includes(k)), `用的是那七個場景，十五次裡出現 ${new Set(seen).size} 種`);
    // 同一個分頁重畫（不是換分頁）不換場景
    const a = (await look(pg)).scene; await pg.evaluate(() => window.dispatchEvent(new Event('resize'))); await pg.waitForTimeout(300); await pg.evaluate(() => { const t = document.getElementById('tabs'); t.setAttribute('data-x', '1'); }); await pg.waitForTimeout(300);
    chk((await look(pg)).scene === a, '同一個分頁重畫不會亂換');
    // 會動：海面、雲交給顯示卡一格一格畫；大道的場景有車道
    await pg.evaluate(() => window.StreetFilm.page(document.getElementById('epHero'), 'sea')); await pg.waitForFunction(() => /^sea-/.test(document.querySelector('#epHero .sfilm').dataset.src) && document.querySelector('#epHero .sf-gl.is-on'), null, { timeout: 10000 }).catch(() => {}); await pg.waitForTimeout(500);
    const snap = async () => (await pg.locator('#epHero .sf-gl').screenshot({ timeout: 20000 })).toString('base64');
    const one = await snap(); await pg.waitForTimeout(700); const two = await snap();
    chk(one !== two, '海的場景真的在動（隔 0.7 秒兩張不一樣）');
    await pg.evaluate(() => window.StreetFilm.page(document.getElementById('epHero'), 'road')); await pg.waitForTimeout(400);
    const rd = await pg.evaluate(() => { const h = document.getElementById('epHero'); return { lanes: h.querySelectorAll('.sf-lane').length, road: getComputedStyle(h.querySelector('.sf-road')).display, ev: h.querySelectorAll('.sf-ev').length }; });
    chk(rd.lanes === 2 && rd.road !== 'none' && rd.ev >= 4, '大道場景：兩線道會來車、天上海上有會經過的東西');
    // 詳細頁打開（整頁停住）時跟著停
    await pg.evaluate(() => window.StreetFilm.page(document.getElementById('epHero'), 'sea')); await pg.waitForTimeout(900); await pg.evaluate(() => document.documentElement.classList.add('is-still')); await pg.waitForTimeout(400);
    const s1 = await snap(); await pg.waitForTimeout(500); const s2 = await snap();
    chk(s1 === s2, '詳細頁打開時海報的場景跟著停');
    await pg.evaluate(() => document.documentElement.classList.remove('is-still'));
    chk(pg.errs.length === 0, `沒有程式錯誤 ${pg.errs.join('；')}`);
    await ctx.close();
  }

  // ── 3. 手機：有場景、不撐寬、照片看板不出現、字不被擋 ──
  for (const w of [393, 320]) {
    const { ctx, pg } = await open({ width: w, height: 800 }, true, 'window.__hudScenes=1;');
    await tab(pg, 'cal'); let s = await look(pg);
    chk(!s.hidden && s.n === 1 && s.same && s.sw <= w, `手機 ${w}：行事曆海報有場景、鋪滿、不撐寬（${s.sw}）`);
    await pg.evaluate(() => window.StreetFilm.page(document.getElementById('epHero'), 'road')); await pg.waitForTimeout(300);
    const m = await pg.evaluate(() => { const h = document.getElementById('epHero'); const box = h.querySelector(':scope > div:not(.sfilm)'); const hb = h.getBoundingClientRect(); const bb = box.getBoundingClientRect(); return { bill: getComputedStyle(h.querySelector('.sf-bill')).display, inside: bb.top >= hb.top && bb.bottom <= hb.bottom && bb.right <= hb.right + 1, z: getComputedStyle(box).zIndex }; });
    chk(m.bill === 'none', `手機 ${w}：照片看板不出現（不擋字）`);
    chk(m.inside && +m.z >= 1, `手機 ${w}：字在場景上面、沒有超出海報`);
    await tab(pg, 'news'); s = await look(pg);
    chk(!s.hidden && s.title === '新聞' && s.sw <= w, `手機 ${w}：新聞也有`);
    chk(pg.errs.length === 0, `手機 ${w}：沒有程式錯誤 ${pg.errs.join('；')}`);
    await ctx.close();
  }

  await br.close(); srv.close();
  console.log(fail ? `\n${fail} 項失敗` : '\n全部通過');
  process.exit(fail ? 1 : 0);
})();

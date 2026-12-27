// 版本 699（使用者 2026/12/27「我希望圖片的畫質細膩度提升到4K水準，特效也是」「我想要8K的畫素」「請自己檢查好」）：
//   電腦讀兩倍解析度的場景圖（pano2x／foot2x）、手機照舊讀一倍的；車在大棕櫚前面；大棕櫚擋得到照片看板時不出來
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9899;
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

  const info = (pg) => pg.evaluate(async () => { const F = document.querySelector('#hudBar .sfilm') || document.querySelector('.sfilm'); const bg = (s) => { const e = F && F.querySelector(s); return e ? getComputedStyle(e).backgroundImage : ''; };
    try { window.StreetFilm.foot('city'); } catch (e) { /* 沒有頁尾就算了 */ } await new Promise((r) => setTimeout(r, 400));
    const foot = [...document.querySelectorAll('.s3d-footer *')].map((e) => getComputedStyle(e).backgroundImage).filter((x) => /foot/.test(x)).join(' ');
    const ok = async (u) => { try { const r = await fetch(u); return r.ok; } catch (e) { return false; } };
    return { hd: document.documentElement.classList.contains('is-hd'), back: bg('.sf-back'), mid: bg('.sf-mid'), hero: bg('.sf-hero'), foot,
      files: (await Promise.all(['pano2x/day-back', 'pano2x/dusk-mid', 'pano2x/night-hero', 'pano2x/day-city', 'foot2x/city-day', 'foot2x/palms-night', 'foot2x/sea-dusk'].map((f) => ok(`assets/img/real/${f}.webp`)))).every(Boolean),
      roadZ: F ? getComputedStyle(F.querySelector('.sf-road')).zIndex : '', heroShadow: F ? getComputedStyle(F.querySelector('.sf-hero'), '::after').backgroundImage.includes('gradient') : false }; });
  {
    const { ctx, pg } = await open({ width: 393, height: 852 }, true);
    const m = await info(pg);
    chk(!m.hd && /real\/pano\//.test(m.back) && /real\/pano\//.test(m.mid) && !/2x/.test(m.back + m.mid + m.hero + m.foot), `手機：照舊讀一倍的場景圖，不多下載 ${m.back.slice(-60)}`);
    chk(/real\/foot\//.test(m.foot), '手機：最下面的場景也是一倍的');
    chk(await pg.evaluate(() => /gradient/.test(getComputedStyle(document.querySelector('#hudBar .hud-cell'), '::after').backgroundImage)), '手機：三格每格的壓暗照舊（版本 701 只改電腦）');
    chk(pg.errs.length === 0, `手機沒有錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  {
    const { ctx, pg } = await open({ width: 1920, height: 1080 }, false);
    const m = await info(pg);
    chk(m.hd && /real\/pano2x\//.test(m.back) && /real\/pano2x\//.test(m.mid) && /real\/pano2x\//.test(m.hero), `電腦：三格後面讀兩倍解析度的場景圖 ${m.back.slice(-60)}`);
    chk(/real\/foot2x\//.test(m.foot), '電腦：最下面的場景也是兩倍的');
    chk(m.files, '兩倍解析度的圖都在（三個時段的遠景、中景、棕櫚、城市、頁尾）');
    chk(m.roadZ === '1', `車那一層疊在大棕櫚上面（車在馬路上、樹在人行道上） z=${m.roadZ}`);
    chk(m.heroShadow, '大棕櫚的樹腳有影子');
    const hide = await pg.evaluate(() => { const F = document.querySelector('#hudBar .sfilm') || document.querySelector('.sfilm'); const b = F.querySelector('.sf-bill'); const h = F.querySelector('.sf-hero.b');
      b.classList.remove('is-empty'); F.classList.add('is-tight'); const tight = getComputedStyle(h).display; F.classList.remove('is-tight'); const wide = getComputedStyle(h).display; b.classList.add('is-empty'); F.classList.add('is-tight'); const noPic = getComputedStyle(h).display; return { tight, wide, noPic }; });
    chk(hide.tight === 'none' && hide.wide !== 'none' && hide.noPic !== 'none', `大棕櫚擋得到照片看板時不出來，其他時候照舊 ${JSON.stringify(hide)}`);
    await pg.click('.tab[data-tab="cal"]'); await pg.waitForTimeout(900);
    // 版本 705：海報後面掛了會換的場景，載好後原本那張不再另外載 → 看場景的遠景（或還沒載好時的原本那張）讀的是兩倍的
    chk(await pg.evaluate(() => { const h = document.querySelector('#epHero'); const b = h.querySelector('.sfilm .sf-back'); return /pano2x|foot2x/.test(getComputedStyle(h).backgroundImage) || (!!b && /pano2x|foot2x/.test(getComputedStyle(b).backgroundImage)); }), '電腦：行事曆開頭的海報也讀兩倍的');
    // 版本 701（使用者 2026/12/27「我想要電腦板上面三格的不要分的那麼明顯」）：電腦上每格不再各蓋一層漸層，整幅只留底下那道壓暗
    await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(600);
    const seam = await pg.evaluate(() => { const cs = [...document.querySelectorAll('#hudBar .hud-cell')]; return { cell: cs.map((c) => getComputedStyle(c, '::after').backgroundImage), bar: getComputedStyle(document.querySelector('#hudBar'), '::after').backgroundImage.length > 40,
      shadow: getComputedStyle(document.querySelector('#hudBar .hud-txt')).textShadow !== 'none', click: cs.length === 3 }; });
    chk(seam.cell.every((b) => b === 'none') && seam.bar && seam.shadow && seam.click, `電腦：三格是一整幅連續的畫面（每格沒有自己的漸層、整幅的壓暗還在、字有陰影） ${JSON.stringify(seam.cell)}`);
    chk(pg.errs.length === 0, `電腦沒有錯誤 ${pg.errs.join('｜')}`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(fail ? `\n${fail} 項沒過` : '\n全部通過'); process.exit(fail ? 1 : 0);
})();

// 版本 708（使用者 2026/12/28「其他特效跟小圖呢？」「我要換」「都換」「約到拜訪為什麼只有黃昏版」）：
//   印章、獎章、燈串、旗子、火焰、煙火、清空海報、小圖示都是算好的圖；約到拜訪照時段放三支；字照舊是網頁的字、不超出牌子
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9908;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.png': 'image/png', '.svg': 'image/svg+xml' };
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

  const FX = path.join(ROOT, 'assets/img/real/cg/fx'); const files = fs.readdirSync(FX);
  const NEED = ['plate-call', 'plate-visit', 'plate-win', 'medal-gold', 'medal-silver', 'medal-sea', 'season-xmas', 'season-newyear', 'season-lunar', 'clock', 'needle', 'thumb', 'shades', 'flag-pink', 'flag-teal', 'flag-gold', 'flag-purple', 'flag-white', 'ribbon', 'star', 'star-1', 'burst', 'flame', 'clear-day', 'clear-dusk', 'clear-night', 'folder', 'idcard'];
  const size = files.reduce((n, f) => n + fs.statSync(path.join(FX, f)).size, 0);
  chk(NEED.every((n) => files.includes(`${n}.webp`)) && size < 1200 * 1024, `零件圖 ${files.length} 張都在、一共 ${Math.round(size / 1024)}KB`);

  // ── 1. 小圖示：用自己的彩色字型，系統用到的每一個都有 ──
  const { ctx, pg } = await open({ width: 393, height: 852 }, true, "window.__season='xmas';");
  const used = new Set();
  for (const f of ['index.html', ...fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => f.endsWith('.js')).map((f) => `assets/js/${f}`)]) for (const c of fs.readFileSync(path.join(ROOT, f), 'utf8').match(/\p{Emoji_Presentation}|\p{Extended_Pictographic}/gu) || []) used.add(c);
  const TEXT = '✓✕✦★☆©®™↔↩↪▶◀▪▫◼◻✔✖ℹ↗↘↙↖㊗㊙〰〽Ⓜ';   // 本來就是字、照顏色畫的符號
  const icon = await pg.evaluate(async (list) => {
    await document.fonts.load('20px Icon3D', '📞'); const f = [...document.fonts].find((x) => x.family.replace(/"/g, '') === 'Icon3D'); const R = f.unicodeRange.split(',').map((r) => r.trim().replace(/U\+/i, '').split('-').map((h) => parseInt(h, 16)));
    return { ok: f.status, miss: list.filter((c) => !R.some(([a, b]) => c.codePointAt(0) >= a && c.codePointAt(0) <= (b || a))), body: getComputedStyle(document.body).fontFamily, btn: getComputedStyle(document.querySelector('button')).fontFamily };
  }, [...used].filter((c) => !TEXT.includes(c)));
  chk(icon.ok === 'loaded' && !icon.miss.length && /^Icon3D/.test(icon.body) && /Icon3D/.test(icon.btn), `小圖示用自己的立體圖（${used.size} 種，沒有的：${icon.miss.join('') || '無'}）`);

  // ── 2. 印章：牌子底圖、字在牌子裡 ──
  for (const [t, k, img] of [['第 168 通', 'call', 'plate-call'], ['約到了！', 'visit', 'plate-visit'], ['本週達標！', 'visit', 'plate-win']]) {
    const r = await pg.evaluate(([t, k]) => { window.Effects.stamp(t, k); const s = [...document.querySelectorAll('.fx-stamp span')].pop(); s.style.animation = 'none'; const g = document.createRange(); g.selectNodeContents(s); const cs = getComputedStyle(s); s.style.transform = 'none'; const a = g.getBoundingClientRect(); const b = s.getBoundingClientRect(); const o = { bg: cs.backgroundImage, bw: cs.borderTopWidth, pad: (b.width - a.width) / 2 / b.width, in: b.left >= 0 && b.right <= innerWidth }; document.querySelectorAll('.fx-stamp').forEach((e) => e.remove()); return o; }, [t, k]);
    chk(r.bg.includes(`${img}.webp`) && r.bw === '0px' && r.pad > 0.07 && r.in, `「${t}」蓋在${img}上、兩邊留 ${Math.round(r.pad * 100)}%`);
  }

  // ── 3. 月份獎章：字不壓到邊 ──
  const md = await pg.evaluate(() => { const d = document.createElement('div'); d.className = 'rt-mrow'; d.innerHTML = ['gold', 'silver', 'sea'].map((t) => `<div class="rt-mstamp is-${t}"><small>2026</small><b>12月</b><em>進行中</em><span>18 場・568 通</span></div>`).join(''); document.body.append(d);
    const o = [...d.children].map((m) => { m.style.transform = 'none'; const b = m.getBoundingClientRect(); const R = b.width / 2 * 0.8; const far = Math.max(...[...m.children].flatMap((e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); const h = r.height * 0.28; return [[r.left, r.top + h], [r.right, r.top + h], [r.left, r.bottom - h], [r.right, r.bottom - h]].map(([x, y]) => Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2)); })); return { bg: getComputedStyle(m).backgroundImage.replace(/^.*\//, ''), far: far / R }; }); d.remove(); return o; });
  chk(md.every((m, i) => m.bg.startsWith(['medal-gold', 'medal-silver', 'medal-sea'][i]) && m.far < 1.02), `月份獎章三色、字都在象牙底裡：${JSON.stringify(md)}`);

  // ── 4. 頁首燈串：不壓到分頁的字 ──
  const gl = await pg.evaluate(() => { const t = document.querySelector('.topbar'); const cs = getComputedStyle(t, '::after'); const g = document.createRange(); g.selectNodeContents(document.querySelector('#tabs .tab')); return { bg: cs.backgroundImage, end: t.getBoundingClientRect().bottom - 3 + parseFloat(cs.height) * 0.74, txt: g.getBoundingClientRect().top }; });
  chk(/season-xmas\.webp/.test(gl.bg) && gl.end <= gl.txt + 3, `節日燈串掛在頁首下緣、不蓋分頁的字：${JSON.stringify(gl)}`);

  // ── 5. 煙火彩帶：真的畫得出東西，放完拿掉 ──
  await pg.evaluate(() => { window.__forceMotion = 1; window.Effects.party(true, {}); });
  await pg.waitForFunction(() => { const c = document.querySelector('.fx-canvas'); if (!c) return false; const t = document.createElement('canvas'); t.width = 60; t.height = 120; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 60, 120); const d = g.getImageData(0, 0, 60, 120).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n += 1; return n > 60; }, null, { timeout: 15000 }).then(() => chk(true, '彩帶、金星、煙火用算好的圖畫出來')).catch(() => chk(false, '彩帶、金星、煙火用算好的圖畫出來'));
  await pg.waitForFunction(() => !document.querySelector('.fx-canvas'), null, { timeout: 40000 }).then(() => chk(true, '放完自己拿掉')).catch(() => chk(false, '放完自己拿掉'));

  // ── 6. 約到拜訪：照現在的天色放那一支，只載一支 ──
  for (const t of ['dusk', 'night']) chk(fs.existsSync(path.join(ROOT, `assets/img/real/cg/booked-${t}.mp4`)) && fs.statSync(path.join(ROOT, `assets/img/real/cg/booked-${t}.mp4`)).size < 2.2e6, `約到拜訪 ${t} 那支在、不超過 2.2MB`);
  const clip = await pg.evaluate(() => { const can = HTMLVideoElement.prototype.canPlayType; HTMLVideoElement.prototype.canPlayType = () => 'probably'; const ok = window.StreetFilm.shot(document.querySelector('#hudBar')); HTMLVideoElement.prototype.canPlayType = can; const v = document.querySelectorAll('.sf-shot'); return { ok, n: v.length, src: v[0] ? v[0].src.replace(/^.*\//, '') : '', tod: window.StreetFilm.todNow() }; });
  chk(clip.ok && clip.n === 1 && clip.src.startsWith(`booked-${clip.tod === 'night' ? 'night' : 'dusk'}.mp4`), `約到拜訪放的是現在天色那一支：${JSON.stringify(clip)}`);
  chk(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手機不撐寬');
  chk(!pg.errs.length, `沒有錯誤 ${pg.errs.join(' | ')}`);
  await ctx.close(); await br.close(); srv.close(); console.log(fail ? `${fail} 項沒過` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

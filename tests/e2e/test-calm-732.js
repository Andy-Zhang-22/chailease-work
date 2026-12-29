// 版本 732（使用者 2026/12/29「現在在使用系統上會卡卡的」）→ 736（「當我開啟名單來看時背景自動停，反之亦然」）：公司電腦（Windows）看名單時背景停、手停下來才動；Mac、手機照舊會動；⋯ → 進階 →「畫面動態」可以換，記在這台
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const PORT = 9932;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
http.createServer((rq, rs) => { const f = path.join(ROOT, rq.url === '/' ? 'index.html' : decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); rs.end(b); }); }).listen(PORT);
let fail = 0; const chk = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail += 1; };
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const REC = (i) => ({ id: String(i), source: 'A.csv', company: `假名第${i}有限公司`, aliases: [], taxId: '300000' + String(10 + i), grade: '', founded: '2018', capital: '1,500', phoneRaw: '02-2222-33' + String(10 + i), phones: [{ digits: '02222233' + String(10 + i), ext: '', note: '' }], owner: '王小明', keyman: '', industry: '', address: `新北市新莊區中正路${i}號`, city: '新北市', district: '新莊區', notesRaw: '', timeline: [], outcome: 'new', nextDate: '', lastDate: '', addedDate: '2026-09-01' });
(async () => {
  const br = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--disable-blink-features=AutomationControlled'] });   // 自動化的瀏覽器本來就不動，要當成一般瀏覽器才驗得到
  const open = async (userAgent, vp) => {
    const ctx = await br.newContext({ viewport: vp, userAgent }); await ctx.route(/\/leads\//, (r) => r.fulfill({ status: 404, body: '' })); await ctx.route(/^https:/, (r) => r.abort());
    await ctx.addInitScript('window.__forceRitual = false;');
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message));
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
    await pg.evaluate(async (r) => { await window.Store.saveRecords(r); for (const k of ['registry-auto', 'daily-feed-auto', 'auto-rebalance', 'leads-hunt']) localStorage.setItem(k, '0'); const d = new Date(); const t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; for (let i = 1; i <= 5; i += 1) await window.Store.setState({ recordId: String(i), nextDate: t, outcome: 'new', updatedAt: Date.now() }); }, Array.from({ length: 6 }, (_, i) => REC(i + 1)));
    await pg.reload(); await ready(pg); return { ctx, pg };
  };
  const ready = async (pg) => { await pg.waitForSelector('#hudBar > .sfilm.is-ready', { timeout: 20000, state: 'attached' }); await pg.waitForTimeout(3000); };
  const look = (pg) => pg.evaluate(() => { const f = document.querySelector('#hudBar > .sfilm'); const c = f.querySelector('.sf-cv'); return { lite: document.documentElement.classList.contains('is-lite'), gl: f.querySelector('.sf-gl').classList.contains('is-on'), pic: c.width > 300, loops: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations === Infinity).map((a) => a.animationName || 'waapi'), fly: !!document.querySelector('video') }; });
  const flip = async (pg, want) => { await pg.click('#btnMenu'); const t = await pg.textContent('#menu [data-act="motion"]'); chk(t.includes(want), `選單寫「${t}」`); await Promise.all([pg.waitForNavigation(), pg.evaluate(() => document.querySelector('#menu [data-act="motion"]').click())]); await ready(pg); };

  // 公司電腦（版本 736）：看名單時背景停在原地，手停下來才動
  const live = (pg, ms) => pg.waitForFunction(() => window.Rest.live, null, { timeout: ms || 40000 }).then(() => true, () => false);
  const stay = async (pg) => { for (let i = 0; i < 14; i += 1) { await pg.waitForTimeout(500); if (await pg.evaluate(() => window.Rest.live)) return false; } return true; };   // 7 秒都沒動起來
  const w = await open(WIN, { width: 1910, height: 1006 }); const pg = w.pg; await pg.waitForSelector('.rt-sheet', { timeout: 8000 }).catch(() => {}); await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('開工')); if (b) b.click(); }); await pg.waitForFunction(() => !document.querySelector('.rt-sheet'), null, { timeout: 10000 }).catch(() => {}); await pg.evaluate(() => window.Rest.stop()); await pg.waitForTimeout(300); let s = await look(pg);
  chk(await pg.evaluate(() => document.documentElement.className.includes('is-auto')) && !s.lite && s.pic && !s.gl, '公司電腦：剛動過手，風景的圖在、不叫顯示卡一直算'); chk(!s.loops.length, `剛動過手：沒有一直重複的動畫（${s.loops.slice(0, 5)}）`);
  chk(await pg.evaluate(() => { const st = document.documentElement.style; for (let i = 0; i < st.length; i += 1) if (st[i].startsWith('--art-') && /%40keyframes/.test(st.getPropertyValue(st[i]))) return false; return true; }), '公司電腦：圖裡面自己的動畫也拿掉了（版本 733）');
  chk(await live(pg), '手停下來：背景自己動起來'); await pg.waitForFunction(() => localStorage.getItem('epic-fly') && !document.querySelector('.ep-title'), null, { timeout: 20000 }).catch(() => {});
  chk(await pg.evaluate(() => !!localStorage.getItem('epic-fly') && !document.querySelector('.ep-title')), '沒在操作時補播空拍開場，播完自己收掉');
  chk(await live(pg), '開場之後背景接著動'); await pg.waitForTimeout(600); s = await look(pg); chk(s.loops.length > 0, `動起來了（${[...new Set(s.loops)]}）`);
  const cut = await pg.evaluate(() => { const at = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations === Infinity).length; const a = at(); window.dispatchEvent(new WheelEvent('wheel')); return [a, at(), window.Rest.live]; });
  chk(cut[0] > 0 && cut[1] === 0 && cut[2] === false, `一滑滾輪，當下就全部停住 ${cut}`);
  const slide = await pg.evaluate(async () => { const t = document.querySelector('.ticker-track'); const x = () => new DOMMatrix(getComputedStyle(t).transform).e; await new Promise((r) => setTimeout(r, 300)); const a = x(); await new Promise((r) => setTimeout(r, 500)); return [a, x()]; }); chk(slide[0] === slide[1] && slide[0] !== 0, `停在原地，不跳回開頭 ${slide}`);
  await live(pg); await pg.mouse.move(1300, 700); await pg.mouse.move(1310, 720); chk(!(await pg.evaluate(() => window.Rest.live)), '滑鼠在名單上移動：停'); await live(pg); await pg.mouse.move(500, 380); await pg.mouse.move(520, 390); await pg.waitForTimeout(100); chk(await pg.evaluate(() => window.Rest.live), '滑鼠在風景上晃：照樣動');
  await pg.focus('.topbar input'); await pg.keyboard.type('假'); chk(await stay(pg), '游標在搜尋欄裡：一直停著'); await pg.fill('.topbar input', ''); await pg.evaluate(() => document.activeElement.blur());
  await pg.waitForSelector('#remindBar .remind-name, #remindBar button'); await pg.evaluate(() => { const d = document.querySelector('.drawer'); d.hidden = false; }); chk(await stay(pg), '詳細頁開著：一直停著'); await pg.evaluate(() => { document.querySelector('.drawer').hidden = true; }); chk(await live(pg), '關掉、手停下來：又動起來');
  chk(await pg.evaluate(() => !document.querySelector('.sf-sign, .sf-signs')), '風景裡沒有寫公司名的路牌');
  const sel = async (want) => { await flip(pg, want); await pg.waitForTimeout(200); return look(pg); };
  s = await sel('自動'); chk(!s.lite && !(await pg.evaluate(() => window.Rest.auto)) && s.loops.length > 0, '選單按一下：一直動，重新整理後也記得');
  s = await sel('一直動'); chk(s.lite && !s.loops.length, '再按一下：一直停'); s = await sel('關'); chk(await pg.evaluate(() => window.Rest.auto), '再按一下：回到自動'); chk(!pg.errs.length, `沒有錯誤 ${pg.errs}`); await w.ctx.close();
  for (const [n, ua, vp] of [['Mac', MAC, { width: 2400, height: 1200 }], ['手機', PHONE, { width: 393, height: 852 }]]) { const m = await open(ua, vp); s = await look(m.pg); chk(!s.lite && s.loops.length > 0, `${n}：照舊會動`); chk(!m.pg.errs.length, `${n}：沒有錯誤 ${m.pg.errs}`); await m.ctx.close(); }
  await br.close(); console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

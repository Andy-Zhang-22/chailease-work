#!/usr/bin/env node
/*
 * 寫實畫法的圖檔產生器（版本 636）。在開發環境跑一次就好，網站上不會現場畫：
 *   NODE_PATH=$(npm root -g) node tools/real-art/build.js
 * 用無頭瀏覽器執行 paint.js，輸出：
 *   assets/img/real/*.webp     三格海報的背景與會動的物件（裁掉透明的邊，省記憶體）
 *   assets/js/real-data.js     圖的位置、會動的 class，以及貼紙、車、頁首這些要包進 SVG 背景圖的小圖（直接內嵌）
 * 畫法有亂數，但種子固定，每次產生的結果一樣。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const IMG = path.join(ROOT, 'assets/img/real');
const exe = process.env.PW_CHROMIUM || '';

(async () => {
  // WebGL 要開（貼紙與 3D 大道的棕櫚是用 sdf.js 算的）
  const br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await br.newPage();
  pg.on('pageerror', (e) => { console.error('畫的時候出錯：', e.message); process.exitCode = 1; });
  await pg.setContent('<!DOCTYPE html><meta charset="utf-8"><body></body>');
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'paint.js'), 'utf8') });
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'sdf.js'), 'utf8') });
  const out = await pg.evaluate(() => {
    const P = window.RealPaint;
    const enc = (cv, q) => cv.toDataURL('image/webp', q || 0.86);
    // 透明的邊裁掉：回傳裁好的圖與它在原圖的位置（單位是 SVG 座標）
    const crop = (cv, K) => {
      const c = cv.getContext('2d'); const W = cv.width; const H = cv.height; const d = c.getImageData(0, 0, W, H).data;
      let x0 = W; let y0 = H; let x1 = -1; let y1 = -1;
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (d[(y * W + x) * 4 + 3] > 3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return null;
      x0 = Math.max(0, Math.floor((x0 - 2) / K) * K); y0 = Math.max(0, Math.floor((y0 - 2) / K) * K);
      x1 = Math.min(W, Math.ceil((x1 + 3) / K) * K); y1 = Math.min(H, Math.ceil((y1 + 3) / K) * K);
      const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0; o.getContext('2d').drawImage(cv, -x0, -y0);
      return { url: enc(o), x: x0 / K, y: y0 / K, w: (x1 - x0) / K, h: (y1 - y0) / K };
    };
    const res = { scenes: {}, stickers: {}, cars: {}, top: null };
    P.setK(2);
    ['sunset', 'night', 'beach'].forEach((k) => {
      const s = P[k]();
      res.scenes[k] = { vb: s.vb, ox: s.ox || 0, w: s.w, h: s.h, bg: enc(s.bg, 0.84), layers: s.layers.map(([cls, cv, org]) => ({ cls, org: org || '', ...crop(cv, 2) })) };
    });
    P.setK(3);
    // 版本 639：九張貼紙改用 3D 算圖（sdf.js）；沒有 WebGL 才用 paint.js 畫的
    const st = P.stickers(); const S3 = window.RealSDF;
    Object.keys(st).forEach((k) => { let cv = st[k]; try { if (S3 && S3.names.includes(k)) cv = S3.render(k, 192); } catch (e) { console.error(k, e.message); } res.stickers[k] = enc(cv, 0.9); });
    try { if (S3) res.palm3d = enc(S3.render('palm', 1024), 0.86); } catch (e) { console.error('palm', e.message); }
    const cs = P.cars(); Object.keys(cs).forEach((k) => { res.cars[k] = enc(cs[k], 0.9); });
    P.setK(2);
    ['strip', 'footer'].forEach((k) => { const s = P[k](); res[k] = { w: s.w, h: s.h, bg: enc(s.bg, 0.84), layers: s.layers.map(([cls, cv, org]) => ({ cls, org: org || '', ...crop(cv, 2) })) }; });
    P.setK(3);
    const t = P.top();
    res.top = { w: t.w, h: t.h, palms: t.palms.map((p) => ({ org: p.org, ...crop(p.cv, 3) })), gulls: crop(t.gulls, 3) };
    return res;
  });
  await br.close();

  fs.mkdirSync(IMG, { recursive: true });
  for (const f of fs.readdirSync(IMG)) if (f.endsWith('.webp') && !f.startsWith('drive')) fs.unlinkSync(path.join(IMG, f));
  const save = (name, url) => {
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(IMG, name), buf);
    return `assets/img/real/${name}?v=${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8)}`;
  };
  const r = (n) => Math.round(n * 100) / 100;
  const scenes = {};
  for (const [k, s] of Object.entries(out.scenes)) {
    scenes[k] = { vb: s.vb, ox: s.ox, w: s.w, h: s.h, bg: save(`${k}-bg.webp`, s.bg), layers: s.layers.filter((l) => l.url).map((l, i) => ({ cls: l.cls, org: l.org, src: save(`${k}-${i + 1}.webp`, l.url), x: r(l.x), y: r(l.y), w: r(l.w), h: r(l.h) })) };
  }
  const top = { w: out.top.w, h: out.top.h, palms: out.top.palms.map((p) => ({ org: p.org, src: p.url, x: r(p.x), y: r(p.y), w: r(p.w), h: r(p.h) })), gulls: { src: out.top.gulls.url, x: r(out.top.gulls.x), y: r(out.top.gulls.y), w: r(out.top.gulls.w), h: r(out.top.gulls.h) } };
  const panel = (p) => ({ w: p.w, h: p.h, bg: p.bg, layers: p.layers.filter((l) => l.url).map((l) => ({ cls: l.cls, org: l.org, src: l.url, x: r(l.x), y: r(l.y), w: r(l.w), h: r(l.h) })) });
  const data = { scenes, stickers: out.stickers, cars: out.cars, top, strip: panel(out.strip), footer: panel(out.footer) };
  if (out.palm3d) data.palm3d = save('palm3d.webp', out.palm3d);
  const js = `/* 自動產生，不要手改：tools/real-art/build.js（版本 636 寫實畫法；版本 639 貼紙與 3D 大道的棕櫚改用 sdf.js 的 3D 算圖）。小圖直接內嵌，三格海報的圖在 assets/img/real/。 */\nwindow.RealData = ${JSON.stringify(data)};\n`;
  fs.writeFileSync(path.join(ROOT, 'assets/js/real-data.js'), js);
  const kb = (n) => `${Math.round(n / 1024)} KB`;
  const imgs = fs.readdirSync(IMG).reduce((a, f) => a + fs.statSync(path.join(IMG, f)).size, 0);
  console.log(`real-data.js ${kb(js.length)}；圖檔 ${fs.readdirSync(IMG).length} 張共 ${kb(imgs)}`);
})();

#!/usr/bin/env node
/*
 * 三格海濱大道的高畫質分層圖（版本 657）。在開發環境跑一次就好：
 *   NODE_PATH=$(npm root -g) node tools/real-art/build-pano.js
 * 用無頭瀏覽器（軟體 WebGL）照 pano.js 算白天／黃昏／夜晚三套，每套 back、mid、near、hero、glint×2，
 * 存成 assets/img/real/pano/<時段>-<層>.webp，尺寸記在 assets/img/real/pano/pano.json（street-film.js 讀）。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
// HD=1：電腦用的兩倍解析度那一套（800 高）→ assets/img/real/pano2x/（版本 697）
const HD = process.env.HD === '1';
const OUT = path.join(ROOT, HD ? 'assets/img/real/pano2x' : 'assets/img/real/pano');
const H = +(process.env.H || (HD ? 800 : 400)); const SPP = +(process.env.SPP || 16);
const MIDW = Math.round(48 / (0.78 * 11.7) * H);   // 中景一段＝48 公尺（8 棵棕櫚、2 支路燈）
const BACKW = Math.round(H * 9.4);
const TODS = { day: 0, dusk: 1, night: 2 };
const LAYERS = {
  back: [BACKW, H, {}], mid: [MIDW, H, { px: 48 }], near: [MIDW, H, { px: MIDW / H * 0.78 * 7.3 }],
  hero: [H, H, { seed: 3 }], glint1: [BACKW, H, { seed: 1 }], glint2: [BACKW, H, { seed: 2 }],
};
const exe = process.env.PW_CHROMIUM || '';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pano-'));
  const br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await br.newPage();
  pg.on('pageerror', (e) => { console.error('算圖出錯：', e.message); process.exitCode = 1; });
  await pg.setContent('<!DOCTYPE html><meta charset="utf-8"><body></body>');
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'pano.js'), 'utf8') });
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  for (const [tn, tod] of Object.entries(TODS)) {
    for (const [ln, [w, h, o]] of Object.entries(LAYERS)) {
      if (only.length && !only.includes(`${tn}-${ln}`) && !only.includes(tn) && !only.includes(ln)) continue;
      const layer = ln.startsWith('glint') ? 'glint' : ln;
      const t = Date.now();
      const url = await pg.evaluate(([l, td, ww, hh, oo]) => window.RealPano.render(l, td, ww, hh, oo).toDataURL('image/png'), [layer, tod, w, h, { ...o, spp: SPP }]);
      const png = path.join(tmp, `${tn}-${ln}.png`);
      fs.writeFileSync(png, Buffer.from(url.split(',')[1], 'base64'));
      const q = ln.startsWith('glint') ? '70' : '86';
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', q, '-compression_level', '6', path.join(OUT, `${tn}-${ln}.webp`)]);
      console.log(`${tn}-${ln}`, w, '×', h, Math.round((Date.now() - t) / 1000), '秒', Math.round(fs.statSync(path.join(OUT, `${tn}-${ln}.webp`)).size / 1024), 'KB');
    }
    // 版本 697：最下面「遠方的城市」那張是把天際線拉近看，從 400 高的遠景放大兩倍會糊成方塊 → 遠景另外算一張兩倍大的，只留天際線那一塊（1500×300，不用再放大）
    if (!only.length || only.includes('city') || only.includes(tn)) {
      const t = Date.now();
      const url = await pg.evaluate(([td, ww, hh, sp]) => window.RealPano.render('back', td, ww, hh, { spp: sp }).toDataURL('image/png'), [tod, BACKW * 2, H * 2, SPP]);
      const png = path.join(tmp, `${tn}-city.png`);
      fs.writeFileSync(png, Buffer.from(url.split(',')[1], 'base64'));
      const k = H / 400;
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', `crop=${Math.round(1500 * k)}:${Math.round(300 * k)}:${Math.round(2130 * k)}:${Math.round(230 * k)}`, '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', path.join(OUT, `${tn}-city.webp`)]);
      console.log(`${tn}-city`, Math.round((Date.now() - t) / 1000), '秒', Math.round(fs.statSync(path.join(OUT, `${tn}-city.webp`)).size / 1024), 'KB');
    }
  }
  await br.close();
  fs.writeFileSync(path.join(OUT, 'pano.json'), `${JSON.stringify({ h: H, backW: BACKW, midW: MIDW, heroW: H, horizon: 0.52 })}\n`);
  fs.rmSync(tmp, { recursive: true, force: true });
})();

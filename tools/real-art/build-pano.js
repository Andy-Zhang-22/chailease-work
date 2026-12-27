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
// HD=1：電腦用的兩倍解析度那一套（800 高）→ assets/img/real/pano2x/（版本 699）
const HD = process.env.HD === '1';
const OUT = path.join(ROOT, HD ? 'assets/img/real/pano2x' : 'assets/img/real/pano');
const H = +(process.env.H || (HD ? 800 : 400)); const SPP = +(process.env.SPP || 16);
const MIDW = Math.round(48 / (0.78 * 11.7) * H);   // 中景一段＝48 公尺（8 棵棕櫚、2 支路燈）
const BACKW = Math.round(H * 9.4);
const TODS = { day: 0, dusk: 1, night: 2 };
const LAYERS = {
  mid: [MIDW, H, { px: 48 }], near: [MIDW, H, { px: MIDW / H * 0.78 * 7.3 }],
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
  const want = (tn, ln) => !only.length || only.includes(`${tn}-${ln}`) || only.includes(tn) || only.includes(ln);
  const shot = async (layer, tod, w, h, o, png) => {
    const url = await pg.evaluate(([l, td, ww, hh, oo]) => window.RealPano.render(l, td, ww, hh, oo).toDataURL('image/png'), [layer, tod, w, h, { ...o, spp: SPP }]);
    fs.writeFileSync(png, Buffer.from(url.split(',')[1], 'base64'));
  };
  const webp = (args, out, q = '86') => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args, '-c:v', 'libwebp', '-quality', q, '-compression_level', '6', out]);
  const kb = (f) => Math.round(fs.statSync(f).size / 1024);
  for (const [tn, tod] of Object.entries(TODS)) {
    for (const [ln, [w, h, o]] of Object.entries(LAYERS)) {
      if (!want(tn, ln)) continue;
      const layer = ln.startsWith('glint') ? 'glint' : ln;
      const t = Date.now();
      const png = path.join(tmp, `${tn}-${ln}.png`);
      await shot(layer, tod, w, h, o, png);
      webp(['-i', png], path.join(OUT, `${tn}-${ln}.webp`), ln.startsWith('glint') ? '70' : '86');
      console.log(`${tn}-${ln}`, w, '×', h, Math.round((Date.now() - t) / 1000), '秒', kb(path.join(OUT, `${tn}-${ln}.webp`)), 'KB');
    }
    // 版本 703：遠景拆成「沒有天際線的底」＋「天際線一層」。天際線算四個階段（城市跟著這個月的拜訪進度長高，3＝長滿），
    // 每張都是整幅大小、其他地方透明，疊在底圖上位置一定對。<時段>-back＝底＋長滿的天際線（其他地方照舊用這張）。
    // 最下面「遠方的城市」是把天際線拉近看 → 同一套再算一份兩倍大的，裁天際線那一塊（city＝合好的、citybase／citysky0～3＝分開的）。
    if (want(tn, 'back') || want(tn, 'city')) {
      const t = Date.now(); const k = H / 400;
      const crop = `crop=${Math.round(1500 * k)}:${Math.round(300 * k)}:${Math.round(2130 * k)}:${Math.round(230 * k)}`;
      for (const [m, pre] of [[1, ''], [2, 'city']]) {
        const base = path.join(tmp, `${tn}-${pre}base.png`);
        await shot('base', tod, BACKW * m, H * m, {}, base);
        if (m === 1) webp(['-i', base], path.join(OUT, `${tn}-base.webp`)); else webp(['-i', base, '-vf', crop], path.join(OUT, `${tn}-citybase.webp`));
        for (let g = 0; g < 4; g++) {
          const sky = path.join(tmp, `${tn}-${pre}sky${g}.png`);
          await shot('sky', tod, BACKW * m, H * m, { grow: g / 3 }, sky);
          if (m === 1) webp(['-i', sky], path.join(OUT, `${tn}-sky${g}.webp`)); else webp(['-i', sky, '-vf', crop], path.join(OUT, `${tn}-citysky${g}.webp`));
          if (g === 3) webp(['-i', base, '-i', sky, '-filter_complex', m === 1 ? '[0][1]overlay=format=auto' : `[0][1]overlay=format=auto,${crop}`], path.join(OUT, m === 1 ? `${tn}-back.webp` : `${tn}-city.webp`));
        }
      }
      console.log(`${tn}-back／city／base／sky`, Math.round((Date.now() - t) / 1000), '秒', kb(path.join(OUT, `${tn}-back.webp`)), kb(path.join(OUT, `${tn}-sky3.webp`)), kb(path.join(OUT, `${tn}-city.webp`)), 'KB');
    }
  }
  await br.close();
  fs.writeFileSync(path.join(OUT, 'pano.json'), `${JSON.stringify({ h: H, backW: BACKW, midW: MIDW, heroW: H, horizon: 0.52 })}\n`);
  fs.rmSync(tmp, { recursive: true, force: true });
})();

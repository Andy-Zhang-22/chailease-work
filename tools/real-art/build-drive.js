#!/usr/bin/env node
/*
 * 找名單載入中的跟拍超跑影片（版本 643）。在開發環境跑一次就好：
 *   NODE_PATH=$(npm root -g) node tools/real-art/build-drive.js
 * 用無頭瀏覽器（軟體 WebGL）把 drive.js 一格一格算出來（3 秒、每秒 30 格、每格 8 個動態模糊取樣），
 * 再用 ffmpeg 壓成 assets/img/real/drive.mp4（H.264，可以無縫循環）與第一格的 drive.webp（還沒播之前、或不能播影片時顯示）。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, 'assets/img/real');
const W = 1280; const H = 144; const FPS = 30; const N = 90;
const exe = process.env.PW_CHROMIUM || '';

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'drive-'));
  const br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await br.newPage();
  pg.on('pageerror', (e) => { console.error('算圖出錯：', e.message); process.exitCode = 1; });
  await pg.setContent('<!DOCTYPE html><meta charset="utf-8"><body></body>');
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'drive.js'), 'utf8') });
  for (let i = 0; i < N; i += 1) {
    const url = await pg.evaluate(([f, fps, w, h]) => window.RealDrive.frame(f, fps, w, h).toDataURL('image/png'), [i, FPS, W, H]);
    fs.writeFileSync(path.join(tmp, `f${String(i).padStart(3, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
    if (i % 10 === 0) console.log(`第 ${i + 1}/${N} 格`);
  }
  await br.close();
  const inp = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%03d.png')];
  execFileSync('ffmpeg', [...inp, '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'film', '-crf', '23', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', '-an', path.join(OUT, 'drive.mp4')]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(tmp, 'f000.png'), '-c:v', 'libwebp', '-quality', '82', path.join(OUT, 'drive.webp')]);
  if (process.env.KEEP) console.log('格子留在', tmp); else fs.rmSync(tmp, { recursive: true, force: true });
  ['drive.mp4', 'drive.webp'].forEach((f) => console.log(f, Math.round(fs.statSync(path.join(OUT, f)).size / 1024), 'KB'));
})();

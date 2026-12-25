#!/usr/bin/env node
/*
 * 三格大道上開過去的超跑（版本 658）：用 drive.js 同一台距離場算圖的超跑，鏡頭改成正側面、只留車子（背景透明），
 * 算一張 assets/img/real/pano/car.webp（往右開；往左的由網頁鏡射）。輪框的動態模糊是算出來的。
 *   NODE_PATH=$(npm root -g) node tools/real-art/build-car.js
 */
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..'); const OUT = path.join(ROOT, 'assets/img/real/pano');
const W = 760; const H = 220; const exe = process.env.PW_CHROMIUM || '';
const sub = (s, a, b) => { if (!s.includes(a)) throw new Error(`drive.js 找不到：${a}`); return s.replace(a, b); };
(async () => {
  let src = fs.readFileSync(path.join(__dirname, 'drive.js'), 'utf8');
  src = sub(src, 'vec3 ro=vec3(carX+1.25,.74,6.4);', 'vec3 ro=vec3(carX+.9,.7,11.);');
  src = sub(src, 'vec3 ta=vec3(carX+.35,.6,0.);', 'vec3 ta=vec3(carX,.5,0.);');
  src = sub(src, 'float fl=3.15;', 'float fl=6.1;');
  src = sub(src, 'vec3 render(vec2 fc,float tm){', 'float gA;\nvec3 render(vec2 fc,float tm){ gA=0.;');
  src = sub(src, '    col=shadeCar(p,n,rd,cid,spin,sh);', '    col=shadeCar(p,n,rd,cid,spin,sh); gA=1.;');
  src = sub(src, '    acc+=c;', '    acc+=c*gA; aA+=gA;');
  src = sub(src, '  vec3 acc=vec3(0.);', '  vec3 acc=vec3(0.); float aA=0.;');
  src = sub(src, '  vec3 col=acc/8.;', '  vec3 col=acc/max(aA,1.);');
  src = sub(src, '  col+=(h2(gl_FragCoord.xy+FR*17.31)-.5)*.018;', '');
  src = sub(src, 'gl_FragColor=vec4(col,1.);', 'gl_FragColor=vec4(col,aA/8.);');
  src = sub(src, "preserveDrawingBuffer: true, antialias: false", "preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false");
  const br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await br.newPage(); pg.on('pageerror', (e) => { console.error('算圖出錯：', e.message); process.exitCode = 1; });
  await pg.setContent('<!DOCTYPE html><meta charset="utf-8"><body></body>'); await pg.addScriptTag({ content: src });
  const url = await pg.evaluate(([w, h]) => window.RealDrive.frame(7, 30, w, h).toDataURL('image/png'), [W, H]);
  await br.close();
  const png = path.join(require('os').tmpdir(), 'car-side.png'); fs.writeFileSync(png, Buffer.from(url.split(',')[1], 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '88', path.join(OUT, 'car.webp')]);
  console.log('car.webp', Math.round(fs.statSync(path.join(OUT, 'car.webp')).size / 1024), 'KB', png);
})();

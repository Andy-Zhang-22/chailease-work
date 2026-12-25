/*
 * 把全台 368 個鄉鎮市區的界線壓成一個小檔（assets/data/towns.json），給天氣在裝置上自己對「你在哪個縣市哪一區」（weather.js，版本 659）。
 *
 * 來源：npm 套件 taiwan-atlas（MIT；裡面是內政部國土測繪中心的鄉鎮市區界線，已轉成 TopoJSON）的 towns-10t.json。
 * 用法：npm pack taiwan-atlas && tar xzf taiwan-atlas-*.tgz && node tools/build-towns.mjs package/towns-10t.json
 * 行政區很少改，改制時重跑一次就好；不用排程。
 *
 * 輸出：{ v, o:[118,21], s:1000, t:[[ '新北市板橋區', [ [x0,y0,x1,y1,…], … ] ], … ] }
 *   座標＝(經度−118)×1000、(緯度−21)×1000 取整數（約 100 公尺一格）；每個環用 Douglas-Peucker 簡化（約 150 公尺）。
 *   「台」一律寫成「臺」，跟系統其他地方一致。
 */
import fs from 'node:fs';

const src = process.argv[2];
const out = process.argv[3] || new URL('../assets/data/towns.json', import.meta.url).pathname;
const topo = JSON.parse(fs.readFileSync(src, 'utf8'));
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((a) => { let x = 0; let y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const arc = (i) => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
const ring = (ids) => { const pts = []; ids.forEach((i) => { const a = arc(i); a.forEach((p, k) => { if (k || !pts.length) pts.push(p); }); }); return pts; };

function simplify(pts, tol) {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let far = -1; let fd = tol;
    const [ax, ay] = pts[a]; const [bx, by] = pts[b]; const dx = bx - ax; const dy = by - ay; const len = Math.hypot(dx, dy);   // 環頭尾同一點時改量到那一點的距離
    for (let i = a + 1; i < b; i += 1) { const d = len < 1e-9 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len; if (d > fd) { fd = d; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = (pts) => { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) s += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]); return Math.abs(s / 2); };

const TOL = 0.0015; const MIN_AREA = 2e-5;   // 約 150 公尺；小於約 0.2 平方公里的小島、飛地不留（每一區至少留最大的那一塊）
const towns = topo.objects.towns.geometries.map((g) => {
  const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  let rings = polys.map((p) => ring(p[0]));   // 只要外環；洞（別區的飛地）很少，對到兩區時取面積小的那個
  rings.sort((a, b) => area(b) - area(a));
  rings = rings.filter((r, i) => i === 0 || area(r) >= MIN_AREA).map((r) => simplify(r, TOL));
  const name = `${g.properties.COUNTYNAME}${g.properties.TOWNNAME}`.replace(/台/g, '臺');
  return [name, rings.map((r) => r.flatMap(([x, y]) => [Math.round((x - 118) * 1000), Math.round((y - 21) * 1000)]))];
}).sort((a, b) => a[0].localeCompare(b[0], 'zh-Hant'));

fs.writeFileSync(out, JSON.stringify({ v: 1, o: [118, 21], s: 1000, t: towns }));
console.log(`鄉鎮市區 ${towns.length} 個，${(fs.statSync(out).size / 1024).toFixed(0)} KB → ${out}`);

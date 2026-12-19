/*
 * 名單頁最上面三格海報的背景插畫（版本 569；使用者 2026/12/19「加入一點GTA的元素」「不只是配色」，
 * 貼了一段說明：熱帶都市、粉紫橘漸層、手繪插畫的分格海報、日落大道／夜晚霓虹／海灘）。
 * 三幅都是自己畫的通用題材（棕櫚樹、夕陽、敞篷車、城市天際線、海灘傘），粗輪廓線、色塊上色；
 * 沒有用任何遊戲的標誌、字樣、人物、畫面。純向量字串，不下載圖檔，離線也有。
 * 使用者同日：「不要黑底」→ 輪廓與夜景都用深紫，不用黑。
 */
(function () {
  const INK = '#2b1457';
  // 一棵棕櫚樹：x、樹根的 y、高、往哪邊歪、大小、葉子顏色
  const palm = (x, by, h, lean, s, leaf) => {
    const tx = x + lean; const ty = by - h;
    const trunk = `M${x},${by} Q${x + lean * 0.2},${by - h * 0.55} ${tx},${ty}`;
    let o = `<path d="${trunk}" fill="none" stroke="${INK}" stroke-width="${11 * s}" stroke-linecap="round"/><path d="${trunk}" fill="none" stroke="#9a6a48" stroke-width="${5 * s}" stroke-linecap="round"/>`;
    [[-62, 18], [-50, -22], [-14, -44], [30, -38], [60, -8], [52, 30], [-30, 34]].forEach(([dx, dy]) => {
      const ex = tx + dx * s; const ey = ty + dy * s;
      o += `<path d="M${tx},${ty} Q${tx + dx * s * 0.45},${ty + dy * s * 0.5 - 20 * s} ${ex},${ey} Q${tx + dx * s * 0.5},${ty + dy * s * 0.55 + 4 * s} ${tx},${ty}Z" fill="${leaf}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`;
    });
    return `${o}<circle cx="${tx - 3}" cy="${ty + 6}" r="${5 * s}" fill="#6b4226" stroke="${INK}" stroke-width="2.5"/>`;
  };
  // 第一格：日落大道
  const sunset = `<rect x="0" y="0" width="480" height="52" fill="#7a45d6"/><rect x="0" y="52" width="480" height="44" fill="#c9409a"/><rect x="0" y="96" width="480" height="40" fill="#ff6a75"/><rect x="0" y="136" width="480" height="36" fill="#ffa24a"/>
<circle cx="215" cy="170" r="74" fill="#ffd978" stroke="${INK}" stroke-width="4"/><rect x="130" y="128" width="170" height="6" fill="#ffa24a"/><rect x="130" y="144" width="170" height="8" fill="#ffa24a"/><rect x="130" y="160" width="170" height="10" fill="#ffa24a"/>
<path d="M0,172 L60,150 L110,172 L170,140 L230,172Z" fill="#8a3aa0" stroke="${INK}" stroke-width="3"/>
<rect x="0" y="170" width="480" height="50" fill="#5a3a8c" stroke="${INK}" stroke-width="4"/><g fill="#ffd978"><rect x="20" y="194" width="46" height="5"/><rect x="110" y="194" width="46" height="5"/><rect x="200" y="194" width="46" height="5"/><rect x="290" y="194" width="46" height="5"/><rect x="380" y="194" width="46" height="5"/></g>
${palm(58, 176, 120, 22, 1, '#17a08f')}${palm(392, 176, 96, -18, 0.85, '#17a08f')}
<g stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M236,186 L250,170 L282,166 L296,152 L330,152 L326,166 L352,170 L360,186Z" fill="#ff5c98"/><path d="M298,154 L324,154 L321,166 L288,166Z" fill="#c9ecff"/><circle cx="262" cy="188" r="10" fill="${INK}"/><circle cx="262" cy="188" r="4" fill="#e6dff5" stroke-width="0"/><circle cx="336" cy="188" r="10" fill="${INK}"/><circle cx="336" cy="188" r="4" fill="#e6dff5" stroke-width="0"/></g>`;
  // 第二格：入夜的霓虹街（深紫藍的天，不是黑）
  const WC = ['#ffd978', '#ff7fbb', '#5fe8d6', '#ffd978'];
  let blocks = ''; let wins = '';
  [[440, 96, 52], [496, 60, 44], [544, 112, 40], [588, 40, 56], [648, 88, 46], [698, 66, 50], [752, 118, 60]].forEach(([x, y, w], i) => {
    blocks += `<rect x="${x}" y="${y}" width="${w}" height="${190 - y}" fill="${i % 2 ? '#5b3fb8' : '#6a4fd0'}" stroke="${INK}" stroke-width="4"/>`;
    for (let yy = y + 10; yy < 170; yy += 16) for (let xx = x + 8; xx < x + w - 8; xx += 13) if ((xx * 7 + yy * 3 + i) % 5 < 3) wins += `<rect x="${xx}" y="${yy}" width="6" height="8" fill="${WC[(xx + yy + i) % 4]}"/>`;
  });
  const night = `<rect x="420" y="0" width="420" height="80" fill="#4a35b0"/><rect x="420" y="80" width="420" height="60" fill="#7a3fc0"/><rect x="420" y="140" width="420" height="50" fill="#c9409a"/>
<circle cx="770" cy="38" r="20" fill="#fff3c4" stroke="${INK}" stroke-width="3"/><g fill="#fff"><circle cx="470" cy="24" r="2"/><circle cx="540" cy="40" r="1.6"/><circle cx="660" cy="20" r="2"/><circle cx="720" cy="52" r="1.6"/><circle cx="610" cy="14" r="1.4"/></g>
${blocks}${wins}
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="596" y="52" width="40" height="30" rx="3" stroke="#ff7fbb" stroke-width="7" opacity=".4"/><rect x="596" y="52" width="40" height="30" rx="3" stroke="#ffc1e0" stroke-width="3"/><path d="M606,74 q-4,-12 8,-14 m6,14 q4,-12 -8,-14" stroke="#9ffbec" stroke-width="3"/></g>
<rect x="420" y="188" width="420" height="32" fill="#4a2f8f" stroke="${INK}" stroke-width="4"/><g stroke-width="4" stroke-linecap="round"><path d="M470,200 h60" stroke="#ff7fbb"/><path d="M560,208 h80" stroke="#5fe8d6"/><path d="M670,200 h50" stroke="#ffd978"/><path d="M740,209 h50" stroke="#ff7fbb"/></g>`;
  // 第三格：白天的海灘
  const beach = `<rect x="780" y="0" width="420" height="124" fill="#8adcf2"/><circle cx="900" cy="44" r="24" fill="#ffd978" stroke="${INK}" stroke-width="4"/>
<path d="M990,58 q8,-22 30,-12 q18,-16 34,2 q22,-2 20,16 h-92 q-6,-4 8,-6Z" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
<rect x="780" y="120" width="420" height="44" fill="#22bdb6" stroke="${INK}" stroke-width="4"/><g fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"><path d="M830,136 q12,-8 24,0 t24,0"/><path d="M940,148 q12,-8 24,0 t24,0"/><path d="M1060,136 q12,-8 24,0 t24,0"/></g>
<path d="M780,160 q120,-14 240,0 t200,-2 V220 H780Z" fill="#ffe6b3" stroke="${INK}" stroke-width="4"/>
<g stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M930,196 L946,128" fill="none"/><path d="M890,138 A58,48 0 0 1 1002,132Z" fill="#ff5c98"/><path d="M925,134 A58,48 0 0 1 966,130 L946,128Z" fill="#fff"/><rect x="960" y="186" width="56" height="12" rx="3" fill="#ffa24a" transform="rotate(-8 988 192)"/></g>
${palm(1130, 176, 118, -26, 1, '#2bb37a')}`;
  const svg = (viewBox, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${inner}</svg>`;
  window.HudArt = {
    sunset: svg('0 0 440 220', sunset),
    night: svg('430 0 390 220', night),
    beach: svg('800 0 400 220', beach),
  };
})();

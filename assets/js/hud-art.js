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
    // 版本 576：包一層，三格海報裡的樹會輕輕搖（app.css .fx-sway；當背景圖用的不會動）
    return `<g class="fx-sway" style="transform-origin:${x}px ${by}px">${o}<circle cx="${tx - 3}" cy="${ty + 6}" r="${5 * s}" fill="#6b4226" stroke="${INK}" stroke-width="2.5"/></g>`;
  };
  // 第一格：日落大道
  const sunset = `<rect x="0" y="0" width="480" height="52" fill="#7a45d6"/><rect x="0" y="52" width="480" height="44" fill="#c9409a"/><rect x="0" y="96" width="480" height="40" fill="#ff6a75"/><rect x="0" y="136" width="480" height="36" fill="#ffa24a"/>
<circle cx="215" cy="170" r="74" fill="#ffd978" stroke="${INK}" stroke-width="4"/><rect x="130" y="128" width="170" height="6" fill="#ffa24a"/><rect x="130" y="144" width="170" height="8" fill="#ffa24a"/><rect x="130" y="160" width="170" height="10" fill="#ffa24a"/>
<path d="M0,172 L60,150 L110,172 L170,140 L230,172Z" fill="#8a3aa0" stroke="${INK}" stroke-width="3"/>
<rect x="0" y="170" width="480" height="50" fill="#5a3a8c" stroke="${INK}" stroke-width="4"/><g fill="#ffd978"><rect x="20" y="194" width="46" height="5"/><rect x="110" y="194" width="46" height="5"/><rect x="200" y="194" width="46" height="5"/><rect x="290" y="194" width="46" height="5"/><rect x="380" y="194" width="46" height="5"/></g>
<g class="fx-bird" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"><path d="M40,36 q6,-7 12,0 q6,-7 12,0"/><path d="M78,56 q5,-6 10,0 q5,-6 10,0"/><path d="M12,62 q4,-5 8,0 q4,-5 8,0"/></g>
${palm(58, 176, 120, 22, 1, '#17a08f')}${palm(392, 176, 96, -18, 0.85, '#17a08f')}
<g class="fx-car" stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M236,186 L250,170 L282,166 L296,152 L330,152 L326,166 L352,170 L360,186Z" fill="#ff5c98"/><path d="M298,154 L324,154 L321,166 L288,166Z" fill="#c9ecff"/><circle cx="262" cy="188" r="10" fill="${INK}"/><circle cx="262" cy="188" r="4" fill="#e6dff5" stroke-width="0"/><circle cx="336" cy="188" r="10" fill="${INK}"/><circle cx="336" cy="188" r="4" fill="#e6dff5" stroke-width="0"/></g>`;
  // 第二格：入夜的霓虹街（深紫藍的天，不是黑）
  const WC = ['#ffd978', '#ff7fbb', '#5fe8d6', '#ffd978'];
  let blocks = ''; let wins = '';
  [[440, 96, 52], [496, 60, 44], [544, 112, 40], [588, 40, 56], [648, 88, 46], [698, 66, 50], [752, 118, 60]].forEach(([x, y, w], i) => {
    blocks += `<rect x="${x}" y="${y}" width="${w}" height="${190 - y}" fill="${i % 2 ? '#5b3fb8' : '#6a4fd0'}" stroke="${INK}" stroke-width="4"/>`;
    for (let yy = y + 10; yy < 170; yy += 16) for (let xx = x + 8; xx < x + w - 8; xx += 13) if ((xx * 7 + yy * 3 + i) % 5 < 3) wins += `<rect x="${xx}" y="${yy}" width="6" height="8" fill="${WC[(xx + yy + i) % 4]}"/>`;
  });
  const night = `<rect x="420" y="0" width="420" height="80" fill="#4a35b0"/><rect x="420" y="80" width="420" height="60" fill="#7a3fc0"/><rect x="420" y="140" width="420" height="50" fill="#c9409a"/>
<circle class="fx-glow" cx="770" cy="38" r="30" fill="#fff3c4" opacity=".28"/><circle cx="770" cy="38" r="20" fill="#fff3c4" stroke="${INK}" stroke-width="3"/><path class="fx-shoot" d="M716,8 l-40,16" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><g class="fx-stars" fill="#fff"><circle cx="500" cy="52" r="1.8"/><circle cx="578" cy="26" r="2.2"/><circle cx="690" cy="34" r="1.8"/><circle cx="808" cy="18" r="2"/><circle cx="470" cy="24" r="2"/><circle cx="540" cy="40" r="1.6"/><circle cx="660" cy="20" r="2"/><circle cx="720" cy="52" r="1.6"/><circle cx="610" cy="14" r="1.4"/></g>
${blocks}${wins}
<g class="fx-neon" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="596" y="52" width="40" height="30" rx="3" stroke="#ff7fbb" stroke-width="7" opacity=".4"/><rect x="596" y="52" width="40" height="30" rx="3" stroke="#ffc1e0" stroke-width="3"/><path d="M606,74 q-4,-12 8,-14 m6,14 q4,-12 -8,-14" stroke="#9ffbec" stroke-width="3"/></g>
<rect x="420" y="188" width="420" height="32" fill="#4a2f8f" stroke="${INK}" stroke-width="4"/><g stroke-width="4" stroke-linecap="round"><path d="M470,200 h60" stroke="#ff7fbb"/><path d="M560,208 h80" stroke="#5fe8d6"/><path d="M670,200 h50" stroke="#ffd978"/><path d="M740,209 h50" stroke="#ff7fbb"/></g>`;
  // 第三格：白天的海灘
  const beach = `<rect x="780" y="0" width="420" height="124" fill="#8adcf2"/><circle cx="900" cy="44" r="24" fill="#ffd978" stroke="${INK}" stroke-width="4"/>
<path class="fx-cloud" d="M990,58 q8,-22 30,-12 q18,-16 34,2 q22,-2 20,16 h-92 q-6,-4 8,-6Z" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
<rect x="780" y="120" width="420" height="44" fill="#22bdb6" stroke="${INK}" stroke-width="4"/><g class="fx-wave" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"><path d="M830,136 q12,-8 24,0 t24,0"/><path d="M940,148 q12,-8 24,0 t24,0"/><path d="M1060,136 q12,-8 24,0 t24,0"/></g>
<path d="M780,160 q120,-14 240,0 t200,-2 V220 H780Z" fill="#ffe6b3" stroke="${INK}" stroke-width="4"/>
<g stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M930,196 L946,128" fill="none"/><path d="M890,138 A58,48 0 0 1 1002,132Z" fill="#ff5c98"/><path d="M925,134 A58,48 0 0 1 966,130 L946,128Z" fill="#fff"/><rect x="960" y="186" width="56" height="12" rx="3" fill="#ffa24a" transform="rotate(-8 988 192)"/></g>
<g class="fx-crab"><g class="fx-crab-hop" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1034,204 l-7,5 M1037,207 l-5,7 M1058,204 l7,5 M1055,207 l5,7 M1036,198 l-7,-6 M1056,198 l7,-6" fill="none"/><circle cx="1027" cy="190" r="3.5" fill="#ff5c98"/><circle cx="1065" cy="190" r="3.5" fill="#ff5c98"/><ellipse cx="1046" cy="202" rx="12" ry="8" fill="#ff5c98"/><path d="M1042,194 v-5 M1050,194 v-5" fill="none"/><circle cx="1042" cy="188" r="1.6" fill="${INK}" stroke-width="0"/><circle cx="1050" cy="188" r="1.6" fill="${INK}" stroke-width="0"/></g></g>
${palm(1130, 176, 118, -26, 1, '#2bb37a')}`;
  /*
   * 版本 575：使用者 2026/12/19「有圖案的地方怎麼只有上面有，能多放一些圖，讓我的系統快樂一點」。
   * 多畫幾張小貼紙與小場景（一樣自己畫、亮底、深紫輪廓），當成各區塊的背景圖：頁首、分頁列、
   * 「今天要打」標題旁、新名單那一行、行事曆、詳細頁最上面、空白畫面、每一頁最底下、頁面底紋。
   * 全部走 CSS 背景（變數 --art-*），不佔名單的位置、不擋字與按鈕；樣式在 app.css 最後一段。
   */
  const O = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
  const face = (cx, cy) => `<g fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"><path d="M${cx - 7},${cy - 2} v3 M${cx + 7},${cy - 2} v3"/><path d="M${cx - 6},${cy + 6} q6,6 12,0"/></g>`;
  const STICKERS = {
    // 太陽（笑臉）
    sun: `<g ${O}><g class="a-spin" stroke-width="4"><path d="M32,3 v8 M32,53 v8 M3,32 h8 M53,32 h8 M11,11 l6,6 M47,47 l6,6 M53,11 l-6,6 M11,53 l6,-6" stroke="#ff8a3c"/></g><circle cx="32" cy="32" r="17" fill="#ffd978"/></g>${face(32, 31)}<circle cx="22" cy="37" r="3" fill="#ff9db8"/><circle cx="42" cy="37" r="3" fill="#ff9db8"/>`,
    // 海灘球
    ball: `<g ${O}><circle cx="32" cy="32" r="25" fill="#fff"/><path d="M32,7 Q14,22 20,54 A25,25 0 0 1 7,32 A25,25 0 0 1 32,7Z" fill="#ff5c98"/><path d="M32,7 Q52,20 46,53 A25,25 0 0 0 57,32 A25,25 0 0 0 32,7Z" fill="#22bdb6"/><path d="M32,7 Q26,30 33,57 Q40,30 32,7Z" fill="#ffd978"/><circle cx="32" cy="8" r="3.5" fill="#fff"/></g>`,
    // 冰棒
    pop: `<g ${O}><rect x="28" y="40" width="8" height="20" rx="3" fill="#e9c08f"/><path d="M17,22 a15,15 0 0 1 30,0 v22 a4,4 0 0 1 -4,4 h-22 a4,4 0 0 1 -4,-4Z" fill="#ff7fbb"/><path d="M17,30 h30 v14 a4,4 0 0 1 -4,4 h-22 a4,4 0 0 1 -4,-4Z" fill="#ffd978"/><path d="M40,8 l8,-2 l-2,8" fill="#fff"/></g>${face(32, 34)}`,
    // 太陽眼鏡
    shades: `<g ${O}><path d="M4,24 h56" fill="none" stroke-width="4"/><path d="M6,24 h22 v8 a11,11 0 0 1 -22,0Z" fill="#7a45d6"/><path d="M36,24 h22 v8 a11,11 0 0 1 -22,0Z" fill="#ff5c98"/><path d="M28,27 q4,-4 8,0" fill="none"/><path d="M11,29 l6,6 M41,29 l6,6" stroke="#fff" stroke-width="2.5"/></g><g class="a-tw" fill="#ffd978" stroke="${INK}" stroke-width="2"><path d="M50,46 l2,5 l5,2 l-5,2 l-2,5 l-2,-5 l-5,-2 l5,-2Z"/></g>`,
    // 椰子飲料
    drink: `<g ${O}><path d="M36,26 L46,4" fill="none" stroke="#ff5c98" stroke-width="4"/><path d="M14,14 A14,10 0 0 1 40,12 L27,16Z" fill="#ffa24a"/><path d="M27,16 V28" fill="none"/><circle cx="32" cy="40" r="20" fill="#9a6a48"/><ellipse cx="32" cy="27" rx="13" ry="5" fill="#fff6dc"/></g>${face(32, 42)}`,
    // 紅鶴泳圈
    flamingo: `<g ${O}><ellipse cx="32" cy="46" rx="26" ry="12" fill="#ff7fbb"/><ellipse cx="32" cy="44" rx="11" ry="4.5" fill="#8adcf2"/><path d="M14,44 C8,30 22,26 20,16 C19,8 30,6 32,14" fill="none" stroke-width="10"/><path d="M14,44 C8,30 22,26 20,16 C19,8 30,6 32,14" fill="none" stroke="#ff7fbb" stroke-width="5"/><path d="M30,12 l10,3 l-8,5Z" fill="#ffd978"/><circle cx="25" cy="12" r="1.6" fill="${INK}" stroke-width="0"/></g>`,
    // 衝浪板
    surf: `<g ${O}><g transform="rotate(24 32 32)"><path d="M32,2 C46,16 46,48 32,62 C18,48 18,16 32,2Z" fill="#fff"/><path d="M21,24 h22 v6 h-22Z" fill="#ff5c98"/><path d="M20.500,33 h23 v6 h-23Z" fill="#22bdb6"/><path d="M32,3 V61" fill="none" stroke-width="2"/></g><path class="a-wv" d="M4,56 q7,-7 14,0 t14,0" fill="none" stroke="#22bdb6" stroke-width="4"/></g>`,
    // 海灘傘＋躺椅（放假用）
    umbrella: `<g ${O}><path d="M30,58 L34,14" fill="none"/><path d="M6,30 A28,24 0 0 1 60,24Z" fill="#ff5c98"/><path d="M22,27 A28,24 0 0 1 44,25 L34,14Z" fill="#fff"/><path d="M38,54 l18,-8 M40,60 h18 M44,54 v6 M54,48 v12" fill="none" stroke-width="3.5" stroke="${INK}"/><path d="M2,60 h30" fill="none" stroke="#ffa24a" stroke-width="4"/></g>`,
    // 小棕櫚島
    island: `<g ${O}><path d="M6,54 q26,-16 52,0Z" fill="#ffe6b3"/></g><g transform="translate(-6 0)">${palm(38, 50, 30, 6, 0.42, '#2bb37a')}</g><path d="M2,58 q7,-6 14,0 t14,0 t14,0 t14,0" fill="none" stroke="#22bdb6" stroke-width="4" stroke-linecap="round"/>`,
  };
  const DAY = ['umbrella', 'sun', 'ball', 'pop', 'drink', 'surf', 'flamingo'];   // 週日～週六各一張
  /*
   * 版本 577（使用者 2026/12/19「我覺得小動態的物件有點少，能在加一些嗎」）：當背景圖的這些也會動。
   * 背景圖吃不到頁面的 CSS，所以動態寫在每張 SVG 自己的 <style> 裡；裝置設了「減少動態效果」就全部不動。
   */
  // 自動化的瀏覽器（後台每天用無頭瀏覽器跑網站挑名單、CI 測試）不放動態：一直重畫會拖慢它們，等固定秒數的步驟就會來不及
  const AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver && !window.__forceMotion;
  const ANIM = AUTO ? '' : `<style>
.fx-sway{animation:sw 4.6s ease-in-out infinite alternate}@keyframes sw{from{transform:rotate(-2.4deg)}to{transform:rotate(2.8deg)}}
.a-bob{animation:bob 1.7s ease-in-out infinite alternate}@keyframes bob{to{transform:translateY(-3px)}}
.a-spin{transform-origin:32px 32px;animation:spin 16s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
.a-roll{transform-origin:32px 32px;animation:roll 2.6s ease-in-out infinite alternate}@keyframes roll{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
.a-tilt{transform-origin:32px 44px;animation:tilt 3.2s ease-in-out infinite alternate}@keyframes tilt{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}
.a-um{transform-origin:32px 58px;animation:tilt 3.8s ease-in-out infinite alternate}
.a-wv{animation:wv 3.2s ease-in-out infinite alternate}@keyframes wv{from{transform:translateX(-6px)}to{transform:translateX(6px)}}
.a-drift{animation:drift 24s ease-in-out infinite alternate}@keyframes drift{from{transform:translateX(-30px)}to{transform:translateX(50px)}}
.a-sail{animation:sail 40s ease-in-out infinite alternate}@keyframes sail{from{transform:translateX(-300px)}to{transform:translateX(60px)}}
.a-sail2{animation:sail2 18s ease-in-out infinite alternate}@keyframes sail2{from{transform:translateX(-46px)}to{transform:translateX(26px)}}
.a-tw{animation:tw 1.5s ease-in-out infinite alternate}@keyframes tw{to{opacity:.2}}
.a-fly{animation:fly 15s linear infinite}@keyframes fly{from{transform:translateX(-70px)}to{transform:translateX(110px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`.replace(/\n/g, '');
  const MOVE = { sun: '', ball: 'a-roll', pop: 'a-bob', shades: 'a-tilt', drink: 'a-bob', flamingo: 'a-bob', surf: 'a-tilt', umbrella: 'a-um', island: '' };
  const box = (w, h, inner, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${extra || ''}>${ANIM}${inner}</svg>`;
  const moving = (k) => `<g class="${MOVE[k] || ''}">${STICKERS[k]}</g>`;
  const sticker = (k) => box(64, 64, moving(k));
  const at = (k, x, y, s, rot) => `<g transform="translate(${x} ${y}) scale(${s})${rot ? ` rotate(${rot} 32 32)` : ''}">${moving(k)}</g>`;
  // 白色剪影的棕櫚樹（頁首用，疊在夕陽漸層上）
  const palmW = (x, by, h, lean, s) => {
    const tx = x + lean; const ty = by - h;
    let o = `<path d="M${x},${by} Q${x + lean * 0.2},${by - h * 0.55} ${tx},${ty}" fill="none" stroke-width="${4 * s}" stroke-linecap="round"/>`;
    [[-30, 10], [-25, -10], [-7, -20], [15, -18], [30, -3], [26, 14]].forEach(([dx, dy]) => {
      o += `<path d="M${tx},${ty} Q${tx + dx * s * 0.5},${ty + dy * s * 0.5 - 9 * s} ${tx + dx * s},${ty + dy * s}" fill="none" stroke-width="${4.5 * s}" stroke-linecap="round"/>`;
    });
    return `<g class="fx-sway" style="transform-origin:${x}px ${by}px">${o}</g>`;
  };
  const top = box(300, 60, `<g stroke="#fff" fill="none" opacity=".34">${palmW(40, 62, 40, 8, 1)}${palmW(84, 62, 28, -6, 0.75)}${palmW(232, 62, 34, 6, 0.9)}${palmW(272, 62, 44, -9, 1.05)}<path class="a-fly" d="M176,14 q5,-5 10,0 q5,-5 10,0 M206,24 q4,-4 8,0 q4,-4 8,0 M150,30 q3,-3 6,0 q3,-3 6,0" stroke-width="2.2" stroke-linecap="round"/></g>`);
  // 分頁列右邊：一小排探出來的東西
  const tabs = box(220, 48, `${at('island', 150, 4, 0.72)}${at('flamingo', 96, 10, 0.6)}${at('ball', 58, 22, 0.42, -12)}<g ${O}><path d="M206,48 a16,16 0 0 0 -32,0" fill="#ffd978" transform="translate(12 0)"/></g>`);
  // 詳細頁最上面：一條迷你夕陽海景
  const strip = box(360, 48, `<defs><clipPath id="c"><rect x="2" y="2" width="356" height="44"/></clipPath></defs><g clip-path="url(#c)"><rect width="360" height="16" fill="#ffd0e4"/><rect y="16" width="360" height="12" fill="#ffc2a6"/><rect y="28" width="360" height="8" fill="#ffd978"/><circle cx="118" cy="36" r="19" fill="#ff8a3c" stroke="${INK}" stroke-width="3"/><rect y="34" width="360" height="14" fill="#22bdb6" stroke="${INK}" stroke-width="3"/><g class="a-wv" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"><path d="M40,42 q6,-4 12,0 t12,0 M150,41 q6,-4 12,0 t12,0 M286,42 q6,-4 12,0 t12,0"/></g><g class="a-sail2" ${O}><path d="M196,36 l22,0 l-5,7 h-12Z" fill="#ff5c98"/><path d="M207,36 V14 l14,18Z" fill="#fff"/></g><path d="M236,48 q40,-18 124,-6 V48Z" fill="#ffe6b3" stroke="${INK}" stroke-width="3"/>${palm(318, 44, 30, -8, 0.36, '#2bb37a')}${palm(26, 50, 34, 8, 0.4, '#17a08f')}<g class="a-fly" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"><path d="M60,10 q4,-4 8,0 q4,-4 8,0 M250,8 q3,-3 6,0 q3,-3 6,0"/></g></g><rect x="1.500" y="1.500" width="357" height="45" fill="none" stroke="${INK}" stroke-width="3"/>`);
  // 每一頁最底下：一整條海灘
  const footer = box(1120, 120, `<circle cx="560" cy="92" r="52" fill="#ffd978" stroke="${INK}" stroke-width="4"/><g fill="#ffa24a"><rect x="500" y="62" width="120" height="5"/><rect x="496" y="76" width="128" height="6"/></g>${face(560, 52)}
<path class="a-drift" d="M300,34 q8,-20 28,-10 q16,-14 30,2 q20,-2 18,14 h-84 q-6,-4 8,-6Z" fill="#fff" ${O}/><path class="a-drift" style="animation-duration:31s;animation-direction:alternate-reverse" d="M760,26 q6,-14 20,-8 q12,-10 22,2 q14,-2 12,10 h-60 q-4,-2 6,-4Z" fill="#fff" ${O}/>
<rect x="-10" y="84" width="1140" height="22" fill="#22bdb6" stroke="${INK}" stroke-width="4"/><g class="a-wv" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"><path d="M90,96 q10,-7 20,0 t20,0 M360,95 q10,-7 20,0 t20,0 M660,96 q10,-7 20,0 t20,0 M930,95 q10,-7 20,0 t20,0"/></g>
<g class="a-sail" ${O}><path d="M426,84 h44 l-9,12 h-26Z" fill="#ff5c98"/><path d="M448,84 V50 l22,28Z" fill="#fff"/><path d="M448,84 V56 l-16,22Z" fill="#ffd978"/></g>
<path d="M-10,104 q140,-14 290,0 t290,-2 t290,2 t280,-4 V124 H-10Z" fill="#ffe6b3" stroke="${INK}" stroke-width="4"/>
${palm(70, 108, 82, 16, 0.72, '#17a08f')}${palm(1052, 108, 88, -18, 0.76, '#2bb37a')}${palm(984, 110, 56, 10, 0.5, '#17a08f')}
${at('umbrella', 190, 52, 0.95)}${at('ball', 286, 84, 0.46, 14)}${at('flamingo', 690, 62, 0.74)}${at('surf', 838, 52, 0.9, 20)}${at('drink', 902, 80, 0.5)}
<g class="a-tw" fill="#ffd978" stroke="${INK}" stroke-width="2"><path d="M620,106 l2,5 l5,2 l-5,2 l-2,5 l-2,-5 l-5,-2 l5,-2Z"/><path d="M380,108 l1.500,4 l4,1.500 l-4,1.500 l-1.500,4 l-1.500,-4 l-4,-1.500 l4,-1.500Z"/></g>`, 'preserveAspectRatio="xMidYMax slice"');
  // 頁面底紋：很淡的小圖（只在區塊之間的空隙看得到）
  const P = '#f2e4e9';
  const pattern = box(168, 168, `<g fill="none" stroke="${P}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="30" cy="30" r="9"/><path d="M30,12 v5 M30,43 v5 M12,30 h5 M43,30 h5 M17,17 l4,4 M39,39 l4,4 M43,17 l-4,4 M17,43 l4,-4"/><path d="M96,44 q8,-8 16,0 t16,0 M100,54 q8,-8 16,0 t16,0"/><path d="M46,126 q2,-16 8,-28 M54,98 q-12,-6 -18,4 M54,98 q-4,-12 -16,-8 M54,98 q6,-12 16,-6 M54,98 q12,-2 16,8 M54,98 q2,8 -2,14"/><path d="M126,108 l3,8 l8,3 l-8,3 l-3,8 l-3,-8 l-8,-3 l8,-3Z"/><circle cx="140" cy="18" r="3"/><circle cx="84" cy="150" r="3"/></g>`);
  /*
   * 版本 579（使用者 2026/12/19「名單頁那邊呢」、貼公司卡片與詳細頁「這邊呢？」、
   * 「找名單那頁再載入時也加個東西讓他跑」「感覺有在努力加載中」）。
   * 卡片與詳細頁的是墊在字後面的淡色小圖（粉彩，字照樣讀得清楚），載入用的是一條會跑的公路。
   */
  const PK = '#f6d3e3'; const TL = '#c4ece6'; const YL = '#ffe6ad'; const PL = '#e2d6f7'; const LN = '#e6c6d8';
  const L = `stroke="${LN}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
  const softPalm = (x, by, h, lean, s) => {
    const tx = x + lean; const ty = by - h;
    let o = `<path d="M${x},${by} Q${x + lean * 0.2},${by - h * 0.55} ${tx},${ty}" fill="none" stroke="${LN}" stroke-width="${6 * s}" stroke-linecap="round"/>`;
    [[-30, 10], [-25, -10], [-7, -20], [15, -18], [30, -3], [26, 14]].forEach(([dx, dy]) => {
      o += `<path d="M${tx},${ty} Q${tx + dx * s * 0.45},${ty + dy * s * 0.5 - 10 * s} ${tx + dx * s},${ty + dy * s} Q${tx + dx * s * 0.5},${ty + dy * s * 0.55 + 3 * s} ${tx},${ty}Z" fill="${TL}" ${L}/>`;
    });
    return `<g class="fx-sway" style="transform-origin:${x}px ${by}px">${o}</g>`;
  };
  const softWave = (y, c) => `<path class="a-wv" d="M-10,${y} q7,-6 14,0 t14,0 t14,0 t14,0 t14,0 t14,0" fill="none" stroke="${c || TL}" stroke-width="3" stroke-linecap="round"/>`;
  const card1 = box(64, 64, `<path d="M18,62 q22,-12 48,-2 V66 H18Z" fill="${YL}" ${L}/>${softPalm(46, 58, 36, -8, 0.62)}${softWave(61)}`);
  const card2 = box(64, 64, `<g class="a-spin" style="transform-origin:40px 42px" stroke="${YL}" stroke-width="3.5" stroke-linecap="round"><path d="M40,16 v7 M40,61 v7 M14,42 h7 M59,42 h7 M22,24 l5,5 M53,55 l5,5 M58,24 l-5,5 M22,60 l5,-5"/></g><circle cx="40" cy="42" r="13" fill="${YL}" ${L}/>${softWave(58, PK)}${softWave(63)}`);
  const card3 = box(64, 64, `<g class="a-bob"><path d="M24,48 h30 l-7,9 h-17Z" fill="${PK}" ${L}/><path d="M39,48 V20 l16,22Z" fill="#fff" ${L}/><path d="M39,48 V26 l-11,16Z" fill="${PL}" ${L}/></g>${softWave(59)}${softWave(64, PL)}`);
  const drawer = box(220, 200, `<g opacity=".72"><circle cx="70" cy="150" r="40" fill="${YL}" ${L}/><g class="a-fly" fill="none" stroke="${LN}" stroke-width="2.5" stroke-linecap="round"><path d="M40,60 q6,-6 12,0 q6,-6 12,0 M76,84 q5,-5 10,0 q5,-5 10,0 M20,96 q4,-4 8,0 q4,-4 8,0"/></g><path class="a-drift" d="M96,44 q6,-16 22,-8 q12,-10 22,2 q16,-2 14,12 h-64 q-4,-4 6,-6Z" fill="#fff" ${L}/><path d="M60,196 q70,-30 170,-6 V204 H60Z" fill="${YL}" ${L}/>${softPalm(168, 188, 124, -22, 1.5)}${softPalm(120, 192, 70, 12, 0.9)}<g transform="translate(0 0)">${softWave(184)}</g><g transform="translate(-40 10)">${softWave(184, PK)}</g></g>`);
  // 載入中：一條會跑的公路（車子在開、輪子轉、路面與棕櫚樹往後跑、排氣一朵一朵）
  const wheel = (cx) => `<g class="l-wheel" style="transform-origin:${cx}px 51px"><circle cx="${cx}" cy="51" r="7.500" fill="${INK}"/><circle cx="${cx}" cy="51" r="3" fill="#e6dff5"/><path d="M${cx - 6},51 h12 M${cx},45 v12" stroke="#e6dff5" stroke-width="1.5"/></g>`;
  const load = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 64" preserveAspectRatio="xMidYMid slice"><style>${AUTO ? '*{animation:none!important}' : ''}
.l-road{animation:lr .5s linear infinite}@keyframes lr{to{transform:translateX(-48px)}}
.l-far{animation:lf 3.2s linear infinite}@keyframes lf{to{transform:translateX(-180px)}}
.l-wheel{animation:lw .45s linear infinite}@keyframes lw{to{transform:rotate(360deg)}}
.l-car{animation:lc .22s ease-in-out infinite alternate}@keyframes lc{to{transform:translateY(-1.6px)}}
.l-puff{animation:lp .9s ease-out infinite}@keyframes lp{from{transform:translate(0,0) scale(.4);opacity:.9}to{transform:translate(-46px,-10px) scale(1.5);opacity:0}}
.l-sun{transform-origin:300px 20px;animation:ls 9s linear infinite}@keyframes ls{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style><rect width="360" height="26" fill="#ffd0e4"/><rect y="26" width="360" height="14" fill="#ffc2a6"/><rect y="40" width="360" height="8" fill="#ffd978"/>
<g class="l-sun" stroke="#ff8a3c" stroke-width="3" stroke-linecap="round"><path d="M300,2 v6 M300,32 v6 M282,20 h6 M312,20 h6 M287,7 l4,4 M309,29 l4,4 M313,7 l-4,4 M287,33 l4,-4"/></g><circle cx="300" cy="20" r="10" fill="#ffd978" stroke="${INK}" stroke-width="2.5"/>
<g class="l-far">${[30, 120, 210, 300, 390, 480].map((x, i) => palm(x, 50, 30 + (i % 2) * 8, i % 2 ? -6 : 7, 0.34, i % 2 ? '#2bb37a' : '#17a08f').replace('class="fx-sway"', '')).join('')}</g>
<rect y="46" width="360" height="18" fill="#5a3a8c" stroke="${INK}" stroke-width="3"/><g class="l-road" fill="#ffd978">${[0, 48, 96, 144, 192, 240, 288, 336, 384].map((x) => `<rect x="${x}" y="54" width="24" height="3"/>`).join('')}</g>
<g fill="#fff" stroke="${INK}" stroke-width="1.5"><circle class="l-puff" style="transform-origin:128px 48px" cx="128" cy="48" r="5"/><circle class="l-puff" style="transform-origin:128px 48px;animation-delay:-.45s" cx="128" cy="48" r="5"/></g>
<g class="l-car"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M132,50 L143,36 L168,33 L179,22 L206,22 L203,33 L224,36 L230,50Z" fill="#ff5c98"/><path d="M181,24 L202,24 L199,33 L172,33Z" fill="#c9ecff"/></g>${wheel(152)}${wheel(212)}</g></svg>`.replace(/\n/g, '');
  // 沿著「今天要打」外框上緣開的小車
  const mini = box(46, 22, `<style>${AUTO ? '*{animation:none!important}' : ''}.w{animation:mw .5s linear infinite}@keyframes mw{to{transform:rotate(360deg)}}.c{animation:mc .25s ease-in-out infinite alternate}@keyframes mc{to{transform:translateY(-1px)}}</style><g class="c" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"><path d="M2,16 L8,9 L20,7 L25,2 L37,2 L36,7 L43,9 L45,16Z" fill="#ff5c98"/><path d="M26,3.500 L35,3.500 L34,7 L22,7Z" fill="#c9ecff"/></g><g class="w" style="transform-origin:12px 17px"><circle cx="12" cy="17" r="4" fill="${INK}"/><path d="M9,17 h6" stroke="#e6dff5" stroke-width="1.4"/></g><g class="w" style="transform-origin:35px 17px"><circle cx="35" cy="17" r="4" fill="${INK}"/><path d="M32,17 h6" stroke="#e6dff5" stroke-width="1.4"/></g>`);
  /*
   * 系統自己的吉祥物「旺來」（版本 579，使用者 2026/12/19「你重畫一個啊？」）：一顆開心的鳳梨（旺來＝生意旺），
   * 全新設計、自己畫的，不是照任何現成的角色畫。會揮手、眨眼；像吊飾一樣掛在頁首右下角。
   */
  const mascot = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 86"><style>${AUTO ? '' : `
.m-wave{transform-origin:49px 52px;animation:mw 1.1s ease-in-out infinite alternate}@keyframes mw{from{transform:rotate(-16deg)}to{transform:rotate(20deg)}}
.m-eye{transform-origin:32px 47px;animation:mb 4.2s linear infinite}@keyframes mb{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
.m-leaf{transform-origin:32px 28px;animation:ml 2.4s ease-in-out infinite alternate}@keyframes ml{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`}</style>
<g class="m-leaf" fill="#2bb37a" ${O}><path d="M32,28 Q20,20 14,6 Q26,10 32,28Z"/><path d="M32,28 Q44,20 50,6 Q38,10 32,28Z"/><path d="M32,28 Q26,14 32,1 Q38,14 32,28Z" fill="#17a08f"/></g>
<g ${O}><path d="M22,72 v8 M42,72 v8" fill="none" stroke-width="4"/><path d="M14,82 q4,-6 10,-2 v3 h-10Z M40,83 v-3 q6,-4 10,2 v1Z" fill="#22bdb6"/>
<path d="M14,52 q-8,4 -9,13" fill="none" stroke-width="4"/><g class="m-wave"><path d="M49,52 q9,-6 9,-17" fill="none" stroke-width="4"/><circle cx="58" cy="33" r="3.500" fill="#ffc93c"/></g>
<ellipse cx="32" cy="51" rx="19" ry="23" fill="#ffc93c"/></g>
<g fill="none" stroke="#f09a2a" stroke-width="1.8" stroke-linecap="round" opacity=".8"><path d="M17,40 l8,-8 M15,50 l5,-5 M43,70 l5,-5 M39,32 l8,8 M44,45 l5,5 M17,64 l6,6"/></g>
<g class="m-eye" fill="${INK}"><circle cx="25" cy="47" r="3"/><circle cx="39" cy="47" r="3"/></g><g fill="#fff"><circle cx="26" cy="46" r="1"/><circle cx="40" cy="46" r="1"/></g>
<path d="M23,54 q9,11 18,0Z" fill="#ff5c98" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="19" cy="54" r="2.800" fill="#ff9db8"/><circle cx="45" cy="54" r="2.800" fill="#ff9db8"/></svg>`.replace(/\n/g, '');
  const uri = (s) => `url("data:image/svg+xml,${encodeURIComponent(s.replace(/\n/g, ''))}")`;
  try {
    const st = document.documentElement.style;
    const day = DAY[new Date().getDay()];
    st.setProperty('--art-day', uri(sticker(day)));
    st.setProperty('--art-rest', uri(sticker('umbrella')));
    st.setProperty('--art-sun', uri(sticker('sun')));
    st.setProperty('--art-island', uri(sticker('island')));
    st.setProperty('--art-drink', uri(sticker('drink')));
    st.setProperty('--art-top', uri(top));
    st.setProperty('--art-tabs', uri(tabs));
    st.setProperty('--art-strip', uri(strip));
    st.setProperty('--art-footer', uri(footer));
    st.setProperty('--art-pattern', uri(pattern));
    st.setProperty('--art-card1', uri(card1));
    st.setProperty('--art-card2', uri(card2));
    st.setProperty('--art-card3', uri(card3));
    st.setProperty('--art-drawer', uri(drawer));
    st.setProperty('--art-load', uri(load));
    st.setProperty('--art-mini', uri(mini));
    document.documentElement.dataset.artDay = day;
    if (AUTO) document.documentElement.classList.add('no-motion');
  } catch (e) { /* 沒有 document（單元測試）就算了 */ }
  const svg = (viewBox, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${inner}</svg>`;
  window.HudArt = {
    sunset: svg('0 0 440 220', sunset),
    night: svg('430 0 390 220', night),
    beach: svg('800 0 400 220', beach),
    stickers: Object.keys(STICKERS),
    mascot: `data:image/svg+xml,${encodeURIComponent(mascot)}`,
  };
})();

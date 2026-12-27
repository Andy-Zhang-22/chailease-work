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
  // 版本 636：有寫實畫法的貼紙（real-art.js）就用那張圖，動態 class 照舊
  const REAL = typeof window !== 'undefined' && window.Film && window.Film.real ? window.Film : null;
  // 版本 657：太陽貼紙原本是一顆糊糊的淡黃圓（使用者看不懂），改成有光芒的太陽：漸層圓盤＋十二道金色光芒＋一圈暈光
  const RAYS = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const r0 = 17; const r1 = i % 2 ? 26 : 29.5; const w = 0.13;
    const p = (r, t) => `${(32 + Math.cos(t) * r).toFixed(2)},${(32 + Math.sin(t) * r).toFixed(2)}`;
    return `M${p(r0, a - w)} L${p(r1, a)} L${p(r0, a + w)}Z`; }).join(' ');
  const SUN_ART = `<defs><radialGradient id="snG" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff2b8" stop-opacity=".9"/><stop offset=".55" stop-color="#ffd36a" stop-opacity=".35"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="snD" cx="40%" cy="36%" r="66%"><stop offset="0" stop-color="#fffbe6"/><stop offset=".35" stop-color="#ffe07a"/><stop offset=".8" stop-color="#ffb02e"/><stop offset="1" stop-color="#f08a1c"/></radialGradient>`
    + `<linearGradient id="snR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a0"/><stop offset="1" stop-color="#ffa62b"/></linearGradient></defs>`
    + `<circle cx="32" cy="32" r="31" fill="url(#snG)"/><path d="${RAYS}" fill="url(#snR)"/><circle cx="32" cy="32" r="15.5" fill="url(#snD)"/>`
    + '<ellipse cx="27" cy="26" rx="6" ry="3.6" fill="#fff" opacity=".45" transform="rotate(-30 27 26)"/>';
  // 版本 661：九張貼紙都換成寫實的小風景（build-vignettes.py），太陽也是（海上夕陽，不再是有光芒的卡通太陽）；小風景不滾、不搖
  const art = (k) => (REAL && REAL.sticker(k)) || (k === 'sun' ? SUN_ART : STICKERS[k]);
  const moving = (k) => `<g class="${REAL ? '' : (MOVE[k] || '')}">${art(k)}</g>`;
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
  // 版本 657：原本右邊那半顆夕陽（疊在小島上、下半被切掉，看不出是什麼）換成整顆有光芒的太陽＋椰子飲料，排開不重疊
  const tabs = box(220, 48, `${at('ball', 6, 22, 0.42, -12)}${at('flamingo', 36, 10, 0.6)}${at('island', 82, 4, 0.72)}${at('drink', 132, 12, 0.56)}${at('sun', 176, 2, 0.62)}`);
  // 詳細頁最上面：一條迷你夕陽海景
  const strip = REAL ? box(360, 48, REAL.panel('strip')) : box(360, 48, `<defs><clipPath id="c"><rect x="2" y="2" width="356" height="44"/></clipPath></defs><g clip-path="url(#c)"><rect width="360" height="16" fill="#ffd0e4"/><rect y="16" width="360" height="12" fill="#ffc2a6"/><rect y="28" width="360" height="8" fill="#ffd978"/><circle cx="118" cy="36" r="19" fill="#ff8a3c" stroke="${INK}" stroke-width="3"/><rect y="34" width="360" height="14" fill="#22bdb6" stroke="${INK}" stroke-width="3"/><g class="a-wv" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"><path d="M40,42 q6,-4 12,0 t12,0 M150,41 q6,-4 12,0 t12,0 M286,42 q6,-4 12,0 t12,0"/></g><g class="a-sail2" ${O}><path d="M196,36 l22,0 l-5,7 h-12Z" fill="#ff5c98"/><path d="M207,36 V14 l14,18Z" fill="#fff"/></g><path d="M236,48 q40,-18 124,-6 V48Z" fill="#ffe6b3" stroke="${INK}" stroke-width="3"/>${palm(318, 44, 30, -8, 0.36, '#2bb37a')}${palm(26, 50, 34, 8, 0.4, '#17a08f')}<g class="a-fly" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"><path d="M60,10 q4,-4 8,0 q4,-4 8,0 M250,8 q3,-3 6,0 q3,-3 6,0"/></g></g><rect x="1.500" y="1.500" width="357" height="45" fill="none" stroke="${INK}" stroke-width="3"/>`);
  // 每一頁最底下：一整條海灘
  const footer = REAL ? box(1120, 120, REAL.panel('footer')) : box(1120, 120, `<circle cx="560" cy="92" r="52" fill="#ffd978" stroke="${INK}" stroke-width="4"/><g fill="#ffa24a"><rect x="500" y="62" width="120" height="5"/><rect x="496" y="76" width="128" height="6"/></g>${face(560, 52)}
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
  const card1 = REAL ? box(64, 64, `<g opacity=".92">${art('island')}</g>`) : box(64, 64, `<path d="M18,62 q22,-12 48,-2 V66 H18Z" fill="${YL}" ${L}/>${softPalm(46, 58, 36, -8, 0.62)}${softWave(61)}`);
  const card2 = REAL ? box(64, 64, `<g opacity=".92">${art('sun')}</g>`) : box(64, 64, `<g class="a-spin" style="transform-origin:40px 42px" stroke="${YL}" stroke-width="3.5" stroke-linecap="round"><path d="M40,16 v7 M40,61 v7 M14,42 h7 M59,42 h7 M22,24 l5,5 M53,55 l5,5 M58,24 l-5,5 M22,60 l5,-5"/></g><circle cx="40" cy="42" r="13" fill="${YL}" ${L}/>${softWave(58, PK)}${softWave(63)}`);
  const card3 = REAL ? box(64, 64, `<g opacity=".92">${art('umbrella')}</g>`) : box(64, 64, `<g class="a-bob"><path d="M24,48 h30 l-7,9 h-17Z" fill="${PK}" ${L}/><path d="M39,48 V20 l16,22Z" fill="#fff" ${L}/><path d="M39,48 V26 l-11,16Z" fill="${PL}" ${L}/></g>${softWave(59)}${softWave(64, PL)}`);
  const drawer = box(220, 200, `<g opacity=".72"><circle cx="70" cy="150" r="40" fill="${YL}" ${L}/><g class="a-fly" fill="none" stroke="${LN}" stroke-width="2.5" stroke-linecap="round"><path d="M40,60 q6,-6 12,0 q6,-6 12,0 M76,84 q5,-5 10,0 q5,-5 10,0 M20,96 q4,-4 8,0 q4,-4 8,0"/></g><path class="a-drift" d="M96,44 q6,-16 22,-8 q12,-10 22,2 q16,-2 14,12 h-64 q-4,-4 6,-6Z" fill="#fff" ${L}/><path d="M60,196 q70,-30 170,-6 V204 H60Z" fill="${YL}" ${L}/>${softPalm(168, 188, 124, -22, 1.5)}${softPalm(120, 192, 70, 12, 0.9)}<g transform="translate(0 0)">${softWave(184)}</g><g transform="translate(-40 10)">${softWave(184, PK)}</g></g>`);
  /*
   * 載入中：一條會跑的公路（車子在開、輪子轉、路面與棕櫚樹往後跑、排氣一朵一朵）。
   * 版本 580（使用者 2026/12/19 在手機上看了：「加載中怎麼卡卡的」）：原本整張是「會動的 SVG 當背景圖」，
   * 那種動畫每一格都要主執行緒重畫，而載入中正好是主執行緒最忙的時候（下載、解析、合併九份名單），所以一頓一頓。
   * 改成一層一層不會動的圖（真的元素），只用 CSS transform／opacity 讓它們移動——這種動畫由瀏覽器的合成器跑，
   * 主執行緒再忙也不會停。場景元素插在 `.leads-loading` 前面（各分頁會改它的 textContent，所以不能放裡面）。
   */
  const sv = (w, h, inner, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${extra || ''}>${inner}</svg>`;
  // 版本 588（使用者 2026/12/20「找名單換成尋寶地圖…載入像翻地圖」）：底圖換成一張藏寶圖（羊皮紙、海、指北針、紅色虛線小路），開頭四摺攤開
  const loadSky = sv(360, 64, `<rect width="360" height="64" fill="#fbe7bf"/><path d="M0,0 H360 V14 Q330,22 300,14 T240,14 T180,16 T120,12 T60,15 T0,12Z" fill="#9fdcf0"/><path d="M0,12 Q30,15 60,15 T120,12 T180,16 T240,14 T300,14 T360,14" fill="none" stroke="${INK}" stroke-width="1.6"/><g fill="none" stroke="#2f86b8" stroke-width="1.2" stroke-linecap="round" opacity=".7"><path d="M40,6 q4,-3 8,0 q4,-3 8,0 M200,5 q4,-3 8,0 q4,-3 8,0"/></g><g transform="translate(22 32)" stroke="${INK}" stroke-width="1.2"><circle r="9" fill="#fff6dd"/><path d="M0,-12 L3,0 L0,12 L-3,0Z" fill="#ff5c98"/><path d="M-12,0 L0,3 L12,0 L0,-3Z" fill="#fff"/></g><text x="22" y="18" font-size="6" font-weight="900" text-anchor="middle" fill="${INK}">N</text><path d="M320,26 l6,6 M326,26 l-6,6" stroke="#d6336c" stroke-width="2.6" stroke-linecap="round"/><rect x="-4" y="46" width="368" height="22" fill="#e9c98d" stroke="${INK}" stroke-width="3"/><g stroke="#c79a55" stroke-width="1" opacity=".55"><path d="M90,0 V46 M180,0 V46 M270,0 V46"/></g>`, 'preserveAspectRatio="none"');
  const loadSun = sv(40, 40, `<g stroke="#ff8a3c" stroke-width="3" stroke-linecap="round"><path d="M20,2 v6 M20,32 v6 M2,20 h6 M32,20 h6 M7,7 l4,4 M29,29 l4,4 M33,7 l-4,4 M7,33 l4,-4"/></g><circle cx="20" cy="20" r="10" fill="#ffd978" stroke="${INK}" stroke-width="2.5"/>`);
  const loadFar = sv(180, 64, [30, 120].map((x, i) => palm(x, 50, 30 + (i % 2) * 8, i % 2 ? -6 : 7, 0.34, i % 2 ? '#2bb37a' : '#17a08f').replace('class="fx-sway"', '')).join(''));
  const loadDash = sv(48, 64, '<circle cx="14" cy="56" r="2" fill="#d6336c"/><circle cx="30" cy="56" r="2" fill="#d6336c"/>');
  const loadCar = REAL ? REAL.carBody() : sv(104, 34, `<g transform="translate(-129 -19)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M132,50 L143,36 L168,33 L179,22 L206,22 L203,33 L224,36 L230,50Z" fill="#ff5c98"/><path d="M181,24 L202,24 L199,33 L172,33Z" fill="#c9ecff"/></g>`);
  const loadWheel = REAL ? REAL.wheel() : sv(16, 16, `<circle cx="8" cy="8" r="7.500" fill="${INK}"/><circle cx="8" cy="8" r="3" fill="#e6dff5"/><path d="M2,8 h12 M8,2 v12" stroke="#e6dff5" stroke-width="1.5"/>`);
  const loadPuff = sv(12, 12, `<circle cx="6" cy="6" r="5" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`);
  /*
   * 版本 645（使用者 2026/12/25「找名單的車子跑動沒有做到寫實」「看起來不行」）：載入中改放一段 3D 算好的跟拍影片
   * （版本 706 起是 tools/real-art/blender/film.py 光線追蹤算的：超跑輪子會轉、清漆反光、落影，海濱大道、棕櫚、沙灘，3 秒無縫循環）。
   * 影片由瀏覽器另外解碼播放，找名單在忙著讀資料時也不會卡。開網站閒下來時先載好；
   * 播不了（不支援 H.264、省電模式不自動播、減少動態效果）就停在第一格，或退回原本的藏寶圖小車。
   */
  const VER = (() => { try { const s = document.currentScript && document.currentScript.src; return (s && s.split('?v=')[1]) || ''; } catch (e) { return ''; } })();
  const DRIVE = REAL ? `assets/img/real/drive.mp4${VER ? `?v=${VER}` : ''}` : '';
  const DRIVE_POSTER = REAL ? `assets/img/real/drive.webp${VER ? `?v=${VER}` : ''}` : '';
  let warm = null;
  if (DRIVE && !AUTO && typeof window !== 'undefined') {
    const pre = () => { if (warm) return; warm = document.createElement('video'); warm.preload = 'auto'; warm.muted = true; warm.src = DRIVE; };
    if (window.requestIdleCallback) window.requestIdleCallback(pre, { timeout: 4000 }); else setTimeout(pre, 2500);
  }
  const calmMotion = () => (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('no-motion');
  function loadScene() {
    const d = document.createElement('div');
    d.className = 'load-scene'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<i class="ls-fold" style="--k:0"></i><i class="ls-fold" style="--k:1"></i><i class="ls-fold" style="--k:2"></i><i class="ls-fold" style="--k:3"></i><i class="ls-sun"></i><i class="ls-far"></i><i class="ls-dash"></i><i class="ls-puff"></i><i class="ls-puff ls-puff2"></i><i class="ls-car"><i class="ls-wheel"></i><i class="ls-wheel ls-wheel2"></i></i>';
    if (DRIVE && !AUTO) {
      const v = document.createElement('video');
      v.className = 'ls-drive'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
      ['muted', 'playsinline', 'disablepictureinpicture'].forEach((k) => v.setAttribute(k, ''));
      v.poster = DRIVE_POSTER;
      // 版本 659：影片播不了時不退回舊的卡通藏寶圖，改放同一段影片的第一格（寫實的靜態圖）；連圖都載不到才退回
      const off = () => {
        if (!v.isConnected) return;
        const im = document.createElement('img'); im.className = 'ls-drive'; im.alt = ''; im.src = DRIVE_POSTER;
        im.addEventListener('error', () => { im.remove(); d.classList.remove('is-drive'); });
        v.replaceWith(im);
      };
      v.addEventListener('error', off);
      const load = () => { if (!v.getAttribute('src')) v.src = DRIVE; };   // 看得到才載（別的來源分頁藏著的不載）
      d.classList.add('is-drive');
      d.appendChild(v);
      if (!calmMotion()) {
        // 看得到才播（別的來源分頁藏著的不播）；被擋（省電模式）就停在第一格，畫面一樣是 3D 的
        const go = (on) => { if (on) { load(); const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } else v.pause(); };
        if (window.IntersectionObserver) new IntersectionObserver((es) => { es.forEach((e) => go(e.isIntersecting)); }).observe(d);
        else setTimeout(() => go(true), 0);
      } else load();
    }
    return d;
  }
  function syncLoad(el) {
    const prev = el.previousElementSibling;
    const has = !!(prev && prev.classList.contains('load-scene'));
    if (!el.hidden && !has && el.parentNode) el.parentNode.insertBefore(loadScene(), el);
    if (el.hidden && has) prev.remove();
  }
  // 沿著「今天要打」外框上緣開的小車
  // 輪子轉、車身抖是這張圖自己裡面的動畫（MINI_ANIM）；詳細頁打開時要整段拿掉（版本 629，見下面 syncStill）
  const MINI_ANIM = `<style>${AUTO ? '*{animation:none!important}' : ''}.w{animation:mw .5s linear infinite}@keyframes mw{to{transform:rotate(360deg)}}.c{animation:mc .25s ease-in-out infinite alternate}@keyframes mc{to{transform:translateY(-1px)}}</style>`;
  const mini = REAL ? box(46, 22, `${MINI_ANIM}<g class="c">${REAL.car(46, 22)}</g>`) : box(46, 22, `${MINI_ANIM}<g class="c" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"><path d="M2,16 L8,9 L20,7 L25,2 L37,2 L36,7 L43,9 L45,16Z" fill="#ff5c98"/><path d="M26,3.500 L35,3.500 L34,7 L22,7Z" fill="#c9ecff"/></g><g class="w" style="transform-origin:12px 17px"><circle cx="12" cy="17" r="4" fill="${INK}"/><path d="M9,17 h6" stroke="#e6dff5" stroke-width="1.4"/></g><g class="w" style="transform-origin:35px 17px"><circle cx="35" cy="17" r="4" fill="${INK}"/><path d="M32,17 h6" stroke="#e6dff5" stroke-width="1.4"/></g>`);
  /*
   * 節日佈景（版本 581，使用者 2026/12/19「我想再加特效跟外觀」→ 七項「其他做」）：接近聖誕節、跨年、農曆過年時，
   * 頁首下緣掛一整排應景的垂飾（燈串與星星、三角旗、燈籠與梅花），一樣亮底、自己畫的。日期到了自動換、過了自動收。
   */
  const LNY = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11'];   // 農曆初一
  function seasonOf(d) {
    const m = d.getMonth() + 1; const day = d.getDate();
    if (m === 12 && day >= 10 && day <= 26) return 'xmas';
    if ((m === 12 && day >= 27) || (m === 1 && day <= 3)) return 'newyear';
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    for (const x of LNY) {
      const n = Math.round((t - new Date(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)).getTime()) / 86400000);
      if (n >= -10 && n <= 5) return 'lunar';
    }
    return '';
  }
  // 每一種是一小段可以左右接起來的垂飾（寬 120、高 26），掛在頁首下緣一整排
  /*
   * 版本 645（使用者 2026/12/25「全部都換成3D規格」）：垂飾改成寫實的玻璃與金屬——燈泡是有高光、內部發光、底下暈光的玻璃球，
   * 金屬燈座、細細的深綠電線；星星是有斜面明暗的金色；三角旗是布（有皺褶的明暗）；燈籠是透光的紙燈籠。沒有粗黑線。
   */
  const wire = '<path d="M0,3 Q30,15 60,3 T120,3" fill="none" stroke="#2f4a33" stroke-width="1.1"/><path d="M0,2.6 Q30,14.6 60,2.6 T120,2.6" fill="none" stroke="rgba(255,255,255,.35)" stroke-width=".4"/>';
  const glass = (id, c0, c1, c2) => `<radialGradient id="${id}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".18" stop-color="${c0}"/><stop offset=".6" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient><radialGradient id="${id}g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${c0}" stop-opacity=".55"/><stop offset="1" stop-color="${c0}" stop-opacity="0"/></radialGradient>`;
  const cap = '<linearGradient id="cap" x1="0" x2="1"><stop offset="0" stop-color="#6d6250"/><stop offset=".5" stop-color="#e6d6a8"/><stop offset="1" stop-color="#5c513f"/></linearGradient>';
  const SEASON = {
    xmas: () => {
      // 版本 690：糖果色大燈泡（卡通感）換成暖白小燈串——香檳金、暖白、玫瑰金，小顆、有一圈柔光，中間一顆小金星
      const C = [['#fff3cf', '#ffd27a', '#c98a2a'], ['#fffaf0', '#ffe9b8', '#d9a85a'], ['#ffe6da', '#f6b79c', '#b8694a']];
      const defs = `<defs>${C.map((c, i) => glass(`b${i}`, ...c)).join('')}${cap}<linearGradient id="st" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d0"/><stop offset=".45" stop-color="#f2c75a"/><stop offset=".55" stop-color="#c8902a"/><stop offset="1" stop-color="#f6d77e"/></linearGradient></defs>`;
      const bulbs = [[8, 5.2], [22, 8], [38, 8.6], [50, 6.6], [70, 6.6], [82, 8.6], [98, 8], [112, 5.2]].map(([x, y], i) => `<g class="a-tw" style="animation-delay:${-(i % 3) * 0.5}s"><circle cx="${x}" cy="${y + 3.6}" r="6" fill="url(#b${i % 3}g)"/><rect x="${x - 1}" y="${y - 0.6}" width="2" height="2" rx=".4" fill="url(#cap)"/><ellipse cx="${x}" cy="${y + 3.8}" rx="1.9" ry="2.7" fill="url(#b${i % 3})"/><ellipse cx="${x - 0.6}" cy="${y + 2.9}" rx=".45" ry=".8" fill="#fff" opacity=".8"/></g>`).join('');
      const star = '<g transform="translate(60 4.5) scale(.62) translate(-60 -5)"><path d="M60,5 l2.200,4.600 l5,0.600 l-3.700,3.400 l1,5 l-4.500,-2.500 l-4.500,2.500 l1,-5 l-3.700,-3.400 l5,-0.600Z" fill="url(#st)"/><path d="M60,5 l2.200,4.600 l-2.200,3.400Z M60,12.6 l4.6,4.4 l-4.6,-2.5Z" fill="#fff" opacity=".35"/></g>';
      const thin = '<path d="M0,3 Q30,15 60,3 T120,3" fill="none" stroke="#6b5a3a" stroke-width=".7"/>';
      return `${defs}${thin}${bulbs}${star}`;
    },
    newyear: () => {
      const C = [['#ff7aa8', '#c41d5c'], ['#ffe08a', '#c98a12'], ['#5fe0d8', '#108f8a'], ['#ffffff', '#cfc8dc'], ['#a77cf0', '#5a2db8'], ['#ffb070', '#d45a12']];
      const defs = `<defs>${C.map((c, i) => `<linearGradient id="f${i}" x1="0" y1="0" x2="1" y2=".6"><stop offset="0" stop-color="${c[0]}"/><stop offset=".55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/></linearGradient>`).join('')}</defs>`;
      const flags = [[10, 6.500], [30, 9], [50, 6.500], [70, 6.500], [90, 9], [110, 6.500]].map(([x, y], i) => `<path d="M${x - 7},${y - 1} h14 l-7,13Z" fill="url(#f${i})"/><path d="M${x - 7},${y - 1} h14 l-.8,1.4 h-12.4Z" fill="rgba(0,0,0,.18)"/><path d="M${x},${y - 1} l-1.2,12.6" stroke="rgba(255,255,255,.3)" stroke-width=".6"/>`).join('');
      return `${defs}${wire}${flags}`;
    },
    lunar: () => {
      const defs = '<defs><radialGradient id="ln" cx=".45" cy=".4" r=".65"><stop offset="0" stop-color="#ffd27a"/><stop offset=".45" stop-color="#ff5a4a"/><stop offset="1" stop-color="#9c1424"/></radialGradient><linearGradient id="gd" x1="0" x2="1"><stop offset="0" stop-color="#9c6a1c"/><stop offset=".5" stop-color="#ffe39a"/><stop offset="1" stop-color="#8a5a14"/></linearGradient><radialGradient id="pm" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#ffc1d6"/><stop offset="1" stop-color="#e2799e"/></radialGradient></defs>';
      const lantern = (x, y) => `<path d="M${x},${y - 7} v-4" stroke="#5a3a20" stroke-width=".9"/><ellipse cx="${x}" cy="${y}" rx="6.500" ry="6" fill="url(#ln)"/>${[-3.4, 0, 3.4].map((dx) => `<path d="M${x + dx},${y - 5.6} q${dx * .5},5.6 0,11.2" fill="none" stroke="rgba(120,20,20,.35)" stroke-width=".5"/>`).join('')}<rect x="${x - 3.500}" y="${y - 7.500}" width="7" height="2.200" rx=".5" fill="url(#gd)"/><rect x="${x - 3.500}" y="${y + 5.300}" width="7" height="2.200" rx=".5" fill="url(#gd)"/><path d="M${x},${y + 7.500} v5" stroke="#e0a030" stroke-width="1.2"/>`;
      const plum = (x, y) => `<g>${[0, 72, 144, 216, 288].map((a2) => `<circle cx="${(x + Math.cos(a2 / 57.3) * 3.2).toFixed(1)}" cy="${(y + Math.sin(a2 / 57.3) * 3.2).toFixed(1)}" r="2.300" fill="url(#pm)"/>`).join('')}<circle cx="${x}" cy="${y}" r="1.400" fill="#f2c94c"/></g>`;
      return `${defs}${wire}${lantern(30, 18)}${lantern(90, 18)}${plum(60, 7)}${plum(8, 8)}${plum(112, 8)}`;
    },
  };

  const seasonKey = typeof window !== 'undefined' && window.__season !== undefined ? window.__season : seasonOf(new Date());
  /*
   * 版本 635（使用者 2026/12/25「系統主題不變但畫風跟特效改成這個風格」「所有物件都改這個風格」）：
   * 同樣的物件，交給 film-art.js 換畫法（粗細會變的墨線＋亮暗上色）；三格海報與頁首整張重畫。沒載到 film-art.js 就照舊。
   */
  const FILM = typeof window !== 'undefined' ? window.Film : null;
  const INKED = {};
  const inked = (s) => (FILM ? FILM.ink(s) : s);
  const uri = (s) => `url("data:image/svg+xml,${encodeURIComponent(inked(s).replace(/\n/g, ''))}")`;
  try {
    const st = document.documentElement.style;
    const day = DAY[new Date().getDay()];
    st.setProperty('--art-day', uri(sticker(day)));
    st.setProperty('--art-rest', uri(sticker('umbrella')));
    st.setProperty('--art-sun', uri(sticker('sun')));
    st.setProperty('--art-island', uri(sticker('island')));
    st.setProperty('--art-drink', uri(sticker('drink')));
    st.setProperty('--art-top', FILM ? `url("data:image/svg+xml,${encodeURIComponent(FILM.top(ANIM))}")` : uri(top));   // 頁首整張重畫過，不用再換畫法
    st.setProperty('--art-tabs', uri(tabs));
    st.setProperty('--art-strip', uri(strip));
    st.setProperty('--art-footer', uri(footer));
    st.setProperty('--art-pattern', uri(pattern));
    if (SEASON[seasonKey]) { st.setProperty('--art-season', uri(box(120, 28, SEASON[seasonKey]()))); document.documentElement.dataset.season = seasonKey; }
    st.setProperty('--art-card1', uri(card1));
    st.setProperty('--art-card2', uri(card2));
    st.setProperty('--art-card3', uri(card3));
    st.setProperty('--art-drawer', uri(drawer));
    st.setProperty('--art-load', uri(loadSky));
    st.setProperty('--art-load-sun', uri(loadSun));
    st.setProperty('--art-load-far', uri(loadFar));
    st.setProperty('--art-load-dash', uri(loadDash));
    st.setProperty('--art-load-car', uri(loadCar));
    st.setProperty('--art-load-wheel', uri(loadWheel));
    st.setProperty('--art-load-puff', uri(loadPuff));
    // 各分頁的「下載資料…」一露出來（hidden 拿掉）就在它前面擺上場景，收起來就拿掉；只看 hidden 這個屬性，很省
    /*
     * 詳細頁、視窗打開時，後面的頁面先不動（版本 594；使用者 2026/12/21 在電腦上滑詳細頁「滑起來怪怪的」）：
     * 會動的背景圖是 SVG 自己裡面的動畫，每一格都要重畫；詳細頁打開時後面名單頁的十幾張圖照樣一直重畫，
     * 加上詳細頁自己捲動的那層背景（上面的彩條會跟著捲）也在動，電腦沒有好顯示卡時滑起來一頓一頓。
     * 打開時把 --art-* 換成同一張不會動的（拿掉 <style>），關掉再換回來；名單頁上的 CSS 動畫在 app.css 用 html.is-still 暫停。
     */
    const ANIM_ENC = encodeURIComponent(ANIM);
    /*
     * 版本 629（使用者 2026/12/24「現在在用滑鼠滑詳細頁時都會卡卡的」）：實測詳細頁打開後，「今天要打」上緣那台小車的圖還在動
     * （輪子轉、車身抖寫在它自己的 <style>，不是 ANIM，所以版本 594 沒換到），整個畫面每一格都跟著重算、重畫。一起換成不會動的。
     */
    const MINI_ENC = encodeURIComponent(MINI_ANIM);
    const calm = (v) => { let r = v; if (ANIM_ENC) r = r.split(ANIM_ENC).join(''); return r.split(MINI_ENC).join(''); };
    let moving = null;
    const syncStill = () => {
      // 篩選面板滑出來時也一樣（版本 611）：它是蓋在名單上、自己會捲的面板，後面的圖照樣在動，跟詳細頁當時的毛病同型
      const on = !!document.querySelector('.drawer:not([hidden]), #filtersBackdrop:not([hidden])');
      const root = document.documentElement;
      if (on === !!moving) return;
      if (on) {
        moving = {};
        for (let i = 0; i < st.length; i += 1) {
          const k = st[i];
          if (!k.startsWith('--art-')) continue;
          const v = st.getPropertyValue(k);
          if (calm(v) !== v) moving[k] = v;
        }
        Object.entries(moving).forEach(([k, v]) => st.setProperty(k, calm(v)));
        root.classList.add('is-still');
      } else {
        Object.entries(moving).forEach(([k, v]) => { if (st.getPropertyValue(k) === calm(v)) st.setProperty(k, v); });
        moving = null;
        root.classList.remove('is-still');
      }
    };
    window.HudArt_syncStill = syncStill;   // 測試用
    new MutationObserver((list) => { for (const m of list) { const t = m.target; if (t.classList && t.classList.contains('leads-loading')) syncLoad(t); else if ((t.classList && t.classList.contains('drawer')) || t.id === 'filtersBackdrop') syncStill(); } })
      .observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    /*
     * 捲出畫面的就先停（版本 611）。名單頁上方的三格海報、「今天要打」上緣的小車、跑馬燈的紅點是一直在跑的動畫，
     * 捲到下面看卡片時它們早就不在畫面上，卻照樣每秒重算 60 次（量到：捲到卡片區主執行緒還被占掉四成），手機耗電、捲動也跟著頓。
     * 離開畫面加 .fx-off（app.css 暫停裡面所有動畫），捲回來就繼續；外觀不變。
     * 小車原本是動 left（每一格都要重排版面），改成 transform；要知道框多寬，量好放在 --bar-w。
     */
    const watchFx = () => {
      const ids = ['hudBar', 'remindBar', 'ticker'];
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((es) => es.forEach((en) => en.target.classList.toggle('fx-off', !en.isIntersecting)), { rootMargin: '40px 0px' });
        ids.forEach((id) => { const n = document.getElementById(id); if (n) io.observe(n); });
      }
      const bar = document.getElementById('remindBar');
      if (bar && 'ResizeObserver' in window) {
        new ResizeObserver((es) => es.forEach((en) => { const w = Math.round(en.contentRect.width + (parseFloat(getComputedStyle(bar).paddingLeft) || 0) + (parseFloat(getComputedStyle(bar).paddingRight) || 0)); if (w > 0) bar.style.setProperty('--bar-w', `${w}px`); })).observe(bar);
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchFx); else watchFx();
    st.setProperty('--art-mini', uri(mini));
    document.documentElement.dataset.artDay = day;
    if (AUTO) document.documentElement.classList.add('no-motion');
  } catch (e) { /* 沒有 document（單元測試）就算了 */ }
  const svg = (viewBox, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${inner}</svg>`;
  window.HudArt = {
    sunset: FILM ? FILM.sunset : svg('0 0 440 220', sunset),
    night: FILM ? FILM.night : svg('430 0 390 220', night),
    beach: FILM ? FILM.beach : svg('800 0 400 220', beach),
    stickers: Object.keys(STICKERS),
    sticker: (k) => (STICKERS[k] ? (INKED[k] || (INKED[k] = `data:image/svg+xml,${encodeURIComponent(inked(sv(64, 64, art(k))))}`)) : ''),   // 貼紙簿用：不會動的那張
    seasonOf, season: seasonKey,
  };
})();

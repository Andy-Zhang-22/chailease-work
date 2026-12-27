/*
 * 三格後面的海濱大道：預先精算的高畫質分層圖（版本 657）。
 *
 * 使用者 2026/12/25 看 Mac 寬螢幕：「看起來還是很粗糙，照片也是」，並貼一段畫面說明「參考一下」→「只學習」
 * （學它的前中後景分層、遠處霧氣、滑鼠輕微視差、燈火微閃與光暈、漂浮微塵；主題還是海邊大道、亮底不變）。
 *
 * 原本的 3D 大道是每格即時算的，寬螢幕上只算得到約 1.3 倍解析度，棕櫚、大樓也只能做得很簡單。
 * 這裡改成開發時就用 tools/real-art/pano.js 每個像素 16 個取樣算好的圖（白天／黃昏／夜晚各一套），
 * 網站只把幾層圖疊起來：天空與海（不重複）→ 海面閃光（兩張交替）→ 地平線的霧 → 沙灘、欄杆、路燈、一排棕櫚（左右無縫重複）
 * → 路燈的光暈（入夜或點燈時，會微微閃）→ 我的照片看板（原圖直接貼，不經過 3D 縮小）→ 人行道與路 → 兩棵近的大棕櫚（微微擺）→ 微塵。
 * 滑鼠移動時各層移動的量不一樣（近的多、遠的少）。只動 transform／opacity，捲動中、看不到、詳細頁打開時全部停住。
 *
 * street3d.js 的 attach／photo／lights／signs 在這裡有對應；約到拜訪的一鏡到底照舊用即時 3D（只在那幾秒開）。
 * 自動化瀏覽器預設不開（window.__forceFilm 才開），舊的測試照舊看得到即時 3D。
 */
(() => {
  const AUTO = navigator.webdriver && !window.__forceFilm;
  const RM = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const VER = (() => { const s = document.currentScript && document.currentScript.src; const m = s && s.match(/[?&]v=([^&]+)/); return m ? m[1] : ''; })();
  /*
   * 版本 699（使用者 2026/12/27「我希望圖片的畫質細膩度提升到4K水準」）：電腦（螢幕寬 1100 以上）用兩倍解析度那一套圖（pano2x/、foot2x/，800 高算的），
   * 寬螢幕、高像素密度的螢幕上不用再把 400 高的圖拉大。手機照舊用原本那一套（兩倍的圖一層要 20 多 MB 記憶體，手機會被拖慢）。
   */
  const HD = Math.max(window.innerWidth || 0, (window.screen && window.screen.width) || 0) >= 1100;
  if (HD) document.documentElement.classList.add('is-hd');
  const BASE = HD ? 'assets/img/real/pano2x/' : 'assets/img/real/pano/';
  const FOOTDIR = HD ? 'assets/img/real/foot2x/' : 'assets/img/real/foot/';
  const url = (f) => `${BASE}${f}.webp${VER ? `?v=${VER}` : ''}`;
  const META = { h: 400, backW: 3760, midW: 2104, heroW: 400, horizon: 0.52 };
  // 時段：照真實時間（16:30～18:30 黃昏、19:00～5:00 夜晚）；__tod 可以指定（0 白天、0.5 黃昏、1 夜晚，跟 street3d 一樣）
  const tod = () => {
    if (typeof window.__tod === 'number') return window.__tod >= 0.85 ? 'night' : window.__tod >= 0.35 ? 'dusk' : 'day';
    const d = new Date(); const hh = d.getHours() + d.getMinutes() / 60;
    if (hh >= 19 || hh < 5) return 'night'; if (hh >= 16.5) return 'dusk'; return 'day';
  };
  const want = () => !AUTO && !!document.body && typeof window.IntersectionObserver === 'function';
  const el = (cls, kids) => { const e = document.createElement('div'); e.className = cls; (kids || []).forEach((k) => e.append(k)); return e; };
  /*
   * 版本 687（使用者 2026/12/26「下面那個圖我希望他像3Ｄ大道一樣」）：這套分層大道原本只有三格後面那一份，
   * 改成可以掛第二份（最下面那張圖用）。make() 每叫一次是獨立的一份：自己的圖層、車、小劇情、視差與停走。
   */
  function make(foot) {
    let pending = '';
    let F = null;   // 掛著的那一份

    function build() {
      const root = el('sfilm street3d'); root.setAttribute('aria-hidden', 'true');
      const L = {};
      const layer = (k, depth) => { const e = el(`sf-l sf-${k}`); e.dataset.depth = depth; L[k] = e; root.append(e); return e; };
      layer('back', 0.15); layer('glint1', 0.15); layer('glint2', 0.15); L.life = el('sf-l sf-life', ['boat', 'gulls', 'balloon', 'plane', 'shoot'].map((k) => el(`sf-ev ${k}`))); L.life.dataset.depth = 0.2; root.append(L.life);
      layer('fog', 0.25); layer('mid', 0.45);
      const glow = layer('glow', 0.45);
      const bill = el('sf-bill', [el('sf-post'), el('sf-post r'), el('sf-board', [document.createElement('img'), el('sf-sheen')])]);
      bill.querySelector('img').alt = ''; bill.querySelector('img').decoding = 'async';
      L.billWrap = el('sf-l sf-billwrap', [bill]); L.billWrap.dataset.depth = 0.5; root.append(L.billWrap);
      L.signs = el('sf-l sf-signs'); L.signs.dataset.depth = 0.55; root.append(L.signs);
      layer('near', 0.8);
      L.road = el('sf-l sf-road', [el('sf-lane a', [el('sf-car')]), el('sf-lane b', [el('sf-car')])]); L.road.dataset.depth = 0.85; root.append(L.road);
      L.heroes = el('sf-l sf-heroes', [el('sf-hero a'), el('sf-hero b')]); L.heroes.dataset.depth = 0.65; root.append(L.heroes);
      const dust = el('sf-l sf-dust'); for (let i = 0; i < 14; i += 1) { const s = document.createElement('i'); s.style.setProperty('--x', `${(i * 37 + 11) % 100}%`); s.style.setProperty('--y', `${(i * 53 + 7) % 90}%`); s.style.setProperty('--d', `${9 + (i * 7) % 11}s`); s.style.setProperty('--dl', `${-(i * 1.7)}s`); dust.append(s); }
      L.dust = dust; dust.dataset.depth = 0.9; root.append(dust);
      return { root, L, glow, bill, t: '', photo: '', lights: false, signs: '', look: [0, 0], lookT: [0, 0], raf: 0, visible: true };
    }
    function paint() {
      const t = tod();
      const sc = F.scene || 'road'; const roadLike = sc === 'road' || sc === 'drive';
      if (F.t === t && F.sc === sc) return;
      F.t = t; F.sc = sc; F.root.dataset.tod = t; F.root.dataset.scene = sc; F.root.classList.toggle('is-drive', sc === 'drive');
      ['back', 'mid', 'near', 'glint1', 'glint2'].forEach((k) => { F.L[k].style.backgroundImage = `url("${url(`${t}-${k}`)}")`; });
      if (!roadLike) F.L.back.style.backgroundImage = `url("${FOOTDIR}${sc}-${t}.webp${VER ? `?v=${VER}` : ''}")`;   // 版本 687：別的場景＝遠景換成那個場景的圖
      F.root.querySelectorAll('.sf-hero').forEach((h) => { h.style.backgroundImage = `url("${url(`${t}-hero`)}")`; });
      // 確認圖載得到，載不到就退回即時 3D（或原本的插畫）
      const im = new Image();
      im.onload = () => { F.root.classList.add('is-ready'); };
      im.onerror = () => { fail(); };
      im.src = roadLike ? url(`${t}-back`) : `${FOOTDIR}${sc}-${t}.webp${VER ? `?v=${VER}` : ''}`;
    }
    function fail() {
      if (!F) return;
      F.root.remove(); F.dead = true; if (!foot) document.documentElement.classList.remove('has-3d', 'has-film');
      if (foot) return;   // 最下面那一份掛掉：底下本來就有不會動的那張
      try { if (window.Street3D && window.Street3D.__live) window.Street3D.__live(F.bar); } catch (e) { /* 沒有就是原本的插畫 */ }
    }
    // 中景一段的寬度（像素）＝圖寬 ÷ 圖高 × 現在的高度；路燈的光暈、招牌照這個間距排
    function fit() {
      const h = F.root.clientHeight || 150;
      const p = META.midW / META.h * h;
      F.root.style.setProperty('--p', `${p}px`);
      F.root.style.setProperty('--hero', `${META.heroW / META.h * h}px`);
      // 版本 699：窄的版面（三格並排那種）右邊那棵大棕櫚會站在照片看板前面、擋到照片 → 擋得到的時候那棵不出來（epic.css）
      { const w = F.root.clientWidth || 400; const hw = META.heroW / META.h * h; F.root.classList.toggle('is-tight', 0.76 * w - hw * 0.3 < 0.57 * w + 0.68 * h * 0.78 && 0.76 * w + hw * 0.3 > 0.57 * w); }
      F.root.style.setProperty('--cw', `${(h * ((F.root.clientWidth || 400) < 700 ? 0.17 : 0.3) * 760 / 220).toFixed(1)}px`); F.root.style.setProperty('--bh', `${h}px`); F.root.style.setProperty('--bw', `${F.root.clientWidth || 400}px`);
    }
    /*
     * 大道上會經過的東西（版本 659；使用者 2026/12/25「怎麼沒有超跑」「超跑任何顏色都行」）：換成分層圖時少掉的補回來——
     * 兩線道各自隨機來車（同一台算圖的超跑，顏色、快慢不同；近的往左、遠的往右），海上偶爾有帆船，天上有海鷗、熱氣球、飛機雲，晚上有流星。
     * 都是一張圖用 transform 橫移；捲出畫面、詳細頁打開、減少動態時不排新的。
     */
    const rnd = (a, b) => a + Math.random() * (b - a);
    function drive(lane) {
      if (!F || F.dead) return;
      const e = F.root.querySelector(`.sf-lane.${lane}`); if (!e) return;
      const again = (ms) => setTimeout(() => drive(lane), ms);
      if (!running() || (F.sc && F.sc !== 'road' && F.sc !== 'drive')) { again(3000); return; }   // 版本 687：沒有馬路的場景不發車
      if ((F.root.clientWidth || 400) < 700 && F.root.querySelector('.sf-lane.go')) { again(2500); return; }   // 版本 661：手機上一次只過一台，不疊在一起
      const w = F.root.clientWidth || 400; const h = F.root.clientHeight || 150;
      const car = e.firstChild; car.className = `sf-car${['', '', ' c1', ' c2', ' c3', ' c4'][Math.floor(Math.random() * 6)]}`;
      const dur = (w + h * 1.4) / (h * rnd(1.5, 2.6));
      e.style.setProperty('--dur', `${dur.toFixed(2)}s`);
      e.classList.remove('go'); void e.offsetWidth; e.classList.add('go');
      e.onanimationend = () => { e.classList.remove('go'); again(rnd(2500, lane === 'a' ? 9000 : 15000)); };
    }
    function life() {
      if (!F || F.dead) return;
      const next = (ms) => setTimeout(life, ms);
      if (!running()) { next(4000); return; }
      const night = F.t === 'night';
      // 版本 699：棕櫚沙洲、逆光棕櫚這兩張的樹是畫在圖裡的，會經過的帆船只能疊在圖上面＝看起來開在樹上 → 這兩個場景不出帆船（使用者 2026/12/27「後面跑的船都跑在樹上」）
      const pool = ['boat', 'boat', 'gulls', 'gulls'].concat(night ? ['shoot', 'shoot', 'shoot'] : ['plane', 'balloon']).filter((k) => !F.root.querySelector(`.sf-ev.${k}.go`) && !(k === 'boat' && ['isles', 'palms'].includes(F.scene)));
      const k = pool[Math.floor(Math.random() * pool.length)];
      if (k) {
        const e = F.root.querySelector(`.sf-ev.${k}`);
        const dur = { boat: rnd(45, 70), gulls: rnd(14, 20), plane: rnd(22, 30), balloon: rnd(55, 80), shoot: 1.3 }[k];
        e.style.setProperty('--dur', `${dur.toFixed(1)}s`);
        e.classList.toggle('rev', k !== 'shoot' && k !== 'plane' && Math.random() < 0.5);
        if (k === 'shoot') e.style.left = `${rnd(10, 70).toFixed(0)}%`;
        e.classList.remove('go'); void e.offsetWidth; e.classList.add('go');
        e.onanimationend = () => e.classList.remove('go');
      }
      next(rnd(7000, 20000));
    }
    // 滑鼠 → 視差（近的動得多）；手機用傾斜
    function loop() {
      F.raf = 0;
      if (!running()) return;
      const k = 0.08; F.look[0] += (F.lookT[0] - F.look[0]) * k; F.look[1] += (F.lookT[1] - F.look[1]) * k;
      const moving = Math.abs(F.lookT[0] - F.look[0]) + Math.abs(F.lookT[1] - F.look[1]) > 0.002;
      F.root.querySelectorAll('.sf-l').forEach((e) => { const d = +e.dataset.depth || 0; e.style.transform = `translate3d(${(-F.look[0] * 22 * d).toFixed(2)}px,${(F.look[1] * 5 * d).toFixed(2)}px,0)`; });
      if (moving) F.raf = requestAnimationFrame(loop);
    }
    const running = () => F && !F.dead && F.visible && !document.hidden && !document.documentElement.classList.contains('is-still');
    const kick = () => { if (F && !F.raf && running()) F.raf = requestAnimationFrame(loop); };

    function mount(bar) {
      if (!bar || !want()) return false;
      if (F && F.dead) return false;
      if (!F) {
        F = build(); F.bar = bar;
        window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; F.lookT = [(e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * -2]; kick(); }, { passive: true });
        window.addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; F.lookT = [Math.max(-1, Math.min(1, e.gamma / 25)), 0]; kick(); }, { passive: true });
        const io = new IntersectionObserver((es) => { es.forEach((x) => { F.visible = x.isIntersecting; F.root.classList.toggle('is-off', !x.isIntersecting); }); });
        io.observe(F.root);
        window.addEventListener('resize', () => { if (F && !F.dead) fit(); }, { passive: true });
        setInterval(() => { if (F && !F.dead && !document.hidden) paint(); }, 60000);
        setTimeout(() => drive('a'), 900); setTimeout(() => drive('b'), rnd(4000, 9000)); setTimeout(life, rnd(1500, 3500));
      }
      F.bar = bar;
      if (pending && !F.scene) F.scene = pending;
      if (F.root.parentNode !== bar) { if (foot) bar.append(F.root); else bar.prepend(F.root); }
      if (!foot) document.documentElement.classList.add('has-3d', 'has-film');
      paint(); fit();
      if (RM) F.root.classList.add('is-calm');
      return true;
    }
    // 我的照片 → 看板（原圖，不經過 3D 縮小）
    function photo(u) {
      if (!F) return;
      const img = F.bill.querySelector('img');
      F.photo = u || '';
      F.bill.classList.toggle('is-empty', !u);
      if (!u) { img.removeAttribute('src'); return; }
      if (img.getAttribute('src') !== u) { img.classList.add('is-out'); const go = () => { img.src = u; img.classList.remove('is-out'); }; if (img.getAttribute('src')) setTimeout(go, 380); else go(); }
    }
    // 本週達標、收工：路燈亮起來（白天也看得到光暈）
    function lights(on) { if (!F) return; F.lights = !!on; F.root.classList.toggle('is-lit', !!on); }
    // 今天約到的客戶：路邊立小招牌（最多三家，名字只在這台裝置的畫面上）
    function signs(names) {
      if (!F) return;
      const list = (names || []).filter(Boolean).slice(0, 3).map((x) => String(x).slice(0, 14));
      const key = list.join('|'); if (key === F.signs) return; F.signs = key;
      F.L.signs.textContent = '';
      list.forEach((n, i) => { const s = el(`sf-sign s${i}`); s.append(document.createElement('b')); s.firstChild.textContent = n; F.L.signs.append(s); });
    }
    const unmount = () => { if (F && F.root.parentNode) F.root.remove(); };
    /*
     * 換場景（版本 687）：road／drive 是整套分層大道（drive 是反方向看、看板在另一邊），其他是「那個場景的圖當遠景＋會經過的東西」。
     * 換的時候正在開的車先收掉（車道收起來後動畫不會結束，不收會卡住不再發車）。
     */
    const scene = (k) => {
      pending = k;
      if (!F || F.dead) return;
      if (F.scene === k) return;
      F.scene = k; if (['isles', 'palms'].includes(k)) { const b = F.root.querySelector('.sf-ev.boat.go'); if (b) b.classList.remove('go'); }
      F.root.querySelectorAll('.sf-lane.go').forEach((e) => { e.classList.remove('go'); e.onanimationend = null; const lane = e.classList.contains('a') ? 'a' : 'b'; setTimeout(() => drive(lane), 3000); });
      paint(); fit();
    };
    return { mount, unmount, photo, lights, signs, scene, get sceneNow() { return (F && F.scene) || pending || 'road'; }, refresh: () => { if (F && !F.dead) { paint(); fit(); } }, get F() { return F; } };
  }
  const HUD = make(false);
  const FOOT = make(true);
  const { mount, photo, lights, signs } = HUD;
  /*
   * 其他地方的小景（原本是即時 3D 的別的鏡頭）：頁首 sky、詳細頁右上 beach、行事曆上方 cove、名單頁最底下 shore。
   * 一樣用這套精算好的圖疊起來，不會動、不用算；時段跟三格一樣。
   */
  const STILL = { sky: ['back'], beach: ['mid', 'back'], cove: ['mid', 'back'], shore: ['near', 'mid', 'back'] };
  const stills = new Set();
  function still(host, name) {
    if (!want() || !STILL[name] || !host) return false;
    let v = host.querySelector(':scope > .sf-still');
    if (!v) { v = document.createElement('div'); v.className = `sf-still street3d-view sf-still-${name}`; v.setAttribute('aria-hidden', 'true'); host.prepend(v); }
    if (name === 'sky' && !host.querySelector(':scope > .s3d-veil')) { const veil = document.createElement('i'); veil.className = 's3d-veil'; v.after(veil); }
    // 版本 659：不會動的小景也讓海面閃一下（兩張閃光交替亮，只動 opacity；詳細頁打開、減少動態效果時停）
    if (name !== 'sky' && !v.querySelector('.sf-sg')) { ['1', '2'].forEach((k) => { const g = document.createElement('i'); g.className = `sf-sg sf-sg${k}`; g.dataset.k = k; v.append(g); }); }
    v.dataset.name = name; stills.add(v); paintStill(v);
    if (name === 'sky' && typeof ResizeObserver !== 'undefined' && !v.__ro) { v.__ro = new ResizeObserver(() => fitSky(v)); v.__ro.observe(v); }
    host.classList.add('has-view');
    document.documentElement.classList.add(`has-3d-${name}`);
    if (name === 'shore') { try { footLive(host); } catch (e) { console.error('最下面的大道', e); } }
    return true;
  }
  /*
   * 最底下那張圖的場景（版本 669；使用者 2026/12/26「不要都同一個場景」「每個分頁都隨機換一下」）：
   * 除了原本的海濱大道（road），另外六張從同一套圖重新取景的（tools/real-art/build-footers.py → assets/img/real/foot/）。
   * 每換一個分頁抽下一張：一輪七張抽完才重洗，所以連著幾個分頁不會重複。都是一張不會動的圖，沒有重畫成本。
   */
  const FOOTS = ['road', 'sea', 'city', 'hills', 'isles', 'palms', 'drive'];
  let footNow = ''; let footBag = [];
  function foot(k) {
    if (!FOOTS.includes(k)) {
      if (!footBag.length) { footBag = FOOTS.filter((x) => x !== footNow).sort(() => Math.random() - 0.5); if (footNow) footBag.splice(1 + Math.floor(Math.random() * footBag.length), 0, footNow); }
      k = footBag.shift();
    }
    footNow = k; if (['isles', 'palms'].includes(k) && footHost) { const b = footHost.querySelector('.sf-over .sf-ev.boat.go'); if (b) b.classList.remove('go'); }
    stills.forEach((v) => { if (v.dataset.name === 'shore') { v.dataset.tod = ''; paintStill(v); } });
    try { footSync(); } catch (e) { console.error('最下面的大道', e); }
    try { hudNext(); } catch (e) { console.error('三格的場景', e); }
    return k;
  }
  /*
   * 頁首那張天空的大小（版本 674；使用者 2026/12/26 貼 Mac 截圖：「為什麼mac頁首的背景沒做好」）：
   * 原本固定「高度的 170%」，圖是 3760×400 的長條，頁首 86px 高時只有約 1,374px 寬，視窗比這寬（Mac、公司電腦的大螢幕）左右就露出底色。
   * 改成「至少跟頁首一樣寬」：窄的畫面照舊（高度的 170%），寬的畫面跟著放大鋪滿。頁首大小變了（拉視窗）再算一次。
   */
  const SKY_RATIO = 3760 / 400;
  function skySize(v) {
    const h = v.clientHeight || 86;
    return `max(100%, ${Math.round(h * 1.7 * SKY_RATIO)}px) auto`;
  }
  function fitSky(v) { if (v.dataset.name === 'sky' && v.dataset.tod && v.style.backgroundImage) v.style.backgroundSize = skySize(v); }
  /*
   * 我的照片融進最下面的場景（版本 675；使用者 2026/12/26 在四個方向裡選「1」照片融進風景裡）：
   * 大道、公路 → 路邊的看板（固定放）；海、遠山、沙洲 → 帆船；城市、棕櫚 → 熱氣球。船與熱氣球都在，但帆、球皮上的照片是隨機出現（沒有時是白帆、紅白條紋）。照片跟著場景的白天／黃昏／夜晚調光（real.css）。
   * 照片是這台裝置上的 blob 網址，由 app.js 給（StreetFilm.scenePhoto），不進程式、不上傳；沒放照片就什麼都不加。不會動，捲動沒有重畫成本。
   */
  const PIC = { road: 'board', drive: 'board', sea: 'boat', hills: 'boat', isles: 'boat', city: 'balloon', palms: 'balloon' };
  let picUrl = '';
  let picPlain = false;   // 帆船、熱氣球這一次不放照片（使用者 2026/12/26：「船、熱氣球也一樣留著但放照片的部分是隨機出現」；看板固定放）
  function placePic(v, scene) {
    let p = v.querySelector(':scope > .sf-pic');
    const kind = PIC[scene] || '';
    if (!picUrl || !kind) { if (p) p.remove(); return; }
    if (!p) {
      p = document.createElement('div');
      const body = document.createElement('span'); body.className = 'sp-body';
      const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; body.append(img);
      const top = document.createElement('i'); top.className = 'sp-top';
      p.append(body, top); v.append(p);
    }
    const plain = picPlain && kind !== 'board';
    p.className = `sf-pic is-${kind}${plain ? ' is-plain' : ''}`; p.dataset.scene = scene;
    const img = p.querySelector('img');
    if (!plain && img.getAttribute('src') !== picUrl) img.src = picUrl;
  }
  function scenePhoto(u, plain) { picUrl = u || ''; picPlain = !!plain; stills.forEach((v) => { if (v.dataset.name === 'shore') placePic(v, v.dataset.scene || footNow); }); FOOT.photo(picUrl); }
  /*
   * 最下面那張圖活起來（版本 687；使用者 2026/12/26「下面那個圖我希望他像3Ｄ大道一樣」）：
   *   - 海濱大道、公路這兩個場景：直接掛一份跟三格後面一樣的分層大道（遠景海與城市、中景棕櫚路燈、近景馬路；超跑開過、帆船、海鷗、熱氣球；看板放我的照片）。
   *   - 其他五個場景（海、城市、遠山、沙洲、棕櫚）：原本那張圖當遠景，上面加一層會經過的東西（海鷗、遠方的帆船與熱氣球、飛機雲、晚上的流星），
   *     載照片的帆船與熱氣球慢慢漂；滑鼠移動（手機傾斜）時遠景與前面的東西錯開一點。
   * 都只動 transform／opacity；捲到看不到、詳細頁打開、分頁在背景、減少動態效果時全部停住，不排新的。
   */
  /*
   * 三格後面的場景（版本 687；使用者 2026/12/26「上面那個3Ｄ大道也是」）：跟最下面那張一樣每換一個分頁抽下一張，一輪抽完才重洗，
   * 而且不跟最下面現在那張同一個。自動化瀏覽器固定是大道（測試要指定場景就叫 StreetFilm.hud('sea')）。
   */
  let hudBag = [];
  function hud(k) { if (FOOTS.includes(k)) HUD.scene(k); return HUD.sceneNow; }
  function hudNext() {
    if (navigator.webdriver && !window.__hudScenes) return;
    if (!hudBag.length) hudBag = FOOTS.slice().sort(() => Math.random() - 0.5);
    let k = hudBag.shift();
    if (k === footNow || k === HUD.sceneNow) {
      // 袋子裡剩下的都不能用（常見：最後一張剛好是最下面那張）→ 重洗一袋接上，再換
      if (!hudBag.some((x) => x !== footNow && x !== HUD.sceneNow)) hudBag = hudBag.concat(FOOTS.filter((x) => x !== k).sort(() => Math.random() - 0.5));
      const alt = hudBag.findIndex((x) => x !== footNow && x !== HUD.sceneNow);
      if (alt >= 0) { const t = hudBag[alt]; hudBag[alt] = k; k = t; }
    }
    HUD.scene(k);
  }
  let footHost = null; let footMode = ''; let footIO = null; let footVisible = true; let footLifeT = 0; let footLook = 0; let footLookT = 0; let footRaf = 0;
  const footRunning = () => !!footHost && footHost.isConnected && footVisible && !document.hidden && !document.documentElement.classList.contains('is-still') && !document.documentElement.classList.contains('no-motion') && !RM;
  const rnd2 = (a, b) => a + Math.random() * (b - a);
  function footLife() {
    footLifeT = 0;
    if (!footHost || !footHost.isConnected) return;
    const next = (ms) => { footLifeT = setTimeout(footLife, ms); };
    const box = footHost.querySelector(':scope > .sf-over');
    if (!box || footMode !== 'over' || !footRunning()) { next(4000); return; }
    const night = tod() === 'night';
    const pool = ['gulls', 'gulls', 'boat'].concat(night ? ['shoot', 'shoot'] : ['plane', 'balloon']).filter((k) => !box.querySelector(`.sf-ev.${k}.go`) && !(k === 'boat' && ['isles', 'palms'].includes(footNow)));   // 版本 699：樹畫在圖裡的場景不出帆船
    const k = pool[Math.floor(Math.random() * pool.length)];
    if (k) {
      const e = box.querySelector(`.sf-ev.${k}`);
      e.style.setProperty('--dur', `${({ boat: rnd2(50, 75), gulls: rnd2(14, 20), plane: rnd2(22, 30), balloon: rnd2(60, 85), shoot: 1.3 }[k]).toFixed(1)}s`);
      e.classList.toggle('rev', k !== 'shoot' && k !== 'plane' && Math.random() < 0.5);
      if (k === 'shoot') e.style.left = `${rnd2(10, 70).toFixed(0)}%`;
      e.classList.remove('go'); void e.offsetWidth; e.classList.add('go');
      e.onanimationend = () => e.classList.remove('go');
    }
    next(rnd2(5000, 14000));
  }
  function footLoop() {
    footRaf = 0;
    if (!footRunning()) return;
    footLook += (footLookT - footLook) * 0.08;
    footHost.style.setProperty('--lx', footLook.toFixed(3));
    if (Math.abs(footLookT - footLook) > 0.002) footRaf = requestAnimationFrame(footLoop);
  }
  function footSync() {
    if (!footHost || !footHost.isConnected || !want()) return;
    const film = footNow === 'road' || footNow === 'drive';
    let over = footHost.querySelector(':scope > .sf-over');
    if (film) {
      FOOT.scene(footNow); if (FOOT.mount(footHost)) { footMode = 'film'; FOOT.scene(footNow); FOOT.photo(picUrl); } else footMode = '';
    } else {
      FOOT.unmount();
      if (!over) { over = el('sf-over', ['boat', 'gulls', 'balloon', 'plane', 'shoot'].map((k) => el(`sf-ev ${k}`))); over.setAttribute('aria-hidden', 'true'); footHost.append(over); }
      footMode = 'over';
    }
    if (over) over.hidden = film;
    footHost.dataset.live = footMode; footHost.dataset.scene = footNow;
    footHost.style.setProperty('--bh', `${footHost.clientHeight || 150}px`); footHost.style.setProperty('--bw', `${footHost.clientWidth || 400}px`);
    if (!footLifeT) footLifeT = setTimeout(footLife, rnd2(1500, 3500));
  }
  function footLive(host) {
    if (!host || !want()) return;
    if (footHost !== host) {
      footHost = host;
      if (footIO) footIO.disconnect();
      footIO = new IntersectionObserver((es) => { es.forEach((x) => { footVisible = x.isIntersecting; host.classList.toggle('is-off', !x.isIntersecting); }); });
      footIO.observe(host);
      if (!footLive.bound) {
        footLive.bound = true;
        window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; footLookT = (e.clientX / innerWidth - 0.5) * 2; if (!footRaf && footRunning()) footRaf = requestAnimationFrame(footLoop); }, { passive: true });
        window.addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; footLookT = Math.max(-1, Math.min(1, e.gamma / 25)); if (!footRaf && footRunning()) footRaf = requestAnimationFrame(footLoop); }, { passive: true });
        window.addEventListener('resize', () => { if (footHost && footHost.isConnected) { footHost.style.setProperty('--bh', `${footHost.clientHeight || 150}px`); footHost.style.setProperty('--bw', `${footHost.clientWidth || 400}px`); } }, { passive: true });
      }
    }
    footSync();
  }
  function paintStill(v) {
    const t = tod();
    if (v.dataset.name === 'shore') {
      if (!footNow) { footNow = FOOTS[Math.floor(Math.random() * FOOTS.length)]; try { hudNext(); } catch (e) { console.error('三格的場景', e); } }
      placePic(v, footNow);
      const scene = footNow !== 'road';
      if (v.dataset.tod === t && v.dataset.scene === footNow) return;
      v.dataset.scene = footNow; v.classList.toggle('is-scene', scene);
      if (scene) {
        v.dataset.tod = t;
        v.style.backgroundImage = `url("${FOOTDIR}${footNow}-${t}.webp${VER ? `?v=${VER}` : ''}")`;
        v.style.backgroundSize = 'cover'; v.style.backgroundRepeat = 'no-repeat'; v.style.backgroundPosition = '50% 50%';
        return;
      }
      v.dataset.tod = '';
    }
    if (v.dataset.tod === t) return; v.dataset.tod = t;
    const ls = STILL[v.dataset.name];
    v.style.backgroundImage = ls.map((k) => `url("${url(`${t}-${k}`)}")`).join(',');
    // 頁首（sky）取天空＋地平線遠方的城市＋一點海（版本 659：照預覽那張的取景），是天氣圖、不是大道；天氣（多雲、下雨、雷雨）由 real.css 疊上去
    v.style.backgroundSize = ls.map((k) => (k === 'back' ? (v.dataset.name === 'sky' ? skySize(v) : 'cover') : 'auto 100%')).join(',');
    v.style.backgroundRepeat = ls.map((k) => (k === 'back' ? 'no-repeat' : 'repeat-x')).join(',');
    v.style.backgroundPosition = ls.map((k) => (k === 'back' ? (v.dataset.name === 'sky' ? '50% 20%' : '55% 50%') : '0 0')).join(',');
    v.querySelectorAll('.sf-sg').forEach((g) => { g.style.backgroundImage = `url("${url(`${t}-glint${g.dataset.k}`)}")`; });
  }
  // 版本 659：詳細頁右下角的背圖跟著天色換（real.css 看 html[data-pano]）
  const sky = () => { try { const t = tod(); if (document.documentElement.dataset.pano !== t) document.documentElement.dataset.pano = t; } catch (e) { /* 算不出天色就用黃昏那張 */ } };
  sky();
  setInterval(() => { sky(); stills.forEach((v) => { if (!v.isConnected) stills.delete(v); else if (!document.hidden) paintStill(v); }); }, 60000);
  window.StreetFilm = { still, foot, FOOTS, scenePhoto, todNow: tod, mount, photo, lights, signs, want, refresh: () => { HUD.refresh(); FOOT.refresh(); stills.forEach(paintStill); }, get on() { const F = HUD.F; return !!F && !F.dead && F.root.isConnected; }, get tod() { const F = HUD.F; return F ? F.t : ''; }, get ready() { const F = HUD.F; return !!F && F.root.classList.contains('is-ready'); }, get footLive() { return footMode; }, hud, get hudScene() { return HUD.sceneNow; } };
})();

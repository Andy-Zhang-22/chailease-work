/*
 * 系統上的風景（版本 706；使用者 2026/12/27「目前系統的畫質…我覺得還是不行」→ 看了光線追蹤的樣張選「七個場景全部換」、「我所有再系統上的景都用這個算」「物件也都是要這樣算」）。
 *
 * 七個場景（大道、公路、海、城市、遠山、沙洲、棕櫚）× 白天／黃昏／夜晚都用 Blender 光線追蹤算好（tools/real-art/blender/），
 * 三種構圖各算一套：m＝手機三格（直的）、d＝電腦三格與手機的長條、w＝電腦的長條；畫面多寬就讀哪一套，只讀正在用的那一張。
 *
 * 一份（make）的疊法，由下到上：
 *   .sf-cam（滑鼠視差）> .sf-box（那張圖實際畫出來的範圍，裡面全部用「佔整張圖的比例」擺，跟圖一定對得上）
 *     canvas.sf-cv  底圖＋城市長到第幾階段＋停著的船（本週拜訪幾場就幾艘）合成一張
 *     canvas.sf-gl  同一張圖交給顯示卡動：海面照遮罩流動、雲慢慢飄、樹葉搖；太慢自己降畫質，再慢就停在上面那張
 *     .sf-win／.sf-bcn  亮著的窗＝今天通數、樓頂紅燈
 *     .sf-life      會經過的東西（帆船、熱氣球、海鷗、流星），用前景的剪影遮住，會從樹與欄杆後面經過
 *     .sf-bill／.sf-road  照片看板、照著車道開的車
 * 位置資料（海平線、窗、車道、路燈…）是算圖時從攝影機投影出來的：assets/img/real/cg/<場景>-<構圖>.json。
 * 捲出畫面、詳細頁打開、分頁在背景、減少動態效果時全部停住。約到拜訪的一鏡到底照舊用即時 3D（street3d.js，只在那幾秒開）。
 * 自動化瀏覽器預設不開（window.__forceFilm 才開）。
 */
(() => {
  const AUTO = navigator.webdriver && !window.__forceFilm;
  const RM = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const VER = (() => { const s = document.currentScript && document.currentScript.src; const m = s && s.match(/[?&]v=([^&]+)/); return m ? m[1] : ''; })();
  const vq = VER ? `?v=${VER}` : '';
  const DIR = 'assets/img/real/cg/';
  const url = (f, ext) => `${DIR}${f}.${ext || 'webp'}${vq}`;
  const root = document.documentElement;
  const R = window.Rest && window.Rest.auto ? window.Rest : null;   // 公司電腦：看名單時停、手停下來才動（rest.js）；其他裝置是 null、照舊一直動
  // 時段：照真實時間（16:30～18:30 黃昏、19:00～5:00 夜晚）；__tod 可以指定（0 白天、0.5 黃昏、1 夜晚，跟 street3d 一樣）
  const tod = () => {
    if (typeof window.__tod === 'number') return window.__tod >= 0.85 ? 'night' : window.__tod >= 0.35 ? 'dusk' : 'day';
    if (window.Season && window.Season.allnight()) return 'night';   // 過渡期：跨年整天都是晚上版（season.js）
    const d = new Date(); const hh = d.getHours() + d.getMinutes() / 60;
    if (hh >= 19 || hh < 5) return 'night'; if (hh >= 16.5) return 'dusk'; return 'day';
  };
  /* 清晨薄霧（使用者 2026/12/28「都做」）：早上 5:00～8:30、沒下雨、不是節慶期間，水面和山腳有一層薄霧慢慢飄、斜斜照下來的光；7:30 以後慢慢散掉。回傳濃度 0～1 */
  const dawn = () => {
    if (typeof window.__dawn === 'number') return window.__dawn; if (navigator.webdriver) return 0;
    const wx = root.dataset.weather; if (wx === 'rain' || wx === 'storm') return 0;
    const d = new Date(); const hh = d.getHours() + d.getMinutes() / 60; return hh < 5 || hh >= 8.5 ? 0 : Math.min(1, (hh - 5) * 2 + 0.4, 8.5 - hh);
  };
  const want = () => !AUTO && !!document.body && typeof window.IntersectionObserver === 'function';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const el = (cls, kids) => { const e = document.createElement('div'); e.className = cls; (kids || []).forEach((k) => e.append(k)); return e; };
  const fmtOf = (w, h) => { const r = w / Math.max(1, h); return r < 1.45 ? 'm' : r < 4 ? 'd' : 'w'; };

  /*
   * 跨年的白天、黃昏（版本 752；使用者 2026/12/30「我都要影片且真實度要高」→ 選「真實照片會動，跨年白天先上」）：真的淡水河空拍做成 8 秒接得起來的影片，
   * 雲、河、車、塔吊、2027 氣球在動；晴、雨各一支（tools/real-art/photo/）。七個場景這段時間都放這一支，晚上照舊是煙火夜景。
   * 先放一張不會動的（webp），看得到、該動的時候才載影片；影片載不到、不能自動播，就停在那一張。hor＝直的裁切時對準哪裡。
   */
  const REAL = { m: { real: 1, w: 972, h: 922, hor: 0.42 }, d: { real: 1, w: 1400, h: 690, hor: 0.36 }, w: { real: 1, w: 2160, h: 378, hor: 0.5 } }; const bad = new Set();
  /*
   * 真的實拍影片（版本 753 起，tools/real-art/footage）：r-<影片>-<時段>[-rain]，1600×900 一支三種構圖共用。CLIP 的數字是天際線、海平線在畫面多高的地方；
   * SHOT 是哪個場景、什麼時候放哪一支（day｜day-rain｜dusk｜dusk-rain｜night｜night-rain，夜裡下雨同一個名字）。節慶還是節慶自己的圖，跨年照舊。
   */
  const CLIP = {
    'sanchong-day': 0.27, 'sanchong-dusk': 0.28, 'sanchong-night': 0.3, 'taipei-day': 0.55, 'taipei-dusk': 0.62, 'taipei-night': 0.7, 'ocean-day': 0.38, 'ocean-dusk': 0.57, 'cape-day': 0.33, 'cape-dusk': 0.36, 'gulls-day': 0.37, 'cliff-dusk': 0.34,
    'lagoon-day': 0.22, 'red-dusk': 0.46, 'coast-day': 0.24, 'drive-day': 0.2, 'basin-dusk': 0.52, 'hill-night': 0.5, 'palm-night': 0.4, 'highway-night': 0.26, 'bridge-night': 0.3, 'city-day': 0.24, 'port-day': 0.26, 'city-dusk': 0.5, 'coast-dusk': 0.24, 'port-dusk': 0.26, 'f-zhongyuan-night': 0.7, 'f-zhongqiu-night': 0.36,
  };
  /* 沒有實拍影片的區用真的照片做成會動的（版本 755，live.py）：區 → [天際線高度, 誰拍的, 維基共享的檔名]。三個時段同一支名字，照片要寫出處 */
  const AREAS = {
    xinzhuang: [0.5, '新北市政府', 'Xinzhuang_Sub-city_Center_Skyline.jpg'], luzhou: [0.68, 'Taiwankengo（CC BY-SA 4.0，有修改）', 'Loochow_District_Banner.jpg'], bali: [0.8, 'Ludovic Lubeigt（CC BY-SA 2.0，有修改）', 'Cityscape_Bali_(New_Taipei_City,_Taiwan)_20160207.jpg'],
    wugu: [0.22, 'bryan...（CC BY-SA 2.0，有修改）', 'Wugu,_New_Taipei_City,_Taiwan.jpg'], tamsui: [0.64, 'Ludovic Lubeigt（CC BY-SA 2.0，有修改）', 'Tamsui_skyline,_New_Taipei,_Taiwan_20160213.jpg'], linkou: [0.62, '寺人孟子（CC BY-SA 4.0，有修改）', '新北市林口區南勢埔.jpg'],
    shulin: [0.13, '新北市政府', 'Cityscape_of_Shulin,_New_Taipei_City.jpg'], taishan: [0.46, 'lienyuan lee（CC BY 3.0，有修改）', 'Taishan_泰山_-_panoramio.jpg'],
    'taishan-night': [0.3, 'Yi-Ting Chen（CC BY-SA 2.0，有修改）', 'Taishan_Toll_Station_with_traffic_light_trail_20040902b.jpg'],
    // 版本 757：新北其他區、臺北、桃園、基隆（信義用臺北 101 的實拍影片，見 SHOT）
    banqiao: [0.78, 'Heeheemalu（CC BY-SA 4.0，有修改）', 'Banqiao,_New_Taipei_Skyline_20260804.jpg'], 'banqiao-night': [0.6, 'Heeheemalu（CC BY-SA 4.0，有修改）', 'Banqiao_skyline.jpg'],
    zhonghe: [0.34, '陶 澤中（CC BY 2.0，有修改）', 'Cityscape_of_Zhonghe_2013.jpg'], 'zhonghe-dusk': [0.46, 'Ken Marshall（CC BY 2.0，有修改）', 'Zhonghe_skyline.jpg'],
    tucheng: [0.27, 'Ken Marshall（CC BY 2.0，有修改）', 'Tucheng_Skyline_2018.jpg'],
    xindian: [0.28, '新北市政府', 'Bitan_Weir_and_Bridges_on_Xindian_River.jpg'], 'xindian-night': [0.42, 'xiangyang17（CC BY 2.0，有修改）', 'Xindian,_New_Taipei_Night_Cityscape_20241005_(54044415661).jpg'],
    sanxia: [0.43, '曾成訓（CC BY 2.0，有修改）', 'Sanxia_District_from_Yuanshan.jpg'], 'sanxia-dusk': [0.39, '台湾でSamuel in Taiwan（CC BY-SA 2.0，有修改）', '2014-07-20_Skyline_of_Sanxia_from_the_Yuanshan_(mountain),_New_Taipei.jpg'], 'sanxia-night': [0.53, 'Aaron TW（CC BY-SA 2.0，有修改）', 'Night_cityscape_of_Sanxia,_New_Taipei_2019.jpg'],
    xizhi: [0.52, 'yc ku（CC BY 2.0，有修改）', 'Xizhi,_New_Taipei_Cityscape_2020.jpg'],
    ruifang: [0.16, 'Taiwankengo（CC BY-SA 4.0，有修改）', '2014_Ruifang_New_Taipei_TAIWAN.jpg'],
    yonghe: [0.5, 'midnightbreakfastcafe（CC BY 2.0，有修改）', 'Fuhe_Bridge_in_Taipei,_Taiwan_20230624.jpg'],
    daan: [0.5, 'Heeheemalu（CC BY-SA 4.0，有修改）', 'Daan,_Taipei_Skyline_2026.jpg'],
    beitou: [0.56, 'shih-chen yang（CC BY-SA 2.0，有修改）', '2018-01-13_Skyline_in_Beitou.jpg'],
    shilin: [0.6, '迷惘的人生（CC BY-SA 2.0，有修改）', '20220926_Shuangxi_Riverside_Park.jpg'],
    songshan: [0.42, 'Taiwankengo（CC BY-SA 4.0，有修改）', 'Minquan_Bridge2017_TAIWAN_(cropped).jpg'],
    neihu: [0.6, 'Cheng-en Cheng（CC BY-SA 2.0，有修改）', 'Neihu_Skyline_from_Songshan_Airport.jpg'],
    wanhua: [0.36, 'Jirka Matousek（CC BY 2.0，有修改）', 'Skyline_of_West_Taipei,_Taiwan_20220225.jpg'],
    zhongshan: [0.6, '玄史生（CC BY 3.0，有修改）', 'National_No.1_Freeway_Viaduct_View_from_Taipei_Grand_Hotel_20100822.jpg'],
    wenshan: [0.45, 'Felix Filnkoessl（CC BY-SA 2.0，有修改）', '2017-07-09_view_of_urban_Taipei_from_Maokong.jpg'],
    datong: [0.42, "Bob Tan（CC BY 4.0，有修改）", "Aerial_panorama_of_Taipei's_west_from_the_perspective_of_Tamsui_River.jpg"], 'datong-dusk': [0.5, 'ynes95（CC BY-SA 2.0，有修改）', 'Taipei_Skyline_from_Zhongxiao_Wharf_2015.jpg'],
    nangang: [0.45, 'brian25_tw（CC BY-SA 4.0，有修改）', 'Nangang,_Taipei_Skyline_20250928.jpg'],
    taoyuan: [0.5, 'Heeheemalu（CC BY-SA 4.0，有修改）', 'Taoyuan_Zhonglu_Skyline_20231104.jpg'],
    zhongli: [0.61, 'Tzuhsun Hsu（CC BY-SA 2.0，有修改）', 'Zhongli_Skyline.jpg'],
    pingzhen: [0.63, 'Foxy1219（CC BY-SA 4.0，有修改）', 'Pingzhen_District_Scenery_2025-01-28.jpg'], 'pingzhen-night': [0.69, 'Foxy1219（CC BY-SA 4.0，有修改）', 'Longgang_Nightscene_2023-08-28_02.jpg'],
    luzhu: [0.66, '毛貓大少爺（CC BY-SA 2.0，有修改）', '桃園大竹重劃區20201220.jpg'], 'luzhu-night': [0.45, 'L. Chang（公有領域）', 'Nankan_Creek_Night.jpg'],
    keelung: [0.34, 'Taiwankengo（CC BY-SA 4.0，有修改）', '2022_Port_of_Keelung.jpg'],
    /* 宜蘭 12 鄉鎮市（版本 761） */
    suao: [0.48, 'Taiwankengo（CC BY-SA 4.0，有修改）', "2018_Nanfang'ao_Third_Fishing_Port_i.jpg"], luodong: [0.43, 'Bob Tan（CC BY 4.0，有修改）', 'Luodong_Township_Aerial_Panorama_facing_the_mountains.jpg'],
    toucheng: [0.55, 'Chensiyuan（CC BY-SA 4.0，有修改）', '1_toucheng_wushigang_2017_aerial_pano.jpg'], jiaoxi: [0.4, 'Bob Tan（CC BY 4.0，有修改）', 'Jiaoxi_Township_with_Turtle_Island_龜山島_on_the_horizon.jpg'],
    dongshan: [0.41, 'Bob Tan（CC BY-SA 4.0，有修改）', 'Dongshan_township,_Yilan_from_above.jpg'], zhuangwei: [0.4, 'Bob Tan（CC BY 4.0，有修改）', 'Yilan_County_in_Taiwan_from_above.jpg'],
    yuanshan: [0.4, 'lienyuan lee（CC BY 3.0，有修改）', '逸仙村蓮田_Lotus_Fields_at_Yixian_Village_-_panoramio.jpg'],
    sanxing: [0.46, 'Outlookxp（CC BY-SA 4.0，有修改）', '三星蔥田.jpg'], ydatong: [0.41, 'Taiwankengo（CC BY-SA 4.0，有修改）', '2025_Leshui,_Datong_Township,_Yilan_M4.jpg'],
    nanao: [0.56, 'Ken Marshall（CC BY 2.0，有修改）', "Electricity_pylons_on_green_paddy_fields_in_Nan'ao_with_blue_sky_and_clouds_in_the_background.jpg"], yilan: [0.43, 'mk_is_here（CC BY 2.0，有修改）', 'Side_view_of_Yilan_Bridge_on_2_December_2018.jpg'],
    // 版本 758：剩下的 22 區
    yingge: [0.36, 'lienyuan lee（CC BY 3.0，有修改）', '三鶯大橋_San-Ying_Bridge_-_panoramio.jpg'],
    shenkeng: [0.16, 'lienyuan lee（CC BY 3.0，有修改）', '深坑_Shen_Keng_-_panoramio.jpg'],
    shiding: [0.28, 'Jirka Matousek（CC BY 2.0，有修改）', 'Shiding,_Taiwan_(51872185612).jpg'],
    pinglin: [0.16, 'lienyuan lee（CC BY 3.0，有修改）', '國道五號_Freeway_No._5_-_panoramio.jpg'],
    wulai: [0.16, 'Bernard McManus（CC BY 2.0，有修改）', '2010-12-29_buildings_along_Nanshih_River_in_Wulai.jpg'], 'wulai-night': [0.3, 'Ray Terrill（CC BY-SA 2.0，有修改）', '2012-07-03_night_in_Wulai.jpg'],
    sanzhi: [0.24, 'Taiwankengo（CC BY-SA 4.0，有修改）', '三芝區圓山里梯田FUJI2307.jpg'], 'sanzhi-dusk': [0.3, 'Taiwankengo（CC BY-SA 4.0，有修改）', '三芝田心子2017b.jpg'],
    shimen: [0.385, 'Felix Filnkoessl（CC BY-SA 2.0，有修改）', 'Beautiful_blue_sea_near_Shimen_Cave.jpg'], 'shimen-dusk': [0.42, '蘇鐿顯（CC BY-SA 4.0，有修改）', 'Shimen_（Stone）_Arch_su_i_hsien_01.jpg'],
    jinshan: [0.5, 'Taiwankengo（CC BY-SA 4.0，有修改）', 'Jhongjiao_Bay新北市金山中角灣2017.jpg'],
    wanli: [0.38, 'Johan Jönsson (Julle)（CC BY-SA 4.0，有修改）', 'Utsikt_från_Guihou.jpg'],
    gongliao: [0.5, '陳文振（CC BY-SA 3.0，有修改）', '新社旁的雙溪河_-_panoramio.jpg'],
    shuangxi: [0.34, 'lienyuan lee（CC BY 3.0，有修改）', 'Mudan_Village_牡丹_-_panoramio.jpg'],
    pingxi: [0.16, 'lumoplank（CC0，有修改）', 'Shifen_-_Shifen4812.jpg'],
    zhongzheng: [0.92, 'Lord Koxinga（CC BY-SA 3.0，有修改）', '2010_07_23420_7019_Zhongzheng_District,_Taipei,_Streets_in_Taipei,_Traffic_signals,_Road_signs,_Taiwan.JPG'],
    bade: [0.92, 'Casiocasio（CC BY-SA 4.0，有修改）', '2019八德擴大都計.jpg'], 'bade-dusk': [0.33, 'pang yu liu（CC BY-SA 2.0，有修改）', '2017-08-05_八德擴大重劃區.jpg'],
    yangmei: [0.44, 'Foxy1219（CC BY-SA 4.0，有修改）', 'Flower_meadows_Yangmei_Shanghu_Village_01.jpg'], 'yangmei-night': [0.42, 'Junyu-K（CC BY-SA 4.0，有修改）', '202407楊梅區東森山莊夜景_f7_38mm焦距.jpg'],
    daxi: [0.27, 'lienyuan lee（CC BY 3.0，有修改）', '大溪橋_Daxi_Bridge_-_panoramio_(6).jpg'],
    longtan: [0.17, 'Ken Marshall（CC BY 2.0，有修改）', 'Shimen_Dam_Overlook.jpg'], 'longtan-dusk': [0.56, 'Foxy Who（CC BY-SA 3.0，有修改）', 'Sunset_-_panoramio_-_Foxy_Who_-(^∀^)-.jpg'],
    guishan: [0.62, 'Padai（CC BY-SA 4.0，有修改）', 'A7_Apartment.jpg'],
    dayuan: [0.255, 'Junyu-K（CC BY 4.0，有修改）', '202608_The_end_of_Laojie_River.jpg'], 'dayuan-night': [0.44, 'Woodford Yang（CC BY 3.0，有修改）', '337,_Taiwan,_桃園市大園區沙崙里_-_panoramio.jpg'],
    guanyin: [0.33, 'lienyuan lee（CC BY 3.0，有修改）', '廣興埤塘_Guangxing_Pond_-_panoramio.jpg'],
    xinwu: [0.19, 'lienyuan lee（CC BY 3.0，有修改）', '新屋海岸_Xinwu_Coast_-_panoramio.jpg'],
    fuxing: [0.52, 'ABOVE THE SKY（CC BY-SA 4.0，有修改）', 'Pyasan,_Taoyuan.jpg'],
  };
  const SHOT = {
    sanchong: ['sanchong', 'sanchong', 'sanchong', 'sanchong', 'sanchong'],   // 白天、白天下雨、黃昏、黃昏下雨、晚上
    city: ['taipei', 'city', 'taipei', 'city', 'taipei'], sea: ['ocean', 'ocean', 'ocean', 'ocean', 'bridge'], hills: ['cape', 'cape', 'cape', 'coast', 'hill'], isles: ['gulls', 'port', 'cliff', 'port', 'palm'],
    xinyi: ['taipei', 'city', 'taipei', 'city', 'taipei'],   // 信義＝臺北 101 那幾支
    palms: ['lagoon', 'ocean', 'red', 'ocean', 'palm'], road: ['coast', 'coast', 'basin', 'coast', 'highway'], drive: ['drive', 'coast', 'red', 'city', 'highway'],
  };
  Object.entries(AREAS).forEach(([k, a]) => { if (k.includes('-')) { CLIP[k] = a[0]; return; } SHOT[k] = [k, k, k, k, k]; ['day', 'dusk', 'night'].forEach((t) => { if (!CLIP[`${k}-${t}`]) CLIP[`${k}-${t}`] = a[0]; }); });
  const clipOf = (sc, t, wet) => `${SHOT[sc][t === 'night' ? 4 : (t === 'day' ? 0 : 2) + (wet ? 1 : 0)]}-${t}`;
  const realOf = (sc, t, fmt) => {
    if (!window.Season) return ''; const se = window.Season.of(sc); const wet = se.wet ? '-rain' : ''; const ny = se.ny && !isArea(sc) ? `ny-${t}-${fmt}${t === 'night' && window.Season.wet() ? '-rain' : wet}` : '';
    const has = SHOT[sc] && !se.fest && !se.fw && (isArea(sc) || !navigator.webdriver || window.__shots);   // 自動化瀏覽器平常照舊放算好的圖（鯨魚、車燈那些的測試要用），要測實拍就設 window.__shots
    const k = ny || (se.real ? (wet && (se.fest === 'qixi' || se.fest === 'zhongqiu') ? 'r-palm-night-rain' : `r-f-${se.fest}-${t}${wet}`) : has ? `r-${clipOf(sc, t, se.wet)}${wet}` : ''); return bad.has(k) ? '' : k;
  };
  const gradeOf = (k) => { const g = k && window.FilmGrade && window.FilmGrade[k]; return g ? `brightness(${g[0]}) saturate(${g[1]})` : 'none'; };   // 版本 768：統一調色
  const REALN = { m: { real: 1, w: 972, h: 922, hor: 0.5 }, d: { real: 1, w: 1600, h: 500, hor: 0.52 }, w: { real: 1, w: 2160, h: 506, hor: 0.5 } };   // 跨年晚上（版本 760）：手機是臺北 101 近景，電腦是象山看出去的整片夜景
  const realJ = (k, sc, t, fmt) => (k.startsWith('ny-night') ? REALN[fmt] : k.startsWith('ny-') ? REAL[fmt] : { real: 1, w: 1600, h: 900, hor: CLIP[k.replace(/^r-|-rain$/g, '')] || 0.4 });

  /* ── 圖與位置資料：同一張只讀一次；久沒用的放掉，手機記憶體才不會越用越多 ── */
  const cache = new Map();
  function keep(k, make1) {
    let p = cache.get(k); if (p) { cache.delete(k); cache.set(k, p); return p; }
    p = make1().catch((e) => { cache.delete(k); throw e; }); cache.set(k, p);
    while (cache.size > 24) cache.delete(cache.keys().next().value);
    return p;
  }
  const img = (f) => keep(f, () => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(new Error(`載不到 ${f}`)); i.src = url(f); }));
  const info = (f) => keep(`${f}.json`, () => fetch(`${DIR}${f}.json${vq}`).then((r) => { if (!r.ok) throw new Error(`載不到 ${f}`); return r.json(); }));

  /*
   * 場景跟著戰績（版本 703；使用者 2026/12/27「全都做」）：城市跟著這個月的拜訪進度長高（四個階段；月初前七天留一層上個月長到哪的淡影），
   * 黃昏起亮窗燈＝今天通數（最多 90），停的船＝本週拜訪場數（最多 7，只放在最下面那張，那裡沒有字）。數字由 app.js 給（stats）。
   */
  const ST = { calls: 0, week: 0, stage: -1, ghost: -1, floor: 0 };
  /*
   * 城市前面的工地（版本 731；使用者 2026/12/29「趕快做塔吊」）：兩支動臂式塔吊在蓋一棟樓，這個月每多一場拜訪多一層，到月目標蓋滿 18 層。
   * [左緣、寬（佔圖寬）、水線比海平線低多少（佔圖高）]；放右邊：左邊是海報的字，中間是煙火跟停的船
   */
  const SITE = { m: [0.625, 0.36, 0.014], d: [0.8, 0.19, 0.014], w: [0.872, 0.072, 0.018] }; const FLOORS = 18;
  const floors = (n, goal) => (!(n > 0) ? 0 : !(goal > 0) ? Math.min(FLOORS, n) : n >= goal ? FLOORS : Math.max(1, Math.min(FLOORS - 1, Math.round(n / goal * FLOORS))));
  const films = [];
  /** app.js 每次重畫名單頁時給：今天通數、本週拜訪場數、這個月與上個月的拜訪場數、月目標 */
  function stats(o) {
    o = o || {}; const num = (v) => Math.max(0, Math.round(Number(v) || 0));
    const stage = (n, goal) => { const r = goal > 0 ? n / goal : 0; return r >= 1 ? 3 : r >= 0.6 ? 2 : r >= 0.25 ? 1 : 0; };
    const st = stage(num(o.month), num(o.goalMonth));
    const ghost = new Date().getDate() <= 7 ? stage(num(o.lastMonth), num(o.goalMonth)) : -1;
    const calls = Math.min(90, num(o.calls)); const week = num(o.week); const floor = floors(num(o.month), num(o.goalMonth)); const gh = ghost > st ? ghost : -1;
    if (calls === ST.calls && week === ST.week && st === ST.stage && gh === ST.ghost && floor === ST.floor) return;
    Object.assign(ST, { calls, week, stage: st, ghost: gh, floor }); films.forEach((f) => f.recount());
  }
  /* ── 讓圖動起來的顯示卡程式：k＝遮罩（紅＝水、綠＝會飄的天空、藍＝樹葉，越外面越大） ── */
  const FS = `precision highp float; varying vec2 v; uniform sampler2D I; uniform sampler2D K; uniform float t; uniform float hor; uniform float asp;
#ifdef GALE
#define SLANT .62
#define FAST 1.7
#else
#define SLANT .13
#define FAST 1.
#endif
#ifdef RAIN
    uniform sampler2D W; uniform float dpx;
#endif
    float h2(vec2 p){ p = fract(p * vec2(127.34, 311.71)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
#ifdef RAIN
    vec3 ring(vec2 g, float o){   // 雨滴打在水上：一圈一圈往外散（xy＝推開的方向、z＝亮的邊）
      vec2 i = floor(g), f = fract(g) - .5; float a = h2(i + o), b = h2(i * 1.7 + o + 3.1); float q = fract(t * (.85 + .5 * a) + b); vec2 c = (vec2(a, b) - .5) * .5; vec2 e = f - c; float d = length(e) + 1e-4; float R = q * .42; float w = exp(-pow((d - R) / .035, 2.)) * (1. - q) * step(.25, h2(i + o + floor(t * (.85 + .5 * a) + b) * .37)); return vec3(e / d * w, w); }
    float streak(vec2 p, float n, float sp, float len, float o){   // 一層雨絲：n＝一個畫面高幾格寬
      p.x += p.y * SLANT; vec2 g = vec2(p.x * n, p.y); float i = floor(g.x); float r = h2(vec2(i, o)); float y = g.y * (.9 + .3 * r) - t * FAST * sp * (.85 + .3 * r) - r * 17.; float j = floor(y / len); float q = h2(vec2(i, j + o)); float fy = fract(y / len); float fx = fract(g.x) - .5 - (q - .5) * .7; return step(.62, q) * smoothstep(0., .5, fy) * smoothstep(1., .85, fy) * exp(-fx * fx * 300.); }
#endif
    void main(){
      vec4 k = texture2D(K, v); float ph = v.x * 7.;
      vec2 d = k.b * vec2((sin(t * .8 + ph) * .0034 + sin(t * 1.9 + ph * 2.3) * .0012) / asp * 1.6 + (ns(v * vec2(70., 45.) + t * 1.2) - .5) * .0022, sin(t * 1.25 + ph * 1.7) * .0014);
#ifdef GALE
      d *= 1.9;   // 樹葉甩得比較大
#endif
#ifdef RAIN
      float wz = clamp((v.y - hor) / (1. - hor), 0.02, 1.); vec2 gr = vec2((v.x - .5) * asp / wz * 5.5, 3.2 / wz); float pd = max(texture2D(W, v).r, k.r * .7); vec3 rg = pd > .03 ? ring(gr, 0.) + ring(gr * 1.7 + 4.3, 7.) * .7 : vec3(0.); float rf = smoothstep(.04, .16, wz) * pd; d += rg.xy * vec2(1. / asp, .6) * .010 * rf * (.3 + wz);
#endif
      vec3 b = texture2D(I, v - d).rgb; vec3 c = b;
      if (k.g > .02) {
        float p = fract(t * .02), q = fract(p + .5), w = abs(p * 2. - 1.); vec2 f = vec2(.030 / asp * 1.6, -.004) * (.35 + .65 * clamp((hor - v.y) / hor, 0., 1.));
        vec2 u1 = v - f * (p - .5), u2 = v - f * (q - .5); float g1 = texture2D(K, u1).g, g2 = texture2D(K, u2).g;
        c = mix(b, mix(mix(b, texture2D(I, u1).rgb, g1), mix(b, texture2D(I, u2).rgb, g2), w), k.g * (1. - k.b));
      }
      if (k.r > .02) {
        float z = clamp((v.y - hor) / (1. - hor), 0., 1.); float s = 1. / (z + .05);
        float p = fract(t * .13), q = fract(p + .5), w = abs(p * 2. - 1.); vec2 f = vec2(.012 / asp, .055) * (.05 + z);
        vec2 n = vec2(ns(vec2(v.x * asp * 5. * s, s * 7. + t * .55)) - .5, ns(vec2(v.x * asp * 6. * s + 9., s * 9. - t * .8)) - .5) * vec2(.012 / asp, .010) * (.10 + z);
        vec2 u1 = v - f * (p - .5) + n, u2 = v - f * (q - .5) + n; float m1 = texture2D(K, u1).r, m2 = texture2D(K, u2).r;
        vec3 x = mix(mix(b, texture2D(I, u1).rgb, m1), mix(b, texture2D(I, u2).rgb, m2), w);
        float l = dot(x, vec3(.3, .59, .11)); float g = ns(vec2(v.x * asp * 26. * s, s * 34. + t * 1.1)) * ns(vec2(v.x * asp * 31. * s + t * .9, s * 27. - t * .7));
        x += x * smoothstep(.42, .85, l) * (smoothstep(.30, .62, g) * .55 - .07);
        c = mix(c, x, k.r);
      }
#ifdef RAIN
      c += (c * .55 + .05) * rg.z * rf * .55; vec2 p = vec2(v.x * asp, v.y); float s1 = streak(p, 34., 1.9, .34, 1.) * .8, s2 = streak(p, 62., 1.5, .22, 5.) * .55, s3 = streak(p, 110., 1.15, .14, 9.) * .38; vec3 lit = mix(vec3(.80, .85, .92), c * 1.5 + .12, .55); c = mix(c, lit, clamp((s1 + s2 + s3) * .46, 0., .5));
#endif
      gl_FragColor = vec4(c, 1.);
    }`;
  let slow = 0;   // 這台裝置慢的程度：1、2＝降解析度，3＝不用顯示卡動（所有場景共用）
  function motion(cv) {
    if ((slow > 2 && !R) || window.__noGL) return null;
    let gl = null; try { gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return null;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const mk = (def) => { const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, def + FS)); gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; const U = {}; ['I', 'K', 'W', 't', 'hor', 'asp', 'dpx'].forEach((n) => { U[n] = gl.getUniformLocation(pr, n); }); return { pr, U }; };
    const dry = mk(''); if (!dry) return null; let rain = null; let gale = null; let fw = null; let kind = '';   // 下雨、煙火的程式用到才編
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const tex = [0, 1, 4].map((i) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); return x; });
    const put = (i, src) => { gl.activeTexture(gl.TEXTURE0 + (i === 2 ? 4 : i)); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); };
    const o = { dead: false, picture: (c) => put(0, c), mask: (m) => put(1, m), draw: (t, hor) => {
      if (o.dead) return; const { pr, U } = kind === 'gale+rain' && gale ? gale : kind.endsWith('rain') && rain ? rain : dry; gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(U.I, 0); gl.uniform1i(U.K, 1); if (U.W) gl.uniform1i(U.W, 2 + 2); gl.uniform1f(U.t, t); gl.uniform1f(U.hor, hor); gl.uniform1f(U.asp, cv.width / cv.height); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (kind.startsWith('fw') && fw) fw.draw(t, hor, cv.width / cv.height, Math.max(1.6, cv.height / 330) / cv.width);
    },
    /* 天氣與節慶：rain＋積水的位置、fw＋煙火的倒影；空的＝平常 */
    season: (k, a, front, pos, fmt, trees, pool) => { kind = k; if (k === 'fw+rain') { rain = rain || mk('#define RAIN\n'); put(2, pool); } if (k === 'gale+rain') { gale = gale || mk('#define RAIN\n#define GALE\n'); if (a) put(2, a); else kind = ''; } else if (k === 'rain') { rain = rain || mk('#define RAIN\n'); if (a) put(2, a); else kind = ''; } else if (k.startsWith('fw')) { fw = fw || window.Season.fireworks(gl); if (fw && a) fw.load(a, front, pos, fmt, trees); else kind = ''; } } };
    cv.addEventListener('webglcontextlost', () => { o.dead = true; cv.classList.remove('is-on'); });
    return o;
  }

  /* 物件（tools/real-art/blender/objects.py，三種光各一張）：side／away／come 的圖裁成一樣大，車身佔圖寬幾成、輪子在圖的哪個高度是量出來的 */
  const OBJ = { side: { ar: 0.329, len: 0.914, base: 0.9331 }, away: { ar: 0.8239, len: 0.6902, base: 0.8945 }, come: { ar: 0.8239, len: 0.7293, base: 0.8865 }, boat: { ar: 0.4836, base: 0.6511 }, balloon: { ar: 0.6422 }, gulls: { ar: 0.4 } };
  const SIDE = ['super-red', 'super-teal', 'super-gold', 'super-pearl', 'sedan-silver', 'sedan-blue'];
  const FACE = ['super-red', 'super-pearl', 'sedan-silver', 'sedan-blue'];
  const one = (a) => a[Math.floor(Math.random() * a.length)];
  const SEA = { city: [0, 0.62], sea: [0, 1], hills: [0, 1], isles: [0, 1], palms: [0, 0.6], road: [0, 1] };   // 鯨魚、海豚可以出現的左右範圍（佔畫面）
  const WILD = { whale: { fw: 400, h: 330, n: 48, base: 0.8, w: 0.31, min: 170, max: 460 }, dolphin: { fw: 420, h: 200, n: 40, base: 0.77, w: 0.24, min: 140, max: 340 } };
  const isArea = (s) => !!(window.Area && window.Area.has(s));   // 今天拜訪的那一區（area.js）
  const TREES = { includes: (s) => ['isles', 'palms', 'road', 'drive'].includes(s) || isArea(s) };   // 有前景剪影（-f）的場景
  const seaOf = (s) => SEA[s] || (window.Area && window.Area.SEA[s]);
  const FX = { palms: 0.6 };   // 畫面比圖窄時，左右對準哪裡（沒寫＝正中間）

  /*
   * 一份場景。foot＝false 三格後面、'page' 其他分頁開頭的海報、true 最下面那張（只有這一份停船、放載照片的帆船與熱氣球）。
   */
  function make(foot) {
    let pending = ''; let F = null;
    const moor = foot === true;

    function build() {
      const r = el(`sfilm street3d${R ? ' is-rest' : ''}`); r.setAttribute('aria-hidden', 'true');
      const cv = document.createElement('canvas'); cv.className = 'sf-cv'; const gl = document.createElement('canvas'); gl.className = 'sf-gl';
      const win = el('sf-win'); const bcn = el('sf-bcn'); const glow = el('sf-glow');
      const life = el('sf-life', ['boat', 'gulls', 'balloon', 'shoot', 'whale', 'dolphin'].map((k) => el(`sf-ev ${k}`, k === 'gulls' ? [document.createElement('i')] : [])));
      const pic = document.createElement('img'); pic.alt = ''; pic.decoding = 'async';
      const bill = el('sf-bill is-empty', [pic, el('sf-frame')]);
      const road = el('sf-road', [el('sf-lane a', [el('sf-car')]), el('sf-lane b', [el('sf-car')])]);
      const site = el('sf-site', [document.createElement('img'), ...['a', 'b'].map((k) => el(`sf-hook ${k}`, [document.createElement('i')])), el('sf-red')]); site.firstChild.alt = ''; const deco = document.createElement('img'); deco.className = 'sf-deco'; deco.alt = ''; const vid = document.createElement('video'); vid.className = 'sf-vid'; vid.muted = true; vid.loop = true; vid.playsInline = true; vid.preload = 'none'; ['muted', 'loop', 'playsinline', 'disablepictureinpicture'].forEach((k) => vid.setAttribute(k, '')); vid.addEventListener('playing', () => { if (vid.dataset.src) vid.classList.add('is-in'); }); vid.addEventListener('error', () => vid.classList.remove('is-in'));
      const mist = el('sf-mist', ['a', 'b', 'l'].map((k) => document.createElement('i')));
      const box = el('sf-box', [cv, gl, vid, site, deco, mist, glow, win, bcn, el('sf-storm'), life, bill, road]); const cam = el('sf-cam', [box]); r.append(cam);
      return { root: r, cam, box, cv, gl, vid, site, deco, mist, win, bcn, glow, life, bill, road, t: '', sc: '', fmt: '', J: null, im: {}, photo: '', look: 0, lookT: 0, raf: 0, visible: true, ask: 0, m: null, last: 0, t0: performance.now() };
    }
    const running = () => !!F && !F.dead && F.visible && F.root.isConnected && !document.hidden && !root.classList.contains('is-still') && !root.classList.contains('no-motion') && !RM && (!R || (R.live && F.much));

    /* 薄霧：貼著海平線那一帶；樹、欄杆在霧前面 */
    function misty() {
      const sc = F.scene || 'road'; const se = window.Season ? window.Season.of(sc) : {}; const k = se.fw || se.wet || se.fest ? 0 : dawn(); const m = F.mist; m.classList.toggle('is-on', k > 0 && !!F.J && F.on === sc); if (!(k > 0)) return;
      const fmt = F.fmt || 'd'; const f = TREES.includes(sc) ? `url("${url(`${sc}-${fmt}-f`)}")` : 'none'; if (m.dataset.f !== f) { m.dataset.f = f; m.style.webkitMaskImage = m.style.maskImage = f; }
      m.style.setProperty('--mist', k.toFixed(2)); if (F.J) m.style.setProperty('--hz', `${(F.J.hor * 100).toFixed(1)}%`);
      if (!m.dataset.on) { m.dataset.on = '1'; ['mist-1', 'mist-2', 'beam'].forEach((n, i) => { m.children[i].style.backgroundImage = `url("${url(n)}")`; }); }
    }

    /* 該畫哪一張：場景、時段、構圖變了才重讀；讀好之前留著原本那張，讀好再淡過去 */
    function paint() {
      misty(); const sc = F.scene || 'road'; const se = window.Season ? window.Season.of(sc) : { key: '' }; const t = se.tod || tod(); const w = F.root.clientWidth || 400; const h = F.root.clientHeight || 150; const fmt = fmtOf(w, h) === 'w' && isArea(sc) ? 'd' : fmtOf(w, h);   // 各區只在首頁三格，最寬約 3.4 比 1，沒有長條版
      F.root.dataset.tod = t; F.root.dataset.scene = sc; F.root.dataset.fmt = fmt; F.root.dataset.season = se.key; F.root.classList.toggle('is-drive', sc === 'drive');
      if (F.t === t && F.sc === sc && F.fmt === fmt && F.se && F.se.key === se.key) { layout(); return; }
      F.t = t; F.sc = sc; F.fmt = fmt; F.se = se; const ask = F.ask += 1; const rf = foot === 'page' && fmt === 'd' ? 'w' : fmt; const real = realOf(sc, t, rf); F.fx = real.startsWith('ny-') && rf !== fmt ? 0.575 : 0;   // 海報：左邊是字，數字放右邊
       const key = `${sc}-${t}-${fmt}${se.gale && F.calmed !== sc && !isArea(sc) ? '-gale' : `${se.wet ? '-rain' : ''}${se.fest ? `-${se.fest}` : ''}`}`; if (real && F.J && F.im.real === real) { F.on = sc; F.root.dataset.src = key; layout(); return; }   // 換場景還是同一支：接著播
      F.root.dataset.src = key; const fk = se.real ? se.fest : ''; const kk = se.gale && F.calmed !== sc && !isArea(sc) ? '-gale' : se.fest ? `-${se.fest}` : '';
      (real ? img(real).then((b) => [b, realJ(real, sc, t, rf)]) : Promise.all([img(key), info(`${sc}-${fmt}`), img(`${sc}-${fmt}-k${kk}`).catch(() => null), se.wet && !se.fw ? img(`${sc}-${fmt}-wet`).catch(() => null) : se.fw ? img(`${sc}-${fmt}-fw`).catch(() => null) : null, se.fw && TREES.includes(sc) ? img(`${sc}-${fmt}-f`).catch(() => null) : null, se.wet && se.fw ? img(`${sc}-${fmt}-wet`).catch(() => null) : null])).then(([base, J, mask, extra, front, pool]) => {
        if (!F || F.dead || ask !== F.ask) return;
        if (F.root.classList.contains('is-ready')) { const old = document.createElement('canvas'); old.className = 'sf-old'; old.width = F.cv.width; old.height = F.cv.height; old.getContext('2d').drawImage(F.cv, 0, 0); old.style.cssText = F.box.style.cssText; F.cam.append(old); setTimeout(() => old.remove(), 1650); }
        F.J = J; F.on = sc; F.root.dataset.real = real; F.root.classList.toggle('is-real', !!real); reel(real); misty(); F.im = { real, base, mask, key, extra, front, pool }; stop();
        const front2 = TREES.includes(sc) ? `url("${url(`${sc}-${fmt}-f${kk === '-gale' ? kk : ''}`)}")` : 'none'; [F.life, F.life.previousSibling].forEach((e) => { e.style.webkitMaskImage = e.style.maskImage = front2; });
        F.life.querySelectorAll('.sf-ev').forEach((e) => { if (e.classList.contains('boat') || e.classList.contains('balloon')) e.style.backgroundImage = `url("${url(`o-${e.classList.contains('boat') ? 'boat' : 'balloon'}-${t}`)}")`; else if (e.classList.contains('gulls')) e.firstChild.style.backgroundImage = `url("${url(`o-gulls-${t}`)}")`; });
        F.bill.lastChild.style.backgroundImage = `url("${url(`o-board-${t}`)}")`;
        layout(); compose(); festoon(ask); F.root.classList.add('is-ready'); if (!F.moved) { F.moved = true; setTimeout(() => drive('a'), 900); setTimeout(() => drive('b'), rnd(4000, 9000)); setTimeout(life, rnd(1500, 3500)); setTimeout(thunder, rnd(3000, 8000)); } kick();
      }).catch((e) => { if (F && ask === F.ask && real) { bad.add(real); if (fk) window.Season.unreal(fk); F.sc = ''; paint(); return; }   // 真實影片的圖載不到：照平常的風景
        if (F && ask === F.ask && isArea(sc)) { noArea.add(sc); F.sc = ''; hudNext(true); return; }   // 那一區的圖載不到：照平常換場景
        if (F && ask === F.ask && se.gale && F.calmed !== sc) { F.calmed = sc; F.sc = ''; paint(); return; } if (F && ask === F.ask && !F.root.classList.contains('is-ready')) { console.error('場景的圖', e); F.miss = (F.miss || 0) + 1; F.sc = ''; if (F.miss > 2) fail(); else setTimeout(() => { if (F && !F.dead) { F.scene = FOOTS.find((x) => x !== sc && x !== 'road') || 'sea'; paint(); } }, 1500); } });
    }
    /* 真實影片：換成哪一支（空的＝收掉）；看得到、該動的時候才載、才播 */
    function reel(k) { const v = F.vid; F.box.style.setProperty('--grade', gradeOf(k)); if ((v.dataset.src || '') !== k) { v.dataset.src = k; v.classList.remove('is-in'); v.pause(); if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); } } roll(); }
    function roll() { const v = F.vid; const k = v.dataset.src; if (!k || !running()) { if (!v.paused) v.pause(); return; } if (!v.getAttribute('src')) v.src = url(k, 'mp4'); if (v.paused && !v.error) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } }
    function fail() {
      if (!F) return;
      F.root.remove(); F.dead = true; if (foot) return;   // 最下面、海報那一份掛掉：底下本來就有不會動的那張
      root.classList.remove('has-3d', 'has-film');
      try { if (window.Street3D && window.Street3D.__live) window.Street3D.__live(F.bar); } catch (e) { /* 沒有就是原本的插畫 */ }
    }
    /* 圖擺在哪：鋪滿（多留 2% 給滑鼠視差），海平線放在畫面差不多一半的地方，超出去的才裁 */
    function layout() {
      const J = F.J; if (!J) return; const w = F.root.clientWidth || 400; const h = F.root.clientHeight || 150; const pad = 1.02;
      const sc = Math.max(w * pad / J.w, h * pad / J.h); const bw = J.w * sc; const bh = J.h * sc;
      const x = (w - bw) * (F.fx || (J.real ? 0.5 : FX[F.sc]) || 0.5); const y = Math.max(h - bh * (1 - 0.01), Math.min(-bh * 0.01, h * (F.fmt === 'm' ? 0.56 : F.fmt === 'w' ? 0.58 : 0.54) - J.hor * bh));
      F.g = { w, h, x, y, bw, bh }; F.box.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${bw.toFixed(1)}px;height:${bh.toFixed(1)}px`;
      const q = (R ? [0.7, 0.5, 0.36, 0.36] : [1, 0.75, 0.55, 0.55])[slow]; const dpr = Math.min(window.devicePixelRatio || 1, 2); const gw = Math.round(Math.min(J.w, bw * dpr) * q); const gh = Math.round(gw * J.h / J.w);
      if (F.gl.width !== gw || F.gl.height !== gh) { F.gl.width = gw; F.gl.height = gh; if (F.m) F.m.draw(clock(), J.hor); }
      // 看板：立在路邊（照攝影機投影的位置）；手機三格不立，不壓字
      if (J.board) { const [x0, y0, x1, y1] = J.board; const bwid = (x1 - x0) * bw; F.bill.style.cssText = `left:${(x0 * 100).toFixed(2)}%;top:${(y0 * 100).toFixed(2)}%;width:${((x1 - x0) * 100).toFixed(2)}%;height:${((y1 - y0) * 100).toFixed(2)}%`; F.bill.classList.toggle('is-off', !foot && w < 700 || bwid < 30); }
    }
    /* 底圖＋城市＋船合成一張，交給顯示卡 */
    function compose() {
      const J = F.J; const { base, mask, key } = F.im; if (!J || !base) return;
      const st = F.se && F.se.fw ? 3 : Math.max(0, ST.stage); const gh = ST.ghost > st ? ST.ghost : 0; const n = moor && !(F.se && F.se.calm) ? Math.min(7, ST.week, (J.boats || []).length) : 0; const ask = F.ask;
      const opt = (f, need) => (need ? img(f).catch(() => null) : Promise.resolve(null));
      Promise.all([opt(`${key}-c${st}`, st > 0 && J.city), opt(`${key}-c${gh}`, gh > 0 && J.city), opt(`${key}-b`, n > 0), opt(`site-${F.t}-${ST.floor}`, J.city && F.sc === 'city'), J.city && F.sc === 'city' ? info('site').catch(() => null) : null]).then(([c, g, b, s, sj]) => {
        if (!F || F.dead || ask !== F.ask) return;
        const cv = F.cv; if (cv.width !== J.w || cv.height !== J.h) { cv.width = J.w; cv.height = J.h; }
        const x = cv.getContext('2d'); x.globalAlpha = 1; x.drawImage(base, 0, 0, J.w, J.h);
        const at = (im, q) => x.drawImage(im, q[0] * J.w, q[1] * J.h, (q[2] - q[0]) * J.w, (q[3] - q[1]) * J.h);
        if (c) at(c, J.cb); if (g) { x.globalAlpha = 0.18; at(g, J.cb); x.globalAlpha = 1; }
        site(x, s, sj);
        const boats = (c2) => { const [bx, by, bx1, by1] = J.bb; const sx = b.naturalWidth / (bx1 - bx); const sy = b.naturalHeight / (by1 - by); J.boats.slice(0, n).forEach(([p, r, p1, r1]) => { c2.drawImage(b, (p - bx) * sx, (r - by) * sy, (p1 - p) * sx, (r1 - r) * sy, p * J.w, r * J.h, (p1 - p) * J.w, (r1 - r) * J.h); }); };
        if (b) boats(x);
        F.root.dataset.stage = String(st); F.root.dataset.ghost = gh ? String(gh) : ''; F.root.dataset.moor = String(b ? n : 0);
        // 交給顯示卡（傳圖、編程式）那一下比較重：公司電腦等手停下來、要動了才做，一段一段來（wake）
        F.gear = () => { F.gear = null; if (!F.m || !mask) { F.gl.classList.remove('is-on'); return; } F.m.mask(mask); F.m.picture(cv); const e = F.im.extra; let front = F.im.front;
          if (e && F.se.fw && b) { front = document.createElement('canvas'); front.width = J.w; front.height = J.h; const y = front.getContext('2d'); if (F.im.front) y.drawImage(F.im.front, 0, 0, J.w, J.h); else y.fillRect(0, 0, J.w, J.h); y.globalCompositeOperation = 'destination-out'; boats(y); }   // 停著的船也要擋住後面的煙火（這張不透明的地方才看得到煙火）
          if (e && F.se.fw) { x.fillStyle = 'rgba(14,16,58,.24)'; x.fillRect(0, 0, J.w, J.h); F.m.picture(cv); } F.m.season(e && F.se.fw ? (F.im.pool ? 'fw+rain' : 'fw') : e && F.se.wet ? (F.se.gale ? 'gale+rain' : 'rain') : '', e, front, e && F.se.fw ? window.Season.POS[F.sc][F.fmt] : null, F.fmt, TREES.includes(F.sc), F.im.pool); F.m.draw(clock(), J.hor); F.gl.classList.add('is-on'); };
        F.canGl = !!mask; if (R) { F.gl.classList.remove('is-on'); wake(); } else { if (mask && !F.m && !RM && !root.classList.contains('no-motion')) F.m = motion(F.gl); F.gear(); }
        dots(); kick();
      });
    }
    /* 公司電腦：要動了才準備顯示卡，中間讓出來，手一動就不做了 */
    function wake() {
      if (!F || F.waking || !F.gear || !running()) return; F.waking = true;
      const next = (fn) => setTimeout(() => { if (!F || F.dead || !F.gear || !running()) { if (F) F.waking = false; return; } fn(); }, 60);
      next(() => { if (F.canGl && !F.m) F.m = motion(F.gl); next(() => { F.waking = false; F.gear(); kick(); }); });
    }
    /*
     * 白天、黃昏的跨年裝飾（使用者 2026/12/29「還是白天也有跨年版的?」）：金色氣球排的年份、氣球、彩旗，一張去背的圖疊在一般風景上，底圖不用重算。
     * 晚上照舊是煙火夜景。海、遠山、沙洲前面沒有樹擋著，共用一張。圖上寫 2027，過了這次跨年要重算（deco.py 的 YEAR）才會再出現。
     */
    function festoon(ask) {
      const e = F.deco; const on = F.se.ny && F.t !== 'night' && !F.vid.dataset.src; const f = on ? `${{ hills: 'sea', isles: 'sea' }[F.sc] || F.sc}-${F.t}-${F.fmt}-ny` : ''; if (e.dataset.src !== f) { e.dataset.src = f; e.classList.remove('is-on'); } if (!on) return;   // 換場景先收掉，前一張的樹影不會留在新的風景上
      img(f).then((i) => { if (F && !F.dead && ask === F.ask) { e.src = i.src; e.classList.add('is-on'); } }).catch(() => e.classList.remove('is-on'));   // 載不到就是一般的白天
    }
    /* 工地：圖疊在海上面（不會被雲、浪的動態拉歪），倒影畫進底圖，跟著水波晃 */
    function site(x, im, sj) {
      const J = F.J; const h = F.site; const on = !!(im && sj); h.classList.toggle('is-on', on); h.dataset.floor = on ? String(ST.floor) : ''; if (!on) return;
      const [l, w, d] = SITE[F.fmt] || SITE.d; const hi = w * J.w * sj.h / sj.w / J.h; const top = J.hor + d - sj.base * hi; h.style.cssText = `left:${(l * 100).toFixed(2)}%;top:${(top * 100).toFixed(2)}%;width:${(w * 100).toFixed(2)}%;height:${(hi * 100).toFixed(2)}%`;
      const pic = h.firstChild; if (pic.src !== im.src) pic.src = im.src;
      const L = sj.lv[ST.floor]; [...h.querySelectorAll('.sf-hook')].forEach((e, i) => { const [a, b] = L.hook[i]; e.style.cssText = `left:${(a * 100).toFixed(2)}%;top:${(b * 100).toFixed(2)}%;height:${((sj.base - 0.045 - b) * 100).toFixed(2)}%`; });
      const red = h.lastChild; red.textContent = ''; if (F.t !== 'day') L.bcn.forEach(([a, b], i) => { const p = document.createElement('i'); p.style.cssText = `left:${(a * 100).toFixed(2)}%;top:${(b * 100).toFixed(2)}%;animation-delay:${(-(i * 0.9) % 3.6).toFixed(2)}s`; red.append(p); });
      const c = document.createElement('canvas'); c.width = Math.round(w * J.w); c.height = Math.round(Math.min(1 - J.hor - d, hi * 0.62) * J.h); if (c.height < 4) return;
      const q = c.getContext('2d'); q.save(); q.translate(0, c.height); q.scale(1, -1); const full = hi * J.h * 0.62 / sj.base; q.drawImage(im, 0, c.height - full * sj.base, c.width, full); q.restore();
      const g = q.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.35, 'rgba(0,0,0,.26)'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.globalCompositeOperation = 'destination-in'; q.fillStyle = g; q.fillRect(0, 0, c.width, c.height);
      x.drawImage(c, l * J.w, (J.hor + d) * J.h);
    }
    function dots() {
      const J = F.J; const night = F.t !== 'day'; const st = F.se && F.se.fw ? 3 : Math.max(0, ST.stage);
      const fill = (host, list, lag) => { host.textContent = ''; list.forEach(([x, y], i) => { const p = document.createElement('i'); p.style.cssText = `left:${(x * 100).toFixed(3)}%;top:${(y * 100).toFixed(3)}%`; if (lag) p.style.animationDelay = `${(-(i * 0.83) % 3.6).toFixed(2)}s`; host.append(p); }); };
      fill(F.win, night ? ((J.win || [])[st] || []).slice(0, ST.calls) : []); fill(F.bcn, night ? (J.bcn || [])[st] || [] : [], true);
      fill(F.glow, J.lamps || []);
    }
    /* 動：一秒 30 格；兩格的間隔一直拉長＝這台太慢，降解析度，降兩次還是慢就停在合成好的那張 */
    const clock = () => (typeof window.__filmT === 'number' ? window.__filmT * 1000 : ((F && F.nap) || performance.now()) - (F ? F.t0 : 0)) / 1000;
    let gaps = [];
    function stop() { if (F.raf) cancelAnimationFrame(F.raf); clearTimeout(F.tm); F.tm = 0; F.raf = 0; F.last = 0; gaps = []; }
    function loop(now) {
      F.raf = 0; if (!running()) { F.last = 0; gaps = []; return; }
      const sh = F.lookT - F.look; if (Math.abs(sh) > 0.002) { F.look += sh * 0.08; F.cam.style.transform = `translate3d(${(-F.look * Math.min(9, F.g ? F.g.w * 0.008 : 5)).toFixed(2)}px,0,0)`; }
      const draws = F.m && !F.m.dead && !F.gear && !(R && slow > 2); const gapMin = draws ? (R ? 45 : 30) : 15;
      if (now - F.last >= gapMin) {
        if (F.last && draws) { gaps.push(now - F.last); if (gaps.length > (R ? 25 : 45)) { gaps.shift(); const mid = gaps.slice().sort((a, b) => a - b)[gaps.length >> 1]; if (mid > (R ? 85 : 58) && !window.__noSlow) { slow += 1; gaps = []; if (slow > 2) { films.forEach((o) => o.still()); } else films.forEach((o) => o.refresh()); } } }
        F.last = now; if (draws && F.m && F.J) F.m.draw(clock(), F.J.hor);
      }
      const more = Math.abs(F.lookT - F.look) > 0.002; if (R && draws && !more) F.tm = setTimeout(() => { F.tm = 0; F.raf = requestAnimationFrame(loop); }, 34); else if (draws || more) F.raf = requestAnimationFrame(loop);   // 公司電腦一秒約 20 格，中間不叫醒畫面
    }
    const kick = () => { if (F && !F.raf && !F.tm && running() && F.root.classList.contains('is-ready')) F.raf = requestAnimationFrame(loop); };

    /*
     * 車（版本 659「怎麼沒有超跑」、版本 706 換成光線追蹤的車）：大道＝遠的車道往左、近的往右；公路＝右邊往前開走、左邊迎面開來，
     * 照算圖時投影出來的車道軌跡縮放，大小跟路面一定對得上。手機上一次只過一台。
     */
    function drive(lane) {
      if (!F || F.dead) return;
      const again = (ms) => setTimeout(() => drive(lane), ms); const L = F.J && F.J.lanes;
      if (!running() || !L || F.on !== F.sc || !['road', 'drive'].includes(F.sc)) { again(3000); return; }
      if ((F.root.clientWidth || 400) < 700 && F.root.querySelector('.sf-lane.go')) { again(2500); return; }
      const e = F.road.querySelector(`.sf-lane.${lane}`); const c = e.firstChild; const g = F.g; let kf; let ms; let o;
      if (F.sc === 'road') {
        const far = lane === 'b'; const [y, m] = L[far ? 'far' : 'near']; o = OBJ.side; const mpx = m * g.bw; const cw = 4.7 * mpx / o.len; const ch = cw * o.ar; const top = y * g.bh - ch * o.base; const f = far ? ' scaleX(-1)' : '';
        c.style.backgroundImage = `url("${url(`o-${one(SIDE)}-${F.t}-side`)}")`; c.style.width = `${cw.toFixed(1)}px`; c.style.height = `${ch.toFixed(1)}px`; c.style.transformOrigin = '50% 50%';
        const xs = [-g.x - cw, -g.x + g.w]; if (far) xs.reverse(); kf = xs.map((x) => ({ transform: `translate3d(${x.toFixed(1)}px,${top.toFixed(1)}px,0)${f}` })); ms = (g.w + cw) / mpx / rnd(5, 8.5) * 1000;
      } else {
        const go = lane === 'a'; const P = L[go ? 'go' : 'come']; o = OBJ[go ? 'away' : 'come']; const max = P[0][2] * g.bw * 2 / o.len; const ch = max * o.ar; c.style.width = `${max.toFixed(1)}px`; c.style.height = `${ch.toFixed(1)}px`; c.style.transformOrigin = `50% ${(o.base * 100).toFixed(1)}%`;
        c.style.backgroundImage = `url("${url(`o-${one(FACE)}-${F.t}-${go ? 'away' : 'come'}`)}")`;
        kf = P.map(([x, y, m], i) => ({ offset: Math.pow(i / (P.length - 1), 1.7), opacity: i >= P.length - 2 ? 0 : 1, transform: `translate3d(${(x * g.bw - max / 2).toFixed(1)}px,${(y * g.bh - ch * o.base).toFixed(1)}px,0) scale(${(m / P[0][2]).toFixed(4)})` }));
        if (!go) kf = kf.reverse().map((k) => ({ ...k, offset: 1 - k.offset })); ms = rnd(7500, 11000);
      }
      e.classList.add('go'); const an = c.animate(kf, { duration: ms, fill: 'both' }); F[`car${lane}`] = an;
      const end = () => { e.classList.remove('go'); if (F && F[`car${lane}`] === an) again(rnd(2500, lane === 'a' ? 9000 : 15000)); }; an.onfinish = end; an.oncancel = end;
    }
    /* 天上、海上偶爾經過的東西 */
    function life() {
      if (!F || F.dead) return;
      const next = (ms) => setTimeout(life, ms); const J = F.J; const g = F.g;
      if (!running() || !J || !g) { next(4000); return; }
      const night = F.t === 'night'; const busy = (k) => F.life.querySelector(`.sf-ev.${k}.go`);
      const pool = (F.se && (F.se.gale || (F.se.wet && window.Season.bolt())) ? [] : F.se && F.se.calm ? ['gulls'] : F.se && F.se.fw ? ['boat'] : F.se && F.se.wet ? ['gulls', 'boat'] : ['gulls', 'gulls', 'boat', 'boat'].concat(night ? ['shoot', 'shoot', 'balloon'] : ['balloon'])).filter((k) => !busy(k) && !(k === 'boat' && (+F.root.dataset.moor > 0 || F.sc === 'drive' || (isArea(F.sc) && !window.Area.COAST.includes(F.sc)))) && !(k === 'balloon' && F.root.querySelector('.sf-pic.is-balloon')));   // 海上停著船時不出（會從停著的船身上開過去）
      const k = pool.length ? one(pool) : '';
      if (k) {
        const e = F.life.querySelector(`.sf-ev.${k}`); const rev = Math.random() < 0.5; const hz = J.hor * g.bh; const vx = -g.x; let w; let h; let top; let ms;
        if (k === 'boat') { const s = (J.boats || [])[Math.floor(Math.random() * 3)]; h = (s ? (s[3] - s[1]) * 1.02 : 0.17) * g.bh; w = h * OBJ.boat.ar; top = (s ? s[1] : J.hor + 0.012 - 0.17 * OBJ.boat.base) * g.bh; ms = rnd(60000, 95000); }
        else if (k === 'balloon') { h = Math.min(g.h * 0.24, hz * 0.4); w = h * OBJ.balloon.ar; top = -g.y + g.h * rnd(0.05, 0.12); ms = rnd(75000, 110000); }
        else if (k === 'gulls') { w = Math.max(70, Math.min(g.w * 0.2, 190)); h = w * OBJ.gulls.ar; top = -g.y + g.h * rnd(0.06, 0.2); ms = rnd(14000, 21000); }
        else { w = Math.max(90, Math.min(190, g.w * 0.13)); h = 2.4; top = -g.y + g.h * 0.08; ms = 1300; }
        e.style.width = `${w.toFixed(1)}px`; e.style.height = `${h.toFixed(1)}px`; e.style.top = `${top.toFixed(1)}px`; e.style.setProperty('--rev', rev ? '1' : '0'); e.classList.add('go'); F.life.classList.add('has');
        const flip = rev && k !== 'shoot' ? ' scaleX(-1)' : ''; const xs = [vx - w, vx + g.w]; if (rev) xs.reverse();
        const kf = k === 'shoot' ? (() => { const x = vx + rnd(0.1, 0.7) * g.w; return [{ opacity: 0, transform: `translate3d(${x}px,0,0) rotate(24deg)` }, { opacity: 1, offset: 0.15 }, { opacity: 0, transform: `translate3d(${x + 220}px,96px,0) rotate(24deg)` }]; })()
          : k === 'boat' ? [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ transform: `translate3d(${(xs[0] + (xs[1] - xs[0]) * i / 8).toFixed(1)}px,${i % 2 ? 0.8 : -0.8}px,0) rotate(${i % 2 ? 0.7 : -0.7}deg)${flip}` })) : [{ transform: `translate3d(${xs[0].toFixed(1)}px,0,0)${flip}` }, { transform: `translate3d(${xs[1].toFixed(1)}px,${(k === 'balloon' ? -g.h * 0.05 : 0).toFixed(1)}px,0)${flip}` }];
        const an = e.animate(kf, { duration: ms, fill: 'both' }); const end = () => { e.classList.remove('go'); F.life.classList.toggle('has', !!F.life.querySelector('.go')); }; an.onfinish = end; an.oncancel = end; F.ev = (F.ev || []).filter((a) => a.playState === 'running' || a.playState === 'paused').concat(an);
      }
      if (k === 'boat' && Math.random() < 0.5) for (let i = 1; i < 4; i += 1) setTimeout(() => { const b = F && !F.dead && F.life.querySelector('.sf-ev.boat.go'); if (b && running()) wild('dolphin', b); }, i * rnd(9000, 15000));   // 海豚跟著船
      else if (!k || Math.random() < 0.5) wild();
      next(rnd(7000, 20000));
    }
    /*
     * 偶爾才看得到的驚喜（使用者 2026/12/29「2、3、4做」）：鯨魚躍出海面、海豚跳過去。wild.py 一格一格算好的圖，照格子播；
     * 有海的場景、沒下雨、海上沒有節慶的船才出來；鯨魚至少隔 4 分鐘、海豚隔 90 秒。要出來時才載圖。測試：StreetFilm.wild('whale')
     */
    function wild(what, near) {
      if (!F || F.dead || !F.J || !F.g || F.on !== F.sc || !seaOf(F.sc)) return false; const se = F.se || {}; if (se.wet || se.calm || se.fw || F.life.querySelector('.sf-ev.whale.go, .sf-ev.dolphin.go')) return false;
      const now = Date.now(); const born = F.born = F.born || now; let k = what; if (!k) { if (now - (F.whaleAt || born - 150000) > 240000 && Math.random() < 0.4) k = 'whale'; else if (now - (F.dolphinAt || born - 60000) > 90000 && Math.random() < 0.5) k = 'dolphin'; else return false; }
      const W = WILD[k]; const g = F.g; const J = F.J; const t = F.t; const w = Math.max(W.min, Math.min(W.max, g.w * W.w)); const h = w * W.h / W.fw; const hz = J.hor * g.bh; const dep = k === 'whale' ? 0.05 : 0.09; const deep = near ? near.offsetTop + near.offsetHeight * OBJ.boat.base + 6 : hz + (g.bh - hz) * dep; let x = -1;
      const rev = near ? near.style.getPropertyValue('--rev') === '1' : Math.random() < 0.5; const [lo, hi] = seaOf(F.sc);
      if (near) { const r = near.getBoundingClientRect(); const o = F.box.getBoundingClientRect(); x = rev ? r.left - o.left - w * 0.95 : r.right - o.left - w * 0.05; if (x < -g.x || x + w > -g.x + g.w) return false; }
      else { const n = +F.root.dataset.moor || 0; for (let i = 0; i < 14 && x < 0; i += 1) { const q = -g.x + rnd(lo * g.w, Math.max(lo * g.w + 1, hi * g.w - w)); const a = (q + w * 0.1) / g.bw; const b = (q + w * 0.95) / g.bw; if (!(J.boats || []).slice(0, n).some((s) => a < s[2] && b > s[0])) x = q; } if (x < 0) return false; }
      F[`${k}At`] = now; const f = `o-${k}-${t}`;
      img(f).then((im) => {
        if (!F || F.dead || F.t !== t || !running()) return; const e = F.life.querySelector(`.sf-ev.${k}`); const rows = Math.ceil(W.n / 8); e.style.backgroundImage = `url("${im.src}")`; e.style.backgroundSize = `${w * 8}px ${h * rows}px`; e.style.width = `${w.toFixed(1)}px`; e.style.height = `${h.toFixed(1)}px`; e.style.transform = `translate3d(${x.toFixed(1)}px,${(deep - h * W.base).toFixed(1)}px,0)${rev ? ' scaleX(-1)' : ''}`;
        const kf = []; for (let i = 0; i < W.n; i += 1) kf.push({ backgroundPosition: `${(-(i % 8) * w).toFixed(2)}px ${(-Math.floor(i / 8) * h).toFixed(2)}px`, opacity: Math.min(1, (W.n - i) / 9), easing: 'step-end' }); kf.push({ ...kf[W.n - 1], opacity: 0 });
        e.classList.add('go'); F.life.classList.add('has'); const an = e.animate(kf, { duration: W.n / 12 * 1000 * (k === 'whale' ? 1.25 : 1), fill: 'both' }); const end = () => { e.classList.remove('go'); F.life.classList.toggle('has', !!F.life.querySelector('.go')); }; an.onfinish = end; an.oncancel = end; F.ev = (F.ev || []).filter((a) => a.playState === 'running' || a.playState === 'paused').concat(an);
      }).catch(() => {}); return true;
    }
    /*
     * 打雷（天氣是雷雨才有）：遠方一道閃電，枝枒當場畫，每次都不一樣；雲被照亮、淡淡閃兩下。閃得慢、不刺眼，隔 9～26 秒一次。
     * 測試：StreetFilm.strike()
     */
    function thunder() { if (!F || F.dead) return; const s = window.Season; if (running() && s && s.bolt && s.bolt()) strike(); setTimeout(thunder, rnd(9000, 26000)); }
    function strike() {
      if (!F || F.dead || !F.J || !F.g) return false; const h = F.life.previousSibling; const { g, J } = F; const cv = document.createElement('canvas'); const q = Math.min(1.5, window.devicePixelRatio || 1); const bw = g.w; const top = Math.max(0, -g.y); const bot = (J.cb && F.im.key.startsWith('city') ? J.cb[1] + (J.hor - J.cb[1]) * 0.45 : J.hor) * g.bh; if (bot - top < 30) return false;
      cv.width = Math.round(bw * q); cv.height = Math.round((bot - top) * q); cv.style.cssText = `left:${-g.x}px;top:${top}px;width:${bw}px;height:${bot - top}px`; const c = cv.getContext('2d'); c.scale(q, q); const H = bot - top; const x0 = rnd(0.12, 0.88) * bw; const segs = [];
      const path = (x, y, dx, len, wd, lv) => { const P = [[x, y]]; let a = dx; const n = Math.max(6, Math.round(len / Math.max(3, H * 0.022))); for (let i = 0; i < n; i += 1) { a = a * 0.72 + rnd(-1, 1) * 0.95 + Math.max(-0.8, Math.min(0.8, dx)) * 0.28; x += Math.max(-1.3, Math.min(1.3, a)) * len / n; y += len / n * rnd(0.55, 1.25); if (y > H) { y = H; P.push([x, y]); break; } P.push([x, y]); if (lv < 3 && Math.random() < (lv ? 0.07 : 0.15)) path(x, y, a + (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 1), (H - y) * rnd(0.18, 0.5), wd * 0.45, lv + 1); } segs.push([P, wd]); };
      path(x0, -4, rnd(-0.35, 0.35), H * 1.25, Math.max(1.3, H * 0.009), 0); c.lineCap = 'round'; c.lineJoin = 'round';
      [[9, 'rgba(120,130,255,.10)'], [4, 'rgba(165,175,255,.28)'], [1, 'rgba(250,250,255,.98)']].forEach(([m, col]) => segs.forEach(([P, wd]) => { c.strokeStyle = col; c.lineWidth = Math.max(0.6, wd * m); c.beginPath(); P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }));
      c.globalCompositeOperation = 'destination-in'; const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,.15)'); gr.addColorStop(0.22, 'rgba(0,0,0,1)'); gr.addColorStop(0.9, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = gr; c.fillRect(0, 0, bw, H);
      const sky = el('sf-flash'); sky.style.background = `radial-gradient(ellipse ${(bw * 0.55).toFixed(0)}px ${(H * 0.95).toFixed(0)}px at ${(x0 - g.x).toFixed(0)}px ${(top + H * 0.12).toFixed(0)}px, rgba(196,204,255,.62), rgba(150,160,240,.24) 48%, rgba(120,130,220,.05) 100%)`; h.textContent = ''; h.append(sky, cv);
      const o = { duration: 1500, fill: 'both' }; const a = cv.animate([{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 0.35, offset: 0.16 }, { opacity: 0.9, offset: 0.24 }, { opacity: 0, offset: 0.62 }, { opacity: 0 }], o); sky.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.05 }, { opacity: 0.4, offset: 0.17 }, { opacity: 0.75, offset: 0.25 }, { opacity: 0 }], o); a.onfinish = () => { h.textContent = ''; }; return true;
    }
    /* 停與走：捲出去、詳細頁打開、整頁停住時，車與會經過的東西停在原地 */
    function sync() { if (!F || F.dead) return; const on = running(); if (R) { F.root.classList.toggle('is-rest', !on); if (on && F.nap) { F.t0 += performance.now() - F.nap; F.nap = 0; } else if (!on && !F.nap) F.nap = performance.now(); if (on) wake(); } [F.cara, F.carb].concat(F.ev || []).forEach((a) => { if (!a) return; if (on && a.playState === 'paused') a.play(); else if (!on && a.playState === 'running') a.pause(); }); roll(); if (on) kick(); else stop(); }

    function mount(bar) {
      if (!bar || !want() || (F && F.dead)) return false;
      if (!F) {
        F = build();
        window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; F.lookT = (e.clientX / innerWidth - 0.5) * 2; kick(); }, { passive: true });
        window.addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; F.lookT = Math.max(-1, Math.min(1, e.gamma / 25)); kick(); }, { passive: true });
        new IntersectionObserver((es) => { es.forEach((x) => { F.visible = x.isIntersecting; F.much = x.intersectionRatio >= 0.45; F.root.classList.toggle('is-off', !x.isIntersecting); }); sync(); }, R ? { threshold: [0, 0.45] } : undefined).observe(F.root);
        if (R) R.on(sync);
        if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (F && !F.dead && F.root.isConnected && F.root.clientWidth) paint(); }).observe(F.root);
        document.addEventListener('visibilitychange', sync);
        new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
        setInterval(() => { if (F && !F.dead && F.root.isConnected && !document.hidden) paint(); }, 60000);
      }
      F.bar = bar;
      if (pending && !F.scene) F.scene = pending;
      if (F.root.parentNode !== bar) { if (moor) bar.append(F.root); else bar.prepend(F.root); }
      if (!foot) root.classList.add('has-3d', 'has-film');
      if (F.root.clientWidth) paint();
      return true;
    }
    // 我的照片 → 看板（原圖直接貼在畫面上，框是算好的）
    function photo(u) {
      if (!F) return;
      const i = F.bill.firstChild; F.photo = u || ''; F.bill.classList.toggle('is-empty', !u);
      if (!u) { i.removeAttribute('src'); return; }
      if (i.getAttribute('src') !== u) { i.classList.add('is-out'); const go = () => { i.src = F.photo || u; i.classList.remove('is-out'); }; if (i.getAttribute('src')) setTimeout(go, 380); else go(); }
    }
    // 本週達標、收工：路燈亮起來（白天也看得到光暈）
    function lights(on) { if (F) F.root.classList.toggle('is-lit', !!on); }
    const unmount = () => { if (F && F.root.parentNode) F.root.remove(); };
    /* 換場景：正在開的車、正在經過的東西先收掉（位置是照原本那張圖算的） */
    const scene = (k) => {
      pending = k; if (!F || F.dead || F.scene === k) return; F.scene = k;
      ['a', 'b'].forEach((l) => { const a = F[`car${l}`]; if (a) a.cancel(); F.road.querySelector(`.sf-lane.${l}`).classList.remove('go'); }); (F.ev || []).forEach((a) => a.cancel()); F.ev = [];
      if (F.root.isConnected && F.root.clientWidth) paint(); else F.root.dataset.scene = k;
    };
    const api = { mount, unmount, photo, wild, strike, lights, scene, sync, recount: () => { if (F && !F.dead && F.J) compose(); }, still: () => { if (F && R) stop(); else if (F) { F.gl.classList.remove('is-on'); F.m = null; stop(); } }, get sceneNow() { return (F && F.scene) || pending || 'road'; }, refresh: () => { if (F && !F.dead && F.root.isConnected && F.root.clientWidth) paint(); }, get F() { return F; } };
    films.push(api); return api;
  }
  const HUD = make(false);
  const PAGE = make('page');   // 版本 705：行事曆、名單池、新聞開頭那張海報後面的那一份
  const FOOT = make(true);
  const { photo, lights } = HUD;
  const mount = (bar) => { const ok = HUD.mount(bar); if (ok) keepShot(bar); return ok; };

  /*
   * 不會動的小景：頁首 sky（天氣圖：晴、多雲、下雨各一套，跟著 html[data-weather] 換）、名單頁最底下 shore（上面會再掛一份會動的，這張是還沒載好、載不到時的底）。
   */
  const STILL = { sky: 1, shore: 'road', beach: 'palms', cove: 'isles' };
  const stills = new Set();
  function still(host, name) {
    if (!want() || !STILL[name] || !host) return false;
    let v = host.querySelector(':scope > .sf-still');
    if (!v) { v = document.createElement('div'); v.className = `sf-still street3d-view sf-still-${name}`; v.setAttribute('aria-hidden', 'true'); host.prepend(v); }
    if (name === 'sky' && !host.querySelector(':scope > .s3d-veil')) { const veil = document.createElement('i'); veil.className = 's3d-veil'; v.after(veil); }
    v.dataset.name = name; stills.add(v); paintStill(v);
    host.classList.add('has-view'); root.classList.add(`has-3d-${name}`);
    if (name === 'shore') { try { footLive(host); } catch (e) { console.error('最下面的風景', e); } }
    return true;
  }
  /*
   * 最底下那張圖的場景（版本 669；使用者 2026/12/26「不要都同一個場景」「每個分頁都隨機換一下」）：
   * 每換一個分頁抽下一張：一輪七張抽完才重洗，所以連著幾個分頁不會重複。
   */
  const FOOTS = ['road', 'sea', 'city', 'hills', 'isles', 'palms', 'drive'];
  let footNow = ''; let footBag = [];
  function foot(k) {
    if (!FOOTS.includes(k)) {
      if (!footBag.length) { footBag = FOOTS.filter((x) => x !== footNow).sort(() => Math.random() - 0.5); if (footNow) footBag.splice(1 + Math.floor(Math.random() * footBag.length), 0, footNow); }
      k = footBag.shift();
    }
    footNow = k; pageFix();
    stills.forEach((v) => { if (v.dataset.name === 'shore') paintStill(v); });
    try { footSync(); } catch (e) { console.error('最下面的風景', e); }
    try { hudNext(); } catch (e) { console.error('三格的場景', e); }
    return k;
  }
  /*
   * 我的照片融進最下面的場景（版本 675；使用者 2026/12/26 選「照片融進風景裡」）：大道、公路 → 路邊的看板（固定放）；
   * 海、遠山、沙洲 → 帆船；城市、棕櫚 → 熱氣球。船與熱氣球都在，但帆、球皮上的照片是隨機出現（沒有時是白帆、條紋球皮）。
   * 照片是這台裝置上的 blob 網址，由 app.js 給（scenePhoto），不進程式、不上傳；沒放照片就什麼都不加。
   */
  const PIC = { sea: 'boat', hills: 'boat', isles: 'boat', city: 'balloon', palms: 'balloon' };
  let picUrl = ''; let picPlain = false;
  function placePic() {
    const F = FOOT.F; if (!F || F.dead) return;
    let p = F.root.querySelector(':scope > .sf-pic'); const kind = PIC[footNow] || '';
    if (!picUrl || !kind) { if (p) p.remove(); return; }
    if (!p) { const b = document.createElement('span'); b.className = 'sp-body'; const i = document.createElement('img'); i.alt = ''; i.decoding = 'async'; b.append(i); const top = document.createElement('i'); top.className = 'sp-top'; p = document.createElement('div'); p.append(b, top); F.root.append(p); }
    p.className = `sf-pic is-${kind}${picPlain ? ' is-plain' : ''}`; p.dataset.scene = footNow;
    const i = p.querySelector('img'); if (!picPlain && i.getAttribute('src') !== picUrl) i.src = picUrl;
  }
  function scenePhoto(u, plain) { picUrl = u || ''; picPlain = !!plain; placePic(); FOOT.photo(picUrl); PAGE.photo(picUrl); }
  /*
   * 三格後面的場景（版本 687；使用者 2026/12/26「上面那個3Ｄ大道也是」）：跟最下面那張一樣每換一個分頁抽下一張，一輪抽完才重洗，
   * 而且不跟最下面現在那張同一個。自動化瀏覽器固定是大道（測試要指定場景就叫 StreetFilm.hud('sea')）。
   */
  let hudBag = [];
  /*
   * 今天去哪一區拜訪，三格後面就固定是那一區（版本 747；area.js）：app.js 每次重畫名單頁時給場景名字，沒有就是空的。
   * 晚上遇到節慶（煙火那些）讓給節慶；那一區的圖載不到就照平常換場景。版本 753 起只放有實拍影片的區（SHOT）。自動化瀏覽器預設不換（測試要就設 window.__areas）。
   */
  let areaNow = ''; let areaNext = false; let hereMine = false; const noArea = new Set();
  /*
   * 版本 759（使用者 2026/12/30「另外我想要首頁的風景跟著我的定位來換」）：人在北北基桃哪一區，後面就是哪一區；移動了就跟著換。
   * 位置是天氣那邊問到的（weather.js place()：真的定位、或他自己選的那一區；猜不準、沒拿到、預設的新莊都不算），不另外問一次。
   * 先後：人在哪裡 → 今天要去拜訪的那一區 → 平常換場景。只記區的代號在這台裝置兩小時（一打開就先放那一區，不用等定位），不存座標、不送出去。
   */
  const HERE = 'sf-here'; const HERE_MS = 2 * 60 * 60 * 1000; let hereNow = ''; let hereAt = 0;
  try { const [t, k, m] = (localStorage.getItem(HERE) || '').split('|'); if (Date.now() - Number(t) < HERE_MS && Date.now() >= Number(t) && isArea(k)) { hereNow = k; hereAt = Number(t); hereMine = m === '1'; } } catch (e) { /* 無痕 */ }
  /** p＝weather.js place()：{ city, district }；null＝這次等不到（兩小時內照用上一次的）；''＝沒有位置可用 */
  function here(p) {
    if (p === null) { if (hereNow && Date.now() - hereAt > HERE_MS) hereNow = ''; else return areaOn(); } else { const k = p && window.Area ? window.Area.of(p.city, p.district) : ''; hereNow = isArea(k) ? (ALIAS[k] || k) : ''; hereAt = Date.now(); hereMine = !!(hereNow && p && p.picked); }
    try { if (hereNow) localStorage.setItem(HERE, `${hereAt}|${hereNow}${hereMine ? '|1' : ''}`); else localStorage.removeItem(HERE); } catch (e) { /* 無痕 */ }
    return area();
  }
  const okArea = (k) => !!(k && (SHOT[k] || window.__areas) && !noArea.has(k));
  const areaKey = () => (areaNext && okArea(areaNow) && !hereMine ? areaNow : okArea(hereNow) ? hereNow : areaNow);   // 版本 768：今天還有沒去的拜訪 → 下一站；都去完或沒排 → 人在哪裡 → 今天最後一站
  const areaOn = () => (areaKey() && (SHOT[areaKey()] || window.__areas) && !noArea.has(areaKey()) && !(navigator.webdriver && !window.__areas) && !(tod() === 'night' && window.Season && window.Season.FEST[window.Season.pick()]) ? areaKey() : '');
  function area(k, nx) { if (k !== undefined) { areaNow = isArea(k) ? (ALIAS[k] || k) : ''; areaNext = !!nx && (ALIAS[nx] || nx) === areaNow; try { localStorage.setItem('sf-area', `${new Date().toDateString()}|${areaNow}`); } catch (e) { /* 無痕 */ } } const on = areaOn(); if (on) { if (HUD.sceneNow !== on) { HUD.scene(on); credit(); } } else if (isArea(HUD.sceneNow)) hudNext(true); stills.forEach((v) => { if (v.dataset.name === 'sky' && v.isConnected) paintStill(v); }); credit(); return on; }
  function hud(k) { if (isArea(k) || FOOTS.includes(k)) HUD.scene(k); return HUD.sceneNow; }
  let hudBegan = false;   // 跨年只有打開後的第一張固定放城市（接開場影片），之後照換
  /* 剛打開、三格還沒掛上去時先決定第一張是哪個場景，開場影片（epic.js）才能馬上載；三格出來就用這一張。今天要去的那一區：同一天前一次打開時記過就先用 */
  let early = '';
  function begin() {
    if (navigator.webdriver && !window.__hudScenes) return null;
    if (!early) { if (!areaNow) try { const [d, a] = (localStorage.getItem('sf-area') || '').split('|'); if (d === new Date().toDateString() && isArea(a)) areaNow = a; } catch (e) { /* 無痕 */ } early = areaOn() || (window.Season && (window.Season.scene() || window.Season.first())) || one(FOOTS.filter((x) => x !== footNow)); }
    const se = window.Season ? window.Season.of(early) : {}; const t = se.tod || tod();
    return { dataset: { real: realOf(early, t, innerWidth < 900 ? 'm' : 'd'), scene: early, season: se.key || '', src: `${early}-${t}-${innerWidth < 900 ? 'm' : 'd'}${se.wet ? '-rain' : ''}${se.fest ? `-${se.fest}` : ''}` } };
  }
  function hudNext(must) {
    const here = areaOn(); if (here) { hudBegan = true; HUD.scene(here); return; }
    if (navigator.webdriver && !window.__hudScenes) { if (must) HUD.scene('road'); return; }
    if (early && !hudBegan && !isArea(early)) { hudBegan = true; HUD.scene(early); return; }
    const fs = window.Season && (window.Season.scene() || (!hudBegan && window.Season.first())); hudBegan = true; if (fs) { HUD.scene(fs); return; }   // 節慶前後一週：固定那個節慶的場景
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
  /*
   * 其他分頁開頭那張海報（#epHero）的場景（版本 705；使用者 2026/12/27「除了主力名單那頁，其他分頁上方的風景也要隨機更換跟會移動啊」）：
   * 跟三格後面同一套——七個場景、每換一個分頁抽下一張、一輪抽完才重洗、不跟同一頁最下面那張同一個；會動的東西也是同一份（make）。
   * 自動化瀏覽器固定是海（測試要指定場景就叫 StreetFilm.page(host, 'city')）；載不到圖時那一份自己拿掉，底下是原本那張不會動的。
   */
  let pageBag = [];
  function pagePick() {
    if (navigator.webdriver && !window.__hudScenes) return PAGE.sceneNow === 'road' && !PAGE.F ? 'sea' : PAGE.sceneNow;
    if (window.Season && window.Season.scene()) return window.Season.scene();
    const ok = (x) => x !== footNow && x !== PAGE.sceneNow;
    if (!pageBag.some(ok)) pageBag = pageBag.concat(FOOTS.filter(ok).sort(() => Math.random() - 0.5));
    const i = pageBag.findIndex(ok);
    return i >= 0 ? pageBag.splice(i, 1)[0] : PAGE.sceneNow;
  }
  function page(host, pick) {
    if (!host) return '';
    if (FOOTS.includes(pick)) PAGE.scene(pick);
    else if (pick || !PAGE.F) PAGE.scene(pagePick());
    if (PAGE.mount(host)) PAGE.photo(picUrl);
    return PAGE.sceneNow;
  }
  // 最下面那張換了之後剛好跟海報同一張 → 海報再抽一張（只在海報看得到的時候）
  function pageFix() { const F = PAGE.F; if (F && !F.dead && F.root.isConnected && F.bar && !F.bar.hidden && !(window.Season && window.Season.scene()) && PAGE.sceneNow === footNow && !(navigator.webdriver && !window.__hudScenes)) PAGE.scene(pagePick()); }
  let footHost = null;
  function footSync() {
    if (!footHost || !footHost.isConnected || !want()) return;
    FOOT.scene(footNow || 'road'); const ok = FOOT.mount(footHost); if (ok) { FOOT.photo(picUrl); placePic(); }
    credit(); footHost.dataset.live = ok ? 'film' : ''; footHost.dataset.scene = footNow;
  }
  /* 照片是別人拍的（CC 授權要寫出處）：最下面的角落寫這時候用到的那幾張——跨年的淡水河、頁首的全景；都沒用到就收掉。實拍影片（Pexels）不用寫 */
  const FROM = {
    ny: ['Bob Tan（CC BY 4.0，有修改）', 'Aerial_panorama_of_Taipei%27s_west_from_the_perspective_of_Tamsui_River.jpg'],
    day: ['Taiwankengo（CC BY-SA 4.0，有修改）', 'Loochow_District_Banner.jpg'], night: ['品璉 江（CC BY 2.0，有修改）', 'Taipei_panorama.jpg'],
  };
  function creditArea() {   // 首頁放著那一區的照片影片時，在最下面多寫一行
    const sc = HUD.sceneNow; const f = realOf(sc, tod(), 'd'); const q = (!/dusk-rain/.test(f) && AREAS[`${sc}-${tod()}`]) || AREAS[sc]; const k = q && f.startsWith('r-') ? q[2] : ''; let a = footHost.querySelector(':scope > .sf-credit-area');
    if (!k) { if (a) a.remove(); return; } if (!a) { a = document.createElement('a'); a.className = 'sf-credit sf-credit-area'; a.target = '_blank'; a.rel = 'noopener'; footHost.append(a); }
    a.href = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(k)}`; a.textContent = `首頁照片：${q[1]}`;
  }
  function credit() {
    if (!footHost) return; creditArea(); const sky = [...stills].find((v) => v.dataset.name === 'sky' && v.isConnected); const s = (sky && sky.dataset.src) || '';
    const k = /^ny-(day|dusk)/.test(realOf(footNow || 'road', tod(), 'd')) ? 'ny' : s.startsWith('sky-r-night') ? 'night' : s.startsWith('sky-r-') ? 'day' : '';
    let a = footHost.querySelector(':scope > .sf-credit:not(.sf-credit-area)'); if (!k) { if (a) a.remove(); return; } if (a && a.dataset.k === k) return;
    if (!a) { a = document.createElement('a'); a.className = 'sf-credit'; a.target = '_blank'; a.rel = 'noopener'; footHost.append(a); }
    a.dataset.k = k; a.href = `https://commons.wikimedia.org/wiki/File:${FROM[k][1]}`; a.textContent = `${k === 'ny' ? '照片' : '頁首照片'}：${FROM[k][0]}`;
  }
  function footLive(host) { if (host && want()) { footHost = host; footSync(); } }
  /* 版本 768：各區白天那張照片的天際線在多高（tools/real-art/footage/skyline.py 算的），頁首那一條照這個裁——手機、公司電腦、Mac 都看得到天際線，不會只剩天空或地面 */
  const SKYLINE = {bade:0.43,bali:0.77,banqiao:0.77,beitou:0.43,cape:0.52,coast:0.2,daan:0.61,datong:0.44,daxi:0.38,dayuan:0.23,dongshan:0.44,drive:0.36,fuxing:0.53,gongliao:0.4,guanyin:0.21,guishan:0.49,gulls:0.44,jiaoxi:0.44,jinshan:0.43,keelung:0.31,lagoon:0.13,linkou:0.5,longtan:0.19,luodong:0.44,luzhou:0.58,luzhu:0.59,nanao:0.54,nangang:0.48,neihu:0.77,ocean:0.46,pinglin:0.51,pingxi:0.36,pingzhen:0.63,ruifang:0.72,sanchong:0.23,sanxia:0.44,sanxing:0.44,sanzhi:0.24,shenkeng:0.26,shiding:0.64,shilin:0.52,shimen:0.58,shuangxi:0.26,shulin:0.31,songshan:0.69,suao:0.3,taipei:0.59,taishan:0.57,tamsui:0.61,taoyuan:0.57,toucheng:0.26,tucheng:0.46,wanhua:0.32,wanli:0.49,wenshan:0.54,wugu:0.47,wulai:0.17,xindian:0.1,xinwu:0.5,xinzhuang:0.57,xizhi:0.7,yangmei:0.38,ydatong:0.4,yilan:0.37,yingge:0.39,yonghe:0.46,yuanshan:0.16,zhonghe:0.24,zhongli:0.74,zhongshan:0.64,zhongzheng:0.67,zhuangwei:0.13};
  const ALIAS = { wujie: 'luodong' };   // 照片拍得普通的鄉鎮改放隔壁最好的那一支（五結 → 羅東）
  /* 頁首的字在左邊：照片那一塊越亮，字後面調得越深（不是黑底，只是把那一塊風景壓暗一點） */
  function skyPos(v) {   // 天際線放在那一條的六成高（手機那條比較高，放五成五）
    const w = v.clientWidth || innerWidth; const h = v.clientHeight || 64; const ih = Math.max(h + 1, w * 9 / 16); const r = Number(v.dataset.hz) || 0.45;
    return Math.round(Math.max(0, Math.min(1, (r * ih - (w < 720 ? 0.55 : 0.6) * h) / (ih - h))) * 100);
  }
  function skyDim(v, src) {
    const im = new Image(); im.onload = () => { try { const c = document.createElement('canvas'); c.width = 16; c.height = 9; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 9); const hz = Number(v.dataset.hz) || 0.5; const y0 = Math.max(0, Math.min(6, Math.round(hz * 9) - 2)); const d = x.getImageData(0, y0, 8, 3).data; let L = 0; for (let i = 0; i < d.length; i += 4) L += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255; L /= d.length / 4;
      if (v.parentNode) v.parentNode.style.setProperty('--sky-dim', Math.max(0, Math.min(0.34, (L - 0.38) * 0.75)).toFixed(2)); } catch (e) { /* 讀不到就用預設 */ } }; im.src = src;
  }
  function paintStill(v) {
    const t = tod(); v.dataset.tod = t; let f;
    if (v.dataset.name === 'sky') {
      const wx = root.dataset.weather; const pk = window.Season ? window.Season.pick() : ''; const nyr = pk === 'newyear' && realOf('city', 'night', 'd').startsWith('ny-night'); const ny = pk === 'newyear' && !nyr; const fe = pk !== 'newyear' && pk !== 'rain' && window.Season && window.Season.FEST[pk] && !window.Season.real(pk) && (!window.Season.DAYLONG.includes(pk) || (t === window.Season.FEST[pk][1] && !window.Season.wet())) ? pk : ''; v.classList.toggle('is-fest', !!fe); f = ny ? `sky-night${window.Season.wet() ? '-rain' : ''}` : fe ? `sky-${fe}` : t !== 'night' && window.Season && window.Season.of('city').ny ? `sky-ny-${t}${window.Season.wet() ? '-rain' : ''}` : `sky-r-${t}${wx === 'rain' || wx === 'storm' ? '-rain' : wx === 'cloud' ? '-cloud' : ''}`;
      const ar = areaOn(); const af = ar ? realOf(ar, t, 'd') : ''; const here = af.startsWith('r-'); if (here) f = af;   // 人在哪一區（或今天去哪一區），頁首也放那一區（版本 762）
      v.dataset.hz = here ? String((!AREAS[`${ar}-${t}`] && SKYLINE[ar]) || Math.max(0.1, (CLIP[af.slice(2).replace(/-rain$/, '')] || CLIP[`${ar}-${t}`] || 0.45) - 0.15)) : '';
      v.classList.toggle('is-newyear', ny && !here); let b = v.querySelector('.sky-fw');   // 跨年：頁首換夜空，大樓後面放小煙火（cg.css）
      if (ny && !here && !b) { b = document.createElement('i'); b.className = 'sky-fw'; for (let i = 0; i < 6; i += 1) b.append(document.createElement('b')); v.append(b); } else if ((!ny || here) && b) b.remove();
    } else {
      if (v.dataset.name === 'shore') { if (!footNow) { footNow = one(FOOTS.filter((x) => x !== early)); try { hudNext(); } catch (e) { console.error('三格的場景', e); } } v.dataset.scene = footNow; }
      const sc = v.dataset.name === 'shore' ? footNow : STILL[v.dataset.name]; const fm = fmtOf(v.clientWidth || 390, v.clientHeight || 150); f = realOf(sc, t, fm) || `${sc}-${t}-${fm}`;
    }
    if (v.dataset.src !== f) {
      if (v.dataset.name === 'sky' && v.dataset.src && v.isConnected && !document.hidden) { const o = document.createElement('i'); o.className = 'sf-sky-old'; o.style.backgroundImage = v.style.backgroundImage; o.style.backgroundPosition = v.style.backgroundPosition; v.append(o); setTimeout(() => o.remove(), 1650); }   // 版本 768：頁首換圖慢慢溶過去
      if (v.dataset.name === 'sky') { skyDim(v, url(f)); v.style.setProperty('--grade', gradeOf(f)); }
      v.dataset.src = f; v.style.backgroundImage = `url("${url(f)}")`; v.style.backgroundPosition = v.dataset.hz ? `50% ${skyPos(v)}%` : f.startsWith('sky-ny') ? '50% 86%' : f.startsWith('sky-r-night') ? '50% 92%' : f.startsWith('sky-r') ? '50% 52%' : '';
    }
  }
  // 整頁的天色（real.css、epic.css 看 html[data-pano]）；天氣換了，頁首跟著換
  const sky = () => { try { const t = tod(); if (root.dataset.pano !== t) root.dataset.pano = t; } catch (e) { /* 算不出天色就用黃昏那張 */ } };
  sky();
  /*
   * 約到拜訪那幾秒：放一段算好的短片（tools/real-art/blender/film.py：鏡頭貼著超跑、繞到側面、升上去看海上的煙火），蓋在三格的風景上、字照樣在最上面。
   * 看得到才播；90 秒內回到三格也會補播；播完淡出拿掉。這台播不了影片就回 false，street3d.js 改用即時 3D。
   */
  let clip = null; let noClip = false;
  function shot(bar) {
    if (noClip || !bar || !document.createElement('video').canPlayType('video/mp4; codecs="avc1.4d401f"')) return false;
    if (clip) clip.remove();
    const v = clip = document.createElement('video'); v.className = 'sf-shot'; v.muted = true; v.playsInline = true; v.preload = 'auto';
    ['muted', 'playsinline', 'disablepictureinpicture'].forEach((k) => v.setAttribute(k, '')); v.setAttribute('aria-hidden', 'true');
    const end = (bad) => { if (bad) noClip = true; if (clip === v) clip = null; io.disconnect(); clearTimeout(late); v.classList.remove('is-in'); setTimeout(() => v.remove(), bad ? 0 : 900); };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && v.paused && !v.ended) { const p = v.play(); if (p && p.catch) p.catch(() => { if (v.error) end(true); }); } });
    const late = setTimeout(() => { if (!v.currentTime) end(false); }, 90000);
    v.addEventListener('playing', () => v.classList.add('is-in'), { once: true }); v.addEventListener('ended', () => end(false));
    const S = window.Season; const L = [S && S.wet() ? `booked-${tod()}-rain` : '', `booked-${tod()}`].filter(Boolean); let n = 0; const load = () => { v.src = url(L[n], 'mp4'); }; v.addEventListener('error', () => { n += 1; if (n < L.length) load(); else end(true); });   // 下雨有下雨的那一支，載不到就用平常的
    load(); put(bar); io.observe(v);
    return true;
  }
  const put = (bar) => { const f = bar.querySelector(':scope > .sfilm'); if (f) f.after(clip); else bar.prepend(clip); };
  const keepShot = (bar) => { if (clip && clip.parentNode !== bar) { put(bar); if (clip.currentTime && !clip.ended) clip.play().catch(() => {}); } };   // 三格重畫時放回去接著播
  if (window.MutationObserver) new MutationObserver(() => { films.forEach((o) => o.refresh()); stills.forEach((v) => { if (v.dataset.name === 'sky') paintStill(v); }); }).observe(root, { attributes: true, attributeFilter: ['data-weather'] });
  setInterval(() => { sky(); area(); credit(); stills.forEach((v) => { if (!v.isConnected) stills.delete(v); else if (!document.hidden) paintStill(v); }); }, 60000);
  const on = (o) => { const F = o.F; return !!F && !F.dead && F.root.isConnected; };
  window.StreetFilm = { begin, realOf,  stats, area, here, shot, wild: (k) => films.map((o) => o.wild(k)), strike: () => films.map((o) => o.strike()), get detail() { return { ...ST, ready: !!(HUD.F && HUD.F.J), slow }; }, still, foot, FOOTS, scenePhoto, todNow: tod, mount, photo, lights, want, page, get pageScene() { return PAGE.sceneNow; }, get pageOn() { return on(PAGE); }, refresh: () => { sky(); area(); credit(); films.forEach((o) => o.refresh()); stills.forEach(paintStill); }, get on() { return on(HUD); }, get tod() { const F = HUD.F; return F ? F.t : ''; }, get ready() { const F = HUD.F; return !!F && F.root.classList.contains('is-ready'); }, get footLive() { return footHost ? footHost.dataset.live : ''; }, hud, get hudScene() { return HUD.sceneNow; } };
})();

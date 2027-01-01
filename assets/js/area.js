/*
 * 今天去哪一區，三格後面就是哪一區的風景（版本 747；使用者 2026/12/29「2、3、4做」「北北桃做吧」「基隆呢」「那就這樣走」）。
 * 北北桃 54 區各一個場景、基隆全市一個（港口）；每一個都有白天、黃昏、晚上 × 晴、雨 × 三種構圖，圖是 tools/real-art/blender/areas*.py 算的。
 * 看的是今天的拜訪「約在哪裡」（紀錄裡讀到的，沒寫就是公司地址）；一天好幾場就看下一場，都去完了留在最後一場那裡。其他縣市、沒有拜訪的日子照平常換場景。
 * 版本 761 加宜蘭 12 鄉鎮市（真的照片做成會動的，live.py）。
 * 只決定用哪一個場景，不讀不寫客戶資料。
 */
(function (root) {
  'use strict';
  const BY = {
    新北: { 新莊: 'xinzhuang', 林口: 'linkou', 三重: 'sanchong', 蘆洲: 'luzhou', 八里: 'bali', 樹林: 'shulin', 五股: 'wugu', 泰山: 'taishan', 淡水: 'tamsui', 板橋: 'banqiao', 中和: 'zhonghe', 永和: 'yonghe', 土城: 'tucheng', 新店: 'xindian', 汐止: 'xizhi', 瑞芳: 'ruifang', 鶯歌: 'yingge', 三峽: 'sanxia', 深坑: 'shenkeng', 石碇: 'shiding', 坪林: 'pinglin', 烏來: 'wulai', 三芝: 'sanzhi', 石門: 'shimen', 金山: 'jinshan', 萬里: 'wanli', 貢寮: 'gongliao', 雙溪: 'shuangxi', 平溪: 'pingxi' },
    臺北: { 中正: 'zhongzheng', 大同: 'datong', 中山: 'zhongshan', 松山: 'songshan', 大安: 'daan', 萬華: 'wanhua', 信義: 'xinyi', 士林: 'shilin', 北投: 'beitou', 內湖: 'neihu', 南港: 'nangang', 文山: 'wenshan' },
    宜蘭: { 宜蘭: 'yilan', 羅東: 'luodong', 蘇澳: 'suao', 頭城: 'toucheng', 礁溪: 'jiaoxi', 壯圍: 'zhuangwei', 員山: 'yuanshan', 冬山: 'dongshan', 五結: 'wujie', 三星: 'sanxing', 大同: 'ydatong', 南澳: 'nanao' },   // 版本 761：宜蘭 12 鄉鎮市（使用者 2026/12/31「幫我加宜蘭全鄉鎮的版本」）。大同跟臺北的大同同名，代號另取
    桃園: { 桃園: 'taoyuan', 中壢: 'zhongli', 平鎮: 'pingzhen', 八德: 'bade', 楊梅: 'yangmei', 蘆竹: 'luzhu', 大溪: 'daxi', 龍潭: 'longtan', 龜山: 'guishan', 大園: 'dayuan', 觀音: 'guanyin', 新屋: 'xinwu', 復興: 'fuxing' },
  };
  const NAME = { keelung: '基隆' }; Object.values(BY).forEach((o) => Object.entries(o).forEach(([d, s]) => { NAME[s] = d; }));
  const has = (s) => Object.prototype.hasOwnProperty.call(NAME, s);
  /** 縣市、行政區 → 場景；不在北北基桃回空字串。中正、中山、信義、大安別的縣市也有，所以縣市寫得出來就一定要對 */
  function of(city, district) {
    const c = String(city || '').replace(/台/g, '臺').replace(/[縣市]$/, ''); const d = String(district || '').replace(/[區鄉鎮市]$/, '');
    if (c === '基隆') return 'keelung'; if (c) return (BY[c] && BY[c][d]) || '';
    const hit = Object.values(BY).map((o) => o[d]).filter(Boolean); return hit.length === 1 && !['中正', '中山', '信義', '大安'].includes(d) ? hit[0] : '';
  }
  /** 今天的行程（行事曆排好的先後：還沒去的在前）→ 場景。只看拜訪，不看庶務、放鳥；下一場那區沒有場景就是沒有，不拿別場的來充 */
  function today(list) {
    const v = (list || []).filter((x) => x && x.kind === 'visit'); const x = v.find((e) => !e.done) || v[v.length - 1]; if (!x || !x.at) return '';
    return of(x.at.city, x.at.district);
  }
  /** 今天還沒去的下一場在哪一區（版本 768：風景跟著行程走——還有沒去的拜訪就放下一站，都去完才回到人在哪裡）；沒有就空字串 */
  function next(list) { const x = (list || []).find((e) => e && e.kind === 'visit' && !e.done); return x && x.at ? of(x.at.city, x.at.district) : ''; }
  const SEA = { sanzhi: [0, 0.6], shimen: [0, 0.62], jinshan: [0, 1], gongliao: [0, 0.5] };   // 看得到大海的：帆船、鯨魚、海豚可以出現的左右範圍
  const COAST = [...Object.keys(SEA), 'wanli', 'tamsui', 'bali'];   // 水面夠寬，帆船開得過去的
  /* 空拍開場、收工升空沒有各區自己的（使用者同意「每區只換首頁的風景」）：播最像的那個場景，再淡到那一區 */
  const LIKE = { sea: 'tamsui bali sanchong xinzhuang wugu songshan yonghe xindian pingzhen luzhu longtan keelung jinshan zhongshan suao toucheng', palms: 'sanzhi shimen wanli gongliao guanyin', hills: 'taishan shilin beitou neihu wenshan ruifang shenkeng shiding pinglin wulai shuangxi pingxi yangmei daxi fuxing shulin tucheng sanxia ydatong nanao yuanshan', road: 'sanxing wujie dongshan jiaoxi zhuangwei linkou zhongli dayuan xinwu guishan datong yingge' };
  const like = (s) => Object.keys(LIKE).find((k) => LIKE[k].split(' ').includes(s)) || 'city';
  const api = { of, today, next, has, like, NAME, SEA, COAST };
  root.Area = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * 從紀錄文字讀「約在哪裡」（版本 740）。使用者 2026/12/29 對「日曆地點和出發時間照約的地方算」回「好」；
 * 他 12/26 說過記錄欄不要再加選項、系統要自己看懂他寫的 → 讀文字，讀到才顯示，他改過的優先（app.js 在管）。
 *
 * 兩種寫法算數，而且要看得出是「見面的地方」（在、到、去、約…，旁邊有訪場／碰面／拜訪這類字）：
 *   門牌   「下週三訪場（在倉庫三重測試北街100巷5號）」→ 新北市三重區測試北街100巷5號
 *   店、站 「到測試潭捷運站(新店)1樓的路易莎咖啡廳碰面」→ 照寫的，知道是新店區
 * 不算：到公司談（就是公司地址）、保證人的房子／擔保品／戶籍這類地址、上次在哪裡、只寫「咖啡廳」「倉庫」不知道是哪一間。
 * 讀不出來就回 null，照公司地址。只負責讀，不寫資料。
 */
(function (root) {
  'use strict';
  const DISTS = {
    臺北市: '中正 大同 中山 松山 大安 萬華 信義 士林 北投 內湖 南港 文山',
    新北市: '板橋 三重 中和 永和 新莊 新店 樹林 鶯歌 三峽 淡水 汐止 瑞芳 土城 蘆洲 五股 泰山 林口 深坑 石碇 坪林 三芝 石門 八里 平溪 雙溪 貢寮 金山 萬里 烏來',
    桃園市: '桃園 中壢 平鎮 八德 楊梅 蘆竹 大溪 龜山 大園 觀音 新屋 龍潭 復興',
  };
  const CITY_OF = {};
  Object.entries(DISTS).forEach(([c, ds]) => ds.split(' ').forEach((d) => { CITY_OF[d] = c; }));
  const DIST_RE = new RegExp(`(?:(?:臺北|新北|桃園)市?)?(${Object.keys(CITY_OF).join('|')})(區)?`, 'g');
  const tidy = (s) => String(s || '').replace(/台(?=[北灣])/g, '臺');

  /** 文字裡的第一個行政區（北北桃）；「中山路」「中正北路」是路名，不是區 */
  function distOf(text) {
    const t = tidy(text);
    DIST_RE.lastIndex = 0;
    for (let m = DIST_RE.exec(t); m; m = DIST_RE.exec(t)) {
      const rest = t.slice(m.index + m[0].length);
      if (m[2] || !/^[東西南北一二三四五六七八九十]{0,2}(?:路|街|大道)/.test(rest)) return { city: CITY_OF[m[1]], district: `${m[1]}區`, index: m.index, len: m[0].length };
    }
    return null;
  }

  const NUM = '[0-9０-９一二三四五六七八九十百]+';
  const ADDR = new RegExp(`([\\u4e00-\\u9fa5]{1,16}(?:路|街|大道)(?:${NUM}段)?(?:${NUM}巷)?(?:${NUM}弄)?${NUM}(?:[-－之]${NUM})?號(?:之${NUM})?(?:${NUM}樓(?:之${NUM})?)?)`);
  const CUE = /約在|約到|改在|改到|改約|集合在|地點|地址|位置|倉庫|工廠|廠房|工地|門市|店面|辦公室|訪場|拜訪|碰面|見面|[在到去於約是的：:]/g;
  const MEET = /約|碰面|見面|碰頭|會面|訪場|訪廠|拜訪|洽談|面談|集合|看場|看廠|過去找/;
  const PAST = /上次|上回|之前|以前|昨天|前天|剛剛?去|去過|原本|本來/;
  const NOT_MEET = /房子|房屋|不動產|保證人|擔保|戶籍|謄本|土地|抵押|名下|設定|登記|寄到|寄去|郵寄|要買|想買|買了|要租|想租|承租|搬到|搬去|遷到|案場|標案|得標|住在|老家/;
  const VENUE = '路易莎|星巴克|cama|louisa|starbucks|85度c|麥當勞|摩斯|肯德基|丹堤|伯朗|怡客|7-?11|小七|全家便利商店|全家|萊爾富|超商|便利商店|咖啡[廳館店]?|餐廳|飯店|酒店|會館|茶館|茶坊|早餐店|捷運站|捷運|車站|高鐵站|交流道|百貨|家樂福|好市多|大潤發|展覽館|世貿|展場';
  const VENUE_RE = new RegExp(`(?:${VENUE})`, 'gi');
  const END = /(?:碰面|見面|碰頭|會面|洽談|面談|談|聊|認識|集合|等|找|拜訪|跟|和|喝|吃|見|再|，).*$/;

  /** 門牌前面黏著的字拿掉：有行政區從行政區開始，沒有就從最後一個「在／到／倉庫…」後面開始 */
  function cleanAddr(raw) {
    const t = tidy(raw);
    const d = distOf(t);
    if (d) {
      let rest = t.slice(d.index + d.len).replace(/^[的那]/, '');
      if (!/^.+?(?:路|街|大道)/.test(rest)) rest = t.slice(d.index + d.len);
      return `${d.city}${d.district}${rest}`;
    }
    const other = /[\u4e00-\u9fa5]{2}[市縣][\u4e00-\u9fa5]{1,3}[區鄉鎮市]/.exec(t);
    if (other) return t.slice(other.index).replace(/^.*[在到去於約]/, '');
    const road = t.search(/(?:路|街|大道)/);
    let cut = 0;
    CUE.lastIndex = 0;
    for (let m = CUE.exec(t); m && m.index + m[0].length < road; m = CUE.exec(t)) cut = m.index + m[0].length;
    return t.slice(cut);
  }

  const cutSay = (s) => (s.length > 26 ? `${s.slice(0, 26)}…` : s);
  /** 一小句裡的店名、捷運站 */
  const DIRECT = new RegExp(`約(?:了|好|定)?((?:${VENUE}).+)$`, 'i');
  function venueIn(c) {
    const cue = DIRECT.exec(c) || /(?:約在|約到|改在|改到|改約|碰面在|見面在|地點[是在：:]?|[在到去])(?!做|開|忙|等|賣|蓋|跑|談|經營|裝|施工|時|期|了|過)(.+)$/.exec(c);
    if (!cue) return '';
    let s = cue[1].replace(END, '').replace(/^[在到去]/, '');
    VENUE_RE.lastIndex = 0;
    let last = -1;
    for (let m = VENUE_RE.exec(s); m; m = VENUE_RE.exec(s)) last = m.index + m[0].length;
    if (last < 0) return '';
    // 「…咖啡廳新莊店」「…星巴克1樓」留著；其他接在後面的話不要
    const tail = /^(?:[（(][^）)]{1,8}[）)]|[-－]?[\u4e00-\u9fa5]{1,8}(?:店|門市|站)|站|[0-9０-９一二三四五]+(?:樓|號出口)|(?:[0-9一二三四五]號)?出口|門口)/.exec(s.slice(last));
    s = s.slice(0, last + (tail ? tail[0].length : 0)).trim();
    // 只有「咖啡廳」「附近的超商」「公司樓下的全家」不知道是哪一間
    if (/公司|附近|隔壁|對面|樓下|旁邊|他家|某|開|做|經營|賣|裝潢|設備|、/.test(s)) return '';
    const name = s.replace(VENUE_RE, '').replace(/[的那間一家廳館店站()（）\s0-9]/g, '');
    return (name.length >= 2 || distOf(s)) && s.length <= 30 ? s : '';
  }

  /** 「週四上午11點到土城」只寫哪一區：同一則有寫到那一區的門牌就用門牌，沒有就只知道是那一區（area） */
  const AREA_RE = new RegExp(`(?:約在|約到|改在|改到|[在到去])((?:臺北|新北|桃園)?市?(?:${Object.keys(CITY_OF).join('|')})區?)(?:的?(?:工廠|廠房|廠|倉庫|辦公室|工地|門市|店))?(?:碰面|見面|會面|找|談|拜訪|洽談|認識)?[^\\u4e00-\\u9fa5]*$`);
  function areaIn(c, text) {
    if (!/約|訪|碰面|見面/.test(c)) return null;
    const m = AREA_RE.exec(tidy(c));
    const d = m && distOf(m[1]);
    if (!d) return null;
    const all = tidy(text).replace(/\s+/g, '');
    const g = new RegExp(ADDR.source, 'g');
    for (let a = g.exec(all); a; a = g.exec(all)) { const p = cleanAddr(a[1]); const pd = distOf(p); if (pd && pd.district === d.district) return { place: p, city: d.city, district: d.district }; }
    return { place: `${d.city}${d.district}`, city: d.city, district: d.district, area: true };
  }

  /** @returns null｜{ place: 地點（給人看、給導航用）, city, district（看不出來是空字串）, say: 照哪一句, area?: 只知道哪一區 } */
  function read(text) {
    // 括號裡只有兩三個字的（新店）是補充，不拆開
    const keep = String(text || '').slice(0, 2000).replace(/([^\s，,。；;])[（(]([^（）()]{1,4})[）)]/g, '$1\u0001$2\u0002');
    const cs = keep.split(/[，,。；;！!？?\n\r（()）]+/).map((x) => x.replace(/\u0001/g, '(').replace(/\u0002/g, ')').trim()).filter(Boolean);
    for (let i = 0; i < cs.length; i += 1) {
      const c = cs[i].replace(/\s+/g, '');
      const near = [cs[i - 1] || '', c, cs[i + 1] || ''].join('，');
      const self = MEET.test(c);
      if (PAST.test(c) || !MEET.test(near)) continue;
      if (NOT_MEET.test(c) || (!self && NOT_MEET.test(`${cs[i - 2] || ''}${cs[i - 1] || ''}`))) continue;
      const a = ADDR.exec(c);
      if (a) {
        CUE.lastIndex = 0;
        const lead = c.slice(0, a.index + a[0].search(/路|街|大道/));
        if (!CUE.test(lead) && !self && !/[在到去：:]$/.test(cs[i - 1] || '')) continue;
        const place = cleanAddr(a[1]);
        const d = distOf(place);
        return { place, city: d ? d.city : '', district: d ? d.district : '', say: cutSay(cs[i]) };
      }
      const v = venueIn(c);
      if (v) { const d = distOf(v); return { place: v, city: d ? d.city : '', district: d ? d.district : '', say: cutSay(cs[i]) }; }
      const ar = areaIn(c, text);
      if (ar) return { ...ar, say: cutSay(cs[i]) };
    }
    return null;
  }

  const api = { read, distOf };
  root.Where = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

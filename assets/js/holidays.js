/*
 * 台灣的行事曆：哪幾天不上班。
 *
 * 「三天後回電」如果剛好落在連假，那通電話就等於沒排到——人家公司沒人，業務自己
 * 也在放假。所以排下次聯絡日、設回撥提醒的時候要自動跳過假日。
 *
 * 資料是政府行政機關辦公日曆表（人事行政總處每年公告）的整理版，只留兩種特例：
 *   off  = 平日放假（國定假日、補假、連假中間的彈性放假）
 *   work = 週末補班（為了連假調移的上班日，那天要上班）
 * 週六日本來就不上班，不用一天一天列，省掉九成的資料量。
 *
 * 版本 634（使用者 2026/12/25「紅字放假的話應該不會有要打的電話吧」，不想每年自己匯入行事曆）：
 * 後台每月 1 日去抓人事行政總處的辦公日曆表（tools/fetch-holidays.mjs → leads/holidays-gov.json），
 * 開網站時讀進來，那一年就以政府公告為準；下面這份內建表是退路（抓不到、檔案壞了都照這份）。
 * 兩邊都沒有的年份不猜，只避開週末，畫面上也會講明「那一年的行事曆還沒更新」，不要讓使用者
 * 以為網站幫他避開了國定假日。
 */
(function (global) {
  'use strict';

  const DATA = {
    2025: {
      off: {
        '2025-01-01': '開國紀念日',
        '2025-01-27': '小年夜',
        '2025-01-28': '農曆除夕',
        '2025-01-29': '春節',
        '2025-01-30': '春節',
        '2025-01-31': '春節',
        '2025-02-28': '和平紀念日',
        '2025-04-03': '補假',
        '2025-04-04': '兒童節及民族掃墓節',
        '2025-05-30': '補假',
        '2025-09-29': '補假',
        '2025-10-06': '中秋節',
        '2025-10-10': '國慶日',
        '2025-10-24': '補假',
        '2025-12-25': '行憲紀念日',
      },
      work: ['2025-02-08'],
    },
    2026: {
      off: {
        '2026-01-01': '開國紀念日',
        '2026-02-16': '農曆除夕',
        '2026-02-17': '春節',
        '2026-02-18': '春節',
        '2026-02-19': '春節',
        '2026-02-20': '補假',
        '2026-02-27': '補假',
        '2026-04-03': '補假',
        '2026-04-06': '補假',
        '2026-05-01': '勞動節',
        '2026-06-19': '端午節',
        '2026-09-25': '中秋節',
        '2026-09-28': '孔子誕辰紀念日/教師節',
        '2026-10-09': '補假',
        '2026-10-26': '補假',
        '2026-12-25': '行憲紀念日',
      },
      work: [],
    },
    2027: {
      off: {
        '2027-01-01': '開國紀念日',
        '2027-02-04': '小年夜',
        '2027-02-05': '農曆除夕',
        '2027-02-08': '春節',
        '2027-02-09': '補假',
        '2027-02-10': '補假',
        '2027-03-01': '補假',
        '2027-04-05': '清明節',
        '2027-04-06': '補假',
        '2027-04-30': '補假',
        '2027-06-09': '端午節',
        '2027-09-15': '中秋節',
        '2027-09-28': '孔子誕辰紀念日/教師節',
        '2027-10-11': '補假',
        '2027-10-25': '臺灣光復暨金門古寧頭大捷紀念日',
        '2027-12-24': '補假',
        '2027-12-31': '補假',
      },
      work: [],
    },
  };

  const yearOf = (iso) => Number(String(iso || '').slice(0, 4));
  /** 這個日期的年份有沒有行事曆資料（內建或後台抓的）；沒有的話只能避開週末。 */
  const covered = (iso) => !!DATA[yearOf(iso)];
  const years = () => Object.keys(DATA).map(Number);

  /*
   * 後台抓的政府辦公日曆表（版本 634）：{ years: { '2028': { off: { 'YYYY-MM-DD': '名稱' }, work: ['YYYY-MM-DD'] } } }。
   * 一年整份換掉（政府公告為準）；格式不對的那一年不收，照內建表。回傳收了幾年。
   */
  const isIso = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k);
  function addGov(json) {
    const ys = (json && json.years) || {};
    let n = 0;
    for (const y of Object.keys(ys)) {
      const v = ys[y];
      if (!/^\d{4}$/.test(y) || !v || typeof v.off !== 'object' || !Array.isArray(v.work)) continue;
      const off = {};
      for (const k of Object.keys(v.off)) if (isIso(k) && k.startsWith(y)) off[k] = String(v.off[k] || '放假');
      const work = v.work.filter((k) => isIso(k) && k.startsWith(y));
      // 一年至少有幾天平日放假（元旦、春節…）；一天都沒有就是抓壞了，不收
      if (Object.keys(off).length < 5) continue;
      DATA[y] = { off, work };
      n += 1;
    }
    return n;
  }

  const WEEK_LABEL = ['日', '一', '二', '三', '四', '五', '六'];
  const dayOfWeek = (iso) => new Date(`${iso}T00:00:00`).getDay();   // 0=日 6=六

  /*
   * 臨時的假（颱風假，版本 370）：後台每晚 20:47、22:33 看人事行政總處的停班公告（tools/fetch-typhoon.mjs），
   * 新北市整天停班就寫進 leads/holidays-extra.json，這裡開網站時讀進來，跟行事曆一樣算放假。
   * 讀不到（舊版沒這個檔、沒網路）就當沒有；最多等 3 秒，不能卡住開網站。
   */
  const EXTRA = {};
  function addExtra(map) {
    for (const k of Object.keys(map || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && map[k]) EXTRA[k] = String(map[k]);
    return Object.keys(EXTRA).length;
  }
  // 版本 634：政府辦公日曆表（後台每月抓）一起讀；兩個檔各自讀不到就當沒有，照內建表
  const readJson = (url) => fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ready = (typeof fetch === 'function' && typeof document !== 'undefined')
    ? Promise.race([
      Promise.all([
        readJson('leads/holidays-extra.json').then((j) => addExtra(j)),
        readJson('leads/holidays-gov.json').then((j) => addGov(j)),
      ]).then((a) => a[0]),
      new Promise((resolve) => setTimeout(() => resolve(0), 3000)),
    ])
    : Promise.resolve(0);

  /** 這天放假就回傳名稱（週末回「週六」「週日」），要上班回空字串。 */
  function holidayName(iso) {
    if (!iso) return '';
    const y = DATA[yearOf(iso)];
    if (y && y.work.indexOf(iso) >= 0) return '';      // 補班日：週末也要上班
    if (EXTRA[iso]) return EXTRA[iso];
    if (y && y.off[iso]) return y.off[iso];
    const d = dayOfWeek(iso);
    return (d === 0 || d === 6) ? `週${WEEK_LABEL[d]}` : '';
  }

  const isWorkday = (iso) => !holidayName(iso);
  const weekLabel = (iso) => WEEK_LABEL[dayOfWeek(iso)];

  const addDays = (iso, n) => {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  /**
   * 往後找到第一個上班日；已經是上班日就原樣回傳。
   * 一天一天往後找，所以整串連假都會跳過，不是只加一天。
   * @param {string} iso yyyy-mm-dd
   * @returns {{iso:string, moved:boolean, from:string, reason:string, covered:boolean}}
   */
  function nextWorkday(iso) {
    const from = String(iso || '');
    const reason = holidayName(from);
    let out = from;
    // 14 天足夠跨過最長的連假（春節九天）；跑不完就是資料怪了，不要無限迴圈
    for (let i = 0; i < 14 && holidayName(out); i++) out = addDays(out, 1);
    return { iso: out, moved: out !== from, from, reason, covered: covered(from) };
  }

  global.Holidays = {
    holidayName, isWorkday, weekLabel, nextWorkday, covered, addDays, addExtra, addGov, ready, DATA,
    get MIN_YEAR() { return Math.min.apply(null, years()); },
    get MAX_YEAR() { return Math.max.apply(null, years()); },
  };
})(window);

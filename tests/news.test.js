'use strict';
/*
 * 每天的生意新聞（版本 649）：後台解析 RSS、挑主題、配「可以怎麼用」那句；網站 news.js 拿標題比對名單上的公司名。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-news.mjs')).href);
const NOW = Date.parse('2026-12-25T06:00:00Z');
const rss = (items) => `<?xml version="1.0"?><rss><channel><title>假頻道</title>${items.map((x) => `<item><title><![CDATA[${x.t}]]></title><link>${x.u || 'https://example.com/a'}</link><pubDate>${new Date(x.at).toUTCString()}</pubDate>${x.s ? `<source url="https://example.com">${x.s}</source>` : ''}</item>`).join('')}</channel></rss>`;

test('解析 RSS：Google 新聞的「 - 媒體」拆出來、實體字解碼、不是 https 的連結不要', async () => {
  const { parseRss } = await tool();
  const got = parseRss(rss([
    { t: '央行理監事會 維持利率不變 &amp; 加碼信用管制 - 假日報', s: '假日報', at: NOW - 3600000 },
    { t: '沒有連結', u: 'javascript:alert(1)', at: NOW },
  ]));
  assert.equal(got.length, 1);
  assert.equal(got[0].title, '央行理監事會 維持利率不變 & 加碼信用管制');
  assert.equal(got[0].src, '假日報');
  assert.equal(got[0].at, NOW - 3600000 - ((NOW - 3600000) % 1000));
});

test('一句可以怎麼用：標題對到關鍵字的先用，沒對到用主題的', async () => {
  const { hintOf, TOPICS } = await tool();
  assert.match(hintOf('銀行房市放款收緊 中小企業也受影響', TOPICS[1]), /銀行在收緊/);
  assert.match(hintOf('某營造廠工程款遭拖欠', TOPICS[2]), /工程款/);
  assert.equal(hintOf('一則普通的消息', TOPICS[4]), '');
});

test('挑主題：兩天內、去雜訊、跨主題不重複、每個主題有上限', async () => {
  const { pickTopics, TOPICS } = await tool();
  const H = 3600000;
  const raw = {
    rate: [
      { title: '甲消息：央行升息半碼', src: 'A', url: 'https://x/1', at: NOW - H },
      { title: '台股收盤大漲 300 點', src: 'A', url: 'https://x/2', at: NOW - H },   // 雜訊
      { title: '很舊的利率新聞', src: 'A', url: 'https://x/3', at: NOW - 72 * H },   // 太舊
    ],
    sme: [{ title: '甲消息：央行「升息」半碼', src: 'B', url: 'https://x/4', at: NOW - 2 * H }],   // 跟上面同一則
    build: ['捷運延伸線決標', '橋梁改建開工', '缺工推升營建成本', '水資源中心擴建', '國道拓寬發包', '社宅統包招標', '學校校舍補強', '港區碼頭整建', '焚化廠更新'].map((title, i) => ({ title, src: 'C', url: `https://x/b${i}`, at: NOW - i * H })),
  };
  const t = pickTopics(raw, NOW);
  assert.equal(t.length, TOPICS.length);
  const by = Object.fromEntries(t.map((x) => [x.key, x.items]));
  assert.deepEqual(by.rate.map((x) => x.title), ['甲消息：央行升息半碼']);
  assert.match(by.rate[0].hint, /銀行在收緊/);
  assert.equal(by.sme.length, 0);
  assert.equal(by.build.length, 6);
  assert.equal(by.build[0].title, '捷運延伸線決標');
});

test('比對池：不重複、新的在前、有上限', async () => {
  const { buildPool } = await tool();
  const a = [{ title: '乙新聞', src: 'A', url: 'https://x/1', at: NOW - 1000 }, { title: '乙 新聞', src: 'B', url: 'https://x/2', at: NOW - 500 }];
  const b = [{ title: '丙新聞', src: 'C', url: 'https://x/3', at: NOW - 100 }];
  const p = buildPool([a, b], NOW, { max: 5 });
  assert.deepEqual(p.map((x) => x.title), ['丙新聞', '乙 新聞']);
});

test('網站：公司簡稱比對標題，太短、太普通的名字不比', () => {
  const { News } = loadModules(['news']);
  assert.equal(News._short('甲乙丙精密股份有限公司'), '甲乙丙精密');
  assert.equal(News._short('台灣丁戊己科技有限公司'), '丁戊己科技');
  assert.equal(News._short('甲乙有限公司'), '');
  assert.equal(News._short('科技股份有限公司'), '');
  const hits = News._match(
    [{ id: 'r1', company: '甲乙丙精密股份有限公司' }, { id: 'r2', company: '甲乙有限公司' }, { id: 'r3', company: '庚辛壬工程有限公司', aliases: ['庚辛壬營造'] }],
    [
      { title: '甲乙丙精密擴廠 明年新廠動工', at: 2 },
      { title: '甲乙丙精密舊聞', at: 1 },
      { title: '甲乙兩國簽約', at: 3 },
      { title: '庚辛壬營造得標捷運工程', at: 4 },
    ],
  );
  assert.deepEqual(hits.map((x) => [x.id, x.item.title]), [['r3', '庚辛壬營造得標捷運工程'], ['r1', '甲乙丙精密擴廠 明年新廠動工']]);
});

test('Google 新聞擋掉時：主題用財經 RSS 對關鍵字補，還是空的就沿用上一次兩天內的', async () => {
  const { pickTopics } = await tool();
  const H = 3600000;
  const pool = [{ title: '假社：外銷訂單連三月成長', src: '假社', url: 'https://x/p1', at: NOW - H }];
  const prev = { topics: [{ key: 'ai', items: [{ title: '昨天的伺服器新聞', src: 'A', url: 'https://x/o1', at: NOW - 20 * H, hint: '舊的' }, { title: '太舊', src: 'A', url: 'https://x/o2', at: NOW - 80 * H }] }] };
  const t = Object.fromEntries(pickTopics({}, NOW, { pool, prev }).map((x) => [x.key, x.items]));
  assert.deepEqual(t.trade.map((x) => x.title), ['假社：外銷訂單連三月成長']);
  assert.match(t.trade[0].hint, /接單變多/);
  assert.deepEqual(t.ai.map((x) => x.title), ['昨天的伺服器新聞']);
  assert.equal(t.rate.length, 0);
});

test('同一件事不同媒體寫的只留一則', async () => {
  const { pickTopics, similar } = await tool();
  assert.ok(similar('甲銀行媒合逾300家中小企業碳健檢 獲獎肯定', '甲銀媒合逾300家中小企業碳健檢 獲菁業獎肯定') >= 0.5);
  assert.ok(similar('央行理監事會維持利率不變', '桃園航空城新廠明年完工') < 0.2);
  const H = 3600000;
  const raw = { sme: [
    { title: '甲銀行媒合逾300家中小企業碳健檢 獲獎肯定', src: 'A', url: 'https://x/1', at: NOW - H },
    { title: '甲銀媒合逾300家中小企業碳健檢 獲菁業獎肯定', src: 'B', url: 'https://x/2', at: NOW - 2 * H },
    { title: '中小企業貸款餘額創新高', src: 'C', url: 'https://x/3', at: NOW - 3 * H },
  ] };
  const t = Object.fromEntries(pickTopics(raw, NOW).map((x) => [x.key, x.items]));
  assert.deepEqual(t.sme.map((x) => x.src), ['A', 'C']);
});

test('標題尾巴的欄目字拿掉，標題本身不動', async () => {
  const { cleanTitle } = await tool();
  assert.equal(cleanTitle('批央行救市「病危才出手」 中部建商大老｜財經｜假媒體'), '批央行救市「病危才出手」 中部建商大老');
  assert.equal(cleanTitle('假公司在手訂單逾百億 切入大廠供應鏈 - 頭條新聞 - 新聞'), '假公司在手訂單逾百億 切入大廠供應鏈');
  assert.equal(cleanTitle('前11月機械業出口年增21.1%，拓展機器人業務-財經焦點情報站'), '前11月機械業出口年增21.1%，拓展機器人業務');
  assert.equal(cleanTitle('央行理監事會維持利率不變'), '央行理監事會維持利率不變');
  assert.equal(cleanTitle('AI-伺服器'), 'AI-伺服器');
});

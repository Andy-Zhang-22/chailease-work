'use strict';
/*
 * 工程款訴訟（版本 562；版本 564 加貨款、承攬報酬、公家或上市櫃、常被告）：抓資料腳本的金額、當事人、清單整理，跟網站的 lawsuit.js 查詢。全部假資料。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadModules, ROOT } = require('./load');

const tool = () => import(pathToFileURL(path.join(ROOT, 'tools', 'fetch-lawsuit.mjs')).href);

test('金額：阿拉伯數字、國字大寫、逐位國字、億萬混寫', async () => {
  const { cnNum } = await tool();
  assert.equal(cnNum('1,523萬3,987'), 15233987);
  assert.equal(cnNum('壹佰陸拾伍萬參仟伍佰陸拾捌'), 1653568);
  assert.equal(cnNum('三零五九萬零一五一'), 30590151);
  assert.equal(cnNum('2億1,866萬710'), 218660710);
  assert.equal(cnNum('4,989,332'), 4989332);
  assert.equal(cnNum('十五萬'), 150000);
  assert.equal(cnNum(''), 0);
  assert.equal(cnNum('若干'), 0);
});

test('公司名：只留公司，去括號、分公司尾巴，個人與行號不留', async () => {
  const { companyOf } = await tool();
  assert.equal(companyOf('假甲 工程有限公司'), '假甲工程有限公司');
  assert.equal(companyOf('台灣假乙股份有限公司（原名假丙）'), '臺灣假乙股份有限公司');
  assert.equal(companyOf('假丁保全股份有限公司台北分公司'), '假丁保全股份有限公司');
  assert.equal(companyOf('王假明'), '');
  assert.equal(companyOf('王假明即假戊工程行'), '');
  assert.equal(companyOf('份有限公司'), '');
});

test('全文：判決抬頭的原告、被告（含「即反訴被告」換行），代理人不算；主文的金額', async () => {
  const { parseDoc, textOf } = await tool();
  const html = '<td class="tab_content"><div class="htmlcontent"><div>臺灣臺北地方法院民事判決</div><div>114年度建字第1號</div>'
    + '<div>原&nbsp; &nbsp;告&nbsp; </div><div>即反訴被告&nbsp; 假甲工程有限公司</div><div>法定代理人&nbsp; 王假明</div><div>訴訟代理人&nbsp; 李假華律師</div>'
    + '<div>被&nbsp; &nbsp;告&nbsp; 假乙營造股份有限公司</div><div>&nbsp; &nbsp; &nbsp; 陳假東</div><div>法定代理人&nbsp; 陳假東</div>'
    + '<div>上列當事人間請求給付工程款事件，本院判決如下：</div><div>主&nbsp;文</div><div>被告應給付原告新臺幣壹佰陸拾伍萬參仟伍佰陸拾捌元。</div><!-- 主文：[] --></div></td><td>別的</td>';
  const d = parseDoc(textOf(html));
  assert.deepEqual(d.p, ['假甲工程有限公司']);
  assert.deepEqual(d.q, ['假乙營造股份有限公司']);
  assert.equal(d.amt, 1653568);
});

test('全文：補費裁定只有原告在抬頭，被告從「上列原告與被告○○間」抓；訴訟標的金額；一萬以下當裁判費不算', async () => {
  const { parseDoc } = await tool();
  const a = parseDoc('臺灣臺北地方法院民事裁定\n115年度審補字第9號\n原      告  假甲工程有限公司\n法定代理人  王假明\n上列原告與被告假乙營造股份有限公司間給付工程款事件，原告起訴未據繳納裁判費，查本件訴訟標的金額為新臺幣（下同）180萬2,579元，應徵第一審裁判費2萬2,677元。');
  assert.deepEqual(a.p, ['假甲工程有限公司']);
  assert.deepEqual(a.q, ['假乙營造股份有限公司']);
  assert.equal(a.amt, 1802579);
  const b = parseDoc('臺灣桃園地方法院民事裁定\n115年度補字第9號\n原      告  王假明\n上列原告與被告陳假東間給付工程款事件，訴訟標的價額核定為新臺幣1,500元。');
  assert.deepEqual([b.p, b.q, b.amt], [[], [], 0]);
});

test('清單頁：字號、日期（民國 → 西元）、筆數；案號與階段', async () => {
  const { listRows, totalOf, caseOf } = await tool();
  const html = '<span>共 2 筆 . 現在第 1 / 1 頁</span><table><tr><td>1.</td><td><a id="hlTitle" class="x" href="data.aspx?ty=JD&amp;id=TPDV%2c115%2c%e5%af%a9%e8%a3%9c%2c9%2c20261215%2c1&amp;ot=in">臺灣臺北地方法院 115 年度 審補 字第 9 號民事裁定</a>（1K）</td> <td>115.12.15</td> <td width="30%">給付工程款</td></tr>'
    + '<tr><td>2.</td><td><a id="hlTitle" href="data.aspx?ty=JD&amp;id=TPDV%2c114%2c%e5%bb%ba%2c1%2c20261201%2c1&amp;ot=in">臺灣臺北地方法院 114 年度 建 字第 1 號民事判決</a></td> <td>115.12.1</td> <td>給付工程款等</td></tr></table>';
  const rows = listRows(html);
  assert.equal(totalOf(html), 2);
  assert.deepEqual(rows.map((r) => [r.id, r.date, r.cause]), [['TPDV,115,審補,9,20261215,1', '2026-12-15', '給付工程款'], ['TPDV,114,建,1,20261201,1', '2026-12-01', '給付工程款等']]);
  assert.deepEqual(caseOf(rows[0].title), { no: '115審補9', kind: 'F' });
  assert.deepEqual(caseOf(rows[1].title), { no: '114建1', kind: 'J' });
  assert.deepEqual(caseOf('臺灣新北地方法院 115 年度 審建 字第 3 號民事裁定'), { no: '115審建3', kind: 'F' });
  assert.deepEqual(caseOf('臺灣新北地方法院 115 年度 建 字第 3 號民事裁定'), { no: '115建3', kind: 'O' });
});

test('查詢區間一個月一段；合併去重、丟掉太舊的、新到舊', async () => {
  const { monthWindows, mergeCases } = await tool();
  assert.deepEqual(monthWindows('2026-11-02', '2026-12-17'), [[['115', '11', '2'], ['115', '11', '30']], [['115', '12', '1'], ['115', '12', '17']]]);
  const old = [['TPD', '2026-11-01', '115補1', 'F', 0, ['假甲工程有限公司'], []], ['TPD', '2025-01-01', '113建1', 'J', 0, [], []]];
  const out = mergeCases(old, [['TPD', '2026-11-01', '115補1', 'F', 5000000, ['假甲工程有限公司'], []], ['PCD', '2026-12-01', '115審補2', 'F', 0, [], ['假乙營造股份有限公司']]], '2026-12-17');
  assert.deepEqual(out.map((c) => [c[0], c[2], c[4]]), [['PCD', '115審補2', 0], ['TPD', '115補1', 5000000]]);
});

test('網站查詢：用公司全名對，原告標「討工程款」、被告標「被討工程款」，詳細頁一份一行', () => {
  const w = loadModules(['lawsuit']);
  const L = w.Lawsuit;
  assert.deepEqual(L.labelsOf('假甲工程有限公司'), []);   // 還沒載
  L._set({ generatedAt: '2026-12-17T00:00:00Z', cases: [
    ['TPD', '2026-11-16', '115審補9', 'F', 3953000, ['假甲工程有限公司'], ['假乙營造股份有限公司']],
    ['PCD', '2026-06-03', '115審建3', 'F', 0, ['假甲工程有限公司', '假丙水電有限公司'], ['臺灣假丁建設股份有限公司']],
    ['TYD', '2026-10-08', '114建2', 'J', 6450000, ['假戊鋼鐵有限公司'], ['假乙營造股份有限公司']],
    ['TYD', '2026-10-01', '114建2', 'O', 0, ['假戊鋼鐵有限公司'], ['假乙營造股份有限公司']],
  ] });
  assert.deepEqual(L.labelsOf('假甲工程有限公司'), ['討工程款（2 件・2026/11・3,953 仟）']);
  assert.deepEqual(L.labelsOf(' 假甲工程 有限公司'), ['討工程款（2 件・2026/11・3,953 仟）']);
  assert.deepEqual(L.labelsOf('假乙營造股份有限公司'), ['被討工程款（2 件・2026/11・6,450 仟）']);   // 同一個原告兩份文件算一件
  assert.deepEqual(L.labelsOf('台灣假丁建設股份有限公司'), ['被討工程款（2026/6）']);
  assert.deepEqual(L.labelsOf('假甲'), []);
  assert.deepEqual(L.labelsOf('沒有的有限公司'), []);
  const lines = L.linesOf('假乙營造股份有限公司');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], '⚖ 2026/11/16 臺北地院 115審補9（剛起訴）：被 假甲工程有限公司 告要工程款，請求 3,953 仟');
  assert.match(lines[1], /2026\/10\/08 桃園地院 114建2（判決）：被 假戊鋼鐵有限公司 告要工程款，判給 6,450 仟/);
  assert.match(L.linesOf('假甲工程有限公司')[0], /告 假乙營造股份有限公司 要工程款，請求 3,953 仟/);
});

test('版本 564：公家機關留下來（個人、行號、管委會不留）；公家／上市櫃的對照表', async () => {
  const { agencyOf, partyOf, bigMap, parseDoc, TITLES } = await tool();
  assert.deepEqual(Object.keys(TITLES), ['E', 'G', 'C']);
  assert.equal(agencyOf('假市政府新建工程處'), '假市政府新建工程處');
  assert.equal(agencyOf('公所'), '');   // 太短
  assert.equal(agencyOf('新北市假區公所'), '新北市假區公所');
  assert.equal(agencyOf('王假明'), '');
  assert.equal(agencyOf('假社區管理委員會'), '');
  assert.equal(partyOf('王假明即假戊工程行'), '');
  assert.equal(partyOf('假甲工程有限公司'), '假甲工程有限公司');
  const d = parseDoc('臺灣臺北地方法院民事裁定\n115年度審補字第9號\n原      告  假甲工程有限公司\n上列原告與被告假市政府新建工程處間給付工程款事件，查本件訴訟標的金額為新臺幣180萬元。');
  assert.deepEqual(d.q, ['假市政府新建工程處']);
  const cases = [['TPD', '2026-11-01', '115補1', 'F', 0, ['假甲工程有限公司'], ['假市政府新建工程處', '假上市股份有限公司', '臺灣電力股份有限公司', '假乙營造股份有限公司'], 'E']];
  assert.deepEqual(bigMap(cases, new Set(['假上市股份有限公司'])), { 假市政府新建工程處: 'G', 假上市股份有限公司: 'L', 臺灣電力股份有限公司: 'G' });
});

test('版本 564：貨款、承攬報酬各自的籤；告公家或上市櫃；常被告的業主與告它的', () => {
  const w = loadModules(['lawsuit']);
  const L = w.Lawsuit;
  L._set({ generatedAt: '2026-12-17T00:00:00Z', big: { 假市政府新建工程處: 'G', 假上市股份有限公司: 'L' }, cases: [
    ['TPD', '2026-11-16', '115審補9', 'F', 3953000, ['假甲工程有限公司'], ['假市政府新建工程處']],            // 舊格式沒有種類＝工程款
    ['TPD', '2026-11-10', '115審訴8', 'F', 800000, ['假甲工程有限公司'], ['假上市股份有限公司'], 'G'],
    ['PCD', '2026-10-01', '115建1', 'O', 0, ['假甲工程有限公司'], ['假乙營造股份有限公司'], 'C'],
    ['PCD', '2026-09-01', '115建2', 'F', 0, ['假丙水電有限公司'], ['假乙營造股份有限公司'], 'E'],
    ['TYD', '2026-08-01', '115訴3', 'J', 1200000, ['假丁鋼鐵有限公司'], ['假乙營造股份有限公司'], 'G'],
    ['TYD', '2026-07-01', '115訴4', 'F', 0, ['假戊建材有限公司'], ['假市政府新建工程處'], 'G'],
    ['TYD', '2026-07-02', '115訴5', 'F', 0, ['假己建材有限公司'], ['假市政府新建工程處'], 'G'],
  ] });
  assert.deepEqual(L.labelsOf('假甲工程有限公司'), ['討工程款（2026/11・3,953 仟）', '討貨款（2026/11・800 仟）', '討承攬報酬（2026/10）',
    '告大公司或公家機關（假市政府新建工程處 等 2 家）', '告的對象常被告（假乙營造股份有限公司・3 家告它）']);
  assert.deepEqual(L.labelsOf('假乙營造股份有限公司'), ['被討工程款（2026/9）', '被討貨款（2026/8・1,200 仟）', '被討承攬報酬（2026/10）', '常被討款（3 家告）']);
  assert.deepEqual(L.labelsOf('假丁鋼鐵有限公司'), ['討貨款（2026/8・1,200 仟）', '告的對象常被告（假乙營造股份有限公司・3 家告它）']);
  assert.deepEqual(L.labelsOf('假戊建材有限公司'), ['討貨款（2026/7）', '告大公司或公家機關（假市政府新建工程處）']);   // 公家被三家告也不算常被告
  assert.ok(L.labelsOf('假乙營造股份有限公司').every((s) => !/^⚠/.test(s)));   // 不能變成排除訊號
  const a = L.linesOf('假甲工程有限公司');
  assert.equal(a[0], '⚖ 2026/11/16 臺北地院 115審補9（剛起訴）：告 假市政府新建工程處（公家） 要工程款，請求 3,953 仟');
  assert.match(a[1], /告 假上市股份有限公司（上市櫃） 要貨款，請求 800 仟/);
  assert.match(a[2], /告 假乙營造股份有限公司（近一年被 3 家告） 要承攬報酬/);
  const b = L.linesOf('假乙營造股份有限公司');
  assert.equal(b[0], '⚖ 近一年被 3 家公司告要工程款、貨款或承攬報酬');
  assert.match(b[1], /被 假甲工程有限公司 告要承攬報酬/);
});

test('版本 564：沒寫訴訟標的金額的裁定——起訴請求給付、上訴利益；詳細頁沒金額的拿同案另一份的，都沒有就明講', async () => {
  const { parseDoc } = await tool();
  assert.equal(parseDoc('原      告  假甲工程有限公司\n上列原告與被告假乙營造股份有限公司間給付工程款事件，原告起訴請求被告給付新臺幣（下同）250萬元，應繳裁判費3萬元。').amt, 2500000);
  assert.equal(parseDoc('上 訴 人  假甲工程有限公司\n查本件上訴利益為新臺幣（下同）1,234,567元，應徵第二審裁判費2萬元。').amt, 1234567);
  assert.equal(parseDoc('原      告  假甲工程有限公司\n上列當事人間給付工程款事件，本件移送臺灣新北地方法院。').amt, 0);
  const L = loadModules(['lawsuit']).Lawsuit;
  L._set({ cases: [
    ['TYD', '2026-12-04', '115審訴9', 'F', 0, ['假甲工程有限公司'], ['假乙營造股份有限公司']],
    ['TYD', '2026-11-01', '115補8', 'F', 1802000, ['假甲工程有限公司'], ['假乙營造股份有限公司']],
    ['TYD', '2026-10-01', '115審訴7', 'F', 0, ['假丙水電有限公司'], ['假乙營造股份有限公司']],
  ] });
  const a = L.linesOf('假乙營造股份有限公司');
  assert.match(a[0], /115審訴9（剛起訴）：被 假甲工程有限公司 告要工程款，請求 1,802 仟（同案另一份文件寫的）$/);
  assert.match(a[1], /115補8（剛起訴）：被 假甲工程有限公司 告要工程款，請求 1,802 仟$/);
  assert.match(a[2], /被 假丙水電有限公司 告要工程款，這份裁定沒寫金額$/);
});

test('版本 622：法院網站 503 時先快速重試兩次，再長等 30、60、120、300 秒；404 不長等；長等總額用完就放棄', async () => {
  const { retryWait, retryable, LONG_BUDGET_SEC } = await tool();
  const e503 = Object.assign(new Error('HTTP 503'), { status: 503 });
  const e404 = Object.assign(new Error('HTTP 404'), { status: 404 });
  const net = new TypeError('fetch failed');
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((k) => retryWait(k, e503, LONG_BUDGET_SEC)?.sec ?? null), [3, 6, 30, 60, 120, 300, null]);
  assert.equal(retryWait(2, e503, LONG_BUDGET_SEC).long, true);
  assert.equal(retryWait(0, e404, LONG_BUDGET_SEC).sec, 3);   // 快速重試照舊
  assert.equal(retryWait(2, e404, LONG_BUDGET_SEC), null);
  assert.equal(retryWait(2, net, LONG_BUDGET_SEC).sec, 30);
  assert.equal(retryWait(3, e503, 59), null);   // 剩的長等不夠就不等
  assert.equal(retryable(Object.assign(new Error('x'), { status: 429 })), true);
  assert.equal(retryable(new SyntaxError('bad')), false);
  assert.equal(LONG_BUDGET_SEC, 900);
});

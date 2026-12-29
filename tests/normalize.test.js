'use strict';
/*
 * normalize.js 的純函式：日期、電話、地址、CSV、洽談狀態、禁止推廣、下次聯絡日。
 * 這些都是「輸入一段文字、輸出一個結構」，最容易在改正規表示式時不小心弄壞。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./load');

const { Normalize } = loadModules(['normalize']);

test('parseDate：西元、民國、緊湊寫法都認得，壞日期回 null', () => {
  assert.equal(Normalize.parseDate('2025/09/14'), '2025-09-14');
  assert.equal(Normalize.parseDate('2025-9-4'), '2025-09-04');
  assert.equal(Normalize.parseDate('2025年9月14日'), '2025-09-14');
  assert.equal(Normalize.parseDate('114/09/14'), '2025-09-14');
  assert.equal(Normalize.parseDate('20250914'), '2025-09-14');
  assert.equal(Normalize.parseDate('1140914'), '2025-09-14');
  assert.equal(Normalize.parseDate('２０２５/０９/１４'), '2025-09-14', '全形數字要先轉半形');
  assert.equal(Normalize.parseDate('2025'), '2025-01-01', '只有年份補成 1/1');
  assert.equal(Normalize.parseDate('114/13/01'), null, '13 月不是日期');
  assert.equal(Normalize.parseDate(''), null);
  assert.equal(Normalize.parseDate(null), null);
});

test('toHalfWidth：全形括號、井號、破折號、數字轉半形', () => {
  assert.equal(Normalize.toHalfWidth('（０２）＃１２３—x'), '(02)#123-x');
  assert.equal(Normalize.toHalfWidth(null), '');
});

test('extractPhones：分機、括號註記、一行多支各歸各的', () => {
  const one = Normalize.extractPhones('02-2345-6789 分機210');
  assert.equal(one.length, 1);
  assert.equal(one[0].dial, '0223456789,210');
  assert.equal(one[0].display, '02-2345-6789 分機210');

  const two = Normalize.extractPhones('王大明0912-345678李小華(員工?)0987-654-321');
  assert.deepEqual(two.map((p) => p.dial), ['0912345678', '0987654321']);
  assert.match(two[0].note, /王大明/);
  assert.match(two[1].note, /李小華/);
  assert.doesNotMatch(two[0].note, /李小華/, '第二支的名字不能算到第一支頭上');

  // 分機自己一行 → 掛回上一支電話
  const ext = Normalize.extractPhones('02-2345-6789\n分機210(財務長鍾小姐)');
  assert.deepEqual(ext.map((p) => p.dial), ['0223456789', '0223456789,210']);
  assert.equal(ext[1].note, '財務長鍾小姐');

  // 同一支重複只留一個；(02) 的區碼括號不當備註
  const dup = Normalize.extractPhones('(02)2345-6789 / (02) 2345-6789');
  assert.equal(dup.length, 1);
  assert.equal(dup[0].note, '');

  assert.deepEqual(Normalize.extractPhones(''), []);
  assert.deepEqual(Normalize.extractPhones('沒有電話 123'), []);
});

test('phoneRows／serializePhones 互相讀得回來', () => {
  const rows = [
    { number: '0912-345678', ext: '23', note: '王大明' },
    { number: '02-2345-6789', ext: '', note: '' },
    { number: '123', ext: '', note: '不是電話' },   // 不足 8 碼會被丟掉
  ];
  const text = Normalize.serializePhones(rows);
  assert.equal(text, '0912-345678 分機23 (王大明)\n02-2345-6789');
  assert.deepEqual(Normalize.phoneRows(text), [
    { number: '0912-345678', digits: '0912345678', ext: '23', note: '王大明' },
    { number: '02-2345-6789', digits: '0223456789', ext: '', note: '' },
  ]);
});

test('區碼用括號寫的電話，分機後面的備註讀得回來（版本 472）', () => {
  // 使用者 12/04：編輯資料裡在電話那一列填了分機的人（備註），存完詳細頁不顯示。
  // 原因：存成「(02)2998-0000 分機501 (李小姐)」，讀回來時把第一個括號 (02) 當成備註、發現是區碼就放棄了
  const text = Normalize.serializePhones([{ number: '(02)2998-0000', ext: '501', note: '李小姐' }]);
  assert.equal(text, '(02)2998-0000 分機501 (李小姐)');
  assert.deepEqual(Normalize.phoneRows(text), [{ number: '(02)2998-0000', digits: '0229980000', ext: '501', note: '李小姐' }]);
  assert.equal(Normalize.extractPhones(text)[0].note, '李小姐');
  // 沒有分機、只有備註
  assert.equal(Normalize.extractPhones('(02)2998-0000 (財務 王小姐)')[0].note, '財務 王小姐');
  // 一行兩支：各自的備註歸各自，後面那支的不會被前面那支拿走
  const two = Normalize.extractPhones('(02)2998-0000 分機501 (李小姐) (02)2998-1234 分機22 (陳先生)');
  assert.deepEqual(two.map((p) => [p.dial, p.note]), [['0229980000,501', '李小姐'], ['0229981234,22', '陳先生']]);
  // 兩支存兩行（編輯表單存的格式）
  const rows = [{ number: '(02)2998-0000', ext: '501', note: '李小姐' }, { number: '(02)2998-0000', ext: '', note: '總機' }];
  assert.deepEqual(Normalize.phoneRows(Normalize.serializePhones(rows)).map((r) => [r.ext, r.note]), [['501', '李小姐'], ['', '總機']]);
  // 只有區碼的括號、沒有備註：照舊沒有備註
  assert.equal(Normalize.extractPhones('(02)2998-0000 分機501')[0].note, '');
});

test('parseAddress：升格前的舊縣名換成現在的市，鄉鎮市換成區', () => {
  assert.deepEqual(Normalize.parseAddress('臺北縣板橋市文化路一段1號'), { city: '新北市', district: '板橋區' });
  assert.deepEqual(Normalize.parseAddress('桃園縣龜山鄉'), { city: '桃園市', district: '龜山區' });
  assert.deepEqual(Normalize.parseAddress('台北市大安區'), { city: '臺北市', district: '大安區' });
  assert.deepEqual(Normalize.parseAddress('新竹縣竹北市光明六路'), { city: '新竹縣', district: '竹北市' }, '縣底下的市不改成區');
  assert.deepEqual(Normalize.parseAddress(''), { city: '', district: '' });
  assert.deepEqual(Normalize.parseAddress('新北市樹林區鎮前街433號9樓'), { city: '新北市', district: '樹林區' }, '路名以鎮／市／鄉開頭不會被吃進區名');
  assert.deepEqual(Normalize.parseAddress('新北市中和區市民街47巷'), { city: '新北市', district: '中和區' });
  assert.deepEqual(Normalize.parseAddress('臺南市新市區中華路1號'), { city: '臺南市', district: '新市區' }, '區名本身有「市」也對');
  assert.deepEqual(Normalize.parseAddress('沒有縣市的地址'), { city: '', district: '' });
});

test('parseAddressAny：實際地址看不出縣市就看登記地址', () => {
  assert.deepEqual(Normalize.parseAddressAny('工業區路 1 號', '新北市新莊區'), { city: '新北市', district: '新莊區' });
  assert.deepEqual(Normalize.parseAddressAny('臺北市內湖區', '新北市新莊區'), { city: '臺北市', district: '內湖區' });
});

test('splitAddress：104 登記與公司登記兩種順序都拆得開', () => {
  assert.deepEqual(Normalize.splitAddress('104登記：臺北市內湖區 / 公司登記：新北市新莊區'), { actual: '臺北市內湖區', registered: '新北市新莊區' });
  assert.deepEqual(Normalize.splitAddress('公司登記：新北市新莊區 / 104登記：臺北市內湖區'), { actual: '臺北市內湖區', registered: '新北市新莊區' });
  assert.deepEqual(Normalize.splitAddress('新北市新莊區'), { registered: '新北市新莊區', actual: '新北市新莊區' });
});

test('parseCsv：BOM、CRLF、引號裡的逗號與雙引號、空白列', () => {
  const rows = Normalize.parseCsv('﻿a,b\r\n"x, y","he said ""hi"""\r\n\r\n,\n');
  assert.deepEqual(rows, [['a', 'b'], ['x, y', 'he said "hi"']]);
});

test('detectDelimiter：引號外的 Tab 比逗號多才算 Excel 貼上', () => {
  assert.equal(Normalize.detectDelimiter('a\tb\nc\td'), '\t');
  assert.equal(Normalize.detectDelimiter('a,b\nc,d'), ',');
  assert.equal(Normalize.detectDelimiter('"a\tb",c'), ',', '引號裡的 Tab 不算');
  assert.equal(Normalize.detectDelimiter(''), ',');
});

test('parseNotes：切成一則一則、民國年換算、時間另外收', () => {
  const entries = Normalize.parseNotes('徵才資訊：找業務\n114/09/01 11:00 [已聯絡] 老闆說再看看\n2025/08/15 未接');
  assert.equal(entries.length, 3);
  assert.deepEqual(entries[0], { date: null, text: '徵才資訊：找業務' });
  assert.equal(entries[1].date, '2025-09-01');
  assert.equal(entries[1].time, '11:00');
  assert.equal(entries[1].text, '[已聯絡] 老闆說再看看');
  assert.equal(entries[2].date, '2025-08-15');
  assert.deepEqual(Normalize.parseNotes(''), []);
});

test('guessOutcome：最新一則沒日期＝未撥打；方括號標記直接採用', () => {
  assert.equal(Normalize.guessOutcome(''), 'new');
  assert.equal(Normalize.guessOutcome('徵才資訊：找業務'), 'new');
  assert.equal(Normalize.guessOutcome('114/09/01 未接'), 'noanswer');
  assert.equal(Normalize.guessOutcome('114/09/01 [未接通] 沒人接'), 'noanswer');
  assert.equal(Normalize.guessOutcome('114/09/01 [婉拒] 不需要'), 'contacted', '舊的婉拒併進已聯絡');
  assert.equal(Normalize.guessOutcome('114/09/01 老闆說不需要，晚點再撥'), 'contacted', '有講到話就是已聯絡，即使寫了再撥');
  assert.equal(Normalize.guessOutcome('114/09/01 禁止推廣'), 'blocked');
});

test('normalizeOutcome／outcomeLabel：舊的三種狀態併進已聯絡', () => {
  assert.equal(Normalize.normalizeOutcome('interested'), 'contacted');
  assert.equal(Normalize.normalizeOutcome('noanswer'), 'noanswer');
  assert.equal(Normalize.outcomeLabel('婉拒'), '已聯絡');
  assert.equal(Normalize.outcomeLabel('new'), '未撥打');
  assert.equal(Normalize.outcomeLabel(''), '');
});

test('detectBlocked：只收明確的拒訪語句，信用狀況的「拒絕往來」不算', () => {
  const hit = Normalize.detectBlocked('114/09/01 客戶說不要再打了');
  assert.equal(hit.blocked, true);
  assert.equal(hit.phrase, '不要再打');
  assert.match(hit.snippet, /不要再打/);
  assert.equal(Normalize.detectBlocked('114/09/01 銀行拒絕往來戶，黑名單').blocked, false);
  assert.equal(Normalize.detectBlocked('').blocked, false);
  assert.equal(Normalize.detectBlocked('請勿推銷').phrase, '請勿推銷');
});

test('companyKeys：統編去掉非數字，名稱去掉空白', () => {
  assert.deepEqual(Normalize.companyKeys({ taxId: '12-345678', company: '測試 公司' }), ['tax:12345678', 'name:測試公司']);
  assert.deepEqual(Normalize.companyKeys({ company: '只有名字' }), ['name:只有名字']);
  assert.deepEqual(Normalize.companyKeys({}), []);
  assert.deepEqual(Normalize.companyKeys(null), []);
});

test('makeId：同一份檔案同一家公司永遠同一個 id，空白不影響', () => {
  const a = Normalize.makeId('名單.pdf', '測試公司', '12345678');
  assert.equal(a, Normalize.makeId('名單.pdf', '測試 公司', '1234 5678'));
  assert.notEqual(a, Normalize.makeId('另一份.pdf', '測試公司', '12345678'));
  assert.match(a, /^[0-9a-z]+$/);
});

test('findFollowUp：只抓未來、講過去的月日不推到明年、跨年才推', () => {
  assert.equal(Normalize.findFollowUp('114/09/01 老闆說9/20再聯絡', '2025-09-10').iso, '2025-09-20');
  assert.equal(Normalize.findFollowUp('114/09/01 上次8/1有拜訪過', '2025-09-10'), null, '八月已經過了、又不到半年，是在講過去');
  assert.equal(Normalize.findFollowUp('114/12/20 約1/5再談', '2025-12-22').iso, '2026-01-05');
  assert.equal(Normalize.findFollowUp('114/09/01 已聯絡，沒說什麼', '2025-09-10'), null, '沒有約訪字眼');
  assert.equal(Normalize.findFollowUp('', '2025-09-10'), null);
  // 紀錄開頭的日期本身在未來 + 約訪字眼 → 整則是約訪
  assert.equal(Normalize.findFollowUp('114/09/01 老闆說\n114/10/15 再聯絡', '2025-09-10').iso, '2025-10-15');
});

test('capitalLooksLikeYuan／convertCapitalToThousands：整欄看起來是「元」就換成仟元', () => {
  const rows = [['公司', '資本額'], ['a', '1,200,000'], ['b', '5000000'], ['c', '300000'], ['d', '250,000'], ['e', '不詳'], ['f', '800000']];
  const map = { capital: 1 };
  assert.equal(Normalize.capitalLooksLikeYuan(rows, map), true);
  assert.equal(Normalize.capitalLooksLikeYuan([['公司', '資本額'], ['a', '1,200']], map), false, '不到五筆不猜');
  assert.equal(Normalize.convertCapitalToThousands(rows, map), 5);
  assert.equal(rows[1][1], '1,200');
  assert.equal(rows[5][1], '不詳', '非數字原樣留著');
});

test('splitCompanyNames：靠公司型態字尾切開黏在一起的關係企業', () => {
  const names = Normalize.splitCompanyNames('甲乙股份有限公司丙丁有限公司');
  assert.deepEqual(names, ['甲乙股份有限公司', '丙丁有限公司']);
});

test('findbizUrl：有統編就連 g0v 公司頁，公司、商業、分公司都一樣；沒統編不連（版本 342）', () => {
  assert.equal(Normalize.findbizUrl('60418429', '穩基機械有限公司'), 'https://company.g0v.ronny.tw/id/60418429');
  assert.equal(Normalize.findbizUrl('91712817', '協玖裝潢企業社'), 'https://company.g0v.ronny.tw/id/91712817');
  assert.equal(Normalize.findbizUrl('87654321', '某某股份有限公司新莊分公司'), 'https://company.g0v.ronny.tw/id/87654321');
  assert.equal(Normalize.findbizUrl('', '穩基機械有限公司'), '');
  assert.equal(Normalize.findbizUrl('6041-8429', ' 穩基機械 有限公司 '), 'https://company.g0v.ronny.tw/id/60418429', '統編只留數字');
});

test('parseKeyValue：分身讀名片回的格式（Markdown、聯絡人＋職稱、電話＋手機、沒有的欄位）', () => {
  const got = Normalize.parseKeyValue([
    '好的，名片內容如下：',
    '- **公司名稱**：星辰精密有限公司',
    '- **統一編號**：（無）',
    '- **聯絡人**：陳大明',
    '- **職稱**：財務經理',
    '- **電話**：02-2222-3331 #12',
    '- **手機**：0912-345-678',
    '- **地址**：新北市新莊區中正路1號',
  ].join('\n'));
  assert.equal(got.company, '星辰精密有限公司');
  assert.equal(got.taxId, undefined);
  assert.equal(got.keyman, '陳大明 財務經理');
  assert.equal(got.phoneRaw, '02-2222-3331 #12 / 0912-345-678');
  assert.equal(got.address, '新北市新莊區中正路1號');
  assert.equal(Normalize.extractPhones(got.phoneRaw).length, 2);
});

test('extractPhones：國際號碼（泰國、越南台商名錄）照國碼撥，不當台灣號碼', () => {
  const th = Normalize.extractPhones('+66-2-381-8780 / +66-81-619-1909');
  assert.deepEqual(th.map((p) => p.dial), ['+6623818780', '+66816191909']);
  assert.equal(th[0].display, '+66-2-381-8780');
  assert.deepEqual(Normalize.extractPhones('+66(0)25419775').map((p) => p.dial), ['+6625419775'], '國碼後面的 (0) 去掉');
  const two = Normalize.extractPhones('泰國: +66-957631359 / 台灣: +886-937098359');
  assert.deepEqual(two.map((p) => [p.dial, p.note]), [['+66957631359', '泰國'], ['+886937098359', '台灣']]);
  assert.deepEqual(Normalize.extractPhones('02-2345-6789 / +84 28 3822 1234').map((p) => p.dial), ['+842838221234', '0223456789'], '台灣號碼照舊');
});

test('toRecords：國家不是台灣的列照欄位位置讀（英文公司名、外國地址、外國電話）', () => {
  const head = ['公司名稱', '統編', '分級', '成立', '資本額', '電話', '負責人', 'KEYMAN', '產業別', '下次聯絡日', '最近聯絡日', '訪談內容', '地址', '名單新增日期', '國家'];
  const row = ['Acme (Thailand) Co., Ltd.', '', '', '', '', '+66-2-381-8780', 'Mr. Chen / MD', '', 'General Construction', '', '', '泰國台商名錄', '68/59 Moo 5 Kingkaew Road, Bangkok', '2026-10-07', '泰國'];
  const tw = ['甲乙股份有限公司', '12345678', '', '', '', '02-2345-6789', '王大明', '', '製造業', '', '', '', '新北市新莊區中正路1號', '2026-10-07', ''];
  const { records } = Normalize.toRecords([head, row, tw], 'x.csv');
  const th = records.find((r) => r.country === '泰國');
  assert.equal(th.company, 'Acme (Thailand) Co., Ltd.');
  assert.equal(th.address, '68/59 Moo 5 Kingkaew Road, Bangkok');
  assert.equal(th.owner, 'Mr. Chen / MD');
  assert.equal(th.industry, 'General Construction');
  assert.deepEqual(th.phones.map((p) => p.dial), ['+6623818780']);
  const local = records.find((r) => r.company === '甲乙股份有限公司');
  assert.ok(local && local.taxId === '12345678' && /新北市/.test(local.address), '台灣的列照舊');
});

test('findFollowUp：「下週三再撥」「禮拜五回電」「明天再打」這種沒寫日期的也讀得出來（版本 338）', () => {
  const t = '2026-10-14';   // 週三
  const f = (s, d = t) => { const r = Normalize.findFollowUp(s, d); return r && r.iso; };
  assert.equal(f('下週三再撥'), '2026-10-21');
  assert.equal(f('下禮拜三再聯絡'), '2026-10-21');
  assert.equal(f('下星期三'), '2026-10-21', '「下週」本身就算約訪字眼');
  assert.equal(f('週三再撥'), '2026-10-21', '今天就是週三：下週');
  assert.equal(f('週五再打'), '2026-10-16');
  assert.equal(f('禮拜一回電'), '2026-10-19');
  assert.equal(f('下週再打'), '2026-10-19', '沒寫幾：下週一');
  assert.equal(f('下下週二再約'), '2026-10-27');
  assert.equal(f('明天再打'), '2026-10-15');
  assert.equal(f('後天回電'), '2026-10-16');
  assert.equal(f('上週三拜訪過'), null, '講過去的不算');
  assert.equal(f('這週'), null, '沒寫哪天猜不到');
  assert.equal(f('老闆說可以'), null);
  assert.equal(f('115/10/13 下週三再撥'), '2026-10-21', '以那則的日期為準');
  assert.equal(f('114/09/01 下週三再撥'), null, '舊紀錄算出來的日期已經過了就不算');
});

/* ---------------- 版本 611：統編是全形數字、或 Excel 數字格少了開頭的 0 ---------------- */
test('匯入：全形統編照讀；統編欄剛好 7 碼補回開頭的 0；別欄的 7 碼數字不會被當統編', () => {
  const head = ['公司名稱', '統編', '分級', '成立時間', '資本額', '國家', '負責人', 'KEYMAN', '電話', '地址', '下次聯絡日', '最近聯絡日', '新增日期', '訪談內容', '產業別'];
  const row = (name, tax, tel) => [name, tax, '', '2018', '8,000', '台灣', '', '', tel, '新北市新莊區中正路9號', '', '', '', '', ''];
  const out = Normalize.toRecords([head, row('甲測試有限公司', '１２３４５６７８', '02-2222-0000'), row('乙測試有限公司', '1234567', '02-2222-0000'), row('丙測試有限公司', '', '2222333')], '測試.csv', {});
  const by = Object.fromEntries(out.records.map((r) => [r.company, r]));
  assert.equal(by['甲測試有限公司'].taxId, '12345678');
  assert.equal(by['乙測試有限公司'].taxId, '01234567');
  assert.equal(by['丙測試有限公司'].taxId, '', '電話欄的 7 碼不是統編');
});

test('版本 693 detectIndustry：照紀錄寫的讀出這家做什麼，讀不出來回空的', () => {
  const ind = (text, date = '2026-12-01') => Normalize.detectIndustry([{ date, text }]).industry;
  // 幾種講法
  assert.equal(ind('打公司電話是王小姐接的，說公司是做安全圍籬的'), '安全圍籬');
  assert.equal(ind('老闆說公司現況是做軟體開發，目前沒有資金需求'), '軟體開發');
  assert.equal(ind('主要是做室內裝修跟輕隔間的工程'), '室內裝修跟輕隔間的工程');
  assert.equal(ind('業務主要都是做金屬加工'), '金屬加工');
  assert.equal(ind('做拖吊場的'), '拖吊場');
  assert.equal(ind('公司是賣蛋白飲的'), '蛋白飲');
  assert.equal(ind('公司為航運業'), '航運業');
  assert.equal(ind('看GOOGLE應該是投顧業'), '投顧業');
  assert.equal(ind('主要從事電子零件等買賣'), '電子零件等買賣');
  assert.equal(ind('公司主要是媒合印刷包材的'), '媒合印刷包材', '媒合、代理、提供這幾個動詞留著');
  // 收尾：括號後面的補充、「也有在…」「應用在…」「的業務」不算進去
  assert.equal(ind('主要是做自來水工程（搶修）'), '自來水工程');
  assert.equal(ind('主要是做運動器材的買賣也有在教水上活動的課程'), '運動器材的買賣');
  assert.equal(ind('主要是做碳纖維複合材料應用在自行車、機車等'), '碳纖維複合材料');
  assert.equal(ind('公司主要是做腸胃道檢測的業務'), '腸胃道檢測');
  assert.equal(ind('公司主要是做成衣貿易'), '成衣貿易', '「成」開頭的行業不能被當成「做成」');
  // 不是在講行業的「做」
  ['找銀行做就好', '做了50多年', '之前跟微企做過', '但沒做成的樣子', '做五百萬', '老闆說11月下旬再約時間過去做拜訪', '他說現在還在趕做薪水的帳',
    '主要是怕價格漲價', '主力行庫是合庫1500萬', '現在都是做台灣的', '主要是賣設備', '下班後作業', '做到年底'].forEach((t) => assert.equal(ind(t), '', t));
  // 以前、以後、別人的事不算
  ['疫情時是做電商', '之前是做貿易的', '明年要開始做自有品牌的買賣', '客戶主要是做半導體的', '台中家族是經營土開、旅館的', '另一家公司是做建設的'].forEach((t) => assert.equal(ind(t), '', t));
  assert.equal(ind(''), '');
  assert.equal(Normalize.detectIndustry(null).industry, '');
});

test('版本 693 detectIndustry：明講「公司是做…」的優先，同一種講法取最新那一則，並回原句與日期', () => {
  const a = Normalize.detectIndustry([
    { date: '2026-10-01', text: '公司是做舞台燈光設計的' },
    { date: '2026-12-01', text: '做團膳的' },
  ]);
  assert.equal(a.industry, '舞台燈光設計', '「公司是做」比只寫「做…的」明確');
  assert.equal(a.date, '2026-10-01');
  assert.equal(a.snippet, '公司是做舞台燈光設計的');
  const b = Normalize.detectIndustry([
    { date: '2026-10-01', text: '公司是做補習班的' },
    { date: '2026-12-01', text: '公司是做土木工程' },
    { date: '', text: '公司是做伺服器外殼' },
  ]);
  assert.equal(b.industry, '土木工程', '同一種講法取最新；沒日期的當最舊');
});

test('版本 693 sameIndustry：名單原本寫的跟紀錄讀到的是同一行就留原本的', () => {
  assert.equal(Normalize.sameIndustry('食品業月子餐', '月子餐'), true);
  assert.equal(Normalize.sameIndustry('鋼鐵經銷商(大盤)', '鋼鐵貿易'), true);
  assert.equal(Normalize.sameIndustry('碳纖維複合材料自行車、汽機車等', '碳纖維複合材料'), true);
  assert.equal(Normalize.sameIndustry('遊戲業軟體', '遊戲業'), true);
  assert.equal(Normalize.sameIndustry('科技資訊', '軟體開發'), false);
  assert.equal(Normalize.sameIndustry('貿易實業', '西洋劍教育'), false);
  assert.equal(Normalize.sameIndustry('海上運輸業', '海上探測'), false);
  assert.equal(Normalize.sameIndustry('', '軟體開發'), false);
});

/* ---- 電話被誤認成日期（版本 741） ---- */
const PHONE_HEAD = ['公司名稱', '統一編號', '分級', '成立年', '資本額', '電話', '負責人', 'KEYMAN', '產業別', '下次聯絡日', '最近聯絡日期', '名單新增日期', '國家', '登記地址', '實際地址', '訪談內容'];
const phoneRow = (tel, more = {}) => {
  const v = { 公司名稱: '測試科技有限公司', 統一編號: '12345678', 成立年: '2023', 資本額: '10,800', 電話: tel, 下次聯絡日: '2026/12/30', 名單新增日期: '2026/12/29', 國家: '台灣', 登記地址: '新北市新莊區測試路1號', ...more };
  return Normalize.toRecords([PHONE_HEAD, PHONE_HEAD.map((h) => v[h] || '')], '測試.csv').records[0];
};

test('沒寫區碼的電話不會變成最近聯絡日，也不會變成統編（版本 741）', () => {
  ['22220101', '2222-0101', '2222 0101', '2222-01-01', '2222-1988', '22221988', '20220101', '2022-0101', '222-1234', '2221234'].forEach((tel) => {
    const r = phoneRow(tel);
    assert.equal(r.lastDate || null, null, `${tel} 不是聯絡日`);
    assert.equal(r.nextDate, '2026-12-30', tel);
    assert.equal(r.addedDate, '2026-12-29', tel);
    assert.equal(r.taxId, '12345678', tel);
    assert.equal(phoneRow(tel, { 統一編號: '' }).taxId || '', '', `${tel} 不是統編`);
  });
});

test('沒有表頭認得的欄（例如傳真）放電話，也不會變成日期（版本 741）', () => {
  const head = [...PHONE_HEAD, '傳真'];
  ['02-2222-1988', '0222221988', '2222-1988', '22220101'].forEach((fax) => {
    const cells = head.map((h) => ({ 公司名稱: '測試科技有限公司', 統一編號: '12345678', 電話: '02-2222-0000', 下次聯絡日: '2026/12/30', 名單新增日期: '2026/12/29', 登記地址: '新北市新莊區測試路1號', 傳真: fax }[h] || ''));
    const r = Normalize.toRecords([head, cells], '測試.csv').records[0];
    assert.equal(r.lastDate || null, null, fax);
    assert.equal(r.phoneRaw, '02-2222-0000', fax);
  });
});

test('真的日期照舊認得：西元、民國、連寫（版本 741）', () => {
  [['2026/9/14', '2026-09-14'], ['20260914', '2026-09-14'], ['115/09/14', '2026-09-14'], ['1150914', '2026-09-14'], ['2026年9月14日', '2026-09-14']].forEach(([raw, iso]) => {
    assert.equal(phoneRow('02-2222-0000', { 最近聯絡日期: raw }).lastDate, iso, raw);
  });
});

test('整列平移：電話跑到別格、電話欄放的是日期或統編，照舊找得回來（版本 741）', () => {
  const r = phoneRow('12345678', { 統一編號: '', 分級: '02-2222-0000' });
  assert.equal(r.taxId, '12345678');
  assert.equal(r.phoneRaw, '02-2222-0000');
});

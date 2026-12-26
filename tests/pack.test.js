// 送件資料包（版本 682）：把事實排成一包文字。公司與紀錄都是假的。
const test = require('node:test');
const assert = require('node:assert');
const Pack = require('../assets/js/pack.js');

const FULL = {
  today: '2026-12-26', company: '假想機械有限公司', taxId: '30000001', owner: '王大明', keyman: '陳小姐', founded: '2019',
  capital: '12,000', capitalPaid: '8,000', scale: '一般組範疇', industry: '機械設備製造', what: '做自動化輸送帶',
  addressRegistered: '新北市新莊區假想路 1 號', addressActual: '新北市新莊區假想路 1 號', branch: '新莊分公司',
  group: ['假想貿易有限公司'], flags: ['營造牌：登記有綜合營造業'],
  revenue: 58000, revenueFrom: '口述，紀錄裡寫的',
  pub: ['政府標案得標 2026/11/03：某機關「輸送帶採購」，決標 4,932 仟', '動產擔保：某租賃，2025/03 起，金額 3,000 仟'], risks: ['⚠ 假警示'],
  fit: { head: '有條件', sum: '甲組的', lines: [['額度：', '58,000 → 5,800']], ask: ['問甲', '問乙'], read: [['要多少', '10,000 仟', '2026-12-20'], ['用在哪', '買料', '2026-12-20']] },
  missing: ['何時用', '備案：'],
  dealing: { label: '中租往來中', snippet: '甲組本餘 300 萬' }, relations: [['銀行', '某某銀行', '跟某某銀行借 500 萬']], channel: '轉介紹', dealWon: '',
  logs: [
    { date: '2026-12-20', kind: 'visit', who: '老闆', text: '拜訪老闆，要 1000 萬買料\n營收 5800 萬', company: '' },
    { date: '2026-12-10', kind: 'call', who: '老闆・結果：約到拜訪', text: '約 12/20 下午拜訪', company: '' },
    { date: '2026-12-22', kind: 'note', who: '', text: '補：財報下週給', company: '假想貿易有限公司' },
    { date: '2026-12-21', kind: 'call', who: '', text: '   ', company: '' },
  ],
  background: ['老客戶介紹'],
};

test('一包：標題、各段照順序編號、沒有的不列', () => {
  const t = Pack.build(FULL);
  assert.match(t, /^【送件資料包】假想機械有限公司（統編 30000001）\n整理日：2026\/12\/26。[^\n]*第 8 項資料[^\n]*\n金額單位仟元。每段標了來源/);
  const heads = t.split('\n').filter((l) => /^[一二三四五六七八]、/.test(l)).map((l) => l.replace(/（.*$/, ''));
  assert.deepStrictEqual(heads, ['一、基本資料', '二、公開資料看到的', '三、原擬額度與資金用途', '四、營業額、額度與承作條件', '五、與中租及其他金融機構往來', '六、我的拜訪與通話紀錄', '七、名單上原本的背景資料']);
  assert.match(t, /設立：2019 年（約 7 年）/);
  assert.match(t, /組織：有限公司/);
  assert.match(t, /資本總額：12,000 仟元（一般組範疇）/);
  assert.match(t, /主要窗口：陳小姐/);
  assert.ok(!/實際地址/.test(t), '實際地址跟登記地址一樣就不重複');
  assert.match(t, /關係事業（同一老闆的其他公司）：假想貿易有限公司/);
  assert.match(t, /・警示：假警示/);
  assert.match(t, /要多少：10,000 仟（口述，2026\/12\/20 的紀錄）/);
  assert.match(t, /紀錄裡還沒寫到：何時用、備案/);
  assert.match(t, /年營業額：58,000 仟元（口述，紀錄裡寫的）/);
  assert.match(t, /初步判斷：有條件（甲組的）/);
  assert.match(t, /還要跟客戶確認：問甲、問乙/);
  assert.match(t, /銀行：某某銀行（紀錄原文：「跟某某銀行借 500 萬」）/);
  assert.ok(!/成交日/.test(t));
});

test('紀錄：舊到新、原文照抄、標出拜訪與是誰接的、空的不算', () => {
  const t = Pack.build(FULL);
  assert.match(t, /我的拜訪與通話紀錄（共 3 則，其中拜訪 1 則；來源：口述；由舊到新，原文）/);
  const a = t.indexOf('【2026-12-10｜電話｜老闆・結果：約到拜訪】約 12/20 下午拜訪');
  const b = t.indexOf('【2026-12-20｜拜訪｜老闆】拜訪老闆，要 1000 萬買料\n　營收 5800 萬');
  const c = t.indexOf('【2026-12-22｜備註｜同老闆的「假想貿易有限公司」】補：財報下週給');
  assert.ok(a > 0 && b > a && c > b, `${a} ${b} ${c}`);
});

test('什麼都沒有的公司：只有基本資料、營業額沒問到、沒有紀錄', () => {
  const t = Pack.build({ today: '2026-12-26', company: '空空有限公司' });
  assert.match(t, /^【送件資料包】空空有限公司\n/);
  assert.match(t, /一、基本資料（[^）]+）\n公司名稱：空空有限公司\n組織：有限公司\n\n二、營業額、額度與承作條件（[^）]+）\n年營業額：還沒問到\n\n三、我的拜訪與通話紀錄（共 0 則；來源：口述；由舊到新，原文）\n（這家還沒有紀錄）$/);
  assert.doesNotThrow(() => Pack.build(null));
});

test('送件表連結：只收 Google 雲端硬碟的 https 連結；用統編記，沒統編用名單 id；空白＝拿掉', () => {
  const r = { id: 'a1', taxId: '30000001' }; const noTax = { id: 'b2', taxId: '' };
  const U = 'https://docs.google.com/spreadsheets/d/FAKEFAKEFAKE/edit';
  assert.ok(Pack.linkOk(U)); assert.ok(Pack.linkOk('https://drive.google.com/file/d/FAKEFAKE/view'));
  ['http://docs.google.com/spreadsheets/d/x12345678', 'https://evil.example/docs.google.com/abcdefgh', 'javascript:alert(1)', 'https://docs.google.com/a b"c<d>', ''].forEach((u) => assert.ok(!Pack.linkOk(u), u));
  assert.strictEqual(Pack.linkSet('', r, 'https://evil.example/x', '', 1), null);
  let raw = Pack.linkSet('', r, ` ${U} `, '假想_徵信送件資料_202612.xlsx', 5);
  assert.deepStrictEqual(JSON.parse(raw), { by: { 30000001: { url: U, name: '假想_徵信送件資料_202612.xlsx', at: 5 } } });
  assert.deepStrictEqual(Pack.linkOf(raw, { id: 'zz', taxId: '3000-0001' }), { url: U, name: '假想_徵信送件資料_202612.xlsx', at: 5 });
  assert.strictEqual(Pack.linkOf(raw, noTax), null);
  raw = Pack.linkSet(raw, noTax, U, '', 6);
  assert.ok(JSON.parse(raw).by['id:b2'] && Pack.linkOf(raw, noTax).url === U);
  raw = Pack.linkSet(raw, r, '', '', 7);
  assert.strictEqual(Pack.linkOf(raw, r), null); assert.ok(Pack.linkOf(raw, noTax));
  assert.strictEqual(Pack.linkOf('{壞掉', r), null);
  assert.strictEqual(Pack.linkOf(JSON.stringify({ by: { 30000001: { url: 'https://evil.example/x' } } }), r), null, '設定裡混進別的網址：當作沒有');
});

test('送件表帶回來的結果：營業額、要確認的事、還缺的文件、重點；換連結不會洗掉；整筆可以換掉或拿掉', () => {
  const r = { id: 'a1', taxId: '30000001' };
  const U = 'https://docs.google.com/spreadsheets/d/FAKEFAKEFAKE/edit';
  assert.strictEqual(Pack.sheetSet('', r, { url: 'https://evil.example/x', rev: 1 }, 1), null);
  let raw = Pack.sheetSet('', r, { url: U, name: '假想.xlsx', rev: 58000.4, revNote: '2025 年 401', ask: ['銀行額度用到幾成', '', '  保證人是誰 '], docs: ['聯徵', '期中報表'], facts: [['合夥人', '甲 60%、乙 40%'], ['空的', ''], '壞的'] }, 5);
  assert.deepStrictEqual(Pack.sheetOf(raw, r), { url: U, name: '假想.xlsx', rev: 58000, revNote: '2025 年 401', ask: ['銀行額度用到幾成', '保證人是誰'], docs: ['聯徵', '期中報表'], facts: [['合夥人', '甲 60%、乙 40%']], at: 5 });
  assert.deepStrictEqual(Pack.linkOf(raw, r), { url: U, name: '假想.xlsx', at: 5 });
  raw = Pack.linkSet(raw, r, '', '', 6);
  assert.strictEqual(Pack.linkOf(raw, r), null);
  assert.strictEqual(Pack.sheetOf(raw, r).rev, 58000, '拿掉連結：帶回來的結果還在');
  raw = Pack.linkSet(raw, r, U, '', 7);
  assert.ok(Pack.linkOf(raw, r) && Pack.sheetOf(raw, r).docs.length === 2);
  raw = Pack.sheetSet(raw, r, { ask: ['只剩這件'] }, 8);
  assert.deepStrictEqual(Pack.sheetOf(raw, r), { ask: ['只剩這件'], at: 8 }, '後台整筆換掉');
  assert.strictEqual(Pack.sheetOf(Pack.sheetSet(raw, r, { clear: true }, 9), r), null);
  assert.strictEqual(Pack.sheetOf(Pack.sheetSet(raw, r, {}, 9), r), null);
  assert.strictEqual(Pack.sheetOf(JSON.stringify({ by: { 30000001: { rev: -5, ask: 'x', facts: 3 } } }), r), null, '亂填的：當作沒有');
});

/**
 * 工程款訴訟（版本 562）：司法院裁判書查詢系統，北北桃四個地院案由「給付工程款」的民事裁判 → leads/lawsuit/index.json。
 *
 * 使用者 12/17：「客戶如果告他的合作廠商，跟工程款有關係的，是不是也是個明確的訊號」→ 試算後
 * 「你先全抓下來，作為一個訊號讓我參考」「我這樣更能精準判斷客戶是否有這些東西」。
 *
 * 探路（12/17，README 版本 562）：
 *   - 進階查詢 https://judgment.judicial.gov.tw/FJUD/Default_AD.aspx：帶 __VIEWSTATE 等隱藏欄位 POST，回來的頁面有
 *     <iframe src="qryresultlst.aspx?ty=JUDBOOK&q=…">，清單一頁 20 筆（&page=N），一次查詢最多列 500 筆 → 一個法院一個月查一次。
 *   - 全文 data.aspx?ty=JD&id=…：<div class="htmlcontent"> 開頭幾行是當事人（原告、被告、法定代理人…）。
 *   - 起訴後幾週內就有「補繳裁判費」「審查庭」裁定（字別有「補」或「審」開頭），寫了原告、被告、訴訟標的金額——不用等判決。
 * 只留當事人是「公司」的（公司名稱全國不重複，網站用名稱對；自然人、行號、機關不留——repo 是公開的，不放個人姓名）。
 * 輸出：{ generatedAt, from, to, counts, cases: [[法院, 日期, 案號, 階段 F｜J｜O, 請求金額(元), [原告公司…], [被告公司…]]] }
 *   F＝剛起訴（補費／審查裁定）、J＝判決、O＝其他裁定。舊檔裡有的不重抓（用 法院|案號|日期 認），超過 KEEP_DAYS 的丟掉。
 * 版本 563（使用者 12/17 看了還能加哪些訊號「好，照你說的做」「全部都做」）：
 *   - 案由多抓「給付貨款」「給付承攬報酬」（貿易、製造、裝潢版的應收款卡住）；每筆最後多一格種類 E 工程款｜G 貨款｜C 承攬報酬（舊資料沒有＝E）。
 *     新加的案由第一次自動補一整年（index.titles 記抓過哪些）。地院的通常案件本來就是 50 萬以上，不另設金額門檻。
 *   - 當事人多留公家機關（政府、公所、部會局處、學校…；不是個人）；index.big＝{ 名稱: G 公家或公營｜L 上市櫃興櫃 }，
 *     上市櫃用 leads/listed/companies.csv 的公司名稱對。告的對象是這兩種＝錢收得回來只是慢。
 * 用法：node tools/fetch-lawsuit.mjs [--days 45] [--probe]      --probe 只查一個月、印筆數，不寫檔
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const BASE = 'https://judgment.judicial.gov.tw/FJUD/';
const OUT = path.resolve('leads/lawsuit');
export const COURTS = { TPD: '臺北', SLD: '士林', PCD: '新北', TYD: '桃園' };
export const TITLES = { E: '給付工程款', G: '給付貨款', C: '給付承攬報酬' };
export const FULL_DAYS = 380;
const PARTIES = 2;   // 當事人留法的版本：1 只有公司、2 多留公家機關
export const KEEP_DAYS = 400;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CN_DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 壹: 1, 貳: 2, 參: 3, 肆: 4, 伍: 5, 陸: 6, 柒: 7, 捌: 8, 玖: 9, 兩: 2 };
const CN_UNIT = { 十: 10, 百: 100, 千: 1000 };
/** 裁判書裡的金額寫法 → 數字：「1,523萬3,987」「壹佰陸拾伍萬參仟伍佰陸拾捌」「三零五九萬零一五一」「2億1,866萬710」 */
export function cnNum(s) {
  let t = String(s || '').replace(/[,，\s]/g, '').replace(/拾/g, '十').replace(/佰/g, '百').replace(/仟/g, '千')
    .replace(/[零〇一二三四五六七八九壹貳參肆伍陸柒捌玖兩]/g, (c) => CN_DIGIT[c]);
  if (!t || /[^\d十百千萬億]/.test(t)) return 0;
  const sec = (x) => {
    if (!x) return 0;
    if (/^\d+$/.test(x)) return Number(x);
    let n = 0; let cur = '';
    for (const ch of x) { if (/\d/.test(ch)) cur += ch; else { n += (cur === '' ? 1 : Number(cur)) * CN_UNIT[ch]; cur = ''; } }
    return n + (cur === '' ? 0 : Number(cur));
  };
  let tot = 0; let m = t.split('億');
  if (m.length > 1) { tot += sec(m[0]) * 1e8; t = m.slice(1).join(''); }
  m = t.split('萬');
  if (m.length > 1) { tot += sec(m[0]) * 1e4; t = m.slice(1).join(''); }
  return tot + sec(t);
}

/** 全文那一塊 HTML → 一行一段的純文字 */
export function textOf(html) {
  const i = html.indexOf('class="htmlcontent"');
  if (i < 0) return '';
  let body = html.slice(i);
  const end = body.indexOf('</td>');
  if (end > 0) body = body.slice(0, end);
  return body.replace(/^[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<\/(div|p|tr)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n\s*\n+/g, '\n');
}

const OTHER_ROLE = /^(上訴人|被上訴人|聲請人|相對人|抗告人|債權人|債務人|追加被告|追加原告|參加人|受告知人|法定代理人|訴訟代理人|複代理人|共同|兼|特別代理人|送達代收人|視同上訴人|反訴原告|反訴被告)/;
const NUM_CH = '0-9,，萬億千百十零〇一二三四五六七八九壹貳參肆伍陸柒捌玖拾佰仟兩';
/** 公司名整理：去空白、括號註記、「即…」前面的人名、分公司尾巴；不是公司回空字串 */
export function companyOf(name) {
  let n = String(name || '').replace(/[\s\u3000]+/g, '').replace(/[（(].*$/, '');
  n = n.replace(/(台北|臺北|新北|桃園|台中|臺中|高雄|台灣|臺灣)?分公司$/, '');
  if (/^(份|股份|有限)/.test(n)) return '';   // 斷行剩下的尾巴
  return /公司$/.test(n) && n.length >= 4 && n.length <= 30 ? n.replace(/台/g, '臺') : '';
}
const AGENCY_RE = /(政府|公所|國防部|交通部|經濟部|內政部|教育部|財政部|法務部|農業部|衛生福利部|環境部|文化部|數位發展部|勞動部|外交部|委員會|管理局|工程局|水利署|國營|國立|市立|縣立|公立|大學$|學校$|國民小學$|國民中學$|高級中學$|醫院$|工程處$|管理處$|養護工程分局$|分署$|機關$|司令部$|指揮部$|工程營產中心$)/;
const STATE_RE = /^(臺灣電力|臺灣中油|臺灣自來水|臺灣糖業|中華郵政|臺灣港務|桃園國際機場|國營臺灣鐵路|臺灣鐵路|臺北大眾捷運|桃園大眾捷運|新北大眾捷運|臺灣高速鐵路)/;
/** 公家機關的名稱（不是公司、不是個人）；不是回空字串 */
export function agencyOf(name) {
  const n = String(name || '').replace(/[\s\u3000]+/g, '').replace(/[（(].*$/, '').replace(/台/g, '臺');
  if (n.length < 4 || n.length > 30 || /即|公司$|商行$|工程行$|企業社$|管理委員會$/.test(n)) return '';
  return AGENCY_RE.test(n) ? n : '';
}
/** 當事人名稱 → 公司或公家機關；個人、行號回空字串 */
export const partyOf = (name) => companyOf(name) || agencyOf(name);
/** 所有當事人 → { 名稱: G｜L }：公家機關與公營事業 G、上市櫃興櫃 L（listedNames 是整理過的公司名稱 Set） */
export function bigMap(cases, listedNames) {
  const out = {};
  new Set(cases.flatMap((c) => [...c[5], ...c[6]])).forEach((n) => {
    if (agencyOf(n) || STATE_RE.test(n)) out[n] = 'G';
    else if (listedNames && listedNames.has(n)) out[n] = 'L';
  });
  return out;
}
/** 純文字全文 → { p: [原告公司], q: [被告公司], amt: 請求金額(元) } */
export function parseDoc(text) {
  const x = String(text || '');
  let cut = x.search(/上列|主\s*文/); if (cut < 0) cut = 800;
  let cur = null; const P = []; const D = [];
  for (let ln of x.slice(0, cut).split('\n')) {
    ln = ln.replace(/[\s\u3000]+/g, '');
    if (!ln || /^臺灣|^\d+年度|民事(判決|裁定)/.test(ln)) continue;
    let name = null; const m = ln.match(/^(原告|被告)(.*)$/);
    if (m) { cur = m[1]; name = m[2]; } else if (OTHER_ROLE.test(ln)) { cur = null; continue; } else if (cur) name = ln;
    if (!name || !cur) continue;
    name = name.replace(/^即(反訴被告|反訴原告|被告|原告|附帶上訴人|附帶被上訴人|上訴人|被上訴人)/, '');
    if (/^(上訴人|被上訴人)/.test(name)) continue;
    const c = partyOf(name);
    if (c) (cur === '原告' ? P : D).push(c);
  }
  const z = x.replace(/[\s\u3000]+/g, '');
  // 補費裁定的抬頭只有原告，被告寫在「上列原告與被告○○間」
  if (!D.length) { const m = z.match(/上列(?:原告|當事人)?與被告(.{2,60}?)(?:等)?間/); if (m) m[1].split(/[、，,]/).forEach((s) => { const c = partyOf(s); if (c) D.push(c); }); }
  const a = (z.match(new RegExp(`訴訟標的(?:金額|價額)[^。]{0,60}?新[臺台]幣[（(]?(?:下同)?[）)]?([${NUM_CH}]+)元`)) || [])[1];
  const b = (z.match(new RegExp(`主文[^。]{0,80}?應(?:連帶)?給付原告[^。]{0,40}?新[臺台]幣([${NUM_CH}]+)元`)) || [])[1];
  const amt = Math.max(cnNum(a), cnNum(b));
  return { p: [...new Set(P)], q: [...new Set(D)], amt: amt >= 10000 ? amt : 0 };   // 一萬以下多半是抓到裁判費
}

/** 清單頁 HTML → [{ id, title, date(YYYY-MM-DD), cause }] */
export function listRows(html) {
  const out = [];
  const re = /<a id="hlTitle"[^>]*href="data\.aspx\?ty=JD&amp;id=([^"&]+)[^"]*">([^<]+)<\/a>[\s\S]*?<td>\s*(\d+)\.(\d+)\.(\d+)\s*<\/td>\s*<td[^>]*>([^<]*)<\/td>/g;
  let m;
  while ((m = re.exec(html))) {
    out.push({ id: decodeURIComponent(m[1]), title: m[2].replace(/\s+/g, ' ').trim(), date: `${Number(m[3]) + 1911}-${m[4].padStart(2, '0')}-${m[5].padStart(2, '0')}`, cause: m[6].trim() });
  }
  return out;
}
export const totalOf = (html) => { const m = html.replace(/<[^>]+>/g, ' ').match(/共\s*(\d+)\s*筆/); return m ? Number(m[1]) : null; };
/** 「臺灣臺北地方法院 115 年度 審補 字第 2326 號民事裁定」→ { no: '115審補2326', kind: F｜J｜O } */
export function caseOf(title) {
  const m = String(title).match(/(\d+)\s*年度\s*(\S+?)\s*字第\s*(\d+)\s*號/);
  if (!m) return null;
  const word = m[2];
  return { no: `${m[1]}${word}${m[3]}`, kind: /補/.test(word) || /^審/.test(word) ? 'F' : /判決/.test(title) ? 'J' : 'O' };
}
/** 起訖日 → 一個月一段（民國年月日），一段最多一個月 */
export function monthWindows(fromIso, toIso) {
  const out = []; const end = new Date(`${toIso}T00:00:00Z`);
  let a = new Date(`${fromIso}T00:00:00Z`);
  while (a <= end) {
    const last = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 0));
    const b = last < end ? last : end;
    const roc = (d) => [String(d.getUTCFullYear() - 1911), String(d.getUTCMonth() + 1), String(d.getUTCDate())];
    out.push([roc(a), roc(b)]);
    a = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 1));
  }
  return out;
}
export const keyOf = (c) => `${c[0]}|${c[2]}|${c[1]}`;
/** 舊的＋新的，去重、丟掉太舊的、照日期新到舊 */
export function mergeCases(oldCases, fresh, todayIso, keepDays = KEEP_DAYS) {
  const floor = new Date(Date.parse(`${todayIso}T00:00:00Z`) - keepDays * 86400e3).toISOString().slice(0, 10);
  const by = new Map();
  [...(oldCases || []), ...fresh].forEach((c) => { if (c[1] >= floor) by.set(keyOf(c), c); });
  return [...by.values()].sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : keyOf(a) < keyOf(b) ? -1 : 1));
}

// ───── 連線（帶 cookie）─────
const jar = new Map();
async function req(url, opt = {}) {
  for (let k = 0; ; k += 1) {
    try {
      const res = await fetch(url, { ...opt, redirect: 'follow', signal: AbortSignal.timeout(60000),
        headers: { 'User-Agent': UA, 'Accept-Language': 'zh-TW,zh;q=0.9', ...(jar.size ? { Cookie: [...jar].map(([a, b]) => `${a}=${b}`).join('; ') } : {}), ...(opt.headers || {}) } });
      (res.headers.getSetCookie ? res.headers.getSetCookie() : []).forEach((c) => { const m = c.match(/^([^=;]+)=([^;]*)/); if (m) jar.set(m[1], m[2]); });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (k >= 2) throw e;
      await sleep(3000 * (k + 1));
    }
  }
}
const hidden = (html, name) => (html.match(new RegExp(`name="${name.replace(/\$/g, '\\$')}"[^>]*value="([^"]*)"`)) || [])[1] || '';
async function query(court, title, d1, d2) {
  const form = await req(`${BASE}Default_AD.aspx`);
  const p = new URLSearchParams();
  ['__VIEWSTATE', '__VIEWSTATEGENERATOR', '__VIEWSTATEENCRYPTED', '__EVENTVALIDATION'].forEach((n) => p.set(n, hidden(form, n)));
  if (!p.get('__VIEWSTATE')) throw new Error('查詢頁沒有 __VIEWSTATE（網站改版或被擋）');
  Object.entries({ jud_court: court, jud_sys: 'V', jud_year: '', sel_judword: '常用字別', jud_case: '', jud_no: '', jud_no_end: '',
    dy1: d1[0], dm1: d1[1], dd1: d1[2], dy2: d2[0], dm2: d2[1], dd2: d2[2], jud_title: title, jud_jmain: '', jud_kw: '', KbStart: '', KbEnd: '',
    judtype: 'JUDBOOK', whosub: '1', 'ctl00$cp_content$btnQry': '送出查詢' }).forEach(([k, v]) => p.set(k, v));
  const html = await req(`${BASE}Default_AD.aspx`, { method: 'POST', body: p.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: `${BASE}Default_AD.aspx` } });
  const q = (html.match(/qryresultlst\.aspx\?ty=JUDBOOK&(?:amp;)?q=([0-9a-f]+)/) || [])[1];
  if (!q) return [];   // 這個月沒有
  const rows = []; let total = null;
  for (let page = 1; page <= 25; page += 1) {
    const h = await req(`${BASE}qryresultlst.aspx?ty=JUDBOOK&q=${q}&sort=DS&page=${page}`);
    if (total == null) total = totalOf(h);
    const got = listRows(h);
    rows.push(...got);
    if (!got.length || (total != null && rows.length >= total) || (total == null && got.length < 20)) break;
    await sleep(400);
  }
  return rows;
}

async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
  const probe = process.argv.includes('--probe');
  const days = Number(arg('days', 45));
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - days * 86400e3).toISOString().slice(0, 10);
  if (probe) {
    const w = monthWindows(from, today).slice(-1)[0];
    for (const [k, title] of Object.entries(TITLES)) {
      const rows = await query('PCD', title, w[0], w[1]);
      console.log(`探路：新北地院 ${w[0].join('.')}～${w[1].join('.')}「${title}」（${k}）清單 ${rows.length} 筆`);
    }
    return;
  }
  if (process.argv.includes('--probe-amt')) {   // 一次性探路：沒抓到金額的裁定，金額是怎麼寫的（只印統計）
    const cnt = {}; const byW = {}; const shapes = {}; let n = 0; let tot = 0; let none = 0;
    for (const court of Object.keys(COURTS)) for (const title of Object.values(TITLES)) for (const [d1, d2] of monthWindows(from, today)) {
      for (const r of await query(court, title, d1, d2)) {
        const cs = caseOf(r.title); if (!cs || cs.kind === 'J') continue;
        const t = textOf(await req(`${BASE}data.aspx?ty=JD&id=${encodeURIComponent(r.id)}`)); await sleep(300);
        const w = cs.no.replace(/^\d+/, '').replace(/\d+$/, ''); byW[w] = byW[w] || [0, 0]; byW[w][0] += 1; tot += 1;
        if (parseDoc(t).amt) continue;
        n += 1; byW[w][1] += 1;
        const z = t.replace(/[\s\u3000]+/g, '');
        const flags = ['移送', '調解', '補正', '裁判費', '訴訟標的', '合併', '駁回', '撤回', '假扣押', '更正', '停止'].filter((k) => z.includes(k));
        const has = /新[臺台]幣/.test(z);
        if (!has) none += 1;
        const key = `${has ? '有幣' : '無幣'}｜${flags.join('+')}`; cnt[key] = (cnt[key] || 0) + 1;
        if (court === 'TYD' && cs.no === '115審訴4039') console.log(`那一件：${key}、${z.length} 字`);
        [...z.matchAll(/(.{10})新[臺台]幣(.{14})/g)].forEach((m) => { if (/公司|即|○/.test(m[0])) return; const k = `${m[1].replace(/.*[，。、：]/, '')}＄${m[2].replace(/[0-9０-９,，]+/g, '9').replace(/[一二三四五六七八九十百千萬億壹貳參肆伍陸柒捌玖拾佰仟零〇]+/g, '九')}`; shapes[k] = (shapes[k] || 0) + 1; });
      }
    }
    console.log(`裁定 ${tot} 份、沒金額 ${n} 份、其中全文沒有「新臺幣」${none} 份`);
    console.log(`各字別 [份數, 沒金額]：${JSON.stringify(byW)}`);
    console.log(Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k}:${v}`).join('  '));
    console.log(Object.entries(shapes).filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k}:${v}`).join('\n'));
    return;
  }
  let old = { cases: [] };
  try { old = JSON.parse(await fs.readFile(path.join(OUT, 'index.json'), 'utf8')); } catch (e) { /* 第一次 */ }
  if (old.parties !== PARTIES) old = { cases: [] };   // 當事人的留法改過（版本 563 多留公家機關）：整份重抓
  const had = new Set(old.titles || ((old.cases || []).length ? ['E'] : []));
  const fullFrom = new Date(Date.parse(`${today}T00:00:00Z`) - FULL_DAYS * 86400e3).toISOString().slice(0, 10);
  const seen = new Set((old.cases || []).map(keyOf));
  const fresh = []; let listed = 0; let fetched = 0; let failed = 0;
  for (const [type, title] of Object.entries(TITLES)) {
    const start = had.has(type) ? from : fullFrom;   // 新加的案由：補一整年
    for (const court of Object.keys(COURTS)) {
      for (const [d1, d2] of monthWindows(start, today)) {
        const rows = await query(court, title, d1, d2);
        listed += rows.length;
        for (const r of rows) {
          const cs = caseOf(r.title);
          if (!cs || seen.has(`${court}|${cs.no}|${r.date}`)) continue;
          seen.add(`${court}|${cs.no}|${r.date}`);
          try {
            const d = parseDoc(textOf(await req(`${BASE}data.aspx?ty=JD&id=${encodeURIComponent(r.id)}`)));
            fetched += 1;
            fresh.push([court, r.date, cs.no, cs.kind, d.p.length || d.q.length ? d.amt : 0, d.p, d.q, type]);   // 沒有當事人的留空殼，下次不重抓
          } catch (e) { failed += 1; }
          await sleep(350);
        }
        await sleep(400);
      }
    }
  }
  const cases = mergeCases(old.cases, fresh, today);
  let listedNames = null;
  try {
    const csv = await fs.readFile(path.resolve('leads/listed/companies.csv'), 'utf8');
    listedNames = new Set(csv.split(/\r?\n/).slice(1).map((l) => companyOf(l.split(',')[2])).filter(Boolean));
  } catch (e) { /* 沒有上市櫃名單就只標公家 */ }
  const big = bigMap(cases, listedNames);
  const names = (i) => new Set(cases.flatMap((c) => c[i])).size;
  const byType = {}; cases.forEach((c) => { const t = c[7] || 'E'; byType[t] = (byType[t] || 0) + 1; });
  const index = { generatedAt: new Date().toISOString(), parties: PARTIES, titles: Object.keys(TITLES), courts: COURTS, from: cases.length ? cases[cases.length - 1][1] : from, to: cases.length ? cases[0][1] : today,
    counts: { docs: cases.length, plaintiffs: names(5), defendants: names(6), byType, big: Object.keys(big).length }, big, cases };
  console.log(`法院訴訟：清單 ${listed} 筆、新抓全文 ${fetched}、失敗 ${failed}；合計 ${cases.length} 份（${Object.entries(byType).map(([k, v]) => `${TITLES[k]} ${v}`).join('、')}；原告 ${index.counts.plaintiffs}、被告 ${index.counts.defendants}、公家或上市櫃 ${index.counts.big}），最新 ${index.to}`);
  if (failed > Math.max(5, fetched / 5)) throw new Error('失敗太多，不寫檔');
  if (!fresh.length && old.big && (old.cases || []).length === cases.length && JSON.stringify(old.big) === JSON.stringify(big)) { console.log('沒有新的，不寫檔'); return; }
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(path.join(OUT, 'index.json'), `${JSON.stringify(index)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(`失敗：${e.message}`); process.exit(1); });

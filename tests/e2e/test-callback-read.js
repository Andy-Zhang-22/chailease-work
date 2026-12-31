// 紀錄寫了幾點再打，自動設成回撥提醒（版本 762；使用者 2026/12/31 打「…轉語音，今天下午一點在撥打」：「系統沒有判讀到自動回撥的設定」）
// 打字的當下內容框底下寫會設幾點；存了寫進回撥提醒（remindAt）、排在今天要打有時間的那一段；過了的順延到下個上班日；
// 自己固定在之後的日期不動只設提醒；不該讀的不讀；存完「這則我讀到」按不對拿掉；手機寬度一樣看得到提示
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9937);
const TODAY='2026-10-07';   // 週三 10:50
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'4000000'+id,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'王',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'2026-09-01',addedDate:'2026-09-01'});
const NAMES=['','下午一點','明天十點','過了九點','固定日期','半小時後','讀錯拿掉','不該讀的','約了拜訪','順訪名片','錨點貿易'];
const SEED=NAMES.slice(1).map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const boot=async(vp,mobile)=>{
  const ctx=await br.newContext({viewport:vp,isMobile:!!mobile,hasTouch:!!mobile});
  await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:50:00').getTime();
    class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
  const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
  await pg.goto('http://localhost:9937/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async({r,today})=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('main-cap-rev','550');
    const now=Date.now();
    for (const id of ['1','2','3','5','6','7','8']) await window.Store.setState({recordId:id,nextDate:today,outcome:'contacted',lastDate:'2026-09-01',updatedAt:now});
    await window.Store.setState({recordId:'4',nextDate:'2026-10-20',pinDate:true,outcome:'contacted',lastDate:'2026-09-01',updatedAt:now});
    // 下週一（10/12）10:30 已經約了「錨點貿易」
    await window.Store.setState({recordId:'10',nextDate:'2026-10-12',pinDate:true,outcome:'contacted',lastDate:'2026-10-05',updatedAt:now});
    await window.Store.addLog({recordId:'10',date:'2026-10-05',text:'約下週一過去',outcome:'contacted',createdAt:Date.parse('2026-10-05T10:00:00'),meeting:true,meetingDate:'2026-10-12',meetingArrive:'10:30',meetingDepart:'10:00',next:'2026-10-12'}); },{r:SEED,today:TODAY});
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
  return {pg,errs,ctx};
 };
 const {pg,errs}=await boot({width:1920,height:1006});
 const open=async(p,name)=>{ await p.evaluate(()=>{ document.querySelectorAll('.drawer:not([hidden]) .drawer-close').forEach((b)=>b.click()); const c=document.querySelector('#readCard .read-close'); if(c) c.click(); }); await p.waitForTimeout(200); await p.evaluate(()=>window.switchTab('all')); await p.waitForTimeout(200); await p.locator(`#cards .card:has-text("${name}") .card-name`).click(); await p.waitForSelector('#drawerBody h2'); await p.waitForTimeout(300); return p.locator('#drawerBody .logform').first(); };
 const stateOf=(id)=>pg.evaluate(async(i)=>{ const x=(await window.Store.allStates()).find(s=>s.recordId===i); return {next:x.nextDate||'',pin:!!x.pinDate,at:x.remindAt||0,note:x.remindNote||''}; },id);
 const ts=(s)=>new Date(s).getTime();
 const saveBtn='button:has-text("儲存紀錄")';

 // 1. 使用者打的那一句（「再」打成「在」）：打字當下就寫會設 13:00；不再出要自己按的那顆；存了＝13:00 的回撥提醒
 let f=await open(pg,'下午一點');
 await f.locator('textarea').fill('剛撥打，轉語音，今天下午一點在撥打'); await pg.waitForTimeout(300);
 const note=f.locator('.live-cb');
 chk(await note.isVisible() && /「今天下午一點在撥打」/.test(await note.innerText()) && /13:00 回撥提醒/.test(await note.innerText()), `打字當下寫出會設幾點：${await note.innerText()}`);
 chk(await f.evaluate((x)=>{ const b=(q)=>x.querySelector(q).getBoundingClientRect(); return b('.live-cb').top-b('textarea').bottom; })<70, '提示緊接在內容框底下');
 chk(await f.evaluate((x)=>x.querySelector('.when-chip').hidden), '不再出「📅 聽到…→ 帶進下次聯絡」那顆要自己按的');
 chk(await f.locator('input[type=date]').inputValue()===TODAY, '下次聯絡還是今天');
 await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 let s=await stateOf('1');
 chk(s.at===ts('2026-10-07T13:00:00') && s.next===TODAY && /今天下午一點在撥打/.test(s.note), `存成今天 13:00 的回撥提醒：${JSON.stringify(s)}`);
 const card=pg.locator('#readCard');
 chk(await card.isVisible() && /回撥/.test(await card.innerText()) && /13:00 提醒你打/.test(await card.innerText()), `存完「這則我讀到」列出回撥時間：${(await card.innerText()).replace(/\n/g,' ')}`);
 const order=await pg.evaluate(()=>window.todayOrder());
 chk(order[0] && order[0].id==='1' && order[0].kind==='timed', `排在今天要打有時間的那一段：${JSON.stringify(order.slice(0,2))}`);
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200);
 chk(/13:00 回撥/.test(await pg.locator('#cards .card:has-text("下午一點")').innerText()), '名單卡片上有「⏰ 13:00 回撥」');

 // 2. 明天早上十點再打：提醒設在明天 10:00，下次聯絡跟著改成明天（打字當下就看得到）
 f=await open(pg,'明天十點');
 await f.locator('textarea').fill('總機說老闆不在，明天早上十點再打'); await pg.waitForTimeout(300);
 chk(await f.locator('input[type=date]').inputValue()==='2026-10-08', `下次聯絡打字時就帶明天：${await f.locator('input[type=date]').inputValue()}`);
 await f.locator('textarea').fill('總機說老闆不在'); await pg.waitForTimeout(300);
 chk(await f.locator('input[type=date]').inputValue()===TODAY && !(await f.locator('.live-cb').isVisible()), '那句刪掉 → 日期退回原本的、提示收掉');
 await f.locator('textarea').fill('總機說老闆不在，明天早上十點再打'); await pg.waitForTimeout(300);
 await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 s=await stateOf('2');
 chk(s.at===ts('2026-10-08T10:00:00') && s.next==='2026-10-08', `存成明天 10:00：${JSON.stringify(s)}`);

 // 3. 今天九點已經過了（現在 10:50）→ 順延到下個上班日的 9 點，提示寫出來
 f=await open(pg,'過了九點');
 await f.locator('textarea').fill('9點再打'); await pg.waitForTimeout(300);
 const t3=await f.locator('.live-cb').innerText();
 chk(/已經過了/.test(t3) && /10\/8/.test(t3), `過了的寫出順延到哪天：${t3}`);
 await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 s=await stateOf('3');
 chk(s.at===ts('2026-10-08T09:00:00') && s.next==='2026-10-08', `存成明天 09:00：${JSON.stringify(s)}`);

 // 4. 自己固定在之後的日期：日期不動，只設提醒
 f=await open(pg,'固定日期');
 await f.locator('textarea').fill('下午3點半再撥'); await pg.waitForTimeout(300);
 chk(await f.locator('input[type=date]').inputValue()==='2026-10-20', '自己固定的日期打字時不動');
 await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 s=await stateOf('4');
 chk(s.at===ts('2026-10-07T15:30:00') && s.next==='2026-10-20' && s.pin, `固定的日期沒動、提醒有設：${JSON.stringify(s)}`);

 // 5. 半小時後再打：現在 10:50 → 11:20
 f=await open(pg,'半小時後');
 await f.locator('textarea').fill('在開會，半小時後在打'); await pg.waitForTimeout(300);
 chk(/11:20 回撥提醒/.test(await f.locator('.live-cb').innerText()), `半小時後＝11:20：${await f.locator('.live-cb').innerText()}`);
 await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 s=await stateOf('5');
 chk(s.at===ts('2026-10-07T11:20:00'), `存成 11:20：${JSON.stringify(s)}`);

 // 6. 讀錯：存完按「不對」→ 提醒拿掉
 f=await open(pg,'讀錯拿掉');
 await f.locator('textarea').fill('老闆兩點才會在'); await pg.waitForTimeout(300);
 await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 s=await stateOf('6');
 chk(s.at===ts('2026-10-07T14:00:00'), `老闆兩點才會在 → 14:00：${JSON.stringify(s)}`);
 await card.locator('.read-callback .read-no').click(); await pg.waitForTimeout(500);
 s=await stateOf('6');
 chk(!s.at, `按「不對」→ 提醒拿掉：${JSON.stringify(s)}`);

 // 7. 不該讀的：沒有提示、存了也沒有提醒
 f=await open(pg,'不該讀的');
 for (const t of ['利率便宜一點再打給我','晚一點再打','不用再打，下午一點要開會','早上十點打過沒接','明年6月再連絡']) {
  await f.locator('textarea').fill(t); await pg.waitForTimeout(200);
  chk(!(await f.locator('.live-cb').isVisible()), `「${t}」不當成幾點回撥`);
 }
 await f.locator('textarea').fill('晚一點再打'); await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 s=await stateOf('7');
 chk(!s.at, `沒寫鐘點的存了沒有提醒：${JSON.stringify(s)}`);

 // 8. 勾了約到拜訪：鐘點是拜訪的時間，不設回撥提醒
 f=await open(pg,'約了拜訪');
 await f.locator('textarea').fill('明天下午兩點再打給他確認'); await pg.waitForTimeout(300);
 chk(await f.locator('.live-cb').isVisible(), '沒勾拜訪時有提示');
 await f.locator('label:has-text("約到拜訪") input').check(); await pg.waitForTimeout(300);
 chk(!(await f.locator('.live-cb').isVisible()), '勾了約到拜訪 → 提示收掉（鐘點算拜訪的）');

 // 10. 版本 762 同一批：「下周一上午去（那天約好的那家）拜訪前順訪留名片」→ 照那一場的時間往前排，出發、抵達自己帶
 const mins=(hm)=>{ const [h,mi]=hm.split(':').map(Number); return h*60+mi; };
 const times=()=>f.evaluate((x)=>({date:x.querySelector('input[type=date]').value,dep:x.querySelector('.meet-depart').value,arr:x.querySelector('.meet-arrive').value,ride:x.querySelector('.meet-ride').hidden?'':x.querySelector('.meet-ride').textContent}));
 f=await open(pg,'順訪名片');
 await f.locator('textarea').fill('下周一上午去錨點拜訪前順訪留名片一下吧'); await pg.waitForTimeout(300);
 await f.locator('label:has-text("留名片") input').check(); await pg.waitForTimeout(500);
 let tm=await times();
 chk(tm.date==='2026-10-12' && tm.arr && mins(tm.arr)<=mins('10:30')-25 && mins(tm.arr)>=mins('08:30'), `抵達排在 10:30 那場前面：${JSON.stringify(tm)}`);
 chk(tm.dep && mins(tm.dep)<mins(tm.arr), `出發也跟著帶好：${tm.dep} → ${tm.arr}`);
 chk(/排在 10:30「錨點貿易」前面/.test(tm.ride) && /留 15 分/.test(tm.ride), `底下寫照哪一場、怎麼算：${tm.ride}`);
 const before=tm.arr;
 await f.locator('textarea').fill('下周一去錨點拜訪後順訪留名片'); await pg.waitForTimeout(500);
 tm=await times();
 chk(mins(tm.arr)>=mins('11:30') && /接在 10:30「錨點貿易」後面/.test(tm.ride), `寫拜訪後 → 排在那場談完之後：${JSON.stringify(tm)}`);
 await f.locator('textarea').fill('下周一順路過去留名片'); await pg.waitForTimeout(500);
 tm=await times();
 chk(tm.arr===before, `沒寫公司名但寫順路、那天只有一場 → 一樣排在前面：${JSON.stringify(tm)}`);
 await f.locator('textarea').fill('下周二上午過去留名片'); await pg.waitForTimeout(500);
 tm=await times();
 chk(tm.date==='2026-10-13' && tm.arr==='10:00' && /只寫了上午/.test(tm.ride), `那天沒有別場、只寫上午 → 先帶 10:00 並講明：${JSON.stringify(tm)}`);
 await f.locator('textarea').fill('下周二過去留名片'); await pg.waitForTimeout(500);
 tm=await times();
 chk(!tm.arr && !tm.dep && !tm.ride, `什麼時間都沒寫 → 不亂帶：${JSON.stringify(tm)}`);
 await f.locator('.meet-arrive').fill('15:00'); await f.locator('.meet-arrive').dispatchEvent('change'); await pg.waitForTimeout(300);
 await f.locator('textarea').fill('下周一上午去錨點拜訪前順訪留名片'); await pg.waitForTimeout(500);
 tm=await times();
 chk(tm.arr==='15:00', `自己填過抵達時間的不動：${JSON.stringify(tm)}`);
 await f.locator('.meet-arrive').fill(''); await f.locator('.meet-arrive').dispatchEvent('change'); await pg.waitForTimeout(400);
 await f.locator('textarea').fill('下周一上午去錨點拜訪前順訪留名片一下'); await pg.waitForTimeout(500);
 tm=await times();
 await f.locator(saveBtn).click(); await pg.waitForTimeout(900);
 const lg=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).filter(x=>x.recordId==='9').pop(); return {d:l.meetingDate,a:l.meetingArrive,dep:l.meetingDepart,card:l.errandType}; });
 chk(lg.d==='2026-10-12' && lg.a===before && lg.dep && lg.card==='card', `存進去的行程帶著出發、抵達：${JSON.stringify(lg)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 // 9. 手機寬度：提示一樣在內容框底下、沒有被切掉
 const m=await boot({width:390,height:844},true);
 f=await open(m.pg,'下午一點');
 await f.locator('textarea').fill('轉語音，今天下午一點在撥打'); await m.pg.waitForTimeout(300);
 const box=await f.locator('.live-cb').boundingBox();
 chk(await f.locator('.live-cb').isVisible() && box && box.x>=0 && box.x+box.width<=390, `手機看得到提示、沒超出畫面：${JSON.stringify(box)}`);
 chk(m.errs.length===0, `手機沒有 JS 錯誤：${m.errs.join(' | ')}`);

 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

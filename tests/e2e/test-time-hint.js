// 紀錄裡講到的時間點自動變成回撥日（版本 693）：存紀錄時照字讀「11月要買設備」「明年再聯絡」排回撥日並固定、記下原話；
// 自己選的日期、自己固定的日期不動；存完下方出「這則我讀到」可以按不對還原；以前的紀錄整批帶一次；到那天排在今天要打前面；「最近自動讀到的」那一頁
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9994);
const TODAY='2026-10-05';   // 週一
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:`2000000${id}`,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'王',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'2026-09-01',addedDate:'2026-09-01'});
const RECS=[mk('1','晴川精密有限公司'),mk('2','海風貿易有限公司'),mk('3','山嵐工程有限公司'),mk('4','讀錯還原有限公司'),mk('5','以前紀錄有限公司'),mk('6','以前固定有限公司'),mk('7','今天到期有限公司'),mk('8','之後談過有限公司'),mk('9','即時帶入有限公司'),mk('10','即時固定有限公司')];
const FIT={v:1,ratio:0.1,heads:{ok:'可以做',cond:'有條件',no:'不能做'},rules:[],read:{slots:[{key:'ask',cap:'要',kind:'amount',re:'想借|要借'}]}};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1200,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9994/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({r,fit,today})=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('main-cap-rev','550');
   localStorage.setItem('fit-rules',JSON.stringify(fit));
   const st=(o)=>window.Store.setState({updatedAt:Date.now(),outcome:'contacted',lastDate:'2026-09-01',...o});
   await st({recordId:'2',nextDate:'2026-10-20',pinDate:true});   // 自己固定的
   await st({recordId:'5',nextDate:'2026-10-07',lastDate:'2026-09-20'});   // 系統排的
   await st({recordId:'6',nextDate:'2026-10-21',pinDate:true,lastDate:'2026-09-20'});
   await st({recordId:'7',nextDate:today,pinDate:true,lastDate:'2026-09-10',timeHint:{due:today,say:'10月初再打看看',from:'2026-09-10',kind:'contact',prev:{next:'2026-09-17',pin:false}}});
   await st({recordId:'8',nextDate:'2026-10-08',lastDate:'2026-09-28'});
   await st({recordId:'9',nextDate:'2026-11-10'});   // 系統排的
   await st({recordId:'10',nextDate:'2026-10-22',pinDate:true});   // 自己固定的
   const lg=(recordId,date,text,n)=>window.Store.addLog({recordId,date,text,outcome:'contacted',createdAt:Date.parse(date+'T10:00:00')+n});
   await lg('5','2026-09-20','老闆說2月在聯絡吧',1);
   await lg('6','2026-09-20','明年再聯絡',2);
   await lg('8','2026-09-15','過半年再連絡',3);
   await lg('8','2026-09-28','老闆說可以約時間',4);   // 之後又談過：舊的時間點不算
 },{r:RECS,fit:FIT,today:TODAY});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600); await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 const stateOf=(id)=>pg.evaluate(async(i)=>{ const x=(await window.Store.allStates()).find(s=>s.recordId===i); return {next:x.nextDate||'',pin:!!x.pinDate,hint:x.timeHint||null,skip:x.readSkip||null}; },id);
 const wd=(iso)=>pg.evaluate((d)=>window.Holidays.nextWorkday(d).iso,iso);
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300); return pg.locator('#drawerBody .logform').first(); };
 const close=async()=>{ await pg.evaluate(()=>{ document.querySelectorAll('.drawer:not([hidden]) .drawer-close').forEach((b)=>b.click()); }); await pg.waitForTimeout(300); };
 const card=pg.locator('#readCard');

 // 1. 「11月要買設備」：用錢的事提前三週（10/11 是週日 → 換到上班日），固定、記原話；下方出「這則我讀到」
 let f=await open('晴川');
 await f.locator('textarea').fill('老闆說11月要買設備，想借500萬'); await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 const want1=await wd('2026-10-11');
 let s=await stateOf('1');
 chk(s.next===want1 && s.pin, `11月要買設備 → 提前三週排 ${want1} 並固定：${JSON.stringify(s)}`);
 chk(s.hint && s.hint.say==='老闆說11月要買設備' && s.hint.from===TODAY && s.hint.kind==='money', `記下原話：${JSON.stringify(s.hint)}`);
 chk(await card.isVisible(), '存完下方出現「這則我讀到」');
 const t1=await card.innerText();
 chk(/這則我讀到/.test(t1) && /晴川精密/.test(t1) && /「老闆說11月要買設備」/.test(t1) && /回撥/.test(t1), `卡上有公司、原話、回撥日：${t1.replace(/\n/g,' ')}`);
 chk(/要 5,000 仟/.test(t1), '同一則讀到的金額也列出來（5,000 仟）');
 // 金額按「不對」：那一格不再帶
 await card.locator('.read-row:has-text("5,000 仟") .read-no').click(); await pg.waitForTimeout(400);
 s=await stateOf('1');
 chk(s.skip && /5000$/.test(s.skip.ask||''), `金額按不對 → 記下不再帶：${JSON.stringify(s.skip)}`);
 // 改日期：選了就照自己的（固定、原話收掉）
 await card.locator('.read-date').fill('2026-10-19'); await card.locator('.read-date').dispatchEvent('change'); await pg.waitForTimeout(400);
 s=await stateOf('1');
 chk(s.next==='2026-10-19' && s.pin && !s.hint, `卡上改日期 → 照自己的：${JSON.stringify(s)}`);
 await card.locator('.read-close').click(); await close();

 // 2. 自己固定了日期的不動；卡上寫原因，按「排」才照讀到的排
 f=await open('海風');
 await f.locator('textarea').fill('老闆說明年再聯絡'); await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 s=await stateOf('2');
 chk(s.next==='2026-10-20' && s.pin && !s.hint, `自己固定的日期沒被改：${JSON.stringify(s)}`);
 const t2=await card.innerText();
 chk(/你固定了日期，沒動/.test(t2), `卡上寫為什麼沒動：${t2.replace(/\n/g,' ')}`);
 await card.locator('.read-go').click(); await pg.waitForTimeout(400);
 s=await stateOf('2');
 chk(/^2027-01-/.test(s.next) && s.pin && s.hint && s.hint.prev.next==='2026-10-20', `按了才排到明年一月：${JSON.stringify(s)}`);
 await card.locator('.read-close').click(); await close();

 // 3. 自己在日期欄選了日期：照自己的，不出時間點那一列
 f=await open('山嵐');
 await f.locator('textarea').fill('過半年再連絡'); await f.locator('input[type=date]').fill('2026-10-14'); await f.locator('input[type=date]').dispatchEvent('change');
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 s=await stateOf('3');
 chk(s.next==='2026-10-14' && !s.hint, `自己選的日期優先：${JSON.stringify(s)}`);
 chk(!(await card.isVisible()), '沒讀到要列的東西就不出卡');
 await close();

 // 4. 讀錯按「不對」：還原成原本的，同一句再存也不再讀
 f=await open('讀錯還原');
 await f.locator('textarea').fill('年後再說'); await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 s=await stateOf('4');
 chk(/^2027-02-/.test(s.next) && s.pin && s.hint, `年後再說 → 農曆年後：${JSON.stringify(s)}`);
 await card.locator('.read-when .read-no').click(); await pg.waitForTimeout(500);
 s=await stateOf('4');
 chk(!s.next && !s.pin && !s.hint && s.skip && s.skip.when===`${TODAY}|年後再說`, `按不對 → 還原：${JSON.stringify(s)}`);
 await card.locator('.read-close').click(); await close();
 f=await open('讀錯還原');
 await f.locator('textarea').fill('年後再說'); await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 s=await stateOf('4');
 chk(!s.hint && !/^2027-02-/.test(s.next), `同一句不再讀：${JSON.stringify(s)}`);
 await close();

 // 5. 以前的紀錄整批帶一次：系統排的改到客戶講的那天；自己固定的、之後又談過的不動；只跑一次
 const n=await pg.evaluate(()=>window.timeHintRev693()); await pg.waitForTimeout(500);
 s=await stateOf('5');
 chk(n===1 && s.next==='2027-02-01' && s.pin && s.hint && s.hint.say==='老闆說2月在聯絡吧' && s.hint.from==='2026-09-20' && s.hint.prev.next==='2026-10-07', `以前的紀錄帶了 ${n} 家：${JSON.stringify(s)}`);
 s=await stateOf('6'); chk(s.next==='2026-10-21' && !s.hint, `自己固定的不帶：${JSON.stringify(s)}`);
 s=await stateOf('8'); chk(s.next==='2026-10-08' && !s.hint, `之後又談過的不帶：${JSON.stringify(s)}`);
 chk((await pg.evaluate(()=>window.timeHintRev693()))===0, '只跑一次');

 // 6. 到那天：排在今天要打前面、列上引用原話；詳細頁最上面也有；「最近自動讀到的」列得到、可以還原
 await pg.click('.tab[data-tab="today"]').catch(()=>{}); await pg.waitForTimeout(300);
 const order=await pg.evaluate(()=>window.todayOrder());
 chk(order.length && order[0].id==='7' && order[0].tier===0, `時間點到了排最前：${JSON.stringify(order.slice(0,3))}`);
 const meta=await pg.locator('#remindBar .remind-row:has-text("今天到期") .remind-meta').innerText();
 chk(/9\/10 你寫的「10月初再打看看」/.test(meta), `今天要打那一列引用原話：${meta}`);
 await pg.locator('#remindBar .remind-row:has-text("今天到期") .remind-open').click(); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300);
 const th=await pg.locator('#drawerBody .time-hint').innerText();
 chk(/9\/10 你寫的：「10月初再打看看」/.test(th.replace(/\s+/g,' ')), `詳細頁最上面引用原話：${th.replace(/\n/g,' ')}`);
 await close();
 await pg.evaluate(()=>window.openReads()); await pg.waitForTimeout(300);
 const page=await pg.locator('#editorBody').innerText();
 chk(/照時間點排的回撥日（3）/.test(page) && /以前紀錄/.test(page) && /老闆說2月在聯絡吧/.test(page) && /原本 10\/7/.test(page.replace(/\s+/g,' ')), `最近自動讀到的列出排好的：${page.slice(0,200).replace(/\n/g,' ')}`);
 chk(/讀到時間點、日期沒動的（2）/.test(page) && /晴川精密/.test(page) && /以前固定/.test(page) && /你固定了日期/.test(page), '讀到但沒動的也列出來、寫原因');
 await pg.locator('#editorBody .reads-row:has-text("今天到期") .read-no').click(); await pg.waitForTimeout(500);
 s=await stateOf('7');
 chk(s.next==='2026-09-17' && !s.pin && !s.hint, `那一頁按「不對，還原」→ 改回原本的日期：${JSON.stringify(s)}`);

 // 7. 版本 695：打字的當下就帶進下次聯絡（「5月在聯絡」＝再聯絡的同音字）；句子刪掉退回原本的；自己選過日期的不動；存了照舊記原話
 await close();
 f=await open('即時帶入');
 const di=f.locator('input[type=date]'), note=f.locator('.live-hint'), ta=f.locator('textarea');
 const want7=await wd('2027-05-01');
 await ta.fill('5月在聯絡'); await pg.waitForTimeout(200);
 chk(await di.inputValue()===want7, `打「5月在聯絡」還沒存，下次聯絡就帶 ${want7}：${await di.inputValue()}`);
 chk(await note.isVisible() && /「5月在聯絡」/.test(await note.innerText()), `底下一行寫照哪一句帶的：${await note.innerText()}`);
 chk(await f.locator('label:has-text("固定這天") input').isChecked(), '帶進來的日期自動勾固定');
 await ta.fill(''); await pg.waitForTimeout(200);
 chk(await di.inputValue()==='2026-11-10' && !(await note.isVisible()), `句子刪掉 → 退回原本的日期：${await di.inputValue()}`);
 await di.fill('2026-10-30'); await di.dispatchEvent('change'); await ta.fill('5月在聯絡'); await pg.waitForTimeout(200);
 chk(await di.inputValue()==='2026-10-30' && /讀到「5月在聯絡」/.test(await note.innerText()) && /沒動/.test(await note.innerText()), `自己先選了日期 → 打字不動它，但寫出讀到什麼（版本 735）：${await di.inputValue()} ${await note.innerText()}`);
 chk(await f.evaluate((x)=>{ const b=(q)=>x.querySelector(q).getBoundingClientRect(); return b('.live-hint').top-b('textarea').bottom; })<30, '說明緊接在內容框底下（以前在日期欄下面，畫面矮就看不到）');
 await ta.fill(''); await di.fill('2026-11-10'); await di.dispatchEvent('change');
 await ta.fill('老闆說五月後再看'); await pg.waitForTimeout(200);
 const want7b=await wd('2027-06-01');
 chk(await di.inputValue()===want7b, `國字「五月後再看」→ 六月初 ${want7b}：${await di.inputValue()}`);
 await ta.fill('5月在聯絡'); await pg.waitForTimeout(200);
 chk(await di.inputValue()===want7, `句子改了日期跟著改：${await di.inputValue()}`);
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 s=await stateOf('9');
 chk(s.next===want7 && s.pin && s.hint && s.hint.say==='5月在聯絡' && s.hint.prev.next==='2026-11-10', `存了照舊記原話與原本的日期：${JSON.stringify(s)}`);
 chk(await card.isVisible() && /「5月在聯絡」/.test(await card.innerText()), '存完一樣出「這則我讀到」');
 await card.locator('.read-close').click(); await close();
 // 自己固定了日期的：不帶，底下寫讀到什麼、為什麼沒動
 f=await open('即時固定');
 await f.locator('textarea').fill('明年再聯絡'); await pg.waitForTimeout(200);
 chk(await f.locator('input[type=date]').inputValue()==='2026-10-22', '自己固定的日期打字時不動');
 const t7=await f.locator('.live-hint').innerText();
 chk(/讀到「明年再聯絡」/.test(t7) && /你固定了日期，沒動/.test(t7), `底下寫為什麼沒動：${t7}`);
 await close();

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

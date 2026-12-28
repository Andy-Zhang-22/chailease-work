// 放鳥（版本 722）：行事曆的拜訪可以標「🐦 放鳥」——不算拜訪場數、漏斗算沒見到、另外算次數；可以改回來、下次聯絡與再約一次是順手的
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9722);
const TODAY='2026-10-07';   // 週三；這週 10/5～10/11
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'2000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=['今天拜訪','週一拜訪','上週一','上週二','上週三','明天拜訪'].map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T16:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); await pg.setViewportSize({width:1300,height:1000}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9722/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now(); const D=86400000;
   const at={ 1:'2026-10-07', 2:'2026-10-05', 3:'2026-09-28', 4:'2026-09-29', 5:'2026-09-30', 6:'2026-10-08' };
   for (const [id,d] of Object.entries(at)) {
     await window.Store.addLog({recordId:id,date:'2026-09-25',text:'約好過去',outcome:'contacted',who:'boss',meeting:true,meetingDate:d,meetingArrive:'14:00',createdAt:now-12*D+Number(id)});
     await window.Store.setState({recordId:id,nextDate:d,outcome:'contacted',updatedAt:now}); } },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const prog=()=>pg.evaluate(()=>window.visitProgress());
 const went=()=>pg.evaluate(()=>{ const f=window.visitFunnel(); const s=f.stages[3]; return { n:s.n, pass:s.pass, stood:f.stood, meet:f.stages[2].pass }; });
 const logOf=(id)=>pg.evaluate(async(i)=>{ const l=(await window.Store.allLogs()).filter(x=>x.recordId===i&&x.meeting); return l.map(x=>({ d:x.meetingDate, no:!!x.noShow, e:!!x.errand })); },id);
 let p=await prog(); let f=await went();
 chk(p.week===3 && p.weekDone===1 && p.month===3 && p.stoodMonth===0, `一開始本週 3 場：${JSON.stringify(p)}`);
 chk(f.n===4 && f.pass===4 && f.meet===6, `一開始漏斗 4 場都見到：${JSON.stringify(f)}`);
 // 明天的不能標放鳥
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(300);
 const opts=await pg.evaluate(()=>[...document.querySelectorAll('.cal-row .cal-errand option')].map(o=>o.value));
 chk(opts.join()==='visit,errand,card', `還沒到的那天沒有放鳥：${opts}`);
 // 今天這場標放鳥
 await pg.evaluate(()=>window.openCalendar('2026-10-07')); await pg.waitForTimeout(300);
 await pg.locator('.cal-row:has-text("今天拜訪") .cal-errand').selectOption('stood'); await pg.waitForTimeout(500);
 p=await prog(); f=await went(); let l=await logOf('1');
 chk(l[0].no && !l[0].e && p.week===2 && p.month===2 && p.stoodWeek===1 && p.stoodMonth===1, `放鳥不算拜訪、另外算一次：${JSON.stringify(l)} ${JSON.stringify(p)}`);
 chk(f.n===5 && f.pass===4 && f.stood===1 && f.meet===6, `漏斗當天就算沒見到，答應見面照算：${JSON.stringify(f)}`);
 const cal=await pg.evaluate(()=>({ head:document.querySelector('.cal-agenda h3').textContent, row:(document.querySelector('.cal-row.is-stood')||{}).textContent, stamp:(document.querySelector('.jr-card.is-stood .jr-stamp')||{}).textContent,
   ev:document.querySelector('.cal-day[data-date="2026-10-07"] .cal-ev').textContent, legend:document.querySelector('.cal-legend').textContent, move:document.querySelectorAll('.cal-row.is-stood .cal-move').length }));
 chk(/放鳥 1 家/.test(cal.head) && !/去過/.test(cal.head) && /放鳥/.test(cal.stamp) && /🐦/.test(cal.ev) && !/✓/.test(cal.ev) && /放鳥/.test(cal.legend) && cal.move===0, `行事曆標出放鳥、不寫去過：${JSON.stringify(cal)}`);
 const nt=await pg.evaluate(()=>window.nextTrip()); const tk=await pg.evaluate(()=>window.ticketList().map(t=>t.company));
 chk(nt && /明天/.test(nt.company) && tk.length===5 && !tk.some(t=>/今天/.test(t)), `下一個行程跳過它、不印票根：${JSON.stringify(nt)} ${tk}`);
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(400);
 const vg=(await pg.locator('#visitGoalBar').textContent()).replace(/\s+/g,' ');
 chk(/🐦 放鳥 本週 1・本月 1 次/.test(vg) && /其中放鳥 1 場/.test(vg) && /標了「🐦 放鳥」的，算沒見到/.test(vg), `本週拜訪那張有放鳥次數、漏斗說明跟著改：${vg}`);
 // 下次聯絡：不換掉這次放鳥
 await pg.evaluate(()=>window.openCalendar('2026-10-07')); await pg.waitForTimeout(300);
 await pg.locator('.cal-row.is-stood .stood-next').fill('2026-10-14'); await pg.locator('.cal-row.is-stood .stood-next').dispatchEvent('change'); await pg.waitForTimeout(500);
 const st=await pg.evaluate(async()=>{ const s=(await window.Store.allStates?.()||[]).find?.(x=>x.recordId==='1'); return s ? { n:s.nextDate, p:s.pinDate } : null; });
 p=await prog();
 chk((!st || (st.n==='2026-10-14' && st.p)) && p.week===2 && p.stoodWeek===1 && await pg.locator('.cal-row.is-stood .stood-next').inputValue()==='2026-10-14', `排了下次聯絡，放鳥還在：${JSON.stringify(st)} ${JSON.stringify(p)}`);
 // 再約一次：另外一則，這次照樣算放鳥、不當成改期
 await pg.click('.cal-row.is-stood .cal-again'); await pg.waitForTimeout(200);
 const dlg=await pg.evaluate(()=>({ c:document.querySelector('#editorBody .cal-chosen').textContent, k:[...document.querySelectorAll('#editorBody .cal-kind')].map(b=>b.dataset.trip) }));
 chk(/今天拜訪/.test(dlg.c) && dlg.k.join()==='visit,errand,card', `再約一次先選好公司、排的時候沒有放鳥：${JSON.stringify(dlg)}`);
 await pg.locator('#editorBody input[type="date"]').fill('2026-10-09'); await pg.click('#editorBody button.btn-primary'); await pg.waitForTimeout(700);
 l=await logOf('1'); p=await prog(); f=await went();
 chk(l.length===2 && l.filter(x=>x.no).length===1 && p.week===3 && p.stoodWeek===1 && f.n===5 && f.pass===4 && f.stood===1, `再約一場：拜訪 3、放鳥還是 1、漏斗照算：${JSON.stringify(l)} ${JSON.stringify(p)} ${JSON.stringify(f)}`);
 // 過去的（週一）標放鳥、重新整理還在、再改回拜訪
 await pg.evaluate(()=>window.openCalendar('2026-10-05')); await pg.waitForTimeout(300);
 await pg.locator('.cal-row:has-text("週一拜訪") .cal-errand').selectOption('stood'); await pg.waitForTimeout(500);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 p=await prog(); f=await went();
 chk(p.weekDone===0 && p.stoodWeek===2 && f.pass===3 && f.stood===2, `過去的也能標、重新整理還在：${JSON.stringify(p)} ${JSON.stringify(f)}`);
 const sum=await pg.evaluate(()=>window.buildSummary().visitsByMonth['2026-10']);
 chk(sum.visits===2 && sum.visitsDone===0 && sum.stood===2, `覆盤摘要分開算：${JSON.stringify(sum)}`);
 await pg.evaluate(()=>window.openCalendar('2026-10-05')); await pg.waitForTimeout(300);
 await pg.locator('.cal-row.is-stood .cal-errand').selectOption('visit'); await pg.waitForTimeout(500);
 p=await prog(); f=await went(); l=await logOf('2');
 chk(!l[0].no && p.weekDone===1 && p.stoodWeek===1 && f.pass===4 && f.stood===1, `改回拜訪就算回來：${JSON.stringify(p)} ${JSON.stringify(f)}`);
 // 記錄欄「這趟是？」也能按，按了不問介紹
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(300);
 await pg.locator('#cards .card:has-text("週一拜訪") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 await pg.locator('#drawerBody .trip-ask button[data-trip="stood"]').click(); await pg.waitForTimeout(500);
 const ask=await pg.evaluate(()=>({ ref:!document.querySelector('#drawerBody .ref-ask:not(.trip-ask)').hidden, on:document.querySelector('#drawerBody .trip-ask .is-on').textContent }));
 l=await logOf('2'); chk(l[0].no && !ask.ref && /放鳥/.test(ask.on), `記紀錄時也能標、不問介紹：${JSON.stringify(ask)}`);
 chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad ? `${bad} 項失敗` : '全部通過'); process.exit(bad?1:0);
})();

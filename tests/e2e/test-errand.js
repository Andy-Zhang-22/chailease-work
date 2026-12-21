// 庶務處理（版本 597）：行事曆、記錄欄都能排「📋 庶務處理」；照樣上行事曆、出發提醒、算車程，
// 不算拜訪場數（本週／本月、下一場拜訪、票根、覆盤約到拜訪），另外算庶務幾次（名單頁、覆盤摘要、日報）
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9960);
const TODAY='2026-10-07';   // 週三；這週 10/5～10/11
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'2000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const NAMES=['','明天拜訪','明天收件','週一蓋章','行事曆排庶務','記錄欄勾庶務'];
const SEED=NAMES.slice(1).map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9960/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now(); const D=86400000;
   await window.Store.addLog({recordId:'1',date:'2026-10-06',text:'約好過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-08',meetingArrive:'14:00',createdAt:now-D});
   await window.Store.addLog({recordId:'2',date:'2026-10-06',text:'去收對保文件',outcome:'',kind:'note',meeting:true,errand:true,meetingDate:'2026-10-08',meetingArrive:'10:00',createdAt:now-D});
   await window.Store.addLog({recordId:'3',date:'2026-10-02',text:'去蓋章',outcome:'',kind:'note',meeting:true,errand:true,meetingDate:'2026-10-05',createdAt:now-5*D});
   for (const [id,nextDate] of [['1','2026-10-08'],['2','2026-10-08'],['3','2026-11-05'],['4','2026-10-20'],['5','2026-10-20']])
     await window.Store.setState({recordId:id,nextDate,outcome:'contacted',updatedAt:now}); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 let p=await pg.evaluate(()=>window.visitProgress());
 chk(p.week===1 && p.weekDone===0 && p.month===1 && p.errandWeek===2 && p.errandMonth===2, `拜訪只算 1 場、庶務另算 2 次：${JSON.stringify(p)}`);
 const nv=await pg.evaluate(()=>window.nextVisit());
 chk(nv && /明天拜訪/.test(nv.company), `下一場拜訪不是庶務（庶務 10:00 比較早）：${JSON.stringify(nv)}`);
 // 版本 601：三格海報中間那格改成「下一個行程」，庶務也算、標 📋
 const nt=await pg.evaluate(()=>window.nextTrip());
 const hudB=await pg.evaluate(()=>{ const b=document.querySelector('.hud-b'); return b ? b.textContent : ''; });
 chk(nt && /明天收件/.test(nt.company) && nt.kind==='errand' && /下一個行程/.test(hudB) && /10:00/.test(hudB) && /📋/.test(hudB) && /庶務/.test(hudB), `下一個行程是 10:00 的庶務、標出種類：${JSON.stringify(nt)} ${hudB}`);
 const tickets=await pg.evaluate(()=>window.ticketList().map(t=>t.company));
 chk(tickets.length===1 && /明天拜訪/.test(tickets[0]), `票根只有拜訪：${JSON.stringify(tickets)}`);
 const vg=(await pg.locator('#visitGoalBar').textContent()).replace(/\s+/g,' ');
 chk(/本月 1 \/ 18 場/.test(vg) && /📋 庶務 本週 2・本月 2 次/.test(vg), `本週拜訪那張另外寫庶務次數：${vg}`);
 // 行事曆：明天兩家，庶務標 📋，標題分開講
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(400);
 const cal=await pg.evaluate(()=>({ head:document.querySelector('.cal-agenda h3').textContent, badge:[...document.querySelectorAll('.cal-row.is-errand .badge-errand')].map(e=>e.textContent),
   ev:[...document.querySelectorAll('.cal-day[data-date="2026-10-08"] .cal-ev')].map(e=>e.textContent), legend:document.querySelector('.cal-legend').textContent }));
 chk(/要跑 2 家（拜訪 1・庶務 1）/.test(cal.head) && cal.badge.length===1 && cal.ev.some(t=>/📋 10:00 明天收件/.test(t)) && cal.ev.some(t=>/🚗 14:00 明天拜訪/.test(t)) && /📋 庶務處理/.test(cal.legend), `行事曆分得出拜訪和庶務：${JSON.stringify(cal)}`);
 // 車程：14:00 那場的上一場是 10:00 的庶務（從那裡出發）
 const legTitle=await pg.evaluate(()=>{ const row=[...document.querySelectorAll('.cal-row')].find(r=>/明天拜訪/.test(r.textContent)); const b=row && row.querySelector('.badge-pin'); return b ? b.title : ''; });
 chk(/上一場（明天收件）/.test(legTitle), `庶務也算進車程的上一場：${legTitle}`);
 // 行事曆直接排庶務
 await pg.click('.cal-agenda .cal-add'); await pg.waitForTimeout(200);
 await pg.click('#editorBody .cal-kind[data-trip="errand"]');
 const dlg=await pg.evaluate(()=>({ h:document.querySelector('#editorBody h2').textContent, on:document.querySelector('#editorBody .cal-kind.is-on').textContent }));
 chk(/排庶務處理/.test(dlg.h) && /庶務/.test(dlg.on), `排的視窗可以選庶務處理：${JSON.stringify(dlg)}`);
 await pg.fill('#editorBody input[type="search"]','行事曆排庶務'); await pg.waitForTimeout(150); await pg.click('#editorBody .cal-pick-row');
 await pg.fill('#editorBody input[type="time"] >> nth=1','16:00');
 await pg.click('#editorBody button.btn-primary'); await pg.waitForTimeout(600);
 const added=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).find(x=>x.recordId==='4'); return l ? { errand:l.errand, kind:l.kind, meeting:l.meeting, d:l.meetingDate } : null; });
 p=await pg.evaluate(()=>window.visitProgress());
 chk(added && added.errand===true && added.kind==='note' && added.meeting===true && added.d==='2026-10-08' && p.week===1 && p.errandWeek===3, `行事曆排的庶務記成備註、不算拜訪：${JSON.stringify(added)} ${JSON.stringify(p)}`);
 // 改期時改成拜訪：就算進拜訪場數
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(300);
 await pg.locator('.cal-row:has-text("行事曆排庶務") .cal-move').click(); await pg.waitForTimeout(200);
 await pg.click('#editorBody .cal-kind[data-trip="visit"]'); await pg.click('#editorBody button.btn-primary'); await pg.waitForTimeout(600);
 p=await pg.evaluate(()=>window.visitProgress());
 chk(p.week===2 && p.errandWeek===2, `改期時改成拜訪就算一場：${JSON.stringify(p)}`);
 // 記錄欄勾庶務處理：跟約到拜訪二選一
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200);
 await pg.locator('#cards .card:has-text("記錄欄勾庶務") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 await pg.check('#drawerBody .meet-check'); await pg.check('#drawerBody .errand-check');
 const ex=await pg.evaluate(()=>({ meet:document.querySelector('#drawerBody .meet-check').checked, errand:document.querySelector('#drawerBody .errand-check').checked, times:!document.querySelector('#drawerBody .meet-times').hidden }));
 chk(!ex.meet && ex.errand && ex.times, `勾庶務就取消約到拜訪、出發抵達照樣出現：${JSON.stringify(ex)}`);
 await pg.fill('#drawerBody .logform textarea','明天去送資料'); await pg.fill('#drawerBody .logform input[type="date"]','2026-10-08');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(700);
 const saved=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).filter(x=>x.recordId==='5').pop(); return l ? { errand:l.errand, meeting:l.meeting, d:l.meetingDate } : null; });
 p=await pg.evaluate(()=>window.visitProgress());
 chk(saved && saved.errand===true && saved.meeting===true && saved.d==='2026-10-08' && p.week===2 && p.errandWeek===3, `記錄欄存成庶務、不算拜訪：${JSON.stringify(saved)} ${JSON.stringify(p)}`);
 // 覆盤摘要與通數統計分開算
 const sum=await pg.evaluate(()=>{ const s=window.buildSummary(); return { v:s.visitsByMonth['2026-10'], m:s.meetByMonth['2026-10'] }; });
 chk(sum.v && sum.v.visits===2 && sum.v.errands===3 && sum.v.visitsDone===0, `覆盤摘要：每月拜訪與庶務分開：${JSON.stringify(sum)}`);
 const cs=await pg.evaluate(async()=>window.callStats(await window.Store.allLogs()));
 chk(cs.meetings===2 && cs.errands===3, `紀錄統計：約到拜訪與排庶務分開：${JSON.stringify({m:cs.meetings,e:cs.errands})}`);
 // 版本 598：行事曆每一列都有一鍵切換（去過的也能補改）；版本 599 換成三選一的小下拉
 await pg.evaluate(()=>window.openCalendar('2026-10-05')); await pg.waitForTimeout(400);
 await pg.locator('.cal-row.is-done:has-text("週一蓋章") .cal-errand').selectOption('visit'); await pg.waitForTimeout(500);
 p=await pg.evaluate(()=>window.visitProgress());
 chk(p.week===3 && p.weekDone===1 && p.errandWeek===2, `去過的庶務改成「拜訪」就算一場：${JSON.stringify(p)}`);
 const selVal=await pg.locator('.cal-row.is-done:has-text("週一蓋章") .cal-errand').inputValue();
 await pg.locator('.cal-row.is-done:has-text("週一蓋章") .cal-errand').selectOption('errand'); await pg.waitForTimeout(500);
 p=await pg.evaluate(()=>window.visitProgress());
 chk(selVal==='visit' && p.week===2 && p.errandWeek===3, `再改回庶務：${selVal} ${JSON.stringify(p)}`);
 // 去過回來記紀錄：問「這趟是？」，按庶務就不問介紹、不算拜訪
 await pg.evaluate(()=>{ window.__now=new Date('2026-10-08T17:00:00').getTime(); });
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(300);
 await pg.locator('#cards .card:has-text("明天拜訪") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 const ask=await pg.evaluate(()=>({ trip:!document.querySelector('#drawerBody .trip-ask').hidden, on:(document.querySelector('#drawerBody .trip-ask .is-on')||{}).textContent, ref:!document.querySelector('#drawerBody .ref-ask:not(.trip-ask)').hidden }));
 chk(ask.trip && /拜訪/.test(ask.on) && ask.ref, `去過回來記紀錄時問這趟是什麼、預設拜訪、問介紹：${JSON.stringify(ask)}`);
 await pg.locator('#drawerBody .trip-ask button[data-trip="errand"]').click(); await pg.waitForTimeout(500);
 const ask2=await pg.evaluate(async()=>({ ref:!document.querySelector('#drawerBody .ref-ask:not(.trip-ask)').hidden, e:(await window.Store.allLogs()).find(l=>l.recordId==='1'&&l.meeting).errand, p:window.visitProgress() }));
 chk(!ask2.ref && ask2.e===true && ask2.p.week===1, `按了庶務馬上改、不問介紹、拜訪少一場：${JSON.stringify(ask2)}`);
 chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad ? `${bad} 項失敗` : '全部通過'); process.exit(bad?1:0);
})();

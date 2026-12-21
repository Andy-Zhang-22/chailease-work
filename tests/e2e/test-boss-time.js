// 老闆幾點會在＋留名片／收件（版本 599）
// 1) 記錄欄按「財務／總機」才出現「⏰ 老闆幾點會在？」；填了存起來＝那個時間的回撥提醒，下次聯絡日改成那天，時間到了在今天要打最上面
// 2) 「🪪 留名片／收件」跟庶務處理一樣不算拜訪場數，次數另外算；行事曆每一列的小下拉可以三選一
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9961);
const TODAY='2026-10-07';   // 週三
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const NAMES=['','財務擋下','總機擋下','早上的','留名片的','行事曆留名片'];
const SEED=NAMES.slice(1).map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9961/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now();
   for (const id of ['1','2','3','4','5']) await window.Store.setState({recordId:id,nextDate:'2026-10-07',outcome:'contacted',updatedAt:now}); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const open=async(name)=>{ await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; }); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };

 // 1) 老闆幾點會在
 await open('財務擋下');
 let hid=await pg.evaluate(()=>document.querySelector('#drawerBody .boss-ask').hidden);
 chk(hid, '還沒按誰接的：不出現老闆幾點會在');
 await pg.click('#drawerBody .who-ask button:has-text("老闆")');
 hid=await pg.evaluate(()=>document.querySelector('#drawerBody .boss-ask').hidden);
 chk(hid, '老闆接的：不出現');
 await pg.click('#drawerBody .who-ask button:has-text("財務")');
 hid=await pg.evaluate(()=>document.querySelector('#drawerBody .boss-ask').hidden);
 chk(!hid, '財務接的：出現老闆幾點會在');
 await pg.fill('#drawerBody .boss-time','15:30');
 const hint=await pg.locator('#drawerBody .boss-hint').textContent();
 chk(/15:30 跳到今天要打最上面/.test(hint), `提示寫出時間：${hint}`);
 await pg.fill('#drawerBody .logform textarea','財務說老闆下午開完會');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(700);
 let st=await pg.evaluate(async()=>{ const v=window.allViewsForTest ? null : null; const s=(await window.Store.allStates()).find(x=>x.recordId==='1'); const l=(await window.Store.allLogs()).filter(x=>x.recordId==='1').pop(); return { remindAt:s.remindAt, note:s.remindNote, next:s.nextDate, bossAt:l.bossAt, who:l.who }; });
 const want=new Date('2026-10-07T15:30:00').getTime();
 chk(st.remindAt===want && /老闆 15:30 會在（財務說）/.test(st.note) && st.next==='2026-10-07' && st.bossAt==='15:30' && st.who==='fin', `存成 15:30 的回撥提醒、紀錄記下 bossAt：${JSON.stringify(st)}`);

 // 總機：時間已經過了 → 下個上班日
 await open('總機擋下');
 await pg.click('#drawerBody .who-ask button:has-text("總機")');
 await pg.fill('#drawerBody .boss-time','09:00');
 const hint2=await pg.locator('#drawerBody .boss-hint').textContent();
 await pg.fill('#drawerBody .logform textarea','總機說老闆早上才在');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(700);
 st=await pg.evaluate(async()=>{ const s=(await window.Store.allStates()).find(x=>x.recordId==='2'); return { remindAt:s.remindAt, next:s.nextDate, note:s.remindNote }; });
 chk(/今天已經過了/.test(hint2) && st.remindAt===new Date('2026-10-08T09:00:00').getTime() && st.next==='2026-10-08' && /總機說/.test(st.note), `今天 9 點過了改明天 9 點：${hint2} ${JSON.stringify(st)}`);

 // 時間到了：跳到今天要打最上面
 let order=await pg.evaluate(()=>window.todayOrder());
 const pos1=order.findIndex(x=>x.id==='1');
 chk(pos1===0 && order[0].kind==='timed', `還沒到 15:30 也排在有時間的那一段最前：${JSON.stringify(order.slice(0,3))}`);
 await pg.evaluate(()=>{ window.__now=new Date('2026-10-07T15:31:00').getTime(); });
 await pg.evaluate(()=>window.render && window.render()); await pg.waitForTimeout(300);
 order=await pg.evaluate(()=>window.todayOrder());
 const title=await pg.evaluate(()=>{ const t=document.querySelector('#remindBar .remind-title'); return t ? t.textContent : ''; });
 const row0=await pg.evaluate(()=>{ const r=document.querySelector('#remindBar .remind-row'); return r ? r.textContent : ''; });
 chk(order[0].id==='1' && /財務擋下/.test(row0) && /老闆 15:30 會在/.test(row0), `15:31 這家在最上面、寫老闆幾點在：${title} | ${row0.slice(0,80)}`);
 await pg.evaluate(()=>{ window.__now=new Date('2026-10-07T10:00:00').getTime(); });

 // 2) 留名片／收件：記錄欄
 await open('留名片的');
 await pg.check('#drawerBody .errand-check'); await pg.check('#drawerBody .card-check');
 const ex=await pg.evaluate(()=>({ e:document.querySelector('#drawerBody .errand-check').checked, c:document.querySelector('#drawerBody .card-check').checked, m:document.querySelector('#drawerBody .meet-check').checked }));
 chk(!ex.e && ex.c && !ex.m, `三個勾只能勾一個：${JSON.stringify(ex)}`);
 await pg.fill('#drawerBody .logform textarea','明天過去留名片'); await pg.fill('#drawerBody .logform input[type="date"]','2026-10-08');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(700);
 const saved=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).filter(x=>x.recordId==='4').pop(); return { errand:l.errand, type:l.errandType, meeting:l.meeting }; });
 let p=await pg.evaluate(()=>window.visitProgress());
 chk(saved.errand===true && saved.type==='card' && saved.meeting===true && p.week===0 && p.cardWeek===1 && p.errandWeek===0, `記錄欄存成留名片、不算拜訪也不算庶務：${JSON.stringify(saved)} ${JSON.stringify(p)}`);
 const vg=(await pg.locator('#visitGoalBar').textContent()).replace(/\s+/g,' ');
 chk(/🪪 留名片 本週 1・本月 1 次/.test(vg), `本週拜訪那張另外寫留名片次數：${vg}`);

 // 行事曆直接排留名片
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(400);
 await pg.click('.cal-agenda .cal-add'); await pg.waitForTimeout(200);
 const kinds=await pg.locator('#editorBody .cal-kind').allTextContents();
 await pg.click('#editorBody .cal-kind[data-trip="card"]');
 await pg.fill('#editorBody input[type="search"]','行事曆留名片'); await pg.waitForTimeout(150); await pg.click('#editorBody .cal-pick-row');
 await pg.click('#editorBody button.btn-primary'); await pg.waitForTimeout(600);
 const added=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).find(x=>x.recordId==='5'); return l ? { errand:l.errand, type:l.errandType, kind:l.kind } : null; });
 chk(kinds.length===3 && added && added.errand===true && added.type==='card' && added.kind==='note', `排的視窗三選一、排成留名片：${JSON.stringify(kinds)} ${JSON.stringify(added)}`);
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(300);
 const cal=await pg.evaluate(()=>({ head:document.querySelector('.cal-agenda h3').textContent, badge:[...document.querySelectorAll('.cal-row .badge-errand')].map(e=>e.textContent), ev:[...document.querySelectorAll('.cal-day[data-date="2026-10-08"] .cal-ev')].map(e=>e.textContent) }));
 chk(/留名片 2/.test(cal.head) && cal.badge.every(t=>/留名片/.test(t)) && cal.ev.every(t=>/🪪/.test(t)), `行事曆標 🪪、標題分開講：${JSON.stringify(cal)}`);
 // 小下拉改成拜訪 → 算一場
 await pg.locator('.cal-row:has-text("行事曆留名片") .cal-errand').selectOption('visit'); await pg.waitForTimeout(500);
 p=await pg.evaluate(()=>window.visitProgress());
 const l5=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).find(x=>x.recordId==='5'); return { errand:l.errand, type:l.errandType }; });
 chk(p.week===1 && p.cardWeek===1 && l5.errand===false && !l5.type, `改成拜訪就算一場、留名片少一次：${JSON.stringify(p)} ${JSON.stringify(l5)}`);
 const cs=await pg.evaluate(async()=>window.callStats(await window.Store.allLogs()));
 const sum=await pg.evaluate(()=>window.buildSummary().visitsByMonth['2026-10']);
 chk(cs.cards===1 && cs.errands===0 && sum && sum.cards===1 && sum.visits===1, `統計：留名片另外算：${JSON.stringify({c:cs.cards,e:cs.errands})} ${JSON.stringify(sum)}`);

 chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad ? `${bad} 項失敗` : '全部通過'); process.exit(bad?1:0);
})();

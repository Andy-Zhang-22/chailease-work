// 版本 698：補滿同一趟（約到一場，列那天那一帶還沒約的＋可以照念的話與排得進去的時間）、約訪漏斗自動診斷（資料不足不給比例）
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9897);
const TODAY='2026-10-07';   // 週三
const mk=(id,company,address,district,city)=>({id,source:'A.csv',company,aliases:[],taxId:'2000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address,city:city||'新北市',district,notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=[
 mk('1','錨點拜訪有限公司','新北市新莊區中正路1號','新莊區'),
 mk('2','同路談過有限公司','新北市新莊區中正路88號','新莊區'),
 mk('3','同區沒打有限公司','新北市新莊區思源路5號','新莊區'),
 mk('4','鄰區泰山有限公司','新北市泰山區明志路9號','泰山區'),
 mk('5','太遠汐止有限公司','新北市汐止區大同路9號','汐止區'),
 mk('6','已經約好有限公司','新北市新莊區化成路6號','新莊區'),
 mk('7','禁止推廣有限公司','新北市新莊區建國路7號','新莊區'),
 mk('8','上午收件有限公司','新北市新莊區民安路8號','新莊區'),
 mk('9','另一天約有限公司','新北市三重區重新路9號','三重區'),
];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9897/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now(); const D=86400000;
   await window.Store.addLog({recordId:'1',date:'2026-10-06',text:'約好過去',outcome:'contacted',who:'boss',result:'meet',meeting:true,meetingDate:'2026-10-08',meetingArrive:'14:00',createdAt:now-D});
   await window.Store.addLog({recordId:'8',date:'2026-10-06',text:'去收文件',outcome:'',kind:'note',meeting:true,errand:true,meetingDate:'2026-10-08',meetingArrive:'10:00',createdAt:now-D});
   await window.Store.addLog({recordId:'6',date:'2026-10-06',text:'約週五',outcome:'contacted',who:'boss',result:'meet',meeting:true,meetingDate:'2026-10-09',meetingArrive:'11:00',createdAt:now-D});
   await window.Store.addLog({recordId:'2',date:'2026-10-01',text:'老闆說再看看',outcome:'contacted',who:'boss',result:'again',createdAt:now-6*D});
   for (const [id,st] of [['1',{nextDate:'2026-10-08',outcome:'contacted'}],['8',{nextDate:'2026-10-08',outcome:'contacted'}],['6',{nextDate:'2026-10-09',outcome:'contacted'}],['2',{nextDate:'2026-10-20',outcome:'contacted',lastDate:'2026-10-01'}],['7',{outcome:'blocked'}]])
     await window.Store.setState({recordId:id,updatedAt:now,...st}); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);

 // 一、補滿同一趟：誰會列、順序、時間、那句話
 const f=await pg.evaluate(()=>window.fillTripOf('2026-10-08','1'));
 const names=f.list.map(x=>x.company.replace('有限公司',''));
 chk(JSON.stringify(names)===JSON.stringify(['同路談過','同區沒打','鄰區泰山','另一天約']), `只列同區＋5 公里內鄰區（近的先）、有電話、沒約、不是禁推的；同一條路在最前：${JSON.stringify(names)}`);
 chk(f.list[0].sameRoad && f.list[0].same && !f.list[2].same, `同一條路、同區、鄰區標得出來`);
 chk(JSON.stringify(f.list[0].picks)===JSON.stringify(['11:30','15:30']), `時間避開 10:00 的庶務、14:00 這場與午休，前後各留車程：${JSON.stringify(f.list[0].picks)}`);
 chk(/我明天剛好在新莊區附近，上午十一點半或下午三點半哪個方便/.test(f.list[0].line), `那句話可以照念：${f.list[0].line}`);
 // 行事曆那一列
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(400);
 await pg.locator('.cal-row:has-text("錨點拜訪") .fill-btn').click(); await pg.waitForTimeout(200);
 let panel=await pg.evaluate(()=>({ cap:document.querySelector('.fill-panel .cal-cap').textContent, rows:document.querySelectorAll('.fill-panel .fill-row').length, lines:[...document.querySelectorAll('.fill-panel .fill-line')].map(e=>e.textContent) }));
 chk(/補滿這一趟/.test(panel.cap) && /4 家/.test(panel.cap) && /同區 2、鄰區 2/.test(panel.cap) && panel.rows===4 && panel.lines.every(t=>/^💬「/.test(t)), `行事曆那一列底下展開：${JSON.stringify(panel)}`);
 // 點進去：最上面有回去的、那句話、一鍵帶入
 await pg.locator('.fill-panel .fill-row:has-text("同路談過") button:has-text("記錄")').click(); await pg.waitForSelector('#drawerBody .fill-bar');
 const bar=await pg.evaluate(()=>({ back:document.querySelector('#drawerBody .fill-bar .detail-back').textContent, line:document.querySelector('#drawerBody .fill-bar .fill-line').textContent, take:[...document.querySelectorAll('#drawerBody .fill-take button')].map(b=>b.textContent) }));
 chk(/回到 明天「錨點拜訪」那一趟的名單/.test(bar.back) && /十一點半/.test(bar.line) && JSON.stringify(bar.take)===JSON.stringify(['帶入 10/08 11:30','帶入 10/08 15:30']), `詳細頁上面：${JSON.stringify(bar)}`);
 // 版本 702：按回去的回到行事曆之後，可以再往前回到剛剛那一家（手機是右緣往左滑），那句話與一鍵帶入都還在
 { const name0=await pg.textContent('#drawerBody h2');
   await pg.click('#drawerBody .fill-bar .detail-back'); await pg.waitForTimeout(400);
   const mid=await pg.evaluate(()=>({ closed:document.querySelector('#drawer').hidden, can:window.NavFwd.can(), panel:!!document.querySelector('#paneCal .fill-panel') }));
   await pg.evaluate(()=>window.NavFwd.go()); await pg.waitForSelector('#drawerBody .fill-bar'); await pg.waitForTimeout(300);
   const again=await pg.evaluate(()=>({ open:!document.querySelector('#drawer').hidden, h:document.querySelector('#drawerBody h2').textContent, take:document.querySelectorAll('#drawerBody .fill-take button').length, can:window.NavFwd.can() }));
   chk(mid.closed && mid.can && mid.panel && again.open && again.h===name0 && again.take===2 && !again.can, `回到那一趟的名單後可以再往前回到剛剛那一家：${JSON.stringify(mid)} ${JSON.stringify(again)}`); }
 await pg.locator('#drawerBody .fill-take button').nth(1).click(); await pg.waitForTimeout(200);
 const took=await pg.evaluate(()=>({ meet:document.querySelector('#drawerBody .meet-check').checked, d:document.querySelector('#drawerBody .logform input[type="date"]').value, a:document.querySelector('#drawerBody .meet-arrive').value, dep:document.querySelector('#drawerBody .meet-depart').value }));
 chk(took.meet && took.d==='2026-10-08' && took.a==='15:30' && !!took.dep, `一鍵帶入：勾約到拜訪、日期、抵達，出發照車程自動帶：${JSON.stringify(took)}`);
 await pg.fill('#drawerBody .logform textarea','順道過去'); await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(900);
 const saved=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).filter(x=>x.recordId==='2').pop(); return { m:l.meeting, d:l.meetingDate, a:l.meetingArrive, errand:!!l.errand }; });
 chk(saved.m && saved.d==='2026-10-08' && saved.a==='15:30' && !saved.errand, `存成約到拜訪：${JSON.stringify(saved)}`);
 // 存完：下方那張卡有「補滿這一趟」；名單少一家、時間跟著重排
 const card=await pg.evaluate(()=>{ const c=document.querySelector('#readCard'); const r=c.querySelector('.read-fill'); return { hidden:c.hidden, t:r?r.textContent:'' }; });
 chk(!card.hidden && /補滿這一趟/.test(card.t) && /還有 3 家沒約/.test(card.t) && /看名單/.test(card.t), `存完紀錄跳出補滿這一趟：${JSON.stringify(card)}`);
 await pg.click('#readCard .read-fill-go'); await pg.waitForTimeout(500);
 panel=await pg.evaluate(()=>({ on:!!document.querySelector('#paneCal .fill-panel'), row:(document.querySelector('.fill-panel')||{}).previousElementSibling ? document.querySelector('.fill-panel').previousElementSibling.textContent : '', rows:[...document.querySelectorAll('.fill-panel .fill-row .nearby-name')].map(e=>e.textContent) }));
 chk(panel.on && /同路談過/.test(panel.row) && panel.rows.length===3 && !panel.rows.some(t=>/同路談過|錨點拜訪/.test(t)), `按看名單到行事曆剛約到那一列，那天排到的不再列：${JSON.stringify(panel)}`);
 const f2=await pg.evaluate(()=>window.fillTripOf('2026-10-08','1').list[0]);
 chk(JSON.stringify(f2.picks)===JSON.stringify(['11:30','16:30']) || (f2.picks.length && !f2.picks.includes('15:30')), `15:30 被佔了，時間跟著重排：${JSON.stringify(f2.picks)}`);
 // 這場沒填幾點：只問上午或下午
 await pg.evaluate(async()=>{ const now=Date.now(); await window.Store.addLog({recordId:'9',date:'2026-10-07',text:'下週一過去',outcome:'contacted',who:'boss',result:'meet',meeting:true,meetingDate:'2026-10-12',createdAt:now}); await window.Store.setState({recordId:'9',nextDate:'2026-10-12',outcome:'contacted',updatedAt:now}); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const f3=await pg.evaluate(()=>window.fillTripOf('2026-10-12','9'));
 chk(f3.anchor===null && f3.list.length>0 && f3.list.every(x=>!x.picks.length && /上午或下午哪個時間方便/.test(x.line) && /10\/12/.test(x.line)), `沒填幾點只問上午或下午：${f3.list[0]&&f3.list[0].line}`);

 // 二、約訪漏斗：資料不足不給比例
 let fn=await pg.evaluate(()=>{ const v=window.visitFunnel(); return { worst:v.worst&&v.worst.key, ok:v.stages.map(s=>s.ok), n:v.stages.map(s=>s.n) }; });
 chk(fn.worst===null && fn.ok.every(x=>!x), `才幾通：每一段都資料不足、不說哪段掉最多：${JSON.stringify(fn)}`);
 let box=await pg.evaluate(()=>{ const d=document.querySelector('#visitGoalBar .vg-funnel'); if(!d) return null; d.open=true; return { head:d.querySelector('summary').textContent, rows:[...d.querySelectorAll('.fn-row')].map(r=>r.textContent), worst:d.querySelectorAll('.fn-row.is-worst').length }; });
 chk(box && /資料不足/.test(box.head) && box.rows.length===4 && box.rows.every(t=>/資料不足/.test(t)) && !box.rows.some(t=>/%/.test(t)) && box.worst===0, `畫面寫資料不足、沒有比例：${JSON.stringify(box)}`);
 // 補到夠：撥 60（沒接 20、總機財務 18、老闆 22，其中老闆約到 3）；過去的拜訪 6 場見到 4、1 場改期不算掉
 await pg.evaluate(async()=>{ const now=Date.now(); const D=86400000; let t=now-10*D;
   const add=(o)=>window.Store.addLog({recordId:'3',date:'2026-09-28',text:'x',outcome:o.who==='none'?'noanswer':'contacted',createdAt:(t+=1000),...o});
   for(let i=0;i<20;i++) await add({who:'none'});
   for(let i=0;i<10;i++) await add({who:'desk'});
   for(let i=0;i<8;i++) await add({who:'fin'});
   for(let i=0;i<19;i++) await add({who:'boss',result:'again'});
   for(let i=0;i<5;i++) await add({});   // 沒按誰接的：不算
   // 過去的拜訪：9/29、9/30、10/1、10/2 去過（當天之後有記）、10/5 沒去、10/6 那場（公司 1 的 10/08 是未來不算）
   const book=async(id,day,bookedAt,went)=>{ await window.Store.addLog({recordId:id,date:'2026-09-25',text:'約',outcome:'contacted',who:'boss',result:'meet',meeting:true,meetingDate:day,createdAt:bookedAt}); if(went) await window.Store.addLog({recordId:id,date:day,text:'去過',outcome:'contacted',kind:'note',createdAt:bookedAt+5*D}); };
   await book('3','2026-09-29',now-12*D,true); await book('4','2026-09-30',now-12*D,true); await book('5','2026-10-01',now-12*D,true); await book('7','2026-10-02',now-12*D,true);
   await book('3','2026-10-05',now-11*D,false);
   // 10/05 那場：約的那天之前打了一通、下次聯絡改到別天、沒再約 → 取消了（照算拜訪場數的同一套，版本 630）
   await window.Store.addLog({recordId:'3',date:'2026-10-03',text:'說先不用',outcome:'contacted',who:'boss',result:'no',next:'2026-11-01',createdAt:now-4*D}); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(900);
 fn=await pg.evaluate(()=>{ const v=window.visitFunnel(); return { worst:v.worst&&v.worst.key, st:v.stages.map(s=>[s.key,s.n,s.pass,s.ok]), unknown:v.unknown }; });
 chk(fn.worst==='meet' && fn.st[0][1]>=60 && fn.st[0][3] && fn.st[1][3] && fn.st[2][3] && fn.st[3][1]===5 && fn.st[3][2]===4 && fn.st[3][3] && fn.unknown>=5, `資料夠了：算出每一段、掉最多在老闆接→答應見面：${JSON.stringify(fn)}`);
 box=await pg.evaluate(()=>{ const d=document.querySelector('#visitGoalBar .vg-funnel'); d.open=true; return { head:d.querySelector('summary').textContent, worst:[...d.querySelectorAll('.fn-row.is-worst .fn-name')].map(e=>e.textContent), tip:d.querySelector('.fn-tip').textContent, note:d.querySelector('.fn-note').textContent }; });
 chk(/掉最多在「老闆接 → 答應見面」/.test(box.head) && box.worst.length===1 && /他說/.test(box.tip) && /另有 \d+ 則沒按/.test(box.note), `畫面指出掉最多的一段：${JSON.stringify(box)}`);
 // 手機寬度：那句話與漏斗不超出畫面
 await pg.setViewportSize({width:320,height:700}); await pg.waitForTimeout(300);
 const over=await pg.evaluate(()=>{ const d=document.querySelector('#visitGoalBar .vg-funnel'); d.open=true; return [...d.querySelectorAll('.fn-row, summary, .fn-tip')].filter(e=>e.getBoundingClientRect().right>window.innerWidth+1).length; });
 chk(over===0, `320 寬漏斗不超出畫面（超出 ${over} 個）`);
 chk(!errs.length, `沒有程式錯誤：${errs.join('｜')}`);
 console.log(bad?`有 ${bad} 項失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

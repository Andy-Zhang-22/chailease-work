// 車程與建議出發（版本 592；使用者 2026/12/21「我要計算從公司出發到客戶那的時間都要用腦袋計算」「拜訪洽談時間抓1個小時」）：
// 今天要拜訪沒填出發的寫「建議 HH:MM 出發」與車程從哪裡算；第二場從上一場（談 1 小時後）出發；
// 約拜訪那格填抵達就幫忙帶出發（自己改過的不動）；出門前小卡有車程；有 Google 金鑰照路線（這裡用假回應），沒有照區估。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9592);
const TODAY='2026-10-06';
const mk=(id,company,addr,district)=>({id,source:'測試',company,aliases:[],taxId:'',grade:'',founded:'',capital:'',phoneRaw:'02-2222-0000',phones:[{raw:'02-2222-0000',display:'02-2222-0000',tel:'0222220000'}],owner:'',keyman:'',industry:'',nextDate:TODAY,lastDate:'2026-09-01',addedDate:'2026-09-01',country:'台灣',address:addr,addressActual:addr,city:/臺北/.test(addr)?'臺北市':'新北市',district,notesRaw:'',timeline:[],outcome:'contacted',importedAt:1});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D;
   try{localStorage.setItem('registry-auto','0');localStorage.setItem('daily-feed-auto','0');localStorage.setItem('auto-rebalance','0');}catch(e){} }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 let asked=[];
 await ctx.route('https://routes.googleapis.com/**',r=>{ asked.push(JSON.parse(r.request().postData()||'{}')); r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({routes:[{duration:'900s',distanceMeters:6000}]})}); });
 await ctx.route('https://api.open-meteo.com/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9592/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); const now=Date.now();
   for (const r of recs) await window.Store.setState({recordId:r.id,outcome:'contacted',lastDate:'2026-09-01',nextDate:'2026-10-06',updatedAt:now});
   await window.Store.addLog({recordId:'a',date:'2026-10-01',text:'約今天上午',outcome:'contacted',meeting:true,meetingDate:'2026-10-06',meetingArrive:'11:00',createdAt:now-3e6});
   await window.Store.addLog({recordId:'b',date:'2026-10-01',text:'約今天下午',outcome:'contacted',meeting:true,meetingDate:'2026-10-06',meetingArrive:'12:30',createdAt:now-2e6});
   await window.Store.addLog({recordId:'d',date:'2026-10-01',text:'自己填了出發',outcome:'contacted',meeting:true,meetingDate:'2026-10-06',meetingDepart:'16:00',meetingArrive:'16:30',createdAt:now-1e6}); },
   [mk('a','板橋拜訪範例有限公司','新北市板橋區文化路一段1號','板橋區'),mk('b','內湖拜訪範例有限公司','臺北市內湖區瑞光路2號','內湖區'),mk('c','泰山還沒約範例有限公司','新北市泰山區明志路3號','泰山區'),mk('d','三重自己填範例有限公司','新北市三重區重新路4號','三重區')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 await pg.evaluate(()=>document.querySelectorAll('.drawer-close').forEach(b=>{ if(b.offsetParent) b.click(); }));
 const est=await pg.evaluate(()=>({ bq: window.Travel.estimate([25.036,121.450],[25.011,121.459]), bqnh: window.Travel.estimate([25.011,121.459],[25.069,121.589]) }));
 const rows=async()=>(await pg.locator('#departBar .depart-row').allTextContents()).map(t=>t.replace(/\s+/g,' '));
 let r0=await rows();
 const dep=(arr,min)=>{ const [h,m]=arr.split(':').map(Number); const t=Math.floor((h*60+m-min-10)/5)*5; return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`; };
 chk(r0[0].includes(`建議 ${dep('11:00',est.bq)} 出發・11:00 到`) && r0[0].includes(`從公司開車約 ${est.bq} 分（照區估）`), `第一場：從公司算、寫建議出發：${r0[0]}`);
 chk(r0[1].includes('從上一場（板橋拜訪範例）開車約') && r0[1].includes('上一場談到 12:00') && /會晚 \d+ 分到/.test(r0[1]) && r0[1].includes('建議 12:00 出發'), `第二場：從上一場談完 1 小時後出發、來不及會提醒：${r0[1]}`);
 chk(r0[2].includes('16:00 出發・16:30 到') && !r0[2].includes('建議') && r0[2].includes('照填的出發約'), `自己填了出發的照填的：${r0[2]}`);
 chk(asked.length===0, '沒有金鑰不連 Google');

 // 約拜訪那格：填抵達就帶出發；自己改過的不動
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(300);
 await pg.locator('#cards .card:has-text("泰山還沒約") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 await pg.check('#drawerBody .meet-check'); await pg.waitForTimeout(100);
 await pg.fill('#drawerBody .logform input[type="date"]','2026-10-07'); await pg.dispatchEvent('#drawerBody .logform input[type="date"]','change');
 await pg.fill('#drawerBody .meet-arrive','10:00'); await pg.waitForTimeout(100);
 const tsEst=await pg.evaluate(()=>window.Travel.estimate([25.036,121.450],[25.059,121.431]));
 let hint=await pg.textContent('#drawerBody .meet-leg');
 chk((await pg.inputValue('#drawerBody .meet-depart'))===dep('10:00',tsEst) && hint.includes(`從公司開車約 ${tsEst} 分`) && hint.includes('幫你填好了'), `填抵達就帶出發：${await pg.inputValue('#drawerBody .meet-depart')}｜${hint}`);
 await pg.fill('#drawerBody .meet-arrive','10:30'); await pg.waitForTimeout(100);
 chk((await pg.inputValue('#drawerBody .meet-depart'))===dep('10:30',tsEst), '改抵達，幫忙帶的出發跟著改');
 await pg.fill('#drawerBody .meet-depart','09:00'); await pg.fill('#drawerBody .meet-arrive','11:00'); await pg.waitForTimeout(100);
 chk((await pg.inputValue('#drawerBody .meet-depart'))==='09:00' && !(await pg.textContent('#drawerBody .meet-leg')).includes('幫你填好了'), '自己改過的出發不動');
 // 版本 751：系統帶的出發，之後補了實際地址要照新地址重算；下面那行跟出發對得上
 chk(/比約的早很多，建議 \d\d:\d\d 出發/.test(await pg.textContent('#drawerBody .meet-leg')), '自己填得早很多：寫出建議');
 const reopen=async(addr)=>{ await pg.evaluate(async(ad)=>{ document.querySelector('#drawer .drawer-close').click(); const v=(await window.Store.allRecords()).find((x)=>x.company.includes('泰山還沒約')); const st=(await window.Store.allStates()).find((x)=>x.recordId===v.id)||{recordId:v.id}; await window.Store.setState({...st,edits:{...(st.edits||{}),addressActual:ad},updatedAt:Date.now()}); },addr);
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(300); await pg.locator('#cards .card:has-text("泰山還沒約") .card-name').click(); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300); };
 const drag=()=>pg.evaluate(()=>['.meet-depart','.meet-arrive'].map((q)=>document.querySelector('#drawerBody '+q).value));
 await reopen('新北市鶯歌區測試路1號'); chk((await drag())[0]==='09:00','草稿填回來：自己填的出發還是不動');
 await pg.fill('#drawerBody .meet-depart',''); await pg.fill('#drawerBody .meet-arrive','14:00'); await pg.dispatchEvent('#drawerBody .meet-arrive','change'); await pg.waitForTimeout(100);
 const ygEst=await pg.evaluate(()=>window.Travel.estimate([25.036,121.450],[24.955,121.354]));
 chk((await drag())[0]===dep('14:00',ygEst),`照實際地址帶出發：${await drag()}`);
 await reopen('新北市泰山區測試路1號'); hint=await pg.textContent('#drawerBody .meet-leg');
 chk((await drag())[0]===dep('14:00',tsEst)&&tsEst!==ygEst&&hint.includes(`約 ${tsEst} 分`)&&hint.includes('幫你填好了'),`改了實際地址，草稿帶回來的出發跟著重算：${await drag()}｜${hint}`);
 await pg.evaluate(()=>{ const n=document.querySelector('#drawerBody .logform textarea'); n.value='約好了'; n.dispatchEvent(new Event('input',{bubbles:true})); }); await pg.locator('#drawerBody button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(900);
 const saved=()=>pg.evaluate(async()=>(await window.Store.allLogs()).filter((l)=>l.text==='約好了').map((l)=>[l.meetingDepart,l.meetingDepartAuto,l.meetingDate])[0]);
 chk((await saved())[1]===true,`存了記得是系統帶的：${await saved()}`);
 await reopen('新北市鶯歌區測試路1號'); await pg.evaluate((d)=>{ document.querySelector('#drawer .drawer-close').click(); window.openCalendar(d); },(await saved())[2]); await pg.waitForTimeout(400);
 const rowT=await pg.locator('.cal-row.is-visit:has-text("泰山還沒約")').first().innerText();
 chk(rowT.includes(`建議 ${dep('14:00',ygEst)} 出發`),`存好之後改地址，行事曆也重算：${rowT.replace(/\n/g,' ').slice(0,60)}`);
 await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).find((x)=>x.text==='約好了'); await window.Store.updateLog(l.logId,{meeting:false,meetingDate:''},l.uid); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(300);
 await pg.locator('#cards .card:has-text("泰山還沒約") .card-name').click(); await pg.waitForSelector('#drawerBody h2'); await pg.check('#drawerBody .meet-check');
 // 同一天有別場：從上一場算
 await pg.fill('#drawerBody .meet-depart',''); await pg.fill('#drawerBody .logform input[type="date"]','2026-10-06'); await pg.dispatchEvent('#drawerBody .logform input[type="date"]','change');
 await pg.fill('#drawerBody .meet-arrive','15:00'); await pg.waitForTimeout(100);
 hint=await pg.textContent('#drawerBody .meet-leg');
 chk(hint.includes('從上一場（內湖拜訪範例）開車約'), `今天已有別場：從上一場算：${hint}`);
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(200);

 // 出門前小卡有車程
 const brief=await pg.evaluate(()=>{ const x=window.visitLegOf('2026-10-06','a','11:00',''); return x; });
 chk(brief && brief.fromName==='公司' && brief.src==='est', `visitLegOf：${JSON.stringify(brief)}`);

 // 有 Google 金鑰：照路線（假回應 15 分），記在裝置
 await pg.evaluate(()=>localStorage.setItem('places-api-key','AIzaFAKEFAKE'));
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(2000);
 r0=await rows();
 chk(asked.length>=1 && asked[0].origin.address.includes('新北大道三段222號') && asked[0].routingPreference==='TRAFFIC_AWARE', `問 Google 從公司出發、照路況：${JSON.stringify(asked[0]||{}).slice(0,160)}`);
 chk(r0[0].includes(`建議 ${dep('11:00',15)} 出發`) && r0[0].includes('從公司開車約 15 分') && !r0[0].includes('照區估'), `Google 查到就用：${r0[0]}`);
 const n=asked.length; await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 chk(asked.length===n, '查過的記在裝置，重開不重查');

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

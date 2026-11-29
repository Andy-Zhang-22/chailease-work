// 版本 455（使用者 11/29：整理了一份跟時事有關的名單 →「先不要填入，這幾間名單請幫我在接下來的每天挑進來給我」）：
// 時事名單放在設定 topic-queue，每天挑新名單時從前面帶 perDay 家（算在當天額度裡），帶過的、已在名單的、刪掉過的從佇列拿掉；過期就不帶；可以按「不要了」。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9649);
const TODAY='2026-12-01';   // 週二
// 標準 15 欄：公司名稱,統編,分級,成立,資本額,電話,負責人,KEYMAN,產業別,下次聯絡日,最近聯絡日,訪談內容,地址,名單新增日期,國家
const row=(name,tax,tel,sig)=>[name,tax,'','2020/3/1',20000,tel,'','','電腦及電腦週邊設備批發','','',`每日新名單，符合：時事（假想大作上市）、有進出口登記${sig?`、${sig}`:''}`,'新北市新莊區中正路1號','',''];
const LIST=[
 {key:'81000001',row:row('甲時事周邊有限公司','81000001','02-0000-1234','115/08 增資')},
 {key:'81000002',row:row('乙時事儲存有限公司','81000002','02-0000-5678','')},
 {key:'81000003',row:row('丙已在名單有限公司','81000003','02-0000-4321','')},     // 名單上已經有
 {key:'81000004',row:row('丁刪掉過有限公司','81000004','02-0000-8765','')},       // 以前刪掉過
 {key:'81000005',row:row('戊沒電話有限公司','81000005','','')},                    // 沒電話：留在佇列，不帶
 {key:'81000006',row:row('己時事通路有限公司','81000006','02-0000-9876','')},
 {key:'81000007',row:row('庚時事通路有限公司','81000007','02-1111-2222','')},
 {key:'81000008',row:row('辛時事通路有限公司','81000008','02-3333-4444','')},
];
const mk=(id,company,taxId)=>({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'2026-12-20',lastDate:'2026-11-12',addedDate:'2026-09-01',importedAt:1});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));   // 其他來源都沒有候選：看得清楚哪幾家是時事名單帶的
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9649/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({seed,list})=>{ await window.Store.saveRecords(seed); localStorage.setItem('new-quota','5');
   await window.Store.addCompanyTombstones([{key:'tax:81000004',company:'丁刪掉過有限公司',taxId:'81000004'}]);
   await window.Store.setSetting('topic-queue', JSON.stringify({at:Date.now(),topic:'假想大作上市',perDay:2,until:'2027-01-31',list})); },
   {seed:[mk('1','丙已在名單有限公司','81000003')],list:LIST});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const info=()=>pg.evaluate(()=>window.topicInfo());
 const fresh=()=>pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>({c:r.company,next:r.nextDate,added:r.addedDate,notes:r.notesRaw,phone:r.phoneRaw,src:r.source})));
 let ti=await info();
 chk(ti && ti.topic==='假想大作上市' && ti.perDay===2 && ti.left===8 && !ti.expired, `佇列讀得到：${JSON.stringify(ti)}`);

 // 第一天：額度 5，時事名單帶 2 家（其他來源沒有候選）
 const d1=await pg.evaluate(()=>window.dailyFeed({force:true,awaitPhones:false})); await pg.waitForTimeout(800);
 let f=await fresh();
 chk(d1 && d1.picked===2 && d1.topic && d1.topic.n===2 && d1.topic.name==='假想大作上市', `第一天帶 2 家（perDay 2）：${JSON.stringify({picked:d1&&d1.picked,topic:d1&&d1.topic})}`);
 chk(f.length===2 && f.map(x=>x.c).sort().join('|')==='乙時事儲存有限公司|甲時事周邊有限公司', `從佇列最前面帶（甲、乙）：${f.map(x=>x.c).sort().join('|')}`);
 chk(f.every(x=>x.next===TODAY && x.added===TODAY && /^每日新名單-2026-12-01\.csv$/.test(x.src)), `排在今天、名單新增日期是今天、跟每日新名單同一個來源：${JSON.stringify(f.map(x=>[x.next,x.added,x.src]))}`);
 const jia=f.find(x=>x.c==='甲時事周邊有限公司');
 chk(jia && /^每日新名單，符合：時事（假想大作上市）、有進出口登記、115\/08 增資/.test(jia.notes) && /02-0000-1234/.test(jia.phone), `備註寫是哪個時事、電話帶進來：${jia&&jia.notes}／${jia&&jia.phone}`);
 ti=await info();
 chk(ti && ti.left===4, `帶進來的 2 家、已在名單的丙、刪掉過的丁都從佇列拿掉，剩 4 家（戊沒電話留著）：${JSON.stringify(ti)}`);

 // 再補：再帶 2 家，沒電話的戊跳過但留在佇列
 const d2=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(800);
 f=await fresh();
 chk(d2 && d2.topic && d2.topic.n===2 && f.some(x=>x.c==='己時事通路有限公司') && f.some(x=>x.c==='庚時事通路有限公司') && !f.some(x=>/戊沒電話|丙已在|丁刪掉/.test(x.c)), `再補又帶 2 家；沒電話、已在名單、刪掉過的都沒進來：${f.map(x=>x.c).join('|')}`);
 ti=await info();
 chk(ti && ti.left===2, `佇列剩 2 家（戊、辛）：${JSON.stringify(ti)}`);

 // 「每天的量」寫出時事名單那一行
 await pg.evaluate(()=>{ document.querySelector('[data-act="day-load"]').click(); }); await pg.waitForSelector('#editorBody .topic-line');
 const line=(await pg.textContent('#editorBody .topic-line')).replace(/\s+/g,' ');
 chk(/時事名單「假想大作上市」：每天帶 2 家進新名單/.test(line) && /還有 2 家/.test(line) && /到 2027\/1\/31|到 2027\/01\/31/.test(line), `每天的量那個視窗寫出來：${line}`);

 // 過期：不帶，佇列不動
 await pg.evaluate(async()=>{ const q=JSON.parse(localStorage.getItem('topic-queue')); q.until='2026-11-30'; await window.Store.setSetting('topic-queue', JSON.stringify(q)); });
 const d3=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(500);
 ti=await info();
 chk((!d3 || !d3.topic) && ti && ti.left===2 && ti.expired, `過了期限就不帶、佇列留著標已過期：${JSON.stringify({topic:d3&&d3.topic,ti})}`);

 // 按「不要了」：清掉
 await pg.evaluate(()=>{ document.querySelector('#editor .drawer-close, #editorBody .btn-close')?.click(); }); await pg.waitForTimeout(200);
 await pg.evaluate(()=>{ document.querySelector('[data-act="day-load"]').click(); }); await pg.waitForSelector('#editorBody .topic-off');
 await pg.click('#editorBody .topic-off'); await pg.waitForTimeout(300);
 await pg.locator('.ask-overlay .btn-primary, .ask-overlay button:has-text("確定")').first().click().catch(()=>{}); await pg.waitForTimeout(500);
 ti=await info();
 chk(ti===null && (await pg.locator('#editorBody .topic-line').count())===0, `按「不要了」：佇列清掉、那一行不見：${JSON.stringify(ti)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

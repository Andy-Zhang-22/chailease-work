// 版本 623：刪掉公司，打過的電話、去過的拜訪照算（使用者 2026/12/24「好」）
// 以前刪公司連紀錄一起刪：月報通數、本週／本月拜訪場數跟著變少。現在紀錄改標 ghost 留著算數，不掛在任何公司底下。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9973);
const TODAY='2026-12-24';   // 週四
const mk=(id,company,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],lastDate:null,nextDate:null,addedDate:null,importedAt:1},o||{});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},timezoneId:'Asia/Taipei'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00+08:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9973/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({recs})=>{
   await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0');
   const at=(d,h)=>new Date(`${d}T${h}:00:00+08:00`).getTime();
   // 甲（一般名單）：12/21 打一通約到 12/22 拜訪，12/22 當天去了記一則；12/23 再打一通
   await window.Store.addLog({recordId:'A1',date:'2026-12-21',outcome:'contacted',who:'boss',text:'約到',meeting:true,meetingDate:'2026-12-22',createdAt:at('2026-12-21','10')});
   await window.Store.addLog({recordId:'A1',date:'2026-12-22',outcome:'contacted',who:'boss',text:'拜訪完',createdAt:at('2026-12-22','15')});
   await window.Store.addLog({recordId:'A1',date:'2026-12-23',outcome:'noanswer',who:'none',text:'',createdAt:at('2026-12-23','10')});
   // 乙（每日新名單）：今天打一通、約了下週一（還沒到）
   await window.Store.addLog({recordId:'B1',date:'2026-12-24',outcome:'contacted',who:'desk',text:'約下週',meeting:true,meetingDate:'2026-12-28',createdAt:at('2026-12-24','09')});
   await window.Store.setState({recordId:'B1',nextDate:'2026-12-28',updatedAt:Date.now()});
   // 丙：留著不刪
   await window.Store.addLog({recordId:'C1',date:'2026-12-24',outcome:'contacted',who:'fin',text:'談過',createdAt:at('2026-12-24','09')});
 },{recs:[mk('A1','甲範例有限公司'),mk('B1','乙範例有限公司',{source:'每日新名單-2026-12-24'}),mk('C1','丙範例有限公司')]});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 const snap=()=>pg.evaluate(async()=>{ await window.reloadRecords(); const p=window.visitProgress(); const s=window.buildSummary(); const m=s.callsByMonth['2026-12']||{};
   return { week:p.week, month:p.month, dials:m.dials, fresh:m.fresh&&m.fresh.dials, main:m.main&&m.main.dials, meetings:m.meetings, calls:(s.logsByMonth['2026-12']||{}).calls,
     shown:(await window.Store.allLogs()).length, ghosts:(await window.Store.ghostLogs()).length, raw:(await window.Store.exportAll()).logs.length }; });
 const before=await snap();
 chk(before.week===1&&before.month===2&&before.dials===5&&before.fresh===1, `刪之前：本週 ${before.week} 場、本月 ${before.month} 場、12 月撥出 ${before.dials} 通（新名單 ${before.fresh}）`);

 // 1. 刪掉甲（去過一場、打過三通）
 await pg.evaluate(()=>window.Store.deleteRecord('A1',{reason:'target'}));
 const a=await snap();
 chk(a.dials===5&&a.calls===5, `刪掉甲：12 月撥出還是 ${a.dials} 通（要 5）`);
 chk(a.month===2&&a.week===1, `刪掉甲：去過的那場照算，本週 ${a.week}、本月 ${a.month}（要 1、2）`);
 chk(a.shown===2&&a.ghosts===3&&a.raw===5, `甲的 3 則不再掛在名單上（畫面用 ${a.shown} 則）、留著算數 ${a.ghosts} 則、同步檔裡 ${a.raw} 則`);

 // 2. 刪掉乙（每日新名單、約了還沒到的拜訪）
 await pg.evaluate(()=>window.Store.deleteRecord('B1',{reason:'other'}));
 const b=await snap();
 chk(b.dials===5&&b.fresh===1, `刪掉乙：通數照算（${b.dials}），而且還是算在每日新名單（${b.fresh}）`);
 chk(b.week===1&&b.month===1, `刪掉乙：還沒去的那場不算了，本週 ${b.week}、本月 ${b.month}（要 1、1）`);

 // 3. 同一家用同一個 id 再匯進來：以前的紀錄不會跑回它底下
 await pg.evaluate((r)=>window.Store.saveRecords([Object.assign({},r,{importedAt:Date.now()+1000})]),mk('A1','甲範例有限公司'));
 const c=await snap();
 const under=await pg.evaluate(async()=>(await window.Store.allLogs()).filter(l=>l.recordId==='A1').length);
 chk(under===0, `同一個 id 再匯進來：它底下的紀錄 ${under} 則（要 0，刪掉的不會自己回來）`);
 chk(c.dials===5, `再匯進來後通數沒有重複算（${c.dials}）`);

 // 4. 同步合併：另一台還留著沒標的那一份，合起來以標過的為準、不會變回掛在公司底下
 const m=await pg.evaluate(async()=>{ const cur=await window.Store.exportAll();
   const other=JSON.parse(JSON.stringify(cur)); other.logs.forEach(l=>{ if(l.ghost){ delete l.ghost; delete l.ghostSrc; l.updatedAt=0; } });
   const out=window.DriveSync.mergeDumps(cur,other); return { n:out.logs.length, ghosts:out.logs.filter(l=>l.ghost).length }; });
 chk(m.n===5&&m.ghosts===4, `跟另一台合併後 ${m.n} 則、留著算數的 ${m.ghosts} 則（要 5、4）`);

 // 5. 自己刪單一則紀錄照舊真的刪掉
 const d=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).find(x=>x.recordId==='C1'); await window.Store.deleteLog(l.logId,l.uid); return (await window.Store.exportAll()).logs.length; });
 chk(d===4, `自己刪掉一則紀錄：真的刪掉（同步檔剩 ${d} 則）`);
 chk(!errs.length, `沒有頁面錯誤${errs.length?'：'+errs[0]:''}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });

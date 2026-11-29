// 版本 458（使用者 11/29：「每天看，根據時事調整從找名單中挑選隔天的電話給我」）：
// 時事優先——設定 topic-boost 寫著時事主題與行業關鍵字；每天挑新名單時，找名單裡行業（或公司名）對得上的先挑、一天最多 perDay 家。
// 對得上就算有需求證據；超過 perDay 而且沒有其他證據的當天不挑；過期的主題不算；有時事優先的日子，時事名單（佇列）只補到 perDay。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9650);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 剛開始請人（只有這個訊號＝沒有需求證據，平常不挑）：三家做冷凍設備的、一家做服裝的
const NHI=csv('統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額',[
 ['82000001','甲冷凍設備有限公司','新北市新莊區中正路1號','2939','冷凍空調設備製造業','109/03/01','202611','02-0000-1234','20000000'],
 ['82000002','乙冷凍工程有限公司','新北市新莊區中正路2號','4332','冷凍、空調及管道工程業','108/03/01','202611','02-0000-5678','30000000'],
 ['82000003','丙冷凍機械有限公司','新北市板橋區文化路3號','2939','冷凍空調設備製造業','110/03/01','202611','02-0000-4321','15000000'],
 ['82000004','丁服裝有限公司','新北市新莊區中正路4號','4552','服裝及其配件批發業','109/03/01','202611','02-0000-8765','20000000']]);
// 剛做進出口（有需求證據）：一家做食品的，跟時事無關，照舊挑得到
const TRADE=csv('統編,名稱,英文名稱,地址,代表人,電話,傳真,原始登記日期,核發日期,進口,出口,成立日期,資本額',[
 ['82000009','戊食品貿易有限公司','','新北市新莊區中正路9號','','02-0000-9876','','2026/10/15','2026/10/15','Y','Y','109/10/01','12000000']]);
const IDX=(f,n,extra)=>JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],months:24,total:n,withPhone:n,recent:n,latestYm:'2026/11',files:[{path:f,rows:n}],...extra});
const qrow=(name,tax,tel)=>[name,tax,'','2020/3/1',20000,tel,'','','電腦及電腦週邊設備批發','','','每日新名單，符合：時事（假想大作上市）、有進出口登記','新北市新莊區中正路1號','',''];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('nhi.csv',4)}));
 await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NHI}));
 await ctx.route('**/leads/trade/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('trade.csv',1)}));
 await ctx.route('**/leads/trade/trade.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:TRADE}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9650/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','6'); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 // 各份清冊第一次要下載：先讓它們載好，第一次挑才看得到全部的候選
 for(let i=0;i<10;i++){ const n=await pg.evaluate(async()=>(await window.mergedFeedPreview()).length); if(n>=5) break; await pg.waitForTimeout(500); }
 const fresh=()=>pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>({c:r.company,notes:r.notesRaw})));
 const clearFresh=()=>pg.evaluate(async()=>{ const ids=(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>r.id); await window.Store.deleteRecordsById(ids); const t=(await window.Store.getMeta('tombstones'))||{}; t.companies={}; await window.Store.setMeta('tombstones',t); await window.reloadRecords(); });

 // 0. 沒有時事優先：只有請人訊號的四家都不挑，只挑得到剛做進出口的戊
 // （名單是空的時候網站不自動餵，所以這支都用「再補」那條路）
 const d0=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 let f=await fresh();
 chk(d0 && d0.picked===1 && !d0.boost && f.length===1 && f[0].c==='戊食品貿易有限公司', `沒有時事優先：只有請人訊號的不挑，只挑有證據的戊：${f.map(x=>x.c).join('|')}`);
 await clearFresh();

 // 1. 設了時事優先（冷凍設備，一天 2 家）：三家對得上的先挑 2 家，第三家今天不挑；戊照舊；丁（服裝）對不上不挑
 await pg.evaluate(async()=>{ await window.Store.setSetting('topic-boost', JSON.stringify({at:Date.now(),perDay:2,themes:[{topic:'寒流來襲',re:'冷凍|空調',until:'2026-12-14'},{topic:'過期的主題',re:'服裝',until:'2026-11-30'}]})); });
 const bi=await pg.evaluate(()=>{ const b=window.boostInfo(); return {perDay:b.perDay,topics:b.themes.map(t=>t.topic)}; });
 chk(bi.perDay===2 && bi.topics.join()==='寒流來襲', `讀得到還有效的主題，過期的不算：${JSON.stringify(bi)}`);
 const d1=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 f=await fresh();
 const cold=f.filter(x=>/冷凍/.test(x.c));
 chk(d1 && d1.boost && d1.boost.n===2 && d1.boost.matched===3 && d1.boost.names==='寒流來襲', `時事優先：找名單裡對到 3 家，今天先挑 2 家：${JSON.stringify(d1&&d1.boost)}`);
 chk(cold.length===2 && f.some(x=>x.c==='戊食品貿易有限公司') && !f.some(x=>x.c==='丁服裝有限公司') && f.length===3, `挑進來的是 2 家冷凍的＋有證據的戊；對不上的丁、超過一天上限的第三家冷凍不挑：${f.map(x=>x.c).join('|')}`);
 chk(cold.every(x=>/符合：.*時事（寒流來襲）/.test(x.notes)) && !/時事/.test(f.find(x=>x.c==='戊食品貿易有限公司').notes), `對得上的備註多一個「時事（寒流來襲）」，其他的沒有：${cold.map(x=>x.notes.split('\n').pop()).join(' ／ ')}`);

 // 2. 再補：剩下那一家冷凍的進來
 const d2=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 f=await fresh();
 chk(d2 && d2.boost && d2.boost.n===1 && f.filter(x=>/冷凍/.test(x.c)).length===3, `再補：剩下那家冷凍的也進來：${f.map(x=>x.c).join('|')}`);
 await clearFresh();

 // 3. 有時事優先的日子，時事名單（佇列，一天 3 家）只補到時事優先的上限：對到 2 家已經滿了，佇列今天不帶
 await pg.evaluate(async(list)=>{ await window.Store.setSetting('topic-queue', JSON.stringify({at:Date.now(),topic:'假想大作上市',perDay:3,until:'2027-01-31',list})); },
   [{key:'83000001',row:qrow('己佇列通路有限公司','83000001','02-1111-2222')},{key:'83000002',row:qrow('庚佇列通路有限公司','83000002','02-3333-4444')}]);
 const d3=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 f=await fresh();
 chk(d3 && d3.boost && d3.boost.n===2 && !d3.topic && !f.some(x=>/佇列/.test(x.c)), `時事優先挑滿 2 家，佇列今天不帶：${JSON.stringify({boost:d3&&d3.boost,topic:d3&&d3.topic})}／${f.map(x=>x.c).join('|')}`);
 // 上限調成 3：時事優先 1 家（剩下那家冷凍的），佇列補 2 家
 await pg.evaluate(async()=>{ const b=JSON.parse(localStorage.getItem('topic-boost')); b.perDay=3; await window.Store.setSetting('topic-boost', JSON.stringify(b)); });
 const d4=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 f=await fresh();
 chk(d4 && d4.boost && d4.boost.n===1 && d4.topic && d4.topic.n===2 && f.filter(x=>/佇列/.test(x.c)).length===2, `上限 3：時事優先 1 家，佇列補 2 家：${JSON.stringify({boost:d4&&d4.boost,topic:d4&&d4.topic})}`);

 // 4. 「每天的量」寫出時事優先那一行；按「不要了」清掉
 await pg.evaluate(()=>{ document.querySelector('[data-act="day-load"]').click(); }); await pg.waitForSelector('#editorBody .boost-line');
 const line=(await pg.textContent('#editorBody .boost-line')).replace(/\s+/g,' ');
 chk(/時事優先：「寒流來襲」到 2026\/12\/14/.test(line) && /一天最多 3 家/.test(line) && !/過期的主題/.test(line), `每天的量那個視窗寫出來：${line}`);
 await pg.click('#editorBody .boost-off'); await pg.waitForTimeout(300);
 await pg.locator('.ask-overlay .btn-primary, .ask-overlay button:has-text("確定")').first().click().catch(()=>{}); await pg.waitForTimeout(500);
 chk((await pg.evaluate(()=>window.boostInfo().themes.length))===0 && (await pg.locator('#editorBody .boost-line').count())===0, '按「不要了」：時事優先清掉、那一行不見');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

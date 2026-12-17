// 得標變多、營造廠可能升等（版本 563；使用者 12/17 問還有什麼訊號 →「好，照你說的做」「全部都做」的第 4、7 項）
//   - 找名單合併頁：標「得標變多（…）」「營造廠可能升等（…）」，各一顆篩選籤；不剔除、不改排序
//   - 每日新名單：照挑（不算需求證據，也不剔除）
//   - 名單卡片標 📊／🏗，狀態不改
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9798);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'\ufeff'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('88000001','甲變多工程有限公司'), pcc('88000002','乙升等營造有限公司'), pcc('88000003','丙正常有限公司'), pcc('88000004','丁首次有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:4,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:4}]});
const SURGE=JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',by:{'88000001':[2026,60000000,20000000],'88000004':[2026,12000000,0]}});
const CH=JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{},checked:{},ch:{'88000002':{up:1,upAt:'2026-09',cap:[12000000,22500000],capAt:'2026-09'},'88000003':{up:1,upAt:'2026-09',cap:[12000000,22500000],capAt:'2026-09'}}});
const OF=JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{},wage:{},arrears:{},court:{},fsc:{},presale:{},grants:{}});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 await ctx.route('**/leads/pcc/surge.json*',r=>r.fulfill({status:200,contentType:'application/json',body:SURGE}));
 await ctx.route('**/leads/changes/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:CH}));
 await ctx.route('**/leads/openfun/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:OF}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9798/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');

 // 1. 合併頁：四家照列，甲、丁標得標變多，乙標營造廠可能升等（丙有同樣的增資但不是營造廠，不標）
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const sig=async(name)=>(await pg.locator(`#mix-cards .mix-card:has-text("${name}")`).textContent().catch(()=>'')).replace(/\s+/g,' ');
 const order=async()=>pg.$$eval('#mix-cards .mix-card',a=>a.map(x=>(x.textContent.match(/[甲乙丙丁](變多|升等|正常|首次)/)||[''])[0]).join(','));
 const n=await pg.$$eval('#mix-cards .mix-card',a=>a.length);
 chk(n===4, `合併頁照列 4 家（不剔除）：${n}`);
 chk(/得標變多（2026 年 60,000 仟・前兩年平均的 3 倍）/.test(await sig('甲變多')), `甲標「得標變多（2026 年 60,000 仟・前兩年平均的 3 倍）」：${(await sig('甲變多')).slice(0,140)}`);
 chk(/得標變多（2026 年 12,000 仟・前兩年沒得標）/.test(await sig('丁首次')), `丁標「前兩年沒得標」：${(await sig('丁首次')).slice(0,140)}`);
 chk(/營造廠可能升等（增資到甲等門檻・2026\/9・12,000 → 22,500 仟）/.test(await sig('乙升等')), `乙標「營造廠可能升等」：${(await sig('乙升等')).slice(0,160)}`);
 chk(!/得標變多|可能升等/.test(await sig('丙正常')) && !/可能升等/.test(await sig('甲變多')) && !/得標變多/.test(await sig('乙升等')), '丙沒標、甲乙各只有自己的');
 const chips=await pg.$$eval('#mix-fSig .chip',a=>a.map(x=>x.textContent.replace(/\s+/g,'')).join('|'));
 chk(/得標變多2/.test(chips) && /營造廠可能升等1/.test(chips), `篩選有「得標變多 2」「營造廠可能升等 1」：${chips}`);
 await pg.locator('#mix-fSig .chip',{hasText:/^\s*得標變多/}).click(); await pg.waitForTimeout(400);
 const n2=await pg.$$eval('#mix-cards .mix-card',a=>a.length);
 chk(n2===2, `按「得標變多」剩 2 家：${n2}`);
 await pg.locator('#mix-fSig .chip',{hasText:/^\s*得標變多/}).click(); await pg.waitForTimeout(400);

 // 2. 排序不變：把兩份資料拿掉重開一次，順序一樣
 const before=await order();
 const pg2=await ctx.newPage();
 await ctx.route('**/leads/pcc/surge.json*',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/changes/index.json*',r=>r.fulfill({status:404,body:''}));
 await pg2.goto('http://localhost:9798/index.html'); await pg2.waitForSelector('#dropzone'); await pg2.click('#importer .drawer-close').catch(()=>{});
 await pg2.click('.tab[data-tab="sources"]'); await pg2.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg2.waitForTimeout(800);
 const after=await pg2.$$eval('#mix-cards .mix-card',a=>a.map(x=>(x.textContent.match(/[甲乙丙丁](變多|升等|正常|首次)/)||[''])[0]).join(','));
 chk(before===after && before.split(',').length===4, `有沒有這兩顆籤，合併頁順序一樣：${before} ／ ${after}`);
 await pg2.close();
 await ctx.route('**/leads/pcc/surge.json*',r=>r.fulfill({status:200,contentType:'application/json',body:SURGE}));
 await ctx.route('**/leads/changes/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:CH}));

 // 3. 每日新名單：四家照挑（不剔除）
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>r.company));
 chk(recs.length===4, `四家都挑：${recs.length}`);

 // 4. 名單卡片標 📊／🏗，狀態不改
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(500);
 await pg.waitForSelector('#cards .card .badge-ref',{timeout:5000}).catch(()=>{});
 const card=async(name)=>(await pg.locator(`#cards .card:has-text("${name}")`).textContent().catch(()=>'')).replace(/\s+/g,' ');
 chk(/📊 得標變多（2026 年 60,000 仟・前兩年平均的 3 倍）/.test(await card('甲變多')), `名單上的甲標「📊 得標變多」：${(await card('甲變多')).slice(0,120)}`);
 chk(/🏗 營造廠可能升等（增資到甲等門檻/.test(await card('乙升等')), `名單上的乙標「🏗 營造廠可能升等」：${(await card('乙升等')).slice(0,120)}`);
 chk(!/📊|🏗/.test(await card('丙正常')), '丙沒標');
 const st=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(x=>/甲變多/.test(x.company)); const s=(await window.Store.allStates()).find(x=>x.recordId===r.id)||{}; return JSON.stringify({blocked:!!s.blocked,outcome:s.outcome||''}); });
 chk(/"blocked":false/.test(st), `甲的狀態沒被改：${st}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

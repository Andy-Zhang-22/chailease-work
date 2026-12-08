// 找循環型客戶（版本 476）：動保 5 年內 3 筆以上、分在 2 個年份以上＝「循環借款」；標案半年得標 3 件以上＝「經常得標」。
// 找名單合併頁標出來、多兩個篩選籤；版本 477 起排最前
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9702);
const TODAY='2026-10-05';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const CH=(type,no,tax,name,start,end)=>[type,no,tax,name,'20000001','合迪股份有限公司',start,end,'9000000','新北市新莊區中正路1號','1','','','108/01/01'];
const CHATTEL=csv('案件類別,登記編號,客戶統編,客戶名稱,金主統編,金主名稱,契約起,契約迄,擔保金額,標的物所在地,標的物件數,登記核准日,註銷日,成立日期',[
 CH('動產抵押登記','R1','72000001','常借甲有限公司','2023/03/01','2027/03/01'),
 CH('附條件買賣登記','R2','72000001','常借甲有限公司','2024/06/01','2028/06/01'),
 CH('動產抵押登記','R3','72000001','常借甲有限公司','2025/09/01','2029/09/01'),
 CH('動產抵押變更','R4','72000001','常借甲有限公司','2025/10/01','2029/10/01'),
 // 同一年借三筆＝一次性的大採購，不算循環
 CH('動產抵押登記','S1','72000002','一次乙有限公司','2025/01/01','2029/01/01'),
 CH('動產抵押登記','S2','72000002','一次乙有限公司','2025/02/01','2029/02/01'),
 CH('動產抵押登記','S3','72000002','一次乙有限公司','2025/03/01','2029/03/01'),
 // 太久以前的不算（5 年前）
 CH('動產抵押登記','O1','72000003','很久丙有限公司','2019/01/01','2027/01/01'),
 CH('動產抵押登記','O2','72000003','很久丙有限公司','2020/01/01','2027/01/01'),
 CH('動產抵押登記','O3','72000003','很久丙有限公司','2024/01/01','2028/01/01')]);
const CHIDX={generatedAt:'2026-10-01T02:00:00.000Z',dataThrough:'2026/09/01',total:10,kept:10,files:[{path:'ntpc.csv',rows:10}]};
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 ['72000004','年年得標丁有限公司','公司登記','新北市新莊區中正路4號','02-2222-3333','2026-09-20','清潔勞務','新北市新莊區公所','3000000','4','2026-05-01','A1','108/01/01','20000000',''],
 ['72000006','大標己有限公司','公司登記','新北市新莊區中正路6號','02-2222-3333','2026-09-20','道路工程','新北市政府','25000000','2','2026-07-01','A3','108/01/01','20000000',JSON.stringify([['2026-09-20','道路工程','新北市政府','25000000'],['2026-07-01','排水工程','新北市政府','20000000']])],
 ['72000005','偶爾得標戊有限公司','公司登記','新北市新莊區中正路5號','02-2222-3333','2026-09-20','清潔勞務','新北市新莊區公所','3000000','1','2026-09-20','A2','108/01/01','20000000','']]);
const PCCIDX={generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],days:180,total:3,withPhone:3,latestDate:'2026-09-30',files:[{path:'pcc.csv',rows:3}]};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/chattel/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(CHIDX)}));
 await ctx.route('**/leads/chattel/ntpc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:CHATTEL}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(PCCIDX)}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9702/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(1000);
 const rep=await pg.evaluate(()=>['72000001','72000002','72000003'].map(t=>JSON.stringify(window.Chattel.repeatBorrowOf(t))).join(' '));
 chk(rep==='{"n":3,"years":3} null null', `5 年內 3 筆、分在不同年份才算（變更不算、同一年不算、5 年前不算）：${rep}`);
 const sig=async(name)=>(await pg.locator(`#mix-cards .mix-card:has-text("${name}")`).textContent().catch(()=>'')).replace(/\s+/g,' ');
 chk(/循環借款（5 年 3 筆）/.test(await sig('常借甲')), `卡片標「循環借款」：${(await sig('常借甲')).slice(0,100)}`);
 chk(!/循環借款/.test(await sig('一次乙')) && !/循環借款/.test(await sig('很久丙')), '不算的沒標');
 chk(/經常得標（半年 4 件）/.test(await sig('年年得標丁')) && !/經常得標/.test(await sig('偶爾得標戊')), '半年得標 3 件以上標「經常得標」，1 件的沒標');
 const chips=await pg.$$eval('#mix-fSig .chip',a=>a.map(x=>x.textContent.replace(/\s+/g,'')).join('|'));
 chk(/循環借款1/.test(chips) && /經常得標1/.test(chips), `篩選有「循環借款」「經常得標」兩個籤：${chips}`);
 await pg.locator('#mix-fSig .chip:has-text("循環借款")').click(); await pg.waitForTimeout(300);
 const n=await pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim()).join('|'));
 chk(n==='常借甲有限公司', `按「循環借款」只剩那一家：${n}`);
 // 版本 477（使用者：「讓這兩種客戶排在前面」）：清空篩選後，循環型的兩家排最前
 await pg.locator('#mix-fSig .chip:has-text("循環借款")').click(); await pg.waitForTimeout(300);
 const all=await pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim()));
 chk(all.length>=4 && all.slice(0,2).sort().join('|')==='常借甲有限公司|年年得標丁有限公司', `循環型排最前：${all.join('|')}`);
 chk(await pg.evaluate(()=>window.isRecurringOf({signals:new Set(['經常得標（半年 4 件）'])}) && !window.isRecurringOf({signals:new Set(['剛得標（2026/09）'])})), '只有這兩個訊號算循環型');
 // 版本 478：最近三件不同的標加起來 4,000 萬以上＝營收推估達標（只估下限）
 chk(/營收推估達標（半年得標 45,000 仟）/.test(await sig('大標己')) && !/營收推估達標/.test(await sig('年年得標丁')), `半年得標 40,000 仟以上標「營收推估達標」：${(await sig('大標己')).slice(0,80)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

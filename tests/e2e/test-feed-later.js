// 非必要不給（版本 507；使用者 12/07 看了每天的刪除原因檢視：「3跟4類型的減少挑給我，非必要不給」）：
//   運輸倉儲、母公司是大企業（外國公司在台、上市櫃本身、董事長是上市櫃董事長的關係企業、動保金主是上市櫃非金融公司）
//   不剔除，排到最後：其他合格的挑完了才輪到；挑到的話訪談內容寫「（非必要：…）」
// 版本 511（使用者 12/07「診所名義先維持挑給我，但家數降低」）：名稱有「負責人」的一天最多 1 家，第二家起排最後
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9741);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
// 甲排在最後一列：照原本的順序它最後，這版另外三家排到它後面
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000002','乙通運有限公司'),            // 名稱有通運：運輸倉儲
 pcc('89000003','香港商丙健身有限公司'),      // 外國公司在台：母公司是大企業
 pcc('89000004','丁關係企業有限公司'),        // 董事長是上市櫃董事長：母公司是大企業
 pcc('89000005','己診所負責人王小明'),        // 個人／診所名義：第一家照挑
 pcc('89000006','庚診所負責人李小華'),        // 個人／診所名義第二家：排最後
 pcc('89000001','甲新莊有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:6,withPhone:6,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:6}]});
const LIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',total:1});
const OWNERS=JSON.stringify({'王大明':[{taxId:'89000004',name:'丁關係企業有限公司',invest:false,listed:false}]});
const COMP=csv('市場別,公司代號,公司名稱,公司簡稱,統一編號,產業別',[['上市','9999','戊上市股份有限公司','戊上市','89000009','電子工業']]);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 await ctx.route('**/leads/listed/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LIDX}));
 await ctx.route('**/leads/listed/owners.json*',r=>r.fulfill({status:200,contentType:'application/json',body:OWNERS}));
 await ctx.route('**/leads/listed/companies.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:COMP}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9741/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 // 判斷（稅籍 49～53、行業字、外國公司名稱；上市櫃名單要挑名單時才載，這裡只驗不用名單的）
 const w=await pg.evaluate(()=>[{indCode:'494012'},{indCode:'530011'},{indCode:'464211',name:'某物流有限公司'},{industry:'運輸物流'},{name:'英屬維京群島商某某有限公司'},{name:'美商某某有限公司'},{indCode:'434011',name:'某工程行'},{name:'香港路小吃店'}].map(c=>window.laterWhyOf(c)||'-').join(','));
 chk(w==='運輸倉儲,運輸倉儲,運輸倉儲,運輸倉儲,母公司是大企業,母公司是大企業,-,-', `陸運、快遞、名稱有物流、行業字運輸物流＝運輸倉儲；英屬維京群島商、美商＝母公司是大企業；其他不算：${w}`);
 // 一天 1 家：照原本順序甲在最後，這版甲先挑
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','1'); });
 const d=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 let recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company));
 chk(recs.join('|')==='己診所負責人王小明', `一天 1 家：照原本順序第一家個人名義照挑，另外三家非必要排在後面：${recs.join('|')}`);
 chk(d && d.later && d.later.logistics===1 && d.later.group===2 && d.later.person===1, `回報排最後的：運輸倉儲 1、母公司是大企業 2、個人／診所名義第 2 家起 1：${JSON.stringify(d&&d.later)}`);
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','2'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company).sort());
 chk(recs.includes('甲新莊有限公司') && !recs.includes('庚診所負責人李小華'), `同一天再補（「再補」一次給 2 家）：挑到甲，第二家個人名義沒挑（今天已經有一家）：${recs.join('|')}`);
 // 沒別家可挑時照樣補，訪談內容寫「非必要」
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','3'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const notes=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)&&!/^(甲|己)/.test(x.company)).map(x=>x.notesRaw||''));
 chk(notes.length===4 && notes.every(n=>/（非必要：(運輸倉儲|母公司是大企業|個人／診所名義)）/.test(n)), `其他合格的挑完了才補，訪談內容寫「非必要」：${notes.length} 家`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

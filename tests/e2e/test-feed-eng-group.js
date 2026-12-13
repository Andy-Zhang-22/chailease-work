// 版本 534（使用者 12/08 看了刪除原因檢視「都做」）：
//   1. 工程、營造、裝潢類一天最多 3 家，第 4 家起跟「非必要」一樣排最後
//   2. 後台挑名單時查董監事：代表上市櫃公司或外國公司（不含境外控股）的換掉，補下一家
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9743);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000011','工一有限公司'), pcc('89000012','工二有限公司'), pcc('89000013','工三有限公司'), pcc('89000014','工四有限公司'),   // 稅籍室內裝潢工程
 pcc('89000005','壬子公司有限公司'),   // 董監事代表上市櫃公司：換掉
 pcc('89000006','癸境外有限公司'),     // 董監事是薩摩亞商（境外控股）：照挑
 pcc('89000001','甲新莊有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:7,withPhone:7,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:7}]});
const TAXIND=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',total:4,names:{'434011':'室內裝潢工程'},by:{'89000011':'434011','89000012':'434011','89000013':'434011','89000014':'434011'}});
const LIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',total:1});
const COMP=csv('市場別,公司代號,公司名稱,公司簡稱,統一編號,產業別',[['上櫃','9998','戊上櫃股份有限公司','戊上櫃','89000009','電子工業']]);
const G0V={'89000005':[{'所代表法人':[89000009,'戊上櫃股份有限公司']}],'89000006':[{'所代表法人':[0,'薩摩亞商某某控股有限公司']}]};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('new-quota-rev','451');}catch(e){} window.__feedGroupCheck=true;});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 await ctx.route('**/leads/taxind/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:TAXIND}));
 await ctx.route('**/leads/listed/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LIDX}));
 await ctx.route('**/leads/listed/owners.json*',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
 await ctx.route('**/leads/listed/companies.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:COMP}));
 const asked=[];
 await ctx.route('https://company.g0v.ronny.tw/**',r=>{ const id=r.request().url().split('/').pop(); asked.push(id);
   r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({data:{'公司名稱':'某公司','董監事名單':G0V[id]||[]}})}); });
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9743/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 const d=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company.replace(/有限公司$/,'')).sort().join('|'));
 chk(recs==='工一|工三|工二|甲新莊|癸境外', `一天 5 家：工程類前 3 家、境外控股的癸照挑；工四（第 4 家工程）排後面、壬（董監事代表上櫃公司）換成甲：${recs}`);
 chk(d && d.later && d.later.eng===1 && d.later.groupReg===1, `回報：工程類第 4 家起 1、查董監事換掉 1：${JSON.stringify(d&&d.later)}`);
 chk(asked.includes('89000005'), `有查董監事：${asked.join(',')}`);
 // 同一天再補 1 家：工程類今天已經 3 家，工四照舊排後面，挑到壬（非必要）
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','1'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const two=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)&&/^(工四|壬)/.test(x.company)).map(x=>x.company.slice(0,2)+(/非必要/.test(x.notesRaw||'')?'*':'')).join('|'));
 chk(/^(工四\*|壬子\*)$/.test(two), `再補：只剩非必要的，挑到的寫「非必要」：${two}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

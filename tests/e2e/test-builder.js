// 版本 663（使用者 12/25 講中租企金的組別分工：一般組不能做有甲、乙、丙營造牌的公司，除非客戶另有一家沒有營造牌的公司 →「好啊」）：
//   商工登記的所營事業有 E101011 綜合營造業的＝有營造牌。每日新名單排到所有人後面；名單池、主力名單的卡片與詳細頁標「🚧 有營造牌」。
//   不看公司名稱（名稱有營造、但沒登記綜合營造業的不標）；不改狀態、不動下次聯絡日。全部假資料。
// 版本 668（使用者 12/26「2可以做」）：每日新名單從排最後改成不挑；名單池照列但排到最後。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9663);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000021','甲牌有限公司'),       // 每月查好的那份記了有綜合營造業：排最後
 pcc('89000022','乙牌有限公司'),       // 那份沒有，後台挑之前查商工登記才看到：換掉
 pcc('89000023','丙營造有限公司'),     // 名稱有營造，但沒登記綜合營造業：不標、照挑
 pcc('89000024','丁專業有限公司'),     // 專業營造業（E103…）、土木包工業（E102011）不算：照挑
 pcc('89000025','戊一般有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:5,withPhone:5,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:5}]});
const CH=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',counts:{},checked:{},ch:{},bd:{'89000021':1,'89000031':1}});
const G0V={'89000022':[['E101011','綜合營造業'],['F111090','建材批發業']],'89000024':[['E103011','鋼構工程專業營造業'],['E102011','土木包工業']],'89000023':[['E801010','室內裝潢業']],
 '89000032':[['E101011','綜合營造業']],'89000033':[['I301010','資訊軟體服務業']]};
const one=(name,tax)=>csv('公司名稱,統編,電話,地址(至少填到行政區/路名),下次聯絡日',[[name,tax,'02-2990-1234','新北市新莊區中正路1號','2026/12/10']]);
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
 await ctx.route('**/leads/changes/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:CH}));
 const asked=[];
 await ctx.route('https://company.g0v.ronny.tw/**',r=>{ const id=r.request().url().split('/').pop(); asked.push(id);
   r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({data:{'公司名稱':'某公司','董監事名單':[],'所營事業資料':G0V[id]||[]}})}); });
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9663/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');

 // 1. 名單池：五家照列（不剔除、順序不因營造牌而變），只有甲標「🚧 有營造牌」
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const cards=await pg.$$eval('#mix-cards .mix-card',a=>a.map(x=>({n:(x.querySelector('.card-name')||x).textContent.trim().slice(0,2),b:(x.querySelector('.badge-builder')||{}).textContent||''})));
 chk(cards.length===5 && cards[4].n==='甲牌', `名單池照列 5 家，有營造牌的甲排最後：${cards.map(c=>c.n).join()}`);
 chk(cards.filter(c=>c.b).map(c=>c.n).join()==='甲牌' && /🚧 有營造牌・一般組不能做/.test(cards.find(c=>c.n==='甲牌').b), `只有甲牌標「🚧 有營造牌・一般組不能做」（名稱有營造的丙不標）：${JSON.stringify(cards)}`);

 // 2. 每日新名單：一天 3 家＝丙、丁、戊；甲（每月那份）排最後，乙（挑之前查商工登記）換掉
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','3'); });
 const d=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company.slice(0,2)).sort().join('|'));
 chk(recs==='丁專|丙營|戊一', `挑到丙、丁、戊；有營造牌的甲、乙沒挑：${recs}`);
 chk(d && d.excluded && d.excluded.builder===1 && d.later.builderReg===1, `回報：有營造牌不挑 1、查商工登記換掉 1：${JSON.stringify(d&&[d.excluded.builder,d.later])}`);
 chk(asked.includes('89000022'), `挑之前有查商工登記：${asked.join(',')}`);
 // 再補 2 家：只剩有營造牌的，不挑（版本 668；原本是其他挑完才輪到）
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','2'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const two=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)&&/^(甲牌|乙牌)/.test(x.company)).map(x=>x.company.slice(0,2)+(/（非必要：有營造牌，一般組不能做，除非老闆另有一家沒有營造牌的公司）/.test(x.notesRaw||'')?'*':'')).sort().join('|'));
 chk(two==='', `版本 668：其他挑完了也不挑有營造牌的：${two}`);

 // 3. 主力名單：自己匯入的公司——每月那份有記的馬上標；沒記的查商工登記後標；下次聯絡日、狀態不動
 await pg.evaluate(()=>{ window.__parentHint=true; });
 const add=async(file,text)=>{ await pg.evaluate(async({file,text})=>{ await window.importQuiet(new File([text],file,{type:'text/csv'})); },{file,text}); await pg.waitForTimeout(600); };
 await add('主力一.csv',one('己牌有限公司','89000031'));
 await add('主力二.csv',one('庚牌有限公司','89000032'));
 await add('主力三.csv',one('辛軟體有限公司','89000033'));
 const v0=await pg.evaluate(()=>Object.fromEntries(window.customerViews().filter(v=>/^[己庚辛]/.test(v.company)).map(v=>[v.company.slice(0,1),{b:!!v.builder,n:v.nextDate,blocked:!!v.blocked}])));
 chk(v0['己'].b && !v0['庚'].b && !v0['辛'].b, `每月那份有記的己馬上標，庚、辛還沒查：${JSON.stringify(v0)}`);
 await pg.evaluate(()=>window.refreshCorps()); await pg.waitForTimeout(600);
 const v1=await pg.evaluate(()=>Object.fromEntries(window.customerViews().filter(v=>/^[己庚辛]/.test(v.company)).map(v=>[v.company.slice(0,1),{b:!!v.builder,n:v.nextDate,blocked:!!v.blocked,st:v.status||''}])));
 chk(v1['己'].b && v1['庚'].b && !v1['辛'].b, `查過商工登記後庚也標、辛（軟體業）不標：${JSON.stringify(v1)}`);
 chk(['己','庚','辛'].every(k=>v1[k].n===v0[k].n && !v1[k].blocked), '只是提醒：下次聯絡日沒動、沒有被標禁止推廣');
 const n0=asked.length; await pg.evaluate(()=>window.refreshCorps()); await pg.waitForTimeout(300);
 chk(asked.length===n0, `查過的 90 天內不重查：${asked.length-n0}`);
 await pg.click('.tab[data-tab="list"]').catch(()=>{}); await pg.evaluate(()=>{ const all=document.querySelector('[data-view="all"]'); if(all) all.click(); }); await pg.waitForTimeout(500);
 const badge=await pg.$$eval('.badge-builder',a=>a.filter(x=>x.offsetParent).map(x=>x.textContent).join('|'));
 chk(/🚧 有營造牌/.test(badge), `主力名單卡片看得到「🚧 有營造牌」：${badge.slice(0,80)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

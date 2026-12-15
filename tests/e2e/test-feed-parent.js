// 版本 554（使用者 12/11 看了刪除原因檢視「好」）：
//   1. 董監事代表的公司成立 15 年以上（母公司是老公司）的排最後、換下一家
//   2. 每晚上網查到母公司是上市櫃（web-check parent=listed）的排最後
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9747);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000021','子老母有限公司'),     // 董事代表 2013 年成立的公司（13 年，版本 559 的線是 12 年）：換掉
 pcc('89000022','丑新母有限公司'),     // 董事代表 2020 年成立的公司：照挑
 pcc('89000023','寅網查有限公司'),     // web-check 查到母公司上市櫃：排最後
 pcc('89000001','甲新莊有限公司'), pcc('89000002','乙新莊有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:5,withPhone:5,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:5}]});
const LIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',total:1});
const COMP=csv('市場別,公司代號,公司名稱,公司簡稱,統一編號,產業別',[['上櫃','9998','戊上櫃股份有限公司','戊上櫃','89000009','電子工業']]);
const G0V={'89000021':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000031,'老母股份有限公司']}]},
 '89000022':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000032,'新母股份有限公司']}]},
 '89000031':{'公司名稱':'老母股份有限公司','核准設立日期':{year:2013,month:5,day:1},'董監事名單':[]},
 '89000032':{'公司名稱':'新母股份有限公司','核准設立日期':{year:2020,month:5,day:1},'董監事名單':[]}};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('new-quota-rev','451'); localStorage.setItem('feed-pause','0');
   localStorage.setItem('web-check',JSON.stringify({at:1,by:{'89000023':{ok:true,what:'某上櫃公司的子公司',opener:'',src:[],parent:'listed',at:1}}}));}catch(e){} window.__feedGroupCheck=true;});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 await ctx.route('**/leads/listed/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LIDX}));
 await ctx.route('**/leads/listed/owners.json*',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
 await ctx.route('**/leads/listed/companies.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:COMP}));
 const asked=[];
 await ctx.route('https://company.g0v.ronny.tw/**',r=>{ const id=r.request().url().split('/').pop(); asked.push(id);
   r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({data:G0V[id]||{'公司名稱':'某公司','董監事名單':[]}})}); });
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9747/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 chk(await pg.evaluate(()=>window.laterWhyOf({key:'89000023',name:'寅網查有限公司'}))==='母公司是大企業', 'web-check parent=listed → 母公司是大企業');
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','3'); });
 const d=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company.replace(/有限公司$/,'')).sort().join('|'));
 chk(recs==='丑新母|乙新莊|甲新莊', `一天 3 家：母公司老的子、網查母公司上市櫃的寅排後面：${recs}`);
 chk(d && d.later && d.later.groupOld===1 && d.later.group>=1, `回報：查董監事換掉老母公司 1、母公司是大企業有算到網查那家：${JSON.stringify(d&&d.later)}`);
 chk(asked.includes('89000031') && asked.includes('89000032'), `有查母公司成立年：${asked.join(',')}`);
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','1'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const two=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)&&/^(子老母|寅網查)/.test(x.company)).map(x=>x.company.slice(0,1)+':'+((x.notesRaw||'').match(/非必要：[^）]+/)||[''])[0]).join('|'));
 chk(/^(子:非必要：母公司是老公司|寅:非必要：母公司是大企業)$/.test(two), `再補：挑到的寫「非必要」與原因：${two}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

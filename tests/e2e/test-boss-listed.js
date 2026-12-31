// 版本 765（使用者 2026/12/31 自己加了兩家又刪掉，寫「負責人是上櫃公司…的老闆」→「好」）：
//   負責人是上市櫃董事長的公司，名單池的卡片、自己加進來的公司卡片與詳細頁標「🏢 負責人是上市櫃老闆」。
//   只是提醒：名單池順序不變、不改狀態；不是自己加的不標。全部假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9765);
const TODAY='2026-12-01';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000051','甲同老闆有限公司'),   // 負責人是上櫃公司董事長
 pcc('89000052','乙一般有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:2,withPhone:2,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:2}]});
const LIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',total:1});
const COMP=csv('市場別,公司代號,公司名稱,公司簡稱,統一編號,產業別,董事長',[['上櫃','9998','戊上櫃股份有限公司','戊上櫃','89000009','電子工業','王大明']]);
const OWN=JSON.stringify({'王大明':[{taxId:'89000051',name:'甲同老闆有限公司',invest:false,listed:false},{taxId:'89000053',name:'丙同老闆有限公司',invest:false,listed:false},{taxId:'89000054',name:'丁同老闆有限公司',invest:false,listed:false}]});
const one=(name,tax)=>csv('公司名稱,統編,電話,地址(至少填到行政區/路名),下次聯絡日',[[name,tax,'02-2990-1234','新北市新莊區中正路1號','2026/12/10']]);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block',deviceScaleFactor:process.env.SHOT?2:1});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 await ctx.route('**/leads/listed/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LIDX}));
 await ctx.route('**/leads/listed/owners.json*',r=>r.fulfill({status:200,contentType:'application/json',body:OWN}));
 await ctx.route('**/leads/listed/companies.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:COMP}));
 await ctx.route(/company\.g0v\.ronny\.tw|twcompany\.openfun\.app/,r=>r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({data:{'公司名稱':'某公司','董監事名單':[]}})}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9765/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');

 // 1. 名單池：加之前就看得到；兩家都照列、順序不變
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const cards=await pg.$$eval('#mix-cards .mix-card',a=>a.map(x=>({n:(x.querySelector('.card-name')||x).textContent.trim().slice(0,1),b:(x.querySelector('.badge-boss-listed')||{}).textContent||'',t:(x.querySelector('.badge-boss-listed')||{title:''}).title})));
 chk(cards.length===2 && cards.map(c=>c.n).join('')==='甲乙', `名單池兩家照列、順序不變：${cards.map(c=>c.n).join()}`);
 chk(cards[0].b==='🏢 負責人是上市櫃老闆（戊上櫃）' && !cards[1].b, `只有甲標出來：${JSON.stringify(cards.map(c=>c.b))}`);
 chk(/同名同姓/.test(cards[0].t) && /9998/.test(cards[0].t), `提示寫是哪一家、用姓名對的：${cards[0].t}`);
 if(process.env.SHOT){ const c=await pg.$('#mix-cards .mix-card'); await c.screenshot({path:process.env.SHOT+'/名單池.png'}); }

 // 2. 主力名單：自己加的標；不是自己加的不標；狀態、下次聯絡日不動
 const add=async(file,text)=>{ await pg.evaluate(async({file,text})=>{ await window.importQuiet(new File([text],file,{type:'text/csv'})); },{file,text}); await pg.waitForTimeout(600); };
 await add('出進口廠商-2026-12-01-1家.csv',one('丙同老闆有限公司','89000053'));
 await add('主力.csv',one('丁同老闆有限公司','89000054'));
 await add('登記清冊-2026-12-01-1家.csv',one('己一般有限公司','89000055'));
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(2800);
 const rows=await pg.evaluate(()=>['丙','丁','己'].map(n=>{ const nm=[...document.querySelectorAll('body *')].find(x=>x.offsetParent&&x.children.length===0&&x.textContent.trim().startsWith(n)&&/有限公司/.test(x.textContent)); let c=nm; while(c&&c.parentElement&&(c.parentElement.textContent.match(/有限公司/g)||[]).length===1) c=c.parentElement; return {n,found:!!nm&&!!c,b:c&&c.querySelector('.badge-boss-listed')?c.querySelector('.badge-boss-listed').textContent:''}; }));
 chk(rows.every(r=>r.found), `三家都在名單上看得到：${JSON.stringify(rows)}`);
 const by=Object.fromEntries(rows.map(r=>[r.n,r.b]));
 chk(by['丙']==='🏢 負責人是上市櫃老闆（戊上櫃）', `自己加的丙標出來：${JSON.stringify(by)}`);
 chk(by['丁']==='' && by['己']==='', `不是自己加的丁、負責人不是上市櫃老闆的己不標：${JSON.stringify(by)}`);
 const vs=await pg.evaluate(()=>window.customerViews().filter(v=>/^[丙丁己]/.test(v.company)).map(v=>({n:v.nextDate,blocked:!!v.blocked,o:v.outcome||''})));
 chk(vs.length===3 && vs.every(v=>v.n==='2026-12-10'&&!v.blocked), `只是提醒：下次聯絡日、狀態沒動：${JSON.stringify(vs)}`);
 if(process.env.SHOT){ const c=await pg.evaluateHandle(()=>{ let c=[...document.querySelectorAll('.badge-boss-listed')].find(x=>x.offsetParent); while(c.parentElement&&(c.parentElement.textContent.match(/有限公司/g)||[]).length===1) c=c.parentElement; return c; }); await c.asElement().screenshot({path:process.env.SHOT+'/自己加的.png'}); }
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

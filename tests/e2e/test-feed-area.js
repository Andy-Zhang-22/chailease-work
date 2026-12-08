// 版本 470（使用者 12/03：「為甚麼都沒有我本命區的名單?」→「改本命區的，不夠時改以鄰近的為主」）：
// 每日新名單先挑我的分公司行銷區的（新莊分公司：樹林、三重、新莊、泰山、林口、蘆洲、五股、八里＋共同區淡水），
// 不夠才補鄰近分公司的（新北、城北、桃園），再不夠才是其他；同一區裡照原本的順序（需求證據 → 成立 2～7 年 → 手機）。
// 以前分公司遠近排在第六順位：外區有補助、年輕又有手機的會排在本命區前面。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9654);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 剛得標（需求證據第二層）五家：外區的甲、鄰近的乙條件最好（成立 4 年＋手機）；本命區的丙、丁成立 8 年、只有市話；戊在鄰近的城北
const pcc=(tax,name,addr,tel,founded)=>[tax,name,'公司登記',addr,tel,'2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),founded,'20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('86000001','甲外區得標有限公司','臺北市大安區信義路1號','0922-333-444','111/03/01'),
 pcc('86000002','乙鄰近得標有限公司','新北市板橋區文化路2號','0933-444-555','111/03/01'),
 pcc('86000003','丙本命得標有限公司','新北市新莊區中正路3號','02-0000-1234','107/03/01'),
 pcc('86000004','丁本命得標有限公司','新北市三重區重新路4號','02-0000-5678','107/03/01'),
 pcc('86000005','戊鄰近得標有限公司','臺北市士林區中正路5號','02-0000-4321','107/03/01')]);
// 剛做進出口（需求證據最後一層）：本命區的己——證據比鄰近的得標弱，但在自己的區，還是先挑
const TRADE=csv('統編,名稱,英文名稱,地址,代表人,電話,傳真,原始登記日期,核發日期,進口,出口,成立日期,資本額',[
 ['86000006','己本命貿易有限公司','','新北市泰山區明志路6號','','02-0000-8765','','2026/10/15','2026/10/15','Y','Y','107/10/01','20000000']]);
// 剛拿到研發補助（需求證據第一層）：外區的庚——證據最強，以前會排第一
const IND=csv('統編,名稱,類別,地址,資本額,實收資本額,首見年月,設立日期,組織別,行業代號,行業,電話,場所,新場所年月,新場所,建照年月,建照用途,建照造價,建照種類,建照地址,補助年月,補助金額,補助計畫,補助來源',[
 ['86000007','庚外區補助有限公司','研發補助','臺北市中正區重慶南路7號','20000000','','202610','111/03/01','有限公司','259900','其他金屬製品製造','0955-666-777','','','','','','','','','202611','800000','檢測設備開發','SBIR']]);
const IDX=(f,n,extra)=>JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市','臺北市'],months:24,total:n,withPhone:n,recent:n,latestYm:'2026/11',files:[{path:f,rows:n}],...extra});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('new-quota-rev','451');
   localStorage.setItem('web-check',JSON.stringify({at:1,by:{'86000006':{ok:true,what:'假貿易公司',opener:'',src:[],at:1}}}));   // 版本 537：只剛做進出口的小公司會排最後；己已經上網查到，照原本順序
 }catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('pcc.csv',5,{days:180,latestDate:'2026-11-20'})}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 await ctx.route('**/leads/trade/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('trade.csv',1)}));
 await ctx.route('**/leads/trade/trade.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:TRADE}));
 await ctx.route('**/leads/industry/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('industry.csv',1,{baseline:'202610',newTotal:0,newSiteTotal:0,byKind:{研發補助:1}})}));
 await ctx.route('**/leads/industry/industry.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:IND}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9654/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','3'); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 // 各份清冊第一次要下載：先讓它們載好，第一次挑才看得到全部的候選
 let prev=[];
 for(let i=0;i<14;i++){ prev=await pg.evaluate(async()=>(await window.mergedFeedPreview()).map(c=>c.name.replace(/有限公司$/,''))); if(prev.length>=7) break; await pg.waitForTimeout(500); }
 const short=(a)=>a.map(x=>x.replace(/有限公司$/,''));
 const fresh=async()=>short(await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>r.company)));

 // 0. 找名單合併頁的順序不動：證據最強的外區補助（庚）還是第一，外區年輕有手機的甲排在本命區的丙、丁前面
 chk(prev.length===7 && prev[0]==='庚外區補助' && prev.indexOf('甲外區得標')<prev.indexOf('丙本命得標'), `合併頁（揉合後的排名）照舊是證據、成立年、手機優先：${prev.join('|')}`);

 // 1. 第一輪（額度 3）：本命區的三家全進來——連證據最弱的己（剛做進出口）也排在外區的補助、鄰近的得標前面
 // （名單是空的時候網站不自動餵，所以這支都用「再補」那條路）
 const d1=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 let f=await fresh();
 chk(d1 && d1.picked===3 && f.slice().sort().join('|')==='丁本命得標|丙本命得標|己本命貿易', `額度 3：本命區的三家先挑（丙、丁、己），外區的補助、鄰近的得標都還沒輪到：${f.join('|')}`);
 chk(d1 && JSON.stringify(d1.area)==='[3,0,0]', `回報裡算得出各區幾家（本命區、鄰近、其他）：${JSON.stringify(d1&&d1.area)}`);

 // 2. 再補（3 家）：本命區挑完了，先補鄰近分公司的兩家（乙、戊），剩下一個名額才給外區——外區裡照舊是證據最強的庚
 const d2=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 f=await fresh();
 const second=f.filter(x=>!/本命/.test(x)).sort().join('|');
 chk(d2 && d2.picked===3 && second==='乙鄰近得標|庚外區補助|戊鄰近得標', `本命區不夠時以鄰近的為主：鄰近的乙、戊先進來，最後一個名額才是外區的庚（補助）：${second}`);
 chk(d2 && JSON.stringify(d2.area)==='[0,2,1]', `這一輪：本命區 0、鄰近 2、其他 1：${JSON.stringify(d2&&d2.area)}`);

 // 3. 再補：只剩外區的甲，照樣補得到（是排序不是門檻，額度一定補滿）
 const d3=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(600);
 f=await fresh();
 chk(d3 && d3.picked===1 && f.length===7 && f.includes('甲外區得標'), `都挑完了才輪到外區的甲，沒有被濾掉：${f.join('|')}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

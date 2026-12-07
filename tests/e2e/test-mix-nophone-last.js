// 版本 512（使用者 12/07：「剛買或租的廠房、辦公室、工廠名單很多沒電話」）：找名單合併頁按了剛買廠房、剛租廠房、
// 剛搬進新租辦公室、剛買辦公室／廠辦這四顆籤，有電話的照日期排在前面，沒電話的照日期排在最後；底下那行寫「沒電話的排最後」。
// 按別的籤（例如剛得標）照舊只看日期。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9671);
const TODAY='2026-12-07';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 四家剛租廠房：甲最近起租（2026/10）但沒電話、乙 2026/08 有電話、丙 2026/05 有電話、丁 2026/03 沒電話
const FAC=csv('統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態,租廠年月,租廠月租,租廠型態',[
 ['86000001','甲租廠有限公司','新北市新莊區中正路1號','25','金屬製品製造業','112/03/01','202611','','20000000','金屬模具','有限公司','1','','','','202610','150000','工廠'],
 ['86000002','乙租廠有限公司','新北市新莊區中正路2號','25','金屬製品製造業','112/03/01','202609','02-0000-1234','20000000','金屬模具','有限公司','1','','','','202608','150000','工廠'],
 ['86000003','丙租廠有限公司','新北市新莊區中正路3號','25','金屬製品製造業','112/03/01','202606','02-0000-5678','20000000','金屬模具','有限公司','1','','','','202605','150000','工廠'],
 ['86000004','丁租廠有限公司','新北市新莊區中正路4號','25','金屬製品製造業','112/03/01','202604','','20000000','金屬模具','有限公司','1','','','','202603','150000','工廠']]);
const FIDX=JSON.stringify({generatedAt:'2026-12-06T20:00:00.000Z',cities:['新北市'],months:12,total:4,withPhone:2,rented:4,rentedMonths:36,latestYm:'2026/11',byYm:{},files:[{path:'factory.csv',rows:4}]});
// 對照組：兩家得標，戊最近得標但沒電話——按「剛得標」時照舊只看日期
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 ['86000005','戊得標有限公司','公司登記','新北市新莊區中正路5號','','2026-11-25','設備採購','某局','5000000','1','2026-11-25','1151125-1','112/03/01','20000000'],
 ['86000006','己得標有限公司','公司登記','新北市新莊區中正路6號','02-0000-4321','2026-11-05','設備採購','某局','5000000','1','2026-11-05','1151105-1','112/03/01','20000000']]);
const PIDX=JSON.stringify({generatedAt:'2026-12-06T20:00:00.000Z',cities:['新北市'],days:180,total:2,withPhone:1,latestDate:'2026-11-25',files:[{path:'pcc.csv',rows:2}]});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/factory/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:FIDX}));
 await ctx.route('**/leads/factory/factory.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:FAC}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:PIDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9671/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const names=async()=>pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim().replace(/有限公司.*$/,'')));
 const countLine=async()=>(await pg.textContent('#mix-count')).replace(/\s+/g,' ');

 // 1. 按「剛租廠房」：有電話的乙（08）→ 丙（05），沒電話的甲（10）→ 丁（03）排最後
 await pg.locator('#mix-fSig .chip',{hasText:'剛租廠房'}).click(); await pg.waitForTimeout(300);
 let n=await names();
 chk(n.join('|')==='乙租廠|丙租廠|甲租廠|丁租廠', `按「剛租廠房」：有電話的照日期在前、沒電話的照日期在後：${n.join('|')}`);
 chk(/照日期從新到舊排，沒電話的排最後/.test(await countLine()), `底下那行寫「沒電話的排最後」：${await countLine()}`);

 // 2. 清掉、改按「剛得標」：照舊只看日期，沒電話的戊（最近得標）還是排第一
 await pg.click('#mix-reset'); await pg.waitForTimeout(300);
 await pg.locator('#mix-fSig .chip',{hasText:'剛得標'}).click(); await pg.waitForTimeout(300);
 n=await names();
 chk(n[0]==='戊得標' && !/沒電話的排最後/.test(await countLine()), `按「剛得標」：照舊只看日期：${n.join('|')}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

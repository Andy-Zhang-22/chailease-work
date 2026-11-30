// 版本 460（使用者 11/30：「像是剛得標這種的，明顯可以看出時間序的名單，都幫我預設從日期最近期到最早來看」）：
// 找名單合併頁按了有日期的訊號或來源（剛得標、政府標案得標…），就照那份名單的日期從新到舊排；同一天的照原本的順序；
// 什麼都沒按時照原本的順序（跟每日新名單同一套）；底下那行寫「照日期從新到舊排」。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9652);
const TODAY='2026-12-01';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 四家得標：甲最早得標（11/05）但成立 4 年又有手機，原本的順序會排前面；乙最近（11/25）；丙、丁同一天（11/15）
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 ['85000001','甲得標有限公司','公司登記','新北市新莊區中正路1號','0922-333-444','2026-11-05','設備採購','某局','5000000','1','2026-11-05','1151105-1','111/03/01','20000000'],
 ['85000002','乙得標有限公司','公司登記','新北市新莊區中正路2號','02-0000-1234','2026-11-25','設備採購','某局','5000000','1','2026-11-25','1151125-1','107/03/01','20000000'],
 ['85000003','丙得標有限公司','公司登記','新北市新莊區中正路3號','02-0000-5678','2026-11-15','設備採購','某局','5000000','1','2026-11-15','1151115-1','107/03/01','20000000'],
 ['85000004','丁得標有限公司','公司登記','新北市新莊區中正路4號','02-0000-4321','2026-11-15','設備採購','某局','5000000','1','2026-11-15','1151115-2','107/03/01','20000000']]);
// 另一份名單（剛開始請人）：戊只在這一份，日期是 2026/11；沒有得標
const NHI=csv('統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額',[
 ['85000009','戊請人有限公司','新北市新莊區中正路9號','2939','機械設備製造業','109/03/01','202611','02-0000-8765','20000000']]);
const PIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:4,latestDate:'2026-11-25',files:[{path:'pcc.csv',rows:4}]});
const NIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],months:24,total:1,withPhone:1,recent:1,latestYm:'2026/11',files:[{path:'nhi.csv',rows:1}]});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:PIDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:NIDX}));
 await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NHI}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9652/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const names=async()=>pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim().replace(/有限公司.*$/,'')));
 const countLine=async()=>(await pg.textContent('#mix-count')).replace(/\s+/g,' ');
 const won=(a)=>a.filter(x=>/得標$/.test(x));

 // 0. 什麼都沒按：照原本的順序（成立 2～7 年又有手機的甲在得標的四家裡排最前），不寫「照日期」
 const base=await names();
 chk(base.length===5 && won(base)[0]==='甲得標' && !/照日期/.test(await countLine()), `什麼都沒按：照原本的順序，沒有「照日期」：${base.join('|')}`);
 const cd=won(base).filter(x=>/^[丙丁]/.test(x));   // 丙、丁原本誰先（同一天的要照這個順序）

 // 1. 按訊號「剛得標」：照決標日從新到舊——乙（11/25）→ 丙丁（11/15，照原本的先後）→ 甲（11/05）
 await pg.locator('#mix-fSig .chip',{hasText:'剛得標'}).click(); await pg.waitForTimeout(300);
 let n=await names();
 chk(n.join('|')===['乙得標',...cd,'甲得標'].join('|'), `按「剛得標」：最近得標的排最前、同一天的照原本的順序：${n.join('|')}`);
 chk(/照日期從新到舊排/.test(await countLine()), `底下那行寫出來：${await countLine()}`);

 // 2. 清掉 → 回到原本的順序
 await pg.click('#mix-reset'); await pg.waitForTimeout(300);
 n=await names();
 chk(n.join('|')===base.join('|') && !/照日期/.test(await countLine()), `清除篩選：回到原本的順序：${n.join('|')}`);

 // 3. 按來源「政府標案得標」：一樣照決標日排
 await pg.locator('#mix-fSrc .chip',{hasText:'政府標案得標'}).click(); await pg.waitForTimeout(300);
 n=await names();
 chk(n.join('|')===['乙得標',...cd,'甲得標'].join('|'), `按來源「政府標案得標」：一樣照決標日從新到舊：${n.join('|')}`);
 // 再加來源「剛開始請人」（或）：戊的日期是 2026/11（只有月份）——排在同月有日期的後面，五家都在
 await pg.locator('#mix-fSrc .chip',{hasText:'剛開始請人'}).click(); await pg.waitForTimeout(300);
 n=await names();
 chk(n.length===5 && n[0]==='乙得標' && n[4]==='戊請人', `兩份來源一起看：有日的在前、只有月份的排同月最後：${n.join('|')}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

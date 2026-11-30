// 版本 460（使用者 11/30：「好你幫我多做一個時事的篩選」）：找名單合併頁多一組「時事」篩選——
// 設定 topic-boost 有有效的主題時，篩選多一組「時事」，一個主題一顆籤（旁邊是對得上的家數）；按了只列對得上的，卡片上有「時事（主題）」；
// 過期的主題不出現；沒有主題時整組不出現；主題清掉後，記住的篩選不會卡住。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9651);
const TODAY='2026-12-01';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 兩家做冷凍設備的（行業對得上）、一家公司名有「雲端」的（名稱對得上）、一家做服裝的（都對不上）
const NHI=csv('統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額',[
 ['84000001','甲冷凍設備有限公司','新北市新莊區中正路1號','2939','冷凍空調設備製造業','109/03/01','202611','02-0000-1234','20000000'],
 ['84000002','乙冷凍工程有限公司','新北市新莊區中正路2號','4332','冷凍、空調及管道工程業','108/03/01','202611','','30000000'],
 ['84000003','丙雲端有限公司','新北市板橋區文化路3號','4552','服裝及其配件批發業','110/03/01','202611','02-0000-4321','15000000'],
 ['84000004','丁服裝有限公司','新北市新莊區中正路4號','4552','服裝及其配件批發業','109/03/01','202611','02-0000-8765','20000000']]);
const IDX=(f,n)=>JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],months:24,total:n,withPhone:n,recent:n,latestYm:'2026/11',files:[{path:f,rows:n}]});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('nhi.csv',4)}));
 await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NHI}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9651/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const names=async()=>pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim()));
 const chipsOf=async()=>pg.$$eval('#mix-fTopic .chip',a=>a.map(x=>x.textContent.trim()));
 const toList=async()=>{ await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(200); };
 const toMix=async()=>{ await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(600); };

 // 0. 沒有時事主題：整組不出現，四家都列
 await toMix();
 chk(await pg.$eval('#mix-gTopic',e=>e.hidden) && (await names()).length===4, `沒有時事主題：篩選沒有「時事」這一組，四家都列：${(await names()).join('|')}`);

 // 1. 設了兩個有效的主題＋一個過期的：出現兩顆籤、家數對
 await pg.evaluate(async()=>{ await window.Store.setSetting('topic-boost', JSON.stringify({at:Date.now(),perDay:5,themes:[
   {topic:'寒流來襲',re:'冷凍|空調',until:'2026-12-14'},{topic:'雲端擴建',re:'雲端|伺服器',until:'2026-12-14'},{topic:'過期的主題',re:'服裝',until:'2026-11-30'}]})); });
 await toList(); await toMix();
 const chips=await chipsOf();
 chk(!(await pg.$eval('#mix-gTopic',e=>e.hidden)) && chips.length===2 && /^寒流來襲\s*2$/.test(chips[0]) && /^雲端擴建\s*1$/.test(chips[1]), `有效的主題一個一顆籤、旁邊是對得上的家數，過期的不出現：${chips.join(' ／ ')}`);
 const badges=await pg.$$eval('#mix-cards .mix-card',a=>a.map(x=>[x.querySelector('.card-name').textContent.trim(),(x.querySelector('.badge-topic')||{}).textContent||'']));
 const badgeOf=(re)=>(badges.find(b=>re.test(b[0]))||[])[1];
 chk(badges.filter(b=>b[1]).length===3 && badgeOf(/甲冷凍/)==='時事（寒流來襲）' && badgeOf(/丙雲端/)==='時事（雲端擴建）' && !badgeOf(/丁服裝/), `卡片上寫是哪個時事（行業或公司名對得上），對不上的沒有：${JSON.stringify(badges)}`);

 // 2. 按「寒流來襲」：只剩兩家冷凍的；再按「雲端擴建」：三家（主題之間是「或」）
 await pg.click('#mix-fTopic .chip:nth-child(1)'); await pg.waitForTimeout(300);
 let n=await names();
 chk(n.length===2 && n.every(x=>/冷凍/.test(x)) && /符合\s*2\s*家/.test((await pg.textContent('#mix-count')).replace(/\s+/g,' ')), `按一個主題只列對得上的：${n.join('|')}`);
 await pg.click('#mix-fTopic .chip:nth-child(2)'); await pg.waitForTimeout(300);
 n=await names();
 chk(n.length===3 && !n.some(x=>/丁服裝/.test(x)), `再按一個主題：兩個主題對得上的都列：${n.join('|')}`);
 // 跟別組篩選一起用：再加「有電話」→ 沒電話的乙不列
 await pg.locator('#mix-fPhone .chip',{hasText:'有電話'}).click(); await pg.waitForTimeout(300);
 n=await names();
 chk(n.length===2 && !n.some(x=>/乙冷凍/.test(x)), `跟電話篩選一起用：${n.join('|')}`);

 // 3. 記住篩選：重新整理後還按著
 await pg.reload(); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close'); await pg.waitForTimeout(300); await toMix();   // 名單是空的，重新整理會再跳出匯入視窗
 const pressed=await pg.$$eval('#mix-fTopic .chip',a=>a.map(x=>x.getAttribute('aria-pressed')));
 chk(pressed.join()==='true,true' && (await names()).length===2, `重新整理後時事的篩選還記著：${pressed.join()}`);

 // 4. 主題清掉（按了「不要了」或過期）：整組不見、記住的時事篩選自動放掉，不會卡成空的
 await pg.evaluate(async()=>{ await window.Store.setSetting('topic-boost',''); });
 await toList(); await toMix();
 n=await names();
 chk(await pg.$eval('#mix-gTopic',e=>e.hidden) && n.length===3 && (await pg.$$('#mix-cards .badge-topic')).length===0, `主題清掉後整組不見、時事的篩選自動放掉（剩「有電話」那一個）：${n.join('|')}`);
 // 清除篩選照舊
 await pg.click('#mix-reset'); await pg.waitForTimeout(300);
 chk((await names()).length===4, '清除篩選：四家都回來');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

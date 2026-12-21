// 盯時機（版本 572；使用者 12/19 看了顧問會議的建議「三點都做」）：
//   - 詳細頁按「👁 盯時機」：下次聯絡日清掉、平常不列進今天要打；當下已經有的事件當底，不算新的
//   - 之後公開資料上多了新事件（訴訟、登記工廠、同董事長的上市櫃公司買設備的重大訊息）→ 列進「今天要打」並寫是什麼事件
//   - 按「完成」＝看過了，重新整理也不再跳；再有新的才又跳
//   - 找名單合併頁按「👁 盯時機」：加入名單但不排日期；沒在盯的公司有新事件不會跳；再按一次就不盯了
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9871);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const mk=(id,company,taxId,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'',addedDate:'2026-06-01',importedAt:1},o||{});
// 第一階段：甲有一件舊官司（放進盯時機時已經有 → 當底）；第二階段多一件新的、乙（沒在盯）也多一件
const LAW=(stage)=>JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{docs:3},big:{},cases:[
 ['TPD','2026-09-16','115審訴7','F',900000,['甲盯著工程有限公司'],['己外面的營造有限公司']],
 ...(stage>=2?[['TPD','2026-11-25','115審補9','F',3953000,['甲盯著工程有限公司'],['庚外面的建設有限公司']],
               ['TPD','2026-11-26','115審補10','F',100000,['乙沒盯有限公司'],['庚外面的建設有限公司']]]:[])]});
// 第三階段：甲剛登記工廠
const FAC=csv('統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數',[
 ['86100001','甲盯著工程有限公司','新北市新莊區中正路4號','25','金屬製品製造業','109/03/01','202611','','20000000','金屬模具','有限公司','1']]);
const IDX=(f,n)=>JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],months:24,total:n,withPhone:0,recent:n,latestYm:'2026/11',files:[{path:f,rows:n}]});
// 上市櫃：假董事長名下有丙；第二階段那家上櫃公司公告買設備（另一則法說會不算）
const LIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',dailyAt:'2026-11-30T20:00:00.000Z',total:1,markets:{'上櫃':1}});
const LCSV=csv('市場別,公司代號,公司名稱,公司簡稱,統一編號,產業別,住址,董事長,總經理,總機電話,成立日期,上市櫃日期,實收資本額,網址,名下投資公司數,名下其他公司數',[
 ['上櫃','9991','假上櫃科技股份有限公司','假上櫃','86109991','電子','臺北市內湖區假路1號','王假董','','','2000/01/01','2010/01/01','500000000','','0','1']]);
const OWN=JSON.stringify({'王假董':[{taxId:'86100003',name:'丙關係企業有限公司',invest:false,listed:false}]});
const NEWS=(stage)=>JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',days:45,items:stage>=2?[
 {m:'上櫃',code:'9991',name:'假上櫃',d:'2026-11-27',t:'17:00',s:'公告本公司取得機器設備',c:'第20款',f:'2026-11-27'},
 {m:'上櫃',code:'9991',name:'假上櫃',d:'2026-11-28',t:'17:00',s:'公告本公司召開法人說明會',c:'第12款',f:'2026-11-28'}]:[]});
// 合併頁的候選：丁（政府標案得標）
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 ['86100004','丁候選有限公司','公司登記','新北市新莊區中正路4號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-4','109/03/01','20000000']]);
const PIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:1,withPhone:1,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:1}]});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 let stage=1;
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('hide-dealing','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 const json=(body)=>({status:200,contentType:'application/json',body}); const text=(body)=>({status:200,contentType:'text/csv',body});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/lawsuit/index.json*',r=>r.fulfill(json(LAW(stage))));
 await ctx.route('**/leads/factory/index.json*',r=>stage>=3?r.fulfill(json(IDX('factory.csv',1))):r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/factory/factory.csv*',r=>stage>=3?r.fulfill(text(FAC)):r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/listed/index.json*',r=>r.fulfill(json(LIDX)));
 await ctx.route('**/leads/listed/companies.csv*',r=>r.fulfill(text(LCSV)));
 await ctx.route('**/leads/listed/owners.json*',r=>r.fulfill(json(OWN)));
 await ctx.route('**/leads/listed/news.json*',r=>r.fulfill(json(NEWS(stage))));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill(json(PIDX)));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill(text(PCC)));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9871/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({recs})=>{
   await window.Store.saveRecords(recs);
   for (const r of recs) await window.Store.setState({recordId:r.id,outcome:'contacted',lastDate:r.lastDate||null,nextDate:r.nextDate||null,updatedAt:Date.now()});
 },{recs:[
   mk('1','甲盯著工程有限公司','86100001',{lastDate:'2026-11-10',nextDate:'2026-12-01'}),   // 今天本來要打
   mk('2','乙沒盯有限公司','86100002',{lastDate:'2026-11-10'}),
   mk('3','丙關係企業有限公司','86100003',{lastDate:'2026-11-10'}),
 ]});
 const boot=async()=>{ await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(6500); };   // 產業名單等晚 4 秒才在背景載
 const st=(id)=>pg.evaluate(async(id)=>{ const s=(await window.Store.allStates()).find(x=>x.recordId===id)||{}; return {watch:s.watch||null,nextDate:s.nextDate||null,outcome:s.outcome||''}; },id);
 const bar=async()=>((await pg.locator('#remindBar').textContent().catch(()=>''))||'').replace(/\s+/g,' ');
 const hits=(id)=>pg.evaluate((id)=>(window.watchHitsOf(id)||[]).map(e=>e.label+'@'+e.date).join('|'),id);
 await boot();
 chk(/甲盯著/.test(await bar()), `一開始甲排在今天要打：${(await bar()).slice(0,80)}`);

 // 1. 詳細頁放進盯時機：日期清掉、不列進今天要打、舊官司當底
 await pg.locator('#cards .card-name:has-text("甲盯著")').click(); await pg.waitForSelector('#drawerBody .watch-btn');
 await pg.click('#drawerBody .watch-btn'); await pg.waitForSelector('#drawerBody .watch-btn.is-on');
 for (const id of ['3']) await pg.evaluate((id)=>window.setWatch(id,true),id);
 await pg.waitForTimeout(600);
 const s1=await st('1');
 chk(s1.watch && s1.watch.since===TODAY && Array.isArray(s1.watch.known) && s1.watch.known.some(k=>/115審訴7/.test(k)), `甲記了盯時機、舊官司當底：${JSON.stringify(s1.watch)}`);
 chk(s1.nextDate===null && s1.outcome==='contacted', `下次聯絡日清掉、洽談狀態沒改：${JSON.stringify(s1)}`);
 chk(/放進盯時機/.test(await pg.locator('#drawerBody .watch-note').textContent()), '詳細頁寫了盯時機中');
 await pg.click('#drawer .drawer-close').catch(()=>{});
 await pg.locator('#cards .card-name:has-text("丙關係")').click(); await pg.waitForSelector('#drawerBody .watch-note');
 chk(/同董事長的上市櫃公司.*假上櫃（上櫃）/.test(await pg.locator('#drawerBody .watch-note').textContent()), '丙的詳細頁寫出同董事長的上市櫃公司');
 await pg.click('#drawer .drawer-close').catch(()=>{});
 await pg.click('#drawer .drawer-close').catch(()=>{}); await pg.click('.tab[data-tab="cal"]'); await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(400);
 chk(!/甲盯著/.test(await bar()), `甲不再列進今天要打：${(await bar()).slice(0,80)}`);
 chk((await hits('1'))==='' && (await hits('3'))==='', '沒有新事件就安靜');
 const opp1=(await pg.locator('#oppBar').textContent()).replace(/\s+/g,' ');
 chk(/👁 盯時機 2 家/.test(opp1) && !/有新事件/.test(opp1), `名單上方「👁 盯時機 2 家」：${opp1}`);

 // 2. 多了新官司、上櫃公司買設備 → 跳到今天要打，寫是什麼事件；沒在盯的乙不跳
 // 第 2 段要「多了新事件」，前提是第 1 段已經把丙現在有的事件記成底（known）。各份資料在背景載，機器慢的時候
 // 第 1 段結束時可能還沒記，第 2 段一開才記，就把新事件也當成底了（CI 偶爾「丙沒列進來」的真正原因）：等到兩家都記好再往下
 await pg.waitForFunction(()=>window.customerViews().filter((x)=>/甲盯著|丙關係/.test(x.company)).every((x)=>x.watch && Array.isArray(x.watch.known)),null,{timeout:60000});
 stage=2; await boot();
 // 上櫃公司的動態是背景晚幾秒才載進來的，機器忙的時候固定等 6.5 秒不夠（CI 偶爾失敗的原因）：等到丙真的列進來再看，最多再等 20 秒
 await pg.waitForFunction(()=>/丙關係/.test((document.querySelector('#remindBar')||{}).textContent||''),null,{timeout:20000}).catch(()=>{});
 const b2=await bar();
 chk(/新事件/.test(b2) && /甲盯著/.test(b2) && /告 庚外面的建設有限公司 要工程款（剛起訴） 11\/25/.test(b2), `甲因為新官司列進今天要打：${b2.slice(0,200)}`);
 chk(/丙關係/.test(b2) && /同董事長的假上櫃（上櫃）資產設備：公告本公司取得機器設備 11\/27/.test(b2), `丙因為同董事長的上櫃公司買設備列進來：${b2.slice(0,300)}`);
 chk(!/乙沒盯/.test(b2) && !/法人說明會/.test(b2), '沒在盯的乙不跳、法說會不算事件');
 chk((await hits('1')).split('|').length===1, `舊官司不算新的：${await hits('1')}`);
 const opp2=(await pg.locator('#oppBar').textContent()).replace(/\s+/g,' ');
 chk(/👁 盯時機 2 家・2 家有新事件/.test(opp2), `名單上方寫幾家有新事件：${opp2}`);
 const badge=await pg.locator('#cards .card:has(.card-name:has-text("甲盯著")) .badge-watch').textContent().catch(()=>'');
 chk(/👁 告 庚外面的建設有限公司 要工程款/.test(badge), `卡片標出事件：${badge}`);

 // 3. 按完成＝看過了；重新整理也不再跳
 await pg.locator('#remindBar .remind-row:has-text("甲盯著") button:has-text("完成")').click(); await pg.waitForTimeout(500);
 chk(!/甲盯著/.test(await bar()) && /丙關係/.test(await bar()), '甲按完成就不列了，丙還在');
 await boot();
 chk(!/甲盯著/.test(await bar()) && (await hits('1'))==='', '重新整理後甲也不再跳');
 chk((await st('1')).watch.since===TODAY, '甲還在盯時機裡');

 // 4. 之後再有新事件（剛登記工廠）才又跳
 stage=3; await boot();
 const b4=await bar();
 chk(/甲盯著/.test(b4) && /登記工廠 2026\/11/.test(b4), `甲登記工廠又跳出來：${b4.slice(0,200)}`);

 // 5. 找名單合併頁按「👁 盯時機」：加入名單、不排日期、不列進今天要打
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 await pg.locator('#mix-cards .mix-card:has-text("#86100004") .mix-watch-one').click();
 let d=null; for(let i=0;i<20;i++){ await pg.waitForTimeout(400); d=await pg.evaluate(()=>{ const v=window.customerViews().find(x=>/丁候選/.test(x.company)); return v?{watch:v.watch,nextDate:v.nextDate||null,known:v.watch&&v.watch.known}:null; }); if(d&&d.watch) break; }
 chk(d && d.watch && d.watch.since===TODAY && d.nextDate===null, `丁加入名單並放進盯時機、沒排日期：${JSON.stringify(d)}`);
 chk(d && Array.isArray(d.known) && d.known.some(k=>/^得標\|2026-11-20/.test(k)), '加入當下已經有的得標當底，不算新事件');
 if (await pg.locator('#importer').isVisible()) await pg.click('#importer .drawer-close');
 if (await pg.locator('#drawer').isVisible()) await pg.click('#drawer .drawer-close');   // 版本 596：加入後不再跳匯入視窗，打開的那一筆要自己關
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(500);
 chk(!/丁候選/.test(await bar()), '丁不列進今天要打');

 // 6. 再按一次就不盯了
 await pg.locator('#cards .card-name:has-text("甲盯著")').click(); await pg.waitForSelector('#drawerBody .watch-btn.is-on');
 await pg.click('#drawerBody .watch-btn'); await pg.waitForTimeout(500);
 chk((await st('1')).watch===null && !/甲盯著/.test(await bar()), '甲不盯了，也不再列');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

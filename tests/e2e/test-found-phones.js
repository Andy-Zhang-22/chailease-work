// 版本 473（使用者 12/04：本命區沒電話的請 Claude 上網找，查到後——
// 「你先把你剛才有找到電話的名單對應統編及名稱匯入找名單的分頁名單中」）：
// 上網查到的電話存在會同步的設定 found-phones（不進公開的 repo）。
//   - 找名單合併頁：公開資料沒電話、設定裡有的，卡片顯示那支電話並標「網路查到」；「可能」的標「打前核對」並寫出提醒；電話篩選算有電話。
//   - 公開資料本來就有電話的，照舊用公開資料的，不標。
//   - 每日新名單：算有電話，不會因為沒電話被剔除；挑進來後電話填上、詳細頁寫「電話來自網路查到」。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9656);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 剛得標的四家：甲、乙、丙公開資料沒電話；丁本來就有電話
const pcc=(tax,name,tel)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號',tel,'2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('87000001','甲沒電話有限公司',''), pcc('87000002','乙沒電話有限公司',''), pcc('87000003','丙沒電話有限公司',''), pcc('87000004','丁有電話有限公司','02-0000-1234')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:1,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:4}]});
const FOUND={at:1,by:{
 '87000001':{tel:'02-0000-5678',conf:'確定',note:'',src:'https://example.com/a',at:1},
 '87000002':{tel:'0922-333-444',conf:'可能',note:'同集團的總機，不一定認這個公司名',src:'https://example.com/b',at:1},
 '87000004':{tel:'02-0000-9876',conf:'確定',note:'',src:'',at:1}}};   // 丁公開資料已經有電話：不該被這支蓋掉
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9656/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const toList=async()=>{ await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(200); };
 const toMix=async()=>{ await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(600); };
 const cards=async()=>pg.$$eval('#mix-cards .mix-card',a=>a.map(x=>({name:x.querySelector('.card-name').textContent.trim().replace(/有限公司.*$/,''),tel:(x.querySelector('a.tel')||{}).textContent||'',badge:(x.querySelector('.badge-found')||{}).textContent||'',note:(x.querySelector('.found-note')||{}).textContent||'',none:!!x.querySelector('.phone-search .muted')&&/沒電話/.test(x.querySelector('.phone-search').textContent)})));
 const of=(a,n)=>a.find(x=>x.name.startsWith(n))||{};

 // 0. 還沒有設定：甲乙丙都沒電話
 await toMix();
 let c=await cards();
 chk(c.length===4 && of(c,'甲').none && of(c,'乙').none && of(c,'丙').none && /0000-1234/.test(of(c,'丁').tel), `一開始：甲乙丙沒電話、丁有：${JSON.stringify(c.map(x=>[x.name,x.tel||'沒電話']))}`);

 // 1. 設定 found-phones 有甲（確定）、乙（可能）、丁（公開資料已有電話）
 await pg.evaluate(async(v)=>{ await window.Store.setSetting('found-phones', JSON.stringify(v)); },FOUND);
 await toList(); await toMix();
 c=await cards();
 chk(/0000-5678/.test(of(c,'甲').tel) && of(c,'甲').badge==='網路查到' && !of(c,'甲').note, `甲：顯示查到的電話、標「網路查到」：${JSON.stringify(of(c,'甲'))}`);
 chk(/0922-333-444/.test(of(c,'乙').tel) && of(c,'乙').badge==='網路查到・打前核對' && /同集團的總機/.test(of(c,'乙').note), `乙（可能）：標「打前核對」並寫出提醒：${JSON.stringify(of(c,'乙'))}`);
 chk(of(c,'丙').none && !of(c,'丙').badge, `丙：設定裡沒有，照舊沒電話：${JSON.stringify(of(c,'丙'))}`);
 chk(/0000-1234/.test(of(c,'丁').tel) && !of(c,'丁').badge, `丁：公開資料本來就有電話，照舊用公開的、不標：${JSON.stringify(of(c,'丁'))}`);
 const chips=await pg.$$eval('#mix-fPhone .chip',a=>a.map(x=>x.textContent.replace(/\s+/g,'')));
 chk(chips.some(x=>/^有電話3$/.test(x)) && chips.some(x=>/^有手機1$/.test(x)) && chips.some(x=>/^沒電話1$/.test(x)), `電話篩選：有電話 3（含手機 1）、沒電話 1：${chips.join('／')}`);

 // 2. 每日新名單：甲、乙算有電話會被挑，丙沒電話照舊剔除；挑進來的電話填上、來源寫網路查到
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 const d1=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>{ const st=new Map((await window.Store.allStates()).map(s=>[s.recordId,s])); return (await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>({c:r.company.replace(/有限公司$/,''),tel:((st.get(r.id)||{}).edits||{}).phoneRaw||r.phoneRaw||'',src:((st.get(r.id)||{}).phoneSource||{})})); });
 const rc=(n)=>recs.find(x=>x.c.startsWith(n))||{};
 chk(d1 && d1.picked===3 && d1.excluded && d1.excluded.phone===1 && !recs.some(x=>x.c.startsWith('丙')), `每日新名單：甲乙丁挑進來、丙沒電話照舊剔除：${recs.map(x=>x.c).join('|')}／剔除沒電話 ${d1&&d1.excluded&&d1.excluded.phone}`);
 chk(/0000-5678/.test(rc('甲').tel) && rc('甲').src.kind==='found' && rc('甲').src.name==='網路查到', `甲挑進來後電話填上、來源記「網路查到」：${JSON.stringify(rc('甲'))}`);
 chk(/0922-333-444/.test(rc('乙').tel) && /可能，打前核對/.test(rc('乙').src.name||''), `乙的來源記「可能，打前核對」：${JSON.stringify(rc('乙'))}`);
 chk(/0000-1234/.test(rc('丁').tel) && rc('丁').src.kind!=='found', `丁照舊用公開資料的電話：${JSON.stringify(rc('丁'))}`);
 // 詳細頁寫出來
 await toList();
 await pg.locator('#cards .card:has-text("乙沒電話") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 const srcLine=await pg.$eval('#drawerBody .phone-source',e=>e.textContent).catch(()=> '');
 chk(/電話來自網路查到（可能，打前核對）/.test(srcLine), `詳細頁寫電話是哪來的：${srcLine}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

// 工程款訴訟（版本 562；使用者 12/17「你先全抓下來，作為一個訊號讓我參考」「我這樣更能精準判斷客戶是否有這些東西」）
//   - 找名單合併頁：原告標「討工程款（…）」、被告標「被討工程款（…）」，各一顆篩選籤；不剔除、不改排序
//   - 每日新名單：照挑（不算需求證據，也不剔除）
//   - 名單卡片標 ⚖；詳細頁一份文件一行（日期、法院、案號、對方、金額）
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9797);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('88000001','甲討款工程有限公司'), pcc('88000002','乙被告營造有限公司'), pcc('88000003','丙正常有限公司'), pcc('88000004','丁正常有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:4,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:4}]});
const LAW=JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{docs:2},cases:[
 ['TPD','2026-11-16','115審補9','F',3953000,['甲討款工程有限公司'],['乙被告營造有限公司']],
 ['PCD','2026-10-08','114建2','J',6450000,['戊外面的鋼鐵有限公司'],['乙被告營造有限公司']]]});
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
 await ctx.route('**/leads/lawsuit/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LAW}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9797/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');

 // 1. 合併頁：四家照列，甲標討工程款、乙標被討工程款，各一顆籤
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const sig=async(name)=>(await pg.locator(`#mix-cards .mix-card:has-text("${name}")`).textContent().catch(()=>'')).replace(/\s+/g,' ');
 const n=await pg.$$eval('#mix-cards .mix-card',a=>a.length);
 chk(n===4, `合併頁照列 4 家（不剔除）：${n}`);
 chk(/討工程款（2026\/11・3,953 仟）/.test(await sig('甲討款')) && !/被討工程款/.test(await sig('甲討款')), `甲標「討工程款（2026/11・3,953 仟）」：${(await sig('甲討款')).slice(0,110)}`);
 chk(/被討工程款（2 件・2026\/11・6,450 仟）/.test(await sig('乙被告')), `乙標「被討工程款（2 件・2026/11・6,450 仟）」：${(await sig('乙被告')).slice(0,110)}`);
 chk(!/工程款/.test(await sig('丙正常')) && !/工程款/.test(await sig('丁正常')), '丙丁沒標');
 const chips=await pg.$$eval('#mix-fSig .chip',a=>a.map(x=>x.textContent.replace(/\s+/g,'')).join('|'));
 chk(/(^|\|)討工程款1/.test(chips) && /被討工程款1/.test(chips), `篩選有「討工程款 1」「被討工程款 1」：${chips}`);
 await pg.locator('#mix-fSig .chip',{hasText:/^\s*討工程款/}).click(); await pg.waitForTimeout(400);
 const n2=await pg.$$eval('#mix-cards .mix-card',a=>a.length);
 chk(n2===1, `按「討工程款」剩 1 家：${n2}`);

 // 2. 每日新名單：四家照挑（不剔除）
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>r.company));
 chk(recs.length===4, `四家都挑：${recs.length}`);

 // 3. 名單卡片標 ⚖，狀態不改；詳細頁一份一行
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(500);
 await pg.waitForSelector('#cards .card .badge-suit',{timeout:5000}).catch(()=>{});
 const card=async(name)=>(await pg.locator(`#cards .card:has-text("${name}")`).textContent().catch(()=>'')).replace(/\s+/g,' ');
 chk(/⚖ 討工程款（2026\/11・3,953 仟）/.test(await card('甲討款')), `名單上的甲標「⚖ 討工程款」：${(await card('甲討款')).slice(0,100)}`);
 chk(/⚖ 被討工程款（2 件/.test(await card('乙被告')), '名單上的乙標「⚖ 被討工程款」');
 chk(!/⚖/.test(await card('丙正常')), '丙沒標');
 const st=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(x=>/乙被告/.test(x.company)); const s=(await window.Store.allStates()).find(x=>x.recordId===r.id)||{}; return JSON.stringify({blocked:!!s.blocked,outcome:s.outcome||''}); });
 chk(/"blocked":false/.test(st), `乙的狀態沒被改：${st}`);
 await pg.locator('#cards .card:has-text("乙被告") .card-name').click(); await pg.waitForSelector('#drawerBody .suit-line',{timeout:5000}).catch(()=>{});
 const lines=await pg.$$eval('#drawerBody .suit-line',a=>a.map(x=>x.textContent));
 chk(lines.length===2 && /2026\/11\/16 臺北地院 115審補9（剛起訴）：被 甲討款工程有限公司 告要工程款，請求 3,953 仟/.test(lines[0]) && /新北地院 114建2（判決）：被 戊外面的鋼鐵有限公司 告要工程款，判給 6,450 仟/.test(lines[1]), `詳細頁兩行：${lines.join(' ／ ')}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

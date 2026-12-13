// 排除訊號（版本 481；使用者 12/05 問「票信那些」能不能加進來）：拒絕往來廠商、欠薪（違反勞基法第 22、23 條）。
//   - 找名單合併頁：卡片標「⚠ 拒絕往來廠商」「⚠ 欠薪（…）」，多一個篩選籤（排序不是門檻，照列）
//   - 每日新名單：直接剔除，記在 excluded.risk
//   - 名單上的客戶：卡片標警示，狀態不改
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9703);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('88000001','甲停權有限公司'), pcc('88000002','乙欠薪有限公司'), pcc('88000003','丙正常有限公司'), pcc('88000004','丁正常有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:4,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:4}]});
const EXCL=JSON.stringify({generatedAt:'2026-11-12T20:00:00.000Z',counts:{reject:1,wage:1},total:2,reject:{'88000001':'2027-06-30'},wage:{'88000002':{d:'2026-08-15',n:1,city:'新北市'}}});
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
 await ctx.route('**/leads/exclusion/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:EXCL}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9703/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');

 // 1. 合併頁：照列、標警示、多篩選籤
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const sig=async(name)=>(await pg.locator(`#mix-cards .mix-card:has-text("${name}")`).textContent().catch(()=>'')).replace(/\s+/g,' ');
 const n=await pg.$$eval('#mix-cards .mix-card',a=>a.length);
 chk(n===4, `合併頁照列 4 家（排序不是門檻）：${n}`);
 chk(/⚠ 拒絕往來廠商/.test(await sig('甲停權')) && !/⚠ 欠薪/.test(await sig('甲停權')), `甲標「⚠ 拒絕往來廠商」：${(await sig('甲停權')).slice(0,90)}`);
 chk(/⚠ 欠薪（違反勞基法 2026\/08）/.test(await sig('乙欠薪')), `乙標「⚠ 欠薪」：${(await sig('乙欠薪')).slice(0,90)}`);
 chk(!/⚠/.test(await sig('丙正常')), '丙沒標');
 const red=await pg.locator('#mix-cards .mix-card:has-text("甲停權") .badge-risk').count();
 chk(red===1, `警示用紅色的樣式：${red}`);
 const chips=await pg.$$eval('#mix-fSig .chip',a=>a.map(x=>x.textContent.replace(/\s+/g,'')).join('|'));
 chk(/⚠拒絕往來廠商1/.test(chips) && /⚠欠薪1/.test(chips), `篩選有兩個警示籤：${chips}`);

 // 2. 每日新名單：甲乙剔除
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 const d1=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>r.company));
 chk(d1 && d1.excluded && d1.excluded.risk===2 && recs.length===2 && !recs.some(x=>/甲|乙/.test(x)), `每日新名單剔除甲乙、只挑丙丁：${recs.join('|')}／剔除 ${d1&&d1.excluded&&d1.excluded.risk}`);

 // 3. 名單上的客戶後來被列進去：卡片標警示，狀態不改
 await pg.evaluate(()=>window.Exclusion._set({generatedAt:'2026-12-12T20:00:00.000Z',counts:{reject:0,wage:1},reject:{},wage:{'88000004':{d:'2026-12-01',n:2,city:'新北市'}}}));
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForTimeout(300);
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(500);
 await pg.waitForSelector('#cards .card .badge-risk',{timeout:5000}).catch(()=>{});
 const card=(await pg.locator('#cards .card:has-text("丁正常")').textContent().catch(()=>'')).replace(/\s+/g,' ');
 const title=await pg.locator('#cards .card:has-text("丁正常") .badge-risk').getAttribute('title').catch(()=> '');
 chk(/⚠ 欠薪（違反勞基法 2026\/12）/.test(card) && /2 次/.test(title||''), `名單上的丁標「⚠ 欠薪」、滑過去看得到次數：${card.slice(0,80)}／${title}`);
 const st=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(x=>/丁正常/.test(x.company)); const s=(await window.Store.allStates()).find(x=>x.recordId===r.id)||{}; return JSON.stringify({blocked:!!s.blocked,outcome:s.outcome||''}); });
 chk(/"blocked":false/.test(st) && !/blocked"$/.test(st), `狀態沒被改：${st}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

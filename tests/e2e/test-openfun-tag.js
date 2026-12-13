// 歐噴其他資料＋公司變更歷程（版本 536；使用者 12/08「都做」）：leads/openfun/index.json、leads/changes/index.json
//   - 找名單合併頁：甲「近兩年增資 2 次」、丙「剛推預售屋」、乙「⚠ 重大欠稅」
//   - 每日新名單：⚠ 的乙剔除，其他照挑，備註寫得出增資
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9763);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('88000001','甲停權有限公司'), pcc('88000002','乙欠薪有限公司'), pcc('88000003','丙正常有限公司'), pcc('88000004','丁正常有限公司')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:4,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:4}]});
const OF=JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{},wage:{},arrears:{'88000002':{y:2026}},court:{},fsc:{},presale:{'88000003':{d:'2026-09-01',name:'假名建案'}},grants:{}});
const CH=JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{},checked:{},ch:{'88000001':{up:2,upAt:'2026-03'}}});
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
 await ctx.route('**/leads/openfun/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:OF}));
 await ctx.route('**/leads/changes/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:CH}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9763/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');

 // 1. 合併頁：各標各的、篩選籤
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const sig=async(name)=>(await pg.locator(`#mix-cards .mix-card:has-text("${name}")`).textContent().catch(()=>'')).replace(/\s+/g,' ');
 const n=await pg.$$eval('#mix-cards .mix-card',a=>a.length);
 chk(n===4, `合併頁照列 4 家：${n}`);
 chk(/近兩年增資（2 次，最近 2026\/3）/.test(await sig('甲停權')), `甲標「近兩年增資 2 次」：${(await sig('甲停權')).slice(0,90)}`);
 chk(/⚠ 重大欠稅/.test(await sig('乙欠薪')), '乙標「⚠ 重大欠稅」');
 chk(/剛推預售屋（假名建案 2026\/9）/.test(await sig('丙正常')), '丙標「剛推預售屋」');
 chk(!/增資|欠稅|預售/.test(await sig('丁正常')), '丁沒標');
 const chips=await pg.$$eval('#mix-fSig .chip',a=>a.map(x=>x.textContent.replace(/\s+/g,'')).join('|'));
 chk(/近兩年增資1/.test(chips) && /剛推預售屋1/.test(chips), `篩選有「近兩年增資」「剛推預售屋」：${chips}`);
 await pg.locator('#mix-fSig .chip:has-text("剛推預售屋")').click(); await pg.waitForTimeout(400);
 const n2=await pg.$$eval('#mix-cards .mix-card',a=>a.length);
 chk(n2===1, `按「剛推預售屋」剩 1 家：${n2}`);

 // 2. 每日新名單：乙（重大欠稅）剔除，其他 3 家照挑，甲的備註寫得出增資
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>`${r.company}:${r.notesRaw||''}`));
 chk(recs.length===3 && !recs.some(x=>/^乙/.test(x)), `挑 3 家、乙剔除：${recs.length}`);
 chk(recs.some(x=>/^甲停權.*近兩年增資/.test(x.replace(/\n/g,' '))), `甲的訪談內容寫得出增資：${(recs.find(x=>/^甲/.test(x))||'').slice(0,120)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

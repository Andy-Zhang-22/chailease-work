// 學使用者手挑的（版本 553；使用者 12/13 看了約訪效率與顧問會議建議「好」「照你說的做」）：
//   主推「剛做進出口」「剛拿到研發／創業補助」：排在同一區的最前面
//   先暫停「剛得標」「跟同業借」「營造業」「104 徵才中」：有這四種籤的先不挑（excluded.paused），除非同時是主推的或循環型
//   資本額 10,000 仟以下的先（他手挑約到的 12 家查得到資本額的都在這個範圍）
//   找名單合併頁不動：暫停的照樣列
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9812);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name,cap)=>[tax,name,'公司登記','新北市新莊區中正路'+tax.slice(-1)+'號','02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01',cap];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000001','甲得標有限公司','20000000'),
 pcc('89000002','乙得標有限公司','8000000')]);
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:2,withPhone:2,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:2}]});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9812/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 // 主推
 const p=await pg.evaluate(()=>[['剛做進出口'],['剛拿到研發補助（補助 600 仟）'],['剛拿到創業補助'],['剛得標（1,000 仟）'],['最近買設備（2026/06）'],['縣市補助（參展 115 年）']].map(s=>window.isFeedPush({signals:new Set(s)})?'推':'-').join(''));
 chk(p==='推推推---', `主推只有剛做進出口、剛拿到研發／創業補助：${p}`);
 // 暫停
 const z=await pg.evaluate(()=>[
   ['剛得標（1,000 仟）'], ['跟同業借（某租賃）','最近買設備（2026/06）'], ['營造業（有工地）','剛有新工地'], ['104 徵才中（3 件）','徵才擴編（1→3 件）'],
   ['剛得標（1,000 仟）','剛做進出口'], ['跟同業借（某租賃）','剛拿到研發補助（補助 600 仟）'],
   ['剛得標（1,000 仟）','經常得標（半年 4 件）'], ['跟同業借（某租賃）','循環借款（5 年 3 筆）'],
   ['104 徵財務主管'], ['最近買設備（2026/06）'] ].map(s=>window.feedPausedOf({signals:new Set(s)})||'-').join(','));
 chk(z==='剛得標,跟同業借,營造業,104 徵才中,-,-,-,-,-,-', `四種籤先暫停；同時是主推的、循環型的照挑；徵財務主管、買設備不受影響：${z}`);
 // 資本額 10,000 仟以下
 const c=await pg.evaluate(()=>[0,3000000,10000000,10000001,200000000].map(n=>window.feedSmallCap(n)?'小':'-').join(''));
 chk(c==='-小小--', `資本額 10,000 仟以下算小（查不到的不算）：${c}`);
 // 每日新名單：只有剛得標的兩家都不挑
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 const d=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(600);
 const n=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).length);
 chk(n===0 && d && d.excluded && d.excluded.paused===2, `只有剛得標的兩家先不挑，記在 excluded.paused：挑 ${n} 家，${JSON.stringify(d&&d.excluded)}`);
 // 找名單合併頁照樣列
 const pv=await pg.evaluate(async()=>(await window.mergedFeedPreview()).map(x=>x.name.slice(0,1)).sort().join(''));
 chk(pv==='乙甲'||pv==='甲乙', `找名單合併頁不動，兩家照樣列：${pv}`);
 // 關掉暫停（恢復）：兩家都挑，資本額 10,000 仟以下的乙排前面
 await pg.evaluate(()=>{ localStorage.setItem('feed-pause','0'); });
 const d2=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company.slice(0,1)).join(''));
 chk(recs==='乙甲' && d2 && d2.push && d2.push.small===1, `恢復後兩家都挑，資本額 8,000 仟的乙排在 20,000 仟的甲前面：${recs}，${JSON.stringify(d2&&d2.push)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

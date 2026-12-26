// 學使用者手挑的（版本 553；使用者 12/13 看了約訪效率與顧問會議建議「好」「照你說的做」）：
//   主推「剛做進出口」「剛拿到研發／創業補助」：排在同一區的最前面
//   先暫停「剛得標」「跟同業借」「營造業」「104 徵才中」：有這四種籤的先不挑（excluded.paused），除非同時是主推的或循環型
//   資本額 10,000 仟以下的先（他手挑約到的 12 家查得到資本額的都在這個範圍）
//   找名單合併頁不動：暫停的照樣列
// 第二輪（版本 680；使用者 12/26「2、3做就好」「新挑法等1/11比完你再自己換」）：
//   主推換成「剛登記工廠」「剛買廠房」「剛租廠房」＋補助，剛做進出口不再主推；主推的本身算需求證據
//   「剛得標」「跟同業借」只有本命區、資本額查得到且 10,000 仟以下的照挑；資本額下限 1,000 仟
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
 const p=await pg.evaluate(()=>[['剛做進出口'],['剛拿到研發補助（補助 600 仟）'],['剛拿到創業補助'],['剛得標（1,000 仟）'],['最近買設備（2026/06）'],['縣市補助（參展 115 年）'],['剛登記工廠'],['剛買廠房（2026/03，42,000 仟）'],['剛租廠房（2025/08，月租 100 仟）'],['剛買辦公室／廠辦（2026/01）']].map(s=>window.isFeedPush({signals:new Set(s)})?'推':'-').join(''));
 chk(p==='-推推---推推推-', `主推是剛登記工廠、剛買／租廠房、剛拿到研發／創業補助，剛做進出口不再主推：${p}`);
 // 暫停
 const z=await pg.evaluate(()=>[
   ['剛得標（1,000 仟）'], ['跟同業借（某租賃）','最近買設備（2026/06）'], ['營造業（有工地）','剛有新工地'], ['104 徵才中（3 件）','徵才擴編（1→3 件）'],
   ['剛得標（1,000 仟）','剛做進出口'], ['跟同業借（某租賃）','剛拿到研發補助（補助 600 仟）'],
   ['剛得標（1,000 仟）','經常得標（半年 4 件）'], ['跟同業借（某租賃）','循環借款（5 年 3 筆）'],
   ['104 徵財務主管'], ['最近買設備（2026/06）'] ].map(s=>window.feedPausedOf({signals:new Set(s)})||'-').join(','));
 chk(z==='剛得標,跟同業借,營造業,104 徵才中,剛得標,-,-,-,-,-', `四種籤先暫停；同時是主推的（補助）、循環型的照挑，剛做進出口不再放行；徵財務主管、買設備不受影響：${z}`);
 // 版本 680：剛得標、跟同業借只有本命區（branchRank 0／1）而且資本額查得到、10,000 仟以下的照挑
 const h=await pg.evaluate(()=>[
   [['剛得標（1,000 仟）'],0,8000000], [['跟同業借（某租賃）'],1,10000000], [['剛得標（1,000 仟）'],0,20000000], [['剛得標（1,000 仟）'],3,8000000],
   [['跟同業借（某租賃）'],0,0], [['104 徵才中（3 件）'],0,8000000], [['營造業（有工地）','剛得標（1,000 仟）'],0,8000000],
   [['剛登記工廠','剛得標（1,000 仟）'],5,90000000] ].map(([s,b,c])=>window.feedPausedOf({signals:new Set(s),branchRank:b,capital:c})||'-').join(','));
 chk(h==='-,-,剛得標,剛得標,跟同業借,104 徵才中,營造業,-', `本命區小資本的剛得標、跟同業借照挑；資本額大、外區、查不到資本額、104、營造業照舊暫停；主推的不受影響：${h}`);
 const sz=await pg.evaluate(()=>[999999,1000000,4000000,500000000].map(n=>window.feedSizeOk({capital:n,signals:new Set()})?'可':'-').join(''));
 chk(sz==='-可可-', `資本額 1,000 仟起、未達 5 億：${sz}`);
 // 資本額 10,000 仟以下
 const c=await pg.evaluate(()=>[0,3000000,10000000,10000001,200000000].map(n=>window.feedSmallCap(n)?'小':'-').join(''));
 chk(c==='-小小--', `資本額 10,000 仟以下算小（查不到的不算）：${c}`);
 // 每日新名單：兩家都在本命區、只有剛得標——資本額 8,000 仟的乙照挑，20,000 仟的甲先不挑
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 const d=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(600);
 const n=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).length);
 const first=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company.slice(0,1)).join(''));
 chk(n===1 && first==='乙' && d && d.excluded && d.excluded.paused===1 && d.push && d.push.small===1, `本命區小資本的乙照挑，甲先不挑記在 excluded.paused：挑 ${n} 家（${first}），${JSON.stringify(d&&d.excluded)}`);
 // 找名單合併頁照樣列
 const pv=await pg.evaluate(async()=>(await window.mergedFeedPreview()).map(x=>x.name.slice(0,1)).sort().join(''));
 chk(pv==='甲', `找名單合併頁不動，先不挑的甲照樣列（乙已經挑進名單）：${pv}`);
 // 關掉暫停（恢復）：甲也挑進來
 await pg.evaluate(()=>{ localStorage.setItem('feed-pause','0'); });
 const d2=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company.slice(0,1)).join(''));
 chk(recs==='乙甲' && d2 && d2.picked===1, `恢復後甲也挑進來：${recs}，${JSON.stringify(d2&&d2.push)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

// 銀行不好借的先（版本 487；使用者 12/05：「這半年實際成績的客戶多半都是小公司，跟銀行不好借錢」→ 選「三點都改」）：
//   1. 每日新名單只給北北桃（登記在其他縣市的剔除，記在 excluded.area）
//   2. 資本額下限 1,000 萬 → 500 萬
//   3. 排序：循環型 → 跟同業借過的 → 成立 2～7 年且在擴張的 → 其他
// 版本 489（使用者 12/06 選「拿掉行業剔除＋同業借退回」）：只跟同業借、沒有成長訊號的退回「其他」；跟同業借＋成長訊號的照舊第二
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9704);
const TODAY='2026-12-01';   // 週二
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name,addr,cap)=>[tax,name,'公司登記',addr,'02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01',cap];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000001','甲新莊有限公司','新北市新莊區中正路1號','20000000'),
 pcc('89000002','乙小資本有限公司','新北市新莊區中正路2號','6000000'),     // 600 萬：以前剔除，這版留下
 pcc('89000003','丙新竹有限公司','新竹市東區光復路3號','20000000'),       // 北北桃以外：剔除
 pcc('89000004','丁太小有限公司','新北市新莊區中正路4號','3000000')]);    // 300 萬：照舊剔除
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:4,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:4}]});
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
 await pg.goto('http://localhost:9704/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 // 排序的分群
 const r=await pg.evaluate(()=>{ const f=(signals,ageRank)=>window.bankGapRankOf({signals:new Set(signals),ageRank}); return [
   f(['循環借款（5 年 3 筆）','跟同業借（某租賃）'],3), f(['跟同業借（某租賃）'],3), f(['徵才擴編（5→9 件）'],0), f(['徵才擴編（5→9 件）'],1), f(['剛得標（2026/11）'],0), f(['2023/05 剛買廠房'],0) ].join(','); });
 chk(r==='0,3,2,3,3,2', `循環型 0、只跟同業借退回 3（版本 489）、成立 2～7 年＋擴張 2、其他 3：${r}`);
 // 每日新名單
 await pg.evaluate(()=>{ localStorage.setItem('new-quota','5'); });
 const d=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:true})); await pg.waitForTimeout(800);
 const recs=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(x=>/^每日新名單/.test(x.source)).map(x=>x.company.replace(/有限公司$/,'')).sort().join('|'));
 chk(recs==='乙小資本|甲新莊', `挑到甲、乙（資本額 600 萬也算），丙（新竹）、丁（300 萬）沒挑：${recs}`);
 chk(d && d.excluded && d.excluded.area===1 && d.excluded.capital===1, `剔除記北北桃以外 1、規模不合 1：${JSON.stringify(d&&d.excluded)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

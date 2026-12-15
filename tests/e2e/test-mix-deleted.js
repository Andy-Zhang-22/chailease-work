// 找名單合併頁：從這裡加進名單、又在名單上刪掉的公司，馬上從合併頁消失（版本 557；使用者 12/15：「我先加進主力名單後又刪除掉，怎麼會在找名單頁面中仍存在?」）
// 合併好的那一份是快取，以前要重新整理才濾得掉，那一家還變回「加入客戶名單」。收回排除就回來、可以再加入。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9813);
const TODAY='2026-10-05';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const NHI=csv('統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額',[
 ['70000001','晨光範例實業有限公司','新北市新莊區中正路100號','2511','金屬結構製造業','108/09/03','202609','02-2960-0000','12000000'],
 ['70000002','遠帆範例工業有限公司','新北市新莊區中正路9號','2511','金屬結構製造業','109/01/01','202609','02-2990-1234','20000000']]);
const IDX=JSON.stringify({generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],months:12,total:2,withPhone:2,latestYm:'2026/09',files:[{path:'nhi.csv',rows:2}]});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NHI}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9813/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 // 名單上先放一家不相干的（空名單會一直跳匯入視窗）
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); },[{id:'1',source:'A.csv',company:'老客戶範例股份有限公司',aliases:[],taxId:'70000009',grade:'',founded:'2019',capital:'50,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'2099-12-31',lastDate:'2026-09-01',addedDate:'2026-09-01'}]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 const names=async()=>pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim()));
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 chk((await names()).length===2, `合併頁兩家：${(await names()).join('|')}`);
 // 從合併頁加進名單
 await pg.locator('#mix-cards .mix-card:has-text("晨光") .mix-add-one').click(); await pg.waitForTimeout(1500);
 const id=await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.company==='晨光範例實業有限公司'); return v&&v.id; });
 chk(!!id, '加入客戶名單');
 // 人還在合併頁，打開那一家的詳細頁刪掉（使用者截圖：提示「已刪除」底下那張卡片還在）
 if (await pg.locator('#importer').isVisible()) { await pg.evaluate(()=>document.querySelector('#importer .drawer-close').click()); await pg.waitForTimeout(300); }
 if (!(await pg.locator('#drawer').isVisible())) { await pg.evaluate((i)=>window.openCustomer(i),id); }
 await pg.waitForSelector('#drawerBody h2');
 await pg.locator('#drawerBody button:has-text("刪除這筆")').click(); await pg.waitForTimeout(300); await pg.click('.ask-overlay .btn:has-text("總機不轉接")'); await pg.waitForTimeout(1000);
 chk(await pg.evaluate(()=>window.customerViews().length===1 && window.deletedCompany('晨光範例實業有限公司','70000001')), '名單上刪掉了、記成排除');
 chk(await pg.evaluate(()=>!document.getElementById('paneMix').hidden), '人還在合併頁');
 let ns=await names();
 chk(ns.length===1 && /遠帆/.test(ns[0]), `刪掉的那家馬上從合併頁消失：${ns.join('|')}`);
 // 關鍵字也搜不到；切到別頁再回來一樣
 await pg.fill('#mix-q','晨光'); await pg.waitForTimeout(400);
 chk((await names()).length===0, '搜尋也找不到');
 await pg.fill('#mix-q',''); await pg.waitForTimeout(400);
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300); await pg.click('.tab[data-tab="sources"]'); await pg.waitForTimeout(800);
 ns=await names();
 chk(ns.length===1 && /遠帆/.test(ns[0]), `切回來還是不列：${ns.join('|')}`);
 // 收回排除（管理已排除的公司做的事）→ 回來、可以再加入
 await pg.evaluate(()=>window.liftCompany('晨光範例實業有限公司','70000001'));
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300); await pg.click('.tab[data-tab="sources"]'); await pg.waitForTimeout(800);
 chk((await names()).length===2 && (await pg.locator('#mix-cards .mix-card:has-text("晨光") .mix-add-one').count())===1, `收回排除後回來、可以再加入：${(await names()).join('|')}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

// 新設工廠分頁（經濟部生產中工廠清冊）：讀資料、預設篩選、卡片（主要產品、登記年月、幾個廠）、剛買廠房（實價登錄）、加入客戶名單帶電話與行業、來源漏斗
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9589);
const TODAY='2026-10-05';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const HEAD='統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態';
const ROWS=[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','25','金屬製品製造業','108/09/03','202609','02-2960-0000','12000000','金屬模具、其他金屬製品','有限公司','2'],
 ['24908600','宇駿機械有限公司','新北市板橋區文化路1號','29','機械設備製造業','104/08/14','202608','','3000000','金屬切削工具機','有限公司','1','202606','46500000','華廈(10層含以下有電梯)'],
 ['02198779','蓮莊工業社','新北市新莊區新樹路497巷11號','22','塑膠製品製造業','105/01/12','202605','','','塑膠日用品','獨資','1'],
 ['11111111','老客戶股份有限公司','新北市新莊區中正路9號','25','金屬製品製造業','100/01/01','202609','02-1111-1111','50000000','金屬結構','股份有限公司','1','202509','36720000','住宅大樓(11層含以上有電梯)'],
];
const CSV='﻿'+[HEAD,...ROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const INDEX={generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],months:12,total:4,withPhone:2,latestYm:'2026/09',byYm:{'202609':2,'202608':1,'202605':1},files:[{path:'factory.csv',rows:4}]};
const mk=(id,company,taxId)=>({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2011',capital:'50,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(); await ctx.addInitScript(()=>{try{localStorage.setItem('leads-filters-open','1');}catch(e){}}); await ctx.addInitScript(()=>{try{localStorage.setItem('rate-filter-default','0');}catch(e){}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 // Playwright 後登記的路由先比對：其他清冊一律 404 的要先登記，工廠的兩個檔才接得到
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/factory/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(INDEX)}));
 await ctx.route('**/leads/factory/factory.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:CSV}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9589/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); },[mk('1','老客戶股份有限公司','11111111')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 chk((await pg.$$eval('#subtabs .subtab',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()))).some(t=>t.startsWith('新設工廠'))===false, '找名單底下沒有「新設工廠」按鈕了（版本 327 收進合併頁）');
 await pg.evaluate(()=>window.switchTab('factory')); await pg.waitForSelector('#factory-cards .card'); await pg.waitForTimeout(300);
 const sub=(await pg.textContent('#factory-sub')).replace(/\s+/g,' ');
 chk(/新北市最近 12 個月登記的工廠 4 家（對到電話 2）/.test(sub) && /資料到 2026\/09/.test(sub), `標題：${sub}`);
 // 預設篩選：資本額 300～6,000 萬、公司、我的分公司 → 名祿（新莊、1,200 萬）；老客戶 5,000 萬也在新莊但已在名單（還是列，標已在名單）
 let names=await pg.$$eval('#factory-cards .card .card-name',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 chk(names.length===2 && /名祿/.test(names[1]) && /老客戶/.test(names[0]), `預設篩選後照資本額排：${names.join(' | ')}`);
 chk((await pg.locator('#factory-cards .card:has-text("老客戶") .badge-mine').count())===1, '已在名單的標出來');
 const card=pg.locator('#factory-cards .card:has-text("名祿")');
 chk((await card.locator('.card-name a[href="https://company.g0v.ronny.tw/id/54867253"]').count())===1, '公司名直達商工登記頁（商號走用統編查的規則在 normalize.test.js）');
 const ct=(await card.textContent()).replace(/\s+/g,' ');
 chk(/剛登記工廠/.test(ct) && /2 個廠/.test(ct) && /📞 02-2960-0000/.test(ct) && /🏭 2026\/09 登記工廠（1 個月前）/.test(ct) && /📦 金屬模具、其他金屬製品/.test(ct) && /資本額 12,000 仟/.test(ct) && /金屬製品製造業/.test(ct), `卡片：${ct.slice(0,240)}`);
 chk((await card.locator('.copy-dot').count())===2 && (await card.locator('.card-meta .copy-dot').count())===1 && (await card.locator('.phone-search a').count())===4 && (await card.locator('.phone-search input').count())===0, '公司名、電話後面各有複製點；有電話的也有找電話那排，但沒有貼電話的框');
 // 清掉預設：四家都出來，沒電話的有找電話那排
 await pg.click('#factory-reset'); await pg.waitForTimeout(200);
 await pg.fill('#factory-capMin',''); await pg.fill('#factory-capMax',''); await pg.waitForTimeout(200);
 await pg.locator('#factory-fOrg .chip:has-text("公司")').click(); await pg.locator('#factory-fBranch .chip:has-text("新莊分公司")').click(); await pg.waitForTimeout(300);
 names=await pg.$$eval('#factory-cards .card .card-name',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 chk(names.length===4, `全部 4 家：${names.join(' | ')}`);
 chk((await pg.locator('#factory-cards .card:has-text("宇駿") .phone-search').count())===1, '沒電話的有 Google／地圖／104／1111 那排');
 chk(/登記工廠（2 個月前）/.test(await pg.locator('#factory-cards .card:has-text("宇駿")').textContent()), '2 個月前');
 chk(/蓮莊工業社/.test(names.join('|')), '獨資的工業社也在（組織型態看清冊）');
 // 剛買廠房：只按這顆籤剩宇駿；卡片標籤＋成交年月、總價
 await pg.locator('#factory-fBought .chip:has-text("剛買廠房")').click(); await pg.waitForTimeout(300);
 names=await pg.$$eval('#factory-cards .card .card-name',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 const bt=(await pg.locator('#factory-cards .card:has-text("宇駿")').textContent()).replace(/\s+/g,' ');
 chk(names.length===2 && names.some(x=>/宇駿/.test(x)) && names.some(x=>/老客戶/.test(x)) && /剛買廠房/.test(bt) && /🏢 2026\/06 成交，總價 46,500 仟（華廈）/.test(bt), `剛買廠房：${names.join(' | ')}／${bt.slice(0,200)}`);
 await pg.locator('#factory-fBought .chip:has-text("剛買廠房")').click(); await pg.waitForTimeout(300);
 // 加入一家：帶電話、行業、成立年、資本額；單張加入直接打開
 await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#factory-cards .card')].find(x=>x.textContent.includes('名祿')); c.querySelector('.factory-add-one').click(); });
 await pg.waitForTimeout(1200);
 const rec=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(x=>x.company==='名祿實業有限公司'); return r?{phone:r.phoneRaw,founded:r.founded,capital:r.capital,industry:r.industry,notes:r.notesRaw,source:r.source,next:r.nextDate}:null; });
 chk(rec && rec.phone==='02-2960-0000' && rec.founded==='2019' && rec.capital==='12,000' && rec.industry==='金屬製品製造業' && /^工廠登記 2026-09/.test(rec.notes) && /產品 金屬模具/.test(rec.notes) && /^新設工廠-2026-10-05-1家\.csv$/.test(rec.source), `加進來的：${JSON.stringify(rec)}`);
 chk(await pg.isVisible('#drawer') && /名祿/.test(await pg.textContent('#drawerBody h2')), '單張加入直接打開那一筆');
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300);
 chk((await pg.locator('#factory-cards .card:has-text("名祿") .badge-mine').count())===1, '加完卡片標已在名單');
 // 來源漏斗（摘要檔的數字）認得這個來源
 chk(Object.keys(await pg.evaluate(()=>window.funnelStats().byOrigin)).includes('新設工廠'), '來源漏斗列「新設工廠」');
 // 名單上已經有的客戶剛登記工廠：卡片標 🏭（不用打開新設工廠那一頁）
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(400);
 const fb=await pg.locator('#cards .card:has-text("老客戶") .badge:has-text("新登記工廠")').textContent().catch(()=>'');
 chk(/🏭 新登記工廠 2026\/09/.test(fb), `名單卡片標新登記工廠：${fb}`);
 // 版本 486：名單上的客戶剛買廠房，卡片標成交年月與總價（買在上次聯絡之前也標）
 const bb=await pg.locator('#cards .card:has-text("老客戶") .badge:has-text("剛買廠房")').textContent().catch(()=>'');
 chk(/🏢 剛買廠房 2025\/09・36,720 仟/.test(bb), `名單卡片標剛買廠房：${bb}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

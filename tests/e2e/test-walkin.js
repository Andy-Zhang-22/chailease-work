// 順路上門（版本 513）：行事曆那天有排拜訪，底下列拜訪地點附近「沒電話的剛買／剛租」公司（新設工廠＋產業名單），
// 同一條路 → 同一區 → 鄰區（6 公里內）排、一天最多 5 家；有電話、上網查到電話、成立 15 年以上（剛買廠房除外）、太遠的不列；
// 每家帶開場一句、導航（從拜訪那家出發）、加入名單；過去的日子不列；點公司名展開資料（版本 526）
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9791);
const TODAY='2026-10-05';   // 週一
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const FHEAD='統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態,租廠年月,租廠月租,租廠型態';
const FROWS=[
 ['80000001','甲同路精密有限公司','新北市新莊區中正路200號','2599','其他金屬製品製造','2018/03/01','202604','','20000000','模具','有限公司','1','202603','46500000','廠辦','','',''],
 ['80000002','乙同區塑膠有限公司','新北市新莊區中港路5號','2209','其他塑膠製品製造','2019/03/01','202606','','15000000','塑膠件','有限公司','1','','','','202605','120000','工廠'],
 ['80000003','丙有電話機械有限公司','新北市新莊區中正路300號','2929','其他機械製造','2019/03/01','202606','02-2222-3333','15000000','機械','有限公司','1','202603','30000000','廠辦','','',''],
 ['80000004','丁泰山食品有限公司','新北市泰山區明志路1號','0899','其他食品製造','2020/03/01','202606','','12000000','食品','有限公司','1','','','','202605','80000','工廠'],
 ['80000005','戊老字號五金有限公司','新北市新莊區中正路400號','2599','其他金屬製品製造','2000/03/01','202606','','12000000','五金','有限公司','1','','','','202605','80000','工廠'],
 ['80000006','己淡水電子有限公司','新北市淡水區中正路1號','2639','其他電子零組件製造','2020/03/01','202606','','12000000','電子','有限公司','1','','','','202605','80000','工廠'],
 ['80000007','庚樹林紙業有限公司','新北市樹林區中山路1號','1709','其他紙製品製造','2020/03/01','202606','','12000000','紙箱','有限公司','1','','','','202605','80000','工廠'],
];
const FCSV='﻿'+[FHEAD,...FROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const FINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],months:12,total:FROWS.length,withPhone:1,bought:2,latestYm:'2026-09',files:[{path:'factory.csv',rows:FROWS.length}]};
const IHEAD='統編,名稱,類別,地址,資本額,實收資本額,首見年月,設立日期,組織別,行業代號,行業,電話,場所,新場所年月,新場所,建照年月,建照用途,建照造價,建照種類,建照地址,補助年月,補助金額,補助計畫,補助來源,遷入年月,遷入月租,遷入坪數,買入年月,買入總價,買入坪數';
const pad=(a)=>{ while(a.length<24) a.push(''); return a; };
const IROWS=[
 [...pad(['80000011','辛同區顧問有限公司','剛搬進新租辦公室','新北市新莊區思源路88號5樓','10000000','','202606','2021/02/01','有限公司','702000','其他管理顧問','']),'202606','90000','60','','',''],
 [...pad(['80000012','壬板橋貿易有限公司','剛買辦公室／廠辦','新北市板橋區文化路1號12樓','30000000','','202606','2020/02/01','有限公司','456000','其他批發','']),'','','','202605','52000000','80'],
 [...pad(['80000013','癸查到電話科技有限公司','剛搬進新租辦公室','新北市新莊區思源路99號','10000000','','202606','2021/02/01','有限公司','620000','電腦程式設計','']),'202606','90000','60','','',''],
];
const ICSV='﻿'+[IHEAD,...IROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const IINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],baseline:'202606',total:IROWS.length,withPhone:0,byKind:{},files:[{path:'industry.csv',rows:IROWS.length}]};
const mk=(id,company,address,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2012',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address,city:'新北市',district:(address.match(/新北市(..區)/)||[])[1]||'',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01',...extra});
const SEED=[ mk('1','今天拜訪甲有限公司','新北市新莊區中正路100號'), mk('2','上週拜訪乙有限公司','新北市新莊區中正路150號') ];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/factory/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(FINDEX)}));
 await ctx.route('**/leads/factory/factory.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:FCSV}));
 await ctx.route('**/leads/industry/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(IINDEX)}));
 await ctx.route('**/leads/industry/industry.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:ICSV}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9791/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now();
   await window.Store.addLog({recordId:'1',date:'2026-09-29',text:'老闆說可以過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-05',meetingArrive:'10:00',createdAt:now-6e8});
   await window.Store.addLog({recordId:'2',date:'2026-09-25',text:'約上週',outcome:'contacted',meeting:true,meetingDate:'2026-09-30',createdAt:now-7e8});
   await window.Store.setState({recordId:'1',nextDate:'2026-10-05',outcome:'contacted',lastDate:'2026-09-29',updatedAt:now});
   await window.Store.setState({recordId:'2',nextDate:'2026-10-20',outcome:'contacted',lastDate:'2026-09-30',updatedAt:now});
   // 上網查到電話的（found-phones）：打電話就好，不列
   localStorage.setItem('found-phones', JSON.stringify({ by: { '80000013': { tel: '02-2222-3333', conf: '確定', note: '', src: 'web' } } }));
 },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 await pg.click('.tab[data-tab="cal"]'); await pg.waitForTimeout(400);
 await pg.waitForSelector('#paneCal .walkin-row',{timeout:8000}).catch(()=>{});
 const rows=await pg.locator('#paneCal .walkin-row').allTextContents();
 const names=rows.map(t=>(t.match(/[甲乙丙丁戊己庚辛壬癸]\S*?有限公司/)||[''])[0]);
 const cap=await pg.locator('#paneCal .walkin .cal-cap').textContent().catch(()=>'');
 chk(/順路可以進去（附近沒電話的剛買／剛租，共 6 家）/.test(cap), `今天有拜訪：底下列順路可以進去的 5 家：${cap}`);
 chk(rows.length===5 && JSON.stringify(names)==='["甲同路精密有限公司","乙同區塑膠有限公司","辛同區顧問有限公司","壬板橋貿易有限公司","丁泰山食品有限公司"]', `同一條路 → 同一區（剛租廠房在剛搬辦公室前）→ 鄰區照遠近；有電話、成立 15 年以上、太遠（淡水）、第 6 家（樹林）先收在看更多：${JSON.stringify(names)}`);
 chk(!rows.some(t=>/癸查到電話/.test(t)), '上網查到電話的不列');
 const r0=pg.locator('#paneCal .walkin-row').first();
 const t0=(await r0.textContent()).replace(/\s+/g,' ');
 chk(/剛買廠房/.test(t0) && /現在該打/.test(t0) && /同一條路/.test(t0) && /開場：恭喜買了新廠房/.test(t0) && (await r0.locator('button:has-text("加入名單")').count())===1, `第一家帶籤、現在該打、同一條路、開場、加入名單：${t0}`);
 const href=await r0.locator('a:has-text("導航")').getAttribute('href');
 chk(/origin=.*%E4%B8%AD%E6%AD%A3%E8%B7%AF100/.test(href) && /destination=.*%E4%B8%AD%E6%AD%A3%E8%B7%AF200/.test(href), '導航從拜訪那家出發');
 chk(/鄰區 泰山區，約 3 公里/.test(rows[4]||''), `鄰區寫區名與距離：${(rows[4]||'').replace(/\s+/g,' ')}`);
 // 看更多（版本 526）：還有 1 家（樹林，鄰區約 6 公里），按了才列、按鈕不見
 const moreBtn=pg.locator('#paneCal .walkin-more');
 chk(await moreBtn.isVisible() && /看更多（還有 1 家）/.test(await moreBtn.textContent()), `底下有看更多：${await moreBtn.textContent()}`);
 await moreBtn.click(); await pg.waitForTimeout(200);
 const all=await pg.locator('#paneCal .walkin-row').allTextContents();
 chk(all.length===6 && /庚樹林紙業/.test(all[5]) && await moreBtn.isHidden(), `按看更多列出第 6 家、按鈕收起：${all.length}`);
 // 版本 526：點公司名展開這家的資料（統編、負責人、資本額、成立、做什麼、買的那一戶、Google）；負責人當場查商工登記（這裡換成假的）
 await pg.evaluate(()=>{ window.__regCalls=0; window.Registry.lookupCompany=async({taxId})=>{ window.__regCalls++; return { ok:true, data:{ taxId, owner:'王O明', status:'核准設立', capital:'20,000' } }; }; });
 const info=r0.locator('.walkin-info');
 chk(await info.isHidden(), '資料一開始收著');
 await r0.locator('.walkin-name').click(); await pg.waitForTimeout(300);
 const it=(await info.textContent()).replace(/\s+/g,' ');
 chk(await info.isVisible() && /統編\s*80000001/.test(it) && /負責人\s*王O明/.test(it) && /資本額\s*20,000 仟/.test(it) && /成立\s*8 年/.test(it) && /做什麼\s*模具・其他金屬製品製造/.test(it) && /2026\/03 成交/.test(it), `點公司名展開資料：${it}`);
 chk((await info.locator('a:has-text("Google 搜尋")').count())===1 && /maps\/search/.test(await info.locator('a:has-text("地圖")').getAttribute('href')), 'Google 搜尋、地圖／街景連結');
 await r0.locator('.walkin-name').click(); await pg.waitForTimeout(200);
 await r0.locator('.walkin-name').click(); await pg.waitForTimeout(200);
 chk(await info.isVisible() && (await pg.evaluate(()=>window.__regCalls))===1, '再點收起、再點打開，不重查商工登記');
 if (process.env.SHOT) { await pg.setViewportSize({width:390,height:900}); await pg.waitForTimeout(300); await r0.scrollIntoViewIfNeeded(); await pg.locator('#paneCal .walkin').screenshot({path:process.env.SHOT}); await pg.setViewportSize({width:1300,height:1100}); }
 // 找不到電話，收起來（版本 526）：第二家收起來 → 不列、底下「已收起的」有它；放回來 → 回到清單；設定 walkin-parked 會同步
 await pg.locator('#paneCal .walkin-row:has-text("乙同區塑膠") button:has-text("找不到電話，收起來")').click(); await pg.waitForTimeout(300);
 let nm=(await pg.locator('#paneCal .walkin-row .walkin-name').allTextContents()).join('|');
 const pk=pg.locator('#paneCal details.walkin-parked');
 chk(!/乙同區塑膠/.test(nm) && /庚樹林紙業/.test(nm) && /已收起的（找不到電話，1 家）/.test(await pk.locator('summary').textContent()) && /80000002/.test(await pg.evaluate(()=>localStorage.getItem('walkin-parked'))), `收起來：不列、下一家補上、底下有已收起的：${nm}`);
 await pk.locator('summary').click(); await pk.locator('button:has-text("放回來")').click(); await pg.waitForTimeout(300);
 nm=(await pg.locator('#paneCal .walkin-row .walkin-name').allTextContents()).join('|');
 chk(/乙同區塑膠/.test(nm) && (await pg.locator('#paneCal details.walkin-parked').count())===0 && !(await pg.evaluate(()=>localStorage.getItem('walkin-parked'))), `放回來：回到清單：${nm}`);
 // 加入名單 → 進名單、按鈕變已加入
 await r0.locator('button:has-text("加入名單")').click(); await pg.waitForTimeout(1200);
 const added = await pg.evaluate(()=> (window.customerViews ? window.customerViews() : []).some(v=>v.company==='甲同路精密有限公司'));
 chk(added, '加入名單後名單裡有這家');
 // 版本 558：加進名單、打完判斷後刪掉 → 順路清單馬上不列（以前候選池是暫存的，要重新整理才會消失）
 const addedId = await pg.evaluate(()=>window.customerViews().find(v=>v.company==='甲同路精密有限公司').id);
 if (await pg.locator('#importer').isVisible()) { await pg.evaluate(()=>document.querySelector('#importer .drawer-close').click()); await pg.waitForTimeout(300); }
 if (!(await pg.locator('#drawer').isVisible())) { await pg.evaluate((i)=>window.openCustomer(i),addedId); }
 await pg.waitForSelector('#drawerBody h2');
 await pg.locator('#drawerBody button:has-text("刪除這筆")').click(); await pg.waitForTimeout(300); await pg.click('.ask-overlay .btn:has-text("不是目標")'); await pg.waitForTimeout(1000);
 chk(await pg.evaluate(()=>window.deletedCompany('甲同路精密有限公司','') && !window.customerViews().some(v=>v.company==='甲同路精密有限公司')), '名單上刪掉了、記成排除');
 await pg.evaluate((d)=>window.openCalendar(d),TODAY); await pg.waitForTimeout(600);
 nm=(await pg.locator('#paneCal .walkin-row .walkin-name').allTextContents()).join('|');
 chk(nm.length>0 && !/甲同路/.test(nm), `加進名單又刪掉的，順路清單不再列：${nm}`);
 // 過去的日子不列
 await pg.evaluate(()=>window.openCalendar('2026-09-30')); await pg.waitForTimeout(500);
 chk((await pg.locator('#paneCal .walkin-row').count())===0, '過去的日子（去過的）不列順路上門');
 chk(!errs.length, `沒有頁面錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 if (bad) { console.log(`${bad} 個失敗`); process.exit(1); }
 console.log('全部通過');
})().catch(e=>{ console.error(e); process.exit(1); });

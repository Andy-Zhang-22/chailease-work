// 政府標案得標分頁（g0v 標案 API 的決標公告，版本 378）：讀資料、預設篩選、卡片（標案、機關、金額、決標日）、加入客戶名單帶電話與備註、來源漏斗、名單卡片標 🏆
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9598);
const TODAY='2026-10-05';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const HEAD='統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件';
const ROWS=[
 ['54867253','名祿營造有限公司','公司登記','新北市新莊區中正路100號','02-2960-0000','2026-09-28','某國小校舍整修工程','新北市政府教育局','12500000','2','2026-08-05','1150923-1','108/09/03','12000000',JSON.stringify([['2026-09-28','某國小校舍整修工程','新北市政府教育局','12500000'],['2026-08-05','某公園步道工程','新北市政府工務局','3000000']])],
 ['24908600','宇駿工程有限公司','公司登記','新北市板橋區文化路1號','','2026-08-20','道路養護工程','新北市政府工務局','3000000','1','2026-08-20','1150820-2','104/08/14','3000000'],
 ['02198779','蓮莊水電行','商業登記','新北市新莊區新樹路497巷11號','','2026-05-12','水電修繕','某公所','800000','1','2026-05-12','1150512-3','105/01/12',''],
 ['11111111','老客戶股份有限公司','公司登記','新北市新莊區中正路9號','02-1111-1111','2026-09-30','機房設備採購','某署','50000000','1','2026-09-30','1150930-1','100/01/01','50000000'],
 // 版本 409：聯絡過（9/29）之後又得標（10/01）→ 📈 有新變化；名單裡沒電話的，打開詳細頁從標案資料貼上手機。兩家放板橋，預設篩選（我的分公司）不會列
 ['22222222','舊客戶股份有限公司','公司登記','新北市板橋區文化路2號','02-2222-3333','2026-10-01','辦公設備採購','某局','8000000','1','2026-10-01','1151001-1','100/01/01','5000000',JSON.stringify([['2026-10-01','辦公設備採購','某局','8000000'],['2026-06-10','冷氣汰換','某校','1200000'],['2026-03-02','清潔勞務','某所','500000']])],
 ['33333333','補電話股份有限公司','公司登記','新北市板橋區文化路3號','0922-333-444','2026-09-15','清潔服務','某所','1200000','1','2026-09-15','1150915-1','100/01/01','5000000'],
];
const CSV='﻿'+[HEAD,...ROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const INDEX={generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],days:180,total:4,withPhone:2,latestDate:'2026-09-30',files:[{path:'pcc.csv',rows:4}]};
const mk=(id,company,taxId)=>({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2011',capital:'50,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(); await ctx.addInitScript(()=>{try{localStorage.setItem('leads-filters-open','1');}catch(e){}}); await ctx.addInitScript(()=>{try{localStorage.setItem('rate-filter-default','0');}catch(e){}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 // Playwright 後登記的路由先比對：其他清冊一律 404 的要先登記，這一頁的兩個檔才接得到
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(INDEX)}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:CSV}));
 // 版本 508：近年每年得標金額——舊客戶後台算好了；補電話還沒，打開時瀏覽器自己去標案 API 算（這裡接假的 API）
 await ctx.route('**/leads/pcc/yearly.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({by:{'22222222':{at:'2026-10-03',last:'2026-10-01',y:{2026:{n:15000000,c:2,o:12000000,x:500000,xc:1},2025:{n:9000000,c:3,o:0,x:0,xc:0}}}}})}));
 let apiCalls=0, termCalls=0;
 // 版本 605：標案條件——詳細頁打開時用統編搜（不帶 page）＋查明細（案號 JT）；跟近年得標（帶 page）分開算
 const T_NOTICE={'領投開標:是否須繳納押標金:押標金額度':'新臺幣40萬元整','領投開標:是否須繳納押標金':'是','其他:履約期限':'決標次日起150日曆天內交貨','其他:契約是否訂有依物價指數調整價金規定':'否，招標文件未訂物價指數調整條款'};
 const T_AWARD={'投標廠商:投標廠商1:廠商代碼':'22222222','投標廠商:投標廠商1:是否得標':'是','投標廠商:投標廠商1:履約起迄日期':''};
 await ctx.route('https://pcc-api.openfun.app/**',r=>{ const u=r.request().url();
   if(u.includes('searchbycompanyid')&&!u.includes('page=')){ termCalls++; return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({records:[{date:20261002,filename:'BT',job_number:'JT',unit_id:'UT',brief:{type:'決標公告',title:'辦公設備採購'}}]})}); }
   if(u.includes('job_number=JT')){ termCalls++; return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({records:[{date:20260901,filename:'TT',brief:{type:'公開招標公告'},detail:T_NOTICE},{date:20261002,filename:'BT',brief:{type:'決標公告'},detail:T_AWARD}]})}); }
   apiCalls++;
   const b=u.includes('searchbycompanyid')?{total_pages:1,records:[{date:20260915,filename:'F1',job_number:'J1',unit_id:'U1',award_amount:1200000,brief:{type:'決標公告',title:'清潔服務',companies:{ids:['33333333'],names:['補電話股份有限公司'],id_key:{'33333333':['投標廠商:投標廠商1:廠商代碼']},name_key:{'補電話股份有限公司':['投標廠商:投標廠商1:廠商名稱','決標品項:第1品項:得標廠商1:得標廠商']}}}}]}:{records:[]};
   return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(b)}); });
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9598/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); await window.Store.addLog({recordId:'2',date:'2026-09-29',text:'老闆說年底再談',outcome:'contacted',createdAt:Date.now()-1e6}); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); },[mk('1','老客戶股份有限公司','11111111'), {...mk('2','舊客戶股份有限公司','22222222'),outcome:'contacted',lastDate:'2026-09-29',nextDate:'2026-11-20',address:'新北市板橋區文化路2號',district:'板橋區'}, {...mk('3','補電話股份有限公司','33333333'),phoneRaw:'',phones:[],address:'新北市板橋區文化路3號',district:'板橋區'}]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 chk((await pg.$$eval('#subtabs .subtab',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()))).some(t=>t.startsWith('政府標案'))===false, '找名單底下沒有「政府標案得標」按鈕（跟其他來源一樣收進合併頁）');
 await pg.evaluate(()=>window.switchTab('pcc')); await pg.waitForSelector('#pcc-cards .card'); await pg.waitForTimeout(300);
 const sub=(await pg.textContent('#pcc-sub')).replace(/\s+/g,' ');
 chk(/新北市最近 180 天得標的廠商 4 家（有電話 2）/.test(sub) && /資料到 2026-09-30/.test(sub), `標題：${sub}`);
 // 預設篩選：資本額 300～6,000 萬、公司、我的分公司 → 名祿（新莊、1,200 萬）；老客戶 5,000 萬也在新莊但已在名單（還是列，標已在名單）
 let names=await pg.$$eval('#pcc-cards .card .card-name',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 chk(names.length===2 && /名祿/.test(names[1]) && /老客戶/.test(names[0]), `預設篩選後照資本額排：${names.join(' | ')}`);
 chk((await pg.locator('#pcc-cards .card:has-text("老客戶") .badge-mine').count())===1, '已在名單的標出來');
 const card=pg.locator('#pcc-cards .card:has-text("名祿")');
 chk((await card.locator('.card-name a[href="https://company.g0v.ronny.tw/id/54867253"]').count())===1, '公司名直達商工登記頁（商號走用統編查的規則在 normalize.test.js）');
 const ct=(await card.textContent()).replace(/\s+/g,' ');
 chk(/📜 2026\/08\/05 新北市政府工務局「某公園步道工程」，決標 3,000 仟/.test(ct), `標案頁卡片列第二件（版本 425）：${ct.slice(0,200)}`);
 chk(/剛得標/.test(ct) && /得標 2 件/.test(ct) && /📞 02-2960-0000/.test(ct) && /🏆 2026\/09\/28 決標（1 個月前）/.test(ct) && /📜 某國小校舍整修工程/.test(ct) && /🏛 新北市政府教育局/.test(ct) && /💵 決標 12,500 仟/.test(ct) && /資本額 12,000 仟/.test(ct), `卡片：${ct.slice(0,260)}`);
 chk((await card.locator('.copy-dot').count())===2 && (await card.locator('.card-meta .copy-dot').count())===1 && (await card.locator('.phone-search a').count())===4 && (await card.locator('.phone-search input').count())===0, '公司名、電話後面各有複製點；有電話的也有找電話那排，但沒有貼電話的框');
 // 清掉預設：四家都出來，沒電話的有找電話那排
 await pg.click('#pcc-reset'); await pg.waitForTimeout(200);
 await pg.fill('#pcc-capMin',''); await pg.fill('#pcc-capMax',''); await pg.waitForTimeout(200);
 await pg.locator('#pcc-fOrg .chip:has-text("公司登記")').click(); await pg.locator('#pcc-fBranch .chip:has-text("新莊分公司")').click(); await pg.waitForTimeout(300);
 names=await pg.$$eval('#pcc-cards .card .card-name',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 chk(names.length===6, `全部 6 家：${names.join(' | ')}`);
 chk((await pg.locator('#pcc-cards .card:has-text("宇駿") .phone-search').count())===1, '沒電話的有 Google／地圖／104／1111 那排');
 chk(/決標（2 個月前）/.test(await pg.locator('#pcc-cards .card:has-text("宇駿")').textContent()), '2 個月前');
 chk(/蓮莊水電行/.test(names.join('|')), '商業登記的水電行也在（組織型態看公告）');
 // 加入一家：帶電話、行業、成立年、資本額；單張加入直接打開
 await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#pcc-cards .card')].find(x=>x.textContent.includes('名祿')); c.querySelector('.pcc-add-one').click(); });
 await pg.waitForTimeout(1200);
 const rec=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(x=>x.company==='名祿營造有限公司'); return r?{phone:r.phoneRaw,founded:r.founded,capital:r.capital,industry:r.industry,notes:r.notesRaw,source:r.source,next:r.nextDate}:null; });
 chk(rec && rec.phone==='02-2960-0000' && rec.founded==='2019' && rec.capital==='12,000' && rec.industry==='' && /^政府標案得標 2026-09-28，某國小校舍整修工程，招標機關 新北市政府教育局，決標 12,500 仟，共 2 件/.test(rec.notes) && /^政府標案得標-2026-10-05-1家\.csv$/.test(rec.source), `加進來的（產業別留空不猜）：${JSON.stringify(rec)}`);
 { const t=await pg.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}); chk(rec && rec.next===t, `版本 590：從找名單加入的，下次聯絡日填加入當天：${rec&&rec.next} vs ${t}`); }
 chk(await pg.isVisible('#drawer') && /名祿/.test(await pg.textContent('#drawerBody h2')), '單張加入直接打開那一筆');
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300);
 chk((await pg.locator('#pcc-cards .card:has-text("名祿") .badge-mine').count())===1, '加完卡片標已在名單');
 // 來源漏斗（摘要檔的數字）認得這個來源
 chk(Object.keys(await pg.evaluate(()=>window.funnelStats().byOrigin)).includes('政府標案得標'), '來源漏斗列「政府標案得標」');
 chk((await pg.evaluate(()=>window.funnelStats().byOrigin))['政府標案得標'].n===1, '剛加的那家算在這個來源');
 // 名單上已經有的客戶剛得標：卡片標 🏆（不用打開那一頁）
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(400);
 const fb=await pg.locator('#cards .card:has-text("老客戶") .badge:has-text("剛得標")').textContent().catch(()=>'');
 chk(/🏆 剛得標 2026\/09\/30（50,000 仟）/.test(fb), `名單卡片標剛得標、帶日期與金額（版本 409）：${fb}`);
 // 版本 409：聯絡過之後又得標 → 📈 得標；詳細頁一行得標資料
 const ob=await pg.locator('#cards .card:has-text("舊客戶") .badge-opp:has-text("📈")').textContent().catch(()=>'');
 chk(/📈 得標 8,000 仟/.test(ob), `聯絡過（9/29）之後得標（10/01）→ 有新變化：${ob}`);
 chk((await pg.locator('#cards .card:has-text("老客戶") .badge-opp:has-text("📈")').count())===0, '沒聯絡過的（new）不標有新變化，本來就在待打清單');
 const calls0=apiCalls, tcalls0=termCalls;   // 前面「名祿」單張加入時打開過詳細頁，它剛得標、後台沒算過，會當場查一次
 await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#cards .card')].find(x=>x.textContent.includes('舊客戶')); c.querySelector('.card-name').click(); }); await pg.waitForTimeout(500);
 const al=(await pg.locator('#drawerBody .award-line').textContent().catch(()=>'')).replace(/\s+/g,' ');
 chk(/🏆 政府標案得標 2026\/10\/01：某局「辦公設備採購」，決標 8,000 仟/.test(al), `詳細頁一行得標：${al}`);
 // 版本 425：近三件——第一件就是上面那行，再列第二、三件
 const prev=(await pg.locator('#drawerBody .award-prev').allTextContents()).map(x=>x.replace(/\s+/g,' ').trim());
 chk(prev.length===2 && /2026\/06\/10：某校「冷氣汰換」，決標 1,200 仟/.test(prev[0]) && /2026\/03\/02：某所「清潔勞務」，決標 500 仟/.test(prev[1]), `詳細頁再列前兩件：${prev.join(' / ')}`);
 // 版本 508：近年每年得標金額（後台算好的）
 const yl=(await pg.locator('#drawerBody .award-yearly').textContent().catch(()=>'')).replace(/\s+/g,' ');
 chk(/📊 近年得標（只算它自己得標的）：2026 到 10\/3 15,000 仟（2 件）｜2025 9,000 仟（3 件）｜2024 0｜2023 0/.test(yl) && /另有變更設計追加（沒算進上面）：2026 500 仟/.test(yl) && /大多是預約／開口契約，金額是上限/.test(yl), `詳細頁近年每年得標金額：${yl}`);
 chk(apiCalls===calls0, '後台算好的不再去查標案 API');
 // 版本 605：標案條件——第一件下面兩行（讀得到的＋估算），前兩件在搜尋第一頁找不到就不寫
 await pg.waitForFunction(()=>/押標金/.test((document.querySelector('#drawerBody .award-terms')||{textContent:''}).textContent),null,{timeout:8000}).catch(()=>{});
 // 版本 613：條件與估算預設收著，點「看標案條件與估算」才展開，再點收起來
 const fold=await pg.evaluate(()=>{ const b=document.querySelector('#drawerBody .award-terms-toggle'); const vis=()=>[...document.querySelectorAll('#drawerBody .award-terms-line')].filter(x=>x.offsetParent!==null).length; const o={shown:!!b&&b.offsetParent!==null, text0:b?b.textContent:'', before:vis()}; if(b){ b.click(); o.open=vis(); o.text1=b.textContent; b.click(); o.again=vis(); b.click(); } return o; });
 chk(fold.shown && /▸ 看標案條件與估算/.test(fold.text0) && fold.before===0 && fold.open===2 && /▾ 收起/.test(fold.text1) && fold.again===0, `標案條件預設收著、點了才展開、再點收起：${JSON.stringify(fold)}`);
 const tl=(await pg.locator('#drawerBody .award-terms-line').allTextContents()).map(x=>x.replace(/\s+/g,' ').trim());
 chk(tl.length===2 && /📋 條件：押標金 400 仟・工期 150 日曆天・物價調整：無/.test(tl[0]) && /🧮 估算：每月估驗約 1,600 仟・履約保證金約 400 仟～800 仟・保留款約 400 仟/.test(tl[1]) && /實際看契約/.test(tl[1]), `詳細頁標案條件：${tl.join(' / ')}`);
 chk(termCalls-tcalls0===2 && await pg.evaluate(()=>!!JSON.parse(localStorage.getItem('pcc-terms-live-v1')||'{}')['22222222']), `查了 ${termCalls-tcalls0} 次、存在這台裝置`);
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300);
 // 版本 409：沒電話的打開詳細頁，從公開資料（標案）貼上手機
 await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#cards .card')].find(x=>x.textContent.includes('補電話')); c.querySelector('.card-name').click(); }); await pg.waitForTimeout(1500);
 const filled=await pg.evaluate(async()=>{ const all=await window.Store.allRecords(); const r=all.find(x=>x.company==='補電話股份有限公司'); const st=await window.Store.allStates(); const s=Object.values(st||{}).find(x=>x.recordId===r.id)||{}; return {edit:s.edits&&s.edits.phoneRaw, from:s.phoneSource&&s.phoneSource.name, shown:(document.querySelector('#drawerBody')||{textContent:''}).textContent.includes('0922-333-444')}; });
 chk(filled.edit==='0922-333-444' && filled.from==='政府標案得標' && filled.shown, `打開詳細頁自動從標案資料貼上手機、畫面也更新：${JSON.stringify(filled)}`);
 // 版本 508：剛得標、後台還沒算到的，打開時當場算，存在這台裝置
 await pg.waitForFunction(()=>/1,200 仟/.test((document.querySelector('#drawerBody .award-yearly')||{textContent:''}).textContent),null,{timeout:8000}).catch(()=>{});
 const yl2=(await pg.locator('#drawerBody .award-yearly').textContent().catch(()=>'')).replace(/\s+/g,' ');
 chk(/📊 近年得標（只算它自己得標的）：2026 到 10\/5 1,200 仟（1 件）｜2025 0/.test(yl2) && apiCalls===calls0+1, `當場算（查 ${apiCalls-calls0} 次）：${yl2}`);
 chk(await pg.evaluate(()=>!!JSON.parse(localStorage.getItem('pcc-yearly-live-v1')||'{}')['33333333']), '算好的存在這台裝置');
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

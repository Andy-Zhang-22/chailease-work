// 每日新名單：商行以外五頁揉在一起（使用者：「除了商行那頁外其他五頁揉在一起，照總分挑但每分頁至少保底」）——同一家在好幾頁的訊號加總、排第一、每頁保底
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9567);
const TODAY='2026-10-05';   // 週一
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const LHEAD='統一編號,公司名稱,公司所在地,代表人,資本額,核准設立日期,核准變更日期,案由或變更事項,營業項目,縣市,清冊,期別';
const LROWS=[
 ['11111111','甲一精密有限公司','新北市新莊區中正路1號','王一','30000000','108/10/01','115/08/20','增資、所營事業變更','CC01080 電子零組件製造業','新北市','change','11508'],
 ['22222222','乙二機械股份有限公司','新北市泰山區中港西路2號','李二','10000000','','115/08/21','增資','CB01010 機械設備製造業','新北市','change','11508'],
 ['33333333','丙三工程有限公司','新北市五股區五權路3號','張三','20000000','','115/08/22','增資','E601010 電器承裝業','新北市','change','11508'],
 ['44444444','丁四貿易有限公司','新北市新莊區中正路4號','陳四','10000000','','115/08/23','增資','F118010 資訊軟體批發業','新北市','change','11508'],
 ['24908655','多訊號無設備有限公司','新北市新莊區中正路105號','周五','20000000','110/08/14','115/08/24','增資、所營事業變更','CB01010 機械設備製造業','新北市','change','11508'],
 // 版本 408：跟同業借不再算明確訊號，買設備兩訊號改用本期增資當第二個明確訊號（測試意圖不變：買設備＋兩訊號）
 ['24908666','買設備兩訊號有限公司','新北市新莊區中正路106號','周六','20000000','110/08/14','115/08/24','增資','CB01010 機械設備製造業','新北市','change','11508'],
];
const LCSV='﻿'+[LHEAD,...LROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 版本 680：乙二的資本額 50,000 仟 → 10,000 仟——跟同業借的只有本命區、10,000 仟以下的照挑，乙二要挑得進來下面才驗得到訪談內容
// 版本 432：index.json 帶歷期增資（乙二 11506、11508 兩期都增資＝半年內增資 2 次）
const LINDEX={latest:'11508',generatedAt:'2026-09-26T17:00:00.000Z',periods:{'11508':{generatedAt:'2026-09-26T17:00:00.000Z',period:'11508',files:[{city:'新北市',type:'change',path:'11508/新北市-change.csv',rows:4,capitalUp:4}]}},capitalUp:{'22222222':['11506','11508']}};
const CHEAD='案件類別,登記編號,客戶統編,客戶名稱,金主統編,金主名稱,契約起,契約迄,擔保金額,標的物所在地,標的物件數,登記核准日,註銷日,成立日期';
const CROWS=[
 // 動保半年內剛買設備的算訊號、排前面（版本 344 使用者更正：有需求才買設備）
 ['動產抵押登記','115新經動字第000999號','22222222','乙二機械股份有限公司','20000002','和潤企業股份有限公司','2026/08/15','2031/08/15','9000000','新北市泰山區中港西路2號','2','2026/08/20','','108/01/01'],
 ['附條件買賣登記','112新經動字第004821號','28451237','禾泰精密工業有限公司','20000001','新鑫股份有限公司','2023/10/15','2026/10/14','12000000','新北市新莊區五權一路12號','3','2023/10/20','','111/10/01'],
 ['動產抵押登記','111新經動字第006913號','53217846','昱昌汽車貨運股份有限公司','20000002','和潤企業股份有限公司','2022/11/12','2026/11/12','8600000','新北市五股區五權路88號','2','2022/11/20','','112/03/05'],
 ['動產抵押登記','110新經動字第007355號','80126745','泓宇塑膠射出有限公司','20000003','合迪股份有限公司','2021/11/28','2026/11/28','4500000','新北市泰山區中港西路301巷','4','2021/12/01','','112/01/01'],
 ['動產抵押登記','113新經動字第001204號','16938054','巨鎰金屬製品有限公司','20000004','裕融企業股份有限公司','2024/02/15','2027/02/15','6800000','新北市新莊區化成路500號','1','2024/02/20','','113/01/01'],
 ['動產抵押登記','109新經動字第000100號','11111112','老早過期有限公司','20000002','和潤企業股份有限公司','2017/01/01','2020/01/01','3000000','新北市三重區重新路1號','1','2017/01/05','',''],
 ['附條件買賣登記','113新經動字第002000號','22222223','自家客戶有限公司','05072925','中租迪和股份有限公司','2024/01/01','2026/10/30','5000000','新北市新莊區中正路1號','1','2024/01/05','',''],
 ['動產抵押登記','115新經動字第001100號','24908666','買設備兩訊號有限公司','20000002','和潤企業股份有限公司','2026/09/10','2031/09/10','5000000','新北市新莊區中正路106號','1','2026/09/15','','110/08/14'],
 // 版本 408：本期擴張不再算明確訊號，多訊號無設備改靠「動保 2 家金主」（兩年前跟兩家銀行的舊動保，不算最近買設備）湊第三個明確訊號
 ['動產抵押登記','113新經動字第000900號','24908655','多訊號無設備有限公司','20000011','假一商業銀行股份有限公司','2024/05/10','2029/05/10','5000000','新北市新莊區中正路105號','1','2024/05/15','','110/08/14'],
 ['動產抵押登記','113新經動字第000901號','24908655','多訊號無設備有限公司','20000012','假二商業銀行股份有限公司','2024/08/10','2029/08/10','5000000','新北市新莊區中正路105號','1','2024/08/15','','110/08/14'],
];
const CCSV='﻿'+[CHEAD,...CROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const CINDEX={generatedAt:'2026-09-26T14:36:42.637Z',dataThrough:'2026/07/02',total:19541,kept:CROWS.length,files:[{path:'ntpc.csv',rows:CROWS.length}]};
const BHEAD='統編,名稱,組織別,資本額,設立日期,地址,行業代號,行業,行業2,行業3,開發票,負責人,稅籍資本額,商業登記';
const BROWS=[
 ['61111111','新莊好商行','獨資','12000000','2023/03/01','新北市新莊區中正路371號','4311','水電工程','','','Y','王好人','12000000','Y'],
 ['62222222','板橋企業社','合夥','1500000','2010/05/01','新北市板橋區文化路1號','472','五金','','','Y','李板橋','1500000','Y'],
 ['64444444','新設小商行','獨資','3000000','2024/01/01','新北市新莊區中正路2號','471','雜貨','','','N','','3000000','N'],
 ['63333333','只有稅籍商行','獨資','60000000','2003/08/01','新北市新莊區中正路1號','481','水電','','','N','','60000000','N'],
];
const BCSV='\uFEFF'+[BHEAD,...BROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const BINDEX={generatedAt:'2026-09-29T13:00:00.000Z',fileDate:'29-SEP-26',cities:['新北市'],minCapital:500000,total:3,byOrg:{'獨資':2,'合夥':1},byDist:{'新莊區':2,'板橋區':1},withOwner:2,taxOnly:1,files:[{path:'biz.csv',rows:3}]};
const THEAD='統編,名稱,英文名稱,地址,代表人,電話,傳真,原始登記日期,核發日期,進口,出口,成立日期,資本額';
const TROWS=[
 ['70000001','晨光貿易有限公司','MORNING TRADE','新北市新莊區中正路100號','王O明','02-2990-1234','','2026/08/20','2026/09/10','Y','Y','108/10/01','12000000'],
 ['70000002','板橋出口有限公司','','新北市板橋區文化路1號','李O華','02-2960-1111','','2025/01/15','2025/01/15','N','Y','110/03/01','3000000'],
 ['22222222','乙二機械股份有限公司','','新北市泰山區中港西路2號','李O二','0912-345-678','','2026/07/01','2026/07/01','Y','Y','108/01/01','10000000'],
 ['70000003','沒電話貿易有限公司','','新北市新莊區中正路371號','','','','2026/09/01','2026/09/01','Y','Y','',''],
 ['24908633','兩百萬手機有限公司','','新北市新莊區中正路103號','','0933-111-222','','2026/09/01','2026/09/01','Y','Y','110/08/14','900000'],
 ['24908655','多訊號無設備有限公司','','新北市新莊區中正路105號','','0966-333-444','','2026/09/01','2026/09/01','Y','Y','110/08/14','20000000'],
];
const TCSV='\uFEFF'+[THEAD,...TROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const TINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],months:24,total:3,withPhone:2,recent:3,files:[{path:'trade.csv',rows:3}]};
const NHEAD='統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額';
const NROWS=[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','4582','運動用品、器材批發業','108/09/03','202609','02-2960-0000','12000000'],
 ['24908600','沒電話請人有限公司','新北市板橋區文化路1號','4552','服裝及其配件批發業','104/08/14','202608','','3000000'],
 ['24908611','小資市話有限公司','新北市新莊區中正路101號','4552','服裝及其配件批發業','110/08/14','202609','02-2960-1111','900000'],
 ['24908622','小資手機有限公司','新北市新莊區中正路102號','4552','服裝及其配件批發業','110/08/14','202609','0912-345-678','900000'],
 // 版本 436：資本額 800 萬、有手機，以前會挑，現在未達 1,000 萬不挑
 ['24908644','八百萬手機有限公司','新北市新莊區中正路104號','4552','服裝及其配件批發業','110/08/14','202609','0955-666-777','8000000'],
 // 版本 374：規模符合（300～6,000 萬）且有手機的排在「有手機」前面——兩百萬手機訊號多（也在出進口廠商）但規模不符，中資手機沒訊號但規模符合
 ['24908633','兩百萬手機有限公司','新北市新莊區中正路103號','4552','服裝及其配件批發業','110/08/14','202609','0933-111-222','900000'],
 ['24908644','中資手機有限公司','新北市新莊區中正路104號','4552','服裝及其配件批發業','110/08/14','202609','0955-222-333','20000000'],
 // 版本 377：規模符合＋有手機＋一年內買設備＋訊號兩個以上的最前面——「買設備兩訊號」要排在訊號更多但沒買設備的「多訊號無設備」前面
 ['24908655','多訊號無設備有限公司','新北市新莊區中正路105號','2911','機械製造業','110/08/14','202609','0966-333-444','20000000'],
 ['24908666','買設備兩訊號有限公司','新北市新莊區中正路106號','2911','機械製造業','110/08/14','202609','0977-444-555','20000000'],
];
const NCSV='\uFEFF'+[NHEAD,...NROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const NINDEX={generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],months:6,total:4,withPhone:3,latestYm:'2026/09',files:[{path:'nhi.csv',rows:4}]};
const EHEAD='統編,名稱,屬性,地址,首見年月,設立日期,組織別,資本額,行業代號,行業,開發票,電話';
const EROWS=[
 ['70000009','新開發票有限公司','B2B','新北市新莊區中正路200號','202610','108/05/01','有限公司','20000000','4610','商品批發經紀業','Y','02-2990-9999'],
 ['22222222','乙二機械股份有限公司','B2B','新北市泰山區中港西路2號','202610','108/01/01','股份有限公司','10000000','2911','機械製造業','Y','02-2999-2222'],
 ['70000008','沒電話發票有限公司','B2C','新北市板橋區文化路2號','202610','110/05/01','有限公司','3000000','4711','零售業','Y',''],
];
const ECSV='\uFEFF'+[EHEAD,...EROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const EINDEX={generatedAt:'2026-10-03T20:00:00.000Z',cities:['新北市'],years:3,baseline:'202609',dataYm:'202610',total:2,newTotal:2,newThisMonth:2,withPhone:1,files:[{path:'einv.csv',rows:2}]};
const mk=(id,company,taxId)=>({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2012',capital:'1,500',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'2026-09-12',addedDate:'2026-09-01',importedAt:1});
const SEED=[mk('1','主力客戶一有限公司','99999991'), mk('2','主力客戶二有限公司','99999992')];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(); await ctx.addInitScript(()=>{try{localStorage.setItem('leads-filters-open','1');}catch(e){}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } }
   Date=D; }`);
 // 沒 mock 的公開名單（標案、產業、新設工廠…）一律 404：不然 repo 裡真的名單會混進來（版本 437：有證據的公司夠就不挑商行，結果要看假資料才穩）
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(LINDEX)}));
 await ctx.route('**/leads/11508/*',r=>r.fulfill({status:200,contentType:'text/csv',body:LCSV}));
 await ctx.route('**/leads/chattel/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(CINDEX)}));
 await ctx.route('**/leads/chattel/ntpc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:CCSV}));
 await ctx.route('**/leads/biz/monthly/**',r=>r.fulfill({status:404,body:''}));   // 本機有真的清冊，測試不要載到
 await ctx.route('**/leads/biz/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(BINDEX)}));
 await ctx.route('**/leads/biz/biz.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:BCSV}));
 await ctx.route('**/leads/trade/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(TINDEX)}));
 await ctx.route('**/leads/trade/trade.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:TCSV}));
 await ctx.route('**/leads/trade/phones.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:'\uFEFF統編,電話,傳真,核發日期\n11111111,02-1234-5678,,2025/01/01\n'}));   // 甲一在貿易署電話表裡
 await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(NINDEX)}));
 await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NCSV}));
 await ctx.route('**/leads/einv/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(EINDEX)}));
 await ctx.route('**/leads/einv/einv.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:ECSV}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9567/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('feed-need-phone','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('new-quota','10'); localStorage.setItem('daily-feed-auto','0');
   // 昱昌以前刪掉過（公司墓碑）：挑的時候就要跳過，不然挑了 4 家只進來 3 家
   await window.Store.addCompanyTombstones([{key:'tax:53217846',company:'昱昌汽車貨運股份有限公司',taxId:'53217846'}]);
   // 版本 364 起「不是目標」兩次以上的行業排後面；版本 489 拿掉了（名祿的行業「運動用品、器材批發業」刪過兩次也不再被擋）
   const tombs=(await window.Store.getTombstones());
   tombs.companies=tombs.companies||{};
   tombs.companies['tax:90000001']={at:Date.now(),company:'假一運動用品有限公司',taxId:'90000001',reason:'target',src:'剛開始請人',industry:'運動用品、器材批發業'};
   tombs.companies['tax:90000002']={at:Date.now(),company:'假二運動用品有限公司',taxId:'90000002',reason:'target',src:'剛開始請人',industry:'運動用品、器材批發業'};
   await window.Store.setMeta('tombstones', tombs); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(2500);
 const pv=await pg.evaluate(()=>window.mergedFeedPreview());
 const top=pv[0];
 chk(top && top.name==='乙二機械股份有限公司', `同一家出現在四頁、訊號最多的排第一：${pv.slice(0,3).map(x=>x.name+'('+x.signals.length+')').join('、')}`);
 chk(top && ['本期增資','半年內增資 2 次','剛做進出口','剛開電子發票','最近買設備（2026/08）','跟同業借（和潤）'].every(x=>top.signals.includes(x)) && ['ch','le','tr','ei'].every(k=>top.srcs.includes(k)), `訊號加總：${top&&top.signals.join('、')}／來源 ${top&&top.srcs.join(',')}`);
 chk(pv.filter(x=>x.name==='乙二機械股份有限公司').length===1, '同一家只算一次');
 const ml=pv.find(x=>x.name==='名祿實業有限公司'); const jy=pv.find(x=>x.name==='甲一精密有限公司');
 chk(ml && ml.indRank<2 && jy && jy.indRank<2, `版本 489：「不是目標」刪過兩次的行業不再排到最後一級：名祿 indRank ${ml&&ml.indRank}、甲一 ${jy&&jy.indRank}`);
 // 版本 437（使用者 11/18「好」：證據優先、手機其次）：排序＝成立 10 年以上最後 → 需求證據（跟同業借 → 剛得標 → 買設備 → 增資／新廠 → 進出口 → 其他）→ 同一層有手機的先 → 近；版本 428 是有手機的先
 const live=pv.filter(x=>!x.old);
 // 版本 451：同一層裡成立 2～7 年的先（young），再來才是有手機的
 // 版本 453：跟同業借過而且有成長訊號的（combo）排在最前，再來才照證據分層
 // 版本 477：循環型（循環借款、經常得標）排在 combo 前面
 // 版本 487：循環型 → 跟同業借過的 → 成立 2～7 年＋擴張 → 其他（gap），同一群裡 combo 先
 const rankOf=(x)=>[x.gap,x.combo?0:1,x.tier,x.young?0:1,x.mobile?0:1];
 const okOrder=live.every((x,i)=>{ if(i===0) return true; const a=rankOf(live[i-1]), b=rankOf(x); for(let k=0;k<5;k++){ if(a[k]!==b[k]) return a[k]<b[k]; } return true; });
 const firstPlainEvid=live.findIndex(x=>!x.mobile && x.tier<4), firstMobileNoEvid=live.findIndex(x=>x.mobile && x.tier>=4);
 chk(firstPlainEvid>=0 && firstMobileNoEvid>=0 && firstPlainEvid<firstMobileNoEvid, `有證據沒手機的排在沒證據有手機的前面：${firstPlainEvid} < ${firstMobileNoEvid}`);
 chk(okOrder, `銀行不好借的分群（版本 487）→ 兩個條件都有的先 → 需求證據 → 同一層成立 2～7 年的先 → 有手機的先：${live.map(x=>x.name+'('+(x.combo?'C':'-')+(x.young?'Y':'-')+(x.mobile?'M':'-')+x.tier+')').join('|')}`);
 const combos=live.filter(x=>x.combo), firstPlain=live.findIndex(x=>!x.combo);
 chk(combos.length>=2 && firstPlain===combos.length && live.slice(0,combos.length).every(x=>x.combo), `版本 453：跟同業借＋成長訊號的 ${combos.length} 家排在所有人前面（不管它們自己落在哪一層）：${live.slice(0,combos.length+1).map(x=>x.name+'('+x.tier+')').join('|')}`);
 // 連 A 層也排在它們後面：直接用排序函式驗（假資料裡沒有 A 層的公司）
 const vsA=await pg.evaluate(()=>window.isComboOf({signals:new Set(['跟同業借（和潤）','剛做進出口'])}) && window.needTierOf({signals:new Set(['跟同業借（和潤）','剛做進出口'])})===4 && window.needTierOf({signals:new Set(['剛拿到研發補助（補助 80 萬）'])})===0);
 chk(vsA, '跟同業借＋剛做進出口自己在 E 層，但算兩個條件都有，排序時先看這個再看分層');
 const cb=await pg.evaluate(()=>{ const t=(sig)=>window.isComboOf({signals:new Set(sig)}); return [t(['跟同業借（和潤）','本期增資']),t(['跟同業借（和潤）','剛做進出口']),t(['跟同業借（和潤）']),t(['本期增資','剛得標']),t(['跟同業借（和潤）','104 徵才中（3 件）']),t(['利率不敏感（剛開電子發票）','本期增資'])]; });
 chk(JSON.stringify(cb)==='[true,true,false,false,false,false]', `兩個條件都有才算：跟同業借＋增資／進出口算；只有跟同業借、只有成長訊號、跟同業借＋只是在徵才都不算：${JSON.stringify(cb)}`);
 chk(live.some(x=>x.young) && live.some(x=>!x.young), `假資料裡成立 2～7 年的與其他的都有，上面那條才驗得到：${live.filter(x=>x.young).length}／${live.length}`);
 // 版本 438（使用者：「補助的門檻放寬到300萬以上吧」）：剛拿到補助的資本額 300 萬以上就算，其他公司照舊 1,000 萬；5 億以上、未達 300 萬的補助公司照樣不挑
 const sz=await pg.evaluate(()=>{ const g=()=>new Set(['剛拿到研發補助（補助 80 萬）']), s=()=>new Set(['剛拿到創業補助（補助 50 萬）']), n=()=>new Set(['本期增資']);
   return [{capital:5e6,signals:g()},{capital:3e6,signals:s()},{capital:9e5,signals:g()},{capital:5e6,signals:n()},{capital:1e7,signals:n()},{capital:6e8,signals:g()},{capital:0,signals:g()},{capital:1e6,signals:n(),loanMax:9e6},{capital:9e5,signals:n()}].map(window.feedSizeOk); });
 chk(JSON.stringify(sz)==='[true,true,false,true,true,false,false,true,false]', `規模門檻（版本 680 下限 1,000 仟）：補助 500 萬／300 萬算、補助 900 仟不算、沒補助 500 萬算、沒補助 900 仟不算、1,000 萬算、5 億以上不算、查不到不算、動保 900 萬算：${JSON.stringify(sz)}`);
 const ix=(n)=>pv.findIndex(x=>x.name===n);
 chk(ix('乙二機械股份有限公司')===0 && top.tier===2 && top.mobile, `乙二：有手機＋買設備（C 層；版本 451 跟同業借挪到 E 層，不再讓它排 A）＝最前：${ix('乙二機械股份有限公司')}／tier ${top.tier}`);
 const many=pv.find(x=>x.name==='多訊號無設備有限公司'), buy=pv.find(x=>x.name==='買設備兩訊號有限公司');
 chk(many && many.tier===3 && buy && buy.tier===2, `需求證據分層：多訊號無設備（增資＝D）${many&&many.tier}、買設備兩訊號（買設備＝C；跟同業借版本 451 起是 E）${buy&&buy.tier}`);
 const peerOnly=await pg.evaluate(()=>{ const t=(sig)=>window.needTierOf({signals:new Set(sig)}); return [t(['跟同業借（和潤）']),t(['剛做進出口']),t(['利率不敏感（剛開電子發票）']),t(['剛拿到研發補助（補助 80 萬）']),t(['104 徵才中（3 件）'])]; });
 chk(JSON.stringify(peerOnly)==='[4,4,0,0,5]', `版本 451 的分層：只有跟同業借＝E（跟剛做進出口同層）、利率不敏感與補助照舊 A、只有 104 徵才中＝沒有證據：${JSON.stringify(peerOnly)}`);
 // 版本 547：實價登錄四籤算需求證據（跟剛有新廠同一層）
 const place=await pg.evaluate(()=>{ const t=(sig)=>window.needTierOf({signals:new Set(sig)}); return [t(['剛買廠房（2025/07，30,000 仟，現在該打）']),t(['剛租廠房（2025/08，月租 120 仟）']),t(['剛搬進新租辦公室（2026/03 起租，約 82 坪，月租 150 仟）']),t(['剛買辦公室／廠辦（2026/02 買，約 120 坪，總價 52,000 仟）']),t(['剛有新廠'])]; });
 chk(JSON.stringify(place)==='[3,3,3,3,3]', `版本 547：剛買／租廠房、新租辦公室、買辦公室都算需求證據（D 層）：${JSON.stringify(place)}`);
 // 104 徵才中：版本 428 起只是「活著」的證據，不再排第一層；有需求證據的在前面
 await pg.evaluate(async()=>{ const head='公司名稱,統編,分級,成立,資本額,電話,負責人,KEYMAN,產業別,下次聯絡日,最近聯絡日,訪談內容,地址,名單新增日期,國家';
   const row='徵才中有限公司,24908677,,2019,"20,000",02-2222-3333,,,機械製造業,__DAY__,,"104 徵才中：6 件（11/7 查）",新北市新莊區中正路107號,2026-11-07,';
   await window.Store.setSetting('hiring-pool-104', JSON.stringify({at:Date.now(),head,list:[{key:'24908677',name:'徵才中有限公司',count:6,row}]})); });
 const pv2=await pg.evaluate(()=>window.mergedFeedPreview()); const ix2=(n)=>pv2.findIndex(x=>x.name===n);
 const hireRow=pv2.find(x=>x.name==='徵才中有限公司');
 chk(hireRow && hireRow.hiring && hireRow.tier===5 && ix2('徵才中有限公司')>ix2('乙二機械股份有限公司') && ix2('徵才中有限公司')>ix2('多訊號無設備有限公司'), `只有徵才、沒需求證據的排在有證據的後面：徵才中 ${ix2('徵才中有限公司')}、乙二 ${ix2('乙二機械股份有限公司')}、多訊號 ${ix2('多訊號無設備有限公司')}`);
 await pg.evaluate(async()=>{ await window.Store.setSetting('hiring-pool-104',''); });
 await pg.click('#feedMore'); await pg.waitForTimeout(3000);
 const fed=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>({company:r.company,notes:(r.notesRaw.match(/每日新名單，[^\n]*/)||[''])[0],head:r.notesRaw.split('\n')[0]})));
 const yi=fed.find(f=>f.company==='乙二機械股份有限公司');
 chk(yi && /符合：[^；]*本期增資/.test(yi.notes) && /剛做進出口/.test(yi.notes) && /最近買設備（2026\/08）/.test(yi.notes) && !/也在：|其他：|保底/.test(yi.notes), `訪談內容只寫合併後的訊號（也在、其他條件、保底不寫）：${yi&&yi.notes}`);
 // 版本 428：不保底、不按來源配額——公司那份就是揉合排名前面的；每家第一行是哪一頁的資料不限
 chk(fed.length>=5 && fed[0] !== undefined, `挑進來 ${fed.length} 家：${fed.map(f=>f.company).join('、')}`);
 chk(fed.some(f=>/商行|企業社/.test(f.company)), `有證據的公司不夠整份額度時，商行照自己的規則另外挑：${fed.filter(f=>/商行|企業社/.test(f.company)).map(f=>f.company).join('、')}`);
 chk(fed.filter(f=>f.company==='乙二機械股份有限公司').length===1, '揉合後同一家只進來一次');
 // 版本 436：資本額未達 1,000 萬的剔除（版本 428 是 300 萬），有手機也一樣；八百萬手機（800 萬）、兩百萬手機（250 萬）都不挑
 chk(!fed.some(f=>/^小資|^兩百萬手機|^八百萬手機/.test(f.company)), `資本額未達 1,000 仟（版本 680；小資、兩百萬手機改成 900 仟）有沒有手機都不挑，八百萬手機只靠剛開始請人、沒有需求證據也不挑：${fed.map(f=>f.company).join('、')}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})();

// 每天自動從登記清冊、動產擔保、商行、出進口廠商、剛開始請人挑進名單；上限 30、新名單 10；加入時照額度找日期
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9485);
const TODAY='2026-10-05';   // 週一
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const LHEAD='統一編號,公司名稱,公司所在地,代表人,資本額,核准設立日期,核准變更日期,案由或變更事項,營業項目,縣市,清冊,期別';
const LROWS=[
 ['11111111','甲一精密有限公司','新北市新莊區中正路1號','王一','30000000','108/10/01','115/08/20','增資、所營事業變更','CC01080 電子零組件製造業','新北市','change','11508'],
 ['22222222','乙二機械股份有限公司','新北市泰山區中港西路2號','李二','50000000','','115/08/21','增資','CB01010 機械設備製造業','新北市','change','11508'],
 ['33333333','丙三工程有限公司','新北市五股區五權路3號','張三','20000000','','115/08/22','增資','E601010 電器承裝業','新北市','change','11508'],
 ['44444444','丁四貿易有限公司','新北市新莊區中正路4號','陳四','10000000','','115/08/23','增資','F118010 資訊軟體批發業','新北市','change','11508'],
];
const LCSV='﻿'+[LHEAD,...LROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const LINDEX={latest:'11508',generatedAt:'2026-09-26T17:00:00.000Z',periods:{'11508':{generatedAt:'2026-09-26T17:00:00.000Z',period:'11508',files:[{city:'新北市',type:'change',path:'11508/新北市-change.csv',rows:4,capitalUp:4}]}}};
const CHEAD='案件類別,登記編號,客戶統編,客戶名稱,金主統編,金主名稱,契約起,契約迄,擔保金額,標的物所在地,標的物件數,登記核准日,註銷日,成立日期';
const CROWS=[
 ['附條件買賣登記','112新經動字第004821號','28451237','禾泰精密工業有限公司','20000001','新鑫股份有限公司','2023/10/15','2026/10/14','12000000','新北市新莊區五權一路12號','3','2023/10/20','','111/10/01'],
 ['動產抵押登記','111新經動字第006913號','53217846','昱昌汽車貨運股份有限公司','20000002','和潤企業股份有限公司','2022/11/12','2026/11/12','8600000','新北市五股區五權路88號','2','2022/11/20','','112/03/05'],
 // 版本 436：泓宇、巨鎰的擔保金額調到 800 萬以上（查不到資本額的要靠動保金額過規模門檻）；老早過期 300 萬＝不挑
 ['動產抵押登記','110新經動字第007355號','80126745','泓宇塑膠射出有限公司','20000003','合迪股份有限公司','2021/11/28','2026/11/28','9500000','新北市泰山區中港西路301巷','4','2021/12/01','','112/01/01'],
 ['動產抵押登記','113新經動字第001204號','16938054','巨鎰金屬製品有限公司','20000004','裕融企業股份有限公司','2024/02/15','2027/02/15','8800000','新北市新莊區化成路500號','1','2024/02/20','','113/01/01'],
 ['動產抵押登記','109新經動字第000100號','11111112','老早過期有限公司','20000002','和潤企業股份有限公司','2017/01/01','2020/01/01','3000000','新北市三重區重新路1號','1','2017/01/05','',''],
 ['附條件買賣登記','113新經動字第002000號','22222223','自家客戶有限公司','05072925','中租迪和股份有限公司','2024/01/01','2026/10/30','5000000','新北市新莊區中正路1號','1','2024/01/05','',''],
];
const CCSV='﻿'+[CHEAD,...CROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const CINDEX={generatedAt:'2026-09-26T14:36:42.637Z',dataThrough:'2026/07/02',total:19541,kept:CROWS.length,files:[{path:'ntpc.csv',rows:CROWS.length}]};
const BHEAD='統編,名稱,組織別,資本額,設立日期,地址,行業代號,行業,行業2,行業3,開發票,負責人,稅籍資本額,商業登記';
const BROWS=[
 ['61111111','新莊好商行','獨資','12000000','2023/03/01','新北市新莊區中正路371號','4311','水電工程','','','Y','王好人','12000000','Y'],
 ['62222222','板橋企業社','合夥','1500000','2010/05/01','新北市板橋區文化路1號','472','五金','','','Y','李板橋','1500000','Y'],
 ['64444444','新設小商行','獨資','3000000','2024/01/01','新北市新莊區中正路2號','4311','水電工程','','','Y','','3000000','N'],
 ['63333333','只有稅籍商行','獨資','60000000','2018/08/01','新北市新莊區中正路1號','4311','水電工程','','','Y','','60000000','N'],
 // 版本 429：收現金的商行剔除——零售（471）的雜貨商行條件再好也不挑；不開發票的也不挑
 ['65555555','新莊雜貨商行','獨資','12000000','2023/03/01','新北市新莊區中正路372號','471','雜貨零售','','','Y','陳雜貨','12000000','Y'],
 ['66666666','免用發票商行','獨資','12000000','2023/03/01','新北市新莊區中正路373號','4311','水電工程','','','N','林免用','12000000','Y'],
 // 版本 469：成立 10 年以上的商行不挑（原本只是排最後）——資本額、行業、發票都合格，只差成立 16 年（版本 527 線改 15 年，原本 14 年）
 ['67777777','十六年老商行','獨資','12000000','2010/03/01','新北市新莊區中正路374號','4311','水電工程','','','Y','趙老行','12000000','Y'],
];
const BCSV='\uFEFF'+[BHEAD,...BROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const BINDEX={generatedAt:'2026-09-29T13:00:00.000Z',fileDate:'29-SEP-26',cities:['新北市'],minCapital:500000,total:3,byOrg:{'獨資':2,'合夥':1},byDist:{'新莊區':2,'板橋區':1},withOwner:2,taxOnly:1,files:[{path:'biz.csv',rows:3}]};
const THEAD='統編,名稱,英文名稱,地址,代表人,電話,傳真,原始登記日期,核發日期,進口,出口,成立日期,資本額';
const TROWS=[
 ['70000001','晨光貿易有限公司','MORNING TRADE','新北市新莊區中正路100號','王O明','02-2990-1234','','2026/08/20','2026/09/10','Y','Y','108/10/01','12000000'],
 // 版本 436：資本額調到 1,500 萬（原本 300 萬就夠格補位；新門檻 1,000 萬，再補那輪的池子才有餘裕——CI 上登記清冊有時少一家）
 // 版本 451：沒有需求證據的不挑了（只有請人、只有發票的名祿與新開發票不再進來），登記日改成兩個月內＝剛做進出口，再補那輪才湊得到 10 家
 ['70000002','板橋出口有限公司','','新北市板橋區文化路1號','李O華','02-2960-1111','','2026/08/15','2026/08/15','N','Y','110/03/01','15000000'],
 ['70000003','沒電話貿易有限公司','','新北市新莊區中正路371號','','','','2026/09/01','2026/09/01','Y','Y','',''],
];
const TCSV='\uFEFF'+[THEAD,...TROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const TINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],months:24,total:3,withPhone:2,recent:3,files:[{path:'trade.csv',rows:3}]};
const NHEAD='統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額';
const NROWS=[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','4582','運動用品、器材批發業','108/09/03','202609','02-2960-0000','12000000'],
 ['24908600','沒電話請人有限公司','新北市板橋區文化路1號','4552','服裝及其配件批發業','104/08/14','202608','','3000000'],
];
const NCSV='\uFEFF'+[NHEAD,...NROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const NINDEX={generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],months:6,total:2,withPhone:1,latestYm:'2026/09',files:[{path:'nhi.csv',rows:2}]};
const EHEAD='統編,名稱,屬性,地址,首見年月,設立日期,組織別,資本額,行業代號,行業,開發票,電話';
const EROWS=[
 ['70000009','新開發票有限公司','B2B','新北市新莊區中正路200號','202610','108/05/01','有限公司','20000000','4610','商品批發經紀業','Y','02-2990-9999'],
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
 // 不連真的商工登記（假統編 22222222 在真實登記上是一家老公司，雲端連得到，查回來會把乙二的成立年蓋成 10 年以上，時好時壞；版本 487 查到）
 for (const h of ['https://data.gcis.nat.gov.tw/**','https://company.g0v.ronny.tw/**']) await ctx.route(h,r=>r.abort());
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } }
   Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));   // 版本 428：沒 mock 的來源（新設工廠、產業名單、標案、上市櫃）不要載到本機真的清冊，不然有手機的真公司會排到假資料前面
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
 await pg.goto('http://localhost:9485/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('feed-need-phone','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('new-quota','5');
   // 昱昌以前刪掉過（公司墓碑）：挑的時候就要跳過，不然挑了 4 家只進來 3 家
   await window.Store.addCompanyTombstones([{key:'tax:53217846',company:'昱昌汽車貨運股份有限公司',taxId:'53217846'}]); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(3500);

 // 分頁名稱
 const tabs=await pg.$$eval('#tabs .tab',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 chk(tabs[0].startsWith('主力名單') && tabs[1].startsWith('行事曆') && tabs[2].startsWith('名單池') && tabs[3]==='新聞' && tabs.length===4, `分頁列四個（版本 383 篩選鈕搬到名單上方）：${tabs.join(' | ')}`);

 // 每日自動挑：動產擔保 4 家（禾泰、昱昌、泓宇、巨鎰）、登記清冊 4 家 → 8 家，都排今天
 const fed=await pg.evaluate(async(t)=>{ const all=await window.Store.allRecords(); return all.filter(r=>/^每日新名單/.test(r.source)).map(r=>({company:r.company,source:r.source,nextDate:r.nextDate,notes:r.notesRaw.slice(0,60),capital:r.capital,founded:r.founded,addedDate:r.addedDate})); },TODAY);
 chk(fed.every(f=>f.addedDate===TODAY), `每日新名單的名單新增日期＝今天：${fed.map(f=>f.addedDate).join('|')}`);
 // 優先順序不是門檻：池子裡動產擔保 6 家、登記清冊 4 家全挑進來湊到 10；順序照優先順序
 // 版本 451（照約訪率重排）：商行固定約 1/3（額度 5＝商行 2、公司 3）；公司照證據順序——本期增資的登記清冊三家（D 層）先，跟同業借的三家動保挪到 E 層、跟剛做進出口（晨光）一起，這輪沒輪到；只有請人／發票的不挑
 chk(fed.length===5 && fed.filter(f=>/商行|企業社/.test(f.company)).length===2, `額度 5（版本 451）：商行固定約 1/3（2 家）、公司 3 家：${fed.map(f=>f.company).join('|')}`);
 const ec=await pg.evaluate(async()=>(await window.Einv.dailyCandidates()).map(r=>r.name+'|'+r._why));
 chk(ec.length===2 && /^新開發票有限公司\|符合：利率不敏感（剛開電子發票）、有電話、資本額 3,000～60,000 仟、我的分公司、成立 2～7 年、剛導入 3 個月內$/.test(ec[0]), `剛開電子發票的候選照優先順序、寫符合哪幾條：${ec.join(' / ')}`);
 chk(!fed.some(f=>/請人|名祿|晨光|發票/.test(f.company)), `不保底：只有請人、進出口、發票訊號的這輪沒輪到：${fed.map(f=>f.company).join('|')}`);
 // 版本 489（使用者 12/06 選「拿掉行業剔除＋同業借退回」）：只跟同業借、沒有成長訊號的三家（禾泰、泓宇、巨鎰）退回後面，本期增資的三家先；本期擴張的甲一照舊剔除
 chk(['乙二機械股份有限公司','丙三工程有限公司','丁四貿易有限公司'].every(n=>fed.some(f=>f.company===n)) && !fed.some(f=>/禾泰|泓宇|巨鎰|甲一/.test(f.company)), `本期增資的三家先；只跟同業借的三家（版本 489 退回）這輪沒輪到、本期擴張的甲一照舊剔除：${fed.map(f=>f.company).join('|')}`);
 chk(!fed.some(f=>f.company==='昱昌汽車貨運股份有限公司'), `以前刪掉的昱昌不挑：${fed.map(f=>f.company).join('|')}`);
 const order=await pg.evaluate(async()=>{ const c=await window.Chattel.dailyCandidates(); const l=await window.Leads.dailyCandidates(); return {c:c.map(r=>r.cust.name+'|'+r._why), l:l.map(r=>r['公司名稱']+'|'+r._why)}; });
 // 都在名單裡了會是空的；順序要用「藏起來」之前的資料驗：改用 window 上的比較函式不好抓，改看訪談內容寫的符合條件
 const why=Object.fromEntries(fed.map(f=>[f.company,f.notes]));
 const peers=await pg.evaluate(()=>['28451237','22222223','99999999'].map((id)=>window.Chattel.peerLenderOf(id)));
 chk(JSON.stringify(peers)==='["新鑫","",""]', `利率不敏感：跟同業借的抓得到金主，跟中租借的、沒動保的不算：${JSON.stringify(peers)}`);
 // 名單頁最上面的「再補」列：打完了按一下再補 5 家
 // CI 機器慢時，挑完存好了這一條還沒重畫（還寫「今天還沒有新名單」），這時按再補會沒反應：等它畫好再看、再按
 await pg.waitForFunction(()=>/今天的新名單 5 家/.test((document.querySelector('#feedBar')||{}).textContent||''),null,{timeout:15000}).catch(()=>{});
 const barText=(await pg.textContent('#feedBar')).replace(/\s+/g,' ');
 chk(/今天的新名單 5 家/.test(barText) && /再補 5 家/.test(barText), `再補那一條：${barText}`);
 await pg.click('#feedMore');
 // 等挑完再數（版本 487：雲端機器慢，固定等 1.5 秒會在第 5 家還沒存進去時就數、接著重新整理把它中斷）
 { const cnt=()=>pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).length); let last=-1, same=0; for(let k=0;k<40 && same<4;k++){ await pg.waitForTimeout(500); const n=await cnt(); if(n===last) same++; else { same=0; last=n; } } }
 const fed2=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>r.company));
 chk(fed2.length===10, `再補之後 10 家：${fed2.join('|')}`);
 chk(['禾泰精密工業有限公司','泓宇塑膠射出有限公司','巨鎰金屬製品有限公司'].every(n=>fed2.includes(n)) && !fed2.includes('昱昌汽車貨運股份有限公司') && !fed2.some(n=>/名祿|新開發票/.test(n)), `再補那輪：跟同業借的三家動保進來（昱昌刪過不挑）；只有請人、只有發票的沒有需求證據，不挑（版本 451）：${fed2.join('|')}`);
 chk(/每日新名單，符合：跟同業借（新鑫）(\n|$)/.test(await pg.evaluate(async()=>(await window.Store.allRecords()).find(r=>r.company==='禾泰精密工業有限公司').notesRaw)), '禾泰（跟同業借）再補那輪進來，訪談內容寫符合哪一條');
 chk(fed2.includes('新莊好商行') && fed2.includes('只有稅籍商行') && !fed2.some(n=>/板橋企業社|新設小商行/.test(n)), `商行／企業社固定約 1/3（版本 451，第一輪就進來）：5,000 仟以上＋成立 5 年內的先（比資本額 60,000 仟但 8 年的只有稅籍商行前面；成立 10 年以上的不挑（版本 469，原本是沉到最後），所以它設 8 年）：${fed2.filter(n=>/商行|企業社/.test(n)).join('、')}`);
 chk(/符合：資本額 5,000 仟以上＋成立 5 年內/.test(await pg.evaluate(async()=>(await window.Store.allRecords()).find(r=>r.company==='新莊好商行').notesRaw)), '新莊好商行落在第一級，寫在訪談內容');
 const bc=await pg.evaluate(async()=>(await window.Biz.dailyCandidates()).map(r=>r.name+'|'+r._why));
 chk(JSON.stringify(bc)===JSON.stringify(['新莊雜貨商行|符合：資本額 5,000 仟以上＋成立 5 年內','免用發票商行|符合：資本額 5,000 仟以上＋成立 5 年內','十六年老商行|符合：資本額 5,000 仟以上＋成立 5 年以上','新設小商行|符合：資本額 2,000 仟以上＋成立 5 年內','板橋企業社|基準都不符，補位']), `商行那頁的順序只看資本額跟成立年、收現金的照樣列（新莊好商行、只有稅籍商行已進名單）：${bc.join(' / ')}`);
 chk(!fed2.includes('老早過期有限公司') && fed2.includes('泓宇塑膠射出有限公司'), `版本 436（要找貸放 8,000～30,000 仟的客戶）：查不到資本額的，動保跟別家單件擔保 8,000 仟以上才挑（泓宇 9,500 仟挑、老早過期 3,000 仟不挑）：${fed2.join('|')}`);
 chk(!fed2.includes('十六年老商行'), `版本 469（使用者 12/02：「商行的部分如果沒有滿足成立年的條件就不用給我了」）：成立 15 年以上（版本 527 起）的商行條件再好也不挑，商行那頁照樣列：${fed2.filter(x=>/商行|企業社/.test(x)).join('|')}`);
 chk(!fed2.includes('新莊雜貨商行') && !fed2.includes('免用發票商行'), `版本 429：零售的、不開發票的商行條件再好也不挑：${fed2.join('|')}`);
 chk(fed2.includes('只有稅籍商行') && !fed2.includes('板橋企業社'), `再補的商行是只有稅籍商行（5,000 仟以上＋5 年以上），板橋企業社還沒輪到：${fed2.filter(x=>/商行|企業社/.test(x)).join('|')}`);
 chk(/符合：3 個月內到期、我的分公司、5,000 仟以上/.test(await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(r=>r.company==='自家客戶有限公司'); return r?r.notesRaw:''; })) || !fed2.includes('自家客戶有限公司'), '中租自家的不算同業，排在後面補位');
 chk(fed.every(f=>f.nextDate===TODAY), `都排在今天：${[...new Set(fed.map(f=>f.nextDate))].join('|')}`);
 chk(fed.every(f=>/^每日新名單-2026-10-05(-補1)?\.csv$/.test(f.source)), `來源名稱帶日期，再補的另外取名：${[...new Set(fed.map(f=>f.source))].join('|')}`);
 const ht=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(r=>r.company==='禾泰精密工業有限公司'); return r?{notes:r.notesRaw.slice(0,60),founded:r.founded}:null; }); chk(ht && /動保：新鑫/.test(ht.notes) && ht.founded==='2022', `動保的備註與成立年進來（只挑成立 5 年內）：${ht&&ht.notes} / ${ht&&ht.founded}`);
 // 再補那批一定有登記清冊的（本期增資那層：丁四在新莊最前，乙二、丙三誰補上看商行那邊拿了幾家）；甲一有「本期擴張」訊號，版本 428 起剔除
 const lead2=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(r=>/^每日新名單/.test(r.source) && /新公司清冊/.test(r.notesRaw)); return r?{company:r.company,capital:r.capital,notes:r.notesRaw}:null; });
 chk(lead2 && /^(乙二機械股份有限公司|丙三工程有限公司|丁四貿易有限公司)$/.test(lead2.company) && /^(50,000|20,000|10,000)$/.test(lead2.capital) && /新公司清冊/.test(lead2.notes), `登記清冊的資本額（仟元）、備註（版本 437：有證據的第一輪就進來，哪一批都算）：${JSON.stringify(lead2)}`);
 chk((await pg.evaluate(()=>localStorage.getItem('daily-feed-on')))===TODAY, '記下今天挑過了');
 chk(await pg.locator('#importer').isHidden(), '靜默匯入，沒有打開匯入抽屜');

 // 再開一次不會再挑
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(2000);
 const again=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).length);
 chk(again===10, `同一天再開不會再挑：${again}`);

 // 每天打得完幾家：上限 30、新名單 10、今天那一列寫（新 8）
 await pg.click('#btnMenu, .menu-btn, [aria-label="更多"]').catch(async()=>{ await pg.click('header button:has-text("…"), header button:has-text("⋯")').catch(()=>{}); });
 await pg.click('#menu [data-act="menu-more"]').catch(()=>{}); await pg.click('[data-act="day-load"]', {force:true}).catch(()=>{});
 await pg.waitForSelector('#editorBody .day-load',{timeout:5000}).catch(()=>{});
 const caps=await pg.$$eval('#editorBody .cap-input',a=>a.map(x=>x.value));
 chk(caps[0]==='15' && caps[1]==='5', `主力上限預設 15、新名單額度（測試設 5）：${caps.join('|')}`);
 const first=await pg.locator('#editorBody .day-row').first().textContent();
 chk(/12 家（主力 2／新 10）/.test(first.replace(/\s+/g,' ')), `今天那一列：${first.replace(/\s+/g,' ')}`);
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);

 // 幫新名單找日期：加入的最早從明天起；12 家 → 明天 10、後天 2
 const plan=await pg.evaluate(()=>window.planNewDates(Array(12).fill('')));
 chk(plan.filter(d=>d==='2026-10-06').length===5 && plan.filter(d=>d==='2026-10-07').length===5 && plan.filter(d=>d==='2026-10-08').length===2, `12 家、額度 5：一天 5 家排三天：${JSON.stringify(plan)}`);
 const want=await pg.evaluate(()=>window.Chattel.wantedDate({end:'2026/12/23'},60));
 chk(want==='2026-10-24', `到期前 60 天：${want}`);
 const placed=await pg.evaluate(()=>window.planNewDates(['2026-10-24']));
 chk(placed[0]==='2026-10-27', `10/24 是週六、10/26 光復節補假，排到 10/27：${placed[0]}`);
 // 畫面上的篩選跟基準無關：把動產擔保切到「全部」、登記清冊勾批發零售，候選還是同一批
 await pg.evaluate(()=>window.switchTab('chattel')); await pg.waitForSelector('#chattel-cards .card'); await pg.locator('#chattel-fDue .chip:has-text("全部")').click(); await pg.waitForTimeout(200);
 await pg.evaluate(()=>window.switchTab('leads')); await pg.waitForTimeout(300); await pg.locator('#leads-fInd .chip:has-text("批發零售")').click(); await pg.waitForTimeout(200);
 const cand=await pg.evaluate(async()=>{ const c=await window.Chattel.dailyCandidates(); const l=await window.Leads.dailyCandidates(); return {c:c.map(r=>r.cust.name), l:l.map(r=>r['公司名稱'])}; });
 chk(cand.c.length===2 && cand.c.includes('自家客戶有限公司') && cand.c.includes('老早過期有限公司') && !cand.c.includes('昱昌汽車貨運股份有限公司') && cand.l.includes('甲一精密有限公司') && cand.l.length<=2 && !cand.l.includes('丁四貿易有限公司'), `兩輪挑完：動保只剩跟中租借的自家客戶、擔保只有 3,000 仟又查不到資本額的老早過期（版本 436：規模看不出來不挑）（以前刪掉的昱昌分頁也不列）、登記清冊剩被剔除的甲一（本期擴張）；跟畫面篩選無關：${JSON.stringify(cand)}`);
 // 今天不打了：今天排著的全部挪到下一個上班日（10/5 一 → 10/6 二）
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 const dueNow=await pg.evaluate(()=>window.customerViews().filter(v=>v.nextDate==='2026-10-05'&&!v.blocked).length);
 chk(/今天的 \d+ 家挪到 2026\/10\/06/.test(await pg.textContent("#feedBar")) && dueNow>0, `再補那一條有「挪到明天」：${(await pg.textContent('#feedBar')).replace(/\s+/g,' ')}`);
 await pg.click('#feedDefer'); await pg.waitForTimeout(300); await pg.click('.ask-overlay .btn-primary'); await pg.waitForTimeout(800);
 const after=await pg.evaluate(()=>({today:window.customerViews().filter(v=>v.nextDate==='2026-10-05').length, next:window.customerViews().filter(v=>v.nextDate==='2026-10-06').length}));
 chk(after.today===0 && after.next===dueNow, `今天的 ${dueNow} 家全部挪到 10/6：${JSON.stringify(after)}`);
 chk(/今天還沒有新名單/.test(await pg.textContent('#feedBar')), `挪完今天那一條變空：${(await pg.textContent('#feedBar')).replace(/\s+/g,' ')}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 // 假日（10/10 國慶、週六）：自動不挑；按「再補」排到下一個上班日 10/12
 const ctx2=await br.newContext(); await ctx2.addInitScript(()=>{try{localStorage.setItem('leads-filters-open','1');}catch(e){}});
 for (const h of ['https://data.gcis.nat.gov.tw/**','https://company.g0v.ronny.tw/**']) await ctx2.route(h,r=>r.abort());
 await ctx2.addInitScript(`{ const real=Date; window.__now=new real('2026-10-10T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } }
   Date=D; }`);
 await ctx2.route('**/leads/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(LINDEX)}));
 await ctx2.route('**/leads/11508/*',r=>r.fulfill({status:200,contentType:'text/csv',body:LCSV}));
 await ctx2.route('**/leads/chattel/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(CINDEX)}));
 await ctx2.route('**/leads/chattel/ntpc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:CCSV}));
 await ctx2.route('**/leads/biz/monthly/**',r=>r.fulfill({status:404,body:''}));
 await ctx2.route('**/leads/biz/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(BINDEX)}));
 await ctx2.route('**/leads/biz/biz.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:BCSV}));
 await ctx2.route('**/leads/trade/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(TINDEX)}));
 await ctx2.route('**/leads/trade/trade.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:TCSV}));
 await ctx2.route('**/leads/trade/phones.csv*',r=>r.fulfill({status:404,body:''}));
 await ctx2.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(NINDEX)}));
 await ctx2.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NCSV}));
 const p2=await ctx2.newPage({viewport:{width:1300,height:1100}}); const errs2=[]; p2.on('pageerror',e=>errs2.push(e.message)); p2.on('dialog',d=>d.accept());
 await p2.goto('http://localhost:9485/index.html'); await p2.waitForSelector('#dropzone'); await p2.click('#importer .drawer-close');
 await p2.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('feed-need-phone','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('new-quota','5'); },SEED);
 await p2.reload(); await p2.waitForSelector('#btnImport'); await p2.waitForTimeout(2500);
 const hol=await p2.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).length);
 chk(hol===0, `放假那天自動不挑：${hol}`);
 const bar2=(await p2.textContent('#feedBar')).replace(/\s+/g,' ');
 chk(/今天放假（週六）/.test(bar2) && /下一個上班日 2026\/10\/12/.test(bar2), `名單頁那一條講清楚放假、再補排哪天：${bar2}`);
 await p2.click('#feedMore');
 // 固定等 1.5 秒不夠（動保的成立年檔變大就超過），輪詢等到名單進來為止，最多 15 秒
 for (let i=0;i<60;i++){ if (await p2.evaluate(async()=>(await window.Store.allRecords()).some(r=>/^每日新名單/.test(r.source)))) break; await p2.waitForTimeout(250); }
 await p2.waitForTimeout(400);
 const hol2=await p2.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^每日新名單/.test(r.source)).map(r=>r.nextDate));
 chk(hol2.length===5 && hol2.every(d=>d==='2026-10-12'), `假日按再補：5 家都排在下一個上班日 10/12：${[...new Set(hol2)].join('|')}`);
 chk(errs2.length===0, `假日那一輪沒有 JS 錯誤：${errs2.join(' | ')}`);
 await br.close(); srv.close(); console.log(bad?`\n${bad} 個失敗`:'\n全部通過'); process.exit(bad?1:0);
})();

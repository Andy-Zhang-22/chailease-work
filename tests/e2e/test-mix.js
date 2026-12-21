// 新名單合併頁（使用者：「有沒有辦法幫我全部匯總成一個分頁，同時又有各自名單的功能及更新頻率」→「除了上市櫃、商行維持獨立名單外，其餘都能合併」）：
// 六份名單依統編合成一家、寫出每份名單看到的那一句、訊號多的在前、名單裡已經有的照樣列並標「已在名單」、加入名單、篩選、底下寫各份的更新頻率
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9593);
const TODAY='2026-10-05';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const NHI=csv('統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額',[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','2511','金屬結構製造業','108/09/03','202609','02-2960-0000','12000000'],
 // 版本 452（使用者 11/29：「只要是成立年超過10年的公司都不要出現在找名單的分頁裡」）：宇駿、老客戶原本設 11、15 年，都改成 8 年才留得住（8 年不在 2～7 年那一級，名祿照舊排第一）（這支原本要驗的是合併與已在名單）；
 // 另外放一家成立 15 年的老牌，驗它不列、底下寫藏了 1 家
 ['24908600','宇駿貿易有限公司','新北市板橋區文化路1號','4552','服裝批發業','107/08/14','202609','','3000000'],
 ['11111111','老客戶股份有限公司','新北市新莊區中正路9號','2511','金屬結構製造業','107/01/01','202609','02-1111-1111','50000000'],
 ['44444444','老牌十五年有限公司','新北市新莊區中正路44號','2511','金屬結構製造業','100/01/01','202609','02-2222-3333','20000000']]);
const FAC=csv('統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態',[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','25','金屬製品製造業','108/09/03','202609','02-2960-0000','12000000','金屬模具','有限公司','1'],
 ['33333333','丙三工業有限公司','新北市樹林區中山路3號','22','塑膠製品製造業','110/01/01','202605','','8000000','塑膠日用品','有限公司','1','202603','46500000','華廈(10層含以下有電梯)'],
 ['55555555','老廠買房有限公司','新北市新莊區中正路55號','25','金屬製品製造業','100/01/01','202605','','30000000','金屬零件','有限公司','1','202606','88000000','透天厝']]);   // 版本 484：成立 10 年以上但剛買廠房，照列
const IDX=(f,extra)=>JSON.stringify({generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],months:12,total:3,withPhone:1,latestYm:'2026/09',files:[{path:f,rows:3}],...extra});
const mk=(id,company,taxId)=>({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2011',capital:'50,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'2099-12-31',lastDate:'2026-09-01',addedDate:'2026-09-01'});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('leads-filters-open','1');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('nhi.csv')}));
 await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NHI}));
 await ctx.route('**/leads/factory/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('factory.csv',{latestYm:'2026/09'})}));
 await ctx.route('**/leads/factory/factory.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:FAC}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9593/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); },[mk('1','老客戶股份有限公司','11111111'), mk('2','丙三工業 有限公司','')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(800);
 const names=async()=>pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim()));
 const n=await names();
 chk(n.length===5 && n.includes('老客戶股份有限公司') && n.includes('老廠買房有限公司'), `合併後五家（含成立 10 年以上但剛買廠房的），名單裡已經有的也列：${n.join('|')}`);
 chk(!n.includes('老牌十五年有限公司') && /成立 15 年以上的 1 家不列/.test((await pg.textContent('#mix-count')).replace(/\s+/g,' ')), `版本 452／527：成立 15 年以上的不列，底下寫藏了幾家：${n.join('|')}／${(await pg.textContent('#mix-count')).replace(/\s+/g,' ')}`);
 // 名單裡已經有的跟各頁一樣：標「已在名單　📝 記錄」、沒有加入鈕（使用者：「合併頁跟其他分頁不同，其他分頁我加入名單到重點名單後，在該分頁上還是留在上面」）
 const old=pg.locator('#mix-cards .mix-card:has-text("老客戶")');
 chk((await old.locator('.badge-mine').count())===1 && /已在名單・9\/1 加入・上次 9\/1/.test(await old.locator('.badge-mine').textContent()) && (await old.locator('.mix-add-one').count())===0, `已在名單的標出來、沒有加入鈕：${await old.locator('.badge-mine').textContent().catch(()=>'')}`);
 // 名單上那筆名稱多一個空白、沒統編：一樣認得出是同一家（跟匯入比對重複同一套）
 chk((await pg.locator('#mix-cards .mix-card:has-text("丙三") .badge-mine').count())===1, '名稱寫法差一點的也認得是已在名單');
 // 版本 487：成立 2～7 年＋剛買廠房（年輕擴張）的丙三排最前，兩個訊號（剛開始請人＋剛登記工廠）的名祿接著
 chk(n[0]==='丙三工業有限公司' && n[1]==='名祿實業有限公司', `年輕擴張的丙三第一、兩個訊號的名祿第二：${n.join('|')}`);
 const c=pg.locator('#mix-cards .mix-card:has-text("名祿")');
 const ct=(await c.textContent()).replace(/\s+/g,' ');
 chk(/剛開始請人/.test(ct) && /剛登記工廠/.test(ct), `卡片標出兩份名單的訊號：${ct.slice(0,120)}`);
 const lines=await c.locator('.mix-srcs li').allTextContents();
 chk(lines.length===2 && lines.some(l=>/^剛開始請人：2026\/09 成立投保單位/.test(l)) && lines.some(l=>/^新設工廠：2026\/09 登記工廠，金屬模具/.test(l)), `每份名單看到的那一句：${lines.join(' ／ ')}`);
 chk(/📞 02-2960-0000/.test(ct) && /資本額 12,000 仟/.test(ct) && /成立 7 年/.test(ct), '電話、資本額、成立年');
 chk(/1 家出現在兩份以上的名單、2 家已在名單/.test(await pg.textContent('#mix-count')), `寫出幾家出現在兩份以上、幾家已在名單：${await pg.textContent('#mix-count')}`);
 // 篩選：來源只看新設工廠
 await pg.locator('#mix-fSrc .chip:has-text("新設工廠")').click(); await pg.waitForTimeout(300);
 chk(JSON.stringify((await names()).sort())===JSON.stringify(['丙三工業有限公司','名祿實業有限公司','老廠買房有限公司']), `來源篩新設工廠：${(await names()).join('|')}`);
 await pg.locator('#mix-fSrc .chip:has-text("新設工廠")').click(); await pg.locator('#mix-fPhone .chip:has-text("有電話")').click(); await pg.waitForTimeout(300);
 chk(JSON.stringify((await names()).sort())===JSON.stringify(['名祿實業有限公司','老客戶股份有限公司']), `電話篩有電話：${(await names()).join('|')}`);
 await pg.locator('#mix-fPhone .chip:has-text("有電話")').click(); await pg.locator('#mix-fPhone .chip:has-text("沒電話")').click(); await pg.waitForTimeout(300);
 chk(JSON.stringify((await names()).sort())===JSON.stringify(['丙三工業有限公司','宇駿貿易有限公司','老廠買房有限公司']), `電話篩沒電話：${(await names()).join('|')}`);
 await pg.locator('#mix-fPhone .chip:has-text("沒電話")').click(); await pg.locator('#mix-fPhone .chip:has-text("有手機")').click(); await pg.waitForTimeout(300);
 chk((await names()).length===0, `電話篩有手機（這兩家都是市話）：${(await names()).join('|')}`);
 await pg.locator('#mix-fPhone .chip:has-text("有手機")').click(); await pg.waitForTimeout(200);
 // 記住上次的篩選（版本 315）：篩了來源，重新整理後還在；清除篩選就清掉
 await pg.locator('#mix-fSrc .chip:has-text("新設工廠")').click(); await pg.waitForTimeout(300);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600); await pg.evaluate(()=>window.switchTab('mix')); await pg.waitForSelector('#mix-cards .card'); await pg.waitForTimeout(500);
 chk((await pg.getAttribute('#mix-fSrc .chip:has-text("新設工廠")','aria-pressed'))==='true' && JSON.stringify((await names()).sort())===JSON.stringify(['丙三工業有限公司','名祿實業有限公司','老廠買房有限公司']), `重新整理後篩選還在：${(await names()).join('|')}`);
 await pg.click('#mix-reset'); await pg.waitForTimeout(300);
 chk((await pg.getAttribute('#mix-fSrc .chip:has-text("新設工廠")','aria-pressed'))==='false' && (await names()).length===5, '清除篩選就清掉');
 // 版本 484：剛買廠房（實價登錄）是訊號籤，按了剩丙三與老廠（照成交日期新到舊），卡片標出成交年月
 await pg.locator('#mix-fSig .chip:has-text("剛買廠房")').click(); await pg.waitForTimeout(300);
 // 版本 490：照該打的時間排——丙三買後 7 個月（現在該打）排在老廠（買後 4 個月，2026/12 起該打）前面，雖然老廠買得比較晚
 chk(JSON.stringify(await names())===JSON.stringify(['丙三工業有限公司','老廠買房有限公司']) && (await pg.locator('#mix-cards .mix-card:has-text("丙三") .badge:has-text("剛買廠房（2026/03，46,500 仟，現在該打）")').count())===1
   && (await pg.locator('#mix-cards .mix-card:has-text("老廠") .badge:has-text("2026/12 起該打")').count())===1, `剛買廠房籤：${(await names()).join('|')}`);
 // 版本 547：卡片只有一句「為什麼打」，其他籤收進「其他 N 個訊號」（按了收起來的那顆籤時自動打開）
 const whyOk=await pg.$$eval('#mix-cards .mix-card',a=>a.every(x=>x.querySelectorAll('.card-top .badge-why').length===1 && x.querySelectorAll('.card-top .badge-up:not(.badge-why):not(.badge-topic)').length===0));
 chk(whyOk && /^為什麼打：剛買廠房（2026\/03/.test(await pg.locator('#mix-cards .mix-card:has-text("丙三") .badge-why').textContent()), `每張卡片一句為什麼打、其他籤不擠在上面：${await pg.locator('#mix-cards .mix-card:has-text("丙三") .badge-why').textContent().catch(()=>'')}`);
 await pg.locator('#mix-fSig .chip:has-text("剛買廠房")').click(); await pg.waitForTimeout(300);
 // 版本 424：訊號是「且」——按「剛開始請人」剩 3 家，籤「剛登記工廠」旁寫 1（再加這個會剩 1 家）；再按「剛登記工廠」只剩名祿
 await pg.locator('#mix-fSig .chip:has-text("剛開始請人")').click(); await pg.waitForTimeout(300);
 const sigChip=(await pg.locator('#mix-fSig .chip:has-text("剛登記工廠")').textContent()).replace(/\s+/g,'');
 chk((await names()).length===3 && sigChip==='剛登記工廠1', `按一個訊號剩 3 家、另一個籤旁寫再加會剩 1：${(await names()).join('|')}／${sigChip}`);
 await pg.locator('#mix-fSig .chip:has-text("剛登記工廠")').click(); await pg.waitForTimeout(300);
 chk(JSON.stringify(await names())===JSON.stringify(['名祿實業有限公司']), `兩個訊號都要有（且）：${(await names()).join('|')}`);
 await pg.locator('#mix-fSig .chip:has-text("剛開始請人")').click(); await pg.locator('#mix-fSig .chip:has-text("剛登記工廠")').click(); await pg.waitForTimeout(300);
 chk((await names()).length===5, '訊號都取消就回到全部');
 // 來源名稱只是文字（版本 327：那幾頁的按鈕收掉了，點了不跳頁）
 await c.locator('.mix-src:has-text("新設工廠")').click(); await pg.waitForTimeout(300);
 chk(await pg.locator('#paneMix').isVisible() && (await c.locator('button.mix-src').count())===0, '來源名稱是文字，點了留在合併頁');
 // 加入名單：之後留在原地、改標「已在名單」
 // 版本 533：勾著「沒電話」加入，那一家記下加入時的籤；點籤也按天記（籤上的字，不含數字）
 await pg.locator('#mix-fPhone .chip:has-text("沒電話")').click(); await pg.waitForTimeout(300);
 await pg.locator('#mix-cards .mix-card:has-text("宇駿") .mix-add-one').click(); await pg.waitForTimeout(1500);
 const added=await pg.evaluate(()=>window.customerViews().some(v=>v.company==='宇駿貿易有限公司'));
 chk(added, '加入客戶名單');
 { const nd=await pg.evaluate(()=>{const v=window.customerViews().find(x=>x.company==='宇駿貿易有限公司'); const d=new Date(); return [v&&v.nextDate, `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`];}); chk(nd[0]===nd[1], `版本 590：合併頁加入的，下次聯絡日填加入當天：${nd.join(' vs ')}`); }
 const ac=await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.company==='宇駿貿易有限公司'); return v&&v.addChips; });
 chk(ac && /^\d{4}-\d{2}-\d{2}$/.test(ac.date) && JSON.stringify(ac.chips)===JSON.stringify(['電話：沒電話']), `加入時勾著的籤記在那一家：${JSON.stringify(ac)}`);
 const cl=await pg.evaluate(()=>JSON.parse(localStorage.getItem('chip-log-v1')||'{}'));
 const clk=Object.keys(Object.values(cl).pop()||{});
 chk(clk.some(k=>/｜電話｜沒電話$/.test(k)) && clk.some(k=>/｜訊號｜剛買廠房$/.test(k)) && !clk.some(k=>/範例|有限公司|\d/.test(k)), `點籤按天記籤名：${clk.join('、')}`);
 if (await pg.locator('#drawer').isVisible()) { await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(200); }
 await pg.click('#subtabs .subtab[data-tab="mix"]'); await pg.waitForTimeout(800);
 await pg.locator('#mix-fPhone .chip:has-text("沒電話")').click(); await pg.waitForTimeout(300);
 const yj=pg.locator('#mix-cards .mix-card:has-text("宇駿")');
 chk((await yj.count())===1 && (await yj.locator('.badge-mine').count())===1 && (await yj.locator('.mix-add-one').count())===0, `加完留在原地、標已在名單：${(await names()).join('|')}`);
 // 在別的地方加進名單（別的分頁、別台裝置同步下來）：切回合併頁要重新比對（版本 336；使用者：「新增過來到重點名單的客戶後他的狀態沒有變更」）
 await pg.evaluate(async()=>{ const all=await window.Store.allRecords(); await window.Store.saveRecords([...all, {id:'x9',source:'A.csv',company:'名祿實業有限公司',aliases:[],taxId:'',grade:'',founded:'',capital:'',phoneRaw:'',phones:[],owner:'',keyman:'',industry:'',address:'',city:'',district:'',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-02'}]); await window.reloadRecords(); });
 await pg.evaluate(()=>window.switchTab('biz')); await pg.waitForTimeout(300);   // 版本 416：商行頁沒按鈕了，程式切過去當「別的地方」
 await pg.click('#subtabs .subtab[data-tab="mix"]'); await pg.waitForTimeout(800);
 const ml=pg.locator('#mix-cards .mix-card:has-text("名祿")');
 chk((await ml.locator('.badge-mine').count())===1 && (await ml.locator('.mix-add-one').count())===0, `別處加進名單的，切回來就標已在名單：${await ml.locator('.badge-mine').textContent().catch(()=>'')}`);
 await pg.evaluate(async()=>{ await window.Store.deleteRecord('x9'); await window.reloadRecords(); });
 await pg.evaluate(()=>window.switchTab('biz')); await pg.waitForTimeout(300);   // 版本 416：商行頁沒按鈕了，程式切過去當「別的地方」
 await pg.click('#subtabs .subtab[data-tab="mix"]'); await pg.waitForTimeout(800);
 // 版本 557：名單上刪掉的不列（以前留在畫面上、變回「加入客戶名單」）；收回排除才回來、可以再加入
 chk((await ml.count())===0, '從名單刪掉的不再列');
 await pg.evaluate(()=>window.liftCompany('名祿實業有限公司',''));
 await pg.evaluate(()=>window.switchTab('biz')); await pg.waitForTimeout(300);
 await pg.click('#subtabs .subtab[data-tab="mix"]'); await pg.waitForTimeout(800);
 chk((await ml.locator('.mix-add-one').count())===1, '收回排除後又變回可以加入');
 // 跟我的名單比對：只看名單裡沒有的
 await pg.locator('#mix-fMine .chip:has-text("名單裡沒有")').click(); await pg.waitForTimeout(300);
 chk(JSON.stringify((await names()).sort())==='["名祿實業有限公司","老廠買房有限公司"]', `篩名單裡沒有：${(await names()).join('|')}`);
 await pg.locator('#mix-fMine .chip:has-text("名單裡沒有")').click(); await pg.waitForTimeout(200);
 // 點「已在名單　📝 記錄」打開名單上那一筆（使用者：「我沒辦法在這裡打開加入重點名單客戶的詳細頁」）
 await pg.locator('#mix-cards .mix-card:has-text("丙三") .badge-mine').click(); await pg.waitForTimeout(1500);
 const h2=await pg.locator('#drawerBody h2').first().textContent().catch(()=>'');
 chk(await pg.locator('#drawer').isVisible() && /丙三工業/.test(h2) && (await pg.evaluate(()=>window.customerViews().filter(v=>/丙三/.test(v.company)).length))===1, `點已在名單打開名單上那一筆、沒有重複加（${h2}）`);
 if (await pg.locator('#drawer').isVisible()) { await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(200); }
 // 電話後面有複製鈕
 await pg.click('#subtabs .subtab[data-tab="mix"]'); await pg.waitForTimeout(800);
 const cc=pg.locator('#mix-cards .mix-card:has-text("名祿")');
 chk((await cc.locator('.phone-search .copy-dot').count())===1, '合併頁電話後面有複製鈕');
 // 底下各份名單的更新頻率
 await pg.waitForTimeout(500);
 const st=(await pg.textContent('#mix-status')).replace(/\s+/g,' ');
 chk(/各份名單的更新/.test(st) && /剛開始請人 每月 10 日（2026\/10\/02 更新/.test(st) && /新設工廠 每月 20 日/.test(st) && /登記清冊 每月 8 日/.test(st), `更新頻率：${st.slice(0,200)}`);
 chk(/^\d+$/.test((await pg.textContent('#countMix')).trim()), '「全部（合併）」帶家數');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

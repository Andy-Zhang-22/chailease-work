// 培養每年循環的客戶（版本 475）：分級帶入建議的下次聯絡日、成交日 3 個月後「🤝 成交回訪」
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9701);
const TODAY='2026-10-05';   // 週一
const mk=(id,company,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'7100000'+id,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'2026-09-01',addedDate:'2026-01-01'},o);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9701/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); const now=Date.now();
   await window.Store.setState({recordId:'4',outcome:'contacted',lastDate:'2026-06-20',nextDate:null,dealWon:'2026-06-15',updatedAt:now});
   await window.Store.setState({recordId:'5',outcome:'contacted',lastDate:'2026-09-20',nextDate:null,dealWon:'2026-06-15',updatedAt:now});
   await window.Store.setState({recordId:'6',outcome:'contacted',lastDate:'2026-08-01',nextDate:null,dealWon:'2026-08-01',updatedAt:now});
   await window.Store.setState({recordId:'7',outcome:'contacted',lastDate:'2026-01-10',nextDate:null,dealWon:'2026-01-05',updatedAt:now});
 },[mk('1','甲級每月有限公司',{grade:'A'}),mk('2','丙級半年有限公司',{grade:'C'}),mk('3','沒分級有限公司'),
     mk('4','成交滿三月有限公司'),mk('5','已回訪有限公司'),mk('6','剛成交有限公司'),mk('7','太久以前有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
 chk(await pg.evaluate(()=>[window.gradeMonths('S'),window.gradeMonths('a'),window.gradeMonths('B?'),window.gradeMonths('C'),window.gradeMonths('')].join(','))==='1,1,3,6,0', '分級節奏：S/A 一個月、B 三個月、C 半年、沒分級不建議');

 const view=(name)=>pg.evaluate((n)=>{ const x=window.customerViews().find(v=>v.company===n); return {next:x.nextDate||'',opp:(x.opp||[]).join(',')}; },name);
 const openLog=async(name,text,outcome)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2');
   await pg.selectOption('#drawerBody select', outcome||'contacted'); await pg.fill('#drawerBody textarea',text); await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(400); };
 const closeDrawer=async()=>{ await pg.evaluate(()=>{ const b=document.querySelector('#drawer .drawer-close'); if(b) b.click(); }); await pg.waitForTimeout(200); };

 // A 級、談過沒排日期 → 問要不要排一個月後（11/5 週四）；按「排」就存
 await openLog('甲級每月','聊過，目前沒需求');
 const ask=await pg.locator('.ask-box').textContent().catch(()=>'');
 chk(/A 級（每月聯絡）/.test(ask) && /2026\/11\/05/.test(ask), `跳出依分級的建議：${ask}`);
 await pg.click('.ask-box .btn-primary'); await pg.waitForTimeout(600); await closeDrawer();
 let v=await view('甲級每月有限公司');
 chk(v.next==='2026-11-05', `按了排，下次聯絡日一個月後：${v.next}`);
 chk(/依分級 A/.test(await pg.textContent('#toast')), `提示講是依分級排的：${await pg.textContent('#toast')}`);
 // C 級按「不排」→ 照舊空著
 await openLog('丙級半年','聊過');
 const askC=await pg.locator('.ask-box').textContent().catch(()=>'');
 chk(/C 級（每半年聯絡）/.test(askC) && /2027\/04\/0\d/.test(askC), `C 級建議半年後（遇假日順延）：${askC}`);
 await pg.click('.ask-box button:has-text("不排")'); await pg.waitForTimeout(600); await closeDrawer();
 v=await view('丙級半年有限公司');
 chk(v.next==='', `按不排就不排：${v.next}`);
 // 內容寫了日期的照內容，不問
 await openLog('甲級每月','約10/20再拜訪'); await pg.waitForTimeout(200);
 chk(!(await pg.locator('.ask-box').count()), '內容裡寫了日期就不問');
 await closeDrawer();
 // 沒分級的、未接的不問
 await openLog('沒分級','聊過'); chk(!(await pg.locator('.ask-box').count()), '沒分級不問'); await closeDrawer();

 // 成交回訪：成交滿 3 個月、這段期間沒聯絡過的才列
 v=await pg.evaluate(()=>window.customerViews().filter(v=>(v.opp||[]).includes('referral')).map(v=>v.company).sort().join('|'));
 chk(v==='成交滿三月有限公司', `只挑成交滿 3 個月還沒回訪的：${v}`);
 const bar=await pg.locator('#oppBar').textContent();
 chk(/🤝 成交回訪 1 家/.test(bar), `名單上方有「成交回訪」：${bar}`);
 await pg.locator('#oppBar [data-opp="referral"]').click(); await pg.waitForTimeout(300);
 const names=await pg.$$eval('#cards .card .card-name',a=>a.map(x=>x.textContent.trim()).join('|'));
 chk(names==='成交滿三月有限公司', `按下去只剩那一家：${names}`);
 chk(/🤝 成交回訪/.test(await pg.locator('#cards .card .card-tags').first().textContent()), '卡片標 🤝');
 await pg.locator('#oppBar [data-opp="referral"]').click(); await pg.waitForTimeout(300);

 // 詳細頁填成交日：存進狀態；把 8/1 改成 7/1 成交、8/1 之後沒聯絡過 → 10/1 起就該回訪
 await pg.locator('#cards .card:has-text("剛成交") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 // 版本 542：開著注音打日期（數字鍵送來的是 ㄅㄉ…，瀏覽器的日期框不收），點第一格照瀏覽器的格子順序打（臺灣 20260701、英文 07012026）要變成 2026-07-01、照樣送 change 存起來
 const cdp=await ctx.newCDPSession(pg);
 const ZH={1:'ㄅ',2:'ㄉ',3:'ˇ',4:'ˋ',5:'ㄓ',6:'ˊ',7:'˙',8:'ㄚ',9:'ㄞ',0:'ㄢ'};
 const zhType=async(str)=>{ for(const d of str){ const k=ZH[d]; await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:'Digit'+d,text:k,unmodifiedText:k,windowsVirtualKeyCode:48+ +d}); await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code:'Digit'+d,windowsVirtualKeyCode:48+ +d}); } };
 await pg.locator('#drawerBody .deal-won').scrollIntoViewIfNeeded(); const wonBox=await pg.locator('#drawerBody .deal-won').boundingBox();
 await pg.mouse.click(wonBox.x+12, wonBox.y+wonBox.height/2); const typed=await pg.evaluate(()=>new Intl.DateTimeFormat(navigator.language,{year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(2026,6,1)).filter(p=>p.type!=='literal').map(p=>p.value).join('')); for (const ch of typed) { await zhType(ch); if (process.env.CI) console.log('DBG', ch, await pg.inputValue('#drawerBody .deal-won'), await pg.evaluate(()=>[navigator.language, document.activeElement && document.activeElement.className])); } await pg.waitForTimeout(500);
 chk(await pg.inputValue('#drawerBody .deal-won')==='2026-07-01', `注音打日期：${await pg.inputValue('#drawerBody .deal-won')}`);
 v=await pg.evaluate(()=>window.customerViews().find(v=>v.company==='剛成交有限公司').dealWon);
 chk(v==='2026-07-01', `成交日存起來：${v}`);
 chk(/2026\/10\/01 起提醒回訪/.test(await pg.textContent('#toast')), `提示講幾時提醒：${await pg.textContent('#toast')}`);
 await closeDrawer();
 v=await pg.evaluate(()=>(window.customerViews().find(v=>v.company==='剛成交有限公司').opp||[]).join(','));
 chk(/referral/.test(v), `滿 3 個月沒回訪就跳成交回訪：${v}`);

 // 版本 479：營業額（萬）記在狀態；摘要檔多「成交從哪裡來」與營業額落在目標的家數（只有家數）
 await pg.locator('#cards .card:has-text("剛成交") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 await pg.fill('#drawerBody .revenue-wan','120000'); await pg.locator('#drawerBody .revenue-wan').dispatchEvent('input');
 // 版本 540：打的時候就加千分位；打在中間游標不跳到最後；退格刪到逗號會刪掉它左邊的數字
 const revBox=pg.locator('#drawerBody .revenue-wan');
 chk(await revBox.inputValue()==='120,000', `營業額框加千分位：${await revBox.inputValue()}`);
 chk(await revBox.getAttribute('inputmode')==='numeric', '手機跳數字鍵盤');
 await revBox.focus(); await revBox.evaluate((n)=>n.setSelectionRange(2,2)); await pg.keyboard.type('5');
 let cv=await revBox.evaluate((n)=>({v:n.value,c:n.selectionStart}));
 chk(cv.v==='1,250,000' && cv.c===4, `打在中間：${JSON.stringify(cv)}`);
 await revBox.evaluate((n)=>n.setSelectionRange(2,2)); await pg.keyboard.press('Backspace');
 cv=await revBox.evaluate((n)=>({v:n.value,c:n.selectionStart}));
 chk(cv.v==='250,000' && cv.c===0, `退格刪到逗號：${JSON.stringify(cv)}`);
 // 版本 541：注音輸入法沒切英文時，數字鍵打出來是組字中的 ㄅㄉˇ／全形０，要變成數字（以前被當雜字刪掉、按了沒反應）
 await pg.fill('#drawerBody .revenue-wan',''); await revBox.focus();
 for (const ch of ['ㄅ','ㄉ','ˇ','０']) { await cdp.send('Input.imeSetComposition',{text:ch,selectionStart:1,selectionEnd:1}); await pg.waitForTimeout(80); }
 await pg.keyboard.type('5'); await pg.waitForTimeout(80);
 chk(await revBox.inputValue()==='12,305', `注音組字打數字：${await revBox.inputValue()}`);
 chk(/可給額度約 1,231 仟/.test(await pg.textContent('#drawerBody .revenue-hint')), `組字打的數字提示跟著算：${await pg.textContent('#drawerBody .revenue-hint')}`);
 await pg.fill('#drawerBody .revenue-wan','120000');
 chk(/可給額度約 12,000 仟（在目標內）/.test(await pg.textContent('#drawerBody .revenue-hint')), `營業額旁邊算可給額度：${await pg.textContent('#drawerBody .revenue-hint')}`);
 await pg.locator('#drawerBody .revenue-wan').dispatchEvent('change'); await pg.waitForTimeout(400); await closeDrawer();
 const sum=await pg.evaluate(()=>{ const s=window.buildSummary(); return { rev: window.customerViews().find(v=>v.company==='剛成交有限公司').revenueWan, deals: s.deals, won: s.funnel && s.byList.main.won }; });
 chk(sum.rev===12000, `營業額存起來：${sum.rev}`);
 chk(sum.deals.n===4 && sum.deals.byOrigin['主力名單／自己找的']===4 && sum.deals.revenue.inRange===1 && sum.deals.revenue.wonInRange===1, `摘要的成交來源與營業額：${JSON.stringify(sum.deals)}`);
 chk(!/有限公司/.test(JSON.stringify(sum.deals)), '摘要沒有公司名');
 // 版本 493：補記成交日（後台 kind=deals）只動名單上有的那幾家；摘要多「成交客戶的公開訊號」；目標行業三類分開算
 const md=await pg.evaluate(async()=>{ const r=await window.markDeals([{taxId:'71000001',dealWon:'2026-09-30'},{taxId:'71000004',dealWon:'2026-06-15'},{taxId:'99999990',dealWon:'2026-09-30'},{taxId:'71000002',dealWon:'9/30'}]);
   const s=window.buildSummary(); return { r, won: window.customerViews().find(v=>v.company==='甲級每月有限公司').dealWon, grade: window.customerViews().find(v=>v.company==='甲級每月有限公司').grade, n: s.deals.n, noPublic: s.deals.noPublic, byPublic: s.deals.byPublic }; });
 chk(md.r.set===1 && md.r.same===1 && md.r.missing===1 && md.r.bad===1, `補記成交日的家數：${JSON.stringify(md.r)}`);
 chk(md.won==='2026-09-30' && md.grade==='A' && md.n===5, `成交日寫進去、分級沒動、摘要成交 5 家：${md.won} ${md.grade} ${md.n}`);
 chk(md.noPublic===5 && JSON.stringify(md.byPublic)==='{}', `沒有公開資料時成交都算「沒有公開訊號」：${md.noPublic}`);
 // 版本 497：note＝來源與用途寫進訪談內容；12/05 匯入時那行「已成交（11 月業績）」換掉，名單新增日期不變
 const nt=await pg.evaluate(async()=>{ const rec=window.customerViews().find(v=>v.company==='丙級半年有限公司'); const added=rec.addedDate;
   const raw=(await window.Store.allRecords()).find(r=>r.id===rec.id); raw.notesRaw='舊的重點\n2026/11/30 已成交（11 月業績）'; await window.Store.saveRecords([raw]); await window.reloadRecords();
   const r1=await window.markDeals([{taxId:'71000002',dealWon:'2026-02-28',note:'成交 2026/02、10 月：公司資源戶，週轉金'}]);
   const r2=await window.markDeals([{taxId:'71000002',dealWon:'2026-02-28',note:'成交 2026/02、10 月：公司資源戶，週轉金'}]);
   const v=window.customerViews().find(x=>x.company==='丙級半年有限公司'); return { r1, r2, notes: v.notesRaw, added, now: v.addedDate, won: v.dealWon }; });
 chk(nt.r1.noted===1 && !nt.r2.noted && nt.notes==='舊的重點\n成交 2026/02、10 月：公司資源戶，週轉金' && nt.won==='2026-02-28', `訪談內容換成來源與用途、再跑一次不重複：${JSON.stringify(nt)}`);
 chk(nt.now===nt.added, `名單新增日期不變：${nt.added} → ${nt.now}`);
 // 怎麼來的（版本 501）：代號或中文都認得；只給 channel 沒給成交日也可以；再跑一次不重寫
 const cr=await pg.evaluate(async()=>{ const r1=await window.markDeals([{taxId:'71000002',dealWon:'2026-02-28',channel:'公司資源戶'},{taxId:'71000003',channel:'referral'},{taxId:'71000001',channel:'亂寫'}]);
   const r2=await window.markDeals([{taxId:'71000002',dealWon:'2026-02-28',channel:'resource'}]);
   const ch=(n)=>window.customerViews().find(x=>x.company===n).channel; return { r1, r2, a: ch('丙級半年有限公司'), b: ch('沒分級有限公司'), c: window.customerViews().find(x=>x.company==='沒分級有限公司').dealWon }; });
 chk(cr.r1.channeled===2 && cr.r1.bad===1 && !cr.r2.channeled && cr.a==='resource' && cr.b==='referral' && !cr.c, `整批補怎麼來的：${JSON.stringify(cr)}`);
 chk(await pg.evaluate(()=>[window.sigName('目標行業（工程）'),window.sigName('利率不敏感（跟和潤借）'),window.sigName('剛買廠房（2026/03，46,500 仟，現在該打）')].join('|'))==='目標行業（工程）|利率不敏感|剛買廠房', '統計名稱：目標行業留分類、其他去掉括號');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

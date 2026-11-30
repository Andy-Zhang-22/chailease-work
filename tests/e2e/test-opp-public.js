// 版本 461（使用者 11/30 問主力名單跟找名單的資訊有沒有串在一起，聽完哪些還沒串：「好照你說的做」）：
// 名單上聯絡過的客戶，之後在公開名單上有新動靜（拿到補助、登記工廠、登記進出口、徵才擴編），標「📈 有新變化」提醒回頭打。
// 不提醒的：動靜在上次聯絡之前或同一個月又剛聯絡完、太久以前的、還沒聯絡過的新名單、七天內本來就排了的。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9653);
const TODAY='2026-12-01';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
// 產業名單：四家 2026/11 核定補助、一家 2026/05 核定（太久以前）
const ind=(tax,name,ym)=>[tax,name,'研發補助','新北市新莊區中正路1號','20000000','','202610','109/03/01','有限公司','259900','其他金屬製品製造','','','','','','','','','',ym,'800000','檢測設備開發','SBIR'];
const IND=csv('統編,名稱,類別,地址,資本額,實收資本額,首見年月,設立日期,組織別,行業代號,行業,電話,場所,新場所年月,新場所,建照年月,建照用途,建照造價,建照種類,建照地址,補助年月,補助金額,補助計畫,補助來源',[
 ind('85100001','甲補助有限公司','202611'), ind('85100002','乙剛聯絡有限公司','202611'), ind('85100003','丙舊補助有限公司','202605'),
 ind('85100007','庚新名單有限公司','202611'), ind('85100008','辛已排有限公司','202611')]);
const INDIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],baseline:'202610',total:5,newTotal:0,newSiteTotal:0,withPhone:0,byKind:{研發補助:5},files:[{path:'industry.csv',rows:5}]});
const FAC=csv('統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數',[
 ['85100004','丁工廠有限公司','新北市新莊區中正路4號','25','金屬製品製造業','109/03/01','202611','','20000000','金屬模具','有限公司','1']]);
const TRADE=csv('統編,名稱,英文名稱,地址,代表人,電話,傳真,原始登記日期,核發日期,進口,出口,成立日期,資本額',[
 ['85100005','戊貿易有限公司','','新北市新莊區中正路5號','','','','2026/11/10','2026/11/10','Y','Y','109/10/01','20000000']]);
const IDX=(f,n)=>JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],months:24,total:n,withPhone:0,recent:n,latestYm:'2026/11',files:[{path:f,rows:n}]});
// 104 池子：己從第 44 週的 2 件變成第 47 週（11/16 那一週）的 6 件
const PHEAD=['公司名稱','統編','分級','成立','資本額','電話','負責人','KEYMAN','產業別','下次聯絡日','最近聯絡日','訪談內容','地址','名單新增日期','國家'].join(',');
const prow=(name,tax)=>[name,tax,'','2020','20,000','02-0000-1234','','','金屬製品製造業','','','104 徵才中：6 件（11/16查）','新北市新莊區中正路6號',TODAY,''].map(q).join(',');
const mk=(id,company,taxId,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'',addedDate:'2026-06-01',importedAt:1},o||{});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('hide-dealing','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/industry/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:INDIDX}));
 await ctx.route('**/leads/industry/industry.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:IND}));
 await ctx.route('**/leads/factory/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('factory.csv',1)}));
 await ctx.route('**/leads/factory/factory.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:FAC}));
 await ctx.route('**/leads/trade/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('trade.csv',1)}));
 await ctx.route('**/leads/trade/trade.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:TRADE}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9653/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({recs,head,row})=>{
   await window.Store.saveRecords(recs);
   // 洽談狀態另外存：除了庚（還沒聯絡過的新名單），都記成聯絡過
   for (const r of recs) if (r.outcome !== 'new') await window.Store.setState({recordId:r.id,outcome:'contacted',lastDate:r.lastDate||null,nextDate:r.nextDate||null,updatedAt:Date.now()});
   await window.Store.setSetting('hiring-pool-104', JSON.stringify({week:'2026-W47',day:'2026-11-21',at:Date.now(),head,list:[
     {key:'85100006',name:'己擴編有限公司',src:'104 徵才中',count:6,hist:[['2026-W44',2],['2026-W47',6]],row}]}));
 },{head:PHEAD,row:prow('己擴編有限公司','85100006'),recs:[
   mk('1','甲補助有限公司','85100001',{lastDate:'2026-10-15'}),          // 10/15 聯絡，11 月核定補助 → 提醒
   mk('2','乙剛聯絡有限公司','85100002',{lastDate:'2026-11-20'}),        // 同一個月、才聯絡 11 天 → 不提醒
   mk('3','丙舊補助有限公司','85100003',{lastDate:'2026-03-01'}),        // 5 月核定，太久以前 → 不提醒
   mk('4','丁工廠有限公司','85100004',{lastDate:'2026-09-30'}),          // 11 月登記工廠 → 提醒
   mk('5','戊貿易有限公司','85100005',{lastDate:'2026-10-01'}),          // 11 月登記進出口 → 提醒
   mk('6','己擴編有限公司','85100006',{lastDate:'2026-11-01'}),          // 11/16 那週開始擴編 → 提醒
   mk('7','庚新名單有限公司','85100007',{outcome:'new'}),                 // 還沒聯絡過 → 不提醒
   mk('8','辛已排有限公司','85100008',{lastDate:'2026-10-15',nextDate:'2026-12-03'}),   // 兩天後本來就排了 → 不提醒
 ]});
 await pg.reload(); await pg.waitForSelector('#btnImport');
 // 產業名單、出進口、104 池子晚幾秒在背景載；載好卡片才標得出來
 let opp='';
 for(let i=0;i<24;i++){ await pg.waitForTimeout(500); opp=await pg.evaluate(()=>window.customerViews().filter(v=>(v.opp||[]).includes('fresh')).map(v=>v.company.replace('有限公司','')).sort().join('|')); if(opp.split('|').length>=4) break; }
 chk(opp==='丁工廠|己擴編|戊貿易|甲補助', `該提醒的四家都標了、不該提醒的沒標：${opp}`);
 const txt=await pg.evaluate(()=>Object.fromEntries(window.customerViews().filter(v=>(v.opp||[]).includes('fresh')).map(v=>[v.company.replace('有限公司',''), v.oppFresh&&v.oppFresh.pub+'@'+v.oppFresh.date])));
 chk(txt['甲補助']==='拿到研發補助@2026-11' && txt['丁工廠']==='登記工廠@2026-11' && txt['戊貿易']==='登記進出口@2026-11' && txt['己擴編']==='徵才擴編 2→6 件@2026-11-16', `寫的是哪一種動靜、哪個月（徵才擴編算到開始變多那一週的週一）：${JSON.stringify(txt)}`);
 const barText=(await pg.locator('#oppBar').textContent()).replace(/\s+/g,' ');
 chk(/📈 有新變化 4 家/.test(barText), `名單上方的時機列算進去：${barText}`);
 await pg.locator('#oppBar [data-opp="fresh"]').click(); await pg.waitForTimeout(400);
 const names=(await pg.$$eval('#cards .card .card-name',a=>a.map(x=>x.textContent.trim().replace('有限公司','')))).sort().join('|');
 chk(names==='丁工廠|己擴編|戊貿易|甲補助', `按「有新變化」只剩這四家：${names}`);
 const badges=await pg.$$eval('#cards .card .badge-opp',a=>a.map(x=>x.textContent).join(' ／ '));
 chk(/📈 拿到研發補助 2026\/11/.test(badges) && /📈 登記工廠 2026\/11/.test(badges) && /📈 登記進出口 2026\/11/.test(badges) && /📈 徵才擴編 2→6 件 11\/16/.test(badges), `卡片上寫出來：${badges}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

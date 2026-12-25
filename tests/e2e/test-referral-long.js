// 轉介紹與長期追蹤（版本 499；使用者 2026/12/06 看了今年成交多半是轉介紹、追很久等到時機的：「做看看」）：
// 怎麼來的（來源欄）、拜訪完問「有沒有請對方介紹」、介紹的公司記介紹人排最前、沒成的原因自動帶下次聯絡日、長期追蹤一天最多 3 家
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9706);
const TODAY='2026-10-05';   // 週一
const mk=(id,company,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:TODAY,lastDate:'2026-07-01',addedDate:'2026-01-01'},o);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9706/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const longIds=['L1','L2','L3','L4','L5'];
 const recs=longIds.map((id)=>mk(id,`${id}長追有限公司`))
   .concat([mk('V1','拜訪對象有限公司',{lastDate:'2026-09-30'}), mk('N1','剛談完有限公司',{nextDate:'',lastDate:'2026-09-01'}),
     mk('K1','介紹來的有限公司',{outcome:'new',lastDate:null}), mk('S1','每日挑的有限公司',{source:'每日新名單-2026-10-01-10家.csv',outcome:'new',lastDate:null,nextDate:'2026-10-20'})]);
 await pg.evaluate(async(a)=>{ const [recs,longIds]=a; await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('detail-more-open','1'); localStorage.setItem('dealing-fold-open','1'); /* 版本 664：公司資料、往來情形預設收著，這支測的在裡面，先記成展開 */ localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('main-cap','15'); localStorage.setItem('main-cap-rev','550');
   const now=Date.now();
   for (const id of longIds) await window.Store.setState({recordId:id,outcome:'contacted',lastDate:'2026-07-01',nextDate:'2026-10-05',longTrack:{reason:'rejected',since:'2026-04-01'},updatedAt:now});
   await window.Store.setState({recordId:'K1',outcome:'new',nextDate:'2026-10-05',referredBy:{id:'V1',company:'拜訪對象有限公司'},updatedAt:now});
   await window.Store.setState({recordId:'V1',outcome:'contacted',lastDate:'2026-09-30',nextDate:'2026-10-05',updatedAt:now});
   await window.Store.addLog({recordId:'V1',date:'2026-09-30',text:'約好下週一過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-05',createdAt:now-4e8});
 }, [recs,longIds]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(2000);

 // 長期追蹤：不算例行回訪，一天最多 3 家，多的往後挪
 const kinds=await pg.evaluate((ids)=>ids.map(id=>`${window.longRecall(id)?'長':''}${window.routineRecall(id)?'例':''}`).join(','),longIds);
 chk(kinds==='長,長,長,長,長', `長期追蹤的算長追、不算例行回訪：${kinds}`);
 const today=await pg.evaluate((ids)=>window.customerViews().filter(v=>ids.includes(v.id)&&v.nextDate==='2026-10-05').length,longIds);
 chk(today===3, `長期追蹤今天只留 3 家：${today}`);
 // 轉介紹來的排在提醒列最前、卡片標誰介紹的；來源自動算轉介紹；系統挑的自動算系統名單
 const bar=await pg.textContent('#remindBar');
 const pos=(n)=>bar.indexOf(n);
 chk(pos('介紹來的')>=0 && pos('介紹來的')<pos('拜訪對象') && pos('介紹來的')<pos('長追'), `轉介紹來的排在提醒列最前：${pos('介紹來的')} / ${pos('拜訪對象')} / ${pos('長追')}`);
 const ch=await pg.evaluate(()=>Object.fromEntries(window.customerViews().map(v=>[v.id,v.channel])));
 chk(ch.K1==='referral' && ch.S1==='system' && ch.V1==='', `來源自動帶：轉介紹 ${ch.K1}、系統名單 ${ch.S1}、其他不猜 ${JSON.stringify(ch.V1)}`);
 const card=await pg.locator('#cards .card:has-text("介紹來的有限公司")').textContent();
 chk(/🤝 拜訪對象有限公司介紹/.test(card), `卡片標誰介紹的：${card.slice(0,120)}`);
 const lcard=await pg.locator('#cards .card:has-text("L1長追")').first().textContent().catch(()=>'');
 chk(!lcard || /⏳ 送件沒過/.test(lcard), `長追卡片標 ⏳ 原因：${lcard.slice(0,120)}`);

 // 沒成的原因：日期欄沒動 → 自動帶 6 個月後；存了記 longTrack
 await pg.locator('#cards .card:has-text("剛談完有限公司") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 await pg.fill('#drawerBody textarea','說目前銀行額度還夠');
 await pg.selectOption('#drawerBody .long-sel','bank');
 const nd=await pg.inputValue('#drawerBody .logform input[type=date]');
 chk(/^2027-04-0[5-9]$/.test(nd), `選「銀行還借得到」自動帶 6 個月後（清明連假順延）：${nd}`);
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(600);
 let s=await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.id==='N1'); return { next:v.nextDate, lt:v.longTrack }; });
 chk(s.next===nd && s.lt && s.lt.reason==='bank' && s.lt.since==='2026-10-05', `存好長期追蹤：${JSON.stringify(s)}`);
 await pg.evaluate(()=>{ const b=document.querySelector('#drawer .drawer-close'); if(b) b.click(); }); await pg.waitForTimeout(200);

 // 拜訪那天：記錄欄多一題「有沒有請對方介紹」；選「介紹了公司」存完直接開新增，新的那家記介紹人
 await pg.locator('#cards .card:has(.card-name:text-is("拜訪對象有限公司")) .card-name').first().click(); await pg.waitForSelector('#drawerBody h2');
 chk(await pg.isVisible('#drawerBody .ref-ask'), '約的那天到了，記錄欄有「拜訪時有請對方介紹嗎？」');
 const ref=await pg.textContent('#drawerBody .channel-row');
 chk(/介紹過 1 家/.test(ref) && /介紹來的有限公司/.test(ref), `介紹人那家看得到介紹過誰：${ref}`);
 await pg.fill('#drawerBody textarea','拜訪完，財務長說他弟弟的公司也缺週轉');
 await pg.click('#drawerBody .ref-ask button:has-text("介紹了公司")');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('#editor h2:has-text("介紹的公司")');
 await pg.locator('#editor label.rule-field:has(span:text-is("公司名稱")) input').fill('弟弟的範例有限公司');
 await pg.click('#editor button:has-text("新增")'); await pg.waitForTimeout(800);
 s=await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.company==='弟弟的範例有限公司'); return v ? { by:v.referredBy, ch:v.channel, next:v.nextDate } : null; });
 chk(s && s.by && s.by.id==='V1' && s.ch==='referral' && s.next==='2026-10-05', `介紹的公司記介紹人、算轉介紹、排今天：${JSON.stringify(s)}`);
 const sum=await pg.evaluate(()=>window.buildSummary());
 chk(sum.channels['轉介紹'] && sum.channels['轉介紹'].n===2 && sum.longTrack.n===6 && sum.longTrack.byReason['銀行還借得到']===1, `摘要分來源、長追依原因：${JSON.stringify(sum.channels)} ${JSON.stringify(sum.longTrack)}`);
 chk(sum.askRefByMonth['2026-10'] && sum.askRefByMonth['2026-10'].gave===1, `摘要記開口要介紹的結果：${JSON.stringify(sum.askRefByMonth)}`);
 chk(JSON.stringify(sum).indexOf('有限公司')<0, '摘要沒有公司名');

 // 詳細頁自己選來源，以自己選的為準
 await pg.evaluate(()=>{ const b=document.querySelector('#drawer .drawer-close'); if(b) b.click(); }); await pg.waitForTimeout(200);
 await pg.locator('#cards .card:has(.card-name:text-is("拜訪對象有限公司")) .card-name').first().click(); await pg.waitForSelector('#drawerBody .channel-sel');
 await pg.selectOption('#drawerBody .channel-sel','cold'); await pg.waitForTimeout(400);
 chk(await pg.evaluate(()=>window.customerViews().find(x=>x.id==='V1').channel)==='cold', '自己選的來源存得進去');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

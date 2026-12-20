// 標「有機會」的放進盯時機（版本 583；使用者 2026/12/20「我有標有機會的客戶都幫我放入盯時機中」）：
//   - 一次性：自己標有機會的都放進盯時機，下次聯絡日照舊（不像手動按盯時機會清掉）；無機會、禁止推廣的不放
//   - 記號同步，只跑一次：之後自己拿出盯時機的不會被放回去
//   - 之後在詳細頁按「有機會」：順便放進盯時機、聯絡日照舊
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9947);
const TODAY='2026-12-01';
const mk=(id,company,taxId,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'',addedDate:'2026-06-01',importedAt:1},o||{});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('feed-pause','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('hide-dealing','0'); localStorage.setItem('rate-filter-default','0'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9947/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const S={
   '1':{chance:'yes',nextDate:'2026-12-24',pinDate:'2026-12-24'},   // 有機會、固定日期
   '2':{chance:'yes',nextDate:'2027-01-11'},                          // 有機會、一般聯絡日（手動按盯時機會被清掉的那種）
   '3':{chance:'no',nextDate:'2027-01-11'},                           // 無機會
   '4':{chance:'yes',nextDate:'2027-01-11',outcome:'blocked'},         // 有機會但禁止推廣
   '5':{nextDate:'2027-02-01'},                                       // 還沒判斷
 };
 await pg.evaluate(async({recs,S})=>{
   await window.Store.saveRecords(recs);
   for (const r of recs) await window.Store.setState(Object.assign({recordId:r.id,outcome:'contacted',lastDate:'2026-11-10',updatedAt:Date.now(),chanceAt:S[r.id].chance?Date.now():0},S[r.id]));
 },{S,recs:[mk('1','甲有機會工程有限公司','86200001'),mk('2','乙有機會貿易有限公司','86200002'),mk('3','丙無機會有限公司','86200003'),mk('4','丁禁推有限公司','86200004'),mk('5','戊未判斷有限公司','86200005')]});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 const st=(id)=>pg.evaluate(async(id)=>{ const s=(await window.Store.allStates()).find(x=>x.recordId===id)||{}; return {watch:s.watch||null,nextDate:s.nextDate||null,chance:s.chance||''}; },id);

 const n1=await pg.evaluate(()=>window.chanceWatchRev583());
 chk(n1===2, `放進去 2 家（甲、乙）：${n1}`);
 const a=await st('1'), b=await st('2');
 chk(a.watch && a.watch.since===TODAY && a.nextDate==='2026-12-24', `甲進盯時機、固定日期沒動：${JSON.stringify(a)}`);
 chk(b.watch && b.watch.since===TODAY && b.nextDate==='2027-01-11', `乙進盯時機、聯絡日照舊沒被清掉：${JSON.stringify(b)}`);
 chk(!(await st('3')).watch && !(await st('4')).watch && !(await st('5')).watch, '無機會、禁止推廣、未判斷的都沒放');
 chk(await pg.evaluate(()=>localStorage.getItem('chance-watch-rev'))==='583', '記號記下了');

 // 只跑一次：自己把乙拿出來，再跑也不會放回去
 await pg.evaluate(()=>window.setWatch('2',false));
 const n2=await pg.evaluate(()=>window.chanceWatchRev583());
 chk(n2===0 && !(await st('2')).watch, `跑第二次不動、乙不被放回去：${n2}`);

 // 之後在詳細頁按「有機會」：順便放進盯時機、聯絡日照舊
 await pg.locator('#cards .card-name:has-text("戊未判斷")').click(); await pg.waitForSelector('#drawerBody .chance-btn');
 await pg.locator('#drawerBody .chance-btn:has-text("有機會")').click(); await pg.waitForSelector('#drawerBody .watch-btn.is-on',{timeout:5000}).catch(()=>{});
 const e=await st('5');
 chk(e.chance==='yes' && e.watch && e.nextDate==='2027-02-01', `戊標有機會就進盯時機、聯絡日照舊：${JSON.stringify(e)}`);
 chk(/下次聯絡日 .* 照舊/.test(await pg.locator('#drawerBody .watch-note').textContent()), '詳細頁寫聯絡日照舊');
 if (process.env.SHOT) await pg.screenshot({path:process.env.SHOT,clip:{x:0,y:0,width:1300,height:700}});
 // 取消有機會不會拿出盯時機
 await pg.locator('#drawerBody .chance-btn:has-text("有機會")').click(); await pg.waitForTimeout(500);
 const e2=await st('5');
 chk(e2.chance==='' && e2.watch, `取消有機會，盯時機留著：${JSON.stringify(e2)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

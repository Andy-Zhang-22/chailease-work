// 同老闆連結的關係企業一起進盯時機（版本 710；使用者 2026/12/28「盯時機跟有機會的部分我發現關企沒有一起進來」）：
//   - 以前標過的：同步完補放，每家自己的下次聯絡日、固定日期、狀態都不動；沒連結的、同名但沒連結的、禁止推廣那組的不放
//   - 自己把某一家拿出來的不會再放回去；帶頭的拿出來，跟著進來的一起拿出來
//   - 關係企業有新事件：今天要打一組只列一家，寫是哪一家的事件；按「完成」整組都算看過
//   - 標有機會、新連結的，關係企業當下就跟著進來；解除連結就拿出來
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9953);
const TODAY='2026-12-01';
const mk=(id,company,taxId,owner,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:'',display:'02-2222-3333'}],owner,keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'',addedDate:'2026-06-01',importedAt:1},o||{});
const LAW=(on)=>JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{docs:1},big:{},cases:on?[['TPD','2026-11-25','115審補9','F',3953000,['甲二關企工程有限公司'],['庚外面的建設有限公司']]]:[]});
const SHOT=process.env.SHOT||'';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 let law=false;
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:Number(process.env.SHOT_W)||1300,height:Number(process.env.SHOT_H)||1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{for(const [k,v] of Object.entries({'registry-auto':'0','daily-feed-auto':'0','feed-pause':'0','auto-rebalance':'0','leads-hunt':'0','hide-dealing':'0','rate-filter-default':'0','new-quota-rev':'451','detail-more-open':'1'}))localStorage.setItem(k,v);}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/lawsuit/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LAW(law)}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9953/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const W={since:'2026-11-20',known:[]};
 const S={
   a1:{chance:'yes',watch:W,nextDate:'2027-01-11',group:'gA'},                               // 有機會、已在盯（帶頭）
   a2:{nextDate:'2027-01-20',group:'gA'},                                                    // 關企：一般聯絡日
   a3:{nextDate:'2027-02-03',pinDate:true,outcome:'noanswer',group:'gA'},                    // 關企：自己固定的日期
   b1:{watch:W,nextDate:'2027-01-11',group:'gB'}, b2:{outcome:'blocked',nextDate:'2027-01-12',group:'gB'}, b3:{nextDate:'2027-01-13',group:'gB'},   // 組裡有禁止推廣
   c1:{nextDate:'2027-01-15'},                                                               // 跟甲一同名負責人、沒連結
   d1:{nextDate:'2027-01-18',group:'gD'}, d2:{nextDate:'2027-01-19',group:'gD'},             // 還沒標的一組
   e1:{nextDate:'2027-01-21'},
 };
 await pg.evaluate(async({recs,S})=>{
   await window.Store.saveRecords(recs);
   for (const r of recs) { const s=S[r.id]; const ids=recs.filter(x=>s.group&&S[x.id].group===s.group).map(x=>x.id);
     await window.Store.setState({recordId:r.id,outcome:'contacted',lastDate:'2026-11-10',updatedAt:Date.now(),chanceAt:s.chance?Date.now():0,...s,...(s.group?{groupIds:ids,groupAt:Date.now()}:{})}); }
 },{S,recs:[mk('a1','甲一帶頭工程有限公司','86300001','王小明'),mk('a2','甲二關企工程有限公司','86300002','王小明'),mk('a3','甲三關企貿易有限公司','86300003','王小明'),
   mk('b1','乙一有限公司','86300004','林乙'),mk('b2','乙二禁推有限公司','86300005','林乙'),mk('b3','乙三有限公司','86300006','林乙'),
   mk('c1','丙同名沒連結有限公司','86300007','王小明'),mk('d1','丁一有限公司','86300008','陳丁'),mk('d2','丁二有限公司','86300009','陳丁'),mk('e1','戊後來才連有限公司','86300010','陳丁')]});
 const boot=async()=>{ await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(6000); };
 const st=(id)=>pg.evaluate(async(id)=>{ const s=(await window.Store.allStates()).find(x=>x.recordId===id)||{}; return {watch:s.watch===undefined?'無':s.watch,nextDate:s.nextDate||null,pin:!!s.pinDate,outcome:s.outcome,chance:s.chance||''}; },id);
 const bar=async()=>((await pg.locator('#remindBar').textContent().catch(()=>''))||'').replace(/\s+/g,' ');
 const open=async(n)=>{ if(await pg.locator('#drawer').isVisible()) await pg.click('#drawer .drawer-close'); await pg.waitForTimeout(200); await pg.locator(`#cards .card-name:has-text("${n}")`).click(); await pg.waitForSelector('#drawerBody .watch-btn'); };
 await boot();
 if (SHOT) await pg.screenshot({path:`${SHOT}-0.png`});

 // 1. 補放以前標過的
 const n=await pg.evaluate(()=>window.watchGroupSync());
 const a2=await st('a2'), a3=await st('a3');
 chk(n===2, `只補甲那組的兩家：${n}`);
 chk(a2.watch.from==='a1' && a2.nextDate==='2027-01-20' && a2.chance==='', `甲二跟著進來，聯絡日、有沒有機會都沒動：${JSON.stringify(a2)}`);
 chk(a3.watch.from==='a1' && a3.nextDate==='2027-02-03' && a3.pin && a3.outcome==='noanswer', `甲三固定的日期、狀態沒動：${JSON.stringify(a3)}`);
 chk((await st('b3')).watch==='無' && (await st('b2')).watch==='無', '組裡有禁止推廣的不放');
 chk((await st('c1')).watch==='無', '負責人同名但沒連結的不放');
 chk(await pg.evaluate(()=>window.watchGroupSync())===0, '再跑一次不動');
 await pg.click('.tab[data-tab="cal"]'); await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(500);
 chk(/👁 盯時機 3 家（關企 2）/.test(await pg.locator('#oppBar').textContent()), `名單上方寫關企幾家：${await pg.locator('#oppBar').textContent()}`);
 if (SHOT) { await pg.locator('#oppBar .opp-btn:has-text("盯時機")').click(); await pg.waitForTimeout(500); await pg.locator('#oppBar').scrollIntoViewIfNeeded(); await pg.evaluate(()=>document.querySelector('#oppBar').scrollIntoView({block:'start'})); await pg.waitForTimeout(700); await pg.screenshot({path:`${SHOT}-1.png`}); await pg.locator('#oppBar .opp-btn:has-text("盯時機")').click(); await pg.waitForTimeout(300); }
 await open('甲二關企');
 chk(/跟著同老闆的「甲一帶頭工程有限公司」放進盯時機/.test(await pg.locator('#drawerBody .watch-note').textContent()), '詳細頁寫是跟著哪一家進來的');
 if (SHOT) { await pg.evaluate(()=>document.querySelector('#drawerBody .detail-badges').scrollIntoView({block:'start'})); await pg.waitForTimeout(600); await pg.screenshot({path:`${SHOT}-2.png`}); }

 // 2. 自己把甲三拿出來：不會放回去，其他家照盯
 await open('甲三關企'); await pg.click('#drawerBody .watch-btn'); await pg.waitForSelector('#drawerBody .watch-btn:not(.is-on)');
 await pg.evaluate(()=>window.watchGroupSync());
 chk((await st('a3')).watch===null && (await st('a3')).nextDate==='2027-02-03' && (await st('a2')).watch.from==='a1' && (await st('a1')).watch.since, '甲三拿出來就不再放回去，甲一、甲二照盯');
 await pg.click('#drawer .drawer-close');

 // 3. 關企有新事件：一組一列、寫是哪一家；按完成整組算看過
 await pg.waitForFunction(()=>window.customerViews().filter((x)=>/甲一|甲二/.test(x.company)).every((x)=>x.watch && Array.isArray(x.watch.known)),null,{timeout:30000});
 law=true; await boot();
 await pg.waitForFunction(()=>/庚外面/.test((document.querySelector('#remindBar')||{}).textContent||''),null,{timeout:20000}).catch(()=>{});
 const rows=await pg.locator('#remindBar .remind-row').count();
 chk(rows===1 && /告 庚外面的建設有限公司 要工程款/.test(await bar()), `今天要打只列一列：${rows}、${(await bar()).slice(0,140)}`);
 if (SHOT) { await pg.evaluate(()=>document.querySelector('#remindBar').scrollIntoView({block:'center'})); await pg.waitForTimeout(600); await pg.screenshot({path:`${SHOT}-3.png`}); }
 // 甲一今天剛好也要打：甲一當代表，甲二的事件寫在同一列
 await pg.evaluate(async(d)=>{ const s=(await window.Store.allStates()).find(x=>x.recordId==='a1'); await window.Store.setState({...s,nextDate:d,pinDate:true,lastDate:'2026-11-20'}); },TODAY);
 await boot();
 await pg.waitForFunction(()=>/庚外面/.test((document.querySelector('#remindBar')||{}).textContent||''),null,{timeout:20000}).catch(()=>{});
 const b3=await bar();
 chk(await pg.locator('#remindBar .remind-row').count()===1 && /甲一帶頭工程有限公司＋\d 家關係企業/.test(b3) && /甲二關企工程有限公司：告 庚外面/.test(b3), `代表那家的列上寫是甲二的事件：${b3.slice(0,200)}`);
 if (SHOT) { await pg.evaluate(()=>document.querySelector('#remindBar').scrollIntoView({block:'center'})); await pg.waitForTimeout(600); await pg.screenshot({path:`${SHOT}-4.png`}); }
 await pg.locator('#remindBar .remind-row button:has-text("完成")').click(); await pg.waitForTimeout(600);
 chk(await pg.locator('#remindBar .remind-row').count()===0 && (await pg.evaluate(()=>window.watchHitsOf('a2').length))===0, '按完成整組都算看過，不會換甲二又跳出來');

 // 4. 標有機會：關企當下跟著進來；帶頭的拿出來，跟著的一起拿出來
 await open('丁一'); await pg.locator('#drawerBody .chance-btn:has-text("有機會")').click(); await pg.waitForSelector('#drawerBody .watch-btn.is-on'); await pg.waitForTimeout(400);
 const d2=await st('d2');
 chk(d2.watch.from==='d1' && d2.nextDate==='2027-01-19', `丁二跟著進來、聯絡日照舊：${JSON.stringify(d2)}`);
 // 5. 新連結的也跟著；解除就拿出來
 await open('戊後來才連');
 await pg.locator('#drawerBody .group-section button:has-text("連結其他公司")').click(); await pg.waitForSelector('#editor .group-inlist');
 await pg.locator('#editor label:has-text("丁一有限公司") input, #editor .group-row:has-text("丁一有限公司") input').first().check();
 await pg.locator('#editor button:has-text("儲存連結")').click(); await pg.waitForTimeout(900);
 const e1=await st('e1');
 chk((await st('d2')).watch==='無', '丁二沒勾到、連結改掉了：跟著拿出來');
 chk(e1.watch && e1.watch.from && e1.nextDate==='2027-01-21', `戊連結後跟著進來、聯絡日照舊：${JSON.stringify(e1)}`);
 await open('丁一'); await pg.click('#drawerBody .watch-btn'); await pg.waitForSelector('#drawerBody .watch-btn:not(.is-on)');
 chk((await st('d1')).watch===null && (await st('e1')).watch==='無', `帶頭的拿出來，跟著的一起拿出來：${JSON.stringify([await st('d1'),await st('d2'),await st('e1')])}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});

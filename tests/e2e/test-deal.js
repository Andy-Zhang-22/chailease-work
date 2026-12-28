// 這家成交了嗎（版本 725）：紀錄寫到撥款了 → 小卡問一句，按了才填成交日；「🎉 成交」按鈕；又成交一筆留著上一筆；復原；共用事件
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9725);
const TODAY='2026-10-05'; const SHOT=process.env.SHOT||'';
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:`2100000${id}`,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'王',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'2026-11-10',lastDate:'2026-09-01',addedDate:'2026-09-01'});
const RECS=[mk('1','晴川精密有限公司'),mk('2','海風貿易有限公司'),mk('3','山嵐工程有限公司'),mk('4','月河電機有限公司')];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const [w,h]=(process.env.VP||'1200x1000').split('x').map(Number);
 const ctx=await br.newContext({viewport:{width:w,height:h},deviceScaleFactor:w<600?2:1});
 await ctx.addInitScript('window.__noDeal=1;');   // 成交大場面另外測（test-deal-party.js）
  await ctx.addInitScript(`{ const real=Date; const t0=real.now(); const base=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(D.now()); else super(...a); } static now(){ return base+(real.now()-t0); } } Date=D;
   window.__ev=[]; ['deal-won','deal-undone'].forEach((n)=>addEventListener(n,(e)=>window.__ev.push([n,e.detail]))); }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9725/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach(k=>localStorage.setItem(k,'0')); localStorage.setItem('main-cap-rev','550');
   for(const id of ['1','2','3','4']) await window.Store.setState({updatedAt:Date.now(),outcome:'contacted',lastDate:'2026-09-01',nextDate:'2026-11-10',recordId:id,...(id==='3'?{dealWon:'2026-05-31'}:id==='4'?{dealWon:'2026-09-20'}:{})}); },RECS);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(700); await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 const st=(id)=>pg.evaluate(async(i)=>{ const x=(await window.Store.allStates()).find(s=>s.recordId===i); return {won:x.dealWon||'',past:x.dealPast||[]}; },id);
 const ev=()=>pg.evaluate(()=>window.__ev.splice(0));
 const open=async(n)=>{ await pg.evaluate(()=>document.querySelectorAll('.drawer:not([hidden]) .drawer-close').forEach(b=>b.click())); await pg.waitForTimeout(250); await pg.locator(`#cards .card:has-text("${n}") .card-name`).click(); await pg.waitForSelector('#drawerBody .logform'); await pg.waitForTimeout(300); };
 const write=async(n,t)=>{ await open(n); await pg.locator('#drawerBody .logform textarea').first().fill(t); await pg.locator('#drawerBody button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800); };
 const card=pg.locator('#readCard'); const row=pg.locator('#readCard .read-deal');
 const shot=async(n)=>{ if(SHOT){ await pg.waitForTimeout(3500); await pg.screenshot({path:`${SHOT}/${n}.png`}); } };

 // 1. 寫到撥款了：問，沒按之前不填
 await write('晴川','已撥款200萬、20%保證金');
 chk(await row.count()===1 && /這家成交了嗎/.test(await row.innerText()) && /「已撥款200萬」/.test(await row.innerText()),'存完問「這家成交了嗎？」附原話');
 chk((await st('1')).won==='' && !(await ev()).length,'沒按之前成交日是空的、不發事件');
 await shot('1-ask');
 await pg.waitForTimeout(500); await row.locator('.read-deal-yes').click(); await pg.waitForTimeout(500);
 chk((await st('1')).won===TODAY,'按了才填今天');
 let e=await ev(); chk(e.length===1 && e[0][0]==='deal-won' && e[0][1].date===TODAY && e[0][1].amountText==='200萬' && e[0][1].amountK===2000 && /晴川/.test(e[0][1].company),`發一次 deal-won：${JSON.stringify(e)}`);
 await shot('2-done');
 await row.locator('.read-date').fill('2026-10-02'); await pg.waitForTimeout(400);
 e=await ev(); chk((await st('1')).won==='2026-10-02' && e.length===1 && e[0][1].fix===true,'改日期 → 照改，事件標 fix');
 await row.locator('.read-no').click(); await pg.waitForTimeout(400);
 e=await ev(); chk((await st('1')).won==='' && e[0][0]==='deal-undone' && /已復原/.test(await row.innerText()),'復原 → 清空');

 // 2. 不是 → 不填、卡收掉；不該問的不問
 await write('海風','今天撥款了'); await row.locator('.read-no').click(); await pg.waitForTimeout(300);
 chk((await st('2')).won==='' && !(await card.isVisible()),'按「不是」→ 不填、收掉');
 await write('海風','和潤剛撥款，等撥款後再談'); chk(await row.count()===0,'跟別家撥款、等撥款不問');

 // 3. 上一筆是很久以前：問又成交了嗎，留著上一筆；復原退回
 await write('山嵐','成交了'); chk(/又成交了嗎/.test(await row.innerText()) && /2026\/05\/31/.test(await row.innerText()),'成交過的問「又成交了嗎」');
 await row.locator('.read-deal-yes').click(); await pg.waitForTimeout(400);
 let s=await st('3'); chk(s.won===TODAY && s.past.join()==='2026-05-31',`上一筆留著：${JSON.stringify(s)}`);
 const by=await pg.evaluate(()=>window.buildSummary().deals.byMonth); chk(by['2026-05']===1 && by['2026-10']===1,`覆盤兩筆都算得到：${JSON.stringify(by)}`);
 await row.locator('.read-no').click(); await pg.waitForTimeout(400);
 s=await st('3'); chk(s.won==='2026-05-31' && !s.past.length,'復原 → 退回上一筆');
 // 4. 剛記過成交日的同一筆不再問
 await write('月河','已撥款'); chk(await row.count()===0,'60 天內記過成交的不再問');

 // 5. 按鈕
 await ev(); await open('海風'); await shot('3-button');
 await pg.locator('.deal-btn').click(); await pg.waitForTimeout(500);
 chk((await st('2')).won===TODAY && (await ev()).length===1 && /今天成交/.test(await pg.locator('.deal-btn').innerText()),'🎉 成交 → 填今天、按鈕變色');
 chk(await pg.locator('.deal-won').inputValue()===TODAY,'往來情形那一格跟著換');
 await shot('4-button-done');
 await row.locator('.read-no').click(); await pg.waitForTimeout(400);
 chk((await st('2')).won==='' && await pg.locator('.deal-btn').innerText()==='🎉 成交','復原 → 按鈕也還原');
 await open('山嵐'); await pg.locator('.deal-btn').click(); await pg.waitForSelector('.ask-box'); await shot('5-again');
 await pg.locator('.ask-box button:has-text("取消")').click(); await pg.waitForTimeout(300);
 chk((await st('3')).won==='2026-05-31','成交過的先問，取消不動');
 // 6. 往來情形那一格：清掉照舊可以；填晚很多的先問
 await pg.locator('.dealing-fold').evaluate(d=>{d.open=true;});
 await pg.locator('.deal-won').fill('2026-10-01'); await pg.waitForSelector('.ask-box');
 await pg.locator('.ask-box button:has-text("又成交一筆")').click(); await pg.waitForTimeout(400);
 s=await st('3'); chk(s.won==='2026-10-01' && s.past.join()==='2026-05-31','那一格填又一筆 → 上一筆留著');
 chk(/之前成交：5\/31/.test(await pg.locator('.deal-past').innerText()),'旁邊寫之前成交');
 chk(!errs.length,`沒有錯誤 ${errs.join(' | ')}`);
 await br.close(); srv.close(); console.log(bad?`${bad} 項沒過`:'全部通過'); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

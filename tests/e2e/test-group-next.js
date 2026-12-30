// 關係企業的下次聯絡日整組一起動（版本 756；使用者 2026/12/30「下次聯絡日沒一起動」）：
//   - 甲固定今天、在乙記了今天的通話並固定下週 → 整組都跟到下週，甲不再掛在今天要打
//   - 只改其中一家的日期（沒記通話）→ 其他家一起改；之後在別家再改，又跟著換
//   - 自己固定的日期不會被別家系統排的日期蓋掉；約了拜訪還沒去的留自己的；禁止推廣的不跟
//   - 存起來的資料不動
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9961);
const TODAY='2026-12-01';
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:'',display:'02-2222-3333'}],owner:'王小明',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'',addedDate:'2026-06-01',importedAt:1});
const SHOT=process.env.SHOT||'';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:Number(process.env.SHOT_W)||1300,height:Number(process.env.SHOT_H)||1000},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T14:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D;
   try{for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt','hide-dealing','rate-filter-default'])localStorage.setItem(k,'0');}catch(e){} }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9961/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const G={a:'gA',b:'gA',c:'gA',d:'gD',e:'gD',f:'gF',g:'gF',h:'gH',i:'gH'};
 const at=(d)=>new Date(`${d}T10:00:00`).getTime();
 const S={
   a:{lastDate:'2026-11-30',nextDate:TODAY,pinDate:true,t:at('2026-11-30')},          // 昨天在甲定了今天
   b:{lastDate:TODAY,nextDate:'2026-12-08',pinDate:true,t:at(TODAY)},                  // 今天去過，在乙定下週
   c:{},                                                                               // 沒記過的
   d:{lastDate:'2026-10-29',nextDate:'2027-01-04',pinDate:true,t:at('2026-10-29')},    // 自己固定的
   e:{lastDate:'2026-11-20',nextDate:'2027-02-11',t:at('2026-11-20')},                 // 之後別家通話，日期是系統排的
   f:{lastDate:'2026-11-20',nextDate:'2026-12-03',t:at('2026-11-20')},                 // 約了 12/3 拜訪
   g:{lastDate:'2026-11-25',nextDate:'2026-12-20',pinDate:true,t:at('2026-11-25')},
   h:{lastDate:'2026-11-25',nextDate:'2026-12-10',pinDate:true,t:at('2026-11-25')},
   i:{lastDate:'2026-11-26',outcome:'blocked',nextDate:'2026-12-02',t:at('2026-11-26')},
 };
 await pg.evaluate(async({recs,S,G})=>{
   await window.Store.saveRecords(recs);
   for (const r of recs) { const {t,...s}=S[r.id]; const ids=recs.filter(x=>G[x.id]===G[r.id]).map(x=>x.id);
     await window.Store.setState({recordId:r.id,outcome:'contacted',...s,updatedAt:t||1,fieldAt:t?{nextDate:t,pinDate:t}:{},group:G[r.id],groupIds:ids,groupAt:1}); }
   await window.Store.addLog({recordId:'f',date:'2026-11-20',text:'約好下午過去',outcome:'contacted',meeting:true,meetingDate:'2026-12-03',meetingArrive:'14:00'});
 },{S,G,recs:[mk('a','甲一工程有限公司'),mk('b','甲二工程有限公司'),mk('c','甲三工程有限公司'),mk('d','丁一有限公司'),mk('e','丁二有限公司'),mk('f','己一約拜訪有限公司'),mk('g','己二有限公司'),mk('h','辛一有限公司'),mk('i','辛二禁推有限公司')]});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 const nd=()=>pg.evaluate(()=>Object.fromEntries(window.customerViews().map(v=>[v.id,v.nextDate])));
 const raw=()=>pg.evaluate(async()=>Object.fromEntries((await window.Store.allStates()).map(s=>[s.recordId,s.nextDate||null])));
 let n=await nd();
 chk(n.a==='2026-12-08'&&n.b==='2026-12-08'&&n.c==='2026-12-08', `甲那組都跟到下週：${JSON.stringify(n)}`);
 chk(!/甲一|甲二|甲三/.test((await pg.locator('#remindBar').textContent())||''), '甲一不再掛在今天要打');
 chk(n.d==='2027-01-04'&&n.e==='2027-01-04', '丁：自己固定的不被系統排的蓋掉，整組照固定的');
 chk(n.f==='2026-12-03'&&n.g==='2026-12-20', '己一約了拜訪還沒去，留自己的日期');
 chk(n.i==='2026-12-02'&&n.h==='2026-12-10', '禁止推廣的不跟組');
 chk((await raw()).a===TODAY, '存起來的資料沒改');
 if (SHOT) { await pg.evaluate(()=>[...document.querySelectorAll('#cards .card')].find(c=>/甲一/.test(c.textContent)).scrollIntoView({block:'center'})); await pg.waitForTimeout(700); await pg.screenshot({path:`${SHOT}.png`}); }

 // 在甲三的詳細頁記一通、選新的日期 → 整組跟著換；再到甲一改，又跟著換
 const logOn=async(id,date)=>{ await pg.evaluate((i)=>{ window.__now+=60000; window.openCustomer(i); },id); await pg.waitForSelector('#drawerBody .logform textarea'); await pg.fill('#drawerBody .logform textarea','再約時間');
   const di='#drawerBody .logform input[type="date"]'; await pg.fill(di,date); await pg.dispatchEvent(di,'change'); await pg.locator(di).blur(); await pg.waitForTimeout(200); await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(1000); };
 await logOn('c','2026-12-15'); n=await nd();
 chk(['a','b','c'].every(k=>n[k]==='2026-12-15'), `在甲三改 12/15，三家一起：${JSON.stringify(n)}`);
 await logOn('a','2026-12-10'); n=await nd();
 chk(['a','b','c'].every(k=>n[k]==='2026-12-10'), `在甲一改成更早的 12/10，三家一起：${JSON.stringify(n)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});

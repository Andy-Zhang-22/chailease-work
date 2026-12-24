// 版本 630：拜訪場數不多算——取消沒再約、當天改期、隔天才補記改期，這三種不算（使用者 2026/12/24 同意）
// 只看他在系統上選的（約哪天、幾點到、下次聯絡日），不看內容寫什麼；真的去了又約下一次的照算兩場。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9974);
const TODAY='2026-12-24';   // 週四；這週＝12/21～12/27
const mk=(id,company,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],lastDate:null,nextDate:null,addedDate:null,importedAt:1},o||{});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},timezoneId:'Asia/Taipei'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00+08:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9974/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const names=['甲','乙','丙','丁','戊','己','庚','辛'];
 await pg.evaluate(async({recs})=>{
   await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0');
   const at=(d,hm)=>new Date(`${d}T${hm}:00+08:00`).getTime();
   const L=(o)=>window.Store.addLog(Object.assign({outcome:'contacted',who:'boss',text:''},o));
   // 甲：正常——12/18 約 12/21 14:00，那天沒記紀錄（過了就算去過）
   await L({recordId:'A',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-21',meetingArrive:'14:00',next:'2026-12-21'});
   // 乙：當天改期——約 12/21 14:00，當天 11:30 就改約 12/23（12/23 過了，算一場）
   await L({recordId:'B',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-21',meetingArrive:'14:00',next:'2026-12-21'});
   await L({recordId:'B',date:'2026-12-21',createdAt:at('2026-12-21','11:30'),meeting:true,meetingDate:'2026-12-23',meetingArrive:'10:00',next:'2026-12-23'});
   // 丙：真的去了又約下一次——約 12/21 11:00，當天 16:00 回來記、再約 12/22（兩場都算）
   await L({recordId:'C',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-21',meetingArrive:'11:00',next:'2026-12-21'});
   await L({recordId:'C',date:'2026-12-21',createdAt:at('2026-12-21','16:00'),meeting:true,meetingDate:'2026-12-22',meetingArrive:'15:00',next:'2026-12-22'});
   // 丁：沒填幾點到、當天又約別天——分不出來，照舊算去過（兩場）
   await L({recordId:'D',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-21',next:'2026-12-21'});
   await L({recordId:'D',date:'2026-12-21',createdAt:at('2026-12-21','09:00'),meeting:true,meetingDate:'2026-12-23',next:'2026-12-23'});
   // 戊：取消沒再約——約 12/22，12/21 打電話把下次聯絡日改到 1/15、沒再約
   await L({recordId:'E',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-22',meetingArrive:'14:00',next:'2026-12-22'});
   await L({recordId:'E',date:'2026-12-21',createdAt:at('2026-12-21','15:00'),next:'2027-01-15'});
   // 己：前一天打去確認，下次聯絡日沒動——照算
   await L({recordId:'F',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-22',meetingArrive:'14:00',next:'2026-12-22'});
   await L({recordId:'F',date:'2026-12-21',createdAt:at('2026-12-21','15:00'),next:'2026-12-22'});
   // 庚：隔天才補記改期——約 12/22，那天沒紀錄，12/23 第一則就是改約 12/29（下週，還沒到）
   await L({recordId:'G',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-22',meetingArrive:'14:00',next:'2026-12-22'});
   await L({recordId:'G',date:'2026-12-23',createdAt:at('2026-12-23','09:30'),meeting:true,meetingDate:'2026-12-29',meetingArrive:'14:00',next:'2026-12-29'});
   await window.Store.setState({recordId:'G',nextDate:'2026-12-29',updatedAt:Date.now()});
   // 辛：以前的紀錄（沒有記 next）——約 12/22，前一天有一通電話：分不出來，照舊算
   await L({recordId:'H',date:'2026-12-18',createdAt:at('2026-12-18','10:00'),meeting:true,meetingDate:'2026-12-22',meetingArrive:'14:00'});
   await L({recordId:'H',date:'2026-12-21',createdAt:at('2026-12-21','15:00')});
 },{recs:names.map((n,i)=>mk('ABCDEFGH'[i],`${n}範例有限公司`))});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 const got=await pg.evaluate(()=>{ const s=window.buildSummary(); const p=window.visitProgress(); return { week:p.week, weekDone:p.weekDone, month:p.month }; });
 // 甲 1、乙 1（12/23）、丙 2、丁 2、戊 0、己 1、庚 0（12/29 在下週）、辛 1 ＝ 這週 8 場；本月再加庚 12/29 那場＝9
 chk(got.week===8, `這週 ${got.week} 場（要 8：當天改期、取消沒再約、隔天補記改期的三場不算）`);
 chk(got.weekDone===8, `這週去過 ${got.weekDone} 場（要 8）`);
 chk(got.month===9, `本月 ${got.month} 場（要 9，含改到下週一還沒去的那場）`);
 const one=async(id)=>pg.evaluate(async(id)=>{ const all=await window.Store.allRecords(); for (const r of all) if (r.id!==id) await window.Store.deleteRecordsById([r.id]); await window.reloadRecords(); const p=window.visitProgress(); return [p.week,p.month]; },id);
 // 逐家對（每次只留一家；deleteRecordsById 不留紀錄以外的東西）
 const pg2=async(id,recs)=>{ await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); },recs); return one(id); };
 const all=names.map((n,i)=>mk('ABCDEFGH'[i],`${n}範例有限公司`));
 const want={A:[1,1],B:[1,1],C:[2,2],D:[2,2],E:[0,0],F:[1,1],G:[0,1],H:[1,1]};
 const label={A:'正常約了過了那天',B:'當天在約的時間前改期',C:'去了又約下一次',D:'沒填幾點到、當天又約別天',E:'取消沒再約',F:'前一天確認、日期沒動',G:'隔天才補記改期',H:'以前的紀錄（沒記下次聯絡日）'};
 for (const id of Object.keys(want)) { const r=await pg2(id,all); chk(r[0]===want[id][0]&&r[1]===want[id][1], `${label[id]}：這週 ${r[0]}、本月 ${r[1]}（要 ${want[id][0]}、${want[id][1]}）`); }

 // 存紀錄時有記下「存完下次聯絡日是哪天」
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); await window.reloadRecords(); window.switchTab&&window.switchTab('all'); },all);
 await pg.waitForTimeout(500);
 await pg.evaluate(()=>window.openCustomer('A')); await pg.waitForSelector('#drawerBody .logform textarea');
 await pg.fill('#drawerBody .logform textarea','談過了');
 await pg.evaluate(()=>{ const s=document.querySelector('#drawerBody .logform select'); s.value='contacted'; s.dispatchEvent(new Event('change')); const d=document.querySelector('#drawerBody .logform input[type="date"]'); d.value='2027-01-12'; d.dispatchEvent(new Event('input')); d.dispatchEvent(new Event('change')); });
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(900);
 const nx=await pg.evaluate(async()=>{ const l=(await window.Store.allLogs()).filter(x=>x.recordId==='A').sort((a,b)=>b.createdAt-a.createdAt)[0]; return l.next; });
 chk(nx==='2027-01-12', `新存的紀錄記了存完的下次聯絡日（${nx}）`);
 chk(!errs.length, `沒有頁面錯誤${errs.length?'：'+errs[0]:''}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });

// 趁熱回撥／例行回訪（版本 494；使用者 2026/12/06 看了主力名單分析選「只改主力名單排序」）：
// 14 天內談過的排最前；45 天以上沒進展的例行回訪一天最多 5 家，多的往後挪；有機會、約到過的不算例行回訪
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9705);
const TODAY='2026-10-05';   // 週一
// r01～r08 例行回訪（7/01 之後沒聯絡）；r09 有機會、r10 以前約到過（都是 7/01）；w1 上週剛談過（趁熱回撥）
const mk=(id,last)=>({id,source:'A.csv',company:`${id}測試有限公司`,aliases:[],taxId:'',grade:'',founded:'2012',capital:'1,500',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:TODAY,lastDate:last,addedDate:'2026-06-01'});
const ids=['r01','r02','r03','r04','r05','r06','r07','r08','r09','r10'];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9705/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const recs=ids.map((id)=>mk(id,'2026-07-01')).concat([mk('w1','2026-09-28')]);
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('main-cap','15'); localStorage.setItem('main-cap-rev','550');
   const now=Date.now();
   for (const r of recs) await window.Store.setState({recordId:r.id,outcome:'contacted',lastDate:r.lastDate,nextDate:'2026-10-05',chance:r.id==='r09'?'yes':'',updatedAt:now});
   await window.Store.addLog({recordId:'r10',date:'2026-07-01',text:'約好過去看看',outcome:'contacted',meeting:true,meetingDate:'2026-07-03',createdAt:now-9e9});
   await window.Store.addLog({recordId:'w1',date:'2026-09-28',text:'說下週再聊',outcome:'contacted',createdAt:now-6e8}); }, recs);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(2000);
 const kinds=await pg.evaluate((all)=>Object.fromEntries(all.map(id=>[id,(window.warmRecall(id)?'熱':'')+(window.routineRecall(id)?'例行':'')])),ids.concat(['w1']));
 chk(['r01','r02','r03','r04','r05','r06','r07','r08'].every(id=>kinds[id]==='例行'), `45 天以上沒進展的算例行回訪：${JSON.stringify(kinds)}`);
 chk(kinds.r09==='' && kinds.r10==='', '標了有機會、約到過拜訪的不算例行回訪');
 chk(kinds.w1==='熱', '14 天內談過的算趁熱回撥');
 const day=await pg.evaluate(()=>{ const v=window.customerViews(); const on=(d)=>v.filter(x=>x.nextDate===d).map(x=>x.id).sort(); return { today:on('2026-10-05'), next:on('2026-10-06') }; });
 const routineToday=day.today.filter(id=>/^r0[1-8]$/.test(id));
 chk(routineToday.length===5 && day.next.length===3, `例行回訪今天只留 5 家、3 家挪到明天（主力上限 15 沒超過也一樣）：${JSON.stringify(day)}`);
 chk(['r09','r10','w1'].every(id=>day.today.includes(id)), '有機會、約到過、趁熱回撥的留在今天');
 const bar=await pg.textContent('#remindBar');
 const pos=(id)=>bar.indexOf(`${id}測試`);
 chk(pos('w1')>=0 && routineToday.every(id=>pos(id)>pos('w1')) && routineToday.every(id=>pos(id)>pos('r09')), `提醒列：趁熱回撥最前、例行回訪最後：w1@${pos('w1')} r09@${pos('r09')} ${routineToday.map(id=>id+'@'+pos(id)).join(' ')}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

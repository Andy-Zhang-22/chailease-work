// 版本 550：約訪率分析的三件事——第 4 通沒約到排三個月後、主力額度 25→10、自己加入的排前面、13～15 點提示
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9811);
const TODAY='2026-10-05';   // 週一
const mk=(id,company,taxId,source='A.csv')=>({id,source,company,aliases:[],taxId,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2990-1234',phones:[{digits:'0229901234',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'',addedDate:'2026-09-01'});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D;
   try { window.__quietHourNow=Number(localStorage.getItem('test-qh')||'9'); } catch (e) { window.__quietHourNow=9; } }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9811/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   // 晨光打過 3 次都沒約到；遠帆打過 3 次、其中一次約到過
   for (let i=1;i<=3;i++) await window.Store.addLog({recordId:'1',date:`2026-09-2${i}`,text:'聊過，再看看',outcome:'contacted',createdAt:1000+i});
   await window.Store.addLog({recordId:'2',date:'2026-09-21',text:'聊過',outcome:'contacted',createdAt:2001});
   await window.Store.addLog({recordId:'2',date:'2026-09-22',text:'約到',outcome:'contacted',createdAt:2002,meeting:true,meetingDate:'2026-09-24'});
   await window.Store.addLog({recordId:'2',date:'2026-09-23',text:'拜訪完',outcome:'contacted',createdAt:2003}); },
   [mk('1','晨光貿易有限公司','70000001'), mk('2','遠帆國際開發有限公司','70000002'), mk('3','青禾工程有限公司','70000003','政府標案得標-2026-10-05-1家.csv'), mk('4','藍岸實業有限公司','70000004')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);

 const logCall=async(name,text)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2');
   await pg.waitForTimeout(300); const form=pg.locator('#drawerBody .logform').first();
   await form.locator('select').first().selectOption('contacted'); await form.locator('textarea').fill(text); await form.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(600);
   const t=await pg.textContent('#toast'); await pg.evaluate(()=>{ const c=document.querySelector('#drawer .drawer-close'); if(c) c.click(); }); await pg.waitForTimeout(200); return t; };
 const next=(name)=>pg.evaluate((n)=>window.customerViews().find(v=>v.company===n).nextDate,name);

 // 第 4 通沒約到、沒自己填日期 → 三個月後（2027/1/5 是週二）
 let t=await logCall('晨光','老闆說再看看');
 let d=await next('晨光貿易有限公司');
 chk(d==='2027-01-05', `第 4 通沒約到排到三個月後：${d}`);
 chk(/打了 4 次還沒約到，下次排到三個月後/.test(t), `提示有講：${t}`);
 // 約到過的不動
 await logCall('遠帆','回訪聊近況');
 d=await next('遠帆國際開發有限公司');
 chk(d!=='2027-01-05', `約到過的第 4 通不排三個月後：${d}`);

 // 自己加入的判斷
 const sa=await pg.evaluate(()=>[window.selfAdded('3'), window.selfAdded('4')]);
 chk(sa[0]===true && sa[1]===false, `「-1家」來源算自己加入：${JSON.stringify(sa)}`);
 // 主力額度 1 家時，自己加入的留在今天、其他主力往後（晨光、遠帆先排到以後，只留青禾、藍岸兩家今天到期）
 await pg.evaluate(async()=>{ for (const id of ['1','2']) await window.Store.setState({recordId:id,outcome:'contacted',nextDate:'2027-02-01',lastDate:'2026-10-05',updatedAt:Date.now()}); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const plan=await pg.evaluate(()=>window.planDailyCap(1,0));
 const moved=plan.moves.map(m=>m.id);
 chk(!moved.includes('3') && moved.includes('4'), `額度不夠時自己加入的先留：${JSON.stringify(plan.moves)}`);

 // 主力額度：舊設定總上限 40、新名單 15（＝主力 25）→ 改成 10；只改一次
 let cap=await pg.evaluate(async()=>{ localStorage.removeItem('main-cap'); localStorage.removeItem('main-cap-rev'); localStorage.setItem('daily-cap','40'); localStorage.setItem('new-quota','15');
   await window.mainCapRev550(); return [localStorage.getItem('main-cap'), localStorage.getItem('main-cap-rev')]; });
 chk(cap[0]==='10' && cap[1]==='550', `主力 25 改 10：${JSON.stringify(cap)}`);
 cap=await pg.evaluate(async()=>{ localStorage.setItem('main-cap','20'); await window.mainCapRev550(); return localStorage.getItem('main-cap'); });
 chk(cap==='20', `改過一次之後使用者自己改的不再動：${cap}`);
 cap=await pg.evaluate(async()=>{ localStorage.removeItem('main-cap-rev'); localStorage.setItem('main-cap','8'); await window.mainCapRev550(); return localStorage.getItem('main-cap'); });
 chk(cap==='8', `本來就 10 家以下的不動：${cap}`);

 // 13～15 點提示
 chk(!(await pg.$('#remindBar .remind-quiet')), '9 點沒有提示');
 await pg.evaluate(()=>localStorage.setItem('test-qh','13')); await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const q=await pg.$('#remindBar .remind-quiet');
 chk(!!q && /先查本餘、整理名單，15 點再打/.test(await q.textContent()), '13 點有提示');

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

// 自己選的下次聯絡日自動固定（版本 615）：日期欄自己選的、內容裡寫的日期存檔就是 📌 固定，照上限重排不動；
// 系統帶的（沒成原因自動帶幾個月後）不固定；固定的日期落在假日或過了沒打，重排時換到上班日（照舊固定）
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9971);
const TODAY='2026-10-05';   // 週一
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:`2000000${id}`,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'王',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'2026-09-01',addedDate:'2026-09-01'});
const RECS=[mk('1','晴川精密有限公司'),mk('2','海風貿易有限公司'),mk('3','山嵐工程有限公司'),mk('4','過期固定有限公司'),mk('5','假日固定有限公司'),mk('6','普通排程有限公司')];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1200,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9971/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('main-cap','1'); localStorage.setItem('main-cap-rev','550');
   const st=(o)=>window.Store.setState({updatedAt:Date.now(),outcome:'contacted',lastDate:'2026-09-01',...o});
   await st({recordId:'4',nextDate:'2026-10-02',pinDate:true});   // 上週五固定、沒打
   await st({recordId:'5',nextDate:'2026-10-10',pinDate:true});   // 固定在週六（國慶）
   await st({recordId:'6',nextDate:'2026-10-14'}); },RECS);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600); await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 const stateOf=(id)=>pg.evaluate(async(i)=>{ const x=(await window.Store.allStates()).find(s=>s.recordId===i); return {next:x.nextDate,pin:!!x.pinDate}; },id);
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300); return pg.locator('#drawerBody .logform').first(); };
 const close=async()=>{ await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300); };

 // 1. 日期欄自己選 10/14、沒去勾固定 → 自動勾、存成固定
 let f=await open('晴川');
 chk(!(await f.locator('.pin-check').isChecked()), '還沒選日期時沒勾固定');
 await f.locator('textarea').fill('老闆下週三在'); await f.locator('input[type=date]').fill('2026-10-14'); await f.locator('input[type=date]').dispatchEvent('change');
 chk(await f.locator('.pin-check').isChecked(), '自己選了日期就自動勾 📌 固定這天');
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(700); await close();
 let s=await stateOf('1');
 chk(s.next==='2026-10-14' && s.pin, `存成固定：${JSON.stringify(s)}`);

 // 2. 日期欄空著、內容寫「約10/20再拜訪」→ 帶進 10/20，也固定
 f=await open('海風');
 await f.locator('textarea').fill('約10/20再拜訪'); await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(700); await close();
 s=await stateOf('2');
 chk(s.next==='2026-10-20' && s.pin, `內容裡寫的日期也固定：${JSON.stringify(s)}`);

 // 3. 沒成的原因自動帶幾個月後：系統帶的，不勾固定
 f=await open('山嵐');
 await f.locator('textarea').fill('時機未到'); await f.locator('.long-sel').selectOption('timing'); await pg.waitForTimeout(200);
 const autoDate=await f.locator('input[type=date]').inputValue();
 chk(!!autoDate && !(await f.locator('.pin-check').isChecked()), `沒成原因自動帶的日期 ${autoDate} 不勾固定`);
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(700); await close();
 s=await stateOf('3');
 chk(s.next===autoDate && !s.pin, `存起來不固定：${JSON.stringify(s)}`);

 // 4. 自己取消勾選就照他的
 f=await open('晴川');
 await f.locator('.pin-check').uncheck(); await f.locator('textarea').fill('再看看'); await f.locator('input[type=date]').fill('2026-10-15'); await f.locator('input[type=date]').dispatchEvent('change');
 chk(!(await f.locator('.pin-check').isChecked()), '先取消固定，再選日期不會又被勾回去');
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(700); await close();
 s=await stateOf('1');
 chk(s.next==='2026-10-15' && !s.pin, `取消的就不固定：${JSON.stringify(s)}`);

 // 5. 照上限重排：固定但已經過了的 → 換到今天、照舊固定；固定在假日的 → 換到下一個上班日；其他固定的不動
 const wk=await pg.evaluate(()=>window.Holidays.nextWorkday('2026-10-10').iso);
 const plan=await pg.evaluate(()=>window.planDailyCap(1,0).moves.map(m=>[m.id,m.from,m.to]));
 chk(plan.some(m=>m[0]==='4' && m[2]==='2026-10-05') && plan.some(m=>m[0]==='5' && m[2]===wk) && !plan.some(m=>m[0]==='2'), `重排：${JSON.stringify(plan)}`);
 await pg.evaluate(()=>{ localStorage.removeItem('auto-rebalance'); localStorage.removeItem('auto-rebalance-on'); });
 await pg.evaluate(()=>window.autoRebalance()); await pg.waitForTimeout(500);
 const s4=await stateOf('4'), s5=await stateOf('5'), s2=await stateOf('2');
 chk(s4.next==='2026-10-05' && s4.pin, `過了沒打的固定日期換到今天、照舊固定：${JSON.stringify(s4)}`);
 chk(s5.next===wk && s5.pin, `固定在假日的換到 ${wk}：${JSON.stringify(s5)}`);
 chk(s2.next==='2026-10-20' && s2.pin, `自己定的 10/20 沒被動：${JSON.stringify(s2)}`);
 const today=await pg.evaluate(()=>window.todayOrder().map(x=>x.id));
 chk(today.includes('4'), `過了沒打的固定那家出現在今天要打：${JSON.stringify(today)}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

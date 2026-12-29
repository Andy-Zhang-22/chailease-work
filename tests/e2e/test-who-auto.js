// 打字時照文字選好「誰接的」（版本 735）：自己點過的優先、讀不出來留空、後續效果跟自己按一樣；假名
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9489);
const TODAY='2026-10-05';   // 週一
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:`2000000${id}`,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'王',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'2026-09-01',addedDate:'2026-09-01'});
const RECS=[mk('1','晴川精密有限公司'),mk('2','海風貿易有限公司'),mk('3','山嵐工程有限公司'),mk('4','讀錯還原有限公司'),mk('5','以前紀錄有限公司'),mk('6','以前固定有限公司'),mk('7','今天到期有限公司'),mk('8','之後談過有限公司'),mk('9','即時帶入有限公司'),mk('10','即時固定有限公司')];
const FIT={v:1,ratio:0.1,heads:{ok:'可以做',cond:'有條件',no:'不能做'},rules:[],read:{slots:[{key:'ask',cap:'要',kind:'amount',re:'想借|要借'}]}};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1200,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9489/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({r,fit,today})=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('main-cap-rev','550');
   localStorage.setItem('fit-rules',JSON.stringify(fit));
   const st=(o)=>window.Store.setState({updatedAt:Date.now(),outcome:'contacted',lastDate:'2026-09-01',...o});
   await st({recordId:'2',nextDate:'2026-10-20',pinDate:true});   // 自己固定的
   await st({recordId:'5',nextDate:'2026-10-07',lastDate:'2026-09-20'});   // 系統排的
   await st({recordId:'6',nextDate:'2026-10-21',pinDate:true,lastDate:'2026-09-20'});
   await st({recordId:'7',nextDate:today,pinDate:true,lastDate:'2026-09-10',timeHint:{due:today,say:'10月初再打看看',from:'2026-09-10',kind:'contact',prev:{next:'2026-09-17',pin:false}}});
   await st({recordId:'8',nextDate:'2026-10-08',lastDate:'2026-09-28'});
   await st({recordId:'9',nextDate:'2026-11-10'});   // 系統排的
   await st({recordId:'10',nextDate:'2026-10-22',pinDate:true});   // 自己固定的
   const lg=(recordId,date,text,n)=>window.Store.addLog({recordId,date,text,outcome:'contacted',createdAt:Date.parse(date+'T10:00:00')+n});
   await lg('5','2026-09-20','老闆說2月在聯絡吧',1);
   await lg('6','2026-09-20','明年再聯絡',2);
   await lg('8','2026-09-15','過半年再連絡',3);
   await lg('8','2026-09-28','老闆說可以約時間',4);   // 之後又談過：舊的時間點不算
 },{r:RECS,fit:FIT,today:TODAY});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600); await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 const stateOf=(id)=>pg.evaluate(async(i)=>{ const x=(await window.Store.allStates()).find(s=>s.recordId===i); return {next:x.nextDate||'',pin:!!x.pinDate,hint:x.timeHint||null,skip:x.readSkip||null}; },id);
 const wd=(iso)=>pg.evaluate((d)=>window.Holidays.nextWorkday(d).iso,iso);
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300); return pg.locator('#drawerBody .logform').first(); };
 const close=async()=>{ await pg.evaluate(()=>{ document.querySelectorAll('.drawer:not([hidden]) .drawer-close').forEach((b)=>b.click()); }); await pg.waitForTimeout(300); };

 const on=(f)=>f.locator('.who-ask .btn.is-on').allInnerTexts().then((a)=>a.join(','));
 let f=await open('晴川'); let ta=f.locator('textarea'); const oc=f.locator('.log-main select').first(); const oc0=await oc.inputValue(); const note=()=>f.locator('.live-who');
 await ta.fill('跟老闆娘聯絡，說不需要'); await pg.waitForTimeout(150);
 chk(await on(f)==='老闆／決策者' && /跟老闆娘聯絡/.test(await note().innerText()), `老闆娘 → 老闆／決策者，寫照哪句：${await note().innerText()}`);
 await ta.fill('總機說老闆不在'); await pg.waitForTimeout(150);
 chk(await on(f)==='總機／其他人' && await f.locator('.boss-ask').isVisible(), '改成總機說 → 跟著改，老闆幾點會在也出來');
 await ta.fill('手機不接'); await pg.waitForTimeout(150);
 chk(await on(f)==='沒接' && await oc.inputValue()==='noanswer', '手機不接 → 沒接、狀態未接通');
 await ta.fill('改天再說'); await pg.waitForTimeout(150);
 chk(await on(f)==='' && await oc.inputValue()===oc0 && !(await note().isVisible()), '讀不出來 → 留空、狀態還原');
 await f.locator('.who-ask button:has-text("財務")').click(); await ta.fill('老闆有接手機，說不需要'); await pg.waitForTimeout(150);
 chk(await on(f)==='財務／會計' && !(await note().isVisible()), '自己點過的不動');
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 const logOf=(id)=>pg.evaluate(async(i)=>(await window.Store.allLogs()).filter((l)=>l.recordId===i).pop(),id);
 let l=await logOf('1'); chk(l.who==='fin' && !l.whoAuto, `存的是自己點的：${l.who}`);
 await close();
 f=await open('山嵐'); ta=f.locator('textarea'); await ta.fill('老闆有接手機，說不需要'); await close();
 f=await open('山嵐'); chk(await on(f)==='老闆／決策者', '關掉再開，草稿照舊');
 await f.locator('textarea').fill('總機說老闆不在'); await pg.waitForTimeout(150);
 chk(await on(f)==='總機／其他人', '草稿帶回來的自動選擇還會跟著文字改');
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(800);
 l=await logOf('3'); chk(l.who==='desk' && l.whoAuto===true, `存了記得是文字選的：${JSON.stringify([l.who,l.whoAuto])}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

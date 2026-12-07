// 刪除時自己寫原因（版本 505，使用者 2026/12/07「刪除的這欄多一個讓我自己填刪除原因」）：
// 三個原因按鈕底下多一格可以打字，沒寫按不下去；寫了按「照這個原因刪掉」或 Enter 就刪，
// 原文記在墓碑（reason 'own'＋note），已排除的公司標出原文、摘要檔 deletes 看得到，不算「不是目標」。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9771);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000}});
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9771/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const add=async(kv)=>{ await pg.evaluate(()=>document.querySelector('.way[data-act="new-customer"]').click()); await pg.waitForSelector('#kvPaste');
   await pg.fill('#kvPaste',kv); await pg.waitForTimeout(150); await pg.click('#editorBody button:has-text("新增")'); await pg.waitForTimeout(700);
   await pg.evaluate(()=>document.querySelectorAll('.drawer-close').forEach(b=>{ if(b.offsetParent) b.click(); })); await pg.waitForTimeout(200); };
 const closeAll=()=>pg.evaluate(()=>document.querySelectorAll('.drawer-close').forEach(b=>{ if(b.offsetParent) b.click(); }));
 await add('公司名稱：甲範例精密有限公司\n統一編號：11111111\n電話：02-0000-1234\n地址：新北市新莊區中正路1號');
 await add('公司名稱：乙範例實業有限公司\n統一編號：12345678\n電話：02-0000-5678\n地址：新北市五股區五工路2號');
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2');
   await pg.click('#drawerBody button:has-text("刪除這筆")'); await pg.waitForSelector('.ask-overlay'); };

 await open('甲範例');
 const opts=await pg.$$eval('.ask-overlay .ask-list .btn',bs=>bs.map(b=>b.textContent));
 chk(opts.length===3 && /不是目標/.test(opts[0]) && /總機不轉接/.test(opts[2]), `原本三個原因還在：${opts.join('｜')}`);
 chk(await pg.isVisible('.ask-overlay .ask-own-input'), '底下多一格可以自己寫原因');
 chk(await pg.isDisabled('.ask-overlay .ask-own-go'), '還沒寫的時候按不下去');
 await pg.fill('.ask-overlay .ask-own-input','   '); chk(await pg.isDisabled('.ask-overlay .ask-own-go'), '只打空白也按不下去');
 await pg.fill('.ask-overlay .ask-own-input','老闆說今年不缺錢');
 chk(!(await pg.isDisabled('.ask-overlay .ask-own-go')), '寫了就按得下去');
 await pg.click('.ask-overlay .ask-own-go'); await pg.waitForTimeout(900); await closeAll(); await pg.waitForTimeout(200);

 await open('乙範例');
 await pg.fill('.ask-overlay .ask-own-input','工廠已經搬去越南'); await pg.press('.ask-overlay .ask-own-input','Enter'); await pg.waitForTimeout(900); await closeAll(); await pg.waitForTimeout(200);

 const tombs=await pg.evaluate(async()=>(await window.Store.getTombstones()).companies);
 const t1=tombs['tax:11111111'], t2=tombs['tax:12345678'];
 chk(t1 && t1.reason==='own' && t1.note==='老闆說今年不缺錢', `墓碑記自己寫的原因：${t1&&t1.reason}｜${t1&&t1.note}`);
 chk(t2 && t2.reason==='own' && t2.note==='工廠已經搬去越南', 'Enter 也能刪');
 chk((await pg.evaluate(()=>window.customerViews().length))===0, '兩家都刪掉了');
 chk((await pg.evaluate(()=>window.notTargetIndustries().length))===0, '不算「不是目標」，不餵行業');

 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800); await closeAll();
 const sum=await pg.evaluate(()=>window.buildSummary().deletes);
 const mo=Object.values(sum.byMonth)[0]||{};
 chk(mo.own===2, `摘要檔每月各原因幾家：${JSON.stringify(sum.byMonth)}`);
 chk(sum.own.length===2 && sum.own.some(x=>x.note==='老闆說今年不缺錢') && sum.own.every(x=>/^\d{4}-\d\d-\d\d$/.test(x.date) && !('company' in x)), `摘要檔有原文、沒有公司名：${JSON.stringify(sum.own)}`);

 // 取消照舊什麼都不刪
 await add('公司名稱：丙範例工業有限公司\n統一編號：22778899\n電話：02-0000-9876\n地址：新北市泰山區明志路3號');
 await open('丙範例'); await pg.fill('.ask-overlay .ask-own-input','寫了但反悔'); await pg.click('.ask-overlay .ask-actions .btn:has-text("取消")'); await pg.waitForTimeout(400);
 chk((await pg.evaluate(()=>window.customerViews().length))===1, '寫了按取消不會刪');
 await closeAll();

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

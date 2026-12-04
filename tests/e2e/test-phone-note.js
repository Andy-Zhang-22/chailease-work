// 版本 472（使用者 12/04 附編輯資料的截圖：「這邊輸入分機人員後，詳細業不會顯示，請修正」）：
// 電話寫成「(02)…」這種區碼帶括號的格式時，在編輯資料那一列填的備註（找誰）存完要顯示在詳細頁、再打開編輯也還在。
// 以前讀回來時把區碼的括號當成備註、發現是數字就放棄，後面真正的備註就不見了。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9655);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000},serviceWorkers:'block'});
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9655/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(()=>document.querySelector('.way[data-act="new-customer"]').click()); await pg.waitForSelector('#kvPaste');
 await pg.fill('#kvPaste','公司名稱：甲範例科技有限公司\n電話：(02)0000-1234\n地址：新北市新莊區中正路1號'); await pg.waitForTimeout(150);
 await pg.click('#editorBody button:has-text("新增")'); await pg.waitForTimeout(600);
 await pg.evaluate(()=>document.querySelectorAll('.drawer-close').forEach(b=>{ if(b.offsetParent) b.click(); })); await pg.waitForTimeout(200);

 const openEdit=async()=>{ await pg.evaluate(()=>{ const b=[...document.querySelectorAll('#drawerBody button')].find(x=>x.textContent.trim()==='編輯資料'); b.click(); }); await pg.waitForSelector('.phone-row'); await pg.waitForTimeout(200); };
 const telText=async()=>(await pg.$$eval('#drawerBody a.tel',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()))).join(' ／ ');
 await pg.locator('#cards .card:has-text("甲範例") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 chk(/\(02\)0000-1234/.test(await telText()) && !/李小姐/.test(await telText()), `一開始詳細頁只有號碼：${await telText()}`);

 // 1. 編輯資料：在電話那一列填分機與備註（找誰），存檔
 await openEdit();
 const row=pg.locator('.phone-row').first();
 await row.locator('input.phone-ext').fill('501');
 await row.locator('input[placeholder^="備註"]').fill('李小姐');
 await pg.evaluate(()=>{ const b=[...document.querySelectorAll('button.btn-primary')].find(x=>x.textContent.trim()==='儲存'&&x.offsetParent); b.click(); });
 await pg.waitForTimeout(700);
 let t=await telText();
 chk(/\(02\)0000-1234 分機501 · 李小姐/.test(t), `存完詳細頁顯示分機與備註：${t}`);
 const dial=await pg.$eval('#drawerBody a.tel',a=>a.getAttribute('href'));
 chk(dial==='tel:0200001234,501', `撥號連結帶分機：${dial}`);

 // 2. 再打開編輯：分機與備註都還在（不會再存一次就不見）
 await openEdit();
 const vals=await pg.$eval('.phone-row',r=>[...r.querySelectorAll('input')].map(i=>i.value));
 chk(vals.join('|')==='(02)0000-1234|501|李小姐', `再打開編輯，三格都在：${vals.join('|')}`);

 // 3. 加第二支（同一個總機、另一個分機的人）：兩支各自的備註都顯示
 await pg.click('button:has-text("＋ 加一支電話")');
 const row2=pg.locator('.phone-row').nth(1);
 await row2.locator('input[type="tel"]').fill('(02)0000-1234');
 await row2.locator('input.phone-ext').fill('22');
 await row2.locator('input[placeholder^="備註"]').fill('財務 陳先生');
 await pg.evaluate(()=>{ const b=[...document.querySelectorAll('button.btn-primary')].find(x=>x.textContent.trim()==='儲存'&&x.offsetParent); b.click(); });
 await pg.waitForTimeout(700);
 t=await telText();
 chk(/分機501 · 李小姐/.test(t) && /分機22 · 財務 陳先生/.test(t), `兩支分機各自的備註都顯示：${t}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);

 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

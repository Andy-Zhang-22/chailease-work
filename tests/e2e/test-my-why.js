// 版本 764：自己從名單池一家一家加入時，問一句「為什麼挑這家」（使用者 2026/12/31「好」）。
// 單家加入才問、整批與每日新名單不問；不填按跳過不擋；打一句按 Enter 就記在那一家（myWhy，會同步）；最近打過的點一下就記；
// 詳細頁看得到、可以改；摘要檔有一列（不帶公司名）；開別家、關詳細頁就收掉；手機寬度不超出畫面。全部假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9764);
const HEAD='公司名稱,統編,分級,成立,資本額,電話,負責人,KEYMAN,產業別,下次聯絡日,最近聯絡日,訪談內容,地址,名單新增日期,國家';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000}});
 await ctx.route(/data\.gcis\.nat\.gov\.tw|x\.workers\.dev|company\.g0v\.ronny\.tw|openfun|googleapis\.com\/(?!css)/, (route)=>route.fulfill({status:404,body:''}));
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');}catch(e){}});
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9764/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const today=await pg.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const line=(name,tax)=>`${name},${tax},,,,02-2222-3333,,,,${today},,政府標案得標,新北市新莊區中正路1號,${today},`;
 // 跟各分頁的「加入」同一條路：組成 CSV → importLeadsFile → 單家就打開詳細頁
 const add=(rows,label)=>pg.evaluate(async({csv,n,label,today})=>{ const f=new File([csv], window.uniqueSourceName(`${label}-${today}-${n}家.csv`), {type:'text/csv'}); await window.importLeadsFile(f);
   if(n===1){ const v=window.customerViews().find(x=>x.source===f.name); if(v) window.openCustomer(v.id); } }, {csv:'\uFEFF'+HEAD+'\n'+rows.join('\n')+'\n', n:rows.length, label, today});
 const card=pg.locator('#whyCard');
 const whyOf=(name)=>pg.evaluate((n)=>{ const v=window.customerViews().find(x=>x.company===n); return v&&v.myWhy?v.myWhy:null; },name);

 // 一、單家加入：跳出那一格，不擋詳細頁
 await add([line('挑甲工業有限公司','12345678')],'政府標案得標'); await pg.waitForTimeout(400);
 chk(await card.isVisible() && /為什麼挑這家/.test(await card.innerText()) && /挑甲工業/.test(await card.innerText()), '單家加入後跳出「為什麼挑這家」，寫著是哪一家');
 chk(await pg.locator('#drawer').isVisible() && /挑甲工業/.test(await pg.locator('#drawerBody').innerText()), '詳細頁照樣打開（沒被擋住）');
 chk(await pg.evaluate(()=>document.activeElement&&document.activeElement.classList.contains('why-input')), '電腦上游標直接在那一格，可以馬上打字');
 chk(await card.locator('.why-recent').count()===0, '還沒打過任何一句時不列「最近打過」');
 await pg.keyboard.type('剛買廠房，查過沒本餘'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
 const a=await whyOf('挑甲工業有限公司');
 chk(a && a.text==='剛買廠房，查過沒本餘' && a.date===today && a.at>0, `打一句按 Enter 就記在那一家：${JSON.stringify(a)}`);
 chk(!(await card.isVisible()), '記完小卡收掉');
 chk(/我挑它：剛買廠房，查過沒本餘/.test(await pg.locator('#drawerBody .brief-mine').innerText()), '詳細頁看得到「我挑它：…」');

 // 二、跳過不填：不記、不擋；詳細頁留一個小入口可以補
 await add([line('挑乙貿易有限公司','23456789')],'出進口廠商'); await pg.waitForTimeout(400);
 chk(await card.isVisible() && /挑乙貿易/.test(await card.innerText()), '第二家也問');
 chk((await card.locator('.why-chip').allInnerTexts()).join('|')==='剛買廠房，查過沒本餘', '列出最近打過的那一句');
 await card.locator('.why-skip').click(); await pg.waitForTimeout(200);
 chk(!(await card.isVisible()) && (await whyOf('挑乙貿易有限公司'))===null, '按跳過：小卡收掉、什麼都不記');
 chk(await pg.locator('#drawerBody .brief-mine.is-ask .brief-mine-btn').count()===1, '沒填的（自己加的、兩週內）詳細頁留「＋ 為什麼挑這家」可以補');
 await pg.locator('#drawerBody .brief-mine-btn').click(); await pg.waitForTimeout(200);
 await card.locator('.why-chip').first().click(); await pg.waitForTimeout(400);
 chk(((await whyOf('挑乙貿易有限公司'))||{}).text==='剛買廠房，查過沒本餘', '從詳細頁補：點一下最近打過的那句就記，不用再打');

 // 三、改：詳細頁按「改」，帶出原本那句；清空存＝拿掉
 await pg.locator('#drawerBody .brief-mine-btn.is-edit').click(); await pg.waitForTimeout(200);
 chk(await card.locator('.why-input').inputValue()==='剛買廠房，查過沒本餘', '按「改」帶出原本那一句');
 await card.locator('.why-input').fill('同業介紹'); await card.locator('.why-save').click(); await pg.waitForTimeout(400);
 chk(((await whyOf('挑乙貿易有限公司'))||{}).text==='同業介紹' && /我挑它：同業介紹/.test(await pg.locator('#drawerBody .brief-mine').innerText()), '改完存起來、詳細頁跟著換');

 // 四、整批加入、每日新名單那條路（importQuiet）不問
 await pg.evaluate(()=>{ document.querySelector('#drawer [data-close]')?.click(); }); await pg.waitForTimeout(200);
 await add([line('整批一有限公司','34567890'),line('整批二有限公司','45678901')],'新公司清冊'); await pg.waitForTimeout(400);
 chk(!(await card.isVisible()), '一次加兩家以上不問');
 await pg.evaluate(async({csv,today})=>{ await window.importQuiet(new File([csv], `每日新名單-${today}.csv`, {type:'text/csv'})); }, {csv:'\uFEFF'+HEAD+'\n'+line('系統挑有限公司','56789012')+'\n', today}); await pg.waitForTimeout(400);
 chk(!(await card.isVisible()) && await pg.evaluate(()=>window.customerViews().some(v=>v.company==='系統挑有限公司')), '每日新名單挑進來的不問');
 await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.company==='系統挑有限公司'); window.openCustomer(v.id); }); await pg.waitForTimeout(300);
 chk(await pg.locator('#drawerBody .brief-mine').count()===0, '不是自己加的，詳細頁不放「＋ 為什麼挑這家」');

 // 五、沒理它：開別家、關詳細頁就收掉；Esc 也是跳過
 await add([line('挑丙科技有限公司','67890123')],'新設工廠'); await pg.waitForTimeout(400);
 chk(await card.isVisible(), '第三家也問');
 const recent=await card.locator('.why-chip').allInnerTexts();
 chk(recent.join('|')==='同業介紹|剛買廠房，查過沒本餘', `最近打過的不重複、新的在前：${recent.join('|')}`);
 await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.company==='挑甲工業有限公司'); window.openCustomer(v.id); }); await pg.waitForTimeout(300);
 chk(!(await card.isVisible()) && (await whyOf('挑丙科技有限公司'))===null, '沒填就開別家：小卡收掉、不記');
 await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.company==='挑丙科技有限公司'); window.askMyWhy(v.id); }); await pg.waitForTimeout(200);
 await card.locator('.why-input').focus(); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
 chk(!(await card.isVisible()), 'Esc＝跳過');

 // 六、摘要檔：一家一列，不帶公司名
 const sum=await pg.evaluate(()=>{ const s=window.buildSummary(); return { myWhy:s.myWhy, self:s.selfAddedByMonth }; });
 chk(sum.myWhy.length===2 && sum.myWhy.every(x=>x.date===today && typeof x.called==='boolean' && typeof x.meeting==='boolean') && sum.myWhy.map(x=>x.from).sort().join('|')==='出進口廠商|政府標案得標', `摘要檔有那兩句、從哪一頁加的：${JSON.stringify(sum.myWhy)}`);
 chk(!/挑甲|挑乙|12345678|23456789/.test(JSON.stringify(sum.myWhy)), '摘要檔那幾列不帶公司名與統編');
 const mo=sum.self[today.slice(0,7)]; chk(mo && mo.n===3 && mo.why===2, `自己加的 3 家裡 2 家有寫：${JSON.stringify(sum.self)}`);

 // 七、重新整理後還在（存進資料庫了）
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 chk(((await whyOf('挑甲工業有限公司'))||{}).text==='剛買廠房，查過沒本餘', '重新整理後那一句還在');

 // 八、手機寬度：不超出畫面、不自動跳鍵盤、按鈕夠大
 const m=await br.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,storageState:await ctx.storageState()});
 await m.route(/data\.gcis\.nat\.gov\.tw|x\.workers\.dev|company\.g0v\.ronny\.tw|openfun|googleapis\.com\/(?!css)/, (route)=>route.fulfill({status:404,body:''}));
 const mp=await m.newPage(); mp.on('pageerror',e=>errs.push(e.message));
 await mp.goto('http://localhost:9764/index.html'); await mp.waitForSelector('#dropzone'); await mp.click('#importer .drawer-close');
 await mp.evaluate(async({csv,today})=>{ const f=new File([csv], `政府標案得標-${today}-1家.csv`, {type:'text/csv'}); await window.importLeadsFile(f); const v=window.customerViews().find(x=>x.source===f.name); window.openCustomer(v.id); }, {csv:'\uFEFF'+HEAD+'\n'+line('手機挑名字很長很長很長的精密工業股份有限公司','78901234')+'\n', today}); await mp.waitForTimeout(500);
 const box=await mp.evaluate(()=>{ const c=document.querySelector('#whyCard'); const r=c.getBoundingClientRect(); const b=[...c.querySelectorAll('button,input')].map(x=>x.getBoundingClientRect().height);
   return { vis:!c.hidden, l:r.left, r:r.right, b:r.bottom, w:innerWidth, h:innerHeight, sw:document.documentElement.scrollWidth, minH:Math.min(...b), focus:document.activeElement===c.querySelector('.why-input'), fs:parseFloat(getComputedStyle(c.querySelector('.why-input')).fontSize) }; });
 chk(box.vis && box.l>=0 && box.r<=box.w && box.b<=box.h && box.sw<=box.w, `手機：小卡在畫面裡、頁面沒有橫向捲動：${JSON.stringify(box)}`);
 chk(!box.focus && box.fs>=16 && box.minH>=34, '手機：不自動跳鍵盤、輸入字 16px 以上（不會放大畫面）、按鈕夠高');
 console.log('ERRORS:', errs.length?errs:'none'); if(errs.length) bad++; console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

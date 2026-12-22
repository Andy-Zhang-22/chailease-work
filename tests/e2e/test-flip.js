// 一頁一家打（版本 610）：今天要打的照先後翻卡片——按鈕開始、→／← 換家、下面上一家／下一家、寬螢幕右邊名單點了就跳、
// 手機左右滑、記錄這通電話接在小抄後面、其他資料收起來、存完自動翻下一張、打字時方向鍵不翻、關掉後一般詳細頁照舊。假公司、假電話。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9975);
const SHOT=process.env.FLIP_SHOT||'';
const mk=(id,company,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-000'+id,phones:[{digits:'022222000'+id,ext:'',note:''}],owner:'王小明',keyman:'',industry:'金屬加工',address:'新北市新莊區假路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'2026-12-22',lastDate:'2026-12-10',addedDate:'2026-09-01',...extra});
const RECS=[mk('1','測試甲實業有限公司'),mk('2','測試乙工程有限公司',{owner:'李大同'}),mk('3','測試丙貿易有限公司',{owner:'陳美美',notesRaw:'每日新名單，符合：剛做進出口'}),mk('4','測試丁科技股份有限公司',{owner:'林一二'})];
async function boot(br, opts){
 const ctx=await br.newContext(opts);
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('2026-12-22T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); pg.errs=[]; pg.on('pageerror',e=>pg.errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9975/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach((k)=>localStorage.setItem(k,'0'));
   await window.Store.addLog({recordId:'1',date:'2026-12-10',text:'老闆說月底再聯絡，在等一筆工程款',outcome:'contacted',who:'boss',createdAt:Date.now()-1e9});
   await window.Store.setState({recordId:'1',outcome:'contacted',lastDate:'2026-12-10',nextDate:'2026-12-22',updatedAt:Date.now()}); },RECS);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(700);
 return { ctx, pg };
}
const count=(pg)=>pg.evaluate(()=>{ const t=document.querySelector('#drawerBody .flip-top b'); return t?t.textContent:''; });
const cur=(pg)=>pg.evaluate(()=>document.querySelector('#drawerBody .detail-head h2').textContent);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 // ── 電腦（寬螢幕）
 {
 const { ctx, pg } = await boot(br, {viewport:{width:1440,height:900}});
 chk(await pg.locator('#remindBar .flip-start').count()===1, '今天要打那一條有「📇 一頁一家打」');
 await pg.click('#remindBar .flip-start'); await pg.waitForSelector('#drawer.is-flip');
 chk(/第 1／4 家/.test(await count(pg)), `開始：第 1／4 家（${await count(pg)}）`);
 const first=await cur(pg);
 const order=await pg.evaluate(()=>[...document.querySelectorAll('#drawerBody > *')].map((n)=>n.className.split(' ').find((c)=>/flip-top|detail-head|card-actions|obj-sheet|log-section|remind-section|flip-more|flip-nav/.test(c))||'').filter(Boolean));
 chk(order.indexOf('log-section')>order.indexOf('card-actions') && order.indexOf('log-section')>order.indexOf('obj-sheet') && order.indexOf('flip-more')>order.indexOf('log-section') && order[order.length-1]==='flip-nav', `排法：電話、小抄、記錄這通電話、其他資料、下面一條：${order.join(' > ')}`);
 chk(await pg.evaluate(()=>{ const m=document.querySelector('#drawerBody .flip-more'); return !!m && !m.open && !!m.querySelector('.group-section'); }), '同老闆這些收進「其他資料」、預設收著');
 chk(/上次講到/.test(await pg.textContent('#drawerBody .detail-poster')) && /工程款/.test(await pg.textContent('#drawerBody .detail-poster')), '上面看得到上次講到什麼');
 chk(await pg.locator('#drawerBody .who-ask').isVisible(), '「誰接的」按鈕就在卡片上');
 chk(await pg.locator('.flip-side').isVisible() && await pg.locator('.flip-side-row').count()===4, '寬螢幕右邊並排今天要打 4 家');
 chk(await pg.locator('.flip-arrow-next').isVisible() && await pg.locator('.flip-arrow-prev').isDisabled(), '兩側大箭頭（第一家時上一家按不了）');
 if (SHOT) { await pg.waitForTimeout(400); await pg.evaluate(()=>document.querySelectorAll('.toast, #toast').forEach(t=>{t.style.visibility='hidden';})); await pg.screenshot({path:`${SHOT}/1-電腦-一頁一家.png`}); }
 await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(300);
 chk(/第 2／4 家/.test(await count(pg)) && await cur(pg)!==first, `→ 下一家：${await count(pg)}`);
 await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(300);
 chk(/第 1／4 家/.test(await count(pg)) && await cur(pg)===first, '← 回上一家');
 await pg.click('.flip-arrow-next'); await pg.waitForTimeout(300);
 chk(/第 2／4 家/.test(await count(pg)), '點右邊大箭頭：下一家');
 await pg.click('.flip-side-row:nth-of-type(4)'); await pg.waitForTimeout(300);
 chk(/第 4／4 家/.test(await count(pg)) && await pg.locator('.flip-next').isDisabled(), '點右邊名單第 4 家就跳過去，最後一家下一家按不了');
 await pg.click('.flip-prev'); await pg.waitForTimeout(300);
 chk(/第 3／4 家/.test(await count(pg)), '下面「上一家」');
 // 打字時方向鍵不翻
 await pg.click('#drawerBody .log-section textarea'); await pg.keyboard.type('測試'); await pg.keyboard.press('ArrowLeft');
 chk(/第 3／4 家/.test(await count(pg)), '在訪談內容打字時 ← 不翻');
 // 存完自動翻下一張，打過的打勾
 const third=await cur(pg);
 await pg.fill('#drawerBody .log-section textarea','總機說老闆出國，下週再打');
 await pg.click('#drawerBody .log-section button:has-text("儲存紀錄")'); await pg.waitForTimeout(900);
 chk(await pg.locator('#drawer.is-flip').count()===1 && /第 4／4 家/.test(await count(pg)), `存完自動翻下一張：${await count(pg)}`);
 chk(await pg.evaluate((n)=>[...document.querySelectorAll('.flip-side-row')].some((b)=>b.classList.contains('is-done')&&b.textContent.includes(n.slice(0,4))),third), '打過的在右邊名單打勾、還在這一疊裡');
 await pg.click('.flip-side-row:nth-of-type(3)'); await pg.waitForTimeout(300);
 chk(await cur(pg)===third, '打過的往回翻得到');
 if (SHOT) { await pg.waitForTimeout(300); await pg.evaluate(()=>document.querySelectorAll('.toast, #toast').forEach(t=>{t.style.visibility='hidden';})); await pg.screenshot({path:`${SHOT}/2-電腦-存完翻下一張.png`}); }
 // 關掉：一般詳細頁照舊
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
 chk(await pg.locator('#drawer.is-flip').count()===0 && await pg.locator('.flip-chrome').count()===0, 'Esc 關掉，翻卡的東西都拿掉');
 await pg.locator('#remindBar .remind-open').first().click(); await pg.waitForSelector('#drawerBody h2');
 chk(await pg.locator('#drawer.is-flip').count()===0 && await pg.locator('#drawerBody .flip-more').count()===0, '從名單點開：一般詳細頁不變');
 chk(!pg.errs.length, `電腦沒有頁面錯誤：${pg.errs.join(' | ')}`);
 await ctx.close();
 }
 // ── 手機
 {
 const { ctx, pg } = await boot(br, {viewport:{width:390,height:844},deviceScaleFactor:SHOT?2:1,hasTouch:true,isMobile:true});
 await pg.click('#remindBar .flip-start'); await pg.waitForSelector('#drawer.is-flip');
 chk(!(await pg.locator('.flip-side').isVisible()) && !(await pg.locator('.flip-arrow-next').isVisible()), '手機不放右邊名單、兩側箭頭');
 chk(await pg.locator('.flip-nav').isVisible(), '手機下面一條上一家／下一家');
 if (SHOT) { await pg.waitForTimeout(400); await pg.evaluate(()=>document.querySelectorAll('.toast, #toast').forEach(t=>{t.style.visibility='hidden';})); await pg.screenshot({path:`${SHOT}/3-手機-一頁一家.png`}); }
 const swipe=(dx,startSel='#drawerBody .detail-head')=>pg.evaluate(({dx,startSel})=>new Promise((res)=>{
   const t=document.querySelector(startSel); const r=t.getBoundingClientRect(); const x0=r.left+r.width/2, y0=r.top+20;
   const mkT=(x,y)=>new Touch({identifier:1,target:t,clientX:x,clientY:y});
   t.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[mkT(x0,y0)],changedTouches:[mkT(x0,y0)]}));
   t.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,touches:[mkT(x0+dx/2,y0+4)],changedTouches:[mkT(x0+dx/2,y0+4)]}));
   t.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,touches:[mkT(x0+dx,y0+6)],changedTouches:[mkT(x0+dx,y0+6)]}));
   t.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[mkT(x0+dx,y0+6)]}));
   setTimeout(res,350);
 }),{dx,startSel});
 await swipe(-160);
 chk(/第 2／4 家/.test(await count(pg)), `往左滑：下一家（${await count(pg)}）`);
 await swipe(160);
 chk(/第 1／4 家/.test(await count(pg)), '往右滑：上一家');
 await swipe(-30);
 chk(/第 1／4 家/.test(await count(pg)), '滑太短不算');
 await swipe(-160,'#drawerBody .log-section textarea');
 chk(/第 1／4 家/.test(await count(pg)), '在打字的框上滑不翻');
 if (SHOT) {
   await swipe(-160); await pg.waitForTimeout(300);
   await pg.evaluate(()=>{ const s=document.querySelector('#drawerBody .log-section'); s.scrollIntoView({block:'start'}); document.querySelector('.drawer-panel').scrollTop-=60; });
   await pg.waitForTimeout(300); await pg.evaluate(()=>document.querySelectorAll('.toast, #toast').forEach(t=>{t.style.visibility='hidden';})); await pg.screenshot({path:`${SHOT}/4-手機-往下就是記錄這通電話.png`});
 }
 chk(!pg.errs.length, `手機沒有頁面錯誤：${pg.errs.join(' | ')}`);
 await ctx.close();
 }
 console.log(bad?`有 ${bad} 項失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

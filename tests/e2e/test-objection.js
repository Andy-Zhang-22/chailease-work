// 拒絕小抄（版本 546；使用者 2026/12/11 想培養「第二層思考」→「好你試看看」）：
// 詳細頁五顆按鈕點開三行、可以就地改（同步設定 objection-tips）；記錄欄選「他說了哪一句」＋「我回了什麼」；
// 下次打開最上面提醒上次他說什麼、這次先問什麼；約到後提醒消失、小抄算得出記過幾次約到幾次；選「銀行還借得到」自動帶那句。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9796);
const TODAY='2026-10-05';   // 週一
const mk=(id,company,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:null,addedDate:'2026-01-01'},o);
const SHOT=process.env.OBJ_SHOT||'';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9796/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0'); },
   [mk('A1','甲範例有限公司'), mk('B1','乙範例有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 // 存完會自動開今天要打的下一家（openNextDue）：先等它開好，再關掉、點要的那家
 const open=async(name)=>{
   await pg.waitForTimeout(500);
   for (let i=0;i<5;i++) {
     await pg.evaluate(()=>{ const b=document.querySelector('#drawer .drawer-close'); if(b&&!document.querySelector('#drawer').hidden) b.click(); }); await pg.waitForTimeout(200);
     await pg.locator(`#cards .card:has(.card-name:text-is("${name}")) .card-name`).first().click();
     try { await pg.waitForSelector(`#drawerBody h2:has-text("${name}")`, { timeout: 3000 }); return; } catch (e) { /* 再試 */ }
   }
   throw new Error(`打不開 ${name}`);
 };

 // 小抄：五顆，點開三行；再點一次收起來
 await open('甲範例有限公司');
 const btns=await pg.locator('#drawerBody .obj-btns .obj-btn').allTextContents();
 chk(btns.join('|')==='利率太高|不缺錢|銀行額度還很多|資料寄來我看看|老闆不在', `五顆小抄按鈕：${btns.join('|')}`);
 chk(!(await pg.isVisible('#drawerBody .obj-recall')), '沒記過拒絕的，最上面沒有提醒');
 await pg.click('#drawerBody .obj-btn:has-text("老闆不在")');
 const away=await pg.textContent('#drawerBody .obj-card');
 chk(/他可能在想.*總機/.test(away) && /先反問這一句.*怎麼稱呼/.test(away), `老闆不在那張：${away.slice(0,120)}`);
 if (SHOT) await pg.locator('#drawerBody .obj-sheet').screenshot({ path: `${SHOT}/6-電腦-老闆不在.png` });
 await pg.click('#drawerBody .obj-btn:has-text("利率太高")');
 const card=await pg.textContent('#drawerBody .obj-card');
 chk(/他可能在想/.test(card) && /你直接回答，他會/.test(card) && /先反問這一句.*用到幾成/.test(card), `點開三行：${card.slice(0,160)}`);
 if (SHOT) await pg.locator('#drawerBody .obj-sheet').screenshot({ path: `${SHOT}/1-電腦-小抄.png` });

 // 就地改：存在同步設定，別家打開也是改過的；還原第一版
 await pg.click('#drawerBody .obj-edit');
 await pg.fill('#drawerBody .obj-in-ask','老闆，現在銀行額度用到幾成了？');
 await pg.click('#drawerBody .obj-card button:has-text("存")'); await pg.waitForTimeout(200);
 chk(/老闆，現在銀行額度用到幾成了？/.test(await pg.textContent('#drawerBody .obj-card')), '改了反問句，畫面馬上換');
 await pg.waitForTimeout(200);
 const saved=await pg.evaluate(()=>window.Store.getMeta('settings').then(s=>s&&s['objection-tips']?s['objection-tips'].v:''));
 chk(/老闆，現在銀行額度/.test(String(saved||'')), `存進同步設定：${String(saved).slice(0,80)}`);
 chk(await pg.evaluate(()=>window.objTips().rate.edited && window.objTips().nofund.ask.length>0), '改過的那張標了改過，其他張照第一版');

 // 記錄欄：選「利率太高」→ 出現「我回了什麼」、結果自動變已聯絡；只選這句不寫內容也能存
 await pg.click('#drawerBody .obj-ask button:has-text("利率太高")');
 chk(await pg.isVisible('#drawerBody .obj-reply'), '選了一句才出現「我回了什麼」');
 chk(await pg.inputValue('#drawerBody .logform select')==='contacted', '選了他說的話，結果自動變已聯絡');
 await pg.fill('#drawerBody .obj-reply','我說我們利率其實跟銀行差不多');
 if (SHOT) await pg.locator('#drawerBody .logform').screenshot({ path: `${SHOT}/2-電腦-記錄欄.png` });
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(600);
 let lg=await pg.evaluate(()=>window.Store.allLogs().then(ls=>ls.filter(l=>l.recordId==='A1').map(l=>({o:l.objection,r:l.reply,m:!!l.meeting}))));
 chk(lg.length===1 && lg[0].o==='rate' && lg[0].r==='我說我們利率其實跟銀行差不多', `紀錄記了他說哪句、我回什麼：${JSON.stringify(lg)}`);

 // 下次打開：最上面提醒上次他說什麼、這次先問（用改過的反問句）、我上次回什麼；時間軸也寫
 await open('甲範例有限公司');
 const rc=await pg.textContent('#drawerBody .obj-recall');
 chk(/上次.*他說「利率太高」/.test(rc) && /這次先問：「老闆，現在銀行額度用到幾成了？」/.test(rc) && /你上次回：我說我們利率/.test(rc), `最上面提醒：${rc}`);
 if (SHOT) await pg.locator('#drawerBody .obj-recall').screenshot({ path: `${SHOT}/3-電腦-上次他說.png` });
 chk(/🗣 他說：利率太高｜我回：我說我們利率/.test(await pg.textContent('#drawerBody .timeline')), '訪談紀錄那則寫了他說、我回');

 // 隔天再打，約到了 → 提醒消失；小抄算記過 1 次約到 1 次，列出約到過的回法
 await pg.evaluate(()=>{ window.__now += 864e5; });
 await open('甲範例有限公司');
 await pg.fill('#drawerBody .logform textarea','反問額度用幾成，他說快滿了，約週四');
 await pg.click('#drawerBody .obj-ask button:has-text("利率太高")');
 await pg.fill('#drawerBody .obj-reply','先問銀行額度用到幾成');
 await pg.check('#drawerBody .meet-check');
 await pg.fill('#drawerBody .logform input[type=date]','2026-10-08');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(600);
 await open('甲範例有限公司');
 chk(!(await pg.isVisible('#drawerBody .obj-recall')), '之後約到了，最上面的提醒就不出現');
 await pg.click('#drawerBody .obj-btn:has-text("利率太高")');
 const foot=await pg.textContent('#drawerBody .obj-card');
 chk(/你記過 2 次，後來約到 2 次/.test(foot) && /這樣回當場約到過：「先問銀行額度用到幾成」$/.test(foot), `小抄算得出約到幾次：${foot.slice(-80)}`);
 await pg.click('#drawerBody .obj-edit'); await pg.click('#drawerBody .obj-card button:has-text("還原第一版")'); await pg.waitForTimeout(200);
 chk(await pg.evaluate(()=>!window.objTips().rate.edited && /用到幾成/.test(window.objTips().rate.ask)), '還原第一版');

 // 沒成的原因選「銀行還借得到」、沒選他說哪句 → 自動當他說「銀行額度還很多」，不用選兩次
 await open('乙範例有限公司');
 await pg.fill('#drawerBody .logform textarea','說銀行額度還很夠');
 await pg.selectOption('#drawerBody .long-sel','bank');
 chk(await pg.locator('#drawerBody .obj-ask button.is-on').textContent()==='銀行額度還很多', '選銀行還借得到，自動帶「銀行額度還很多」');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(600);
 lg=await pg.evaluate(()=>window.Store.allLogs().then(ls=>ls.filter(l=>l.recordId==='B1').map(l=>l.objection)));
 chk(lg.join()==='bank', `紀錄記成銀行額度還很多：${lg}`);

 // 摘要（覆盤用）：各句幾次、約到幾次；不帶公司名、不帶回法原文
 const sum=await pg.evaluate(()=>window.buildSummary());
 const ob=sum.objections.byKey;
 chk(ob['利率太高'] && ob['利率太高'].n===2 && ob['利率太高'].met===2 && ob['利率太高'].sameCall===1 && ob['銀行額度還很多'].n===1 && ob['銀行額度還很多'].met===0, `摘要分句算：${JSON.stringify(sum.objections)}`);
 const js=JSON.stringify(sum.objections);
 chk(js.indexOf('有限公司')<0 && js.indexOf('差不多')<0, '摘要沒有公司名與回法原文');

 // 手機：按鈕好按、不會擠出畫面
 await pg.setViewportSize({width:390,height:844});
 await open('乙範例有限公司');
 await pg.click('#drawerBody .obj-btn:has-text("資料寄來我看看")');
 const over=await pg.evaluate(()=>[...document.querySelectorAll('#drawerBody .obj-btn, #drawerBody .obj-ask .btn')].some(b=>b.getBoundingClientRect().right>window.innerWidth+1 || b.getBoundingClientRect().height<28));
 chk(!over, '手機上按鈕不超出畫面、高度夠按');
 if (SHOT) { await pg.locator('#drawerBody .obj-recall').scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${SHOT}/4-手機-詳細頁上方.png` });
   await pg.locator('#drawerBody .obj-ask').scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${SHOT}/5-手機-記錄欄.png` }); }
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

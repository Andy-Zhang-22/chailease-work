// 打完電話一按就記（版本 570；使用者 2026/12/19「照你說的做」「三點都做」）：
// 記錄欄最上面「誰接的」（老闆／財務／總機／沒接／不是通話）＋「結果」（約到拜訪／再打／拒絕）兩排按鈕，只按不打字也能存；
// 「不是通話」不算一通、不改洽談狀態；摘要（覆盤用）分得出撥出、沒接、有人接、講到老闆；舊紀錄不補猜。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9871);
const TODAY='2026-10-05';   // 週一
const mk=(id,company,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],lastDate:null,nextDate:null,addedDate:null,importedAt:1},o||{});
const SHOT=process.env.QLOG_SHOT||'';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9871/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0');
   // 以前的紀錄：沒有 who。一則已聯絡但其實是查本餘、一則已聯絡但寫沒接、一則真的談過
   const t=new Date('2026-09-10T10:00:00').getTime();
   await window.Store.addLog({recordId:'E1',date:'2026-09-10',text:'查本餘',outcome:'contacted',createdAt:t});
   await window.Store.addLog({recordId:'E1',date:'2026-09-11',text:'沒接',outcome:'contacted',createdAt:t+864e5});
   await window.Store.addLog({recordId:'E1',date:'2026-09-12',text:'老闆說年底再看',outcome:'contacted',createdAt:t+2*864e5});
   await window.Store.addLog({recordId:'E1',date:'2026-09-13',text:'',outcome:'noanswer',createdAt:t+3*864e5}); },
   [mk('A1','甲範例有限公司'), mk('B1','乙範例有限公司'), mk('C1','丙範例有限公司'), mk('D1','丁範例有限公司'), mk('E1','戊範例有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 const open=async(name)=>{
   await pg.waitForTimeout(500);
   for (let i=0;i<5;i++) {
     await pg.evaluate(()=>{ const b=document.querySelector('#drawer .drawer-close'); if(b&&!document.querySelector('#drawer').hidden) b.click(); }); await pg.waitForTimeout(200);
     await pg.locator(`#cards .card:has(.card-name:text-is("${name}")) .card-name`).first().click();
     try { await pg.waitForSelector(`#drawerBody h2:has-text("${name}")`, { timeout: 3000 }); return; } catch (e) { /* 再試 */ }
   }
   throw new Error(`打不開 ${name}`);
 };
 const logsOf=(id)=>pg.evaluate((id)=>window.Store.allLogs().then(ls=>ls.filter(l=>l.recordId===id).sort((a,b)=>a.createdAt-b.createdAt).map(l=>({who:l.who||'',res:l.result||'',kind:l.kind||'',o:l.outcome,m:!!l.meeting,t:l.text}))),id);
 const stateOf=(id)=>pg.evaluate((id)=>window.Store.getState(id).then(s=>s?{o:s.outcome||'',last:s.lastDate||'',next:s.nextDate||'',done:s.dueDoneOn||''}:null),id);
 const save=async()=>{ await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(600); };

 // 兩排按鈕
 await open('甲範例有限公司');
 const w=await pg.locator('#drawerBody .who-ask .btn').allTextContents();
 const rs=await pg.locator('#drawerBody .res-ask .btn').allTextContents();
 chk(w.join('|')==='老闆／決策者|財務／會計|總機／其他人|沒接|📝 不是通話', `誰接的五顆：${w.join('|')}`);
 chk(rs.join('|')==='🚗 約到拜訪|再打|拒絕', `結果三顆：${rs.join('|')}`);
 if (SHOT) await pg.locator('#drawerBody .logform').screenshot({ path: `${SHOT}/1-電腦-記錄欄.png` });

 // 沒接：按一下、存，不用打字；結果自動是未接通
 await pg.click('#drawerBody .who-ask button:has-text("沒接")');
 chk(await pg.inputValue('#drawerBody .logform select')==='noanswer', '按沒接，結果是未接通');
 await save();
 let lg=await logsOf('A1');
 chk(lg.length===1 && lg[0].who==='none' && lg[0].o==='noanswer' && lg[0].t==='', `沒接：只按不打字就存了 ${JSON.stringify(lg)}`);

 // 老闆＋再打：之前是未接通，按了老闆自動變已聯絡
 await open('甲範例有限公司');
 chk(await pg.inputValue('#drawerBody .logform select')==='noanswer', '上次沒接，結果預設未接通');
 await pg.click('#drawerBody .who-ask button:has-text("老闆")');
 chk(await pg.inputValue('#drawerBody .logform select')==='contacted', '按了老闆，結果自動變已聯絡');
 await pg.click('#drawerBody .res-ask button:has-text("再打")');
 if (SHOT) await pg.locator('#drawerBody .logform').screenshot({ path: `${SHOT}/2-電腦-按了老闆再打.png` });
 await save();
 lg=await logsOf('A1');
 chk(lg.length===2 && lg[1].who==='boss' && lg[1].res==='again' && lg[1].o==='contacted', `老闆＋再打：${JSON.stringify(lg[1])}`);
 chk((await stateOf('A1')).o==='contacted', '洽談狀態變已聯絡');

 // 已聯絡過的再打沒接：按沒接就不會又記成已聯絡
 await open('甲範例有限公司');
 chk(await pg.inputValue('#drawerBody .logform select')==='contacted', '談過的，結果預設已聯絡');
 await pg.click('#drawerBody .who-ask button:has-text("沒接")');
 await save();
 lg=await logsOf('A1');
 chk(lg[2].who==='none' && lg[2].o==='noanswer', `談過的這次沒接，記成未接通：${JSON.stringify(lg[2])}`);
 await open('甲範例有限公司');
 chk(/📞 老闆／決策者・結果：再打/.test(await pg.textContent('#drawerBody .timeline')) && /📞 沒接/.test(await pg.textContent('#drawerBody .timeline')), '訪談紀錄寫了誰接的與結果');

 // 約到拜訪：按鈕跟那個勾是同一件事（兩邊都連動）
 await open('乙範例有限公司');
 await pg.click('#drawerBody .who-ask button:has-text("財務")');
 await pg.click('#drawerBody .res-ask button:has-text("約到拜訪")');
 chk(await pg.isChecked('#drawerBody .meet-check'), '按約到拜訪，那個勾跟著勾');
 await pg.uncheck('#drawerBody .meet-check');
 chk(await pg.locator('#drawerBody .res-ask .btn.is-on').count()===0, '把勾拿掉，按鈕跟著熄');
 await pg.check('#drawerBody .meet-check');
 chk((await pg.locator('#drawerBody .res-ask .btn.is-on').textContent())==='🚗 約到拜訪', '直接勾，按鈕跟著亮');
 await pg.fill('#drawerBody .logform input[type=date]','2026-10-08');
 await save();
 lg=await logsOf('B1');
 chk(lg.length===1 && lg[0].who==='fin' && lg[0].res==='meet' && lg[0].m, `財務＋約到：${JSON.stringify(lg)}`);

 // 拒絕：選了「他說」哪一句，結果自動是拒絕；按沒接會把結果清掉
 await open('丙範例有限公司');
 await pg.click('#drawerBody .who-ask button:has-text("總機")');
 await pg.click('#drawerBody .obj-ask button:has-text("利率太高")');
 chk((await pg.locator('#drawerBody .res-ask .btn.is-on').textContent())==='拒絕', '選了他說哪句，結果自動是拒絕');
 await save();
 lg=await logsOf('C1');
 chk(lg[0].who==='desk' && lg[0].res==='no', `總機＋拒絕：${JSON.stringify(lg)}`);

 // 不是通話：要寫內容；不算一通、不改洽談狀態與最近聯絡日
 await open('丁範例有限公司');
 await pg.click('#drawerBody .who-ask button:has-text("不是通話")');
 await save();
 chk((await logsOf('D1')).length===0, '不是通話沒寫內容不給存');
 await pg.fill('#drawerBody .logform textarea','待辦：寄資料給會計');
 await save();
 lg=await logsOf('D1');
 const st=await stateOf('D1');
 chk(lg.length===1 && lg[0].kind==='note' && lg[0].who==='' && lg[0].o==='', `備註存成 kind=note：${JSON.stringify(lg)}`);
 chk(st && !st.o && !st.last && st.done===TODAY, `備註不改洽談狀態、最近聯絡日：${JSON.stringify(st)}`);
 await open('丁範例有限公司');
 chk(await pg.inputValue('#drawerBody .logform select')==='noanswer', '那家還是沒打過的樣子（結果預設未接通）');
 chk(/我的備註/.test(await pg.textContent('#drawerBody .timeline')), '訪談紀錄標「我的備註」');

 // 修改紀錄可以補誰接的（舊紀錄按錯、想補）
 await open('戊範例有限公司');
 await pg.locator('#drawerBody .timeline li:has-text("老闆說年底再看") button:has-text("修改")').click();
 await pg.selectOption('#drawerBody .who-edit','boss');
 await pg.click('#drawerBody .timeline button:has-text("儲存")'); await pg.waitForTimeout(600);
 lg=await logsOf('E1');
 chk(lg[2].who==='boss' && lg[0].who==='' && lg[1].who==='', `只補了改的那一則，其他舊紀錄不動：${JSON.stringify(lg.map(l=>l.who))}`);

 // 統計：撥出、沒接、有人接、講到老闆、備註分開；舊紀錄不猜是誰，只另外估「看起來是備註／沒接」
 const sum=await pg.evaluate(()=>window.buildSummary());
 const oct=sum.callsByMonth['2026-10'], sep=sum.callsByMonth['2026-09'];
 chk(oct.logs===6 && oct.notes===1 && oct.dials===5 && oct.noAnswer===2 && oct.talked===3 && oct.boss===1 && oct.fin===1 && oct.desk===1 && oct.whoUnknown===0 && oct.meetings===1 && oct.again===1 && oct.refused===1, `10 月：${JSON.stringify(oct)}`);
 chk(sep.logs===4 && sep.dials===4 && sep.noAnswer===1 && sep.talked===3 && sep.boss===1 && sep.whoUnknown===2 && sep.guessNote===1 && sep.guessMiss===1, `9 月（舊紀錄）：${JSON.stringify(sep)}`);
 chk(sum.logsByMonth['2026-10'].calls===6, '舊的 logsByMonth 照舊留著');
 chk(JSON.stringify(sum.callsByMonth).indexOf('有限公司')<0 && JSON.stringify(sum.callsByMonth).indexOf('本餘')<0, '摘要沒有公司名與內容');

 // 草稿：按了還沒存，重開還在
 await open('戊範例有限公司');
 await pg.click('#drawerBody .who-ask button:has-text("老闆")');
 await open('甲範例有限公司'); await open('戊範例有限公司');
 chk((await pg.locator('#drawerBody .who-ask .btn.is-on').textContent())==='老闆／決策者', '按了還沒存，重開那家還亮著');
 await pg.click('#drawerBody .who-ask button:has-text("老闆")');

 // 手機：按鈕不超出畫面、高度夠按
 await pg.setViewportSize({width:390,height:844});
 await open('戊範例有限公司');
 const over=await pg.evaluate(()=>[...document.querySelectorAll('#drawerBody .who-ask .btn, #drawerBody .res-ask .btn')].some(b=>b.getBoundingClientRect().right>window.innerWidth+1 || b.getBoundingClientRect().height<28));
 chk(!over, '手機上按鈕不超出畫面、高度夠按');
 if (SHOT) { await pg.click('#drawerBody .who-ask button:has-text("老闆")'); await pg.click('#drawerBody .res-ask button:has-text("再打")');
   await pg.locator('#drawerBody .who-ask').scrollIntoViewIfNeeded(); await pg.evaluate(()=>{ const d=document.querySelector('#drawerBody .who-ask'); d.scrollIntoView({block:'start'}); }); await pg.screenshot({ path: `${SHOT}/3-手機-記錄欄.png` });
   await pg.locator('#drawerBody .timeline').scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${SHOT}/4-手機-訪談紀錄.png` }); }
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

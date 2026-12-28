// 儀式感（版本 584）：開工（週一是本週航線）、第一通日出、約到拜訪的紀念票根、收工（週五明信片）、月份大章。
// 都只是畫面：一按就進、不擋點擊、不寫名單資料；自動化的瀏覽器預設不出，這支用 __forceRitual 打開。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9791);
const TODAY='2026-10-05';   // 週一早上 9 點；這週 10/5～10/11，上週 9/28～10/4
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'3100000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-444'+id,phones:[{digits:'022222444'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'',addedDate:'2026-09-01',importedAt:1});
const SEED=['甲一','乙二','丙三','丁四','戊五'].map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript('window.__forceRitual=true; window.__forceMotion=true;');
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:420,height:860}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9791/index.html'); await pg.waitForSelector('#dropzone');
 chk(await pg.locator('.rt-sheet').count()===0, '名單是空的時候不出開工畫面');
 await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');
   localStorage.removeItem('ritual-open'); localStorage.setItem('ritual-month','2026-09');   // 上次開工是 9 月：這次是 10 月第一次
   const now=Date.now(); let n=0;
   // 上週：週二 4 通、週五 1 通（排這週那場）（2 通老闆接，同一家算一位就是 2 家）、週四約到一場拜訪（9/30 去）
   for (const [id,who] of [['1','boss'],['2','boss'],['3','desk']]) await window.Store.addLog({recordId:id,date:'2026-09-29',text:'聊了一下',outcome:'contacted',who,createdAt:now-(++n)*60000});
   await window.Store.addLog({recordId:'4',date:'2026-09-29',text:'約好過去',outcome:'contacted',who:'boss',meeting:true,meetingDate:'2026-09-30',createdAt:now-(++n)*60000});
   // 這週已經排了週三一場
   await window.Store.addLog({recordId:'5',date:'2026-10-02',text:'約週三',outcome:'contacted',meeting:true,meetingDate:'2026-10-07',meetingArrive:'14:00',createdAt:now-(++n)*60000});
   await window.Store.setState({recordId:'5',nextDate:'2026-10-07',outcome:'contacted',updatedAt:now});
 },SEED);
 await pg.reload(); await pg.waitForSelector('.rt-sheet.is-open',{timeout:8000}); await pg.waitForTimeout(600);
 const o=await pg.evaluate(()=>{ const s=document.querySelector('.rt-sheet'); const q=(c)=>s.querySelector(c);
   return { head:q('.rt-head b').textContent, date:q('.rt-head small').textContent, lines:[...s.querySelectorAll('.rt-lines .rt-line')].map(x=>x.textContent), route:[...s.querySelectorAll('.rt-route li')].map(x=>x.textContent), last:(q('.rt-last')||{}).textContent,
     curtain:s.querySelectorAll('.rt-curtain').length, cpe:getComputedStyle(q('.rt-curtain')).pointerEvents, month:(q('.rt-award .tp-plate')||{}).textContent||'', go:q('.rt-go').disabled, mark:localStorage.getItem('ritual-open'), ym:localStorage.getItem('ritual-month'), bg:getComputedStyle(s).backgroundColor }; });
 chk(o.head==='本週航線・今日任務' && /^10\/5（一）・/.test(o.date), `週一的開工是「本週航線・今日任務」（版本 588）：${o.head}／${o.date}`);
 chk(o.lines.length===2 && /^\d+家任務一：打完今天要打的$/.test(o.lines[0]) && o.lines[1]==='1場任務二：約到一場拜訪（本週 1/5）', `今日任務：打完今天要打的幾家、約到一場拜訪（版本 588）：${JSON.stringify(o.lines)}`);
 chk(o.route.length===1 && /10\/7（三） 14:00/.test(o.route[0]) && /戊五/.test(o.route[0]), `列出這週排好的拜訪：${JSON.stringify(o.route)}`);
 chk(o.last==='上週：打了 5 通、講到老闆 3 位、拜訪 1 場', `上週的成績：${o.last}`);
 chk(o.curtain===2 && o.cpe==='none' && !o.go, `兩片布幕不擋點擊，「開工」一開就能按：${JSON.stringify([o.curtain,o.cpe,o.go])}`);
 chk(o.month==='九月出航' && o.ym==='2026-10', `新月份第一次開工頒上個月的獎盃，記住這個月頒過了：${JSON.stringify([o.month,o.ym])}`);
 chk(o.mark===TODAY && !/rgb\(0, 0, 0\)|rgba\(0, 0, 0/.test(o.bg), `一天只出一次（記今天），底不是黑的：${JSON.stringify([o.mark,o.bg])}`);
 await pg.click('.rt-go'); await pg.waitForTimeout(500);
 chk(await pg.locator('.rt-sheet').count()===0, '按「開工」就進名單');
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
 chk(await pg.locator('.rt-sheet').count()===0, '同一天再打開不會再出');
 chk(await pg.locator('#ritualBar').count()===0, '今天還沒打、還不到下午三點：不出「收工」');
 // 第一通：日出＋日期章，不蓋「第 1 通」
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 const close=async()=>{ await pg.evaluate(()=>{ const d=document.querySelector('#drawer'); if(d && !d.hidden) document.querySelector('#drawer .drawer-close').click(); }); await pg.waitForTimeout(250); };
 await open('甲一'); await pg.click('#drawerBody .who-ask button[data-k="boss"]'); await pg.fill('#drawerBody .logform textarea','老闆說下個月再談');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.rt-sunrise',{timeout:7000});   // 版本 600：第一通是老闆接的，先放「直通老闆」字卡（3.4 秒）再日出
 const r1=await pg.evaluate(()=>{ const d=document.querySelector('.rt-sunrise'); return { stamp:d.querySelector('.rt-daystamp b').textContent, word:d.querySelector('.rt-daystamp em').textContent, pe:getComputedStyle(d).pointerEvents, fx:document.querySelectorAll('.fx-stamp').length }; });
 chk(r1.stamp==='10/5' && r1.word==='日出' && r1.pe==='none' && r1.fx===0, `今天第一通 → 日出＋「10/5 日出」章，不擋點擊、不另外蓋「第 1 通」：${JSON.stringify(r1)}`);
 await pg.waitForTimeout(3200);
 chk(await pg.locator('.rt-sunrise').count()===0, '日出放完自己拿掉');
 await close();
 // 第二通約到拜訪：彩帶後面印一張票根，收進票根夾
 await open('乙二'); await pg.click('#drawerBody .who-ask button[data-k="boss"]'); await pg.check('#drawerBody .meet-check'); await pg.fill('#drawerBody .logform textarea','老闆說週四可以'); await pg.fill('#drawerBody .logform input[type="date"]','2026-10-08');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.rt-done-band',{timeout:4000});
 const band=await pg.evaluate(()=>({ b:document.querySelector('.rt-done-band b').textContent, fx:document.querySelectorAll('.fx-stamp').length }));
 await pg.waitForSelector('.rt-print',{timeout:4000});
 const t1=await pg.evaluate(()=>{ const d=document.querySelector('.rt-print'); return { no:d.querySelector('.rt-tk-main small').textContent, co:d.querySelector('.rt-tk-main b').textContent, when:d.querySelector('.rt-tk-main span').textContent, pe:getComputedStyle(d).pointerEvents, chip:document.querySelector('#ticketChip').textContent, row:document.querySelector('#ticketChip').parentElement.id, fx:document.querySelector('.fx-stamp') ? document.querySelector('.fx-stamp').textContent : '' }; });
 chk(t1.no==='拜訪票根 No.003' && t1.co==='乙二' && t1.when==='10/8（四）' && t1.pe==='none', `約到拜訪 → 印第 3 張票根（公司、哪天）、不擋點擊：${JSON.stringify(t1)}`);
 chk(t1.chip==='🎫 票根夾 3' && t1.row==='fxChips' && t1.fx==='' && band.b==='任務完成' && band.fx===0, `票根夾在貼紙簿旁邊，寫張數；「約到了！」的章改成「任務完成」橫幅（版本 588，不重複）：${JSON.stringify({...t1,band})}`);
 await pg.waitForTimeout(3800); await close();
 await pg.click('#ticketChip'); await pg.waitForSelector('#editorBody .rt-tk-list');
 const tb=await pg.evaluate(()=>({ h:document.querySelector('#editorBody h2').textContent, n:document.querySelectorAll('#editorBody .rt-ticket').length, first:document.querySelector('#editorBody .rt-ticket b').textContent, no:document.querySelector('#editorBody .rt-ticket small').textContent, months:[...document.querySelectorAll('#editorBody .rt-tk-month')].map(x=>x.textContent) }));
 chk(tb.h==='票根夾' && tb.n===3 && tb.first==='乙二' && tb.months.join(',')==='2026 年 10 月,2026 年 9 月' && tb.no==='拜訪票根 No.003', `票根夾：三張、新的在前、照月份分：${JSON.stringify(tb)}`);
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
 // 收工：今天打過就出現；按了天色轉夕陽、總結今天
 await pg.waitForSelector('#ritualBar .rt-bar-btn');
 chk((await pg.textContent('#ritualBar .rt-bar-btn'))==='🌇 收工', '今天打過了，三格海報下面出現「收工」');
 await pg.click('#ritualBar .rt-bar-btn'); await pg.waitForSelector('.rt-sheet.is-close');
 const c1=await pg.evaluate(()=>{ const s=document.querySelector('.rt-sheet'); return { head:s.querySelector('.rt-head b').textContent, lines:[...s.querySelectorAll('.rt-line')].map(x=>x.textContent), sky:document.documentElement.dataset.sky, wave:!!s.querySelector('.rt-me.is-wave'), sun:!!s.querySelector('.rt-sun.is-down') }; });
 chk(c1.head==='收工！' && c1.lines.join('|')==='2通今天打了|2位講到老闆|1場約到拜訪' && c1.wave && c1.sun, `收工總結今天打幾通、講到幾位老闆、約到幾場，吉祥物揮手、太陽下山：${JSON.stringify(c1)}`);
 chk(c1.sky==='sunset', `收工後頁首轉成夕陽：${c1.sky}`);
 await pg.click('.rt-sheet .rt-go'); await pg.waitForTimeout(500);
 const c2=await pg.evaluate(()=>{ window.renderVisitGoal && window.renderVisitGoal(); return { gone:!document.querySelector('.rt-sheet'), btn:document.querySelector('#ritualBar .rt-bar-btn').textContent, sky:document.documentElement.dataset.sky }; });
 chk(c2.gone && c2.btn==='🌙 已收工・明天見', `收完變成「已收工」：${JSON.stringify(c2)}`);
 // 週五的收工是明信片
 chk(await pg.evaluate(()=>window.Rituals.lastWorkdayOfWeek('2026-10-16','2026-10-18') && !window.Rituals.lastWorkdayOfWeek('2026-10-15','2026-10-18') && window.Rituals.lastWorkdayOfWeek('2026-10-08','2026-10-11') && window.Rituals.firstWorkdayOfWeek('2026-10-05','2026-10-05') && !window.Rituals.firstWorkdayOfWeek('2026-10-06','2026-10-05')), '這週第一個／最後一個上班日算得對（週一航線、週五明信片；10/9 補假那週週四就是最後一天）');
 await pg.evaluate(()=>window.Rituals.closing({card:true})); await pg.waitForSelector('.rt-sheet.is-card .rt-postcard');
 const pc=await pg.evaluate(()=>{ const s=document.querySelector('.rt-sheet'); return { title:s.querySelector('.rt-pc-title').textContent, lines:[...s.querySelectorAll('.rt-line')].map(x=>x.textContent), note:s.querySelector('.rt-pc-note').textContent, post:s.querySelector('.rt-pc-post b').textContent, go:s.querySelector('.rt-go').textContent }; });
 chk(pc.title==='這週的明信片' && pc.lines.join('|')==='2通這週打了|2位講到老闆|1場約到拜訪|2/5場本週拜訪' && /10\/5（一）2 通/.test(pc.note) && pc.post==='10/5–10/11', `明信片回顧這週：${JSON.stringify(pc)}`);
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
 chk(await pg.locator('.rt-sheet').count()===0, '按 Esc 也能關');
 // 貼紙簿第一頁是每月獎盃的展示櫃，最後是本月日出章
 await pg.click('#stickerChip'); await pg.waitForSelector('#editorBody .tp-case');
 const al=await pg.evaluate(()=>{ const b=document.querySelector('#editorBody'); const kids=[...b.children].map(x=>x.className||x.tagName); return { order:kids, stamps:[...b.querySelectorAll('button.tp-slot')].map(x=>x.getAttribute('aria-label').split('，')[0]), slots:b.querySelectorAll('.tp-slot').length, year:b.querySelector('.tp-title').textContent, days:b.querySelectorAll('.rt-dstamp.is-got').length, dh:b.querySelector('.rt-album:last-child h3').textContent }; });
 chk(al.stamps.join(',')==='9 月銅盃（出航）,10 月進行中' && al.slots===12 && al.year==='2025/12～2026/11' && al.order.indexOf('rt-album')<al.order.indexOf('fx-book'), `貼紙簿第一頁是十二格展示櫃（12 月起算，這個月進行中）：${JSON.stringify(al)}`);
 chk(al.days===2 && al.dh==='本月日出章 2 枚', `本月日出章：有打電話的那天一枚：${JSON.stringify([al.days,al.dh])}`);
 chk(await pg.evaluate(()=>{ const s=window.Rituals.monthStamp('2026-10',{calls:{'2026-10-01':5},visits:Array(18).fill({date:'2026-10-02'}),goalMonth:18}); const t=window.Rituals.monthStamp('2026-10',{calls:{},visits:Array(12).fill({date:'2026-10-02'}),goalMonth:18}); return s.tier==='gold' && s.label==='達標' && t.tier==='silver'; }), '每月獎盃：排滿目標金盃「達標」、三分之二銀盃「衝刺」');
 chk(errs.length===0, `沒有錯誤：${errs.join('；')}`);
 // 自動化的瀏覽器（其他測試）預設不出儀式
 { const cx=await br.newContext(); const p3=await cx.newPage(); await p3.goto('http://localhost:9791/index.html'); await p3.waitForSelector('#dropzone');
   const q=await p3.evaluate(()=>({ sun:window.Rituals.sunrise('2026-10-05'), sheet:document.querySelectorAll('.rt-sheet').length })); chk(q.sun===false && q.sheet===0, `沒打開 __forceRitual 時不出儀式：${JSON.stringify(q)}`); await cx.close(); }
 await br.close(); srv.close();
 console.log(bad ? `${bad} 項失敗` : '全部通過');
 process.exit(bad ? 1 : 0);
})().catch((e)=>{ console.error(e); process.exit(1); });

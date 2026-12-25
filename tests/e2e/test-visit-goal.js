// 名單頁最上面的本週拜訪進度（版本 509）：只認勾了「約到拜訪」的紀錄、看約的那天；去過／已排分開；
// 改期的舊約不算、改了日期沒再勾的不算、同老闆一組同一天算一場、禁止推廣的照算、文字寫的不算；本月累計；改目標（同步設定）；按了開行事曆
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9781);
const TODAY='2026-10-07';   // 週三；這週 10/5～10/11，10/9 國慶補假、10/10 週六、10/11 週日 → 還有 10/7、10/8 兩個工作天
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'2000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const NAMES=['','週一去過','週四已排','改期','同組甲','同組乙','改日沒勾','禁止推廣','文字寫拜訪','上個月','月底已排'];
const SEED=NAMES.slice(1).map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9781/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now(); const D=86400000;
   const log=(recordId,date,meetingDate,ago,text)=>window.Store.addLog({recordId,date,text:text||'約好過去',outcome:'contacted',...(meetingDate?{meeting:true,meetingDate}:{}),createdAt:now-ago*D});
   await log('1','2026-09-29','2026-10-05',8);                 // 週一去過（之後下次聯絡日改到下個月）
   await log('2','2026-10-06','2026-10-08',1);                 // 週四已排
   await log('3','2026-10-01','2026-10-06',6);                 // 原本約週二……
   await log('3','2026-10-03','2026-10-08',4,'客戶說改週四');   // ……那天還沒到就改週四：只算週四那場
   await log('4','2026-10-01','2026-10-06',6);                 // 同老闆兩家同一天：算一場
   await log('5','2026-10-01','2026-10-06',6);
   await log('6','2026-10-02','2026-10-08',5);                 // 約週四，後來下次聯絡日改別天、沒再勾：不算
   await log('7','2026-09-28','2026-10-02',9);                 // 去過之後標了禁止推廣：照算（本月）
   await log('8','2026-10-06',null,1,'之前拜訪過，約到拜訪再聊'); // 只是文字：不算
   await log('9','2026-09-15','2026-09-20',22);                // 上個月：本月不算
   await log('10','2026-10-06','2026-10-30',1);                // 月底已排：本月算、本週不算
   for (const [id,nextDate,extra] of [['1','2026-11-05'],['2','2026-10-08'],['3','2026-10-08'],['4','2026-11-01',{group:'g1',groupIds:['4','5'],groupAt:now}],['5','2026-11-01',{group:'g1',groupIds:['4','5'],groupAt:now}],['6','2026-10-20'],['7',null,{outcome:'blocked'}],['8','2026-10-20'],['9','2026-12-01'],['10','2026-10-30']])
     await window.Store.setState({recordId:id,nextDate,outcome:'contacted',...(extra||{}),updatedAt:now}); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const p=await pg.evaluate(()=>window.visitProgress());
 chk(p.week===4 && p.weekDone===2 && p.month===6 && p.goalWeek===5 && p.goalMonth===18 && p.workLeft===2 && p.wFrom==='2026-10-05' && p.wTo==='2026-10-11',
   `本週 4 場（去過：週一、同組一場；已排：週四兩家）、本月 6 場、預設目標 5／18、還有 2 個工作天：${JSON.stringify(p)}`);
 const bar=pg.locator('#visitGoalBar');
 // 版本 569：最上面是三格海報（今天要打、下一場拜訪、本週拜訪的星星）；原本那張進度收著，點第三格才展開
 const hud=await pg.evaluate(()=>{ const h=document.querySelector('#hudBar'); const n=(c)=>h.querySelector('.hud-stars '+c).textContent.length;
   return { first:h.previousElementSibling.id==='ticker' && h.parentElement.firstElementChild.id==='ticker', next:h.nextElementSibling.id, cells:h.querySelectorAll('.hud-cell').length, art:h.querySelectorAll('.hud-art svg').length,
     c:h.querySelector('.hud-c .hud-sub').textContent, done:n('.is-done'), booked:n('.is-booked'), left:n('.is-left'), nv:window.nextVisit() }; });
 chk(hud.first && hud.next==='visitGoalBar' && hud.cells===3 && hud.art===3 && await bar.isVisible() && await pg.locator('#hudBar .hud-c').getAttribute('aria-expanded')==='true', `三格海報在名單頁最上面、各有一幅插畫，底下那張進度一打開就展開（版本 593）：${JSON.stringify(hud)}`);
 chk(hud.c==='4/5 場・本月 6/18' && hud.done===2 && hud.booked===2 && hud.left===1, `第三格：去過 2 顆實心、已排 2 顆、還差 1 顆，數字跟進度一樣：${JSON.stringify(hud)}`);
 chk(!!hud.nv && hud.nv.date==='2026-10-08', `第二格：下一場拜訪是週四那場：${JSON.stringify(hud.nv)}`);
 // 版本 575：底下小字分兩段（手機上一段一行，不會被切掉）；其他區塊的插畫都是背景圖，不多放元素
 const art=await pg.evaluate(()=>{ const cs=getComputedStyle(document.documentElement); const bg=(q)=>{ const e=document.querySelector(q); return e ? getComputedStyle(e).backgroundImage : ''; };
   return { parts:[...document.querySelectorAll('#hudBar .hud-c .hud-sub > span')].map(e=>e.textContent), vars:['day','rest','sun','island','drink','top','tabs','strip','footer','pattern'].filter(k=>/^url\("data:image\/svg\+xml,/.test(cs.getPropertyValue('--art-'+k).trim())).length,
     top:/svg/.test(bg('.topbar')), tabs:/svg/.test(bg('.tabs')), head:!document.querySelector('.remind-head') || /svg/.test(bg('.remind-head')), foot:/svg/.test(getComputedStyle(document.querySelector('.content'),'::after').backgroundImage) }; });
 chk(art.parts.join('|')==='4/5 場|本月 6/18' && art.vars===10 && art.top && art.tabs && art.head && art.foot, `小字分兩段、十張插畫都有、頁首／分頁列／今天要打／頁尾都掛上：${JSON.stringify(art)}`);
 await pg.setViewportSize({ width:390, height:844 }); await pg.waitForTimeout(150);
 const cut=await pg.evaluate(()=>[...document.querySelectorAll('#hudBar .hud-sub > span')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent));
 chk(cut.length===0, `手機寬度三格的小字都沒被切掉：${JSON.stringify(cut)}`);
 await pg.setViewportSize({ width:1280, height:900 }); await pg.waitForTimeout(150);
 await pg.click('#hudBar .hud-c'); await pg.waitForTimeout(150);
 chk(await bar.isHidden() && await pg.locator('#hudBar .hud-c').getAttribute('aria-expanded')==='false', '點第三格收起來');
 await pg.click('#hudBar .hud-c'); await pg.waitForTimeout(150);
 chk(await bar.isVisible() && await pg.locator('#hudBar .hud-c').getAttribute('aria-expanded')==='true', '再點一次展開原本那張進度');
 const txt=(await bar.textContent()).replace(/\s+/g,' ');
 chk(/🚗 本週拜訪 ?4 \/ 5 場/.test(txt) && /還差 1 場/.test(txt) && /10\/5–10\/11 去過 2・已排 2/.test(txt) && /本月 6 \/ 18 場/.test(txt) && /這週還有 2 個工作天，每天約到 1 場就趕得上/.test(txt), `畫面：${txt}`);
 // 改目標：每週 4、每月 16 → 達標；設定跟著同步
 await pg.click('#visitGoalBar .vg-edit'); await pg.waitForTimeout(100);
 await pg.fill('#visitGoalBar .vg-in-week','4'); await pg.fill('#visitGoalBar .vg-in-month','16'); await pg.click('#visitGoalBar .vg-editor button'); await pg.waitForTimeout(300);
 const txt2=(await bar.textContent()).replace(/\s+/g,' ');
 const synced=await pg.evaluate(async()=>{ const d=await window.Store.exportAll(); const g=d && d.settings && d.settings['visit-goal'] ? JSON.parse(d.settings['visit-goal'].v) : null; return g ? [String(g.week), String(g.month)] : null; }).catch(()=>null);
 chk(/4 \/ 4 場/.test(txt2) && /達標/.test(txt2) && /本月 6 \/ 16 場/.test(txt2) && !/工作天/.test(txt2) && await bar.evaluate(e=>e.classList.contains('is-met')) && (await pg.locator('#visitGoalBar .vg-editor').count())===0, `改目標後達標：${txt2}`);
 chk(!!synced && (synced[0]==='4' && synced[1]==='16'), `目標存進會同步的設定：${JSON.stringify(synced)}`);
 // 在詳細頁勾「約到拜訪」約明天 → 馬上多一場
 await pg.locator('#cards .card:has-text("文字寫拜訪") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
 await pg.check('#drawerBody .meet-check'); await pg.fill('#drawerBody .logform textarea','老闆說明天可以'); await pg.fill('#drawerBody .logform input[type="date"]','2026-10-08');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(700);
 // 版本 662：超過目標的每一場多一顆更亮的星；總共超過 6 顆改寫「+N」；星星中間沒有那條線
 const over=await pg.evaluate(()=>{ const s=document.querySelector('#hudBar .hud-stars'); const t=(c)=>[...s.querySelectorAll(c)].map(e=>e.textContent).join(''); return { all:s.textContent, extra:t('.is-extra'), sub:document.querySelector('#hudBar .hud-c .hud-sub').textContent, line:getComputedStyle(s,'::before').content, color:getComputedStyle(s.querySelector('.is-extra.is-booked')).webkitTextStrokeColor }; });
 chk(over.all==='★★★★★' && over.extra==='★' && /^5\/4 場/.test(over.sub) && over.line==='none' && over.color==='rgb(255, 243, 196)', `5/4 場：目標 4 顆後面多一顆亮的（已排＝亮框），沒有橫線：${JSON.stringify(over)}`);
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300);
 const txt3=(await bar.textContent()).replace(/\s+/g,' ');
 chk(/5 \/ 4 場/.test(txt3) && /已排 3/.test(txt3) && /本月 7 \/ 16 場/.test(txt3), `勾了約到拜訪馬上算進去：${txt3}`);
 chk((await pg.locator('#hudBar .hud-c .hud-sub').textContent())==='5/4 場・本月 7/16' && /達標/.test(await pg.locator('#hudBar .hud-c small').textContent()), '海報第三格跟著更新、寫達標');
 // 按那一條打開行事曆
 await pg.click('#visitGoalBar .vg-head'); await pg.waitForTimeout(400);
 chk(await pg.locator('#paneCal').isVisible(), '按進度打開行事曆');
 // 手機寬度不破版
 await pg.evaluate(()=>window.switchTab('all')); await pg.setViewportSize({width:390,height:800}); await pg.waitForTimeout(300);
 const w=await pg.evaluate(()=>{ const b=document.querySelector('#visitGoalBar'); return { sw:document.documentElement.scrollWidth, bw:b.getBoundingClientRect().width, hw:document.querySelector('#hudBar').getBoundingClientRect().width }; });
 chk(w.sw<=390 && w.bw<=390 && w.hw<=390, `手機寬度不撐開：${JSON.stringify(w)}`);
 const many=await pg.evaluate(async()=>{ const now=Date.now(); for (const id of ['6','9','10']) { await window.Store.addLog({recordId:id,date:'2026-10-07',text:'約好過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-08',createdAt:now}); await window.Store.setState({recordId:id,nextDate:'2026-10-08',outcome:'contacted',updatedAt:now}); } return true; });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(900);
 const more=await pg.evaluate(()=>({ p:window.visitProgress().week, all:document.querySelector('#hudBar .hud-stars').textContent, w390:0 }));
 chk(more.p===8 && more.all==='★★★★ +4', `8/4 場放不下：目標 4 顆後面寫「+4」：${JSON.stringify(more)}`);
 chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad ? `${bad} 項失敗` : '全部通過'); process.exit(bad?1:0);
})();

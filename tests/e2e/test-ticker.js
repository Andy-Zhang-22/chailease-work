// 戰況跑馬燈（版本 610）：三格海報上面一條；本週已約、今天已打、下一個行程、約好時間的回撥、14 天內談過、得標變多輪流播；
// 點了開那家；內容沒變不重畫（動畫不會一直從頭跑）；詳細頁打開時暫停；減少動態時不動、可以用手指滑；手機不撐破版面
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9794);
const TODAY='2026-10-07';   // 週三
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'2000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=[mk('1','甲山拜訪有限公司'),mk('2','乙水回撥有限公司'),mk('3','丙火趁熱有限公司'),mk('4','丁木得標有限公司'),mk('5','戊土禁止有限公司')];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const run=async(opts,motion)=>{
  const ctx=await br.newContext(opts||{});
  if (motion) await ctx.addInitScript('window.__forceMotion=true');   // 自動化瀏覽器預設不動（hud-art.js AUTO），這裡要看動畫
  await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
    class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  // 得標變多：丁木今年是前兩年平均的 17 倍；禁止推廣的戊土不播
  await ctx.route('**/leads/pcc/surge.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({by:{'20000004':[2026,17000,1000],'20000005':[2026,90000,1000]}})}));
  await ctx.route(/\/leads\/(?!pcc\/surge)/,r=>r.fulfill({status:404,body:''}));
  return ctx;
 };
 const seed=async(pg)=>{
  await pg.goto('http://localhost:9794/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
    const now=Date.now(); const D=86400000;
    await window.Store.addLog({recordId:'1',date:'2026-10-05',text:'約好今天過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-07',meetingArrive:'14:00',createdAt:now-2*D});
    await window.Store.addLog({recordId:'3',date:'2026-10-04',text:'老闆說下週再談',outcome:'contacted',who:'boss',createdAt:now-3*D});
    await window.Store.addLog({recordId:'2',date:'2026-10-07',text:'沒接',outcome:'noanswer',createdAt:now-60000});
    await window.Store.setState({recordId:'1',nextDate:'2026-10-07',outcome:'contacted',updatedAt:now});
    await window.Store.setState({recordId:'2',nextDate:'2026-10-07',outcome:'contacted',remindAt:now+5.5*3600000,updatedAt:now});
    await window.Store.setState({recordId:'3',nextDate:'2026-10-07',outcome:'contacted',lastDate:'2026-10-04',updatedAt:now});
    await window.Store.setState({recordId:'4',nextDate:'2026-11-20',outcome:'contacted',updatedAt:now});
    await window.Store.setState({recordId:'5',nextDate:'2026-11-20',outcome:'blocked',updatedAt:now}); },SEED);
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
  await pg.evaluate(()=>window.Pcc.ensureSurge());
 };
 const ctx=await run({},true);
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await seed(pg);
 // 讓畫面重畫一次，得標變多的資料載完才會進來
 await pg.click('#hudBar .hud-c'); await pg.click('#hudBar .hud-c'); await pg.waitForTimeout(300);
 const t=await pg.evaluate(()=>window.tickerItems());
 const pos=await pg.evaluate(()=>{ const k=document.querySelector('#ticker'); return { visible:!k.hidden, next:k.nextElementSibling.id, first:k.parentElement.firstElementChild===k }; });
 chk(pos.visible && pos.next==='hudBar' && pos.first, `跑馬燈在名單頁最上面、三格海報上面：${JSON.stringify(pos)}`);
 const has=(re)=>t.some((s)=>re.test(s));
 chk(has(/^🗓 本週已約 1 場，還差 4 場達標$/), `本週已約：${JSON.stringify(t)}`);
 chk(has(/^📞 今天已打 1 通，今天要打還有 \d+ 家$/), '今天已打幾通、今天要打還有幾家');
 chk(has(/^🚗 下一個行程：今天 14:00 拜訪 甲山拜訪$/), '下一個行程（今天的、有時間）');
 chk(has(/^⏰ 14:30 約好回撥 乙水回撥$/), '約好時間的回撥');
 chk(has(/^🔥 丙火趁熱 3 天前談過，趁熱回撥$/), '14 天內談過的熱客戶');
 chk(has(/^📊 丁木得標 今年得標是前兩年平均的 17 倍$/) && !has(/戊土/), '得標變多（禁止推廣的不播）');
 // 兩份一樣的內容接在一起跑，第二份對螢幕閱讀器藏起來
 const dom=await pg.evaluate(()=>{ const k=document.querySelector('#ticker'); const tr=k.querySelector('.ticker-track'); const cs=getComputedStyle(tr);
   return { lanes:k.querySelectorAll('.ticker-lane').length, hidden:k.querySelectorAll('.ticker-lane[aria-hidden]').length, anim:cs.animationName, dur:tr.style.getPropertyValue('--tk-dur'), h:k.getBoundingClientRect().height }; });
 chk(dom.lanes===2 && dom.hidden===1 && dom.anim==='tickerRun' && /^\d+s$/.test(dom.dur) && dom.h<=40, `一條 transform 動畫、高度不超過 40：${JSON.stringify(dom)}`);
 // 內容沒變，重畫名單不會重建（動畫不從頭跑）
 await pg.evaluate(()=>{ window.__tk=document.querySelector('#ticker .ticker-track'); });
 await pg.click('#hudBar .hud-c'); await pg.click('#hudBar .hud-c'); await pg.waitForTimeout(200);
 chk(await pg.evaluate(()=>document.querySelector('#ticker .ticker-track')===window.__tk), '內容一樣不重畫');
 // 點了開那家
 await pg.hover('#ticker');
 chk(await pg.evaluate(()=>getComputedStyle(document.querySelector('#ticker .ticker-track')).animationPlayState)==='paused', '滑鼠停在上面就暫停');
 await pg.evaluate(()=>[...document.querySelectorAll('#ticker .ticker-lane:not([aria-hidden]) .ticker-item')].find(b=>/丙火/.test(b.textContent)).click());
 await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300);
 chk(/丙火趁熱/.test(await pg.textContent('#drawerBody h2')), '點熱客戶那則就開那家的詳細頁');
 chk(await pg.evaluate(()=>document.documentElement.classList.contains('is-still') && getComputedStyle(document.querySelector('#ticker .ticker-track')).animationPlayState==='paused'), '詳細頁開著時跑馬燈停住');
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300);
 // 寬螢幕並排（版本 611）：左右兩欄時跑馬燈也在最上面、橫跨兩欄（之前被格線排到兩欄下面）
 await pg.setViewportSize({ width:1600, height:900 }); await pg.evaluate(()=>window.scrollTo(0,0)); await pg.waitForTimeout(200);
 const w=await pg.evaluate(()=>{ const r=(s)=>document.querySelector(s).getBoundingClientRect(); const k=r('#ticker'),h=r('#hudBar'),m=r('#remindBar'),p=r('#paneList');
   return { grid:getComputedStyle(document.querySelector('#paneList')).display, kb:Math.round(k.bottom), ht:Math.round(h.top), mt:Math.round(m.top), side:m.left>h.right, full:Math.round(k.width)>=Math.round(p.width)-1, kt:Math.round(k.top), vh:innerHeight }; });
 chk(w.grid==='grid' && w.side && w.kb<=w.ht && w.kb<=w.mt && w.full && w.kt<w.vh/3, `寬螢幕並排時跑馬燈在兩欄上面、不用捲就看得到：${JSON.stringify(w)}`);
 // 手機：不撐破版面
 await pg.setViewportSize({ width:390, height:844 }); await pg.mouse.move(5,800); await pg.waitForTimeout(200);
 const m=await pg.evaluate(()=>{ const k=document.querySelector('#ticker').getBoundingClientRect(); return { w:k.width, right:k.right, sw:document.documentElement.scrollWidth, h:k.height }; });
 chk(m.right<=390 && m.sw<=390 && m.h<=36, `手機寬度不撐破版面：${JSON.stringify(m)}`);
 // 版本 746（使用者 2026/12/30「火焰怎麼會擋住圖呢」「火焰別放在那，換位置」）：火焰、連擊跟在「今天要打」那行字後面，在大數字上面、不貼在圖上；兩位數、加上連擊也不被切掉、不碰到隔壁那格
 const fk=await pg.evaluate(()=>{ const lab=document.querySelector('#hudBar .hud-a .hud-txt > small'); lab.querySelectorAll('span').forEach((e)=>e.remove()); const s=document.createElement('span'); s.className='fx-streak'; s.innerHTML='<i class="fx-fire"></i><span>18</span><i>天</i>'; const c=document.createElement('span'); c.className='fx-combo'; c.innerHTML='⏰<i> 連擊 ×</i>3'; lab.append(s,c);
   const r=s.getBoundingClientRect(); const q=c.getBoundingClientRect(); const num=document.querySelector('#hudBar .hud-a .hud-txt > b').getBoundingClientRect(); const next=document.querySelector('#hudBar .hud-b .hud-txt > small').getBoundingClientRect(); const bar=document.querySelector('#hudBar').getBoundingClientRect(); const cell=document.querySelector('#hudBar .hud-a'); const cs=getComputedStyle(cell);
   return { above:r.bottom<=num.top+6 && num.top-r.top<34, low:(r.top-bar.top)/bar.height, fire:s.querySelector('.fx-fire').getBoundingClientRect().width, line:Math.abs((r.top+r.bottom)/2-(q.top+q.bottom)/2), free:q.right<=next.left || q.bottom<=next.top+1, whole:cs.overflow==='visible' && cs.clipPath==='none' && q.right<bar.right }; });
 chk(fk.above && fk.low>0.5 && fk.fire>=12 && fk.line<4 && fk.free && fk.whole, `手機：火焰、連擊跟在「今天要打」後面，不擋圖、不碰到隔壁：${JSON.stringify(fk)}`);
 chk(errs.length===0, `沒有錯誤：${errs.join(' | ')}`);
 await ctx.close();
 // 減少動態：不跑，第二份藏起來，可以用手指滑
 const ctx2=await run({ reducedMotion:'reduce' });
 const pg2=await ctx2.newPage({viewport:{width:390,height:844}}); await seed(pg2);
 const r=await pg2.evaluate(()=>{ const k=document.querySelector('#ticker'); return { anim:getComputedStyle(k.querySelector('.ticker-track')).animationName, copy:getComputedStyle(k.querySelector('.ticker-lane[aria-hidden]')).display, ox:getComputedStyle(k.querySelector('.ticker-win')).overflowX }; });
 chk(r.anim==='none' && r.copy==='none' && r.ox==='auto', `減少動態時不動、可以滑：${JSON.stringify(r)}`);
 await ctx2.close();
 await br.close(); srv.close();
 console.log(bad?`${bad} 項失敗`:'全部通過'); process.exit(bad?1:0);
})();

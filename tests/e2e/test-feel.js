// 手感升級（版本 612）：今天要打的公路進度、清空的收工小海報、回頂端、按下去散開一圈；只動外觀，不動誰排在今天
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9833);
const TODAY='2026-10-07';   // 週三
const mk=(i)=>({id:String(i),source:'A.csv',company:`假名第${i}有限公司`,aliases:[],taxId:'300000'+String(10+i),grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-33'+String(10+i),phones:[{digits:'02222233'+String(10+i),ext:'',note:''}],owner:'',keyman:'',industry:'',address:`新北市新莊區中正路${i}號`,city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=Array.from({length:30},(_,i)=>mk(i+1));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const open=async(opts,motion,todayN)=>{
  const ctx=await br.newContext(opts||{});
  if (motion) await ctx.addInitScript('window.__forceMotion=true');
  await ctx.addInitScript('window.__forceRitual=false');
  await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
    class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  await ctx.route(/\/leads\//,r=>r.fulfill({status:404,body:''}));
  const pg=await ctx.newPage(); pg.errs=[]; pg.on('pageerror',e=>pg.errs.push(e.message)); pg.on('dialog',d=>d.accept());
  await pg.goto('http://localhost:9833/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async([r,n])=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
    const now=Date.now();
    for(let i=1;i<=n;i++) await window.Store.setState({recordId:String(i),nextDate:'2026-10-07',outcome:'new',updatedAt:now});
    if(n){ await window.Store.addLog({recordId:'9',date:'2026-10-07',text:'老闆說月底再談',outcome:'contacted',createdAt:now-60000});
      await window.Store.setState({recordId:'9',nextDate:'2026-10-20',outcome:'contacted',lastDate:'2026-10-07',updatedAt:now}); } },[SEED,todayN]);
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
  return { ctx, pg };
 };
 // 一、公路進度：今天要打 3 家、今天已經講過 1 家
 const { ctx, pg }=await open({viewport:{width:1300,height:900}},true,3);
 const road=()=>pg.evaluate(()=>{ const r=document.querySelector('#remindBar .road'); if(!r) return null; const lane=r.querySelector('.road-lane').getBoundingClientRect(); const car=r.querySelector('.road-car svg').getBoundingClientRect();
   return { pct:+r.dataset.pct, txt:r.querySelector('.road-txt').textContent, at:Math.round((car.left-lane.left)/(lane.width-car.width)*100), half:r.querySelector('.road-half').classList.contains('is-hit'), end:r.querySelector('.road-end').classList.contains('is-hit'), after:r.previousElementSibling.className, before:r.nextElementSibling.className }; });
 let r=await road();
 chk(r && r.pct===25 && r.txt==='今天處理 1 家・還剩 3 家' && Math.abs(r.at-25)<=3 && !r.half && !r.end, `處理 1 家、還剩 3 家＝25%，小車在四分之一：${JSON.stringify(r)}`);
 chk(r && /remind-head/.test(r.after) && /remind-list/.test(r.before), '公路在標題下面、清單上面');
 chk(await pg.evaluate(()=>document.querySelectorAll('#remindBar .remind-row').length)===3, '清單照舊 3 家（只動外觀）');
 const done=await pg.evaluate(()=>{ const b=document.querySelector('#remindBar .remind-actions .btn'); return { cls:b.className, txt:b.textContent }; });
 chk(/btn-done/.test(done.cls) && done.txt==='完成', `完成鈕有自己的樣式、字沒變：${JSON.stringify(done)}`);
 // 按下去散開一圈（電話是兩圈）
 await pg.click('#hudBar .hud-cell'); await pg.waitForTimeout(60);
 chk(await pg.evaluate(()=>document.querySelectorAll('.feel-ring').length===2 && document.querySelector('.feel-ring').getAnimations().length===1), '按按鈕從按的那一點散開一圈');
 // 按完成：小車往前開
 await pg.click('#remindBar .btn-done'); await pg.waitForTimeout(1300);
 r=await road();
 chk(r && r.pct===50 && r.txt==='今天處理 2 家・還剩 2 家' && Math.abs(r.at-50)<=3 && r.half && !r.end, `按一次完成＝50%，過半的旗子亮：${JSON.stringify(r)}`);
 chk(await pg.evaluate(()=>!document.querySelector('#dayClear')), '還沒清空不出現收工海報');
 // 二、清空：整塊換成收工小海報
 await pg.click('#remindBar .btn-done'); await pg.waitForTimeout(300); await pg.click('#remindBar .btn-done'); await pg.waitForTimeout(500);
 const c=await pg.evaluate(()=>{ const d=document.querySelector('#dayClear'); return d && { bar:document.querySelector('#remindBar').hidden, prev:d.previousElementSibling.id, title:d.querySelector('.clear-title').textContent, sub:d.querySelector('.clear-sub').textContent, art:/cg\/fx\/clear-(day|dusk|night)\.webp/.test(getComputedStyle(d.querySelector('.clear-art')).backgroundImage), n:document.querySelectorAll('#dayClear').length }; });
 chk(c && c.bar && c.prev==='remindBar' && c.title==='今天的名單清空了' && /今天處理了 4 家/.test(c.sub) && c.art && c.n===1, `清空了換成收工小海報：${JSON.stringify(c)}`);
 await pg.click('#hudBar .hud-c'); await pg.click('#hudBar .hud-c'); await pg.waitForTimeout(200);
 chk(await pg.evaluate(()=>document.querySelectorAll('#dayClear').length)===1, '重畫不會多出一張');
 await pg.click('#dayClear .clear-find'); await pg.waitForTimeout(400);
 chk(await pg.evaluate(()=>document.querySelector('.tab[data-tab="sources"]').classList.contains('is-active') && document.querySelector('#paneList').hidden), '「去找名單」切到找名單');
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 // 三、詳細頁：狀態鈕各有樣式類別
 await pg.click('#paneList article.card'); await pg.waitForSelector('#drawerBody h2');
 const d=await pg.evaluate(()=>({ yes:!!document.querySelector('#drawerBody .chance-btn.chance-is-yes'), no:!!document.querySelector('#drawerBody .chance-btn.chance-is-no'), line:getComputedStyle(document.querySelector('#drawerBody .detail-grid > dt')).borderBottomStyle }));
 chk(d.yes && d.no && d.line==='dashed', `詳細頁狀態鈕與資料列：${JSON.stringify(d)}`);
 // 四、回頂端：捲很長才出現、詳細頁開著時收起來、按了回到最上面
 chk(await pg.evaluate(()=>document.querySelector('#feelTop').hidden), '在最上面時沒有回頂端');
 await pg.evaluate(()=>document.querySelector('#drawer .drawer-close').click()); await pg.waitForTimeout(300);
 await pg.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight)); await pg.waitForTimeout(400);
 const tall=await pg.evaluate(()=>document.documentElement.scrollHeight>window.innerHeight*2.6);
 chk(tall && await pg.evaluate(()=>!document.querySelector('#feelTop').hidden), '捲到很下面出現回頂端');
 await pg.click('#feelTop'); await pg.waitForTimeout(1200);
 chk(await pg.evaluate(()=>window.scrollY===0 && document.querySelector('#feelTop').hidden), '按了回到最上面、鈕收起來');
 chk(pg.errs.length===0, `沒有錯誤：${pg.errs.join(' | ')}`);
 await ctx.close();
 // 五、今天一家都沒處理：不出現收工海報；自動化瀏覽器（沒開動態）不放圈
 const b2=await open({viewport:{width:390,height:844}},false,0);
 chk(await b2.pg.evaluate(()=>document.querySelector('#remindBar').hidden && !document.querySelector('#dayClear')), '今天沒有要打也沒處理過：不出現收工海報');
 await b2.pg.click('#hudBar .hud-cell'); await b2.pg.waitForTimeout(60);
 chk(await b2.pg.evaluate(()=>document.querySelectorAll('.feel-ring').length)===0, '沒開動態時不放圈');
 await b2.ctx.close();
 // 六、手機：公路不撐破版面
 const b3=await open({viewport:{width:390,height:844}},false,3);
 const m=await b3.pg.evaluate(()=>{ const r=document.querySelector('#remindBar .road').getBoundingClientRect(); const e=document.querySelector('#remindBar .road-end').getBoundingClientRect(); const bar=document.querySelector('#remindBar').getBoundingClientRect(); return { sw:document.documentElement.scrollWidth, right:Math.round(Math.max(r.right,e.right)), bar:Math.round(bar.right), h:Math.round(r.height) }; });
 chk(m.sw<=390 && m.right<=m.bar && m.h<=64, `手機寬度不撐破版面：${JSON.stringify(m)}`);
 chk(b3.pg.errs.length===0, `手機沒有錯誤：${b3.pg.errs.join(' | ')}`);
 await b3.ctx.close();
 await br.close(); srv.close();
 console.log(bad?`${bad} 項失敗`:'全部通過'); process.exit(bad?1:0);
})();

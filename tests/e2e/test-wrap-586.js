// 版本 585（使用者 2026/12/20「照你說的做」）：收尾四件事
//   1. 吉祥物：離右邊遠一點不被切到；去背貼紙圈進來的深色背景邊自動修掉（只改顯示）
//   2. 找名單合併頁的關鍵字欄有字就不管篩選（含成立太老、藏起來的），字清掉恢復
//   3. 一次性拿掉兩則不算拜訪的「約到拜訪」（只取消勾，紀錄留著；只跑一次）
//   4. 打完自動接下一通照「今天要打」的先後、過總機小卡
// 版本 586（使用者 2026/12/20「這個會混淆我」「請拿掉」）：中租合約快到期整個拿掉，這裡改成驗它不再出現。
// 全部假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9585);
const TODAY='2026-10-05';   // 週一
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'\ufeff'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const NHI=csv('統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額',[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','2511','金屬結構製造業','108/09/03','202609','02-2960-0000','12000000'],
 ['24908600','宇駿貿易有限公司','新北市板橋區文化路1號','4552','服裝批發業','107/08/14','202609','','3000000'],
 ['44444444','老牌十五年有限公司','新北市新莊區中正路44號','2511','金屬結構製造業','100/01/01','202609','02-2222-3333','20000000']]);
const FAC=csv('統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態',[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','25','金屬製品製造業','108/09/03','202609','02-2960-0000','12000000','金屬模具','有限公司','1']]);
const IDX=(f)=>JSON.stringify({generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],months:12,total:3,withPhone:1,latestYm:'2026/09',files:[{path:f,rows:3}]});
const mk=(id,company,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'',addedDate:'2026-09-01',importedAt:1,...extra});
const SEED=[
  mk('1','甲一有限公司',{owner:'王大明'}),
  mk('2','乙二有限公司',{outcome:'contacted',nextDate:'2026-11-04',lastDate:'2026-08-01',notesRaw:'2026/08/01 本餘 300 萬，合約到期再談'}),   // 中租往來、下次聯絡日＝合約結束（30 天後）→ 版本 586 起不再提早列
  mk('3','丙三有限公司',{outcome:'contacted',lastDate:'2026-09-30'}),   // 5 天前講過話 → 今天要打第一個
  mk('4','丁四有限公司',{outcome:'contacted',nextDate:'2026-12-31',lastDate:'2026-08-01',notesRaw:'2026/08/01 本餘 100 萬'}),   // 中租往來、還很久 → 不提醒
];
const FIX_UID='108fca0c-fdbb-4ed2-8308-6c0b44454fdc', FIX_UID2='01085282-9118-45e0-ba88-7896bd8e548b';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:402,height:880},isMobile:true,hasTouch:true});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt','rate-filter-default']) localStorage.setItem(k,'0'); localStorage.setItem('leads-filters-open','1');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('nhi.csv')}));
 await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NHI}));
 await ctx.route('**/leads/factory/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('factory.csv')}));
 await ctx.route('**/leads/factory/factory.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:FAC}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9585/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async([recs,u1,u2])=>{ await window.Store.saveRecords(recs); const now=Date.now();
   await window.Store.addLog({recordId:'3',date:'2026-09-30',text:'老闆說月底再聊',outcome:'contacted',who:'boss',createdAt:now-90000});
   await window.Store.addLog({recordId:'1',date:'2026-07-01',text:'總機說老闆出國',outcome:'contacted',who:'desk',createdAt:now-80000});
   // 一則只是去收件、卻勾了約到拜訪；一則同 uid 名單但沒勾；一則真的拜訪
   await window.Store.addLog({recordId:'4',uid:u1,date:'2026-10-01',text:'去收件蓋章',outcome:'contacted',meeting:true,meetingDate:'2026-10-01',createdAt:now-70000});
   await window.Store.addLog({recordId:'4',uid:u2,date:'2026-10-01',text:'順路',outcome:'contacted',createdAt:now-60000});
   await window.Store.addLog({recordId:'1',date:'2026-09-20',text:'約好過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-02',createdAt:now-50000});
   for (const r of recs) await window.Store.setState({recordId:r.id,nextDate:r.nextDate,outcome:r.outcome,lastDate:r.lastDate,updatedAt:now});
 },[SEED,FIX_UID,FIX_UID2]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);

 // ── 3. 拿掉不算的約到拜訪 ──
 const v0=await pg.evaluate(()=>window.visitProgress().month);
 const f1=await pg.evaluate(()=>window.visitFixRev585());
 const fx=await pg.evaluate(async(u)=>{ const L=await window.Store.allLogs(); const a=L.find(l=>l.uid===u); const real=L.find(l=>l.recordId==='1'&&l.meeting); return { meet:a.meeting, date:a.meetingDate, text:a.text, real:!!real, pref:localStorage.getItem('visit-fix-rev'), week:window.visitProgress().month }; },FIX_UID);
 const f2=await pg.evaluate(()=>window.visitFixRev585());
 chk(f1===1 && f2===0 && fx.meet===false && fx.date==='' && fx.text==='去收件蓋章' && fx.real && fx.pref==='585' && fx.week===v0-1, `收件那則的約到拜訪拿掉（紀錄文字留著）、真的拜訪不動、本週少一場、只跑一次：${JSON.stringify({v0,f1,f2,...fx})}`);

 // ── 4c. 中租合約快到期已拿掉（版本 586）──
 const ord=await pg.evaluate(()=>window.todayOrder());
 chk(ord.map(x=>x.id).join(',')==='3,1' && !ord.some(x=>x.kind==='expiry'), `今天要打：14 天內談過的 → 其他；中租往來合約快到的不再提早列：${JSON.stringify(ord)}`);
 chk(!/快到期/.test(await pg.textContent('#remindBar')), '提醒列沒有「快到期」');
 chk(await pg.evaluate(()=>!document.querySelector('#oppBar [data-opp="expiry"]')), '名單上方的時機沒有「中租合約快到期」那顆籤');

 // ── 4a. 打完自動接下一通：照今天要打的先後，詳細頁最上面寫還有幾家 ──
 await pg.locator('#remindBar .remind-row:has-text("丙三") .remind-open').click(); await pg.waitForSelector('#drawerBody h2');
 chk(await pg.locator('#drawerBody .next-hint').count()===0, '自己點開的沒有「接著打」那行');
 await pg.click('#drawerBody .who-ask button[data-k="boss"]'); await pg.fill('#drawerBody .logform textarea','老闆說下週再談');
 await pg.click('#drawerBody button:has-text("儲存紀錄")');
 await pg.waitForFunction(()=>/甲一/.test((document.querySelector('#drawerBody h2')||{}).textContent||''),null,{timeout:5000}).catch(()=>{});
 const nx=await pg.evaluate(()=>({ h:document.querySelector('#drawerBody h2').textContent, hint:(document.querySelector('#drawerBody .next-hint')||{}).textContent||'' }));
 chk(/甲一/.test(nx.h) && /今天要打還有 1 家/.test(nx.hint), `存完開的是今天要打的下一家，最上面寫還有幾家：${JSON.stringify(nx)}`);

 // ── 4b. 過總機小卡 ──
 chk(await pg.locator('#drawerBody .desk-card').count()===0, '還沒按誰接的不出小卡');
 await pg.click('#drawerBody .who-ask button[data-k="desk"]');
 const dk=(await pg.textContent('#drawerBody .desk-card')).replace(/\s+/g,' ');
 chk(/過總機小卡/.test(dk) && /麻煩找王大明/.test(dk) && /老闆通常上午還是下午比較會在/.test(dk) && /上次 2026\/07\/01 也是總機／其他人接：總機說老闆出國/.test(dk), `按「總機」出小卡：叫負責人名字、老闆不在那句、上次總機講了什麼：${dk}`);
 await pg.click('#drawerBody .who-ask button[data-k="boss"]');
 chk(await pg.locator('#drawerBody .desk-card').count()===0, '改按老闆，小卡收起來');
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
 await pg.evaluate(()=>{ const d=document.querySelector('#drawer'); if(d && !d.hidden) document.querySelector('#drawer .drawer-close').click(); }); await pg.waitForTimeout(200);

 // ── 2. 找名單合併頁：關鍵字欄有字就不管篩選 ──
 await pg.click('.tab[data-tab="sources"]'); await pg.waitForSelector('#paneMix .mix-card',{timeout:20000}); await pg.waitForTimeout(600);
 const names=async()=>pg.$$eval('#mix-cards .mix-card .card-name',a=>a.map(x=>x.textContent.trim()));
 const n0=await names();
 chk(n0.length===2 && !n0.includes('老牌十五年有限公司'), `平常照舊：成立 15 年以上的不列：${n0.join('|')}`);
 await pg.locator('#mix-fSrc .chip:has-text("新設工廠")').click(); await pg.waitForTimeout(300);
 const n1=await names();
 const typeQ=async(t)=>{ await pg.fill('#mix-q',t); await pg.waitForTimeout(400); };
 await typeQ('宇駿'); const n2=await names();
 await typeQ('老牌'); const n3=await names();
 await typeQ(''); const n4=await names();
 chk(n1.join('|')==='名祿實業有限公司' && n2.join('|')==='宇駿貿易有限公司' && n3.join('|')==='老牌十五年有限公司' && n4.join('|')==='名祿實業有限公司',
   `按了「新設工廠」只剩名祿；搜「宇駿」照樣找得到（篩選不算）、搜「老牌」連成立太老的也找得到；字清掉回到篩選後：${JSON.stringify([n1,n2,n3,n4])}`);

 // ── 1. 吉祥物：修邊、位置 ──
 const mz=await pg.evaluate(async()=>{
   // 假的去背貼紙：透明底、白邊、一圈深灰的「車內背景」、中間橘色的玩偶
   const c=document.createElement('canvas'); c.width=90; c.height=150; const g=c.getContext('2d');
   g.fillStyle='#fff'; g.beginPath(); g.ellipse(45,75,44,74,0,0,7); g.fill();
   g.fillStyle='#262c3c'; g.beginPath(); g.ellipse(45,75,39,69,0,0,7); g.fill();
   g.fillStyle='#e8962c'; g.beginPath(); g.ellipse(45,75,22,50,0,0,7); g.fill();
   const raw=c.toDataURL('image/png');
   const url=await window.mascotShownUrl(raw);
   const im=new Image(); im.src=url; await im.decode(); const d=document.createElement('canvas'); d.width=im.naturalWidth; d.height=im.naturalHeight; const h=d.getContext('2d'); h.drawImage(im,0,0);
   const px=(x,y)=>[...h.getImageData(x,y,1,1).data];
   const cx=d.width>>1, cy=d.height>>1;
   let dark=0; const id=h.getImageData(0,0,d.width,d.height).data; for(let i=0;i<id.length;i+=4) if(id[i+3]>200 && id[i]<80 && id[i+1]<80 && id[i+2]<100) dark++;
   // 圈得很貼、邊上都是玩偶自己的顏色：不動
   const c2=document.createElement('canvas'); c2.width=60; c2.height=60; const g2=c2.getContext('2d'); g2.fillStyle='#fff'; g2.beginPath(); g2.arc(30,30,29,0,7); g2.fill(); g2.fillStyle='#e8962c'; g2.beginPath(); g2.arc(30,30,25,0,7); g2.fill();
   const raw2=c2.toDataURL('image/png'); const url2=await window.mascotShownUrl(raw2);
   localStorage.setItem('mascot-photo',raw); window.renderMascot(); await new Promise(r=>setTimeout(r,300));
   const m=document.querySelector('#mascot');
   return { changed:url!==raw, w:d.width, h:d.height, center:px(cx,cy), dark, same:url2===raw2, stored:localStorage.getItem('mascot-photo')===raw, shown:((i)=>i.src!==raw && Math.abs(i.naturalWidth/i.naturalHeight-d.width/d.height)<0.05)(m.querySelector('img')), right:getComputedStyle(m).right };
 });
 chk(mz.changed && mz.dark===0 && mz.center[0]>200 && mz.center[3]===255 && mz.w<90 && mz.same, `去背貼紙的深色背景邊清掉、玩偶留著、貼紙變小；圈得很貼的不動：${JSON.stringify(mz)}`);
 chk(mz.stored && mz.shown && mz.right==='24px', `存著的原圖不動、頁首顯示修過的那張；手機離右邊 24px（版本 593，晃的時候不會甩出螢幕、不壓到框）：${JSON.stringify({stored:mz.stored,shown:mz.shown,right:mz.right})}`);
 // 版本 593：被玩偶圍起來的那塊背景（兩腿中間）也清掉；眼睛那種小黑點留著
 const hole=await pg.evaluate(async()=>{
   const c=document.createElement('canvas'); c.width=90; c.height=150; const g=c.getContext('2d');
   g.fillStyle='#fff'; g.beginPath(); g.ellipse(45,75,44,74,0,0,7); g.fill();
   g.fillStyle='#262c3c'; g.beginPath(); g.ellipse(45,75,39,69,0,0,7); g.fill();
   g.fillStyle='#e8962c'; g.beginPath(); g.ellipse(45,75,26,56,0,0,7); g.fill();
   g.fillStyle='#262c3c'; g.fillRect(39,90,12,26); g.fillRect(36,50,3,3); g.fillRect(51,50,3,3);
   const url=await window.mascotShownUrl(c.toDataURL('image/png'));
   const im=new Image(); im.src=url; await im.decode(); const d=document.createElement('canvas'); d.width=im.naturalWidth; d.height=im.naturalHeight; const h=d.getContext('2d'); h.drawImage(im,0,0);
   const id=h.getImageData(0,0,d.width,d.height).data; let dark=0, clear=0;
   for(let i=0;i<id.length;i+=4){ if(id[i+3]>200 && id[i]<80 && id[i+1]<80 && id[i+2]<100) dark++; }
   return { dark };
 });
 chk(hole.dark>0 && hole.dark<=18, `被玩偶圍起來的那塊深色背景清掉、兩顆小眼睛留著：${JSON.stringify(hole)}`);

 chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
 console.log(bad?`失敗 ${bad} 項`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

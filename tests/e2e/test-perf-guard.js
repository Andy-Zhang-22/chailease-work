// 版本 618（全系統查錯）：畫面效能的幾條底線，之後再加特效、插畫時不小心踩到會被這支擋下來
// 1. 一直在跑的動畫不能動到會重排版面的屬性（left／top／width…），只能動 transform、opacity 這類
// 2. 名單頁上方的三格海報、小車、跑馬燈捲出畫面後，裡面的動畫要停；捲回來繼續
// 3. 篩選面板滑出來時，後面的頁面先不動（跟詳細頁一樣）
// 4. 連續重畫名單不會一直上網抓標案索引檔
// 5. 手機上輸入框字級至少 16px（不然 iPhone 點進去畫面會自動放大）
// 6. 離線快取：同一個檔換了版本號，只留最新抓到的那一份
// 7. 找名單合併頁問「這家藏起來了嗎」同一輪只讀一次 localStorage
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9972);
const TODAY='2026-12-24';
const mk=(i,o)=>Object.assign({id:`r${i}`,source:'A.csv',company:`範例${String(i).padStart(3,'0')}有限公司`,aliases:[],taxId:'',grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],lastDate:null,nextDate:null,addedDate:null,importedAt:1},o||{});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:800},timezoneId:'Asia/Taipei'});
 await ctx.addInitScript(`{ window.__forceMotion=true; const real=Date; const t0=real.now(); const base=new real('${TODAY}T10:00:00+08:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(base+(real.now()-t0)); else super(...a); } static now(){ return base+(real.now()-t0); } } Date=D; }`);
 let pccHits=0;
 await ctx.route('**/leads/**',(r)=>{ if(/leads\/pcc\/index\.json/.test(r.request().url())) pccHits+=1; return r.fulfill({status:404,body:''}); });
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9972/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({recs,today})=>{ await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('auto-rebalance','0');
   const now=Date.now(); for (let i=0;i<8;i+=1) await window.Store.setState({recordId:`r${i}`,nextDate:today,updatedAt:now,fieldAt:{nextDate:now}}); },
   {recs:Array.from({length:120},(_,i)=>mk(i)),today:TODAY});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(2500);

 // 1. 無限循環的動畫只能動不會重排版面的屬性
 const layoutAnims=await pg.evaluate(()=>{ const BAD=['left','top','right','bottom','width','height','margin','marginLeft','marginTop','padding'];
   return document.getAnimations().filter((a)=>{ const t=a.effect&&a.effect.getTiming?a.effect.getTiming():{}; return t.iterations===Infinity; })
     .map((a)=>{ const kf=a.effect.getKeyframes(); const hit=BAD.filter((p)=>kf.some((k)=>k[p]!==undefined)); return hit.length?`${a.animationName||'?'}:${hit.join('/')}`:''; }).filter(Boolean); });
 chk(layoutAnims.length===0, `一直在跑的動畫沒有動到會重排版面的屬性：${JSON.stringify([...new Set(layoutAnims)])}`);
 const total=await pg.evaluate(()=>document.getAnimations().filter((a)=>a.playState==='running').length);
 chk(total>0, `（有開動態：名單頁在最上面時有 ${total} 個動畫在跑）`);
 const car=await pg.evaluate(()=>{ const b=document.querySelector('#remindBar'); return { shown:b&&!b.hidden, w:b?b.style.getPropertyValue('--bar-w'):'' }; });
 chk(!car.shown || /^\d+px$/.test(car.w), `小車知道「今天要打」那一框多寬（--bar-w＝${car.w}）`);

 // 2. 捲出畫面就停、捲回來繼續
 const runIn=()=>pg.evaluate(()=>{ const hosts=['#hudBar','#remindBar','#ticker'].map((s)=>document.querySelector(s)).filter(Boolean);
   return document.getAnimations().filter((a)=>a.playState==='running' && a.effect && a.effect.target && hosts.some((h)=>h.contains(a.effect.target))).length; });
 const top0=await runIn();
 const gone=await pg.evaluate(async()=>{ window.scrollTo(0, document.body.scrollHeight); await new Promise((r)=>setTimeout(r,500)); const h=document.querySelector('#hudBar'); return h.getBoundingClientRect().bottom<0; });
 const down=await runIn();
 await pg.evaluate(async()=>{ window.scrollTo(0,0); await new Promise((r)=>setTimeout(r,500)); });
 const back=await runIn();
 chk(gone, '（名單夠長，捲到底時三格海報已經不在畫面上）');
 chk(top0>0 && down===0 && back>0, `三格海報、小車、跑馬燈：在畫面上 ${top0} 個動畫在跑，捲出畫面 ${down} 個，捲回來 ${back} 個`);

 // 3. 篩選面板滑出來：後面先不動；收起來恢復（用手機寬度，面板才是蓋上來的）
 await pg.setViewportSize({width:390,height:780}); await pg.waitForTimeout(400);
 await pg.click('#btnFilters'); await pg.waitForTimeout(400);
 const f1=await pg.evaluate(()=>({ open:document.querySelector('#filters').classList.contains('is-open'), still:document.documentElement.classList.contains('is-still') }));
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
 const f2=await pg.evaluate(()=>({ open:document.querySelector('#filters').classList.contains('is-open'), still:document.documentElement.classList.contains('is-still') }));
 chk(f1.open && f1.still && !f2.open && !f2.still, `篩選面板打開時後面不動、收起來恢復：${JSON.stringify({f1,f2})}`);

 // 5. 手機上輸入框字級
 await pg.evaluate(()=>window.switchTab('all')); await pg.locator('#cards .card .card-name').first().click(); await pg.waitForSelector('#drawerBody .logform textarea');
 const small=await pg.evaluate(()=>[...document.querySelectorAll('#drawerBody textarea, #drawerBody .logform input[type="date"], #search')].filter((n)=>n.offsetParent).map((n)=>({ tag:n.tagName+(n.id?`#${n.id}`:''), px:parseFloat(getComputedStyle(n).fontSize) })).filter((x)=>x.px<16));
 chk(small.length===0, `手機寬度下看得到的輸入框字級都有 16px：${JSON.stringify(small)}`);
 await pg.evaluate(()=>{ const b=document.querySelector('#drawer .drawer-close'); if(b) b.click(); });
 await pg.setViewportSize({width:1300,height:800}); await pg.waitForTimeout(300);

 // 4. 連續重畫不會一直抓標案索引檔
 const before=pccHits;
 await pg.evaluate(async()=>{ const s=document.querySelector('#search'); for (let i=0;i<10;i+=1){ s.value=`範例0${i}`; s.dispatchEvent(new Event('input',{bubbles:true})); await new Promise((r)=>setTimeout(r,180)); } s.value=''; s.dispatchEvent(new Event('input',{bubbles:true})); await new Promise((r)=>setTimeout(r,300)); });
 chk(pccHits-before<=1, `搜尋打了 10 個字（重畫 10 次以上）：標案索引檔只多抓 ${pccHits-before} 次`);

 // 7. 「這家藏起來了嗎」同一輪只讀一次 localStorage
 const reads=await pg.evaluate(()=>{ const orig=Storage.prototype.getItem; let n=0; Storage.prototype.getItem=function(k){ if(/^src-hidden-tax/.test(k)) n+=1; return orig.call(this,k); };
   window.srcHide('22222222'); n=0; let hit=0; for (let i=0;i<5000;i+=1){ if(window.srcHidden(i===7?'22222222':'33333333')) hit+=1; } Storage.prototype.getItem=orig; return { n, hit }; });
 chk(reads.hit===1 && reads.n<=4, `問 5,000 家只讀了 ${reads.n} 次 localStorage，答案照樣對（藏的那 1 家認得出來：${reads.hit}）`);
 const fresh=await pg.evaluate(async()=>{ await new Promise((r)=>setTimeout(r,30)); window.srcUnhide('22222222'); return window.srcHidden('22222222'); });
 chk(fresh===false, '放回來之後馬上問得到新的答案');

 // 6. 離線快取只留最新一份
 const sw=await pg.evaluate(async()=>{ if(!('serviceWorker' in navigator)) return null; await navigator.serviceWorker.ready; return true; });
 if (sw) {
   await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
   const c=await pg.evaluate(async()=>{ if(!navigator.serviceWorker.controller) return { ctl:false };
     for (const v of ['t1','t2','t3']) { await fetch(`assets/js/money-input.js?v=${v}`).then((r)=>r.text()); await new Promise((r)=>setTimeout(r,250)); }
     await new Promise((r)=>setTimeout(r,500));
     const cache=await caches.open('shell-v1'); const keys=(await cache.keys()).map((k)=>k.url).filter((u)=>/money-input\.js/.test(u));
     const all=(await cache.keys()).map((k)=>new URL(k.url).pathname); const dup=all.filter((p,i)=>all.indexOf(p)!==i);
     return { ctl:true, keys:keys.map((u)=>u.split('?')[1]||''), dup:[...new Set(dup)] }; });
   chk(c.ctl, 'service worker 接手了');
   chk(c.ctl && c.keys.length===1 && c.keys[0]==='v=t3', `同一個檔換三個版本號，快取裡只留最新的一份：${JSON.stringify(c.keys)}`);
   chk(c.ctl && c.dup.length===0, `快取裡沒有同一個檔存兩份的：${JSON.stringify(c.dup)}`);
 }

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})();

// 版本 588（使用者 2026/12/20「都做」五項外觀＋「GTA6的沈浸感很強，你有辦法做嗎」選了今日任務、街景隨時間變）：
//   行事曆旅遊手帳、頁首真實天氣（測試直接指定，不連網）、找名單尋寶地圖（旗子、攤開地圖的載入）、寬螢幕並排、
//   今日任務完成字卡、三格海報裡的小街與傍晚亮燈。全部假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9601);
const TODAY='2026-10-05';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'\ufeff'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const NHI=csv('統編,名稱,地址,行業代號,行業,成立日期,投保年月,電話,資本額',[
 ['54867253','名祿實業有限公司','新北市新莊區中正路100號','2511','金屬結構製造業','108/09/03','202609','02-2960-0000','12000000']]);
const IDX=(f)=>JSON.stringify({generatedAt:'2026-10-02T20:00:00.000Z',cities:['新北市'],months:12,total:1,withPhone:1,latestYm:'2026/09',files:[{path:f,rows:1}]});
const mk=(id,company,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'2026-10-05',lastDate:'',addedDate:'2026-09-01',...extra});
const SEED=[mk('1','甲一有限公司'),mk('2','乙二有限公司'),mk('3','丙三有限公司')];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const mkCtx=async(opt,init)=>{ const ctx=await br.newContext(opt);
   await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
     class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
   await ctx.addInitScript(()=>{try{for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');}catch(e){}});
   if (init) await ctx.addInitScript(init);
   await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
   await ctx.route('**/leads/nhi/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX('nhi.csv')}));
   await ctx.route('**/leads/nhi/nhi.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:NHI}));
   let net=0; await ctx.route('**/api.open-meteo.com/**',r=>{ net++; r.fulfill({status:200,contentType:'application/json',body:'{"current":{"weather_code":61,"precipitation":1.2}}'}); });
   const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
   await pg.goto('http://localhost:9601/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
   await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); const now=Date.now();
     await window.Store.addLog({recordId:'1',date:'2026-10-01',text:'約好週一',outcome:'contacted',meeting:true,meetingDate:'2026-10-05',meetingArrive:'09:00',createdAt:now-90000});
     await window.Store.addLog({recordId:'1',date:'2026-10-05',text:'見到老闆',outcome:'contacted',createdAt:now-10000});   // 去過了
     await window.Store.addLog({recordId:'2',date:'2026-10-02',text:'約好下午',outcome:'contacted',meeting:true,meetingDate:'2026-10-05',meetingArrive:'15:00',createdAt:now-80000});
     await window.Store.addLog({recordId:'3',date:'2026-10-02',text:'老闆說月底',outcome:'contacted',createdAt:now-70000});
     for (const r of recs) await window.Store.setState({recordId:r.id,nextDate:r.nextDate,outcome:r.outcome,lastDate:r.lastDate,updatedAt:now});
   },SEED);
   await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
   return { ctx, pg, errs, net:()=>net };
 };

 // ── 手機 ──
 const A=await mkCtx({viewport:{width:402,height:880},isMobile:true,hasTouch:true});
 const pg=A.pg;
 // 天氣：代碼對得上；指定下雨 → 頁首下雨絲、吉祥物撐傘；晴天全部收掉；自動化瀏覽器不連網
 const w=await pg.evaluate(async()=>{ const W=window.Weather; const k=[W.kindOf(0,0),W.kindOf(3,0),W.kindOf(61,0.6),W.kindOf(1,0.6),W.kindOf(95,0),W.kindOf(51,0.1),W.kindOf(61,0),W.kindOf(1,0.2),W.kindOf(61,0.3)].join(',');
   window.__weather='rain'; await W.refresh(); const r=document.documentElement;
   const rain={ kind:r.dataset.weather, drops:document.querySelectorAll('.topbar .wx .wx-drop').length, umb:getComputedStyle(document.querySelector('#mascot .mascot-fig')||document.querySelector('#mascot'),'::before').backgroundImage.slice(0,22) + '|' + (/umbrella\.webp/.test(getComputedStyle(document.querySelector('#mascot .mascot-fig')||document.querySelector('#mascot'),'::before').backgroundImage) ? 'umbrella.webp' : '') };
   window.__weather='clear'; await W.refresh(); const clear={ kind:r.dataset.weather||'', wx:document.querySelectorAll('.topbar .wx').length };
   return { k, rain, clear }; });
 chk(w.k==='clear,cloud,rain,rain,storm,cloud,cloud,cloud,rain', `天氣代碼：晴、陰、雨、算出 0.5 毫米以上算雨、雷雨；毛毛雨／沒量到雨／只有一點點當多雲（版本 665）：${w.k}`);
 chk(w.rain.kind==='rain' && w.rain.drops>=12 && /^url\("data:image\/svg|umbrella\.webp/.test(w.rain.umb) /* 版本 661：傘換成算出來的寫實圖 */, `下雨：頁首有雨絲、吉祥物撐傘：${JSON.stringify(w.rain)}`);
 chk(w.clear.kind==='' && w.clear.wx===0, `晴天：雨和雲都收掉：${JSON.stringify(w.clear)}`);
 chk(A.net()===0, `自動化瀏覽器不連天氣網站：${A.net()} 次`);

 // 傍晚亮燈、夜色、三格海報的小街
 const d=await pg.evaluate(()=>{ const W=window.Weather; const at=(h,m)=>W.duskOf(new Date(2026,9,5,h,m||0));
   return { v:[at(12),at(16,30),at(17,30),at(18,30),at(23),at(5,45),at(7)].map(x=>+x.toFixed(2)).join(','), night:window.Effects.skyOf(new Date(2026,9,5,20)),
     streets:document.querySelectorAll('#hudBar .hud-cell > .street').length, lanes:document.querySelectorAll('#hudBar .street .st-lane').length, lamp:getComputedStyle(document.querySelector('#hudBar .st-lamp')).backgroundImage.slice(0,22) + '|' + (/umbrella\.webp/.test(getComputedStyle(document.querySelector('#mascot .mascot-fig')||document.querySelector('#mascot'),'::before').backgroundImage) ? 'umbrella.webp' : '') }; });
 chk(d.v==='0,0,0.5,1,1,0.5,0' && d.night==='night', `16:30 起燈慢慢亮、18:30 全亮、清晨慢慢關；晚上 7 點後夜色：${d.v}／${d.night}`);
 chk(d.streets===3 && d.lanes>=5 && /^url\("data:image\/svg/.test(d.lamp), `三格海報每格一條小街（路燈、車、機車、路人）：${JSON.stringify(d)}`);
 await pg.evaluate(async()=>{ await window.Store.addLog({recordId:'3',date:'2026-10-05',text:'沒接',outcome:'noanswer',createdAt:Date.now()}); await window.reloadRecords(); window.switchTab('all'); window.Weather.street(); }); await pg.waitForTimeout(500);
 chk(await pg.evaluate(()=>document.querySelectorAll('#hudBar .hud-cell > .street').length)===3, '海報重畫後小街還在、不會重複');

 // 行事曆旅遊手帳：今天兩場，一張去過蓋章
 await pg.click('button:has-text("行事曆")'); await pg.waitForSelector('.jr-strip');
 const j=await pg.evaluate(()=>{ const c=[...document.querySelectorAll('.jr-strip .jr-card')]; return { n:c.length, done:c.filter(x=>x.classList.contains('is-done')).map(x=>x.textContent.replace(/\s+/g,'')), stamp:document.querySelectorAll('.jr-strip .jr-stamp').length, img:c.every(x=>/card\/(balloon|boat|isle|car|palm|city)-(day|dusk|night)\.webp/.test(x.querySelector('.jr-photo').style.backgroundImage)), pics:new Set(c.map(x=>x.querySelector('.jr-photo').style.backgroundImage)).size, kind:c.map(x=>x.querySelector('.jr-kind').textContent).join('|') }; });
 chk(j.n===2 && j.stamp===1 && /甲一/.test(j.done[0]||'') && /到此一遊10\/05/.test(j.done[0]||'') && j.img && j.pics===2 && /拜訪/.test(j.kind), `行程小卡（版本 671 換成清楚的照片）：每場一張不一樣的照片、標這趟是什麼、去過的蓋「到此一遊」：${JSON.stringify(j)}`);
 await pg.click('.jr-strip .jr-card:not(.is-done)'); await pg.waitForSelector('.drawer-panel .detail-head');
 chk(/乙二/.test(await pg.textContent('.drawer-panel .detail-head')), '點照片框打開那一家');
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);

 // 找名單：旗子與說明、載入像攤開地圖
 await pg.click('button:has-text("名單池")'); await pg.waitForSelector('#mix-cards .mix-card',{timeout:30000});
 const m=await pg.evaluate(()=>({ legend:document.querySelectorAll('.mix-legend .mix-flag').length, flags:document.querySelectorAll('#mix-cards .mix-card .card-top .mix-flags .mix-flag').length }));
 chk(m.legend===5 && m.flags>=1, `尋寶地圖：每家插旗子、上面有旗子顏色說明：${JSON.stringify(m)}`);
 const f=await pg.evaluate(async()=>{ const l=document.createElement('div'); l.className='leads-loading'; l.hidden=true; document.querySelector('#paneMix').append(l); l.hidden=false; await new Promise(r=>setTimeout(r,50)); const s=l.previousElementSibling; return { scene:!!(s&&s.classList.contains('load-scene')), folds:s?s.querySelectorAll('.ls-fold').length:0 }; });
 chk(f.scene && f.folds===4, `載入中先是四摺的藏寶圖：${JSON.stringify(f)}`);
 chk(!A.errs.length, `手機沒有錯誤：${A.errs.join(' | ')}`);
 await A.ctx.close();

 // ── 今日任務：約到拜訪＝任務完成（儀式要打開 __forceRitual） ──
 const B=await mkCtx({viewport:{width:402,height:880},isMobile:true,hasTouch:true}, ()=>{ window.__forceRitual=true; });
 await B.pg.waitForSelector('.rt-sheet.is-open',{timeout:8000});
 const op=await B.pg.evaluate(()=>({ head:document.querySelector('.rt-sheet .rt-head b').textContent, cls:document.querySelector('.rt-sheet .rt-head b').className }));
 chk(/今日任務/.test(op.head) && op.cls==='rt-mission', `開工字卡是「今日任務」：${JSON.stringify(op)}`);
 await B.pg.keyboard.press('Escape'); await B.pg.waitForTimeout(500);
 await B.pg.evaluate(()=>window.Rituals.ticket({company:'丁四',date:'2026-10-08',time:'10:00'})); await B.pg.waitForTimeout(300);
 const dn=await B.pg.evaluate(()=>{ const b=document.querySelector('.rt-done-band'); return b ? b.textContent : ''; });
 chk(/任務完成/.test(dn) && /約到 丁四/.test(dn) && /獎勵：票根 No\.\d{3}/.test(dn), `約到拜訪先跳大字「任務完成」和獎勵：${dn}`);
 await B.pg.waitForTimeout(2000);
 chk(await B.pg.evaluate(()=>!document.querySelector('.rt-done') && !!document.querySelector('.rt-print .rt-ticket')), '任務完成字卡收掉後印票根');
 chk(!B.errs.length, `今日任務沒有錯誤：${B.errs.join(' | ')}`);
 await B.ctx.close();

 // ── 寬螢幕：三格海報和今天要打並排；窄的照舊 ──
 const C=await mkCtx({viewport:{width:1440,height:900}});
 const wd=await C.pg.evaluate(()=>{ const h=document.querySelector('#hudBar').getBoundingClientRect(); const r=document.querySelector('#remindBar').getBoundingClientRect(); return { side:r.left>h.right-2 && Math.abs(r.top-h.top)<12, hw:Math.round(h.width), rw:Math.round(r.width) }; });
 chk(wd.side && wd.rw>wd.hw, `1440 寬：海報在左、今天要打在右並排：${JSON.stringify(wd)}`);
 await C.pg.setViewportSize({width:1100,height:900}); await C.pg.waitForTimeout(200);
 const nw=await C.pg.evaluate(()=>{ const h=document.querySelector('#hudBar').getBoundingClientRect(); const r=document.querySelector('#remindBar').getBoundingClientRect(); return r.top>h.bottom-2; });
 chk(nw, '1100 寬：今天要打照舊在海報下面');
 chk(!C.errs.length, `寬螢幕沒有錯誤：${C.errs.join(' | ')}`);
 await C.ctx.close();

 console.log(bad?`失敗 ${bad} 項`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

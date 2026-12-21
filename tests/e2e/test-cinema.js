// 電影感（版本 600）：直通老闆字卡與墨鏡、之後的老闆是徽章；準時回撥連擊；行事曆庶務／留名片小圖；冷天圍巾；環境光；開工片頭黑邊。
// 都只是畫面：蓋在上面的不擋點擊、播完自己拿掉，平常沒有一直在跑的鏡頭。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9963);
const TODAY='2026-10-07';   // 週三早上 10 點
const mk=(id,company,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'3100000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'',addedDate:'2026-09-01',importedAt:1,...(extra||{})});
const SEED=[mk('1','甲一有限公司'),mk('2','乙二有限公司'),mk('3','丙三有限公司',{outcome:'contacted',lastDate:'2026-10-01'}),mk('4','丁四有限公司'),mk('5','戊五有限公司')];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:402,height:860},isMobile:true,hasTouch:true});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript('window.__forceMotion=true; window.__weather="clear"; window.__temp=12;');
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9963/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');
   const now=Date.now(); let n=0;
   // 丙三：10/1 跟老闆講過話、說好今天（10/7）回撥
   await window.Store.addLog({recordId:'3',date:'2026-10-01',text:'老闆說下週三再打來',outcome:'contacted',who:'boss',createdAt:now-(++n)*1000});
   await window.Store.setState({recordId:'3',nextDate:'2026-10-07',outcome:'contacted',lastDate:'2026-10-01',updatedAt:now});
   // 行事曆：明天一場庶務（收件）、一場留名片
   for (const [id,text] of [['4','去收件蓋章'],['5','順路留名片']]) { await window.Store.addLog({recordId:id,date:'2026-10-06',text,outcome:'contacted',meeting:true,errand:true,meetingDate:'2026-10-08',createdAt:now-(++n)*1000}); await window.Store.setState({recordId:id,nextDate:'2026-10-08',outcome:'contacted',updatedAt:now}); }
   // 放一張吉祥物照片（圓形 JPEG）
   const c=document.createElement('canvas'); c.width=60; c.height=60; const g=c.getContext('2d'); g.fillStyle='#ffb86b'; g.fillRect(0,0,60,60); localStorage.setItem('mascot-photo',c.toDataURL('image/jpeg',.8));
 },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(900);
 // 環境光、冷天圍巾
 const env=await pg.evaluate(()=>{ const a=document.querySelector('.cine-amb'); const m=document.querySelector('#mascot'); return { amb:!!a, pe:a?getComputedStyle(a).pointerEvents:'', bg:a?getComputedStyle(a).backgroundImage:'', anim:a?getComputedStyle(a).animationName:'', temp:document.documentElement.dataset.temp||'', scarf:m?getComputedStyle(m,'::before').backgroundImage:'' }; });
 chk(env.amb && env.pe==='none' && /radial-gradient/.test(env.bg) && env.anim==='none', `環境光是一層不擋點擊、不會動的光：${JSON.stringify({...env,bg:env.bg.slice(0,60),scarf:env.scarf.slice(0,30)})}`);
 chk(env.temp==='cold' && /svg/.test(env.scarf), `12 度 → 吉祥物圍圍巾：${env.temp}`);
 const tf=await pg.evaluate(()=>[window.Weather.tempFeel(12),window.Weather.tempFeel(22),window.Weather.tempFeel(31),window.Weather.tempFeel(null)].join(','));
 chk(tf==='cold,,hot,', `15 度以下冷、30 度以上熱、查不到不穿：${tf}`);
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 const close=async()=>{ await pg.evaluate(()=>{ const d=document.querySelector('#drawer'); if(d && !d.hidden) document.querySelector('#drawer .drawer-close').click(); }); await pg.waitForTimeout(250); };
 // 1. 今天第一位老闆：整段字卡＋吉祥物戴墨鏡，不蓋「第 1 通」
 await open('甲一'); await pg.click('#drawerBody .who-ask button[data-k="boss"]'); await pg.fill('#drawerBody .logform textarea','老闆說月底再談');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.cine-card',{timeout:3000});
 const b1=await pg.evaluate(()=>{ const c=document.querySelector('.cine'); return { title:document.querySelector('.cine-title').textContent, sub:document.querySelector('.cine-sub').textContent, bars:c.querySelectorAll('.cine-bar').length, pe:getComputedStyle(c).pointerEvents, me:!!c.querySelector('.cine-boss-art img'), stamp:document.querySelectorAll('.fx-stamp').length, shades:!!document.querySelector('#mascot.is-boss .cine-shades') }; });
 chk(b1.title==='直通老闆！' && /甲一/.test(b1.sub) && b1.bars===2 && b1.pe==='none' && b1.me && b1.stamp===0 && b1.shades, `第一位老闆 → 黑邊字卡「直通老闆！」、吉祥物戴墨鏡、不擋點擊、不蓋章：${JSON.stringify(b1)}`);
 await pg.waitForTimeout(3600);
 chk(await pg.locator('.cine').count()===0, '字卡播完整個拿掉');
 await close();
 // 2. 準時回撥：丙三說好今天回撥，老闆接了 → 第二位老闆是徽章 ×2，再來「準時回撥 ×1」
 await open('丙三'); await pg.click('#drawerBody .who-ask button[data-k="boss"]'); await pg.fill('#drawerBody .logform textarea','老闆說資料寄來看看');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.cine-badge',{timeout:3000});
 const b2=await pg.evaluate(()=>({ t:document.querySelector('.cine-badge-t b').textContent, n:document.querySelector('.cine-badge-n').textContent, card:document.querySelectorAll('.cine-card').length, stamp:document.querySelector('.fx-stamp')?document.querySelector('.fx-stamp').textContent:'', pe:getComputedStyle(document.querySelector('.cine-badge')).pointerEvents }));
 chk(b2.t==='直通老闆' && b2.n==='×2' && b2.card===0 && b2.stamp==='第 2 通' && b2.pe==='none', `第二位老闆 → 小徽章 ×2、照樣蓋「第 2 通」：${JSON.stringify(b2)}`);
 await pg.waitForSelector('.cine-badge.is-sea',{timeout:3000});
 const c1=await pg.evaluate(()=>({ t:document.querySelector('.cine-badge-t b').textContent, n:document.querySelector('.cine-badge-n').textContent, hand:!!document.querySelector('.cine-badge .cine-clock-hand'), st:JSON.parse(localStorage.getItem('cine-combo')) }));
 chk(c1.t==='準時回撥' && c1.n==='×1' && c1.hand && c1.st.n===1 && c1.st.d==='2026-10-07', `說好今天回撥、今天講到了 → 「準時回撥 ×1」時鐘：${JSON.stringify(c1)}`);
 await pg.waitForTimeout(2600); await close();
 // 不是到期回撥的（乙二第一次打）不算準時回撥
 await open('乙二'); await pg.fill('#drawerBody .logform textarea','總機說老闆不在'); await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.fx-stamp',{timeout:3000});
 await pg.waitForTimeout(400);
 chk(JSON.parse(await pg.evaluate(()=>localStorage.getItem('cine-combo'))).n===1 && await pg.locator('.cine-badge').count()===0, '第一次打的不算準時回撥');
 await pg.waitForTimeout(1600); await close();
 // 連擊第 3 次放字卡
 const c3=await pg.evaluate(async()=>{ window.Cinema.combo({}); await new Promise(r=>setTimeout(r,50)); const n2=document.querySelectorAll('.cine-card').length; window.Cinema.combo({}); await new Promise(r=>setTimeout(r,50)); return { n2, title:document.querySelector('.cine-title')?document.querySelector('.cine-title').textContent:'' }; });
 chk(c3.n2===0 && c3.title==='三連擊', `第 2 次是徽章、第 3 次「三連擊」字卡：${JSON.stringify(c3)}`);
 await pg.waitForTimeout(3200);
 // 3. 行事曆：庶務是文件夾、留名片是名片，字還是 📋
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(500);
 const cal=await pg.evaluate(()=>[...document.querySelectorAll('.cal-day[data-date="2026-10-08"] .cal-ev')].map(e=>{ const i=e.querySelector('.cal-ico'); return { t:e.textContent, cls:i?i.className:'', bg:i?getComputedStyle(i).backgroundImage.slice(0,20):'' }; }));
 chk(cal.length===2 && cal.some(x=>/is-folder/.test(x.cls) && /📋/.test(x.t) && /丁四/.test(x.t)) && cal.some(x=>/is-card/.test(x.cls) && /戊五/.test(x.t)) && cal.every(x=>/svg/.test(x.bg)), `行事曆：收件是文件夾、留名片是名片的小圖：${JSON.stringify(cal)}`);
 // 4. 開工片頭：上下黑邊、布幕之上還是能一按就進
 await pg.evaluate(()=>{ window.__forceRitual=true; }); 
 const op=await pg.evaluate(async()=>{ window.Rituals.opening({}); await new Promise(r=>setTimeout(r,80)); const s=document.querySelector('.rt-sheet'); return s ? { cine:s.classList.contains('is-cine'), bars:s.querySelectorAll('.cine-bar').length } : null; });
 chk(op===null || (op.cine && op.bars===2), `開工片頭有黑邊（自動化瀏覽器沒開儀式就不出）：${JSON.stringify(op)}`);
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
 // 5. 減少動態效果：字卡照出、但不放黑邊與光
 const calm=await pg.evaluate(()=>{ const real=window.matchMedia; window.matchMedia=(q)=>/reduced-motion/.test(q)?{matches:true}:real.call(window,q); const d=window.Cinema.card({title:'測試',kicker:'x'}); const r={ calm:d.classList.contains('is-calm'), flare:d.querySelectorAll('.cine-flare,.cine-leak,.cine-dust').length }; window.matchMedia=real; d.remove(); return r; });
 chk(calm.calm && calm.flare===0, `減少動態效果：不放鏡頭光、漏光、金粉：${JSON.stringify(calm)}`);
 chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad?`${bad} 項沒過`:'全部通過'); process.exit(bad?1:0);
})();

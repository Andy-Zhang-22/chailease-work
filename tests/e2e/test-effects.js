// 特效（版本 576）：天色跟著時間、太陽隨通數、連續紀錄火焰、打完一通蓋章、約到拜訪灑彩帶、補滿這週放煙火。
// 都只是畫面：蓋在上面的不擋點擊，備註不蓋章。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9787);
const TODAY='2026-10-07';   // 週三早上 9 點；這週 10/5～10/11
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'',addedDate:'2026-09-01',importedAt:1});
const SEED=['甲一','乙二','丙三','丁四','戊五','己六','庚七'].map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript('window.__forceMotion=true;');   // 自動化的瀏覽器預設不放動態，這支要看動態所以打開
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9787/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');
   const now=Date.now(); let n=0;
   // 週一、週二各 10 通（連續 2 天）；上週五只有 9 通＋1 則備註（備註不算，連續到這裡斷）
   for (const [date,k] of [['2026-10-05',10],['2026-10-06',10],['2026-10-02',9]]) for (let i=0;i<k;i++) await window.Store.addLog({recordId:'7',date,text:'沒接',outcome:'noanswer',createdAt:now-(++n)*1000});
   await window.Store.addLog({recordId:'7',date:'2026-10-02',text:'查了一下官網',outcome:'',kind:'note',createdAt:now-(++n)*1000});
   // 這週已經排了 4 場（四家各一場）
   for (const id of ['3','4','5','6']) { await window.Store.addLog({recordId:id,date:'2026-10-06',text:'約好過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-08',createdAt:now-(++n)*1000}); await window.Store.setState({recordId:id,nextDate:'2026-10-08',outcome:'contacted',updatedAt:now}); }
 },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(900);
 const s=await pg.evaluate(()=>{ const r=document.documentElement; const b=document.querySelector('#hudBar .hud-a .fx-streak'); const F=window.Effects; const at=(h,m)=>F.skyOf(new Date(2026,9,7,h,m||0));
   return { sky:r.dataset.sky, sun:r.style.getPropertyValue('--sun'), streak:r.dataset.streak, badge:b?b.textContent:'', flame:b?b.querySelectorAll('svg').length:0,
     skies:[at(6),at(10,59),at(11),at(14,59),at(15),at(17,29),at(17,30),at(23),at(3)].join(','), bg:getComputedStyle(document.querySelector('.topbar')).backgroundImage,
     sway:document.querySelectorAll('#hudBar .hud-art .fx-sway').length, wave:document.querySelectorAll('#hudBar .hud-art .fx-wave').length }; });
 chk(s.sky==='morning' && s.skies==='morning,morning,noon,noon,sunset,sunset,dusk,night,night', `早上 9 點是早晨的天色；各時段（版本 588：晚上 7 點後是夜色）：${s.sky}／${s.skies}`);
 chk(/rgb\(18, 116, 184\)/.test(s.bg) && !/rgb\(0, 0, 0\)/.test(s.bg), `頁首換成早晨的漸層、沒有黑：${s.bg.slice(-150)}`);
 chk(s.streak==='2' && s.badge==='2天' && s.flame===1, `連續 2 個上班日打到 10 通（9 通＋備註那天不算）→ 第一格有火焰「2天」：${JSON.stringify([s.streak,s.badge,s.flame])}`);
 chk(s.sun==='0' && s.sway===3 && s.wave===1, `今天還沒打，太陽在最低；三格裡的樹與海浪有掛動態：${JSON.stringify([s.sun,s.sway,s.wave])}`);
 // 版本 577：更多會動的小物件——三格裡的飛鳥、星星、流星、雲、螃蟹；當背景圖的插畫自己帶動態，減少動態效果時不動
 const mv=await pg.evaluate(()=>{ const q=(c)=>document.querySelectorAll('#hudBar .hud-art '+c).length; const cs=getComputedStyle(document.documentElement); const dec=(k)=>decodeURIComponent(cs.getPropertyValue('--art-'+k));
   return { bird:q('.fx-bird'), stars:q('.fx-stars circle'), shoot:q('.fx-shoot'), cloud:q('.fx-cloud'), crab:q('.fx-crab'), run:getComputedStyle(document.querySelector('#hudBar .hud-art .fx-crab')).animationName,
     arts:['day','rest','sun','island','drink','top','tabs','strip','footer'].filter(k=>/@keyframes/.test(dec(k)) && /prefers-reduced-motion:reduce/.test(dec(k))).length, sail:/class="a-sail"/.test(dec('footer')), fly:/class="a-fly"/.test(dec('top')) }; });
 chk(mv.bird===1 && mv.stars===9 && mv.shoot===1 && mv.cloud===1 && mv.crab===1 && mv.run==='fx-crab' && mv.arts===9 && mv.sail && mv.fly, `三格多了飛鳥、9 顆星星、流星、雲、螃蟹；九張背景插畫都自己帶動態（含減少動態效果的開關）：${JSON.stringify(mv)}`);
 // 打完一通：蓋「第 1 通」，不擋點擊；太陽升一點；今天已打跳一下
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 await open('甲一'); await pg.fill('#drawerBody .logform textarea','會計接的，老闆不在');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.fx-stamp',{timeout:3000});
 const c1=await pg.evaluate(()=>{ const d=document.querySelector('.fx-stamp'); return { text:d.textContent, pe:getComputedStyle(d).pointerEvents, canvas:document.querySelectorAll('.fx-canvas').length, sun:document.documentElement.style.getPropertyValue('--sun'), bump:document.querySelectorAll('#hudBar .hud-a .hud-sub .fx-bump').length }; });
 chk(c1.text==='第 1 通' && c1.pe==='none' && c1.canvas===0 && c1.sun==='0.05' && c1.bump===1, `存一通 → 蓋「第 1 通」（不擋點擊、不灑彩帶）、太陽升到 1/20、今天已打跳一下：${JSON.stringify(c1)}`);
 await pg.waitForTimeout(1700);
 chk(await pg.locator('.fx-stamp').count()===0, '章蓋完自己拿掉');
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
 // 約到拜訪、而且剛好補滿這週 5 場 → 「本週達標！」＋彩帶煙火（畫布不擋點擊），星星跳一下
 await pg.evaluate(()=>{ const d=document.querySelector('#drawer'); if(d && !d.hidden) document.querySelector('#drawer .drawer-close').click(); }); await pg.waitForTimeout(200);
 await open('乙二'); await pg.check('#drawerBody .meet-check'); await pg.fill('#drawerBody .logform textarea','老闆說明天可以'); await pg.fill('#drawerBody .logform input[type="date"]','2026-10-08');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.cine-card',{timeout:3000});
 // 版本 600（電影感）：補滿這週改成整段「本週達標」字卡＋星座（取代「本週達標！」的章），三格海報的星星連成一條線
 const c2=await pg.evaluate(()=>{ const cv=document.querySelector('.fx-canvas'); const c=document.querySelector('.cine'); return { text:document.querySelector('.cine-title').textContent, stamp:document.querySelectorAll('.fx-stamp').length, stars:document.querySelectorAll('.cine-card .cine-star').length, cpe:getComputedStyle(c).pointerEvents, canvas:!!cv, pe:cv?getComputedStyle(cv).pointerEvents:'', star:document.querySelectorAll('#hudBar .hud-c .fx-bump').length, week:window.visitProgress().week, linked:!!document.querySelector('#hudBar .hud-stars.is-linked'), noLine:(()=>{ const e=document.querySelector('#hudBar .hud-stars'); return !e || getComputedStyle(e,'::before').content==='none'; })(), mark:localStorage.getItem('cine-weekhit') }; });
 chk(c2.text==='本週達標' && c2.stamp===0 && c2.stars===5 && c2.cpe==='none' && c2.canvas && c2.pe==='none' && c2.star===1 && c2.week===5 && c2.linked && c2.noLine && c2.mark==='2026-10-07', `約到第 5 場 → 「本週達標」字卡＋5 顆星、彩帶煙火不擋點擊、星星跳一下並連成線：${JSON.stringify(c2)}`);
 await pg.waitForTimeout(8500);   // 版本 600：達標煙火先慢動作，放得比較久
 chk(await pg.locator('.fx-canvas').count()===0 && await pg.locator('.fx-stamp').count()===0 && await pg.locator('.cine').count()===0, '彩帶、字卡放完自己拿掉');
 // 減少動態效果的裝置：不放彩帶
 const quiet=await pg.evaluate(()=>{ const real=window.matchMedia; window.matchMedia=(q)=>/reduced-motion/.test(q)?{matches:true}:real.call(window,q); window.Effects.party(true); const n=document.querySelectorAll('.fx-canvas').length; window.matchMedia=real; return n; });
 chk(quiet===0, '裝置設了減少動態效果就不放彩帶煙火');
 // 版本 578：卡片與詳細頁墊在字後面的小圖、今天要打上緣的小車、找名單載入中的公路、新圖示
 const l8=await pg.evaluate(async()=>{ const bg=(q,ps)=>{ const e=document.querySelector(q); return e?getComputedStyle(e,ps||null).backgroundImage:''; }; const ld=document.querySelector('.leads-loading') || (()=>{ const d=document.createElement('div'); d.className='leads-loading'; d.textContent='下載資料…'; d.hidden=true; document.querySelector('.content').append(d); return d; })(); ld.hidden=true; await new Promise((r)=>setTimeout(r,30)); ld.hidden=false; await new Promise((r)=>setTimeout(r,60)); const sc=ld.previousElementSibling; ld.textContent='合併中…';
   const r={ card:/svg/.test(bg('#cards .card')), drawer:['::before','::after'].filter((ps)=>/svg|drawer-(day|dusk|night)\.webp/.test(bg('.drawer-panel',ps))).length, /* 版本 629：兩張圖從面板背景搬到 ::before／::after；版本 658：右下那張換成寫實的 webp */ car:/svg/.test(bg('.remind-bar','::after')), load:!!sc && sc.classList.contains('load-scene') && (/svg/.test(getComputedStyle(sc).backgroundImage) || (sc.classList.contains('is-drive') && !!sc.querySelector('video.ls-drive'))) /* 版本 645：平常是 3D 跟拍影片 */ && /svg/.test(bg('.load-scene .ls-car')) && getComputedStyle(sc.querySelector('.ls-dash')).animationName==='ls-dash' && getComputedStyle(sc.querySelector('.ls-wheel')).animationName==='ls-spin' && ld.previousElementSibling===sc, noimg:!/@keyframes/.test(decodeURIComponent(getComputedStyle(document.documentElement).getPropertyValue('--art-load'))), work:getComputedStyle(ld,'::after').content, icon:document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'), ok:(await fetch('assets/icons/icon.svg')).ok && !/1d4ed8/.test(await (await fetch('assets/icons/icon.svg')).text()) }; ld.hidden=true; await new Promise((r2)=>setTimeout(r2,60)); r.hid=getComputedStyle(ld).display; r.gone=!document.querySelector('.load-scene'); return r; });
 chk(l8.card && l8.drawer>=2 && l8.car && l8.load && l8.noimg && l8.gone && /努力載入中/.test(l8.work) && l8.hid==='none' && /apple-touch-icon\.png\?v=\d{8}-\d+/.test(l8.icon) && l8.ok, `卡片、詳細頁、今天要打上緣、載入中都掛了圖；載完整塊收起來；圖示換新：${JSON.stringify(l8)}`);
 // 我的吉祥物：系統不畫預設的；頁首掛一張小吊牌，點它 → 選自己的照片 → 圓形貼紙或圈出來去背 → 存在會同步的設定；可以拿掉
 const m0=await pg.evaluate(()=>{ const m=document.querySelector('#mascot'); return m ? { tag:m.tagName, empty:m.classList.contains('is-empty'), img:!!m.querySelector('img'), txt:m.textContent, art:!!(window.HudArt && window.HudArt.mascot) } : null; });
 chk(!!m0 && m0.tag==='BUTTON' && m0.empty && !m0.img && /吉祥物/.test(m0.txt) && !m0.art, `沒放照片時只有一張「＋吉祥物」小吊牌，系統沒有預設的吉祥物：${JSON.stringify(m0)}`);
 await pg.dispatchEvent('#mascot','click');   /* 它在晃，直接點 */ await pg.waitForSelector('#editorBody .mascot-crop');
 const png=await pg.evaluate(()=>{ const c=document.createElement('canvas'); c.width=300; c.height=200; const g=c.getContext('2d'); g.fillStyle='#ffd978'; g.fillRect(0,0,300,200); g.fillStyle='#ff5c98'; g.beginPath(); g.arc(150,100,60,0,7); g.fill(); return c.toDataURL('image/png').split(',')[1]; });
 const pick=async()=>{ await pg.setInputFiles('#editorBody .mascot-file',{name:'me.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')}); await pg.waitForFunction(()=>!document.querySelector('#editorBody .btn-primary').disabled); };
 await pick();
 await pg.click('#editorBody .btn-primary'); await pg.waitForSelector('#mascot.is-photo img');
 // 寫進會同步的設定是非同步的：等它寫完再看（CI 上馬上看會早一步）
 const synced=()=>pg.waitForFunction(async()=>{ const d=await window.Store.exportAll(); return !!(d.settings && d.settings['mascot-photo'] && d.settings['mascot-photo'].v===localStorage.getItem('mascot-photo')); },null,{timeout:10000}).catch(()=>{});
 await synced();
 const ms=await pg.evaluate(async()=>{ const m=document.querySelector('#mascot'); const v=localStorage.getItem('mascot-photo')||''; const d=await window.Store.exportAll(); return { head:m.parentElement.classList.contains('topbar'), jpeg:/^data:image\/jpeg;base64,/.test(v), small:v.length<40000, synced:!!(d.settings && d.settings['mascot-photo'] && d.settings['mascot-photo'].v===v), cls:document.documentElement.classList.contains('has-mascot') }; });
 chk(ms.head && ms.jpeg && ms.small && ms.synced && ms.cls, `沒圈就是圓形小貼紙，掛在頁首，存在會同步的設定：${JSON.stringify(ms)}`);
 // 圈出玩偶：選單裡的入口也還在；沿著畫一圈 → 去背的貼紙（透明底）
 await pg.click('#btnMenu'); await pg.click('#menu [data-act="menu-more"]'); await pg.click('#menu [data-act="mascot"]'); await pg.waitForSelector('#editorBody .mascot-crop');
 await pick(); await pg.click('#editorBody .mascot-cut');
 await pg.evaluate(()=>{ const f=document.querySelector('#editorBody .mascot-crop'); const r=f.getBoundingClientRect(); const ev=(t,a)=>f.dispatchEvent(new PointerEvent(t,{clientX:r.left+r.width/2+Math.cos(a)*r.width*.3,clientY:r.top+r.height/2+Math.sin(a)*r.height*.22,pointerId:1,bubbles:true,cancelable:true}));
   ev('pointerdown',0); for(let i=1;i<60;i++) ev('pointermove',i/60*Math.PI*2); ev('pointerup',0); });
 const tip=await pg.textContent('#editorBody .mascot-tip');
 await pg.click('#editorBody .btn-primary'); await pg.waitForSelector('#mascot.is-cut img'); await synced();
 const mc=await pg.evaluate(async()=>{ const v=localStorage.getItem('mascot-photo')||''; const im=new Image(); im.src=v; await im.decode(); const c=document.createElement('canvas'); c.width=im.naturalWidth; c.height=im.naturalHeight; const g=c.getContext('2d'); g.drawImage(im,0,0); const px=(x,y)=>g.getImageData(x,y,1,1).data[3]; const d=await window.Store.exportAll();
   return { type:(v.match(/^data:image\/(\w+)/)||[])[1], len:v.length, w:im.naturalWidth, h:im.naturalHeight, corner:px(0,0), mid:px(c.width>>1,c.height>>1), synced:d.settings['mascot-photo'].v===v }; });
 chk(/圈好了/.test(tip) && /^(webp|png)$/.test(mc.type) && mc.len<400000 && mc.w>mc.h && mc.w<=160 && mc.corner===0 && mc.mid===255 && mc.synced, `圈出來的是去背貼紙（圈外透明），一樣同步：${JSON.stringify(mc)}`);
 await pg.evaluate(()=>window.Effects.fire('call',{}));
 chk(await pg.evaluate(()=>document.querySelector('#mascot').classList.contains('is-hop')), '存一通電話時吉祥物跳一下');
 await pg.waitForTimeout(1200);
 // ── 版本 581：再加七項 ──
 // 吉祥物：約到拜訪轉一圈
 await pg.evaluate(()=>window.Effects.fire('visit'));
 chk(await pg.evaluate(()=>document.querySelector('#mascot').classList.contains('is-spin')), '約到拜訪時吉祥物轉一圈');
 await pg.waitForTimeout(1800);
 // 被拒絕：結果按「拒絕」存起來 → 海浪＋一句打氣的話（不蓋章、不擋點擊），吉祥物晃一晃
 await pg.evaluate(()=>{ const d=document.querySelector('#drawer'); if(d && !d.hidden) document.querySelector('#drawer .drawer-close').click(); }); await pg.waitForTimeout(200);
 await open('甲一'); await pg.click('#drawerBody .res-ask button:has-text("拒絕")'); await pg.fill('#drawerBody .logform textarea','說已經有配合的了');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.fx-tide',{timeout:3000});
 const wv=await pg.evaluate(()=>{ const d=document.querySelector('.fx-tide'); return { say:d.querySelector('span').textContent, waves:d.querySelectorAll('i').length, pe:getComputedStyle(d).pointerEvents, stamp:document.querySelectorAll('.fx-stamp').length, cheer:document.querySelector('#mascot').classList.contains('is-cheer'), anim:getComputedStyle(d.querySelector('i')).animationName }; });
 chk(wv.say.length>=4 && wv.waves===2 && wv.pe==='none' && wv.stamp===0 && wv.cheer && /^fx-tide/.test(wv.anim), `記到拒絕 → 海浪和打氣的話，不蓋章、不擋點擊，吉祥物晃一晃：${JSON.stringify(wv)}`);
 await pg.waitForTimeout(3000);
 chk(await pg.locator('.fx-tide').count()===0, '海浪退了自己拿掉');
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
 // 數字滾動：值變了才滾，滾完換回純文字
 const rl=await pg.evaluate(async()=>{ const b=document.querySelector('#hudBar .hud-a b'); const was=b.textContent; b.textContent='99'; window.Effects.refresh({}); const mid={ roll:b.classList.contains('fx-roll'), parts:[...b.querySelectorAll('.fx-roll-in > span')].map((x)=>x.textContent).join('>'), label:b.getAttribute('aria-label') }; await new Promise((r)=>setTimeout(r,700)); return { was, mid, end:b.textContent, clean:!b.querySelector('span') && !b.classList.contains('fx-roll') }; });
 chk(rl.mid.roll && rl.mid.parts===`${rl.was}>99` && rl.mid.label==='99' && rl.end==='99' && rl.clean, `數字變了像里程表滾過去，滾完是純文字：${JSON.stringify(rl)}`);
 // 換頁過場：換分頁時 <html> 掛 fx-page 不到一秒，卡片有進場動畫
 const pgx=await pg.evaluate(async()=>{ window.switchTab('cal'); window.switchTab('all'); const on=document.documentElement.classList.contains('fx-page'); const c=document.querySelector('#cards .card'); const an=c?getComputedStyle(c).animationName:''; const pane=getComputedStyle(document.querySelector('#paneList')).animationName; await new Promise((r)=>setTimeout(r,1100)); return { on, an, pane, off:!document.documentElement.classList.contains('fx-page') }; });
 chk(pgx.on && pgx.an==='fx-card-in' && pgx.pane==='fx-pane' && pgx.off, `換分頁有過場、卡片依序滑進來，一秒內收掉：${JSON.stringify(pgx)}`);
 // 貼紙簿：從紀錄算；名單頁最下面的小牌子與選單都開得到
 const bk=await pg.evaluate(()=>{ const F=window.Effects; const calls={}; for(let i=1;i<=14;i++) calls[`2026-09-${String(i).padStart(2,'0')}`]=i<=5?0:12; calls['2026-09-20']=25;
   const t=F.tally(calls,['2026-09-07','2026-09-08','2026-09-09','2026-09-15'],3); const chip=document.querySelector('#stickerChip'); chip.click();
   const cells=[...document.querySelectorAll('#editorBody .fx-book-cell')]; return { t, chip:chip.textContent, inList:chip.closest("#paneList").id, n:cells.length, got:cells.filter((c)=>c.classList.contains('is-got')).length, imgs:cells.filter((c)=>/^data:image\/svg/.test(c.querySelector('img').src)).length, hidden:cells.filter((c)=>!c.classList.contains('is-got')).every((c)=>c.querySelector('b').textContent==='？？？'), menu:!!document.querySelector('#menu [data-act="stickers"]'), open:!document.querySelector('#editor').hidden }; });
 chk(bk.t.total===133 && bk.t.maxDay===25 && bk.t.best===9 && bk.t.visits===4 && bk.t.weeksHit===1, `貼紙的條件從紀錄算（總通數、單日最多、最長連續上班日、拜訪場數、達標週數）：${JSON.stringify(bk.t)}`);
 chk(bk.n===9 && bk.imgs===9 && bk.got>=2 && bk.got<9 && bk.hidden && bk.open && bk.menu && bk.inList==='paneList' && bk.chip===`貼紙簿 ${bk.got}/9`, `貼紙簿九格，拿到的亮、沒拿到的蓋住名字；小牌子寫張數：${JSON.stringify({...bk,t:undefined})}`);
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
 // 節日佈景：照日期決定；到了才在頁首下緣掛一排
 const sn=await pg.evaluate(()=>{ const f=window.HudArt.seasonOf; return [f(new Date(2026,11,9)),f(new Date(2026,11,10)),f(new Date(2026,11,26)),f(new Date(2026,11,27)),f(new Date(2027,0,3)),f(new Date(2027,0,4)),f(new Date(2027,0,27)),f(new Date(2027,1,11)),f(new Date(2027,1,12)),f(new Date(2027,5,1))].join(','); });
 chk(sn===',xmas,xmas,newyear,newyear,,lunar,lunar,,', `聖誕 12/10～26、跨年 12/27～1/3、農曆年前 10 天到初六：${sn}`);
 { const cx=await br.newContext(); await cx.addInitScript('window.__season="lunar";'); const p3=await cx.newPage(); await p3.goto('http://localhost:9787/index.html'); await p3.waitForSelector('#dropzone');
   const se=await p3.evaluate(()=>{ const cs=getComputedStyle(document.querySelector('.topbar'),'::after'); return { key:document.documentElement.dataset.season, bg:/svg/.test(cs.backgroundImage), disp:cs.display, pe:cs.pointerEvents, page:document.documentElement.classList.contains('fx-page') }; });
   chk(se.key==='lunar' && se.bg && se.disp!=='none' && se.pe==='none' && !se.page, `節日到了頁首下緣掛一排垂飾，不擋點擊；自動化的瀏覽器不放過場：${JSON.stringify(se)}`); await cx.close(); }
 chk(await pg.evaluate(()=>!document.documentElement.dataset.season || !!window.HudArt.season), '平常日子沒有節日佈景');
 // ── 版本 582：出門小幫手 ──
 // 黃金時段：資料不夠只寫在累積；夠了列出老闆最常自己接的時段；現在剛好是就在頁首亮
 const g1=await pg.evaluate(()=>{ const g=window.goldenHours(); const l=document.querySelector('#goldenLine'); return { n:g.n, slots:g.slots.length, line:l?l.textContent:'' }; });
 chk(g1.n<30 && g1.slots===0 && (g1.n===0 ? !g1.line : /還在累積/.test(g1.line)), `「誰接的」不到 30 通只寫還在累積、不下結論：${JSON.stringify(g1)}`);
 const g2=await pg.evaluate(async()=>{ const base=new Date('2026-08-03T00:00:00');
   for(let d=0; d<42; d++){ const day=new Date(base.getTime()+d*86400000); if(day.getDay()===0||day.getDay()===6) continue; const iso=`${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`;
     for(const h of [9,10,14]){ const t=new Date(day); t.setHours(h,5,0,0); await window.Store.addLog({recordId:'r9',date:iso,text:'',outcome:'contacted',who:(day.getDay()===2&&h===10)?'boss':'desk',createdAt:t.getTime()}); } }
   // 事後補記的（紀錄日期跟記下來的那天不同）不算
   await window.Store.addLog({recordId:'r9',date:'2026-08-04',text:'',outcome:'contacted',who:'boss',createdAt:new Date('2026-08-20T10:10:00').getTime()});
   return true; });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const g3=await pg.evaluate(()=>{ const g=window.goldenHours(new Date('2026-10-06T10:30:00')); const g0=window.goldenHours(new Date('2026-10-06T14:30:00')); return { n:g.n, slots:g.slots.map((x)=>`${x.wd}|${x.h}|${x.n}|${x.boss}`), now:!!g.now, not:!g0.now, line:document.querySelector('#goldenLine').textContent }; });
 chk(g3.n===90 && g3.slots.join()==='2|10|6|6' && g3.now && g3.not && /週二 10 點/.test(g3.line), `夠了才算：老闆最常自己接的是週二 10 點，事後補記的不算：${JSON.stringify(g3)}`);
 const g4=await pg.evaluate(()=>{ window.Effects.refresh({ golden:[[new Date().getDay(), new Date().getHours()]] }); const on=document.documentElement.dataset.golden==='1'; window.Effects.refresh({ golden:[] }); return { on, off:!document.documentElement.dataset.golden }; });
 chk(g4.on && g4.off, `黃金時段到了頁首亮金邊，過了就收：${JSON.stringify(g4)}`);
 // 版本 594（使用者在電腦上滑詳細頁「滑起來怪怪的」）：詳細頁打開時，背景圖換成不會動的、名單頁的動畫暫停；關掉再恢復
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
 const kf=(k)=>pg.evaluate((k)=>/@keyframes/.test(decodeURIComponent(document.documentElement.style.getPropertyValue(k))),k);
 const st0={ top:await kf('--art-top'), strip:await kf('--art-strip'), still:await pg.evaluate(()=>document.documentElement.classList.contains('is-still')) };
 await open('丙三'); await pg.waitForTimeout(200);
 const st1=await pg.evaluate(()=>{ const r=document.documentElement; const d=(k)=>/@keyframes/.test(decodeURIComponent(r.style.getPropertyValue(k))); const a=document.querySelector('#hudBar .hud-art .fx-crab');
   return { still:r.classList.contains('is-still'), top:d('--art-top'), strip:d('--art-strip'), drawer:d('--art-drawer'), mini:d('--art-mini'), panelBg:getComputedStyle(document.querySelector('#drawer .drawer-panel')).backgroundImage, art:(()=>{ const p=document.querySelector('#drawer .drawer-panel'); const cs=getComputedStyle(p,'::after'); return cs.position+'/'+getComputedStyle(p,'::before').position; })(), crab:a?getComputedStyle(a).animationPlayState:'', gutter:getComputedStyle(r).scrollbarGutter, over:getComputedStyle(document.querySelector('#drawer .drawer-panel')).overscrollBehaviorY }; });
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
 // 版本 611：三格海報捲出畫面時動畫先停（省電、捲動不頓），捲回來才繼續——所以先確認捲走時是停的，再捲回最上面看恢復
 const offNow=await pg.evaluate(async()=>{ window.scrollTo(0, document.body.scrollHeight); await new Promise((r)=>setTimeout(r,400)); const h=document.querySelector('#hudBar'); const gone=h.getBoundingClientRect().bottom<0;
   const o={ gone, off:h.classList.contains('fx-off'), crab:getComputedStyle(h.querySelector('.hud-art .fx-crab')).animationPlayState }; window.scrollTo(0,0); await new Promise((r)=>setTimeout(r,400)); return { ...o, back:!h.classList.contains('fx-off') }; });
 chk(!offNow.gone || (offNow.off && offNow.crab==='paused' && offNow.back), `三格海報捲出畫面就先停、捲回來繼續：${JSON.stringify(offNow)}`);
 const st2={ mini:await kf('--art-mini'), top:await kf('--art-top'), strip:await kf('--art-strip'), still:await pg.evaluate(()=>document.documentElement.classList.contains('is-still')), crab:await pg.evaluate(()=>getComputedStyle(document.querySelector('#hudBar .hud-art .fx-crab')).animationPlayState) };
 chk(st0.top && st0.strip && !st0.still && st1.still && !st1.top && !st1.strip && !st1.drawer && !st1.mini && st2.mini && st1.panelBg==='none' && st1.art==='sticky/absolute' && st1.crab==='paused' && st2.top && st2.strip && !st2.still && st2.crab==='running' && st1.gutter==='stable' && st1.over==='contain',
   `詳細頁打開時後面不動（小車的圖也停，版本 629）、詳細頁的圖不動且不掛在會捲的面板背景上，關掉恢復；留捲軸位置、滑到底不帶後面：${JSON.stringify({st0,st1,st2})}`);
 // 跳島地圖：在本週拜訪那張卡裡；本月幾場就站在第幾島；接下來要去的列出來，附出門前小卡
 await pg.waitForSelector('#visitGoalBar .isle-map');   /* 版本 593 起預設展開 */
 const im=await pg.evaluate(()=>{ const p=window.visitProgress(); const isles=document.querySelectorAll('#visitGoalBar .trip-f.isle'); const me=document.querySelector('#visitGoalBar .trip-f.is-now .isle-me');
   return { month:p.month, goal:p.goalMonth, isles:isles.length, booked:document.querySelectorAll('#visitGoalBar .isle.is-done, #visitGoalBar .isle.is-booked').length, q:document.querySelectorAll('#visitGoalBar .trip-f.is-q').length, goalIsle:!!document.querySelector('#visitGoalBar .trip-f.is-end'), me:!!me && !!me.querySelector('img').getAttribute('src'), cap:document.querySelector('#visitGoalBar .isle-cap').textContent, next:document.querySelectorAll('#visitGoalBar .isle-brief').length }; });
 chk(im.isles===Math.max(im.goal,im.month) && im.booked===im.month && im.q===im.isles-im.month && im.goalIsle && im.me && new RegExp(`第 ${im.month} 站／${im.goal} 站`).test(im.cap) && im.next>=1, `本月旅程（版本 685 取代跳島）：目標幾場就幾站，吉祥物在第 ${im.month} 站，沒到的蓋著問號，接下來的拜訪有出門前小卡：${JSON.stringify(im)}`);
 await pg.click('#visitGoalBar .isle-brief'); await pg.waitForSelector('#editorBody .brief-card');
 const br1=await pg.evaluate(()=>({ rows:[...document.querySelectorAll('#editorBody .brief-row small')].map((x)=>x.textContent), when:document.querySelector('#editorBody .brief-when').textContent }));
 chk(br1.rows.includes('誰接過') && br1.rows.includes('上次') && /🚗/.test(br1.when), `出門前小卡：誰接過、上次、約的時間：${JSON.stringify(br1)}`);
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
 await pg.dispatchEvent('#mascot','click');   /* 它在晃，直接點 */ await pg.click('#editorBody button:has-text("拿掉吉祥物")'); await pg.waitForTimeout(200);
 chk(await pg.evaluate(()=>!localStorage.getItem('mascot-photo') && document.querySelector('#mascot').classList.contains('is-empty') && !document.querySelector('#mascot img')), '拿掉就回到小吊牌');
 // 版本 596：在找名單、行事曆記的（三格海報不重畫），章的號碼照今天真的記了幾通，不會每通都是同一個數字
 await pg.evaluate(()=>window.switchTab('mix')); await pg.waitForTimeout(300);
 const st=[]; for (const n of [16,17,18]) { await pg.evaluate((n)=>window.Effects.fire('call',{count:n}),n); await pg.waitForSelector('.fx-stamp',{timeout:3000}); st.push(await pg.evaluate(()=>[...document.querySelectorAll('.fx-stamp')].pop().textContent)); await pg.waitForTimeout(1700); }
 chk(st.join('|')==='第 16 通|第 17 通|第 18 通', `別頁記的照實際通數蓋章：${st.join('|')}`);
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(300);
 // 自動化的瀏覽器（沒有特別打開）不放持續的動態
 const pg2=await (await br.newContext()).newPage(); await pg2.goto('http://localhost:9787/index.html'); await pg2.waitForSelector('#dropzone');
 const auto=await pg2.evaluate(()=>({ cls:document.documentElement.classList.contains('no-motion'), kf:/@keyframes/.test(decodeURIComponent(getComputedStyle(document.documentElement).getPropertyValue('--art-footer'))) }));
 chk(auto.cls && !auto.kf, `自動化的瀏覽器不放持續的動態（後台無頭瀏覽器、CI 才不會被拖慢）：${JSON.stringify(auto)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`${bad} 個失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

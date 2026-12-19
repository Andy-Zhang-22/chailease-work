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
 chk(s.sky==='morning' && s.skies==='morning,morning,noon,noon,sunset,sunset,dusk,dusk,dusk', `早上 9 點是早晨的天色；各時段：${s.sky}／${s.skies}`);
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
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForSelector('.fx-stamp',{timeout:3000});
 const c2=await pg.evaluate(()=>{ const cv=document.querySelector('.fx-canvas'); return { text:document.querySelector('.fx-stamp').textContent, canvas:!!cv, pe:cv?getComputedStyle(cv).pointerEvents:'', star:document.querySelectorAll('#hudBar .hud-c .fx-bump').length, week:window.visitProgress().week }; });
 chk(c2.text==='本週達標！' && c2.canvas && c2.pe==='none' && c2.star===1 && c2.week===5, `約到第 5 場 → 「本週達標！」、彩帶煙火不擋點擊、星星跳一下：${JSON.stringify(c2)}`);
 await pg.waitForTimeout(5200);
 chk(await pg.locator('.fx-canvas').count()===0 && await pg.locator('.fx-stamp').count()===0, '彩帶放完畫布自己拿掉');
 // 減少動態效果的裝置：不放彩帶
 const quiet=await pg.evaluate(()=>{ const real=window.matchMedia; window.matchMedia=(q)=>/reduced-motion/.test(q)?{matches:true}:real.call(window,q); window.Effects.party(true); const n=document.querySelectorAll('.fx-canvas').length; window.matchMedia=real; return n; });
 chk(quiet===0, '裝置設了減少動態效果就不放彩帶煙火');
 // 版本 578：卡片與詳細頁墊在字後面的小圖、今天要打上緣的小車、找名單載入中的公路、新圖示
 const l8=await pg.evaluate(async()=>{ const bg=(q,ps)=>{ const e=document.querySelector(q); return e?getComputedStyle(e,ps||null).backgroundImage:''; }; const ld=document.querySelector('.leads-loading') || (()=>{ const d=document.createElement('div'); d.className='leads-loading'; d.textContent='下載資料…'; d.hidden=true; document.querySelector('.content').append(d); return d; })(); ld.hidden=true; await new Promise((r)=>setTimeout(r,30)); ld.hidden=false; await new Promise((r)=>setTimeout(r,60)); const sc=ld.previousElementSibling; ld.textContent='合併中…';
   const r={ card:/svg/.test(bg('#cards .card')), drawer:(bg('.drawer-panel').match(/url\(/g)||[]).length, car:/svg/.test(bg('.remind-bar','::after')), load:!!sc && sc.classList.contains('load-scene') && /svg/.test(getComputedStyle(sc).backgroundImage) && /svg/.test(bg('.load-scene .ls-car')) && getComputedStyle(sc.querySelector('.ls-dash')).animationName==='ls-dash' && getComputedStyle(sc.querySelector('.ls-wheel')).animationName==='ls-spin' && ld.previousElementSibling===sc, noimg:!/@keyframes/.test(decodeURIComponent(getComputedStyle(document.documentElement).getPropertyValue('--art-load'))), work:getComputedStyle(ld,'::after').content, icon:document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'), ok:(await fetch('assets/icons/icon.svg')).ok && !/1d4ed8/.test(await (await fetch('assets/icons/icon.svg')).text()) }; ld.hidden=true; await new Promise((r2)=>setTimeout(r2,60)); r.hid=getComputedStyle(ld).display; r.gone=!document.querySelector('.load-scene'); return r; });
 chk(l8.card && l8.drawer>=2 && l8.car && l8.load && l8.noimg && l8.gone && /努力載入中/.test(l8.work) && l8.hid==='none' && /apple-touch-icon\.png\?v=20261219-580/.test(l8.icon) && l8.ok, `卡片、詳細頁、今天要打上緣、載入中都掛了圖；載完整塊收起來；圖示換新：${JSON.stringify(l8)}`);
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
 await pg.dispatchEvent('#mascot','click');   /* 它在晃，直接點 */ await pg.click('#editorBody button:has-text("拿掉吉祥物")'); await pg.waitForTimeout(200);
 chk(await pg.evaluate(()=>!localStorage.getItem('mascot-photo') && document.querySelector('#mascot').classList.contains('is-empty') && !document.querySelector('#mascot img')), '拿掉就回到小吊牌');
 // 自動化的瀏覽器（沒有特別打開）不放持續的動態
 const pg2=await (await br.newContext()).newPage(); await pg2.goto('http://localhost:9787/index.html'); await pg2.waitForSelector('#dropzone');
 const auto=await pg2.evaluate(()=>({ cls:document.documentElement.classList.contains('no-motion'), kf:/@keyframes/.test(decodeURIComponent(getComputedStyle(document.documentElement).getPropertyValue('--art-footer'))) }));
 chk(auto.cls && !auto.kf, `自動化的瀏覽器不放持續的動態（後台無頭瀏覽器、CI 才不會被拖慢）：${JSON.stringify(auto)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`${bad} 個失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

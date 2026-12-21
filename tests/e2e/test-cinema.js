// 電影感（版本 599）：直通老闆（墨鏡比讚＋字卡）、準時回撥連擊與倒數時鐘、天氣吉祥物（圍巾／草帽＋地點字卡）、行事曆小圖示。
// 都只是畫面：不擋點擊、放完自己拿掉、不寫資料；自動化的瀏覽器預設不放（這支打開 __forceMotion 來看）。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9821);
const TODAY='2026-10-07';   // 週三
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'4000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:TODAY,lastDate:'',addedDate:'2026-09-01',importedAt:1});
const SEED=['甲回撥','乙回撥','丙晚了','丁老闆','戊拜訪','己名片','庚收件'].map((n,i)=>mk(String(i+1),n+'有限公司'));
// 一張 1×1 的 JPEG（吉祥物照片用；圓形模式）
const JPG='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:22:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript('window.__forceMotion=true; window.__weather="clear";');
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9821/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async([r,jpg])=>{ await window.Store.saveRecords(r); for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');
   localStorage.setItem('mascot-photo',jpg);
   const at=(hm)=>new Date(`2026-10-07T${hm}:00`).getTime(); const now=Date.now(); const D=86400000;
   for (const [id,hm] of [['1','10:30'],['2','10:35'],['3','09:00']]) await window.Store.setState({recordId:id,remindAt:at(hm),remindNote:'約好回撥',remindSetAt:now,nextDate:'2026-10-07',outcome:'contacted',updatedAt:now});
   // 行事曆：明天一場拜訪、一趟留名片、一趟收件
   await window.Store.addLog({recordId:'5',date:'2026-10-06',text:'約好過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-08',meetingArrive:'14:00',createdAt:now-D});
   await window.Store.addLog({recordId:'6',date:'2026-10-06',text:'順路留名片',outcome:'',kind:'note',meeting:true,errand:true,meetingDate:'2026-10-08',meetingArrive:'10:00',createdAt:now-D});
   await window.Store.addLog({recordId:'7',date:'2026-10-06',text:'去收對保文件',outcome:'',kind:'note',meeting:true,errand:true,meetingDate:'2026-10-08',meetingArrive:'11:00',createdAt:now-D});
   for (const id of ['5','6','7']) await window.Store.setState({recordId:id,nextDate:'2026-10-08',outcome:'contacted',updatedAt:now});
 },[SEED,JPG]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(900);

 // ── 倒數時鐘：10:22，甲約 10:30 → 還有 8 分；乙約 10:35 → 還沒亮；丙約 09:00 早就過了 → 不亮 ──
 await pg.evaluate(()=>window.Effects.clockTick());
 const ck=await pg.evaluate(()=>{ const q=(n)=>[...document.querySelectorAll('.remind-row')].find(r=>r.textContent.includes(n)); const t=(n)=>{ const r=q(n); const b=r&&r.querySelector('.remind-time'); return b?{ soon:b.classList.contains('is-soon'), now:b.classList.contains('is-now'), left:b.dataset.left, tick:r.classList.contains('is-ticking') }:null; };
   return { a:t('甲回撥'), b:t('乙回撥'), c:t('丙晚了') }; });
 chk(ck.a && ck.a.soon && ck.a.left==='還有 8 分' && ck.a.tick && ck.b && !ck.b.soon && !ck.b.tick && ck.c && !ck.c.soon && !ck.c.now, `約的時間前 10 分鐘起亮倒數時鐘（其他不亮）：${JSON.stringify(ck)}`);
 await pg.evaluate(()=>{ window.__now=new Date('2026-10-07T10:31:00').getTime(); window.Effects.clockTick(); });
 const ck2=await pg.evaluate(()=>{ const r=[...document.querySelectorAll('.remind-row')].find(r=>r.textContent.includes('甲回撥')); const b=r.querySelector('.remind-time'); return { now:b.classList.contains('is-now'), left:b.dataset.left }; });
 chk(ck2.now && ck2.left==='就是現在', `到了寫「就是現在」：${JSON.stringify(ck2)}`);

 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 const close=async()=>{ await pg.evaluate(()=>{ const d=document.querySelector('#drawer'); if(d && !d.hidden) document.querySelector('#drawer .drawer-close').click(); }); await pg.waitForTimeout(250); };
 const save=async(name,{boss,text})=>{ await close(); await open(name); if(boss) await pg.click('#drawerBody .who-ask button:has-text("老闆")'); await pg.fill('#drawerBody .logform textarea',text||'聊了一下'); await pg.click('#drawerBody button:has-text("儲存紀錄")'); };

 // ── 10:31 打甲（約 10:30）、老闆接的 → 準時！（連擊 1），副標寫時間與老闆；吉祥物戴墨鏡比讚 ──
 await save('甲回撥',{boss:true}); await pg.waitForSelector('.cine',{timeout:3000});
 const s1=await pg.evaluate(()=>{ const c=document.querySelector('.cine'); const m=document.querySelector('#mascot'); return { tone:c.className, title:c.querySelector('.cine-title').textContent, sub:(c.querySelector('.cine-sub')||{}).textContent, lines:c.querySelectorAll('.cine-lines').length, pe:getComputedStyle(c).pointerEvents, shades:m.querySelectorAll('.mascot-fx.is-shades').length, thumb:m.querySelectorAll('.mascot-fx.is-thumb').length, stamp:document.querySelectorAll('.fx-stamp').length, combo:JSON.parse(localStorage.getItem('fx-ontime')||'null') }; });
 chk(/is-combo/.test(s1.tone) && s1.title==='準時！' && /約 10:30，10:31 打出去/.test(s1.sub) && /老闆/.test(s1.sub) && s1.lines===1 && s1.pe==='none' && s1.stamp===0, `準時回撥 → 速度線字卡「準時！」、寫幾點約幾點打、是老闆接的、不擋點擊：${JSON.stringify(s1)}`);
 chk(s1.shades===1 && s1.thumb===1 && s1.combo && s1.combo.n===1 && s1.combo.day===TODAY, `老闆接的 → 吉祥物戴墨鏡比讚；連擊記 1：${JSON.stringify(s1)}`);
 await pg.waitForTimeout(4500);
 chk(await pg.evaluate(()=>document.querySelectorAll('.cine, #mascot .mascot-fx').length)===0, '字卡、墨鏡放完自己拿掉');

 // ── 10:36 打乙（約 10:35）→ 連擊 ×2，三格海報第一格出「⏰ 連擊 ×2」 ──
 await pg.evaluate(()=>{ window.__now=new Date('2026-10-07T10:36:00').getTime(); });
 await save('乙回撥',{}); await pg.waitForSelector('.cine',{timeout:3000});
 const s2=await pg.evaluate(()=>document.querySelector('.cine .cine-title').textContent);
 await close(); await pg.waitForTimeout(400);
 const chip=await pg.evaluate(()=>{ const c=document.querySelector('#hudBar .hud-a .fx-combo'); return c?c.textContent:''; });
 chk(s2==='連擊 ×2' && chip==='⏰ 連擊 ×2', `連續準時 → 連擊 ×2、第一格有小牌子：${s2}／${chip}`);
 await pg.waitForTimeout(2600);

 // ── 10:40 打丙（約 09:00，晚了）→ 連擊歸零，照舊蓋「第 N 通」 ──
 await pg.evaluate(()=>{ window.__now=new Date('2026-10-07T10:40:00').getTime(); });
 await save('丙晚了',{}); await pg.waitForSelector('.fx-stamp',{timeout:3000});
 const s3=await pg.evaluate(()=>({ cine:document.querySelectorAll('.cine').length, stamp:document.querySelector('.fx-stamp').textContent, combo:JSON.parse(localStorage.getItem('fx-ontime')||'null') }));
 chk(s3.cine===0 && s3.stamp==='第 3 通' && s3.combo && s3.combo.n===0, `晚了 → 不放字卡、連擊歸零、照舊蓋章：${JSON.stringify(s3)}`);
 await pg.waitForTimeout(1700);

 // ── 沒約時間、老闆接的 → 「直通老闆！」，今天第 2 位老闆 ──
 await save('丁老闆',{boss:true}); await pg.waitForSelector('.cine',{timeout:3000});
 const s4=await pg.evaluate(()=>{ const c=document.querySelector('.cine'); return { tone:c.className, title:c.querySelector('.cine-title').textContent, kicker:c.querySelector('.cine-kicker').textContent, bars:c.querySelectorAll('.cine-bar').length, art:!!c.querySelector('.cine-art') }; });
 chk(/is-boss/.test(s4.tone) && s4.title==='直通老闆！' && s4.kicker==='今天第 2 位老闆' && s4.bars===2 && s4.art, `老闆接的 → 遮幅＋片頭字卡「直通老闆！」：${JSON.stringify(s4)}`);
 await pg.waitForTimeout(3000); await close();

 // ── 天氣吉祥物：12 度圍圍巾、33 度晴天戴草帽、33 度下雨不戴草帽；換了跳地點字卡 ──
 const wx=async(kind,temp)=>pg.evaluate(([k,t])=>{ window.__temp=t; window.Weather.apply(k); const g=document.querySelector('#mascot .mascot-gear'); return { temp:document.documentElement.dataset.temp||'', gear:g?g.dataset.k:'' }; },[kind,temp]);
 const w1=await wx('clear',12); await pg.waitForSelector('.cine-lt',{timeout:4000});
 const lt=await pg.evaluate(()=>document.querySelector('.cine-lt').textContent);
 chk(w1.temp==='cold' && w1.gear==='scarf' && /12°C/.test(lt) && /圍巾/.test(lt), `冷 → 圍巾＋地點字卡：${JSON.stringify(w1)} ${lt}`);
 const w2=await wx('clear',33); const w3=await wx('rain',33); const w4=await wx('clear',22);
 chk(w2.gear==='hat' && w3.gear==='' && w4.temp==='' && w4.gear==='', `熱晴天戴草帽、熱下雨撐傘不戴、不冷不熱什麼都不戴：${JSON.stringify([w2,w3,w4])}`);

 // ── 行事曆：拜訪小車、留名片是名片、收件是文件夾；字還是 🚗／📋 ──
 await pg.evaluate(()=>window.openCalendar('2026-10-08')); await pg.waitForTimeout(500);
 const cal=await pg.evaluate(()=>({ ev:[...document.querySelectorAll('.cal-day[data-date="2026-10-08"] .cal-ev')].map(e=>[e.textContent, e.querySelector('.cal-ic').className]),
   rows:[...document.querySelectorAll('.cal-row .cal-ic')].map(e=>e.className), color:getComputedStyle(document.querySelector('.cal-ev .cal-ic')).color }));
 const has=(re,cls)=>cal.ev.some(([t,c])=>re.test(t) && c.includes(cls));
 chk(has(/^📋 10:00 己名片/,'is-card') && has(/^📋 11:00 庚收件/,'is-folder') && has(/^🚗 14:00 戊拜訪/,'is-car') && cal.rows.length===3 && cal.color==='rgba(0, 0, 0, 0)', `行事曆圖示：名片、文件夾、小車（字留著給讀屏，畫面藏起來）：${JSON.stringify(cal)}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`${bad} 個失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

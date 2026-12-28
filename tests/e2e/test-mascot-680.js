// 版本 680（使用者 2026/12/26「我吉祥物有換」「跳島那個沒跟著改」「以後吉祥物不需要跟著天氣有任何變化」「再幫我修正一下吉祥物的去背」）：
//   1. 換了吉祥物照片，本月跳島上那一隻當下跟著換（不用等整頁重畫）
//   2. 冷、熱、下雨，吉祥物身上都沒有配件
//   3. 圈進一圈舞台深藍背景（上面深藍、下面近黑）的人形：背景清掉，深色頭髮、紅裙留著
// 全部假資料；吉祥物是畫出來的替身。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9676);
const TODAY='2026-10-05';
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'',addedDate:'2026-09-01'});
// 替身：深藍舞台背景前、深色長髮、紅裙的人形，手指圈得不貼，外面一圈白邊（跟系統裁貼紙的做法一樣）
const STANDIN=`(()=>{ const S=3, W=110*S, H=150*S; const src=document.createElement('canvas'); src.width=W; src.height=H; const g=src.getContext('2d');
 const gr=g.createLinearGradient(0,0,0,H); gr.addColorStop(0,'rgb(18,14,55)'); gr.addColorStop(1,'rgb(15,13,32)'); g.fillStyle=gr; g.fillRect(0,0,W,H);
 const id=g.getImageData(0,0,W,H); let seed=7; const rnd=()=>{ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; };
 for(let i=0;i<id.data.length;i+=4){ const n=(rnd()-.5)*12; id.data[i]+=n; id.data[i+1]+=n; id.data[i+2]+=n*1.4; } g.putImageData(id,0,0);
 g.scale(S,S);
 g.fillStyle='#2e1f20'; g.beginPath(); g.ellipse(58,34,19,24,0,0,7); g.fill(); g.fillRect(41,34,34,40);
 g.fillStyle='#f0d2c6'; g.beginPath(); g.ellipse(58,34,12,14,0,0,7); g.fill(); g.fillRect(46,52,26,12);
 g.fillStyle='#c8281e'; g.beginPath(); g.moveTo(45,62); g.lineTo(73,62); g.lineTo(70,84); g.lineTo(90,110); g.lineTo(28,110); g.lineTo(48,84); g.closePath(); g.fill();
 g.fillStyle='#efcdbf'; g.fillRect(46,110,9,34); g.fillRect(62,110,9,34);
 g.setTransform(1,0,0,1,0,0);
 const path=[[40,2],[78,1],[84,22],[86,50],[100,104],[98,118],[78,122],[78,148],[38,148],[40,122],[18,118],[20,96],[30,74],[26,40]].map(([x,y])=>[x*S,y*S]);
 const CUT=144, pad=5; const xs=path.map(p=>p[0]), ys=path.map(p=>p[1]); const bx=Math.min(...xs), by=Math.min(...ys); const k=CUT/Math.max(Math.max(...xs)-bx,Math.max(...ys)-by);
 const cv=document.createElement('canvas'); cv.width=Math.round((Math.max(...xs)-bx)*k)+pad*2; cv.height=Math.round((Math.max(...ys)-by)*k)+pad*2; const c=cv.getContext('2d');
 const trace=()=>{ c.beginPath(); path.forEach(([x,y],i)=>{ if(i) c.lineTo(x*k,y*k); else c.moveTo(x*k,y*k); }); };
 c.translate(pad-bx*k,pad-by*k); c.lineJoin='round'; trace(); c.closePath(); c.strokeStyle='#fff'; c.lineWidth=pad*2; c.stroke(); c.fillStyle='#fff'; c.fill();
 c.save(); trace(); c.closePath(); c.clip(); c.drawImage(src,0,0,W*k,H*k); c.restore();
 return cv.toDataURL('image/png'); })()`;
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:402,height:880},isMobile:true,hasTouch:true});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; window.__weather='clear'; window.__temp=21; }`);
 await ctx.addInitScript(()=>{try{for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9676/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); const now=Date.now();
   for (const r of recs) await window.Store.setState({recordId:r.id,nextDate:r.nextDate,outcome:r.outcome,lastDate:r.lastDate,updatedAt:now}); },[mk('1','甲一有限公司'),mk('2','乙二有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForSelector('.isle-me img'); await pg.waitForTimeout(500);

 // ── 1. 換照片，跳島當下跟著換 ──
 const before=await pg.evaluate(()=>document.querySelector('.isle-me img').src.slice(0,22));
 chk(!/^data:image\/png/.test(before), `還沒放吉祥物：跳島上是內建的貼紙：${before}`);
 // 走真的那條路：打開「我的吉祥物」、選一張圖、按「就用這張」
 const png=await pg.evaluate(STANDIN);
 await pg.click('#mascot'); await pg.waitForSelector('.mascot-file');
 await pg.setInputFiles('.mascot-file',{name:'m.png',mimeType:'image/png',buffer:Buffer.from(png.split(',')[1],'base64')});
 await pg.waitForFunction(()=>{ const b=[...document.querySelectorAll('.btn-primary')].find((x)=>/用這張/.test(x.textContent)); return b && !b.disabled; });
 await pg.evaluate(()=>[...document.querySelectorAll('.btn-primary')].find((x)=>/用這張/.test(x.textContent)).click());
 await pg.waitForTimeout(700);
 const after=await pg.evaluate(()=>{ const v=localStorage.getItem('mascot-photo')||''; const i=document.querySelector('.isle-me img'); const hd=document.querySelector('#mascot img'); return { stored:v.slice(0,16), isle:i?i.src.slice(0,16):'', round:i?i.parentElement.classList.contains('is-round'):null, head:hd?hd.src.slice(0,16):'' }; });
 chk(/^data:image\/jpeg/.test(after.stored) && /^data:image\/jpeg/.test(after.isle) && after.round && /^data:image\/jpeg/.test(after.head), `放了照片：頁首、跳島當下都是新的那張：${JSON.stringify(after)}`);
 // 版本 712：頁首放的是修過邊的那張照螢幕點數縮好的，所以比寬高比、確定不是沒修的那張
 // 再換成去背的那張（直接存設定再走同一個重畫）：跳島跟頁首用同一張修過邊的
 const cut=await pg.evaluate(async(raw)=>{ localStorage.setItem('mascot-photo',raw); window.renderMascot(); const url=await window.mascotShownUrl(raw); await new Promise(r=>setTimeout(r,200)); const i=document.querySelector('#mascot img'); const u=new Image(); u.src=url; await u.decode(); return { same:i.src!==raw && url!==raw && Math.abs(i.naturalWidth/i.naturalHeight-u.naturalWidth/u.naturalHeight)<0.03, w:i.naturalWidth, h:i.naturalHeight }; },png);
 chk(cut.same, `去背貼紙：頁首顯示修過邊的那張：${JSON.stringify(cut)}`);

 // ── 2. 冷、熱、下雨：吉祥物身上沒有配件 ──
 const wear=await pg.evaluate(async()=>{ const out={}; const fig=()=>document.querySelector('#mascot .mascot-fig'); const m=document.querySelector('#mascot');
   for (const [name,kind,t] of [['cold','clear',8],['hot','clear',34],['rain','rain',20],['storm','storm',20]]) { window.__temp=t; window.Weather.apply(kind); await new Promise(r=>setTimeout(r,80));
     const a=getComputedStyle(fig(),'::after'); const b=getComputedStyle(fig(),'::before'); const mb=getComputedStyle(m,'::before');
     out[name]=[a.content,b.content,mb.content].every((c)=>c==='none'||c==='normal') && !/度|下雨|打雷/.test(m.title); }
   out.rainLayer=document.querySelectorAll('.topbar .wx .wx-drop').length; window.__temp=21; window.Weather.apply('clear'); return out; });
 chk(wear.cold && wear.hot && wear.rain && wear.storm, `冷、熱、下雨、打雷：吉祥物身上都沒有圍巾、草帽、傘，提示也不寫天氣：${JSON.stringify(wear)}`);
 chk(wear.rainLayer>=12, `天氣本身沒動：下雨時頁首照舊有雨絲：${wear.rainLayer}`);

 // ── 3. 去背：深藍舞台背景清掉，頭髮、裙子留著 ──
 const cl=await pg.evaluate(async(raw)=>{ const url=await window.mascotShownUrl(raw);
   const im=new Image(); im.src=url; await im.decode(); const d=document.createElement('canvas'); d.width=im.naturalWidth; d.height=im.naturalHeight; const h=d.getContext('2d'); h.drawImage(im,0,0);
   const id=h.getImageData(0,0,d.width,d.height).data; let navy=0, hair=0, red=0, skin=0;
   for(let i=0;i<id.length;i+=4){ if(id[i+3]<200) continue; const r=id[i], g=id[i+1], b=id[i+2];
     if(r<40&&g<40&&b>r+10) navy++; else if(r<70&&g<50&&b<55) hair++; else if(r>150&&g<80&&b<80) red++; else if(r>200&&g>170&&b>150&&r-b>20) skin++; }
   const o=new Image(); o.src=raw; await o.decode();
   return { changed:url!==raw, navy, hair, red, skin, w:d.width, h:d.height, w0:o.naturalWidth, h0:o.naturalHeight }; },png);
 chk(cl.changed && cl.navy<=12, `深藍舞台背景清掉了（剩 ${cl.navy} 點）：${JSON.stringify(cl)}`);
 chk(cl.hair>=500 && cl.red>=1200 && cl.skin>=500, `深色頭髮、紅裙、臉和腿都留著：頭髮 ${cl.hair}、紅 ${cl.red}、膚色 ${cl.skin}`);
 chk(cl.w<cl.w0, `貼紙跟著變窄（貼著人形重新描白邊）：${cl.w0}×${cl.h0} → ${cl.w}×${cl.h}`);

 chk(errs.length===0, `沒有錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

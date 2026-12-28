// 版本 712（使用者 2026/12/28「我覺得吉祥物的畫質很差，請調整清晰一點的」「我在電腦上跟手機上都看不清楚」）：
//   1. 圈出來的去背貼紙存大張（最長 900px）、不放大小照片；背景清掉、頭髮留著；頁首放大；墨鏡掛在眼睛上
//   2. Safari 只會存 PNG：字串一樣不超過上限
//   3. 每一頁、各種寬度：放大的吉祥物不蓋到可以按的東西
// 全部假資料；吉祥物是畫出來的替身。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9712);
// 替身照片 900×900：深藍舞台、深色長髮、膚色的臉（有眼睛）、紅裙；s＝縮放（小照片用）
const PHOTO=(s)=>`(()=>{ const c=document.createElement('canvas'); c.width=c.height=900*${s}; const g=c.getContext('2d'); g.scale(${s},${s});
 const gr=g.createLinearGradient(0,0,0,900); gr.addColorStop(0,'rgb(20,18,62)'); gr.addColorStop(1,'rgb(15,13,34)'); g.fillStyle=gr; g.fillRect(0,0,900,900);
 let seed=7; const rnd=()=>{ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; };
 for(let i=0;i<9000;i++){ g.fillStyle='rgba('+(rnd()>.5?'60,60,120':'0,0,10')+',.10)'; g.fillRect(rnd()*900,rnd()*900,3,3); }
 g.fillStyle='#2e1f20'; g.beginPath(); g.ellipse(450,230,110,140,0,0,7); g.fill(); g.fillRect(345,230,210,230);
 g.fillStyle='#f0d2c6'; g.beginPath(); g.ellipse(450,240,68,90,0,0,7); g.fill();
 g.fillStyle='#222'; g.fillRect(415,222,18,8); g.fillRect(467,222,18,8);
 g.fillStyle='#c8281e'; g.beginPath(); g.moveTo(375,390); g.lineTo(525,390); g.lineTo(520,520); g.lineTo(630,680); g.lineTo(270,680); g.lineTo(380,520); g.closePath(); g.fill();
 g.fillStyle='#efcdbf'; g.fillRect(370,680,55,160); g.fillRect(475,680,55,160);
 return c.toDataURL('image/png'); })()`;
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const open=async(vp,o={})=>{ const ctx=await br.newContext({viewport:vp,...o}); await ctx.addInitScript(()=>{try{for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');}catch(e){}});
   await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''})); const pg=await ctx.newPage(); pg.errs=[]; pg.on('pageerror',e=>pg.errs.push(e.message)); pg.on('dialog',d=>d.accept());
   await pg.goto('http://localhost:9712/index.html'); await pg.waitForSelector('#mascot'); await pg.waitForSelector('#dropzone'); if(await pg.isVisible('#importer .drawer-close')) await pg.click('#importer .drawer-close'); return pg; };
 // 走真的那條路：選照片 → 圈一圈 → 用這張
 const hang=async(pg,png)=>{ await pg.dispatchEvent('#mascot','click'); await pg.waitForSelector('.mascot-file');
   await pg.setInputFiles('.mascot-file',{name:'m.png',mimeType:'image/png',buffer:Buffer.from(png.split(',')[1],'base64')});
   await pg.waitForFunction(()=>!document.querySelector('.mascot-cut').disabled); await pg.click('.mascot-cut');
   await pg.evaluate(()=>{ const f=document.querySelector('.mascot-crop'); const r=f.getBoundingClientRect(); const k=r.width/900; const P=[[320,60],[450,45],[580,60],[590,200],[590,470],[560,540],[680,700],[600,720],[570,870],[330,870],[300,720],[220,700],[340,540],[310,470],[310,200],[320,60]];
     const ev=(t,p)=>f.dispatchEvent(new PointerEvent(t,{clientX:r.left+p[0]*k,clientY:r.top+p[1]*k,bubbles:true,pointerId:1})); ev('pointerdown',P[0]);
     for(let i=1;i<P.length;i++) for(let n=1;n<=4;n++) ev('pointermove',[P[i-1][0]+(P[i][0]-P[i-1][0])*n/4,P[i-1][1]+(P[i][1]-P[i-1][1])*n/4]); ev('pointerup',P[0]); });
   await pg.evaluate(()=>[...document.querySelectorAll('#editorBody .btn-primary')].find((x)=>/用這張/.test(x.textContent)).click());
   await pg.waitForSelector('#mascot.is-cut img'); await pg.waitForTimeout(300);
   return pg.evaluate(async()=>{ const v=localStorage.getItem('mascot-photo'); const im=new Image(); im.src=v; await im.decode(); const c=document.createElement('canvas'); c.width=im.naturalWidth; c.height=im.naturalHeight; const g=c.getContext('2d'); g.drawImage(im,0,0); const d=g.getImageData(0,0,c.width,c.height).data;
     let navy=0,hair=0,red=0,skin=0,part=0,all=0; for(let i=0;i<d.length;i+=4){ if(d[i+3]>5&&d[i+3]<250) part++; if(d[i+3]<250) continue; all++; const r=d[i],q=d[i+1],b=d[i+2]; if(r<45&&q<45&&b>r+14) navy++; else if(r<75&&q<60&&b<60) hair++; else if(r>150&&q<90&&b<90) red++; else if(r>200&&q>170&&b>150&&r-b>20) skin++; }
     const s=document.querySelector('#mascot img'); const h=s.getBoundingClientRect(); return { type:v.slice(5,15), len:v.length, w:c.width, h:c.height, navy:navy/all, hair:hair/all, red:red/all, skin:skin/all, part, dot:s.naturalWidth/(s.offsetWidth*devicePixelRatio), sharp:/^data:image\/png/.test(s.src), shownH:s.offsetHeight, wear:window.mascotWear(im,'cut') }; }); };

 const phone=await open({width:393,height:852},{isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const big=await hang(phone,await phone.evaluate(PHOTO(1)));
 chk(big.type==='image/webp'&&Math.max(big.w,big.h)>=560&&Math.max(big.w,big.h)<=900&&big.len<400000, `存大張：${big.w}×${big.h}、${big.len} 字（以前最長 154px）`);
 chk(big.navy<0.01&&big.hair>0.12&&big.red>0.15&&big.skin>0.08&&big.part>500, `深藍背景清掉、頭髮裙子臉都在、邊緣是半透明的不是鋸齒：${JSON.stringify(big)}`);
 chk(big.sharp&&Math.abs(big.dot-1)<0.05&&big.shownH>=60&&big.shownH<=76, `頁首照螢幕的點數縮好（${big.dot.toFixed(2)} 倍，不會被放大也不會糊）、手機放大到 ${big.shownH}px（以前 46px）`);
 const eye=big.wear.eyeY/100*big.h; const want=(225-45)/(870-45); chk(Math.abs(eye/big.h-want)<0.07&&big.wear.eyeW<60, `墨鏡掛在眼睛的高度（${big.wear.eyeY}%，眼睛約 ${Math.round(want*100)}%）、比照臉寬：${big.wear.eyeW}%`);
 const small=await hang(phone,await phone.evaluate(PHOTO(0.3)));
 chk(Math.max(small.w,small.h)<=290&&small.dot>=0.98, `小照片不硬放大：${small.w}×${small.h}`);
 // Safari 存不了 webp
 const png=await phone.evaluate(()=>{ const t=HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL=function(k,q){ return t.call(this,k==='image/webp'?'image/png':k,q); }; const c=document.createElement('canvas'); c.width=640; c.height=640; const g=c.getContext('2d'); const id=g.createImageData(640,640); for(let i=0;i<id.data.length;i++) id.data[i]=i%4===3?255:Math.random()*255; g.putImageData(id,0,0); const v=window.mascotCut.stickerData(c); HTMLCanvasElement.prototype.toDataURL=t; return { type:v.slice(5,14), n:v.length }; });
 chk(png.type==='image/png'&&png.n<=380000, `只會存 PNG 的瀏覽器：縮到放得下（${png.n} 字）`);
 const saved=await phone.evaluate(PHOTO(1)).then(async(p)=>{ await hang(phone,p); return phone.evaluate(()=>localStorage.getItem('mascot-photo')); });
 await phone.dispatchEvent('#mascot','click'); await phone.waitForSelector('.mascot-now'); await phone.waitForFunction(()=>document.querySelector('.mascot-now').naturalWidth>0);
 const now=await phone.evaluate(()=>{ const b=document.querySelector('.mascot-now'); return { h:b.getBoundingClientRect().height, frame:document.querySelector('.mascot-crop').offsetHeight, zoom:document.querySelector('.mascot-zoom').offsetHeight, wide:document.documentElement.scrollWidth<=innerWidth }; });
 chk(now.h>300&&!now.frame&&!now.zoom&&now.wide, `點吉祥物先看到大張的：${JSON.stringify(now)}`);
 chk(!phone.errs.length, `手機沒有錯誤：${phone.errs.join(' | ')}`); await phone.context().close();

 const pc=await open({width:1366,height:800}); await pc.evaluate((v)=>{ localStorage.setItem('mascot-photo',v); window.renderMascot(); },saved); await pc.waitForSelector('#mascot.is-cut img');
 for(const w of [360,393,768,1024,1366,1700,1899,1900,2199,2200,2500]){ await pc.setViewportSize({width:w,height:900}); await pc.waitForTimeout(150);
   for(const tab of await pc.evaluate(()=>[...document.querySelectorAll('.tabs .tab')].map((x,i)=>i))){ await pc.evaluate((i)=>document.querySelectorAll('.tabs .tab')[i].click(),tab); await pc.waitForTimeout(120);
     const r=await pc.evaluate(()=>{ const m=document.querySelector('#mascot'); const b=m.querySelector('img').getBoundingClientRect(); const hit=[...document.querySelectorAll('button,a[href],input,select,.tab')].filter((e)=>{ if(m.contains(e)||!e.offsetParent||e.closest('.drawer')) return false; const s=getComputedStyle(e); if(s.visibility==='hidden'||s.opacity==='0') return false; const q=e.getBoundingClientRect(); const ox=Math.min(b.right,q.right)-Math.max(b.left,q.left); const oy=Math.min(b.bottom,q.bottom)-Math.max(b.top,q.top); return ox>6&&oy>8; }).map((e)=>(e.id||e.className||e.tagName)+':'+e.textContent.slice(0,12)); return { hit, h:Math.round(b.height), out:b.right>innerWidth }; });
     if(r.hit.length||r.out) chk(false,`寬 ${w} 第 ${tab+1} 頁：吉祥物蓋到東西 ${JSON.stringify(r)}`); } }
 chk(true,'各寬度、每一頁檢查完');
 chk(!pc.errs.length, `電腦沒有錯誤：${pc.errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過'); await br.close(); srv.close(); process.exit(bad?1:0);
})();

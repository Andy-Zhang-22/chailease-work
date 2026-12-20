// 版本 587（使用者 2026/12/20「都做」＋「他去背沒有處理好」）：
//   1. 詳細頁上方的小海報：大字負責人、為什麼打（不跟底下重複）、上次講到哪（日期新的那則）
//   2. 開工動畫的吉祥物用跟頁首同一張修過邊的貼紙，不再是沒修的原圖
// 全部假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9601);
const TODAY='2026-10-05';
const mk=(id,company,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'2026-10-05',lastDate:'',addedDate:'2026-09-01',...extra});
const SEED=[
  mk('1','甲一有限公司',{owner:'王大明',keyman:'林小姐',source:'每日新名單-2026-10-02',notesRaw:'每日新名單，符合：剛做進出口、剛拿到研發補助'}),
  mk('2','乙二有限公司'),
];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:402,height:880},isMobile:true,hasTouch:true});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{for(const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9601/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(recs)=>{ await window.Store.saveRecords(recs); const now=Date.now();
   await window.Store.addLog({recordId:'1',date:'2026-10-02',text:'老闆說年底要買設備，下週可以過去聊',outcome:'contacted',who:'boss',createdAt:now-90000});
   await window.Store.addLog({recordId:'1',date:'2026-09-20',text:'總機說老闆不在',outcome:'noanswer',who:'desk',createdAt:now-10000});   // 後記、但日期比較舊
   for (const r of recs) await window.Store.setState({recordId:r.id,nextDate:r.nextDate,outcome:r.outcome,lastDate:r.lastDate,updatedAt:now});
 },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);

 // ── 1. 小海報 ──
 const open=async(name)=>{ await pg.locator(`#remindBar .remind-name:has-text("${name}")`).first().click(); await pg.waitForSelector('.drawer-panel .detail-head'); await pg.waitForTimeout(300); };
 await open('甲一');
 const p1=await pg.evaluate(()=>{ const b=document.querySelector('.detail-poster'); const t=(s)=>{ const x=b&&b.querySelector(s); return x?x.textContent.replace(/\s+/g,' ').trim():''; };
   return { has:!!b, owner:t('.dp-owner b'), key:t('.dp-owner'), why:t('.dp-why'), last:t('.dp-last'), dupWhy:document.querySelectorAll('.drawer-panel .brief-why-line').length, size:b?parseFloat(getComputedStyle(b.querySelector('.dp-owner b')).fontSize):0 }; });
 chk(p1.has && p1.owner==='王大明' && /林小姐/.test(p1.key) && p1.size>=24, `海報最上面大字負責人、旁邊窗口：${JSON.stringify(p1)}`);
 chk(/剛做進出口|研發補助/.test(p1.why) && p1.dupWhy===0, `寫為什麼打、底下不再重複一行：${JSON.stringify({why:p1.why,dup:p1.dupWhy})}`);
 chk(/10\/02/.test(p1.last) && /買設備/.test(p1.last) && !/總機/.test(p1.last), `上次講到哪：日期新的那則（不是後記的舊日期）：${p1.last}`);
 await pg.click('.drawer-panel .drawer-close').catch(()=>pg.keyboard.press('Escape')); await pg.waitForTimeout(300);
 await open('乙二');
 const p2=await pg.evaluate(()=>({ has:!!document.querySelector('.detail-poster') }));
 chk(!p2.has, `沒負責人、沒原因、沒講過的不放空海報：${JSON.stringify(p2)}`);

 // ── 2. 開工動畫的吉祥物用修過邊的 ──
 const mz=await pg.evaluate(async()=>{
   window.__forceRitual=true;
   const c=document.createElement('canvas'); c.width=90; c.height=150; const g=c.getContext('2d');
   g.fillStyle='#fff'; g.beginPath(); g.ellipse(45,75,44,74,0,0,7); g.fill();
   g.fillStyle='#262c3c'; g.beginPath(); g.ellipse(45,75,39,69,0,0,7); g.fill();
   g.fillStyle='#e8962c'; g.beginPath(); g.ellipse(45,75,22,50,0,0,7); g.fill();
   const raw=c.toDataURL('image/png'); localStorage.setItem('mascot-photo',raw); window.renderMascot();
   const url=await window.mascotShownUrl(raw);
   document.querySelectorAll('.rt-sheet').forEach(x=>x.remove());
   window.Rituals.opening(true); await new Promise(r=>setTimeout(r,500));
   const im=document.querySelector('.rt-me');
   return { has:!!im, clean:!!im && im.src===url, changed:url!==raw, vis:im?im.style.visibility:'' };
 });
 chk(mz.has && mz.changed && mz.clean && mz.vis==='', `開工動畫的吉祥物是修過邊的那張：${JSON.stringify(mz)}`);

 chk(!errs.length, `沒有錯誤：${errs.join(' | ')}`);
 console.log(bad?`失敗 ${bad} 項`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

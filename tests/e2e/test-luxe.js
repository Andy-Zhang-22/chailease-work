// 百萬質感（版本 633）：全站做工統一——沒有假斜體、面板與卡片圓角細邊沒有偏移色塊、底圖是固定的一層、手機不撐破；只動外觀
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9841);
const TODAY='2026-10-07';
const mk=(i)=>({id:String(i),source:'A.csv',company:`假名第${i}有限公司`,aliases:[],taxId:'300000'+String(10+i),grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-33'+String(10+i),phones:[{digits:'02222233'+String(10+i),ext:'',note:''}],owner:'',keyman:'',industry:'',address:`新北市新莊區中正路${i}號`,city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=Array.from({length:12},(_,i)=>mk(i+1));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const open=async(vp)=>{
  const ctx=await br.newContext({viewport:vp});
  await ctx.addInitScript('window.__forceRitual=false');
  await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
    class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  await ctx.route(/\/leads\//,r=>r.fulfill({status:404,body:''}));
  const pg=await ctx.newPage(); pg.errs=[]; pg.on('pageerror',e=>pg.errs.push(e.message)); pg.on('dialog',d=>d.accept());
  await pg.goto('http://localhost:9841/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); for (const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');
    const now=Date.now(); for(let i=1;i<=4;i++) await window.Store.setState({recordId:String(i),nextDate:'2026-10-07',outcome:'new',updatedAt:now}); },SEED);
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1000);
  return { ctx, pg };
 };
 const { ctx, pg }=await open({width:1300,height:900});
 const s=await pg.evaluate(()=>{ const cs=(q,ps)=>{ const e=document.querySelector(q); return e?getComputedStyle(e,ps||null):null; };
   const sheet=[...document.styleSheets].some((x)=>/luxe\.css/.test(x.href||''));
   const italics=['h1','h2','.tab.is-active','.remind-title','.hud-txt b','.hud-txt small','.remind-name'].map((q)=>[q,cs(q)&&cs(q).fontStyle]).filter(([,v])=>v&&v!=='normal');
   const bar=cs('.remind-bar'), card=cs('#cards .card'), hud=cs('#hudBar'), bg=cs('body'), bb=cs('body','::before');
   return { sheet, italics, bar:{ r:parseFloat(bar.borderTopLeftRadius), w:parseFloat(bar.borderTopWidth), sh:bar.boxShadow },
     card:{ r:parseFloat(card.borderTopLeftRadius), w:parseFloat(card.borderLeftWidth), edge:cs('#cards .card','::before').content },
     hud:parseFloat(hud.borderTopLeftRadius), bodyImg:bg.backgroundImage, before:{ pos:bb.position, pe:bb.pointerEvents, z:bb.zIndex } }; });
 chk(s.sheet, 'luxe.css 有載到');
 chk(s.italics.length===0, `標題、分頁、三格海報、今天要打都沒有假斜體：${JSON.stringify(s.italics)}`);
 chk(s.bar.r>=14 && s.bar.w<=1 && !s.bar.sh.split(/,(?![^(]*\))/).some((x)=>{ const n=(x.match(/-?[\d.]+px/g)||[]).map(parseFloat); return n[0]>0 && n[1]>0 && n[2]===0; }), `今天要打面板：圓角、細邊、沒有偏移色塊：${JSON.stringify(s.bar)}`);
 chk(s.card.r>=12 && s.card.w<=1 && s.card.edge==='""', `名單卡片：圓角細邊，狀態色是一條短直線：${JSON.stringify(s.card)}`);
 chk(s.hud>=16, `三格海報圓角：${s.hud}`);
 chk(s.bodyImg==='none' && s.before.pos==='fixed' && s.before.pe==='none' && s.before.z==='-1', `底圖不再滿版重複，改成固定的一層：${JSON.stringify(s)}`);
 // 詳細頁：圓形關閉鈕、資料列虛線（版本 612 的測試意圖保留）
 await pg.click('#paneList article.card'); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300);
 const d=await pg.evaluate(()=>({ close:getComputedStyle(document.querySelector('#drawer .drawer-close')).borderTopLeftRadius, line:getComputedStyle(document.querySelector('#drawerBody .detail-grid > dt')).borderBottomStyle, h2:getComputedStyle(document.querySelector('#drawerBody h2')).fontStyle }));
 chk(parseFloat(d.close)>=16 && d.line==='dashed' && d.h2==='normal', `詳細頁：圓形關閉鈕、資料列虛線、公司名正體：${JSON.stringify(d)}`);
 chk(pg.errs.length===0, `沒有錯誤：${pg.errs.join(' | ')}`);
 await ctx.close();
 const m=await open({width:390,height:844});
 const w=await m.pg.evaluate(()=>document.documentElement.scrollWidth);
 chk(w<=390, `手機寬度不撐破版面：${w}`);
 chk(m.pg.errs.length===0, `手機沒有錯誤：${m.pg.errs.join(' | ')}`);
 await m.ctx.close();
 await br.close(); srv.close();
 console.log(bad?`${bad} 項失敗`:'全部通過'); process.exit(bad?1:0);
})();

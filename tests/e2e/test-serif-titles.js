// 標題宋體（版本 678）：標題、公司名、分頁名用思源宋體；內文、電話、按鈕照舊；有筆觸感的小標照舊；字型還沒到先顯示系統字
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9879);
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
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());
  const pg=await ctx.newPage(); pg.errs=[]; pg.on('pageerror',e=>pg.errs.push(e.message)); pg.on('dialog',d=>d.accept());
  await pg.goto('http://localhost:9879/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); for (const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');
    const now=Date.now(); for(let i=1;i<=4;i++) await window.Store.setState({recordId:String(i),nextDate:'2026-10-07',outcome:'new',updatedAt:now}); },SEED);
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1000);
  return { ctx, pg };
 };
 const { ctx, pg }=await open({width:1300,height:900});
 const ff=(q)=>pg.evaluate((q)=>{ const e=document.querySelector(q); return e?getComputedStyle(e).fontFamily:''; },q);
 const serif=/^(?:Icon3D, )?"?Noto Serif TC/, html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 chk(/family=Noto\+Serif\+TC[^"]*display=swap/.test(html), 'index.html 載入思源宋體，而且字型沒到先顯示系統字（display=swap）');
 for (const q of ['.brand h1','.tab','.remind-name','#cards .card .card-name']) { const v=await ff(q); chk(serif.test(v) && /Noto Sans TC|PingFang TC/.test(v), `${q} 用宋體、載不到有原本的字墊著：${v.slice(0,70)}`); }
 for (const q of ['body','#cards .card a[href^="tel:"]','.remind-bar button']) { const v=await ff(q); chk(!!v && !/Noto Serif/.test(v) && /Inter/.test(v), `${q} 照舊（數字用 Inter）：${v.slice(0,50)}`); }
 const br2=await ff('.remind-head .remind-title'); chk(/LXGW WenKai TC/.test(br2), `有筆觸感的小標照舊：${br2.slice(0,40)}`);
 await pg.click('#paneList article.card'); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300);
 const h2=await ff('#drawerBody h2'); chk(serif.test(h2), `詳細頁公司名用宋體：${h2.slice(0,40)}`);
 const st=await pg.evaluate(()=>[...document.querySelectorAll('#drawerBody h2, .brand h1, .tab')].every((e)=>getComputedStyle(e).fontStyle==='normal')); chk(st, '標題沒有假斜體（版本 633 的意圖保留）');
 chk(pg.errs.length===0, `沒有錯誤：${pg.errs.join(' | ')}`);
 await ctx.close();
 const m=await open({width:390,height:844});
 const w=await m.pg.evaluate(()=>document.documentElement.scrollWidth);
 chk(w<=390, `手機寬度不撐破版面：${w}`);
 await m.ctx.close();
 await br.close(); srv.close();
 console.log(bad?`${bad} 項失敗`:'全部通過'); process.exit(bad?1:0);
})();

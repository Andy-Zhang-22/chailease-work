// 通話重點（版本 616）：設定 call-brief 有這家 → 詳細頁上方一張小卡（建議、上次卡在哪、開場、老闆會不會自己接）
// 1) 有重點的顯示；格式不對（建議不是五種之一）的不顯示；沒有的不顯示
// 2) 整理之後又記了通話 → 那一家的小卡收起來；記的是備註（不是通話）不收
// 3) 內容只當文字顯示（不會變成標籤），不改洽談狀態與下次聯絡日
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9971);
const TODAY='2026-10-07';   // 週三
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const NAMES=['','有重點的','格式不對的','沒整理的','會再記通話的','只記備註的'];
const SEED=NAMES.slice(1).map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9971/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now(); const at=now-3600000;   // 一小時前整理的
   for (const id of ['1','2','3','4','5']) await window.Store.setState({recordId:id,nextDate:'2026-10-07',outcome:'contacted',updatedAt:now});
   const b=(v,x)=>({v,when:'',why:'上週老闆說月底要進料',stuck:'老闆在忙，請月底再打',opener:'王董您好，上次說月底進料，想跟您對一下',boss:'會',bw:'老闆接過',at,...x});
   await window.Store.setSetting('call-brief',JSON.stringify({at,by:{
     '1':b('等到期再打',{when:'2027-03',why:'<b>粗體</b>不會變標籤',auto:1}),
     '2':b('馬上打'),
     '4':b('現在打'),
     '5':b('排後面',{boss:'亂填',opener:''}),
   }})); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const open=async(name)=>{ await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; }); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 const brief=()=>pg.evaluate(()=>{ const b=document.querySelector('#drawerBody .call-brief'); return b?{text:b.textContent,tags:b.querySelectorAll('b').length,v:b.querySelector('.call-brief-v').textContent}:null; });

 await open('有重點的');
 let b=await brief();
 chk(b && b.v==='等到期再打（2027 年 3 月）' && /上次卡在：老闆在忙，請月底再打/.test(b.text) && /開場：王董您好/.test(b.text) && /老闆多半自己接（老闆接過）/.test(b.text) && /自動整理的通話重點/.test(b.text) && /後台當天會照新紀錄重寫/.test(b.text), `有重點的：建議、卡在哪、開場、老闆都顯示：${b&&b.text}`);
 chk(b && b.tags===0 && /<b>粗體<\/b>/.test(b.text), '內容只當文字顯示，不會變成標籤');
 await open('格式不對的');
 chk(!(await brief()), '建議不是五種之一：不顯示');
 await open('沒整理的');
 chk(!(await brief()), '沒整理過的：不顯示');
 await open('只記備註的');
 b=await brief();
 chk(b && b.v==='排後面' && !/自動整理/.test(b.text) && !/開場/.test(b.text) && !/自己接/.test(b.text), `沒開場、老闆欄亂填的：那兩行不出現：${b&&b.text}`);

 // 2) 整理之後又記了通話 → 收起來
 await open('會再記通話的');
 chk(!!(await brief()), '記通話之前：有小卡');
 await pg.evaluate(()=>{ window.__now+=60000; });
 await pg.fill('#drawerBody .logform textarea','老闆說下週再約');
 await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(700);
 await open('會再記通話的');
 chk(!(await brief()), '整理之後又記了通話：小卡收起來');
 const st=await pg.evaluate(async()=>{ const s=(await window.Store.allStates()).find(x=>x.recordId==='1'); return {o:s.outcome,n:s.nextDate}; });
 chk(st.o==='contacted' && st.n==='2026-10-07', `有重點的那家：洽談狀態與下次聯絡日沒被改：${JSON.stringify(st)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

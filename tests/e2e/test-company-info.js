// 公司介紹與消息（版本 738）：設定 company-info 有這家 → 詳細頁一張小卡、出門前小卡多幾列
// 1) 查得到：在做、客戶、消息（日期＋連結）；查不到照實寫；沒查過的不顯示
// 2) 有約拜訪的多「拜訪可以聊的」，過了那天就不顯示；出門前小卡也有
// 3) 內容只當文字顯示；不改洽談狀態與下次聯絡日
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9978);
const TODAY='2026-10-07';   // 週三
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const NAMES=['','查得到的','查不到的','沒查過的','拜訪過了的'];
const SEED=NAMES.slice(1).map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9978/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); for (const k of ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt']) localStorage.setItem(k,'0');
   const now=Date.now();
   for (const id of ['1','2','3','4']) await window.Store.setState({recordId:id,nextDate:'2026-10-07',outcome:'contacted',updatedAt:now});
   await window.Store.addLog({recordId:'1',date:'2026-10-06',text:'約好過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-08',createdAt:now-1000});
   await window.Store.setState({recordId:'1',nextDate:'2026-10-08',outcome:'contacted',updatedAt:now});
   const deep=(d)=>({for:d,talk:[{t:'原料漲價',u:'https://news.test/9'}],ask:['材料先墊多少？'],care:['先不要談利率']});
   const news=[{d:'2026-09-01',t:'<b>拿到</b>新訂單',u:'https://news.test/1'},{d:'2025-12-04',t:'搬新廠',u:'https://news.test/2'},{d:'2026-08-01',t:'壞連結',u:'javascript:alert(1)'}];
   const {by}=window.CompanyInfo.merge({},[
     {taxId:'30000001',ok:true,what:'做假零件',cust:'假客戶',news,src:['https://a.test/'],deep:deep('2026-10-08')},
     {taxId:'30000002',ok:false},
     {taxId:'30000004',ok:true,what:'做別的',deep:deep('2026-10-06')}],now);
   await window.Store.setSetting('company-info',JSON.stringify({at:now,by})); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const open=async(name)=>{ await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; }); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 const card=()=>pg.evaluate(()=>{ const b=document.querySelector('#drawerBody .co-info'); return b?{text:b.textContent,b:b.querySelectorAll('b').length,links:[...b.querySelectorAll('a')].map(a=>a.href),visit:!!b.querySelector('.co-info-visit'),open:b.querySelectorAll('details[open]').length}:null; });

 await open('查得到的');
 let c=await card();
 chk(c && /在做：做假零件/.test(c.text) && /客戶：假客戶/.test(c.text) && /9\/1　<b>拿到<\/b>新訂單/.test(c.text) && /2025\/12\/4　搬新廠/.test(c.text), `在做、客戶、消息都有：${c&&c.text}`);
 chk(c && c.b===0 && !/壞連結/.test(c.text) && c.links.every((u)=>/^https:/.test(u)), '只當文字顯示；不是 https 的消息不收');
 chk(c && c.visit && c.open===0 && /10\/8 拜訪可以聊的/.test(c.text) && /「材料先墊多少？」/.test(c.text), '有約拜訪：多一行「拜訪可以聊的」，預設收著');
 await open('查不到的'); c=await card();
 chk(c && /網路上查不到這家在做什麼/.test(c.text), '查不到的照實寫');
 await open('沒查過的');
 chk(!(await card()), '沒查過的不顯示');
 await open('拜訪過了的'); c=await card();
 chk(c && /做別的/.test(c.text) && !c.visit, '拜訪那天過了：只留公司介紹');
 await pg.evaluate(()=>{ document.getElementById('drawer').hidden=true; });
 await pg.waitForSelector('#visitGoalBar .isle-brief'); await pg.click('#visitGoalBar .isle-brief'); await pg.waitForSelector('#editorBody .brief-card');
 const t=await pg.textContent('#editorBody .brief-card');
 chk(/在做做假零件/.test(t) && /可以聊原料漲價/.test(t) && /可以問「材料先墊多少？」/.test(t) && /要注意先不要談利率/.test(t), `出門前小卡也有：${t}`);
 const st=await pg.evaluate(async()=>{ const s=(await window.Store.allStates()).find(x=>x.recordId==='2'); return {o:s.outcome,n:s.nextDate}; });
 chk(st.o==='contacted' && st.n==='2026-10-07', '洽談狀態與下次聯絡日沒被改');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

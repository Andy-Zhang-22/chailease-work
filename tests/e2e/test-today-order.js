// 今天要打照時機排（版本 573；使用者 2026/12/19 看了「每天哪些值得打」的順序說「合併」）：
//   約好時間的回撥（照舊最前）→ 14 天內談過該回撥的（快滿 14 天的先；昨天沒接、上週談過的也算；只有備註或沒接的不算）
//   → 盯時機有新事件的（要用錢的事先、訴訟後）→ 自己加進來還沒講到話的 → 系統挑的每日新名單 → 其他 → 例行回訪
//   只動顯示的先後：每家的下次聯絡日不變
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9873);
const TODAY='2026-12-01';   // 週二
const mk=(id,o)=>Object.assign({id,source:'A.csv',company:`${id}測試有限公司`,aliases:[],taxId:'',grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:null,addedDate:'2026-06-01',importedAt:1},o||{});
// 盯時機：錢事＝剛登記工廠（公開名單）、訴事＝多一件官司
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'\uFEFF'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const LAW=(stage)=>JSON.stringify({generatedAt:'2026-11-30T20:00:00.000Z',counts:{docs:1},big:{},cases:stage>=2?[['TPD','2026-11-25','115審補9','F',3953000,['訴事測試有限公司'],['外面的建設有限公司']]]:[]});
const FAC=csv('統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數',[
 ['86100001','錢事測試有限公司','新北市新莊區中正路4號','25','金屬製品製造業','109/03/01','202611','','20000000','金屬模具','有限公司','1']]);
const IDX=(f,n)=>JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],months:24,total:n,withPhone:0,recent:n,latestYm:'2026/11',files:[{path:f,rows:n}]});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 let stage=1;
 await ctx.route('**/leads/**',r=>{ const u=r.request().url().split('?')[0];
   if(/leads\/lawsuit\/index\.json$/.test(u)) return r.fulfill({status:200,contentType:'application/json',body:LAW(stage)});
   if(stage>=2 && /leads\/factory\/index\.json$/.test(u)) return r.fulfill({status:200,contentType:'application/json',body:IDX('factory.csv',1)});
   if(stage>=2 && /leads\/factory\/factory\.csv$/.test(u)) return r.fulfill({status:200,contentType:'text/csv',body:FAC});
   return r.fulfill({status:404,body:''}); });
 const pg=await ctx.newPage({viewport:{width:1300,height:1300}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9873/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const recs=[
  mk('回三',{outcome:'contacted',lastDate:'2026-11-28'}),          // 3 天前談過
  mk('回十二',{outcome:'contacted',lastDate:'2026-11-19'}),        // 12 天前談過 → 比回三前面
  mk('回沒接',{outcome:'contacted',lastDate:'2026-11-30'}),        // 上週談過、昨天沒接 → 照舊算 14 天內談過
  mk('只沒接',{source:'登記清冊-20261120-1家.csv'}),               // 自己加的，只打過沒接 → 還是自己加的那一層
  mk('只備註',{outcome:'contacted',lastDate:'2026-09-01'}),        // 9 月談過，上週只記了備註 → 不算 14 天內談過
  mk('錢事',{taxId:'86100001',company:'錢事測試有限公司',nextDate:''}),
  mk('訴事',{company:'訴事測試有限公司',nextDate:''}),
  mk('自己加',{source:'登記清冊-20261130-1家.csv'}),
  mk('系統挑',{source:'每日新名單-2026-12-01.csv'}),
  mk('舊名單',{outcome:'contacted',lastDate:'2026-11-01'}),         // 30 天前談過 → 其他
  mk('例行',{outcome:'contacted',lastDate:'2026-07-01'}),           // 45 天以上沒進展 → 例行回訪最後
  mk('約時間',{outcome:'contacted',lastDate:'2026-07-01'}),         // 約好 15:00 回撥 → 照舊最前
 ];
 await pg.evaluate(async({recs,TODAY})=>{ await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('main-cap','30'); localStorage.setItem('main-cap-rev','550'); localStorage.setItem('auto-rebalance','0');
   const now=Date.now(); const day=86400000;
   for (const r of recs) if (r.lastDate) await window.Store.setState({recordId:r.id,outcome:'contacted',lastDate:r.lastDate,nextDate:r.nextDate||'',updatedAt:now});
   await window.Store.addLog({recordId:'回三',date:'2026-11-28',text:'說下週再聊',outcome:'contacted',who:'boss',createdAt:now-3*day});
   await window.Store.addLog({recordId:'回十二',date:'2026-11-19',text:'月底再問',outcome:'contacted',createdAt:now-12*day});
   await window.Store.addLog({recordId:'回沒接',date:'2026-11-24',text:'老闆說再想想',outcome:'contacted',who:'boss',createdAt:now-7*day});
   await window.Store.addLog({recordId:'回沒接',date:'2026-11-30',text:'',outcome:'noanswer',who:'none',createdAt:now-1*day});
   await window.Store.setState({recordId:'回沒接',outcome:'noanswer',lastDate:'2026-11-30',nextDate:TODAY,updatedAt:now});
   await window.Store.addLog({recordId:'只沒接',date:'2026-11-27',text:'',outcome:'noanswer',who:'none',createdAt:now-4*day});
   await window.Store.setState({recordId:'只沒接',outcome:'noanswer',lastDate:'2026-11-27',nextDate:TODAY,updatedAt:now});
   await window.Store.addLog({recordId:'只備註',date:'2026-09-01',text:'說年底再看',outcome:'contacted',createdAt:now-91*day});
   await window.Store.addLog({recordId:'只備註',date:'2026-11-27',text:'待辦：查本餘',outcome:'contacted',kind:'note',createdAt:now-4*day});
   await window.Store.addLog({recordId:'舊名單',date:'2026-11-01',text:'暫時不用',outcome:'contacted',createdAt:now-30*day});
   await window.Store.setState({recordId:'約時間',outcome:'contacted',lastDate:'2026-07-01',nextDate:TODAY,remindAt:new Date(TODAY+'T15:00:00').getTime(),updatedAt:now});
   for (const id of ['錢事','訴事']) await window.Store.setState({recordId:id,outcome:'new',nextDate:'',watch:{since:'2026-11-20',known:[]},updatedAt:now});
 }, {recs,TODAY});
 stage=2;
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(6500);   // 公開名單晚幾秒才在背景載
 const order=await pg.evaluate(()=>window.todayOrder());
 const ids=order.map(x=>x.id); const pos=(id)=>ids.indexOf(id);
 console.log(JSON.stringify(order));
 chk(ids.length===12, `12 家都在今天要打：${ids.length}`);
 chk(pos('約時間')===0, '約好時間的回撥照舊排最前');
 chk(pos('回十二')<pos('回三') && pos('回十二')===1, '14 天內談過的接著排，快滿 14 天的先');
 chk(pos('回沒接')>pos('回十二') && pos('回沒接')<pos('回三'), '上週談過、昨天沒接的照舊算 14 天內談過（照講到話那天算 7 天）');
 chk(pos('錢事')>pos('回三') && pos('錢事')<pos('訴事'), '盯時機有新事件的排在回撥後面，登記工廠這種要用錢的事排在訴訟前面');
 chk(pos('自己加')>pos('訴事') && pos('只沒接')>pos('訴事') && pos('自己加')<pos('系統挑') && pos('只沒接')<pos('系統挑'), '自己加進來還沒講到話的（含只打過沒接的）排在系統挑的前面');
 chk(pos('系統挑')<pos('舊名單') && pos('系統挑')<pos('只備註'), '系統挑的每日新名單排在其他前面');
 chk(pos('只備註')>pos('系統挑'), '只記了備註不算 14 天內談過');
 chk(pos('例行')===ids.length-1, '例行回訪照舊最後');
 const bar=((await pg.textContent('#remindBar'))||'');
 const bp=(n)=>bar.indexOf(n);
 chk(bp('回十二測試')<bp('錢事測試')&&bp('錢事測試')<bp('自己加測試')&&bp('自己加測試')<bp('系統挑測試')&&bp('系統挑測試')<bp('舊名單測試'), '畫面上的提醒列就是這個順序');
 const dates=await pg.evaluate(()=>Object.fromEntries(window.customerViews().map(v=>[v.id,v.nextDate||''])));
 chk(['回三','回十二','回沒接','只沒接','只備註','自己加','系統挑','舊名單','例行','約時間'].every(id=>dates[id]===TODAY) && dates['錢事']==='' && dates['訴事']==='', `下次聯絡日都沒動：${JSON.stringify(dates)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

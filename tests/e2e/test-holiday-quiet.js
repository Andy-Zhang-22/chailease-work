// 放假那天的「今天要打」（版本 634；使用者 2026/12/25：「紅字放假的話應該不會有要打的電話吧」）：
//   12/25 行憲紀念日：只列自己排在今天的（約在今天幾點的回撥、固定在今天的），前一天沒打的回撥、別天的回撥、盯時機新事件先收著
//   12/28 上班：收著的照舊出現；資料都沒改
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9634);
const mk=(id,company,taxId,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2020',capital:'20,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'2026-12-10',addedDate:'2026-06-01'},o||{});
const LAW=JSON.stringify({generatedAt:'2026-12-23T20:00:00.000Z',counts:{docs:1},big:{},cases:[
 ['TPD','2026-12-22','115審補9','F',3953000,['丁盯著工程有限公司'],['庚外面的建設有限公司']]]});
const ms=(s)=>new Date(s).getTime();
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const run=async(now)=>{
  const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
  await ctx.addInitScript(`{ const real=Date; window.__now=new real('${now}').getTime();
    class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('new-quota-rev','451');}catch(e){}});
  await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
  await ctx.route('**/leads/lawsuit/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LAW}));
  const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
  await pg.goto('http://localhost:9634/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(async({recs,t})=>{
    await window.Store.saveRecords(recs);
    const S={
      '1':{nextDate:'2026-12-24',remindAt:t.r1},                // 昨天約 14:00 回撥、沒打
      '2':{nextDate:'2026-12-25',remindAt:t.r2},                // 自己約在假日當天 15:00
      '3':{nextDate:'2026-12-25',pinDate:true},                 // 自己固定在今天
      '4':{nextDate:null,watch:{since:'2026-12-01',known:[]}},  // 盯時機，有一件新官司
      '5':{nextDate:'2026-12-28',remindAt:t.r5},                // 約好下週一 11:00
    };
    for (const r of recs) await window.Store.setState(Object.assign({recordId:r.id,outcome:'contacted',lastDate:'2026-12-10',updatedAt:Date.now()},S[r.id]));
  },{recs:[mk('1','甲昨天回撥有限公司','86100001'),mk('2','乙假日約好有限公司','86100002'),mk('3','丙固定今天有限公司','86100003'),mk('4','丁盯著工程有限公司','86100004'),mk('5','戊下週回撥有限公司','86100005')],
     t:{r1:ms('2026-12-24T14:00:00+08:00'),r2:ms('2026-12-25T15:00:00+08:00'),r5:ms('2026-12-28T11:00:00+08:00')}});
  await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(6500);
  const order=await pg.evaluate(()=>window.todayOrder().map(x=>`${x.id}:${x.kind}`));
  const hits=await pg.evaluate(()=>(window.customerViews().find(v=>v.id==='4')||{}).watchHits||[]);
  const states=await pg.evaluate(async()=>(await window.Store.allStates()).map(s=>[s.recordId,s.nextDate||'',s.remindAt||0]).sort());
  await ctx.close();
  return { order, hits, states, errs };
 };
 const h=await run('2026-12-25T10:00:00+08:00');
 chk(h.order.includes('2:timed') && h.order.includes('3:date'), `假日照列自己排在今天的（約今天 15:00、固定今天）：${h.order.join(' ')}`);
 chk(!h.order.some(x=>/^1:/.test(x)), '昨天沒打的回撥假日先收著');
 chk(!h.order.some(x=>/^5:/.test(x)), '下週一的回撥假日不列');
 chk(!h.order.some(x=>/^4:/.test(x)), `盯時機的新事件假日不列（資料上有 ${h.hits.length} 件新事件）`);
 const w=await run('2026-12-28T10:00:00+08:00');
 chk(w.order.includes('1:timed') && w.order.includes('5:timed'), `12/28 上班：昨天沒打的、今天的回撥都出現：${w.order.join(' ')}`);
 chk(w.hits.length>0 && w.order.includes('4:watch'), `12/28 上班：盯時機的新事件出現（${w.hits.length} 件）`);
 const nd=Object.fromEntries(h.states.map(s=>[s[0],s[1]]));
 chk(nd['1']==='2026-12-24' && nd['5']==='2026-12-28' && nd['2']==='2026-12-25' && nd['3']==='2026-12-25', `只動顯示，日期都沒改：${JSON.stringify(nd)}`);
 chk(h.errs.length===0 && w.errs.length===0, `沒有 JS 錯誤：${h.errs.concat(w.errs).join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

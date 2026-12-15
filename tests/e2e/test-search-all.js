// 搜尋欄有字就不套篩選（版本 555，使用者：「當我在搜尋欄找公司時，請忽略篩選的所有條件」）：隱藏中租往來、隱藏禁止推廣、更多篩選裡的條件都不算；字清掉就照原本的條件
const { chromium } = require('playwright');
const openFilters=async(p)=>p.evaluate(()=>{const f=document.querySelector('#filters');if(f&&!f.classList.contains('is-open'))document.querySelector('#btnFilters').click();});
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9813);
const mk=(id,company,notes,extra)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2012',capital:'1,500',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:notes,timeline:[],outcome:'contacted',nextDate:'2099-12-31',lastDate:'2026-09-01',addedDate:'2026-09-01'},extra||{});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(); await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1200,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9813/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); },
   [mk('1','甲乙往來有限公司','2026/09/01 目前與中租有往來，承作中'),mk('2','甲乙普通有限公司','2026/09/01 有興趣'),mk('3','丙丁普通有限公司',''),
    mk('4','甲乙沒電話有限公司','',{phoneRaw:'',phones:[]}),mk('5','甲乙禁推有限公司','',{outcome:'declined'})]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const names=async()=>pg.$$eval('#cards .card .card-name',a=>a.map(x=>x.textContent.trim()).sort().join('|'));
 const type=async(v)=>{ await pg.fill('#search',v); await pg.waitForTimeout(400); };
 const before=await names();
 chk(!before.includes('甲乙往來有限公司'), `沒搜尋時中租往來的照舊藏著：${before}`);
 await type('甲乙往來');
 chk((await names())==='甲乙往來有限公司' && await pg.isChecked('#hideDealing'), `搜尋找得到藏起來的中租往來，勾選沒被動到：${await names()}`);
 chk(/沒套篩選/.test(await pg.textContent('#listSummary')), `筆數那行寫沒套篩選：${await pg.textContent('#listSummary')}`);
 await type('');
 chk((await names())===before && !/沒套篩選/.test(await pg.textContent('#listSummary')), `字清掉就回到原本的：${await names()}`);
 // 更多篩選點「無電話」→ 只剩一家；搜尋「甲乙」時全部四家都找得到（含禁止推廣的）
 await openFilters(pg);
 await pg.locator('#fltPhone .chip',{hasText:'無電話'}).click(); await pg.waitForTimeout(300);
 const onlyNoTel=await names();
 chk(onlyNoTel==='甲乙沒電話有限公司', `篩選無電話：${onlyNoTel}`);
 await type('甲乙');
 chk((await names()).split('|').length===4 && !(await names()).includes('丙丁'), `搜尋時篩選不算，四家都在：${await names()}`);
 await type('查無此字');
 chk(/找不到這幾個字/.test(await pg.textContent('#emptyState')), `真的沒有時講清楚：${(await pg.textContent('#emptyState')).trim()}`);
 await type('');
 chk((await names())===onlyNoTel && (await pg.locator('#fltPhone .chip',{hasText:'無電話'}).getAttribute('aria-pressed'))==='true', `字清掉，無電話的篩選還在：${await names()}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

// 版本 565（使用者 12/17 看了刪除原因檢視「好」）：自己從找名單按「加入」的公司，加入後馬上查董監事，
//   母公司是上市櫃／成立 12 年以上的在卡片與詳細頁提醒；只是提醒，不改狀態；不是自己加入的不標
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9853);
const TODAY='2026-12-01';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const LIDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',total:1});
const COMP=csv('市場別,公司代號,公司名稱,公司簡稱,統一編號,產業別',[['上櫃','9998','戊上櫃股份有限公司','戊上櫃','89000009','電子工業']]);
const G0V={'89000041':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000031,'老母股份有限公司']}]},   // 母公司 2010 年成立（16 年）
 '89000042':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000009,'戊上櫃股份有限公司']}]},            // 母公司上櫃
 '89000043':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000032,'新母股份有限公司']}]},              // 母公司 2020 年成立：不標
 '89000044':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000031,'老母股份有限公司']}]},              // 不是自己加入的：不標
 '89000045':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000031,'老母股份有限公司']}]},              // 版本 719：第一次被限流
 '89000046':{'公司名稱':'某公司','董監事名單':[{'所代表法人':[89000033,'斷母股份有限公司']}]},              // 版本 719：母公司的成立日連不上
 '89000033':{'公司名稱':'斷母股份有限公司','核准設立日期':{year:1991,month:5,day:1},'董監事名單':[]},
 '89000031':{'公司名稱':'老母股份有限公司','核准設立日期':{year:2010,month:5,day:1},'董監事名單':[]},
 '89000032':{'公司名稱':'新母股份有限公司','核准設立日期':{year:2020,month:5,day:1},'董監事名單':[]}};
const one=(name,tax)=>csv('公司名稱,統編,電話,地址(至少填到行政區/路名)',[[name,tax,'02-2990-1234','新北市新莊區中正路1號']]);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},serviceWorkers:'block'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('rate-filter-default','0');}catch(e){} window.__parentHint=true;});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/listed/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:LIDX}));
 await ctx.route('**/leads/listed/owners.json*',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
 await ctx.route('**/leads/listed/companies.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:COMP}));
 const asked=[]; const down=new Set(); const limited=(r)=>r.fulfill({status:429,contentType:'application/json',body:'{}'});   // 跟真的一樣不帶 CORS
 await ctx.route(/company\.g0v\.ronny\.tw|twcompany\.openfun\.app/,r=>{ const id=r.request().url().split('/').pop(); asked.push(id); if(down.has(id)) return limited(r);
   r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({data:G0V[id]||{'公司名稱':'某公司','董監事名單':[]}})}); });
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9853/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const add=async(file,text)=>{ await pg.evaluate(async({file,text})=>{ await window.importQuiet(new File([text],file,{type:'text/csv'})); },{file,text}); await pg.waitForTimeout(3500); };
 await add('主力.csv',one('丁主力有限公司','89000044'));
 await add('登記清冊-2026-12-01-1家.csv',one('甲老母子有限公司','89000041'));
 await add('出進口廠商-2026-12-01-1家.csv',one('乙上櫃子有限公司','89000042'));
 await add('新設工廠-2026-12-01-1家.csv',one('丙新母子有限公司','89000043'));
 const vs=await pg.evaluate(()=>window.customerViews().map(v=>({c:v.company.slice(0,1),p:v.parentHint&&v.parentHint.kind,y:v.parentHint&&v.parentHint.year,st:v.status||'',blocked:!!v.blocked})));
 const by=Object.fromEntries(vs.map(v=>[v.c,v]));
 chk(by['甲']&&by['甲'].p==='old'&&by['甲'].y===2010, `自己加入、母公司 2010 年成立 → 提醒老公司：${JSON.stringify(by['甲'])}`);
 chk(by['乙']&&by['乙'].p==='listed', `自己加入、母公司上櫃 → 提醒上市櫃：${JSON.stringify(by['乙'])}`);
 chk(by['丙']&&!by['丙'].p, `自己加入、母公司 2020 年成立 → 不標：${JSON.stringify(by['丙'])}`);
 chk(by['丁']&&!by['丁'].p&&!asked.includes('89000044'), `不是自己加入的不查、不標：${JSON.stringify(by['丁'])}；查過 ${asked.join(',')}`);
 chk(vs.every(v=>!v.blocked), '只是提醒：沒有任何一家被標禁止推廣');
 await pg.evaluate(()=>{ const all=document.querySelector('[data-view="all"]'); if(all) all.click(); }); await pg.waitForTimeout(400);
 const txt=await pg.evaluate(()=>document.body.innerText);
 chk(/🏢 母公司成立 16 年/.test(txt)&&/🏢 母公司是上市櫃/.test(txt), '卡片上看得到兩種提醒');
 // 版本 719：加入當下被限流，恢復後自己補上，不用打開詳細頁
 const hint=(c)=>pg.evaluate((c)=>{ const v=window.customerViews().find(x=>x.company.startsWith(c)); return v?{p:v.parentHint?v.parentHint.kind:'',done:v.corpsPh}:null; },c);
 const later=async(min)=>{ await pg.evaluate((m)=>{ window.__now+=m*60000; },min); await pg.evaluate(()=>window.parentHintTick()); };
 down.add('89000045'); await add('政府標案得標-2026-12-01-1家.csv',one('戊限流子有限公司','89000045')); await pg.waitForTimeout(8500);
 let h=await hint('戊'); const tries=asked.filter(x=>x==='89000045').length;
 chk(h&&!h.p&&!h.done&&tries===3, `被限流：重試 3 次、不記成查過：${JSON.stringify(h)}，問了 ${tries} 次`);
 await pg.evaluate(()=>window.parentHintTick()); chk(asked.filter(x=>x==='89000045').length===3, '還沒到時間不再問');
 down.clear(); await later(2); h=await hint('戊'); chk(h&&h.p==='old'&&h.done, `恢復後自己補上提醒：${JSON.stringify(h)}`);
 down.add('89000033'); await add('出進口廠商-2026-12-01-1家-2.csv',one('己斷線子有限公司','89000046')); await pg.waitForTimeout(8500);
 h=await hint('己'); chk(h&&!h.p&&!h.done, `母公司的成立日連不上：不算查完：${JSON.stringify(h)}`);
 down.clear(); await later(2); h=await hint('己'); chk(h&&h.p==='old', `成立日查到後標出來：${JSON.stringify(h)}`);
 // 提醒上線前就查過董監事、沒看母公司的（沒有 corps.ph）：補查
 await pg.evaluate(async()=>{ const v=window.customerViews().find(x=>x.company.startsWith('甲')); await window.saveStateForTest(v.id,{corps:{at:window.__now,foreign:[],haven:[],n:1,bd:0}}); });
 h=await hint('甲'); chk(h&&!h.p&&!h.done, `（準備）以前查過、沒看母公司：${JSON.stringify(h)}`);
 await pg.evaluate(()=>window.parentHintTick()); h=await hint('甲'); chk(h&&h.p==='old', `補查後標出來：${JSON.stringify(h)}`);
 const n=asked.length; await pg.evaluate(()=>window.parentHintTick()); chk(asked.length===n, '都查完就不再問');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

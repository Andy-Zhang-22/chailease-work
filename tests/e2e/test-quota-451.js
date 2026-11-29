// 版本 451（使用者 11/29 看了成效表「照你說的做看看」）：每天新名單 15 → 10 家。
// 只在還是 15 的時候改一次；改過之後使用者自己調回 15 或別的數字都不再動；本來就不是 15 的不碰。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9647);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const open=async(quota)=>{
   const ctx=await br.newContext({serviceWorkers:'block'});
   await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
   const pg=await ctx.newPage(); pg.on('dialog',d=>d.accept());
   await pg.goto('http://localhost:9647/index.html'); await pg.waitForSelector('#dropzone');
   await pg.evaluate((q)=>{ localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); if(q) localStorage.setItem('new-quota',q); },quota);
   await pg.reload(); await pg.waitForSelector('#dropzone'); await pg.waitForTimeout(600);
   return {ctx,pg};
 };
 const state=(pg)=>pg.evaluate(()=>({q:localStorage.getItem('new-quota'),rev:localStorage.getItem('new-quota-rev')}));
 const feed=(pg)=>pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false}).catch(()=>null));

 // 1. 還是 15：挑名單時改成 10，記下改過了
 let {ctx,pg}=await open('15');
 await feed(pg); await pg.waitForTimeout(400);
 let s=await state(pg);
 chk(s.q==='10' && s.rev==='451', `原本 15 家：改成 10 家、記下改過了：${JSON.stringify(s)}`);
 const synced=await pg.evaluate(async()=>{ const all=(await window.Store.getMeta('settings'))||{}; return {q:(all['new-quota']||{}).v,rev:(all['new-quota-rev']||{}).v}; });
 chk(synced.q==='10' && synced.rev==='451', `新的數字與記號都寫進會同步的設定，別台打開是同一個：${JSON.stringify(synced)}`);
 // 2. 之後自己調回 15：不再動
 await pg.evaluate(()=>localStorage.setItem('new-quota','15'));
 await feed(pg); await pg.waitForTimeout(300);
 s=await state(pg);
 chk(s.q==='15', `改過之後自己調回 15：不再被改：${JSON.stringify(s)}`);
 await ctx.close();

 // 3. 本來就不是 15（自己設過 20）：不碰，只記下看過了
 ({ctx,pg}=await open('20'));
 await feed(pg); await pg.waitForTimeout(300);
 s=await state(pg);
 chk(s.q==='20' && s.rev==='451', `本來是 20 家：不碰：${JSON.stringify(s)}`);
 await ctx.close();

 // 4. 這台還沒有這個設定（新裝的、雲端還沒同步下來）：不記，等同步下來是 15 再改
 ({ctx,pg}=await open(''));
 await feed(pg); await pg.waitForTimeout(300);
 s=await state(pg);
 chk(!s.q && !s.rev, `還沒有設定：不記記號（不然同步出去，別台的 15 就不會改）：${JSON.stringify(s)}`);
 await pg.evaluate(()=>localStorage.setItem('new-quota','15'));   // 雲端同步下來了
 await feed(pg); await pg.waitForTimeout(300);
 s=await state(pg);
 chk(s.q==='10' && s.rev==='451', `同步下來是 15：這時才改成 10：${JSON.stringify(s)}`);
 await ctx.close();

 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

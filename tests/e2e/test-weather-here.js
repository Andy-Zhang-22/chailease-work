// 版本 589（使用者 2026/12/20「天氣能隨著我在的地區改變嗎？」）：天氣用手機／瀏覽器定位的大概區域（小數一位），
// 不允許就照舊用新莊；位置不存進裝置。測試不連網（只驗取位置、組網址、存的東西）。全部假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9605);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const open=async(opt)=>{ const ctx=await br.newContext({viewport:{width:402,height:880},...opt}); await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
   let net=0; await ctx.route('**/api.open-meteo.com/**',r=>{ net++; r.abort(); });
   const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
   await pg.goto('http://localhost:9605/index.html'); await pg.waitForSelector('#dropzone'); return { ctx, pg, errs, net:()=>net }; };

 // 允許定位：拿到的是四捨五入到小數一位的大概區域
 const A=await open({ geolocation:{ latitude:24.98765, longitude:121.54321 }, permissions:['geolocation'] });
 const a=await A.pg.evaluate(async()=>({ p:await window.Weather.placeNow(), url:window.Weather.urlOf(25,121.5) }));
 chk(a.p && a.p.lat===25 && a.p.lon===121.5, `允許定位：只取大概區域（小數一位）：${JSON.stringify(a.p)}`);
 chk(/latitude=25&longitude=121\.5&current=weather_code/.test(a.url), `天氣網址用那個區域：${a.url}`);
 const st=await A.pg.evaluate(()=>Object.keys(localStorage).filter(k=>/weather/.test(k)).map(k=>localStorage.getItem(k)).join('|'));
 chk(!/24\.9|121\.5|\blat\b|\blon\b/.test(st), `位置不存進裝置：${st}`);
 chk(A.net()===0 && !A.errs.length, `測試不連天氣網站、沒有錯誤：${A.net()}／${A.errs.join(' | ')}`);
 await A.ctx.close();

 // 不允許：回 null（照舊用新莊）
 const B=await open({});
 const b=await B.pg.evaluate(async()=>window.Weather.placeNow());
 chk(b===null, `不允許定位：照舊用新莊：${JSON.stringify(b)}`);
 await B.ctx.close();

 console.log(bad?`失敗 ${bad} 項`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

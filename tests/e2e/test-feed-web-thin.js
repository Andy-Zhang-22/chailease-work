// 網路大概查不到的排最後（版本 537；使用者 12/08 看了每晚上網查新名單「39 家只查得到 5 家」→「好，治本」）：
//   需求證據只有「剛做進出口」（可以再加目標行業、剛開始請人、104 徵才中、可談外幣）、資本額未達 2,500 萬的公司，
//   幾乎都沒網站、沒新聞，每晚上網查總是查不到、被換掉。不剔除，跟「非必要」一樣排到最後。
//   已經查過、網路查得到的（設定 web-check ok）照原本順序。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9762);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000},serviceWorkers:'block'});
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0');
   localStorage.setItem('web-check', JSON.stringify({at:1,by:{'89000007':{ok:true,what:'假公司在做假生意',opener:'',src:[],at:1}}}));}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://localhost:9762/index.html'); await pg.waitForSelector('#dropzone');
 const r=await pg.evaluate(()=>[
   {key:'89000001',signals:['剛做進出口','目標行業（貿易）'],capital:5000000},                 // 只有剛做進出口、小：排最後
   {key:'89000002',signals:['剛做進出口','104 徵才中（1 件）','剛開始請人'],capital:20000000},  // 徵才、剛請人不算證據：排最後
   {key:'89000003',signals:['剛做進出口','目標行業（貿易）'],capital:30000000},                // 資本額 2,500 萬以上：不動
   {key:'89000004',signals:['剛做進出口','剛得標（1,000 仟）'],capital:5000000},              // 還有別的證據：不動
   {key:'89000005',signals:['剛得標（1,000 仟）'],capital:5000000},                          // 沒有剛做進出口：不動
   {key:'89000006',signals:['剛做進出口','剛租廠房（2025/03，月租 100 仟）'],capital:8000000}, // 剛租廠房也是證據：不動
   {key:'89000007',signals:['剛做進出口','目標行業（貿易）'],capital:5000000},                 // 已經查過、查得到：不動
 ].map(c=>window.webThin(c)?'後':'-').join(''));
 chk(r==='後後-----', `只有剛做進出口、資本額未達 2,500 萬、還沒查到的才排最後：${r}`);
 const u=await pg.evaluate(()=>['89000007','89000001'].map(k=>window.webUnfound(k)).join(''));
 chk(u==='01', `版本 538：查得到的先挑（0），還沒查過的排在後面（1）：${u}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

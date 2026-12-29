// 版本 717：加入公司時先查歐噴；被限速（429、沒有 CORS 標頭）等一下換另一個網址；歐噴都不行就換原本的方式；全部連不上就自己再查，不記成查不到
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9996);
const HEAD='公司名稱,統編,分級,成立,資本額,電話,負責人,KEYMAN,產業別,下次聯絡日,最近聯絡日,訪談內容,地址,名單新增日期,國家';
const cors={'access-control-allow-origin':'*'};
const og=(id,owner)=>JSON.stringify({data:{'公司名稱':'測試公司','公司狀況':'核准設立','代表人姓名':owner,'公司所在地':'新北市新莊區中正路1號','資本總額(元)':'9,000,000','核准設立日期':{year:2019,month:5,day:6},'最後核准變更日期':{year:2024,month:4,day:25}}});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1100,height:1000}});
 const mode={g0v:'ok',twin:'ok',gov:'ok'}; let hits=[];
 const limited=(route)=>route.fulfill({status:429,contentType:'application/json',body:'{}'});   // 跟真的一樣不帶 CORS
 await ctx.route(/company\.g0v\.ronny\.tw/,(route)=>{ hits.push('g0v'); return mode.g0v==='ok'?route.fulfill({status:200,contentType:'application/json',headers:cors,body:og('','歐噴老闆')}):limited(route); });
 await ctx.route(/twcompany\.openfun\.app/,(route)=>{ hits.push('twin'); return mode.twin==='ok'?route.fulfill({status:200,contentType:'application/json',headers:cors,body:og('','歐噴老闆')}):limited(route); });
 await ctx.route(/data\.gcis\.nat\.gov\.tw|x\.workers\.dev/,(route)=>{ hits.push('gov'); if(mode.gov!=='ok') return route.abort(); const m=decodeURIComponent(route.request().url()).match(/Business_Accounting_NO eq (\d{8})/);
  return route.fulfill({status:200,contentType:'application/json',headers:cors,body:m?JSON.stringify([{Business_Accounting_NO:m[1],Company_Name:'測試公司',Company_Status_Desc:'核准設立',Responsible_Name:'官方老闆',Company_Location:'新北市新莊區中正路1號',Capital_Stock_Amount:'9000000',Company_Setup_Date:'1080506'}]):''}); });
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9996/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(()=>{ for(const [k,v] of Object.entries({'daily-feed-auto':'0','auto-rebalance':'0','leads-hunt':'0','registry-mirror':'1','registry-auto':'1','registry-backend-last':new Date().toISOString().slice(0,10),'registry-proxy-url':'https://x.workers.dev/'})) localStorage.setItem(k,v); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 const add=(name,tax)=>pg.evaluate(async({c,name})=>{ await window.importLeadsFile(new File([c],window.uniqueSourceName(`新公司清冊-${new Date().toISOString().slice(0,10)}-1家.csv`),{type:'text/csv'})); void name; },{name,c:'\uFEFF'+HEAD+'\n'+`${name},${tax},,2019,,02-2222-3333,,,,,,新公司清冊,新北市新莊區中正路1號,,`+'\n'});
 const get=(name)=>pg.evaluate((n)=>{ const v=window.customerViews().find(x=>x.company===n)||{}; return {owner:v.owner||'',founded:v.founded||'',reg:!!v.regAt}; },name);
 // 「查過了」的記號先存、負責人與成立日緊接著才存：等到真的換成登記的值再讀，機器忙的時候才不會讀到一半
 const until=(name,ms)=>pg.waitForFunction((n)=>{ const v=window.customerViews().find(x=>x.company===n); return v&&v.regAt&&v.founded!=='2019'; },name,{timeout:ms}).catch(()=>{});
 await add('先歐噴有限公司','11111111'); await until('先歐噴有限公司',10000); let v=await get('先歐噴有限公司');
 chk(v.reg&&v.owner==='歐噴老闆'&&v.founded==='2019/05/06'&&hits.filter(h=>h==='gov').length===0,`歐噴查得到就用歐噴，不再問別的：${JSON.stringify(v)}`);
 mode.g0v='429'; hits=[]; await add('換網址有限公司','22222222'); await until('換網址有限公司',15000); v=await get('換網址有限公司');
 chk(v.reg&&v.owner==='歐噴老闆'&&hits.includes('twin'),`被限速：等一下換歐噴另一個網址：${JSON.stringify(v)}`);
 mode.twin='429'; hits=[]; await add('換原本有限公司','33333333'); await until('換原本有限公司',25000); v=await get('換原本有限公司');
 chk(v.reg&&v.owner==='官方老闆'&&hits.includes('gov'),`歐噴滿了：換回原本的方式：${JSON.stringify(v)}`);
 mode.gov='down'; hits=[]; await add('全斷有限公司','44444444');
 await pg.waitForFunction(()=>/暫時連不上/.test(document.querySelector('#toast')?.textContent||''),{timeout:30000}).catch(()=>{});
 v=await get('全斷有限公司'); const toast=await pg.textContent('#toast');
 chk(/會自動再查/.test(toast)&&!/明天/.test(toast)&&!v.reg,`全部連不上：說等一下自動再查、不記成查不到：${toast}`);
 const why=await pg.evaluate(()=>localStorage.getItem('registry-new-fail')||''); chk(/歐噴|g0v|商工/.test(why)&&!/全斷|44444444/.test(why),'記下失敗原因、不含公司');
 mode.g0v='ok'; await until('全斷有限公司',135000); v=await get('全斷有限公司');
 chk(v.reg&&v.owner==='歐噴老闆',`恢復後自己查到，不用重按：${JSON.stringify(v)}`);
 console.log('ERRORS:', errs.length?errs:'none'); console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

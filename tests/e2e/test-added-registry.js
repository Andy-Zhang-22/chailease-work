// 版本 595：從找名單加入的（走 importLeadsFile 匯入檔案那條路）加完馬上查商工登記帶負責人、資本額；以前自己加、還沒查過的也補查
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9627);
const row=(t,name,o)=>({Business_Accounting_NO:t,Company_Name:name,Company_Status:'01',Responsible_Name:'王',Company_Location:'新北市新莊區中正路1號',Capital_Stock_Amount:'5000000',Company_Setup_Date:'1090101',...o});
const REG={'12345678':row('12345678','加入甲有限公司',{Capital_Stock_Amount:'9000000',Responsible_Name:'甲老闆'}),'23456789':row('23456789','舊加乙有限公司',{Responsible_Name:'乙老闆'})};
const HEAD='公司名稱,統編,分級,成立,資本額,電話,負責人,KEYMAN,產業別,下次聯絡日,最近聯絡日,訪談內容,地址,名單新增日期,國家';
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1100,height:1300}});
 await ctx.route(/data\.gcis\.nat\.gov\.tw|x\.workers\.dev/, (route)=>{ const u=decodeURIComponent(route.request().url()); const m=u.match(/Business_Accounting_NO eq (\d{8})/); const r=m?REG[m[1]]:null; route.fulfill({status:200,contentType:'application/json;charset=UTF-8',headers:{'access-control-allow-origin':'*'},body:r?JSON.stringify([r]):''}); });
 await ctx.route(/company\.g0v\.ronny\.tw|openfun/, (route)=>route.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9627/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 const today=await pg.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 // 以前自己加的（-1家.csv）、還沒查過商工登記
 await pg.evaluate(async(t)=>{ await window.Store.saveRecords([{id:'old1',source:`政府標案得標-${t}-1家.csv`,company:'舊加乙有限公司',aliases:[],taxId:'23456789',grade:'',founded:'',capital:'',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'',city:'',district:'',notesRaw:'',timeline:[],outcome:'new',nextDate:t,lastDate:'',addedDate:t,importedAt:1}]);
   localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('registry-proxy-url','https://x.workers.dev/'); },today);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 // 開著自動更新才查（測試前面關掉，免得開頁就去查）
 await pg.evaluate((t)=>{ localStorage.setItem('registry-auto','1'); localStorage.setItem('registry-auto-last', t); },today);
 const csv='\uFEFF'+HEAD+'\n'+`加入甲有限公司,12345678,,,,02-2222-3333,,,,${today},,新公司清冊,新北市新莊區中正路1號,${today},`+'\n';
 await pg.evaluate(async(c)=>{ await window.importLeadsFile(new File([c], window.uniqueSourceName(`新公司清冊-${new Date().toISOString().slice(0,10)}-1家.csv`), {type:'text/csv'})); }, csv);
 await pg.waitForFunction(()=>{ const v=window.customerViews().filter(x=>x.regAt); return v.length>=2; },{timeout:20000}).catch(()=>{});
 await pg.waitForTimeout(500);
 const got=await pg.evaluate(()=>window.customerViews().map(v=>({c:v.company,owner:v.owner,cap:v.capital,reg:!!v.regAt})));
 const a=got.find(x=>x.c==='加入甲有限公司'), b=got.find(x=>x.c==='舊加乙有限公司');
 chk(a && a.reg && a.owner==='甲老闆' && /9,000/.test(a.cap), `加入當下就查商工登記、帶出負責人與資本額：${JSON.stringify(a)}`);
 chk(b && b.reg && b.owner==='乙老闆', `以前自己加、還沒查過的也一起補查：${JSON.stringify(b)}`);
 console.log('ERRORS:', errs.length?errs:'none'); console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

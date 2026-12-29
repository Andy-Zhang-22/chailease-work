// 版本 730：讀寫 Excel 換成修好漏洞的 SheetJS 0.20.3，樣式由 xlsx-style.js 補
// 1. 元件版本夠新 2. .xlsx、舊的 .xls 都匯得進來，日期不差一天 3. 匯出：黃底粗體表頭、框線、自動換行、靠左欄 4. 匯出的檔拖回來內容一樣
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(0);
const HEAD=['公司名稱','統編','資本額','電話','負責人','下次聯絡日','地址'];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({timezoneId:'Asia/Taipei',viewport:{width:1300,height:900}});
 await ctx.addInitScript(()=>{ ['registry-auto','daily-feed-auto','auto-rebalance'].forEach(k=>localStorage.setItem(k,'0'));
   window.__dl=[]; const oc=URL.createObjectURL.bind(URL); const m=new Map(); URL.createObjectURL=(b)=>{ const u=oc(b); m.set(u,b); return u; };
   const ck=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){ if(this.download){ window.__dl.push(m.get(this.href)); return undefined; } return ck.call(this); }; });
 await ctx.route(u=>u.hostname!=='localhost',r=>r.abort()); await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto(`http://localhost:${srv.address().port}/index.html`); await pg.waitForSelector('#dropzone');
 const ver=await pg.evaluate(()=>window.XLSX.version); const [a,b,c]=ver.split('.').map(Number);
 chk(a>0||b>20||(b===20&&c>=2), `SheetJS 不是有已知漏洞的舊版（要 0.20.2 以上）：${ver}`);

 // 用真的日期格做一份 .xlsx、一份舊的 .xls
 const make=(type,name,tax)=>pg.evaluate(([H,type,name,tax])=>{ const X=window.XLSX;
   const ws=X.utils.aoa_to_sheet([H,[name,tax,5000,'02-0000-1234','王小明',null,'新北市新莊區中正路1號']]);
   ws.F2={t:'n',v:46392,z:'yyyy/m/d'}; ws['!ref']='A1:G2';   // 46392＝2027/1/5
   const wb=X.utils.book_new(); X.utils.book_append_sheet(wb,ws,'名單'); X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([H,['不該讀到的公司','99999999']]),'第二張');
   return Array.from(new Uint8Array(X.write(wb,{bookType:type,type:'array'}))); },[HEAD,type,name,tax]);
 const recs=()=>pg.evaluate(async()=>(await window.Store.exportAll()).records.map(r=>({n:r.company,t:r.taxId,c:r.capital,p:r.phoneRaw,o:r.owner,d:r.nextDate,a:r.address})));
 // 等兩家都存好、而且畫面重新整理完（匯出看的是畫面上的名單）
 const settled=async()=>{ for(let i=0;i<50;i+=1){ if((await recs()).length>=2 && (await pg.locator('#cards .card').count())>=2) return; await pg.waitForTimeout(200); } };
 await pg.setInputFiles('#filePick',[{name:'新格式.xlsx',mimeType:'',buffer:Buffer.from(await make('xlsx','甲範例精密有限公司','11111111'))},
   {name:'舊格式.xls',mimeType:'',buffer:Buffer.from(await make('biff8','乙範例實業有限公司','22222222'))}]);
 await settled();
 const got=await recs(); const x=got.find(r=>/甲範例/.test(r.n)); const y=got.find(r=>/乙範例/.test(r.n));
 chk(x&&x.t==='11111111'&&x.d==='2027-01-05'&&x.p==='02-0000-1234'&&x.o==='王小明', `.xlsx 匯得進來、日期不差一天：${JSON.stringify(x)}`);
 chk(y&&y.t==='22222222'&&y.d==='2027-01-05', `舊的 .xls 也匯得進來：${JSON.stringify(y)}`);
 chk(got.length===2, `只讀第一張工作表：${got.length} 筆`);

 await pg.evaluate(()=>window.exportMenu()); await pg.waitForFunction(()=>window.__dl.length>0,null,{timeout:5000}).catch(()=>{});
 const out=await pg.evaluate(async()=>{ const X=window.XLSX; const u8=new Uint8Array(await window.__dl.pop().arrayBuffer());
   const zip=X.CFB.read(u8,{type:'array'}); const txt=(p)=>new TextDecoder().decode(new Uint8Array(X.CFB.find(zip,p).content));
   const doc=new DOMParser().parseFromString(txt('/xl/worksheets/sheet1.xml'),'text/xml'); const st=new DOMParser().parseFromString(txt('/xl/styles.xml'),'text/xml');
   const xfs=[...st.querySelector('cellXfs').children]; const fonts=[...st.querySelector('fonts').children]; const fills=[...st.querySelector('fills').children]; const borders=[...st.querySelector('borders').children];
   const look=(ref)=>{ const cell=[...doc.querySelectorAll('c')].find(n=>n.getAttribute('r')===ref); if(!cell) return null; const f=xfs[Number(cell.getAttribute('s'))]; const at=k=>Number(f.getAttribute(k)); const al=f.querySelector('alignment');
     const fg=fills[at('fillId')].querySelector('fgColor'); return { bold:!!fonts[at('fontId')].querySelector('b'), fill:fg?fg.getAttribute('rgb'):'', line:borders[at('borderId')].querySelector('left').getAttribute('style'), h:al.getAttribute('horizontal'), wrap:al.getAttribute('wrapText') }; };
   const bad=[doc,st].some(d=>d.querySelector('parsererror'));
   return { bad, a1:look('A1'), a2:look('A2'), l2:look('L2'), p3:look('P3'), cells:doc.querySelectorAll('c').length, noStyle:[...doc.querySelectorAll('c')].filter(n=>!n.getAttribute('s')).length, bytes:Array.from(u8),
     rows:X.utils.sheet_to_json(X.read(u8,{type:'array'}).Sheets['名單'],{header:1}).map(r=>r.slice(0,2)) }; });
 chk(!out.bad && out.a1.bold && out.a1.fill==='FFFFC000' && out.a1.line==='thin' && out.a1.h==='center' && out.a1.wrap==='1', `匯出表頭黃底粗體、框線、置中、換行：${JSON.stringify(out.a1)}`);
 chk(!out.a2.bold && out.a2.line==='thin' && out.a2.h==='center' && out.l2.h==='left' && out.l2.wrap==='1' && out.p3.h==='left', `內容有框線，訪談內容、地址靠左、其他置中：${JSON.stringify([out.a2,out.l2,out.p3])}`);
 chk(out.cells===48 && out.noStyle===0, `16 欄 × 3 列每一格都有框線（含空格）：${out.cells} 格、沒樣式 ${out.noStyle} 格`);
 chk(out.rows.length===3 && out.rows[0][0]==='公司名稱', `匯出內容：${JSON.stringify(out.rows)}`);

 // 匯出的檔拖回空的名單，內容一樣
 await pg.evaluate(async()=>{ const d=await window.Store.exportAll(); await window.Store.replaceAll({...d,records:[],states:[],logs:[]}); }); await pg.reload(); await pg.waitForSelector('#btnImport');
 await pg.setInputFiles('#filePick',{name:'拖回來.xlsx',mimeType:'',buffer:Buffer.from(out.bytes)});
 await settled();
 const back=(await recs()).sort((p,q)=>p.t.localeCompare(q.t)); const before=got.sort((p,q)=>p.t.localeCompare(q.t));
 chk(JSON.stringify(back)===JSON.stringify(before), `匯出的檔拖回來一樣：${JSON.stringify(back)}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

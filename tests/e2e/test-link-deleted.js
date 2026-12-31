// 連結其他公司：打的統編是以前從名單刪掉過的（版本 763；使用者 2026/12/31 打統編建關企「為甚麼不行」）
// 原本：略過那一家，接著跳「已解除連結」，看不出為什麼沒連上。現在：那一列寫「你之前從名單刪掉過」、按鈕「放回來並連結」，按了收回排除、加進名單、連成一組
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9763);
const mk=(id,company,taxId,owner)=>({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2015',capital:'30,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner,keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],nextDate:null,lastDate:null,outcome:'new',importedAt:Date.now()});
const SHOW={'22222222':{公司名稱:'大明投資有限公司',代表人姓名:'王大明',公司狀況:'核准設立','資本總額(元)':'5000000',公司所在地:'新北市新莊區中正路9號'},
            '33333333':{公司名稱:'大明國際股份有限公司',代表人姓名:'王大明',公司狀況:'核准設立','資本總額(元)':'8000000',公司所在地:'新北市新莊區中正路11號'}};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000}});
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('detail-more-open','1');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('https://data.gcis.nat.gov.tw/**',r=>r.abort('failed'));
 await ctx.route(/company\.g0v\.ronny\.tw|twcompany\.openfun\.app/,r=>{ const id=(r.request().url().match(/show\/(\d{8})/)||[])[1]; const d=SHOW[id];
   r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(d?{data:d}:{data:{}})}); });
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9763/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); },[mk('1','大明精密有限公司','11111111','王大明'),mk('2','大明投資有限公司','22222222','王大明')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 // 先把第二家從名單刪掉（留下公司排除）
 await pg.evaluate(async()=>{ await window.Store.deleteRecord('2', { reason: 'own' }); }); await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 chk(await pg.evaluate(()=>!window.customerViews().some(v=>v.taxId==='22222222') && window.deletedCompany('大明投資有限公司','22222222')), '第二家刪掉了、留下排除');
 const open=async()=>{ await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
   await pg.locator('#cards .card:has-text("大明精密") .card-name').click(); await pg.waitForSelector('#drawerBody h2');
   await pg.locator('#drawerBody button:has-text("連結其他公司"), #drawerBody button:has-text("修改連結")').first().click(); await pg.waitForSelector('#editorBody .group-registry'); };
 const find=async(tax)=>{ await pg.fill('#editorBody .group-registry input.paste-box',tax); await pg.keyboard.press('Enter'); await pg.waitForSelector('#editorBody .group-list-found .group-row',{timeout:20000}); };
 await open(); await find('22222222');
 const row=(await pg.textContent('#editorBody .group-list-found .group-row')).replace(/\s+/g,' ');
 chk(/大明投資有限公司/.test(row) && /你之前從名單刪掉過這一家/.test(row) && /放回來並連結/.test(row), `刪掉過的那一列講清楚、按鈕是放回來並連結：${row.slice(0,140)}`);
 if(process.env.SHOT) await pg.locator('#editor').screenshot({path:process.env.SHOT});
 await pg.locator('#editorBody .group-list-found .group-row button').click(); await pg.waitForTimeout(1200); if(process.env.DBG) console.log(await pg.evaluate(async()=>JSON.stringify({t:[...document.querySelectorAll('.toast,#toast')].map(x=>x.textContent),v:window.customerViews().map(x=>[x.id,x.company,x.taxId,x.group]),tb:(await window.Store.getTombstones()).companies})));
 const g=await pg.evaluate(()=>{ const v=window.customerViews(); const a=v.find(x=>x.id==='1'), b=v.find(x=>x.taxId==='22222222'); return { linked: !!(a&&b&&a.group&&a.group===b.group), gone: window.deletedCompany('大明投資有限公司','22222222'), n: v.length, src: b&&b.source }; });
 chk(g.linked && !g.gone && g.n===2, `按了就放回名單、連成一組、排除收回：${JSON.stringify(g)}`);
 // 沒刪過的照舊是「加入並連結」
 await open(); await find('33333333');
 const row2=(await pg.textContent('#editorBody .group-list-found .group-row')).replace(/\s+/g,' ');
 chk(/名單裡沒有，會一起加進來/.test(row2) && /加入並連結/.test(row2) && !/刪掉過/.test(row2), `沒刪過的照舊：${row2.slice(0,120)}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

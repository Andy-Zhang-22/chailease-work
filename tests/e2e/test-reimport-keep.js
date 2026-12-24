// 版本 632：同一個檔名重新匯入（＝更新）不悄悄弄丟東西
// 1. 同一家在新檔裡改了統編或名稱：接回原本那筆，通話紀錄、下次聯絡日都還在
// 2. 舊檔有、新檔沒有：有通話紀錄的留著不動；沒打過的拿掉，而且留刪除記號（同步不會從別台跑回來）
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9977);
const HEAD='公司名稱,統編,分級,成立,資本額,電話,負責人,KEYMAN,產業別,下次聯絡日,最近聯絡日,訪談內容,地址,名單新增日期,國家';
const csv=(rows)=>Buffer.from('\ufeff'+[HEAD,...rows].join('\n'),'utf8');
const row=(name,tax,tel)=>`${name},${tax},A,2018,"12,000",${tel},,,製造業,,,,"新北市新莊區範例路1號",2026/09/01,`;
const 第一版=csv([row('甲範例有限公司','20000001','02-2222-0000'),row('乙範例有限公司','20000002','02-2222-1234'),row('丙範例有限公司','20000003','02-2222-9876'),row('丁範例有限公司','20000004','02-3333-0000')]);
// 第二版：甲改了統編、乙改了名稱（統編一樣）、丙丁不在檔裡、多一家戊
const 第二版=csv([row('甲範例有限公司','20000009','02-2222-0000'),row('乙範例實業有限公司','20000002','02-2222-1234'),row('戊範例有限公司','20000005','02-3333-1234')]);
const load=(pg,buf,name)=>pg.setInputFiles('#filePick',{name,mimeType:'text/csv',buffer:buf});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1100,height:1400}}); await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9977/index.html'); await pg.waitForSelector('#dropzone');
 await pg.evaluate(()=>{ localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0'); });
 await load(pg,第一版,'主力名單.csv'); await pg.waitForTimeout(2500);
 const idOf=(name)=>pg.evaluate(async(name)=>{ const r=(await window.Store.allRecords()).find(x=>x.company===name); return r?r.id:''; },name);
 const ids={}; for (const n of ['甲範例有限公司','乙範例有限公司','丙範例有限公司','丁範例有限公司']) ids[n]=await idOf(n);
 chk(Object.values(ids).every(Boolean), '第一版四家都匯進來了');
 await pg.evaluate(async(ids)=>{ const now=Date.now();
   for (const n of ['甲範例有限公司','乙範例有限公司','丙範例有限公司']) { await window.Store.addLog({recordId:ids[n],date:'2026-12-20',text:'談過',outcome:'contacted',createdAt:now-86400e3}); await window.Store.setState({recordId:ids[n],outcome:'contacted',nextDate:'2027-01-15',lastDate:'2026-12-20',updatedAt:now,fieldAt:{nextDate:now}}); }
   await window.reloadRecords(); },ids);

 await load(pg,第二版,'主力名單.csv'); await pg.waitForTimeout(3000);
 const after=await pg.evaluate(async(ids)=>{ const recs=await window.Store.allRecords(); const logs=await window.Store.allLogs(); const tomb=(await window.Store.getTombstones()).records||{};
   const by=(name)=>recs.find(x=>x.company===name); const n=(id)=>logs.filter(l=>l.recordId===id).length; const st=async(id)=>((await window.Store.getState(id))||{}).nextDate||'';
   const a=by('甲範例有限公司'), b=by('乙範例實業有限公司'), c=by('丙範例有限公司'), d=by('丁範例有限公司'), e=by('戊範例有限公司');
   return { total:recs.length, a:a&&{same:a.id===ids['甲範例有限公司'],tax:a.taxId,logs:n(a.id),next:await st(a.id)}, b:b&&{same:b.id===ids['乙範例有限公司'],logs:n(b.id),next:await st(b.id)}, oldB:!!by('乙範例有限公司'),
     c:c&&{logs:n(c.id),next:await st(c.id)}, d:!!d, dTomb:!!tomb[ids['丁範例有限公司']], cTomb:!!tomb[ids['丙範例有限公司']], e:!!e, orphan:logs.filter(l=>!recs.some(r=>r.id===l.recordId)).length }; },ids);
 chk(after.a && after.a.same && after.a.tax==='20000009' && after.a.logs===1 && after.a.next==='2027-01-15', `甲改了統編：還是原本那筆、紀錄與下次聯絡日都在 ${JSON.stringify(after.a)}`);
 chk(after.b && after.b.same && after.b.logs===1 && after.b.next==='2027-01-15' && !after.oldB, `乙改了名稱：接回原本那筆、舊名不會多一筆 ${JSON.stringify(after.b)}`);
 chk(after.c && after.c.logs===1 && after.c.next==='2027-01-15' && !after.cTomb, `丙不在新檔裡但打過電話：留著沒動 ${JSON.stringify(after.c)}`);
 chk(!after.d && after.dTomb, `丁不在新檔裡、沒打過：拿掉了，而且留了刪除記號（同步不會跑回來）`);
 chk(after.e && after.total===4, `戊是新的：匯進來了，現在共 ${after.total} 家（要 4）`);
 chk(after.orphan===0, `沒有掛不到公司的紀錄（${after.orphan} 則）`);
 const log=await pg.evaluate(()=>document.querySelector('#importLog, .import-log, #importer')?.textContent||'');
 chk(/2 筆改了統編或名稱的接回原本的紀錄/.test(log) && /1 家有通話紀錄，留著沒動/.test(log) && /1 家已拿掉/.test(log), '匯入結果有講清楚：接回幾筆、留著幾家、拿掉幾家');
 // 同一份再匯一次：什麼都不變
 await load(pg,第二版,'主力名單.csv'); await pg.waitForTimeout(3000);
 const again=await pg.evaluate(async()=>({ n:(await window.Store.allRecords()).length, logs:(await window.Store.allLogs()).length }));
 chk(again.n===4 && again.logs===3, `同一份再匯一次：還是 ${again.n} 家、${again.logs} 則紀錄`);
 chk(!errs.length, `沒有頁面錯誤${errs.length?'：'+errs[0]:''}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });

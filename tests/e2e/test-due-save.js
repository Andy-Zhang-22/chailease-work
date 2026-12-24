// 版本 618（全系統查錯）：從「今天要打」點進來的公司，日期欄帶著今天——存紀錄時內容寫的日期、分級每月要照常帶入
// 以前只有日期欄空白才帶：內容寫「約1/20再拜訪」存完還是今天，隔天變逾期又被挪回來排最前面
// 另：幾天前打到一半的草稿，裡面的日期已經過了就不帶回來（以前直接存會把下次聯絡日寫成過去的日期）
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9981);
const TODAY='2026-12-24';   // 週四
const mk=(id,company,o)=>Object.assign({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路100號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],lastDate:null,nextDate:null,addedDate:null,importedAt:1},o||{});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1100},timezoneId:'Asia/Taipei'});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00+08:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9981/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({recs,today})=>{ await window.Store.saveRecords(recs); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('auto-rebalance','0');
   const now=Date.now();
   for (const id of ['A1','B1','C1','D1','E1','F1']) await window.Store.setState({recordId:id,nextDate:today,updatedAt:now,fieldAt:{nextDate:now}});
   await window.Store.setState({recordId:'G1',nextDate:'2026-12-29',updatedAt:now,fieldAt:{nextDate:now}});
   localStorage.setItem('log-draft:E1',JSON.stringify({text:'前天打到一半',outcome:'contacted',nextDate:'2026-12-22',at:now-2*864e5}));
   localStorage.setItem('log-draft:F1',JSON.stringify({text:'剛剛打到一半',outcome:'contacted',nextDate:'2027-01-08',at:now-60000})); },
   {recs:[mk('A1','甲範例有限公司'), mk('B1','乙範例有限公司',{grade:'A'}), mk('C1','丙範例有限公司'), mk('D1','丁範例有限公司'), mk('E1','戊範例有限公司'), mk('F1','己範例有限公司'), mk('G1','庚範例有限公司')],today:TODAY});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 const open=async(name)=>{
   await pg.waitForTimeout(400);
   for (let i=0;i<5;i++) {
     await pg.evaluate(()=>{ const b=document.querySelector('#drawer .drawer-close'); if(b&&!document.querySelector('#drawer').hidden) b.click(); }); await pg.waitForTimeout(200);
     await pg.evaluate(()=>window.switchTab&&window.switchTab('all')); await pg.waitForTimeout(150);
     await pg.locator(`#cards .card:has(.card-name:text-is("${name}")) .card-name`).first().click();
     try { await pg.waitForSelector(`#drawerBody h2:has-text("${name}")`, { timeout: 3000 }); return; } catch (e) { /* 再試 */ }
   }
   throw new Error(`打不開 ${name}`);
 };
 const nextOf=(id)=>pg.evaluate((id)=>window.Store.getState(id).then(s=>(s&&s.nextDate)||''),id);
 const dateBox=()=>pg.evaluate(()=>document.querySelector('#drawerBody .logform input[type="date"]').value);
 const fillAndSave=async(text,{meet=false}={})=>{
   if (text!=null) await pg.fill('#drawerBody .logform textarea',text);
   await pg.evaluate(()=>{ const s=document.querySelector('#drawerBody .logform select'); s.value='contacted'; s.dispatchEvent(new Event('change')); });
   if (meet) await pg.evaluate(()=>{ const l=[...document.querySelectorAll('#drawerBody .logform label')].find((x)=>/約到拜訪/.test(x.textContent)); const c=l.querySelector('input[type="checkbox"]'); c.checked=true; c.dispatchEvent(new Event('change',{bubbles:true})); });
   await pg.click('#drawerBody button:has-text("儲存紀錄")'); await pg.waitForTimeout(700);
 };

 // 1. 今天到期、內容寫了日期
 await open('甲範例有限公司');
 chk(await dateBox()===TODAY, '從今天到期的公司點進來，日期欄帶著今天');
 await fillAndSave('老闆說約1/20再拜訪');
 chk(await nextOf('A1')==='2027-01-20', `今天到期＋內容寫「約1/20再拜訪」→ 下次聯絡日 ${await nextOf('A1')}（要是 2027-01-20）`);

 // 2. 今天到期、A 級、已聯絡：問要不要照分級排，按排
 await open('乙範例有限公司');
 await fillAndSave('談過了，有興趣');
 const ask=pg.locator('.ask-overlay button:has-text("排 2027")');
 const asked=await ask.count();
 chk(asked>0, '今天到期的 A 級公司記了已聯絡：有問要不要照分級排下次');
 if (asked) { await ask.first().click(); await pg.waitForTimeout(700); }
 chk(await nextOf('B1')==='2027-01-25', `按排 → 下次聯絡日 ${await nextOf('B1')}（一個月後、遇週末順延＝2027-01-25）`);

 // 3. 今天到期、內容沒寫日期、沒分級：照舊留在今天（不會被清掉）
 await open('丙範例有限公司');
 await fillAndSave('再想想');
 chk(await nextOf('C1')===TODAY, `沒有東西可帶的時候照舊留著原本的日期：${await nextOf('C1')}`);

 // 4. 今天到期、勾約到拜訪（今天就去）：日期照今天，不被內容裡的日期帶走
 await open('丁範例有限公司');
 await fillAndSave('下午過去，另外1/20再送件',{meet:true});
 chk(await nextOf('D1')===TODAY, `勾了約到拜訪、日期欄是今天＝今天去，不改：${await nextOf('D1')}`);

 // 5. 草稿：過期的日期不帶回、沒過期的照帶
 await open('戊範例有限公司');
 const d5=await pg.evaluate(()=>({ date:document.querySelector('#drawerBody .logform input[type="date"]').value, text:document.querySelector('#drawerBody .logform textarea').value }));
 chk(d5.text==='前天打到一半' && d5.date===TODAY, `前天的草稿：內容帶回、日期不帶回 12/22（日期欄 ${d5.date}）`);
 await fillAndSave(null);
 chk(await nextOf('E1')>=TODAY, `直接存不會把下次聯絡日寫成過去的日期：${await nextOf('E1')}`);
 await open('己範例有限公司');
 chk(await dateBox()==='2027-01-08', `草稿裡還沒到的日期照樣帶回：${await dateBox()}`);

 // 6. 還沒到期的（下週一）：日期欄帶的是未來的日期，內容寫的日期不搶（跟以前一樣）
 await open('庚範例有限公司');
 await fillAndSave('約1/20再拜訪');
 chk(await nextOf('G1')==='2026-12-29', `原本排在未來的不動：${await nextOf('G1')}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})();

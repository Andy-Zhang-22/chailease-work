// 行業別照紀錄判讀（版本 693）：紀錄寫到這家做什麼 → 詳細頁「做 …」與產業別那一格跟著換；判讀不出來照舊；自己在「編輯資料」改過的永遠優先
// 使用者：「請跟據我的紀錄裡有提到的行業為判斷基準，判斷不出來的就先暫以現有的，之後我紀錄有填寫系統都要自動判斷出來」。只用假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9693);
const TODAY='2026-12-27';
const mk=(id,company,industry,notesRaw='')=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital:'12,000',phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry,address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw,timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=[
 mk('1','晨星科技有限公司','科技資訊'),                                   // 名字猜成科技資訊，紀錄寫做舞台燈光設計
 mk('2','暮光實業有限公司','貿易實業'),                                   // 紀錄沒講做什麼 → 照舊
 mk('3','山嵐有限公司','','2026/09/01 公司是做安全圍籬的'),                 // 原本空的，匯入的訪談內容有寫
 mk('4','海霧有限公司','食品業月子餐','2026/09/01 主要是做月子餐的'),        // 同一行，留原本比較完整的
 mk('5','雲影有限公司','批發零售'),                                        // 關係企業的紀錄不拿來讀
];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9693/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('hide-dealing','0');
   const now=Date.now();
   for (const x of r) await window.Store.setState({recordId:x.id,nextDate:'2026-12-27',outcome:'contacted',updatedAt:now,...(x.id==='5'||x.id==='1'?{group:'g1',groupIds:['1','5'],groupAt:now}:{})});
   await window.Store.addLog({recordId:'1',date:'2026-12-20',text:'打公司電話是王小姐接的，說公司是做舞台燈光設計的，老闆不在',outcome:'contacted'});
   await window.Store.addLog({recordId:'2',date:'2026-12-20',text:'老闆說目前沒有資金需求，找銀行做就好',outcome:'contacted'}); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const view=(id)=>pg.evaluate((i)=>{ const v=window.customerViews().find(x=>x.id===i); return v?`${v.industry}|${v.industryFrom}`:''; },id);
 chk(await view('1')==='舞台燈光設計|notes', `紀錄寫了做什麼就照紀錄：${await view('1')}`);
 chk(await view('2')==='貿易實業|file', `紀錄判斷不出來照舊：${await view('2')}`);
 chk(await view('3')==='安全圍籬|notes', `原本空的，匯入的訪談內容有寫也讀得到：${await view('3')}`);
 chk(await view('4')==='食品業月子餐|file', `同一行的留原本的：${await view('4')}`);
 chk(await view('5')==='批發零售|file', `關係企業的紀錄不拿來讀：${await view('5')}`);
 // 詳細頁：上面那行「做 …」與公司資料的產業別
 await pg.evaluate(()=>window.openCustomer('1')); await pg.waitForTimeout(500);
 const top=await pg.evaluate(()=>document.getElementById('drawerBody').textContent);
 chk(/做 舞台燈光設計/.test(top) && !/做 科技資訊/.test(top), '詳細頁上面寫「做 舞台燈光設計」');
 chk(/12\/20 紀錄寫的：「說公司是做舞台燈光設計的」；名單原本寫「科技資訊」/.test(top), '產業別那一格寫是哪一則紀錄、原本寫什麼');
 // 搜尋、產業別篩選跟著新的行業
 const blob=await pg.evaluate(()=>{ const v=window.customerViews().find(x=>x.id==='1'); return v.blob||''; });
 chk(/舞台燈光設計/.test(blob), '搜尋找得到新的行業');
 // 之後紀錄有寫就自動判讀：2 號今天記一則
 await pg.evaluate(async()=>{ await window.Store.addLog({recordId:'2',date:'2026-12-27',text:'會計說公司主要是做冷氣工程',outcome:'contacted'}); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 chk(await view('2')==='冷氣工程|notes', `之後紀錄寫了就跟著換：${await view('2')}`);
 // 保留修正權：編輯資料那一格不預填判讀的值；自己打了就以自己的為準，之後紀錄再寫也不蓋
 await pg.evaluate(()=>window.openCustomer('1')); await pg.waitForTimeout(400);
 await pg.click('#drawerBody button:has-text("編輯資料")'); await pg.waitForSelector('#editorBody .edit-form');
 const ph=await pg.evaluate(()=>{ const l=[...document.querySelectorAll('#editorBody .edit-form label')].find(x=>/產業別/.test(x.textContent)); const i=l.querySelector('input'); return `${i.value}|${i.placeholder}`; });
 chk(ph==='|照紀錄：舞台燈光設計（要改直接打）', `編輯那一格空著、提示現在顯示什麼：${ph}`);
 // 什麼都沒動就存：不會變成「自己清掉的」
 await pg.click('#editorBody button:has-text("儲存")'); await pg.waitForTimeout(700);
 chk(await view('1')==='舞台燈光設計|notes', `沒動產業別就存，照舊照紀錄：${await view('1')}`);
 await pg.evaluate(()=>window.openCustomer('1')); await pg.waitForTimeout(400);
 await pg.click('#drawerBody button:has-text("編輯資料")'); await pg.waitForSelector('#editorBody .edit-form');
 await pg.evaluate(()=>{ const l=[...document.querySelectorAll('#editorBody .edit-form label')].find(x=>/產業別/.test(x.textContent)); const i=l.querySelector('input'); i.value='科技資訊'; i.dispatchEvent(new Event('input',{bubbles:true})); });
 await pg.click('#editorBody button:has-text("儲存")'); await pg.waitForTimeout(700);
 chk(await view('1')==='科技資訊|edit', `自己打回跟原本一樣的字也算自己改的：${await view('1')}`);
 await pg.evaluate(async()=>{ await window.Store.addLog({recordId:'1',date:'2026-12-27',text:'公司是做音響工程的',outcome:'contacted'}); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 chk(await view('1')==='科技資訊|edit', `自己改過的，紀錄再寫也不蓋：${await view('1')}`);
 // 改過的再開編輯、沒動就存：還是自己改的
 await pg.evaluate(()=>window.openCustomer('1')); await pg.waitForTimeout(400);
 await pg.click('#drawerBody button:has-text("編輯資料")'); await pg.waitForSelector('#editorBody .edit-form');
 await pg.click('#editorBody button:has-text("儲存")'); await pg.waitForTimeout(700);
 chk(await view('1')==='科技資訊|edit', `改過的再存一次照舊：${await view('1')}`);
 chk(!errs.length, `沒有錯誤${errs.length?`：${errs.join('｜')}`:''}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

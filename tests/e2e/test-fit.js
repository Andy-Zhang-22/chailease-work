// 能不能做（版本 666）：設定 fit-rules 有規則 → 卡片小標（只有要注意的）＋詳細頁一行小卡（點了才展開）；沒設定就什麼都沒有
// 規則是假的（真的只在使用者的同步設定）。只是提醒：不改洽談狀態、下次聯絡日。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9957);
const TODAY='2026-10-07';
const mk=(id,company,capital,notesRaw='')=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital,phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw,timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=[mk('1','沒事的有限公司','1,500'),mk('2','太大的有限公司','9,000'),mk('3','有往來的有限公司','1,500','2026/09/01 甲組本餘 300 萬'),mk('4','自己成交的有限公司','1,500','2026/09/01 本餘 300 萬')];
const RULES={v:1,ratio:0.5,heads:{ok:'可以',cond:'有條件',no:'不行'},foot:'只是提醒',
 rules:[{if:{capMin:7777},level:'no',badge:'太大：{capital}',lines:[{cap:'原因：',text:'<b>資本額</b> {capital}'}]},
        {if:{dealing:true,mine:false,text:'甲組'},level:'cond',badge:'甲組的',ask:['問甲']}],
 base:{sum:[{if:{revenue:true},text:'大概 {credit}'}],lines:[{if:{revenue:true},cap:'額度：',text:'{revenue} → {credit}'},{if:{revenue:false},cap:'額度：',text:'要問'}],ask:['問丙']}};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9957/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); localStorage.setItem('hide-dealing','0');
   const now=Date.now();
   for (const x of r) await window.Store.setState({recordId:x.id,nextDate:'2026-10-07',outcome:'contacted',updatedAt:now,...(x.id==='1'?{revenueWan:100}:{}),...(x.id==='4'?{dealWon:'2026-08-31'}:{})}); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const toAll=async()=>{ await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; }); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200); };
 const badges=(name)=>pg.evaluate((n)=>{ const c=[...document.querySelectorAll('#cards .card')].find(x=>x.querySelector('.card-name').textContent.includes(n)); return c?[...c.querySelectorAll('.badge-fit')].map(b=>b.textContent+'|'+b.className.replace(/.*badge-fit-/,'')):null; },name);
 const open=async(name)=>{ await toAll(); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 const card=()=>pg.evaluate(()=>{ const b=document.querySelector('#drawerBody .fit-card'); return b?{open:b.open,cls:b.className,sum:b.querySelector('summary').textContent,text:b.textContent,tags:b.querySelectorAll('b').length}:null; });

 // 1) 沒有設定：什麼都沒有
 await toAll();
 chk((await pg.locator('.badge-fit').count())===0, '沒有設定：卡片沒有小標');
 await open('太大的'); chk(!(await card()), '沒有設定：詳細頁沒有小卡');

 // 2) 有設定
 await pg.evaluate(async(c)=>{ await window.Store.setSetting('fit-rules',JSON.stringify(c)); },RULES);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800); await toAll();
 chk(JSON.stringify(await badges('沒事的'))==='[]', '可以做的：卡片不標');
 chk(JSON.stringify(await badges('太大的'))==='["太大：9,000|no"]', `不行的：卡片標紅的：${JSON.stringify(await badges('太大的'))}`);
 chk(JSON.stringify(await badges('有往來的'))==='["甲組的|cond"]', `有條件的：卡片標：${JSON.stringify(await badges('有往來的'))}`);
 chk(JSON.stringify(await badges('自己成交的'))==='[]', '自己成交過的往來客戶：不標');
 await open('沒事的');
 let c=await card();
 chk(c && !c.open && /fit-ok/.test(c.cls) && c.sum==='可以大概 500', `可以做的：預設收成一行，寫結論與大概額度：${c&&c.sum}`);
 await pg.click('#drawerBody .fit-card summary'); c=await card();
 chk(c && c.open && /額度：1,000 → 500/.test(c.text) && /拜訪要問：問丙/.test(c.text) && /只是提醒/.test(c.text), `點了展開：額度、要問的、說明：${c&&c.text}`);
 await open('太大的'); await pg.click('#drawerBody .fit-card summary'); c=await card();
 chk(c && /fit-no/.test(c.cls) && /不行/.test(c.sum) && /太大：9,000/.test(c.sum) && /<b>資本額<\/b> 9,000/.test(c.text) && c.tags===0 && !/拜訪要問/.test(c.text), `不行的：只列原因；字只當文字不變標籤：${c&&c.text}`);
 await open('有往來的'); await pg.click('#drawerBody .fit-card summary'); c=await card();
 chk(c && /fit-cond/.test(c.cls) && /有條件甲組的/.test(c.sum) && /額度：要問/.test(c.text) && /拜訪要問：問甲、問丙/.test(c.text), `有條件的：原因＋一般條件＋要問：${c&&c.text}`);
 const st=await pg.evaluate(async()=>(await window.Store.allStates()).map(s=>s.outcome+s.nextDate).join());
 chk(st==='contacted2026-10-07,contacted2026-10-07,contacted2026-10-07,contacted2026-10-07', `洽談狀態與下次聯絡日沒被改：${st}`);

 // 2b) 詳細頁重排（版本 666）：公司資料、往來情形預設收著，點開過就記著；版本 670：收著的列在電話下面；版本 711：回撥提醒、往來情形改到記錄欄下面
 await open('沒事的');
 let lay=await pg.evaluate(()=>{ const b=document.querySelector('#drawerBody'); const kids=[...b.children]; const log=kids.findIndex(e=>/^記錄這通電話/.test(e.textContent)); const more=b.querySelector(':scope > details.detail-more'); const deal=b.querySelector('details.dealing-fold'); const sv=b.querySelector('.log-save'); const after=(q)=>!!(sv.compareDocumentPosition(b.querySelector(':scope > .log-section > .log-folds > '+q))&4);
   const ix=(q)=>kids.indexOf(b.querySelector(':scope > '+q)); const two=[ix('details.detail-more'),ix('details.nearby')];
   return {logBefore:ix('.card-actions')>=0&&ix('.phone-search')===ix('.card-actions')+1&&two[0]===ix('.phone-search')+1&&two[1]===two[0]+1&&two[1]<ix('.fit-card')&&two[1]<log&&after('details.remind-section')&&after('details.dealing-fold'),moreOpen:more.open,dealOpen:deal.open,grid:!!more.querySelector('dl.detail-grid'),grp:!!more.querySelector('.group-section'),search:!more.querySelector('.phone-search')&&b.querySelectorAll(':scope > .phone-search a').length===4,sum:more.querySelector('summary').textContent,dsum:deal.querySelector('summary').textContent}; });
 chk(lay.logBefore && !lay.moreOpen && !lay.dealOpen && lay.grid && lay.grp && lay.search && /^公司資料/.test(lay.sum) && /^往來情形：沒有跟中租往來/.test(lay.dsum), `Google／地圖／104／1111 直接在電話下面、不收進公司資料（版本 713），公司資料、附近順訪緊接著；回撥提醒、往來情形在儲存紀錄下面（版本 711）；公司資料（表、同老闆）與往來情形收著：${JSON.stringify(lay)}`);
 await pg.click('#drawerBody details.detail-more > summary'); await pg.waitForTimeout(100);
 await open('太大的');
 lay=await pg.evaluate(()=>({more:document.querySelector('#drawerBody details.detail-more').open,deal:document.querySelector('#drawerBody details.dealing-fold').open}));
 chk(lay.more && !lay.deal, `點開過公司資料，下一家也是開的；往來情形沒點就還收著：${JSON.stringify(lay)}`);

 // 2c) 讀訪談紀錄（版本 668）：設定多了 read → 紀錄寫的金額、營業額自動讀出來，照假規則給結論；讀不到的不顯示；記錄欄沒有多格子
 const READ={cap:'紀錄寫的：',slots:[{key:'ask',cap:'要',kind:'amount',re:'想借'},{key:'rev',cap:'營業額',kind:'amount',re:'營業額'},{key:'why',cap:'用在',kind:'text',re:'拿來'},{key:'bad',kind:'flag',re:'假退票'}],
  rules:[{if:{askOver:true},level:'cond',badge:'要 {ask}，超過 {credit}',lines:[{cap:'擔保：',text:'要 {ask}，只有 {credit}{revsrc}'}]},{if:{note:'bad'},level:'cond',badge:'提到假退票'}]};
 await pg.evaluate(async(c)=>{ await window.Store.setSetting('fit-rules',JSON.stringify(c));
   await window.Store.addLog({recordId:'3',date:'2026-10-05',text:'老闆想借800萬，拿來買料\n去年營業額1000萬',outcome:'contacted'});
   await window.Store.addLog({recordId:'3',date:'2026-10-06',text:'沒人接',outcome:'noanswer'}); },{...RULES,rules:[RULES.rules[0]],read:READ});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800); await toAll();
 chk(JSON.stringify(await badges('有往來的'))==='["要 8,000，超過 5,000|cond"]', `紀錄寫想借的超過額度：卡片標出來：${JSON.stringify(await badges('有往來的'))}`);
 chk(JSON.stringify(await badges('沒事的'))==='[]', '沒寫紀錄的：不標');
 await open('有往來的'); await pg.click('#drawerBody .fit-card summary'); c=await card();
 const rd=await pg.evaluate(()=>{ const p=document.querySelector('#drawerBody .fit-card .fit-read'); return p?p.textContent:''; });
 chk(rd==='紀錄寫的：要 8,000 仟・營業額 10,000 仟・用在「拿來買料」（10/5 的紀錄）' , `小卡多一行紀錄寫的：${rd}`);
 chk(c && /fit-cond/.test(c.cls) && /擔保：要 8,000，只有 5,000（紀錄寫的）/.test(c.text) && /額度：10,000 → 5,000/.test(c.text), `照紀錄寫的營業額算額度、給結論：${c&&c.text}`);
 await open('沒事的'); await pg.click('#drawerBody .fit-card summary');
 chk(!(await pg.locator('#drawerBody .fit-card .fit-read').count()), '讀不到的：沒有那一行');
 chk((await pg.locator('#drawerBody .fit-card').count())===1 && !(await pg.locator('#drawerBody input[name^="fit"], #drawerBody .fit-input').count()), '只併在原本的小卡，記錄欄沒有多格子');

 // 2d) 營業額那一格自動帶紀錄寫的（版本 692）：沒自己填 → 帶紀錄的、旁邊寫哪來的；自己改 → 以改的為準；清掉自己的 → 改回紀錄的；清掉紀錄的 → 那個數字不再帶
 const revBox=()=>pg.evaluate(()=>{ const i=document.querySelector('#drawerBody .revenue-wan'); return {v:i.value,auto:i.classList.contains('is-auto'),hint:document.querySelector('#drawerBody .revenue-hint').textContent}; });
 const setRev=async(v)=>{ await pg.evaluate(()=>{ document.querySelector('#drawerBody details.dealing-fold').open=true; }); await pg.fill('#drawerBody .revenue-wan',v); await pg.locator('#drawerBody .revenue-wan').dispatchEvent('change'); await pg.waitForTimeout(400); };
 const stRev=(id)=>pg.evaluate(async(i)=>{ const x=await window.Store.getState(i); return {w:x&&x.revenueWan||0,s:x&&x.revenueSkip||0}; },id);
 await open('有往來的'); let rb=await revBox();
 chk(rb.v==='10,000' && rb.auto && /10\/5 紀錄寫的，不對可以直接改/.test(rb.hint) && /可給額度約 1,000 仟/.test(rb.hint), `沒自己填：帶紀錄寫的營業額，旁邊寫哪一天的紀錄：${JSON.stringify(rb)}`);
 chk(JSON.stringify(await stRev('3'))==='{"w":0,"s":0}', `自動帶的不存成自己填的：${JSON.stringify(await stRev('3'))}`);
 await setRev('30,000'); rb=await revBox();
 chk(rb.v==='30,000' && !rb.auto && !/紀錄寫的/.test(rb.hint) && (await stRev('3')).w===3000, `自己改：以改的為準：${JSON.stringify(rb)} ${JSON.stringify(await stRev('3'))}`);
 await pg.evaluate(async()=>{ await window.Store.addLog({recordId:'3',date:'2026-10-07',text:'今年營業額2000-3000萬',outcome:'contacted'}); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800); await toAll(); await open('有往來的'); rb=await revBox();
 chk(rb.v==='30,000' && !rb.auto, `之後紀錄寫了別的數字：自己改過的不被蓋掉：${JSON.stringify(rb)}`);
 await setRev(''); rb=await revBox();
 chk(rb.v==='25,000' && rb.auto && /10\/7 紀錄寫的/.test(rb.hint) && (await stRev('3')).w===0, `清掉自己填的：改回紀錄寫的（最新那一則，範圍取中間）：${JSON.stringify(rb)}`);
 await setRev(''); rb=await revBox();
 chk(rb.v==='' && !rb.auto && (await stRev('3')).s===25000, `清掉紀錄帶的：記下不再帶：${JSON.stringify(rb)} ${JSON.stringify(await stRev('3'))}`);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800); await toAll(); await open('有往來的'); rb=await revBox();
 chk(rb.v==='' && /電話上問到就記/.test(rb.hint), `重開還是空的：${JSON.stringify(rb)}`);
 await pg.click('#drawerBody .fit-card summary'); c=await card();
 chk(c && /額度：要問/.test(c.text) && !/營業額 25,000/.test(c.text), `清掉的數字「能不能做」也不拿來算：${c&&c.text}`);
 await open('沒事的'); rb=await revBox();
 chk(rb.v==='1,000' && !rb.auto && !/紀錄寫的/.test(rb.hint), `本來就自己填的：照舊：${JSON.stringify(rb)}`);

 // 3) 設定格式壞掉：當作沒有
 await pg.evaluate(async()=>{ await window.Store.setSetting('fit-rules','{壞掉'); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800); await toAll();
 chk((await pg.locator('.badge-fit').count())===0, '設定壞掉：當作沒有');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

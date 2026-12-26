// 送件資料包（版本 682）：詳細頁「📄 送件資料包」→ 公司資料＋能不能做的條件＋自己寫的每一則紀錄整理成一包文字，按一下複製。
// 公司、紀錄、規則都是假的。只讀不改：洽談狀態、下次聯絡日、紀錄則數都不動。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9993);
const TODAY='2026-10-07';
const mk=(id,company,capital,notesRaw='')=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital,phoneRaw:'02-2222-333'+id,phones:[{digits:'022222333'+id,ext:'',note:''}],owner:'王大明',keyman:'',industry:'機械設備',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw,timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const SEED=[mk('1','有紀錄的有限公司','1,500'),mk('2','沒紀錄的有限公司','2,000')];
const RULES={v:1,ratio:0.5,heads:{ok:'可以',cond:'有條件',no:'不行'},foot:'只是提醒',rules:[],
 base:{sum:[{if:{revenue:true},text:'大概 {credit}'}],lines:[{if:{revenue:true},cap:'額度：',text:'{revenue} → {credit}{revsrc}'},{if:{revenue:false},cap:'額度：',text:'要問'}],ask:['問丙']},
 read:{slots:[{key:'ask',cap:'要多少',kind:'amount',re:'想借|要借'},{key:'rev',cap:'營業額',kind:'amount',re:'營業額|營收'},{key:'use',cap:'用在哪',kind:'text',re:'拿來|用途'},{key:'when',cap:'何時用',kind:'text',re:'月底前要|下個月要'}]}};
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({permissions:['clipboard-read','clipboard-write']});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('https://docs.google.com/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<title>FAKE</title>ok'}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9993/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({r,c})=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt','hide-dealing'].forEach(k=>localStorage.setItem(k,'0'));
   const now=Date.now();
   for (const x of r) await window.Store.setState({recordId:x.id,nextDate:'2026-10-07',outcome:'contacted',updatedAt:now});
   await window.Store.setSetting('fit-rules',JSON.stringify(c));
   await window.Store.addLog({recordId:'1',date:'2026-09-20',text:'老闆接，約 10/5 拜訪',outcome:'contacted',who:'boss',createdAt:now-3e6});
   await window.Store.addLog({recordId:'1',date:'2026-10-05',text:'拜訪老闆，想借800萬，拿來買料\n去年營業額1000萬',outcome:'contacted',meeting:true,meetingDate:'2026-10-05',createdAt:now-2e6});
   await window.Store.addLog({recordId:'1',date:'2026-10-06',text:'財報下週給',kind:'note',createdAt:now-1e6}); },{r:SEED,c:RULES});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const open=async(name)=>{ await pg.evaluate(()=>{ document.querySelectorAll('.ask-overlay').forEach(x=>x.remove()); const d=document.getElementById('drawer'); if(d) d.hidden=true; window.switchTab('all'); }); await pg.waitForTimeout(200); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 const before=await pg.evaluate(async()=>JSON.stringify([(await window.Store.allStates()).map(s=>s.outcome+s.nextDate),(await window.Store.allLogs()).length]));

 await open('有紀錄的');
 chk((await pg.locator('#drawerBody .pack-btn').count())===1, '詳細頁有「📄 送件資料包」');
 await pg.click('#drawerBody .pack-btn'); await pg.waitForSelector('.pack-box .pack-text');
 const t=await pg.inputValue('.pack-box .pack-text');
 chk(/^【送件資料包】有紀錄的有限公司（統編 30000001）/.test(t), `標題有公司名與統編：${t.slice(0,40)}`);
 chk(/負責人：王大明/.test(t) && /設立：2018 年（約 8 年）/.test(t) && /資本總額：1,500 仟元/.test(t) && /營業項目／產業別：機械設備/.test(t), '公司基本資料：負責人、成立、資本額、產業');
 chk(/要多少：8,000 仟（口述，2026\/10\/05 的紀錄）/.test(t) && /用在哪：「拿來買料」（口述/.test(t) && /紀錄裡還沒寫到：何時用/.test(t), `資金需求：讀到的與還沒寫到的：${(t.match(/三、[\s\S]*?\n\n/)||[''])[0]}`);
 chk(/年營業額：10,000 仟元（口述，紀錄裡寫的）/.test(t) && /初步判斷：可以（大概 5,000）/.test(t) && /還要跟客戶確認：問丙/.test(t), `營業額、額度照能不能做：${(t.match(/四、[\s\S]*?\n\n/)||[''])[0]}`);
 chk(/共 3 則，其中拜訪 1 則/.test(t), '紀錄則數與拜訪則數');
 const a=t.indexOf('【2026-09-20｜電話｜老闆／決策者】老闆接，約 10/5 拜訪'), b=t.indexOf('【2026-10-05｜拜訪】拜訪老闆，想借800萬，拿來買料\n　去年營業額1000萬'), c=t.indexOf('【2026-10-06｜備註】財報下週給');
 chk(a>0&&b>a&&c>b, `紀錄舊到新、原文照抄：${a} ${b} ${c}`);
 chk(!/02-?2222/.test(t), '不放電話');
 await pg.click('.pack-box .btn-primary'); await pg.waitForTimeout(200);
 const clip=await pg.evaluate(()=>navigator.clipboard.readText());
 chk(clip===t && /複製好了/.test(await pg.textContent('.pack-box .mail-status')), '整包複製：剪貼簿裡就是那一包');
 await pg.fill('.pack-box .pack-text', t+'\n補一句'); await pg.click('.pack-box .btn-primary'); await pg.waitForTimeout(200);
 chk((await pg.evaluate(()=>navigator.clipboard.readText())).endsWith('補一句'), '自己改過再複製：複製的是改過的');
 await pg.click('.pack-box .ask-actions .btn:not(.btn-primary)'); chk((await pg.locator('.pack-box').count())===0, '關掉');

 await open('沒紀錄的'); await pg.click('#drawerBody .pack-btn'); await pg.waitForSelector('.pack-box .pack-text');
 const t2=await pg.inputValue('.pack-box .pack-text');
 chk(/年營業額：還沒問到/.test(t2) && /（這家還沒有紀錄）/.test(t2) && !/有紀錄的有限公司/.test(t2), '沒紀錄的公司：寫還沒問到、沒有紀錄，不會帶到別家');
 // 送件表連結（版本 682）：在視窗最下面貼連結 → 詳細頁多一顆「📊 送件表」；不是雲端硬碟的不收；清空＝拿掉
 chk((await pg.locator('#drawerBody .credit-link').count())===0, '還沒掛連結：詳細頁沒有「📊 送件表」');
 await pg.fill('.pack-box .pack-link','https://evil.example/x'); await pg.click('.pack-box .pack-link-row .btn');
 chk(/只收 Google 雲端硬碟/.test(await pg.textContent('.pack-box .pack-link-note')) && (await pg.locator('.pack-box').count())===1, '別的網址不收');
 const U='https://docs.google.com/spreadsheets/d/FAKEFAKEFAKE/edit';
 await pg.fill('.pack-box .pack-link',U); await pg.click('.pack-box .pack-link-row .btn'); await pg.waitForSelector('#drawerBody .credit-link');
 const lk=await pg.evaluate(()=>{ const a=document.querySelector('#drawerBody .credit-link'); return a.getAttribute('href')+'|'+a.target+'|'+a.rel+'|'+a.textContent; });
 chk(lk===U+'|_blank|noopener|📊 送件表', `掛好了：詳細頁的連結開新分頁：${lk}`);
 await open('有紀錄的'); chk((await pg.locator('#drawerBody .credit-link').count())===0, '別家沒有');
 await open('沒紀錄的'); await pg.click('#drawerBody .pack-btn'); await pg.waitForSelector('.pack-box .pack-link');
 chk((await pg.inputValue('.pack-box .pack-link'))===U, '再打開：連結帶在框裡');
 await pg.fill('.pack-box .pack-link',''); await pg.click('.pack-box .pack-link-row .btn'); await pg.waitForTimeout(400);
 chk((await pg.locator('#drawerBody .credit-link').count())===0, '清空再存：拿掉');
 // 送件表帶回來的結果（版本 682）：後台寫進設定 → 詳細頁小卡（要確認的事、還缺的文件直接看得到，重點收著）；文件算的營業額給能不能做算額度
 await pg.evaluate(async(u)=>{ const P=window.Pack; await window.Store.setSetting(P.LINKS_KEY,P.sheetSet('',{id:'2',taxId:'30000002'},{url:u,rev:3000,revNote:'2025 年 401',ask:['銀行額度用到幾成','<b>保證人</b>是誰'],docs:['聯徵','期中報表'],facts:[['合夥人','甲 60%、乙 40%']]},Date.now())); },U);
 await open('沒紀錄的');
 const sc=await pg.evaluate(()=>{ const b=document.querySelector('#drawerBody .sheet-card'); if(!b) return null; const kids=[...document.querySelector('#drawerBody').children]; return {head:b.querySelector('.sheet-head').textContent,li:[...b.querySelectorAll('.sheet-list li')].map(x=>x.textContent),text:b.textContent,tags:b.querySelectorAll('b').length,factsOpen:b.open,liShown:b.querySelector('.sheet-list li').checkVisibility({contentVisibilityAuto:true}),afterFit:kids.indexOf(b)===kids.indexOf(document.querySelector('#drawerBody .fit-card'))+1}; });
 chk(sc && /📊 送件表/.test(sc.head) && /要確認 2 件・還缺 2 份文件/.test(sc.head) && sc.afterFit, `小卡在能不能做下面，標題寫幾件：${sc&&sc.head}`);
 chk(sc && sc.li.join('|')==='銀行額度用到幾成|<b>保證人</b>是誰' && sc.tags===0 && /還缺的文件：聯徵、期中報表/.test(sc.text), `要確認的事一條一條列、字只當文字；還缺的文件一行：${sc&&sc.li}`);
 chk(sc && !sc.factsOpen && !sc.liShown, '整張小卡預設收成一行（要確認的事也收著）');
 await pg.click('#drawerBody .sheet-card > summary .muted');
 chk(await pg.evaluate(()=>{ const b=document.querySelector('#drawerBody .sheet-card'); return b.open && b.querySelector('.sheet-list li').checkVisibility({contentVisibilityAuto:true}); }), '點標題那一行：整張展開');
 const ft=await pg.textContent('#drawerBody .sheet-facts');
 chk(/年營業額：3,000 仟（2025 年 401）/.test(ft) && /合夥人：甲 60%、乙 40%/.test(ft), `點開：營業額與重點：${ft}`);
 chk(/可以大概 1,500/.test(await pg.textContent('#drawerBody .fit-card summary')), '能不能做的額度用送件表的營業額算');
 chk((await pg.locator('#drawerBody .credit-link').count())===1, '連結也在');
 // 版本 684：真的點下去要開新分頁——上面那顆、小卡標題那顆都要（使用者在 Mac 點小卡標題那顆沒反應）
 for (const [sel,nm] of [['#drawerBody .credit-link','上面的按鈕'],['#drawerBody .sheet-card a.sheet-open','小卡標題']]) {
  const [pop]=await Promise.all([ctx.waitForEvent('page',{timeout:8000}).catch(()=>null), pg.click(sel)]);
  if (pop) await pop.waitForLoadState('domcontentloaded').catch(()=>{});
  chk(pop && pop.url().indexOf('docs.google.com/spreadsheets/d/FAKEFAKEFAKE')>=0, `點${nm}：開了新分頁到送件表：${pop&&pop.url()}`);
  if (pop) await pop.close().catch(()=>{});
 }
 await pg.click('#drawerBody .pack-btn'); await pg.waitForSelector('.pack-box .pack-text');
 chk(/年營業額：3,000 仟元（文件，送件表：2025 年 401）/.test(await pg.inputValue('.pack-box .pack-text')), '送件資料包的營業額標明是文件');
 await open('有紀錄的'); chk((await pg.locator('#drawerBody .sheet-card').count())===0, '別家沒有小卡');
 const after=await pg.evaluate(async()=>JSON.stringify([(await window.Store.allStates()).map(s=>s.outcome+s.nextDate),(await window.Store.allLogs()).length]));
 chk(before===after, `只讀不改：狀態、日期、紀錄則數都沒動：${after}`);
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

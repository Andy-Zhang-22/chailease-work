// 開著注音也能直接打數字（版本 628）：時間框、日期時間框、目標場數／每天幾家、電話
// 注音鍵盤的數字鍵送來的是 ㄅㄉˇˋㄓˊ˙ㄚㄞㄢ；這裡用同樣的按鍵（鍵位是數字、字是注音）去打
// 1) 記錄欄按「財務／總機」才出現「⏰ 老闆幾點會在？」；填了存起來＝那個時間的回撥提醒，下次聯絡日改成那天，時間到了在今天要打最上面
// 2) 「🪪 留名片／收件」跟庶務處理一樣不算拜訪場數，次數另外算；行事曆每一列的小下拉可以三選一
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9972);
const TODAY='2026-10-07';   // 週三
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'3000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
const NAMES=['','財務擋下','總機擋下','早上的','留名片的','行事曆留名片'];
const SEED=NAMES.slice(1).map((n,i)=>mk(String(i+1),n+'有限公司'));
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(process.env.E2E_LOCALE?{locale:process.env.E2E_LOCALE}:{});   // E2E_LOCALE=zh-TW 可以照臺灣的格子順序（上午/下午在前）再跑一次
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T10:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9972/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now();
   for (const id of ['1','2','3','4','5']) await window.Store.setState({recordId:id,nextDate:'2026-10-07',outcome:'contacted',updatedAt:now}); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 const open=async(name)=>{ await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; }); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };


 const cdp=await ctx.newCDPSession(pg);
 const ZH={1:'ㄅ',2:'ㄉ',3:'ˇ',4:'ˋ',5:'ㄓ',6:'ˊ',7:'˙',8:'ㄚ',9:'ㄞ',0:'ㄢ'};
 const zhType=async(str)=>{ for(const d of str){ const k=ZH[d]; await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:'Digit'+d,text:k,unmodifiedText:k,windowsVirtualKeyCode:48+ +d}); await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code:'Digit'+d,windowsVirtualKeyCode:48+ +d}); } await pg.waitForTimeout(150); };
 const hourFirst=await pg.evaluate(()=>new Intl.DateTimeFormat(navigator.language,{hour:'2-digit',minute:'2-digit'}).formatToParts(new Date()).filter(p=>p.type!=='literal')[0].type==='hour');

 // 1) 老闆幾點會在：注音打 230 → 下午 2 點半（14:30），提示跟著寫
 await open('財務擋下');
 await pg.click('#drawerBody .who-ask button:has-text("財務")');
 await pg.evaluate(()=>{ window.__ev=[]; const el0=document.querySelector('#drawerBody .boss-time'); const rec=(e)=>{ const t=e.target; if(!t||!t.classList||!t.classList.contains('boss-time')) return; window.__ev.push(`${e.type}${e.type==='keydown'?'['+e.key+'/'+e.code+'/'+e.keyCode+(e.defaultPrevented?'/pd':'')+']':''}${t===el0?'':'(換了元件)'}=${t.value}`); }; ['focusin','focusout','keydown','input','change'].forEach((k)=>document.addEventListener(k,rec,false)); });
 await pg.focus('#drawerBody .boss-time'); await zhType('230');
 let v=await pg.inputValue('#drawerBody .boss-time');
 const diag=v==='14:30'?'':await pg.evaluate(()=>' ｜診斷 '+navigator.language+' '+JSON.stringify(new Intl.DateTimeFormat(navigator.language,{hour:'2-digit',minute:'2-digit'}).formatToParts(new Date()).map(p=>p.type))+' '+window.__ev.join(' → '));
 chk(v==='14:30', `時間框注音打 230＝下午 2 點半：${v}${diag}`);
 if (process.env.E2E_SHOT) await pg.locator('#drawerBody .boss-ask').screenshot({path:process.env.E2E_SHOT});
 const hint=await pg.locator('#drawerBody .boss-hint').textContent();
 chk(/14:30/.test(hint), `旁邊的提示跟著動：${hint}`);
 await pg.fill('#drawerBody .boss-time',''); await pg.focus('#drawerBody .logform textarea'); await pg.focus('#drawerBody .boss-time'); await zhType('930');
 v=await pg.inputValue('#drawerBody .boss-time');
 chk(v==='09:30', `打 930＝上午 9 點半：${v}`);
 await pg.fill('#drawerBody .boss-time',''); await pg.focus('#drawerBody .logform textarea'); await pg.focus('#drawerBody .boss-time'); await zhType('1545');
 v=await pg.inputValue('#drawerBody .boss-time');
 chk(v==='15:45', `照 24 小時打 1545 也行：${v}`);
 // 開英文打：瀏覽器自己處理，不受影響
 await pg.fill('#drawerBody .boss-time','10:15');
 chk(await pg.inputValue('#drawerBody .boss-time')==='10:15', '英文輸入照舊');

 // 2) 約到拜訪的出發、抵達時間
 await pg.check('#drawerBody .meet-check'); await pg.waitForTimeout(200);
 await pg.focus('#drawerBody .meet-depart'); await zhType('130');
 await pg.focus('#drawerBody .meet-arrive'); await zhType('200');
 v=`${await pg.inputValue('#drawerBody .meet-depart')}/${await pg.inputValue('#drawerBody .meet-arrive')}`;
 chk(v==='13:30/14:00', `出發、抵達時間注音打：${v}`);

 // 3) 自訂回撥時間（日期＋時間一個框）：照瀏覽器的格子順序打日期，打完接著打時間
 if (await pg.locator('#drawerBody .remind-custom').count()) {
   await pg.evaluate(()=>{ document.querySelector('#drawerBody .remind-custom').closest('details').open=true; }); await pg.locator('#drawerBody .remind-custom').scrollIntoViewIfNeeded(); { const b=await pg.locator('#drawerBody .remind-custom').boundingBox(); await pg.mouse.click(b.x+10,b.y+b.height/2); }
   const typed=await pg.evaluate(()=>new Intl.DateTimeFormat(navigator.language,{year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(2026,9,12)).filter(p=>p.type!=='literal').map(p=>p.value).join(''));
   await zhType(typed+'330');
   v=await pg.inputValue('#drawerBody .remind-custom');
   chk(v==='2026-10-12T15:30', `自訂回撥時間注音打：${v}`);
 } else chk(false, '找不到自訂回撥時間的框');
 await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; });

 // 4) 拜訪目標場數：原本是數字框，改成一般框＋自己換數字
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200);
 if (!(await pg.locator('#visitGoalBar .vg-edit').isVisible())) await pg.locator('#visitGoalBar').click({position:{x:10,y:10}}).catch(()=>{});
 await pg.locator('#visitGoalBar .vg-edit').click({force:true}); await pg.waitForSelector('#visitGoalBar .vg-in-week');
 chk(await pg.getAttribute('#visitGoalBar .vg-in-week','inputmode')==='numeric', '手機照樣跳數字鍵盤');
 // 這一條會被背景的重畫打斷（重畫時兩個框回到原本的數字，跟這次改的無關），被打斷就再打一次
 let toastTxt='';
 for (let k=0;k<4;k++){
   await pg.waitForSelector('#visitGoalBar .vg-in-week');
   await pg.fill('#visitGoalBar .vg-in-week',''); await pg.focus('#visitGoalBar .vg-in-week'); await zhType('6');
   await pg.fill('#visitGoalBar .vg-in-month',''); await pg.focus('#visitGoalBar .vg-in-month'); await zhType('20');
   v=`${await pg.inputValue('#visitGoalBar .vg-in-week')}/${await pg.inputValue('#visitGoalBar .vg-in-month')}`;
   if (v!=='6/20') { await pg.waitForTimeout(600); continue; }
   await pg.click('#visitGoalBar .vg-editor button'); await pg.waitForTimeout(400);
   toastTxt=await pg.textContent('#toast');
   if (/每週 6 場、每月 20 場/.test(toastTxt)) break;
   await pg.locator('#visitGoalBar .vg-edit').click({force:true}); await pg.waitForTimeout(600);
 }
 chk(v==='6/20', `目標場數注音打：${v}`);
 chk(/每週 6 場、每月 20 場/.test(toastTxt), `存成每週 6 場、每月 20 場：${toastTxt}`);

 // 4b) 規則頁案件檢核的期數（畫面不會自己重畫，拿來驗組字）
 await pg.evaluate(()=>window.switchTab('rules')); await pg.waitForSelector('#paneRules .rule-tool-holder',{state:'attached'});
 for (let i=0;i<3;i++){ await pg.evaluate((k)=>document.querySelectorAll('#paneRules .rule-tool-holder')[k].scrollIntoView(),i); await pg.waitForTimeout(250); }   // 三個試算工具捲到才建
 await pg.waitForSelector('#paneRules .rule-form input[data-dec]',{state:'attached'});
 // 輸入法真的開著組字（ㄅ 在框裡等選字）：自動送出並換成數字；中間那一下假的失焦不算「改完了」
 await pg.focus('#paneRules .rule-form input.num-input:not([data-dec])');
 await pg.evaluate(()=>{ window.__chg=0; document.querySelector('#paneRules .rule-form input.num-input:not([data-dec])').addEventListener('change',()=>{ window.__chg++; }); });
 await cdp.send('Input.imeSetComposition',{text:'ㄚ',selectionStart:1,selectionEnd:1}); await pg.waitForTimeout(300);
 v=await pg.inputValue('#paneRules .rule-form input.num-input:not([data-dec])');
 let chg=await pg.evaluate(()=>window.__chg);
 chk(v==='8' && chg===0, `組字中的 ㄚ 換成 8，還在框裡不算改完：${v}／change ${chg} 次`);
 chk(await pg.evaluate(()=>document.activeElement===document.querySelector('#paneRules .rule-form input.num-input:not([data-dec])')), '游標還在框裡，可以接著打');
 await pg.focus('#paneRules .rule-form input.money-input'); await pg.waitForTimeout(100);
 chg=await pg.evaluate(()=>window.__chg);
 chk(chg===1, `真的離開框才補一次 change：${chg}`);
 await pg.focus('#paneRules .rule-form input[data-dec]'); await zhType('9'); await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:'.',code:'Period',text:'.',windowsVirtualKeyCode:190}); await zhType('5');
 v=await pg.inputValue('#paneRules .rule-form input[data-dec]');
 chk(v==='9.5', `Spread 可以打小數點：${v}`);
 await pg.focus('#paneRules .rule-form input.money-input'); await zhType('5000');
 v=await pg.inputValue('#paneRules .rule-form input.money-input');
 chk(v==='5,000', `試算的金額框注音打、有千分位：${v}`);

 // 5) 電話框：注音鍵位換回數字，- 與 # 照留
 await open('總機擋下'); await pg.click('#drawerBody button:has-text("編輯")').catch(()=>{}); await pg.waitForTimeout(400);
 const tel=pg.locator('.phone-editor input[type="tel"]').first();
 if (await tel.count()) {
   await tel.fill(''); await tel.focus(); await zhType('02'); await pg.keyboard.type('-'); await zhType('22223333');
   v=await tel.inputValue();
   chk(v==='02-22223333', `電話框注音打：${v}`);
 } else chk(false, '找不到電話框');

 chk(!errs.length, `沒有程式錯誤：${errs.join('；')}`);
 console.log(bad?`有 ${bad} 項沒過`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

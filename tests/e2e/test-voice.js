// 用講的記紀錄（版本 608）：🎤 用講的（假的語音辨識）→ 講的話接進訪談內容 → 講到日期出「📅 聽到 … → 帶進下次聯絡」，按了才填（時間帶進抵達）；
// 打字一樣會抓；不支援的瀏覽器叫他用鍵盤麥克風；不自動勾約到拜訪。假公司。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9968);
const SHOT=process.env.VOICE_SHOT||'';
const STUB = () => {
  window.__recs = [];
  window.webkitSpeechRecognition = class { constructor(){ window.__recs.push(this); this.started=false; } start(){ this.started=true; } stop(){ this.started=false; this.stoppedByUser=true; if(this.onend) this.onend(); } };
  window.__say = (text, final=true) => { const r = window.__recs[window.__recs.length-1]; const res=[{0:{transcript:text},length:1,isFinal:final}]; r.onresult({resultIndex:0, results:res}); };
};
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-000'+id,phones:[{digits:'022222000'+id,ext:'',note:''}],owner:'王小明',keyman:'',industry:'',address:'新北市新莊區假路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'2026-12-22',lastDate:'2026-12-20',addedDate:'2026-09-01'});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(SHOT?{viewport:{width:390,height:844},deviceScaleFactor:2}:{viewport:{width:1300,height:1000}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('2026-12-22T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(()=>{ window.webkitSpeechRecognition=undefined; window.SpeechRecognition=undefined; });   // 先當作不支援
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9968/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach((k)=>localStorage.setItem(k,'0')); },[mk('1','測試甲實業有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 const open=async(name)=>{ await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; }); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 await open('測試甲');
 // 不支援：叫他用鍵盤麥克風
 await pg.click('#drawerBody .voice-btn'); await pg.waitForTimeout(200);
 chk(/鍵盤上的 🎤/.test(await pg.textContent('#toast').catch(()=>'')) && await pg.evaluate(()=>document.activeElement && document.activeElement.tagName==='TEXTAREA'), '瀏覽器不支援：提示用鍵盤麥克風、游標到訪談內容');
 // 打字也抓
 const memo=pg.locator('#drawerBody .logform textarea').first();
 await memo.fill('老闆在，談了週轉金，明天回電');
 chk(await pg.locator('#drawerBody .when-chip').isVisible() && /聽到 .*12\/23/.test(await pg.textContent('#drawerBody .when-chip')), `打字講到明天：出建議：${await pg.textContent('#drawerBody .when-chip')}`);
 await memo.fill('');
 chk(await pg.locator('#drawerBody .when-chip').isHidden(), '清掉內容：建議收起來');
 // 有語音辨識
 await pg.addScriptTag({content:"(" + STUB.toString() + ")()"});
 await pg.click('#drawerBody .voice-btn'); await pg.waitForTimeout(100);
 chk(/講完了/.test(await pg.textContent('#drawerBody .voice-btn')) && await pg.evaluate(()=>window.__recs.length===1 && window.__recs[0].lang==='zh-TW'), '按了開始聽（中文）、按鈕變「講完了」');
 await pg.evaluate(()=>window.__say('見到老闆，要買新廠房缺頭期款，', true));
 await pg.evaluate(()=>window.__say('約好下週三下午兩點半過去拜訪', false));
 chk(/見到老闆.*約好下週三下午兩點半過去拜訪/.test(await memo.inputValue()), `講的接進訪談內容（含還沒定的）：${await memo.inputValue()}`);
 await pg.evaluate(()=>window.__say('約好下週三下午兩點半過去拜訪。', true));
 await pg.click('#drawerBody .voice-btn'); await pg.waitForTimeout(100);
 chk(/用講的/.test(await pg.textContent('#drawerBody .voice-btn')), '再按停下來');
 const chip=await pg.textContent('#drawerBody .when-chip');
 chk(/聽到 .*12\/30.* 14:30/.test(chip) && /勾 🚗/.test(chip), `抓到下週三 14:30、提醒像是約到拜訪：${chip}`);
 chk(!(await pg.isChecked('#drawerBody .meet-check')), '不自動勾約到拜訪');
 if (SHOT) { await pg.waitForTimeout(4000); await memo.scrollIntoViewIfNeeded(); await pg.screenshot({path:`${SHOT}/1-手機-用講的.png`}); }
 await pg.click('#drawerBody .when-chip'); await pg.waitForTimeout(200);
 chk(await pg.inputValue('#drawerBody .logform input[type="date"]')==='2026-12-30', `按了帶進下次聯絡：${await pg.inputValue('#drawerBody .logform input[type="date"]')}`);
 await pg.check('#drawerBody .meet-check'); await pg.waitForTimeout(100);
 chk(await pg.inputValue('#drawerBody .meet-arrive')==='14:30', `勾約到拜訪：抵達已帶 14:30：${await pg.inputValue('#drawerBody .meet-arrive')}`);
 chk(await pg.locator('#drawerBody .when-chip').isHidden(), '帶完建議收起來');
 if (SHOT) await pg.screenshot({path:`${SHOT}/2-手機-帶好日期時間.png`});
 // 接著再講一段：接在後面
 await pg.click('#drawerBody .voice-btn'); await pg.evaluate(()=>window.__say('記得帶設備融資方案', true));
 await pg.click('#drawerBody .logform .btn-primary:has-text("儲存紀錄")'); await pg.waitForTimeout(500);
 const logs=await pg.evaluate(async()=>(await window.Store.exportAll()).logs.filter(l=>l.recordId==='1'));
 chk(logs.length===1 && /要買新廠房/.test(logs[0].text) && /\n記得帶設備融資方案/.test(logs[0].text) && logs[0].meeting && logs[0].meetingDate==='2026-12-30' && logs[0].meetingArrive==='14:30', `存起來：內容、約到 12/30 14:30：${logs[0]&&JSON.stringify({t:logs[0].text,m:logs[0].meetingDate,a:logs[0].meetingArrive})}`);
 chk(await pg.evaluate(()=>!window.__recs[window.__recs.length-1].started), '存的時候還在聽：先停');
 chk(!errs.length, `沒有頁面錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

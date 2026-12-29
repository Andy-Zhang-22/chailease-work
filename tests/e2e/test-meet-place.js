// 約在公司以外的地方（版本 740）：讀得到、改得到、行事曆與手機日曆照那裡；假名假地址
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9602);
const TODAY='2026-10-05';   // 週一
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:`2000000${id}`,grade:'',founded:'2019',capital:'12,000',phoneRaw:'02-1111-1111',phones:[{digits:'0211111111',ext:'',note:''}],owner:'王',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'2026-09-01',addedDate:'2026-09-01'});
const RECS=[mk('1','晴川精密有限公司'),mk('2','海風貿易有限公司'),mk('3','山嵐工程有限公司'),mk('4','讀錯還原有限公司'),mk('5','以前紀錄有限公司'),mk('6','以前固定有限公司'),mk('7','今天到期有限公司'),mk('8','之後談過有限公司'),mk('9','即時帶入有限公司'),mk('10','即時固定有限公司')];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1200,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9602/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach((k)=>localStorage.setItem(k,'0'));
   const L=(o)=>window.Store.addLog({outcome:'contacted',date:'2026-10-02',createdAt:Date.parse('2026-10-02T10:00:00')+Number(o.recordId),meeting:true,...o});
   const S=(recordId,nextDate)=>window.Store.setState({recordId,updatedAt:Date.now(),outcome:'contacted',lastDate:'2026-10-02',nextDate});
   await L({recordId:'2',text:'週二訪場（在倉庫三重測試北街100巷5號）',meetingDate:'2026-10-06',meetingArrive:'10:00',meetingDepart:''}); await S('2','2026-10-06');
   await L({recordId:'3',text:'約週二下午到公司洽談',meetingDate:'2026-10-06',meetingArrive:'14:00',meetingDepart:''}); await S('3','2026-10-06');
 },RECS);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600); await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 const shot=async(n)=>{ if(process.env.SHOT) await pg.screenshot({path:`${process.env.SHOT}/${n}.png`}); };
 const spot=(id,d)=>pg.evaluate(([i,x])=>window.tripSpotOf(i,x),[id,d]);
 // 以前存的紀錄打開就讀得到
 chk((await spot('2','2026-10-06')).address==='新北市三重區測試北街100巷5號','以前的紀錄：地點照寫的倉庫');
 chk((await spot('3','2026-10-06')).place===null,'到公司洽談：照公司地址');
 await pg.evaluate(()=>window.openCalendar('2026-10-06')); await pg.waitForTimeout(400);
 const row=pg.locator('.cal-row.is-visit:has-text("海風")').first();
 chk(/約在 三重區測試北街100巷5號/.test(await row.innerText()),'行事曆那列寫約在哪裡');
 const href=decodeURIComponent(await row.locator('a:has-text("導航")').first().getAttribute('href')); chk(/三重區測試北街100巷5號/.test(href),'導航到那裡');
 chk(/建議 \d\d:\d\d 出發/.test(await row.innerText()),'建議出發照那裡算'); chk(/三重區/.test(await pg.locator('.jr-card:has-text("海風")').first().innerText()),'小卡也寫約的那一區'); await row.scrollIntoViewIfNeeded(); await pg.waitForTimeout(process.env.SHOT?4500:0); await shot('cal');
 // 改期裡改地點
 await row.locator('button:has-text("改期")').click(); await pg.waitForTimeout(200);
 const pin=pg.locator('#editorBody .cal-place-in'); chk(await pin.inputValue()==='新北市三重區測試北街100巷5號','改期：地點先填好'); await shot('edit');
 await pin.fill('星巴克板橋測試門市'); await pg.click('#editorBody .btn-primary'); await pg.waitForTimeout(700);
 let s=await spot('2','2026-10-06'); chk(s.place.place==='星巴克板橋測試門市'&&s.place.mine&&s.place.district==='板橋區','改過的優先');
 await pg.locator('.cal-row.is-visit:has-text("海風") button:has-text("改期")').first().click(); await pg.waitForTimeout(200);
 await pin.fill(''); await pg.click('#editorBody .btn-primary'); await pg.waitForTimeout(700);
 chk((await spot('2','2026-10-06')).place===null,'清空就是去公司，不會又讀回來');
 // 記錄欄
 await pg.click('.tab[data-tab="all"]'); await pg.waitForTimeout(300);
 const open=async(name)=>{ await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); await pg.waitForTimeout(300); return pg.locator('#drawerBody .logform').first(); };
 const close=async()=>{ await pg.evaluate(()=>{ document.querySelectorAll('.drawer:not([hidden]) .drawer-close').forEach((b)=>b.click()); }); await pg.waitForTimeout(300); };
 const f=await open('晴川'); const ta=f.locator('textarea'); const line=f.locator('.meet-spot'); const inp=f.locator('.meet-place');
 await ta.fill('約週四到公司拜訪認識'); await f.locator('label:has-text("約到拜訪") input').first().check(); await pg.waitForTimeout(150);
 chk(!(await line.isVisible()),'到公司：不多任何東西');
 await ta.fill('約週四早上10點到測試潭捷運站(新店)1樓的路易莎咖啡廳碰面認識'); await f.locator('.meet-arrive').fill('10:00'); await pg.waitForTimeout(200);
 chk(await inp.inputValue()==='測試潭捷運站(新店)1樓的路易莎咖啡廳'&&/照你寫的/.test(await line.innerText()),`讀到就出現：${(await line.innerText()).replace(/\n/g,' ')}`); await line.scrollIntoViewIfNeeded(); await shot('form');
 const d1=await f.locator('.meet-depart').inputValue(); await ta.fill('約週四到公司'); await pg.waitForTimeout(200); const d2=await f.locator('.meet-depart').inputValue();
 chk(d1&&d2&&d1<d2,`約在新店要早一點出發（${d1}，去公司 ${d2}）`);
 await ta.fill('約週四到路易莎新店測試門市碰面'); await pg.waitForTimeout(150); await inp.fill('新北市五股區測試路1號'); await ta.fill('約週四到路易莎新店測試門市碰面，帶名片'); await pg.waitForTimeout(150);
 chk(await inp.inputValue()==='新北市五股區測試路1號','自己改過，繼續打字也不動');
 await f.locator('input[type="date"]').first().fill('2026-10-08'); await close(); await open('晴川');
 chk(await inp.inputValue()==='新北市五股區測試路1號','關掉再開，草稿照舊');
 await f.locator('button:has-text("儲存紀錄")').click(); await pg.waitForTimeout(900);
 s=await spot('1','2026-10-08'); chk(s&&s.address==='新北市五股區測試路1號',`存好照改的：${JSON.stringify(s)}`);
 // 改時間沒再寫地點：沿用
 await close(); await open('晴川'); await ta.fill('改成下午兩點'); await f.locator('label:has-text("約到拜訪") input').first().check(); await pg.waitForTimeout(200);
 chk(await inp.inputValue()==='新北市五股區測試路1號'&&/沿用/.test(await line.innerText()),'改時間沿用原本約的地方');
 await ta.fill('改成下午兩點到公司'); await pg.waitForTimeout(200); chk(!(await line.isVisible()),'寫了到公司就回公司');
 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

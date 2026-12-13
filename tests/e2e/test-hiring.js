// 104 徵才（版本 387）：Mac 在使用者的 Chrome 查好的職缺數寫在同步檔設定 hiring-results，網站套用：有徵才的從候選池加進今天的名單、
// 卡片標「104 徵才 N 件」、今天要打排前面；沒徵才的不加；同一家不重複加；一天最多 5 家
// 版本 405：每週 104 徵才中候選池（hiring-pool-104）每天再補最多 3 家
// 版本 419：104 徵才中是每日揉合的必要條件
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9616);
const TODAY='2026-10-27';   // 週二
const HEAD=['公司名稱','統編','分級','成立','資本額','電話','負責人','KEYMAN','產業別','下次聯絡日','最近聯絡日','訪談內容','地址','名單新增日期','國家'].join(',');
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;   // 跟各頁 toStandardCsv 一樣：有逗號的欄位要加引號
const row=(name,tax,tel)=>[name,tax,'','2019','12,000',tel,'','','金屬製品製造業','__DAY__','','每日新名單，符合：剛登記工廠','新北市新莊區中正路1號',TODAY,''].map(q).join(',');
const mk=(i)=>({id:`r${i}`,source:'A.csv',company:`主力${i}有限公司`,aliases:[],taxId:String(20000000+i),grade:'',founded:'2012',capital:'1,500',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:TODAY,lastDate:'',addedDate:'2026-10-01'});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 // 版本 394：丙三的候選列沒電話（候選列來自排第一的名單），標案那份有它的手機，加進來要一起補上
 const PCC='\ufeff統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額\n20000013,丙三工程有限公司,公司登記,新北市新莊區中正路1號,(0912)333444,2026-10-14,某工程,某機關,3890000,1,2026-10-14,1,108/09/03,12000000\n20000014,丁四營造有限公司,公司登記,新北市三重區重新路2號,(0933)555666,2026-10-15,某修繕工程,某機關,2500000,1,2026-10-15,2,109/03/03,15000000\n';
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({generatedAt:'2026-10-26T20:00:00.000Z',cities:['新北市'],days:180,total:2,withPhone:2,latestDate:'2026-10-15',files:[{path:'pcc.csv',rows:2}]})}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9616/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async({recs,head,rows})=>{ await window.Store.saveRecords(recs); ['registry-auto','daily-feed-auto','leads-hunt','auto-rebalance','feed-pause'].forEach(k=>localStorage.setItem(k,'0'));
   await window.Store.setSetting('hiring-candidates', JSON.stringify({day:'2026-10-27',at:Date.now(),head,list:[
     {key:'20000011',name:'甲一精密有限公司',src:'新設工廠',row:rows[0]},
     {key:'20000012',name:'乙二機械股份有限公司',src:'登記清冊',row:rows[1]},
     {key:'20000013',name:'丙三工程有限公司',src:'登記清冊',row:rows[2]},
     {key:'20000001',name:'主力1有限公司',src:'登記清冊',row:rows[3]}]}));
   await window.Store.setSetting('hiring-results', JSON.stringify({at:Date.now(),list:[
     {key:'20000011',count:3,at:Date.now()},{key:'20000012',count:0,at:Date.now()},{key:'20000013',count:1,at:Date.now()},{key:'20000001',count:9,at:Date.now()}]}));
 },{recs:[1,2].map(mk),head:HEAD,rows:[row('甲一精密有限公司','20000011','02-2222-3333'),row('乙二機械股份有限公司','20000012','0933-111-222'),row('丙三工程有限公司','20000013',''),row('主力1有限公司','20000001','02-2222-3333')]});
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1200);
 const r1=await pg.evaluate(()=>window.applyHiring()); await pg.waitForTimeout(800);
 chk(r1.added===2 && /^每日新名單-2026-10-27-104\.csv$/.test(r1.name), `有徵才的 2 家加進來（0 件的不加、已在名單的不重複）：${JSON.stringify(r1)}`);
 const recs=await pg.evaluate(()=>[...document.querySelectorAll('#cards .card')].map(c=>({name:c.querySelector('.card-name').textContent.trim(),badges:[...c.querySelectorAll('.badge')].map(b=>b.textContent.trim())})));
 const jia=recs.find(r=>r.name==='甲一精密有限公司'), yi=recs.find(r=>r.name==='乙二機械股份有限公司');
 chk(jia && jia.badges.includes('104 徵才 3 件') && !yi, `甲一在名單上標 104 徵才 3 件、乙二（0 件）沒加：${JSON.stringify(recs.map(r=>r.name))}`);
 const rows=await pg.$$eval('#remindBar .remind-row .remind-name',a=>a.map(x=>x.textContent.trim()));
 chk(rows.length===4 && rows[0]==='甲一精密有限公司' && rows[1]==='丙三工程有限公司', `今天要打：104 有徵才的排最前、職缺多的先：${rows.join('|')}`);
 const bing=await pg.evaluate(async()=>{const all=await window.Store.allRecords(); const r=all.find(x=>x.company==='丙三工程有限公司'); const st=await window.Store.allStates(); const s=Object.values(st||{}).find(x=>x.recordId===r.id)||{}; return {raw:r.phoneRaw, edit:s.edits&&s.edits.phoneRaw, from:s.phoneSource&&s.phoneSource.name};});
 chk(bing.edit==='(0912)333444' && bing.from==='政府標案得標', `候選列沒電話的，從公開資料（標案）補上手機：${JSON.stringify(bing)}`);
 const r2=await pg.evaluate(()=>window.applyHiring());
 chk(r2.added===0, `再套一次不會重複加：${JSON.stringify(r2)}`);
 // 版本 410：每週 104 徵才中候選池（hiring-pool-104）改當第九個來源：合併頁列得到、每日揉合算進去；applyHiring 不再每天補 3 家（版本 405～409）
 await pg.evaluate(async({head,rows})=>{
   await window.Store.addTombstone('companies','tax:30000005',{company:'戊五被刪有限公司',taxId:'30000005'});
   await window.Store.setSetting('hiring-pool-104', JSON.stringify({week:'2026-W44',day:'2026-10-26',at:Date.now(),head,list:[
     {key:'20000011',name:'甲一精密有限公司',src:'104 徵才中',count:3,row:rows[0]},
     {key:'30000001',name:'子一電子有限公司',src:'104 徵才中',count:7,row:rows[1]},
     {key:'30000002',name:'丑二工業有限公司',src:'104 徵才中',count:0,row:rows[2]},
     {key:'30000005',name:'戊五被刪有限公司',src:'104 徵才中',count:9,row:rows[3]},
     {key:'30000003',name:'寅三實業有限公司',src:'104 徵才中',count:4,live:'直播職缺 2 件',row:rows[4]},   // 版本 488：徵直播職缺的
     {key:'30000004',name:'卯四科技有限公司',src:'104 徵才中',count:2,fin:'財務經理',row:rows[5]},   // 版本 417：徵財務主管的
     {key:'30000006',name:'辰六精機有限公司',src:'104 徵才中',count:6,hist:[['2026-W43',2],['2026-W44',6]],ai:'機器學習工程師',trade:'三角貿易／押匯',row:rows[6]}]}));   // 版本 430：件數週週變多＝徵才擴編；版本 440：徵 AI 人才的
 },{head:HEAD,rows:[row('甲一精密有限公司','20000011','02-2222-3333'),row('子一電子有限公司','30000001','02-2666-7777'),row('丑二工業有限公司','30000002','02-2888-9999'),
   row('戊五被刪有限公司','30000005','02-2555-0000'),row('寅三實業有限公司','30000003','02-2444-5555'),row('卯四科技有限公司','30000004','02-2777-8888'),row('辰六精機有限公司','30000006','02-2111-2222')]});
 await pg.evaluate(()=>localStorage.setItem('leads-filters-open','1'));   // 合併頁的篩選攤開，籤才看得到
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);   // 刪過的公司（墓碑）是開網站時讀的
 const r3=await pg.evaluate(()=>window.applyHiring());
 chk(r3.added===0, `applyHiring 不再從每週池加：${JSON.stringify(r3)}`);
 const pv=await pg.evaluate(()=>window.mergedFeedPreview());
 const pn=(n)=>pv.find(x=>x.name===n);
 chk(pn('子一電子有限公司') && pn('子一電子有限公司').signals.includes('104 徵才中（7 件）') && pn('寅三實業有限公司') && pn('卯四科技有限公司') && pn('辰六精機有限公司'), `每週池的公司進每日揉合、帶訊號 104 徵才中（N 件）：${pv.map(x=>x.name+'('+x.signals.join('/')+')').join('、')}`);
 chk(!pn('丑二工業有限公司') && !pn('戊五被刪有限公司') && !pn('甲一精密有限公司'), `0 件、刪過、已在名單的不列：${pv.map(x=>x.name).join('|')}`);
 // 版本 430：件數從 2 變 6 的辰六多一個訊號「徵才擴編（2→6 件）」，是需求證據 D 層（跟徵財務主管同一層），排在只有徵才的子一、寅三前面
 chk(pn('辰六精機有限公司').signals.includes('徵才擴編（2→6 件）') && pn('辰六精機有限公司').tier===3 && pv.findIndex(x=>x.name==='辰六精機有限公司')<pv.findIndex(x=>x.name==='子一電子有限公司'), `徵才擴編的訊號與分層：${pn('辰六精機有限公司').signals.join('、')}／tier ${pn('辰六精機有限公司').tier}`);
 // 版本 428：有手機的先（丁四從標案來、手機、剛得標）；徵財務主管是需求證據 D，在只有徵才的子一前面
 const ixp=(n)=>pv.findIndex(x=>x.name===n);
 // 版本 487：成立 2～7 年又在擴張的（徵才擴編的辰六、徵財務主管的卯四）排在丁四前面
 chk(pv[0] && pv[0].name==='辰六精機有限公司' && pv[1] && pv[1].name==='卯四科技有限公司' && pv[2] && pv[2].name==='丁四營造有限公司' && pn('卯四科技有限公司').signals.includes('104 徵財務主管（財務經理）') && ixp('卯四科技有限公司')<ixp('子一電子有限公司'), `年輕擴張的辰六、卯四最前（版本 487），再來丁四（手機＋剛得標）、徵財務主管的卯四在子一前：${pv.map(x=>x.name).join('|')}／${pn('卯四科技有限公司').signals.join('、')}`);
 // 合併頁：來源籤「104 徵才中」、只看它、卡片那句
 await pg.evaluate(()=>window.switchTab('mix')); await pg.waitForSelector('#mix-fSrc .chip'); await pg.waitForTimeout(1000);
 const chip=(await pg.locator('#mix-fSrc .chip:has-text("104 徵才中")').textContent().catch(()=>'')).replace(/\s+/g,' ');
 chk(/104 徵才中\s*5/.test(chip), `合併頁來源籤「104 徵才中」5 家（連已在名單的甲一也列、標已在名單）：${chip}`);
 await pg.locator('#mix-fSrc .chip:has-text("104 徵才中")').click(); await pg.waitForTimeout(500);
 const mixCards=await pg.$$eval('#paneMix .card', a=>a.map(x=>x.textContent.replace(/\s+/g,' ')));
 chk(mixCards.length===5 && mixCards.some(t=>/子一電子有限公司/.test(t) && /104 徵才中 7 件/.test(t)) && mixCards.some(t=>/甲一精密有限公司/.test(t) && /已在名單/.test(t)), `只看 104 徵才中 5 家、卡片寫職缺數、甲一標已在名單：${mixCards.length}`);
 chk(mixCards.some(t=>/卯四科技有限公司/.test(t) && /徵財務主管：財務經理/.test(t)), '合併頁卡片寫徵財務主管的職稱');
 // 版本 440：徵 AI 人才只掛訊號、備註多一行，不動排序
 chk(pn('辰六精機有限公司').signals.includes('104 徵 AI 人才（機器學習工程師）') && mixCards.some(t=>/辰六精機有限公司/.test(t) && /徵 AI 人才：機器學習工程師/.test(t)), `徵 AI 人才帶訊號、合併頁卡片寫職稱：${pn('辰六精機有限公司').signals.join('、')}`);
// 版本 528：徵外貿（三角貿易、押匯、信用狀）一樣只掛訊號
chk(pn('辰六精機有限公司').signals.includes('104 徵外貿（三角貿易／押匯）') && mixCards.some(t=>/辰六精機有限公司/.test(t) && /徵外貿：三角貿易／押匯/.test(t)), `徵外貿帶訊號、合併頁卡片寫關鍵字：${pn('辰六精機有限公司').signals.join('、')}`);
 // 版本 488：徵直播職缺的只掛訊號「104 直播（…）」、卡片寫一句，打「直播」搜得到
 chk(pn('寅三實業有限公司').signals.includes('104 直播（直播職缺 2 件）') && mixCards.some(t=>/寅三實業有限公司/.test(t) && /直播：直播職缺 2 件/.test(t)), `直播的訊號與卡片：${pn('寅三實業有限公司').signals.join('、')}`);
 await pg.fill('#mix-q','直播'); await pg.waitForTimeout(500);
 const liveCards=await pg.$$eval('#paneMix .card', a=>a.map(x=>x.textContent.replace(/\s+/g,' ')));
 chk(liveCards.length===1 && /寅三實業有限公司/.test(liveCards[0]), `找名單關鍵字打「直播」只剩寅三：${liveCards.length}`);
 await pg.fill('#mix-q',''); await pg.waitForTimeout(500);
 // 從合併頁加入：備註帶 104 徵才中、卡片標 104 徵才 N 件
 await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#paneMix .card')].find(x=>x.textContent.includes('子一電子有限公司')); const b=c.querySelector('button.mix-add, .btn-primary'); if (b) b.click(); }); await pg.waitForTimeout(1500);
 const zi=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(x=>x.company==='子一電子有限公司'); return r?{notes:r.notesRaw,source:r.source,phone:r.phoneRaw}:null; });
 chk(zi && /^104 徵才中：7 件/.test(zi.notes) && /^104徵才中-/.test(zi.source) && zi.phone==='02-2666-7777', `合併頁加入：備註、來源、電話：${JSON.stringify(zi)}`);
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(500);
 const zb=await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#cards .card')].find(x=>x.querySelector('.card-name').textContent.trim()==='子一電子有限公司'); return c?[...c.querySelectorAll('.badge')].map(b=>b.textContent.trim()):null; });
 chk(zb && zb.includes('104 徵才 7 件'), `名單卡片從備註標 104 徵才 7 件：${JSON.stringify(zb)}`);
 // 版本 417：加徵財務主管的那家，備註多一行、卡片標「・財務主管」
 await pg.evaluate(()=>window.switchTab('mix')); await pg.waitForTimeout(800);
 await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#paneMix .card')].find(x=>x.textContent.includes('卯四科技有限公司')); const b=c.querySelector('button.mix-add, .btn-primary'); if (b) b.click(); }); await pg.waitForTimeout(1500);
 const mao=await pg.evaluate(async()=>{ const r=(await window.Store.allRecords()).find(x=>x.company==='卯四科技有限公司'); return r?r.notesRaw:null; });
 chk(mao && /^104 徵才中：2 件[^\n]*\n徵財務主管：財務經理/.test(mao), `備註帶徵財務主管：${JSON.stringify(mao)}`);
 await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(500);
 const mb=await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#cards .card')].find(x=>x.querySelector('.card-name').textContent.trim()==='卯四科技有限公司'); return c?[...c.querySelectorAll('.badge')].map(b=>b.textContent.trim()):null; });
 chk(mb && mb.includes('104 徵才 2 件・財務主管'), `名單卡片標 104 徵才 2 件・財務主管：${JSON.stringify(mb)}`);
 // 版本 422：同一天從合併頁分兩次各加一家，第二次不能把第一次那家換掉（檔名接 -2）
 const twice=await pg.evaluate(async()=>(await window.Store.allRecords()).filter(r=>/^104徵才中-/.test(r.source)).map(r=>r.company+'@'+r.source).sort());
 chk(twice.length===2 && twice.some(x=>/^子一電子有限公司@104徵才中-\d{4}-\d{2}-\d{2}-1家\.csv$/.test(x)) && twice.some(x=>/^卯四科技有限公司@104徵才中-\d{4}-\d{2}-\d{2}-1家-2\.csv$/.test(x)), `分兩次加的兩家都在、第二份檔名接 -2：${twice.join('|')}`);
 // 版本 428：104 不再是門檻——額度 1 家時挑有手機又剛得標的丁四（不在池子，但有需求證據就打）；只有徵才的寅三、辰六排後面
 await pg.evaluate(()=>localStorage.setItem('new-quota','1'));
 const df=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(1200);
 chk(df && df.picked===1 && df.hiringPicked===1 && df.excluded && df.excluded.hiring===1, `額度 1：年輕擴張的辰六先（版本 487；卯四、子一已在名單）；只是在徵才、沒有其他證據的寅三剔除（版本 451，excluded.hiring 1）：${JSON.stringify({picked:df&&df.picked,hiringPicked:df&&df.hiringPicked,excluded:df&&df.excluded,bySrc:df&&df.bySrc})}`);
 let names=await pg.evaluate(async()=>(await window.Store.allRecords()).map(r=>r.company));
 chk(names.includes('辰六精機有限公司') && !names.includes('丁四營造有限公司') && !names.includes('寅三實業有限公司'), `辰六進了、丁四寅三還沒：${names.join('|')}`);
 // 額度放回 15（版本 451：只是在 104 徵才的不算需求證據，不挑）：有「徵才擴編」的辰六算證據、進來；只有徵才的寅三不進來
 await pg.evaluate(()=>localStorage.setItem('new-quota','15'));
 const df2=await pg.evaluate(()=>window.dailyFeed({more:true,awaitPhones:false})); await pg.waitForTimeout(1200);
 names=await pg.evaluate(async()=>(await window.Store.allRecords()).map(r=>r.company));
 chk(df2 && df2.picked===1 && df2.hiringPicked===0 && !names.includes('寅三實業有限公司') && names.includes('丁四營造有限公司'), `剛得標的丁四進來、只有徵才的寅三不挑：${JSON.stringify({picked:df2&&df2.picked,hiringPicked:df2&&df2.hiringPicked,bySrc:df2&&df2.bySrc})}`);
 // 版本 442：沒電話的——後台拿去找電話（huntBatch 新北且資本額符合先）、找到的搬進池子帶電話與來源、沒找到的記查過、記這個月花費
 const ad=await pg.evaluate(async()=>{
   await window.Store.setSetting('hiring-pool-104-nophone', JSON.stringify({at:Date.now(),list:[
     {key:'30000008',name:'午八工業有限公司',addr:'台北市中山區民生東路8號',cap:15000,setup:'2018',ind:'製造',count:9,week:'2026-W44',day:'10/26',target:true,city:'臺北市'},
     {key:'30000007',name:'巳七實業有限公司',addr:'新北市新莊區中正路7號',cap:18000,setup:'2020',ind:'批發',count:3,week:'2026-W44',day:'10/26',target:true,city:'新北市'},
     // 版本 446：只找每日新名單會挑的——資本額未達 1,000 萬（500 萬）、5 億以上、成立超過 10 年的不找；徵財務主管的排最前
     {key:'30000011',name:'小額貿易有限公司',addr:'新北市新莊區中正路11號',cap:5000,setup:'2021',ind:'批發',count:20,week:'2026-W44',day:'10/26',target:true,city:'新北市'},
     {key:'30000012',name:'太大實業股份有限公司',addr:'新北市新莊區中正路12號',cap:600000,setup:'2019',ind:'製造',count:30,week:'2026-W44',day:'10/26',target:false,city:'新北市'},
     {key:'30000013',name:'老牌機械有限公司',addr:'新北市新莊區中正路13號',cap:30000,setup:'2010',ind:'製造',count:15,week:'2026-W44',day:'10/26',target:true,city:'新北市'},
     {key:'30000014',name:'徵財務科技有限公司',addr:'台北市內湖區瑞光路14號',cap:20000,setup:'2019',ind:'資訊',count:1,fin:'財務經理',week:'2026-W44',day:'10/26',target:true,city:'臺北市'}],tried:{}}));
   const before=await window.Hire104.huntedToday();
   const batch=await window.Hire104.huntBatch(5);
   const r=await window.Hire104.adoptHunted({'30000007':{phone:'02-2999-0000',kind:'landline',source:'https://example.com/contact',who:'官網'},'30000008':null},{usd:0.12,month:'2026-10'});
   await window.Hire104.ensureData(); const p=window.Hire104.lookup('30000007'); const all=await window.Store.getMeta('settings'); const np=JSON.parse(all['hiring-pool-104-nophone'].v);
   return {batch:batch.map(x=>x.key), r, tel:p&&p.tel, count:p&&p.count, left:np.list.map(x=>x.key), tried:Object.keys(np.tried), spent:await window.Hire104.huntSpent('2026-10'), spentOther:await window.Hire104.huntSpent('2026-11'), before, after:await window.Hire104.huntedToday()}; });
 chk(ad.batch.join()==='30000014,30000007,30000008' && ad.r.found===1 && ad.r.tried===1 && ad.tel==='02-2999-0000' && ad.count===3 && ad.left.join()==='30000008,30000011,30000012,30000013,30000014' && ad.tried.join()==='30000008' && ad.spent===0.12 && ad.spentOther===0 && ad.before===false && ad.after===true,
   `沒電話的：徵財務主管的先、再來新北；資本額 500 萬、6 億、成立 16 年的不找；找到的搬進池子帶電話、沒找到的記查過、花費記在當月、記下今天找過了（一天一次）：${JSON.stringify(ad)}`);
 console.log('ERRORS:', errs.length?errs:'none'); console.log(bad?`\n${bad} 項失敗`:'\n全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

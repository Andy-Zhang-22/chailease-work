// 詳細頁顯示剛買／剛租（版本 520）：名單上的客戶，統編對得到新設工廠（剛買廠房、剛租廠房）或產業名單（剛買辦公室／廠辦、剛搬進新租辦公室）的，
// 公司名底下那塊寫「🏢 …」，底下帶買／租的那一戶門牌（版本 522，跟登記地址同不同也寫），在挑它的原因上面；訪談內容沒寫也看得到（以前加進來的也有）；對不到的不顯示；只有這一句時那塊也要出現
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9795);
const TODAY='2026-10-05';
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const FHEAD='統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態,租廠年月,租廠月租,租廠型態';
const FROWS=[
 ['80000001','甲精密有限公司','新北市新莊區中正路200號','2599','其他金屬製品製造','2018/03/01','202604','','20000000','模具','有限公司','1','202603','46500000','廠辦','','',''],
 ['80000002','乙塑膠有限公司','新北市新莊區中港路5號','2209','其他塑膠製品製造','2019/03/01','202606','','15000000','塑膠件','有限公司','1','','','','202605','120000','工廠'],
];
const FCSV='﻿'+[FHEAD,...FROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const FINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],months:12,total:FROWS.length,withPhone:0,bought:1,latestYm:'2026-09',files:[{path:'factory.csv',rows:FROWS.length}]};
const IHEAD='統編,名稱,類別,地址,資本額,實收資本額,首見年月,設立日期,組織別,行業代號,行業,電話,場所,新場所年月,新場所,建照年月,建照用途,建照造價,建照種類,建照地址,補助年月,補助金額,補助計畫,補助來源,遷入年月,遷入月租,遷入坪數,買入年月,買入總價,買入坪數';
const pad=(a)=>{ while(a.length<24) a.push(''); return a; };
const IROWS=[
 [...pad(['80000011','丙顧問有限公司','剛搬進新租辦公室','新北市新莊區思源路88號5樓','10000000','','202606','2021/02/01','有限公司','702000','其他管理顧問','']),'202606','90000','60','','',''],
 [...pad(['80000012','丁貿易有限公司','剛買辦公室／廠辦','新北市板橋區文化路1號12樓','30000000','','202606','2020/02/01','有限公司','456000','其他批發','']),'','','','202512','27000000','34'],
];
const ICSV='﻿'+[IHEAD,...IROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const IINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],baseline:'202606',total:IROWS.length,withPhone:0,byKind:{},files:[{path:'industry.csv',rows:IROWS.length}]};
const mk=(id,company,taxId,extra)=>({id,source:'A.csv',company,aliases:[],taxId,grade:'',founded:'2020',capital:'',phoneRaw:'02-2222-3333',phones:[{digits:'0222223333',ext:'',note:''}],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01',...extra});
const SEED=[
 mk('1','甲精密有限公司','80000001',{capital:'20,000',industry:'其他金屬製品製造',notesRaw:'新公司清冊 115/9 變更登記：遷址\n每日新名單，符合：擴張、有電話、成立 2～7 年'}),
 mk('2','乙塑膠有限公司','80000002'),
 mk('3','丙顧問有限公司','80000011',{capital:'10,000',address:'新北市新莊區思源路88號5樓'}),
 mk('4','丁貿易有限公司','80000012',{capital:'30,000',notesRaw:'新公司清冊 115/9 申登機關變更（遷入，含卷）\n每日新名單，符合：擴張、有電話、成立 2～7 年'}),
 mk('5','戊沒有買租有限公司','80000099',{capital:'10,000'}),
];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/factory/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(FINDEX)}));
 await ctx.route('**/leads/factory/factory.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:FCSV}));
 await ctx.route('**/leads/industry/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(IINDEX)}));
 await ctx.route('**/leads/industry/industry.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:ICSV}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1100}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9795/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0'); },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 const open=async(name)=>{ await pg.click('.tab[data-tab="list"]').catch(()=>{}); await pg.locator(`.card:has-text("${name}") .card-name`).first().click(); await pg.waitForSelector('#drawerBody .detail-brief .brief-place:not([hidden])',{timeout:6000}).catch(()=>{}); };
 const brief=async()=>((await pg.locator('#drawerBody .detail-brief:not([hidden])').count())?(await pg.textContent('#drawerBody .detail-brief')).replace(/\s+/g,' '):'');
 const close=async()=>{ await pg.keyboard.press('Escape'); await pg.waitForTimeout(250); };
 // 一打開就點（產業名單還在背景等 4 秒才載）：等資料載好自己補上
 await open('丁貿易有限公司');
 let b=await brief();
 chk(/🏢 剛買辦公室／廠辦（2025\/12 買，約 34 坪，總價 27,000 仟）/.test(b), `剛買辦公室：買的年月、坪數、總價：${b}`);
 chk(/📍 這一戶：新北市板橋區文化路1號12樓/.test(b), `剛買辦公室帶那一戶的門牌：${b}`);
 chk(b.indexOf('🏢')>=0 && b.indexOf('🏢')<b.indexOf('挑它的原因'), '放在挑它的原因上面');
 await close();
 await open('甲精密有限公司'); b=await brief();
 chk(/🏢 剛買廠房（2026\/03，46,500 仟，現在該打）/.test(b), `剛買廠房：成交年月、總價、該打時間：${b}`);
 chk(/📍 這一戶：新北市新莊區中正路200號（跟登記地址不同）/.test(b), `剛買廠房帶那一戶的門牌（工廠地址），跟登記地址不同要寫：${b}`);
 chk(/maps\/search.*%E4%B8%AD%E6%AD%A3%E8%B7%AF200/.test(await pg.locator('#drawerBody .brief-place-addr a').first().getAttribute('href')), '門牌點了開 Google 地圖');
 await close();
 await open('乙塑膠有限公司'); b=await brief();
 chk(/🏢 剛租廠房（2026\/05，月租 120 仟）/.test(b), `只有這一句（沒資本額、沒挑選原因）那塊也出現：${b}`);
 await close();
 await open('丙顧問有限公司'); b=await brief();
 chk(/🏢 剛搬進新租辦公室（2026\/06 起租，約 60 坪，月租 90 仟）/.test(b), `剛搬進新租辦公室：起租年月、坪數、月租：${b}`);
 chk(/📍 這一戶：新北市新莊區思源路88號5樓（就是登記地址）/.test(b), `跟登記地址同一戶的寫「就是登記地址」：${b}`);
 await close();
 await open('戊沒有買租有限公司'); await pg.waitForTimeout(300); b=await brief();
 chk(!/🏢/.test(b) && /資本額 10,000 仟元/.test(b), `對不到的不顯示：${b}`);
 chk(!errs.length, `沒有頁面錯誤：${errs.join(' | ')}`);
 await pg.screenshot({path:'/tmp/detail-place.png'}).catch(()=>{});
 await br.close(); srv.close();
 if (bad) { console.log(`${bad} 個失敗`); process.exit(1); }
 console.log('全部通過');
})().catch(e=>{ console.error(e); process.exit(1); });

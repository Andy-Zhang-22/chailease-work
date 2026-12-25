// 🏢 同一棟（版本 604）：行事曆每一筆拜訪／庶務旁的「🏢 同一棟」，點開列同一個門牌（不管幾樓）的其他公司——名單上的＋找名單的；
// 成立 15 年以上、禁止推廣、別區同名路不列；同號同樓 5 家以上標「可能是登記地址」；同一條路前後 30 號內收在「附近」，同一側的先。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9796);
const TODAY='2026-10-05';   // 週一
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const FHEAD='統編,名稱,地址,行業代號,行業,成立日期,登記年月,電話,資本額,主要產品,組織型態,工廠數,買廠年月,買廠總價,買廠型態,租廠年月,租廠月租,租廠型態';
const fr=(tax,name,addr,founded,tel)=>[tax,name,addr,'2599','其他金屬製品製造',founded,'202606',tel||'','15000000','五金','有限公司','1','','','','202605','80000','工廠'];
const FROWS=[
 fr('80000001','子同棟精密有限公司','新北市新莊區中正路１００號三樓','2019/03/01','02-2222-3333'),
 fr('80000002','丑附近塑膠有限公司','新北市新莊區中正路104號','2019/03/01'),
 fr('80000003','寅對面機械有限公司','新北市新莊區中正路105號2樓','2019/03/01'),
 fr('80000004','卯老字號五金有限公司','新北市新莊區中正路100號6樓','2000/03/01'),
 fr('80000005','辰很遠紙業有限公司','新北市新莊區中正路200號','2019/03/01'),
 fr('80000006','巳別區食品有限公司','新北市泰山區中正路100號','2019/03/01'),
];
const FCSV='﻿'+[FHEAD,...FROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const FINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],months:12,total:FROWS.length,withPhone:1,bought:0,latestYm:'2026-09',files:[{path:'factory.csv',rows:FROWS.length}]};
const IHEAD='統編,名稱,類別,地址,資本額,實收資本額,首見年月,設立日期,組織別,行業代號,行業,電話,場所,新場所年月,新場所,建照年月,建照用途,建照造價,建照種類,建照地址,補助年月,補助金額,補助計畫,補助來源,遷入年月,遷入月租,遷入坪數,買入年月,買入總價,買入坪數';
const pad=(a)=>{ while(a.length<24) a.push(''); return a; };
// 同號同樓登記 5 家（像會計師事務所的地址）
const IROWS=[1,2,3,4,5].map(i=>[...pad([`8000001${i}`,`登記${'一二三四五'[i-1]}號顧問有限公司`,'剛搬進新租辦公室','新北市新莊區中正路100號8樓','10000000','','202606','2021/02/01','有限公司','702000','其他管理顧問','']),'202606','90000','60','','','']);
const ICSV='﻿'+[IHEAD,...IROWS.map(r=>r.map(q).join(','))].join('\n')+'\n';
const IINDEX={generatedAt:'2026-10-01T20:00:00.000Z',cities:['新北市'],baseline:'202606',total:IROWS.length,withPhone:0,byKind:{},files:[{path:'industry.csv',rows:IROWS.length}]};
const mk=(id,company,address,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'02-2222-333'+id,phones:[{digits:'0222223330',ext:'',note:''}],owner:'',keyman:'',industry:'',address,city:'新北市',district:(address.match(/新北市(..區)/)||[])[1]||'',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01',...extra});
const SEED=[
  mk('1','今天拜訪甲有限公司','新北市新莊區中正路100號10樓'),
  mk('2','名單同棟乙有限公司','新北市新莊區中正路100號5樓'),
  mk('3','名單禁推丙有限公司','新北市新莊區中正路100號7樓'),
  mk('4','沒門牌丁有限公司','新北市新莊區中正路'),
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
 await pg.goto('http://localhost:9796/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');
   const now=Date.now();
   await window.Store.addLog({recordId:'1',date:'2026-09-29',text:'老闆說可以過去',outcome:'contacted',meeting:true,meetingDate:'2026-10-05',meetingArrive:'10:00',createdAt:now-6e8});
   await window.Store.addLog({recordId:'4',date:'2026-09-29',text:'去收件',outcome:'contacted',meeting:true,errand:true,meetingDate:'2026-10-05',createdAt:now-6e8});
   await window.Store.setState({recordId:'1',nextDate:'2026-10-05',outcome:'contacted',lastDate:'2026-09-29',updatedAt:now});
   await window.Store.setState({recordId:'2',outcome:'contacted',lastDate:'2026-09-20',updatedAt:now});
   await window.Store.setState({recordId:'3',outcome:'blocked',updatedAt:now});
   await window.Store.setState({recordId:'4',nextDate:'2026-10-05',outcome:'contacted',lastDate:'2026-09-29',updatedAt:now});
 },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 await pg.click('.tab[data-tab="cal"]'); await pg.waitForTimeout(500);
 // 位址拆解
 const parts=await pg.evaluate(()=>['新北市新莊區新北大道三段222號11樓','242新北市新莊區新北大道3段222號3樓之1','桃園縣龜山鄉文化里5鄰文化一路１２號','新北市板橋區文化路一段１８８巷４４號十二樓','新莊區中正路一○○號','臺北市大同區西寧北路78之16號8樓'].map(a=>{ const b=window.bldgOf(a); return b?`${b.bldg}|${b.floor}`:'null'; }));
 chk(JSON.stringify(parts)===JSON.stringify(['新北市|新莊區|新北大道3段|222|11樓','新北市|新莊區|新北大道3段|222|3樓','桃園市|龜山區|文化一路|12|','新北市|板橋區|文化路1段188巷|44|12樓','|新莊區|中正路|100|','臺北市|大同區|西寧北路|78|8樓']), `門牌拆解（段的國字、全形數字、郵遞區號、舊縣名、里鄰、沒縣市、之幾）：${JSON.stringify(parts)}`);
 const row=pg.locator('#paneCal .cal-row.is-visit:has-text("今天拜訪甲")');
 const btn=row.locator('.bldg-btn');
 chk(await btn.count()===1 && (await pg.locator('#paneCal .cal-row.is-errand .bldg-btn').count())===1, '拜訪、庶務每一列都有「🏢 同一棟」');
 await btn.click();
 await pg.waitForSelector('#paneCal .bldg-panel .cal-cap',{timeout:15000});
 const panel=pg.locator('#paneCal .bldg-panel').first();
 const cap=await panel.locator('.cal-cap').textContent();
 const same=(await panel.locator(':scope > .bldg-row .walkin-name').allTextContents()).map(t=>t.replace(/ ▸$/,''));
 chk(/同一棟（中正路100號）：名單上 1 家、名單池 6 家/.test(cap), `標題：${cap}`);
 chk(same[0]==='名單同棟乙有限公司' && same.includes('子同棟精密有限公司') && same.filter(n=>/^登記/.test(n)).length===5, `名單上的先、找名單同號的列出：${same.join('|')}`);
 chk(!same.some(n=>/禁推|老字號|別區|很遠|附近|對面|今天拜訪/.test(n)), '禁止推廣、成立 15 年以上、別區同名路、自己、別的門牌不列在同一棟');
 const mineRow=(await panel.locator('.bldg-row.is-mine').first().textContent()).replace(/\s+/g,' ');
 chk(/名單上/.test(mineRow) && /打過（0?9\/20）/.test(mineRow) && /5樓/.test(mineRow) && /02-2222-3332/.test(mineRow), `名單上那家帶狀態、樓層、電話：${mineRow}`);
 const subRow=(await panel.locator('.bldg-row:has-text("子同棟精密")').textContent()).replace(/\s+/g,' ');
 chk(/3樓/.test(subRow) && /資本額 15,000 仟/.test(subRow) && /成立 7 年/.test(subRow) && /02-2222-3333/.test(subRow) && /加入名單/.test(subRow) && !/可能是登記地址/.test(subRow), `找名單那家帶樓層、資本額、成立、電話、加入名單：${subRow}`);
 const regRow=(await panel.locator('.bldg-row:has-text("登記一號")').textContent()).replace(/\s+/g,' ');
 chk(/⚠ 可能是登記地址（同號同樓 5 家）/.test(regRow) && /沒電話/.test(regRow), `同號同樓 5 家標可能是登記地址：${regRow}`);
 // 點名稱展開資料（沿用順路那套）
 await pg.evaluate(()=>{ window.Registry.lookupCompany=async({taxId})=>({ ok:true, data:{ taxId, owner:'王O明', status:'核准設立' } }); });
 await panel.locator('.bldg-row:has-text("子同棟精密") .walkin-name').click(); await pg.waitForTimeout(300);
 const info=(await panel.locator('.bldg-row:has-text("子同棟精密") .walkin-info').textContent()).replace(/\s+/g,' ');
 chk(/統編\s*80000001/.test(info) && /負責人\s*王O明/.test(info), `點名稱展開統編、負責人：${info}`);
 // 附近
 const near=panel.locator('details.bldg-near');
 chk(/同一條路附近（前後 30 號內，2 家）/.test(await near.locator('summary').textContent()), `附近收著：${await near.locator('summary').textContent()}`);
 await near.locator('summary').click(); await pg.waitForTimeout(200);
 const nearRows=(await near.locator('.bldg-row').allTextContents()).map(t=>t.replace(/\s+/g,' '));
 chk(nearRows.length===2 && /丑附近/.test(nearRows[0]) && /差 4 號・同一側/.test(nearRows[0]) && /寅對面/.test(nearRows[1]) && /差 5 號・對面/.test(nearRows[1]) && (await near.locator('a:has-text("導航")').count())===2, `同一側的先、寫差幾號、有導航：${nearRows.join(' / ')}`);
 if (process.env.SHOT) { await pg.setViewportSize({width:390,height:900}); await pg.waitForTimeout(300); await panel.scrollIntoViewIfNeeded(); await pg.locator('#paneCal .cal-agenda').screenshot({path:process.env.SHOT}); await pg.setViewportSize({width:1300,height:1100}); await pg.waitForTimeout(300); await pg.locator('#paneCal .cal-agenda').screenshot({path:process.env.SHOT.replace('手機','電腦')}); await pg.setViewportSize({width:1300,height:1100}); }
 // 再點收起來
 await btn.click(); await pg.waitForTimeout(200);
 chk((await pg.locator('#paneCal .bldg-panel').count())===0 && (await btn.getAttribute('aria-expanded'))==='false', '再點一次收起來');
 // 沒門牌的直說
 await pg.locator('#paneCal .cal-row.is-errand .bldg-btn').click();
 await pg.waitForSelector('#paneCal .bldg-panel p',{timeout:8000});
 chk(/沒寫到幾號，比不出同一棟/.test(await pg.locator('#paneCal .bldg-panel').textContent()), '地址沒門牌的直說比不出來');
 chk(!errs.length, `沒有頁面錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 if (bad) { console.log(`${bad} 個失敗`); process.exit(1); }
 console.log('全部通過');
})().catch(e=>{ console.error(e); process.exit(1); });

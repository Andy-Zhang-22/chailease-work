// 新聞相關公司（版本 683；使用者 2026/12/26「我只想做2」）：新聞分頁每個主題底下「🔎 相關公司：主力名單 N 家・名單池 M 家」，
// 點了直接到那一頁、只列那幾家；對不準的主題（利率、中小企業融資）不列；按 ✕ 或換分頁就清掉。全部假資料
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9992);
const NOW=Date.now(), H=3600000;
const one=(k)=>[{ title:`假新聞：${k}`, src:'假日報', url:`https://example.com/${k}`, at:NOW-3*H, hint:'' }];
const NEWS={ generatedAt:new Date(NOW-2*H).toISOString(), pool:[], topics:[
  { key:'rate', name:'利率與銀行', hint:'主題那句。', items:one('rate') },
  { key:'build', name:'營造與公共工程', hint:'工程那句。', items:one('build') },
  { key:'ai', name:'AI 與電子供應鏈', items:one('ai') },
  { key:'gov', name:'補助與政策', items:one('gov') } ] };
const q=(v)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
const csv=(head,rows)=>'﻿'+[head,...rows.map(r=>r.map(q).join(','))].join('\n')+'\n';
const pcc=(tax,name,addr)=>[tax,name,'公司登記',addr,'02-0000-1234','2026-11-20','設備採購','某局','5000000','1','2026-11-20','1151120-'+tax.slice(-1),'109/03/01','20000000'];
const PCC=csv('統編,名稱,組織型態,地址,電話,最近決標日,標案名稱,招標機關,決標金額,得標件數,首次決標日,案號,成立日期,資本額,近三件',[
 pcc('89000001','甲裝潢有限公司','新北市新莊區中正路1號'),      // 室內裝潢工程：營造與公共工程
 pcc('89000002','乙電子有限公司','新北市新莊區中正路2號'),      // 電子零組件：AI
 pcc('89000003','丙投資有限公司','新北市新莊區中正路3號'),      // 投資：都不相關
 pcc('89000004','丁發電有限公司','新北市新莊區中正路4號'),      // 發電機械：目標行業算 AI 硬體，但新聞的 AI 主題不算
 pcc('89000005','戊水電有限公司','臺北市內湖區瑞光路5號')]);    // 水電工程：營造與公共工程
const TAXIND=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',total:7,names:{'434011':'室內裝潢工程','269999':'其他未分類電子零組件製造','649911':'投資有價證券','281011':'其他發電、輸電及配電機械製造','433111':'水電工程'},
 by:{'89000001':'434011','89000002':'269999','89000003':'649911','89000004':'281011','89000005':'433111','10000001':'433111','10000002':'434011','10000004':'434011'}});
const IDX=JSON.stringify({generatedAt:'2026-11-28T20:00:00.000Z',cities:['新北市'],days:180,total:5,withPhone:5,latestDate:'2026-11-20',files:[{path:'pcc.csv',rows:5}]});
const mk=(id,company,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'',phones:[],owner:'',keyman:'',industry:'',address:'新北市新莊區假路1號',city:'新北市',district:'新莊區',territory:'',page:1,...(extra||{})});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000},serviceWorkers:'block'});
 await ctx.addInitScript(()=>{try{localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('leads-hunt','0');}catch(e){}});
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/news/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(NEWS)}));
 await ctx.route('**/leads/taxind/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:TAXIND}));
 await ctx.route('**/leads/pcc/index.json*',r=>r.fulfill({status:200,contentType:'application/json',body:IDX}));
 await ctx.route('**/leads/pcc/pcc.csv*',r=>r.fulfill({status:200,contentType:'text/csv',body:PCC}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9992/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 // 主力名單：1 水電、2 裝潢、3 沒有稅籍行業、4 裝潢但禁止推廣（不算）
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); await window.Store.setState({recordId:'4',outcome:'blocked',updatedAt:new Date().toISOString()}); }, [mk('1','子水電工程有限公司'), mk('2','丑裝潢有限公司'), mk('3','寅貿易有限公司'), mk('4','卯裝潢有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 // 怎麼算相關（純函式）
 const t=await pg.evaluate(()=>{ const f=(o)=>window.newsTopicsOf({sigs:[],...o}).join('+')||'無'; return [
   f({code:'434011'}), f({code:'434011',builder:true}), f({code:'461011',trader:true}), f({code:'461011'}), f({code:'269999'}), f({code:'281011'}), f({code:'264011'}),
   f({sigs:['討工程款（2026/5・2,550 仟）']}), f({sigs:['可談外幣（董監事有薩摩亞公司）']}), f({sigs:['剛買廠房（2026/03，50,500 仟）']}), f({sigs:['進駐新商辦']}),
   f({sigs:['剛拿到研發補助（補助 800 仟）']}), f({sigs:['縣市補助（鼓勵廠商國內外參展補助計畫 114 年）']}), f({sigs:['縣市補助（115年度僱用獎助計畫 115 年）']}), f({code:'471111',sigs:['剛做進出口']}) ].join(','); });
 chk(t==='build,無,trade,無,ai,無,無,build,trade,local,無,gov,gov,無,無', `怎麼算相關：${t}`);
 await pg.click('#tabs .tab[data-tab="news"]');
 await pg.waitForSelector('#paneNews .news-rel-btn',{timeout:30000}); await pg.waitForTimeout(600);
 const row=(k)=>pg.locator(`.news-topic[data-key="${k}"] .news-rel`);
 chk(await row('rate').count()===0, '對不準的主題（利率與銀行）不列相關公司');
 const bt=(await row('build').textContent()).replace(/\s+/g,'');
 chk(/主力名單2家/.test(bt) && /名單池2家/.test(bt), `營造與公共工程：主力 2 家（禁止推廣的不算）、名單池 2 家：${bt}`);
 chk(await row('ai').locator('.is-main').count()===0 && /名單池1家/.test((await row('ai').textContent()).replace(/\s+/g,'')), 'AI：主力 0 家不放按鈕、名單池 1 家（發電機械不算）');
 chk(await row('gov').count()===0, '兩邊都是 0 的主題整行拿掉');
 // 點主力名單
 await row('build').locator('.is-main').click(); await pg.waitForTimeout(500);
 chk(await pg.locator('.tab[data-tab="all"]').evaluate(e=>e.classList.contains('is-active')) && await pg.locator('#paneList').isVisible(), '點了到主力名單');
 let names=await pg.$$eval('#cards .card-name',a=>a.map(x=>x.textContent.trim()));
 chk(names.length===2 && names.every(n=>/水電|裝潢/.test(n)) && !names.some(n=>/卯/.test(n)), `只列相關的 2 家：${names.join('、')}`);
 chk(await pg.locator('#newsBar').isVisible() && /營造與公共工程.*2 家/.test(await pg.locator('#newsBar').textContent()) && /新聞相關/.test(await pg.locator('#listSummary').textContent()), '上面寫現在只列哪個主題、怎麼算的');
 await pg.click('#newsBar .news-bar-off'); await pg.waitForTimeout(300);
 chk(await pg.locator('#newsBar').isHidden() && (await pg.locator('#cards .card').count())===3, '按 ✕ 看回全部');
 // 再點一次，換分頁就清掉
 await pg.click('#tabs .tab[data-tab="news"]'); await pg.waitForSelector('#paneNews .news-rel-btn'); await row('build').locator('.is-main').click(); await pg.waitForTimeout(300);
 await pg.click('#newsBar .news-bar-back'); await pg.waitForTimeout(300);
 chk(await pg.locator('.tab[data-tab="news"]').evaluate(e=>e.classList.contains('is-active')), '「回新聞」回到新聞分頁');
 await pg.click('#tabs .tab[data-tab="all"]'); await pg.waitForTimeout(300);
 chk(await pg.locator('#newsBar').isHidden() && (await pg.locator('#cards .card').count())===3, '自己切回主力名單：不留著看不到的篩選');
 // 點名單池
 await pg.click('#tabs .tab[data-tab="news"]'); await pg.waitForSelector('#paneNews .news-rel-btn'); await row('build').locator('.is-pool').click(); await pg.waitForTimeout(600);
 chk(await pg.locator('#paneMix').isVisible() && await pg.locator('.subtab[data-tab="mix"]').evaluate(e=>e.classList.contains('is-active')), '點了到名單池');
 names=await pg.$$eval('#mix-cards .card-name',a=>a.map(x=>x.textContent.trim()));
 chk(names.length===2 && names.some(n=>/甲裝潢/.test(n)) && names.some(n=>/戊水電/.test(n)), `名單池只列相關的 2 家：${names.join('、')}`);
 chk(await pg.locator('#mix-news').isVisible() && /營造與公共工程.*2 家/.test(await pg.locator('#mix-news').textContent()), '名單池上面一樣寫清楚');
 // 名單池的「條件」照他勾的：勾我的分公司（新莊）剩 1 家，回新聞數字也跟著是 1
 await pg.evaluate(()=>{ document.querySelector('#mix-filters').open=true; }); await pg.locator('#mix-fCond .chip',{hasText:'我的分公司'}).click(); await pg.waitForTimeout(300);
 chk((await pg.locator('#mix-cards .card').count())===1, '再勾「我的分公司」剩 1 家');
 await pg.click('#mix-news .news-bar-back'); await pg.waitForSelector('#paneNews .news-rel-btn'); await pg.waitForTimeout(400);
 chk(/名單池1家/.test((await row('build').textContent()).replace(/\s+/g,'')), '新聞上的家數跟點進去看到的一樣');
 await pg.click('#tabs .tab[data-tab="sources"]'); await pg.waitForTimeout(400);
 chk(await pg.locator('#mix-news').isHidden() && (await pg.locator('#mix-cards .card').count())===4, '自己切到名單池：新聞的篩選清掉了（剩他勾的我的分公司 4 家）');
 // 手機不撐破
 await pg.setViewportSize({width:390,height:800}); await pg.click('#tabs .tab[data-tab="news"]'); await pg.waitForSelector('#paneNews .news-rel-btn'); await pg.waitForTimeout(300);
 chk(await pg.evaluate(()=>document.documentElement.scrollWidth<=392), '手機寬度不撐破（新聞）');
 await row('build').locator('.is-main').click(); await pg.waitForTimeout(300);
 chk(await pg.evaluate(()=>document.documentElement.scrollWidth<=392), '手機寬度不撐破（主力名單那一條）');
 chk(!errs.length, `沒有 JS 錯誤：${errs.join('；')}`);
 await br.close(); srv.close();
 console.log(bad?`有 ${bad} 項沒過`:'全部通過'); process.exit(bad?1:0);
})();

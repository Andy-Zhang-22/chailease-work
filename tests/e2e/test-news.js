// 新聞分頁（版本 647）：分頁列名單池後面多一個「新聞」；主題可以收起來（記在這台）；名單上的公司上新聞列最上面、點了開詳細頁；載不到有說明。全部假資料
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9991);
const NOW=Date.now(), H=3600000;
const NEWS={ generatedAt:new Date(NOW-2*H).toISOString(), topics:[
  { key:'rate', name:'利率與銀行', hint:'主題那句。', items:[{ title:'假新聞：銀行放款收緊', src:'假日報', url:'https://example.com/1', at:NOW-3*H, hint:'銀行在收緊：問老闆。' }] },
  { key:'build', name:'營造與公共工程', items:[{ title:'假新聞：公共工程預算增加', src:'假時報', url:'https://example.com/2', at:NOW-5*H, hint:'得標廠商要墊料。' }, { title:'第二則', src:'假時報', url:'javascript:alert(1)', at:NOW-6*H, hint:'' }] },
  { key:'ai', name:'AI 與電子供應鏈', items:[] } ],
  pool:[{ title:'甲乙丙精密擴廠 明年新廠動工', src:'假社', url:'https://example.com/3', at:NOW-H }] };
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'1,500',phoneRaw:'',phones:[],owner:'',keyman:'',industry:'',address:'新北市新莊區假路1號',city:'新北市',district:'新莊區',territory:'',page:1});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext();
 let serve=true;
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/leads/news/index.json*',r=>serve?r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(NEWS)}):r.fulfill({status:404,body:''}));
 const pg=await ctx.newPage({viewport:{width:1300,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9991/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ localStorage.setItem('registry-auto','0'); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); await window.Store.saveRecords(r); }, [mk('1','甲乙丙精密股份有限公司'), mk('2','甲乙有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 const tabs=await pg.$$eval('#tabs .tab',a=>a.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 chk(tabs[2]==='名單池' && tabs[3]==='新聞', `新聞排在名單池後面：${tabs.join('｜')}`);
 await pg.click('#tabs .tab[data-tab="news"]');
 await pg.waitForSelector('#paneNews .news-topic');
 chk(await pg.locator('#paneNews').isVisible() && await pg.locator('#paneList').isHidden(), '切到新聞：只顯示新聞');
 chk(await pg.locator('.tab[data-tab="news"]').evaluate(e=>e.classList.contains('is-active')), '新聞分頁亮著');
 const names=await pg.$$eval('#paneNews .news-topic-name',a=>a.map(x=>x.textContent));
 chk(names.join('｜')==='利率與銀行｜營造與公共工程', `沒新聞的主題不列：${names.join('｜')}`);
 chk(await pg.locator('#paneNews a.news-title[href="https://example.com/1"][target="_blank"]').count()===1, '標題連到原文、開新分頁');
 chk(await pg.locator('#paneNews a.news-title[href^="javascript"]').count()===0, '不是 https 的連結不做成連結');
 chk(/銀行在收緊/.test(await pg.locator('#paneNews .news-topic').first().textContent()) && (await pg.locator('#paneNews .news-topic-hint').count())===1, '每則帶一句可以怎麼用、主題那句寫一次');
 // 先列 3 則，其他按「再看」
 await pg.evaluate((n)=>{ window.News._set(n); }, { ...NEWS, topics:[{ key:'trade', name:'進出口與匯率', items:[1,2,3,4,5].map(i=>({ title:`假出口新聞${i}號`, src:'假', url:`https://example.com/t${i}`, at:NOW-i*H })) }, ...NEWS.topics] });
 await pg.click('#tabs .tab[data-tab="all"]'); await pg.click('#tabs .tab[data-tab="news"]'); await pg.waitForTimeout(200);
 const vis=()=>pg.locator('.news-topic[data-key="trade"] .news-item:visible').count();
 chk(await vis()===3 && /再看 2 則/.test(await pg.locator('.news-topic[data-key="trade"] .news-more').textContent()), '先列 3 則');
 await pg.click('.news-topic[data-key="trade"] .news-more'); chk(await vis()===5 && await pg.locator('.news-topic[data-key="trade"] .news-more').count()===0, '按了全部列出來');
 const mine=await pg.$$eval('#paneNews .news-mine .news-co',a=>a.map(x=>x.textContent));
 chk(mine.length===1 && mine[0]==='甲乙丙精密股份有限公司', `名單上的公司上新聞（太短的名字不比）：${mine.join('、')}`);
 await pg.click('#paneNews .news-mine .news-co'); await pg.waitForTimeout(500);
 chk(await pg.locator('#drawer').isVisible(), '點公司名開詳細頁');
 await pg.keyboard.press('Escape'); await pg.evaluate(()=>{ const c=document.querySelector('#drawer .drawer-close'); if(c && document.querySelector('#drawer').offsetParent) c.click(); }); await pg.waitForTimeout(300);
 await pg.click('#paneNews .news-topic[data-key="rate"] > summary'); await pg.waitForTimeout(200);
 chk(JSON.parse(await pg.evaluate(()=>localStorage.getItem('news-folded'))||'[]').includes('rate'), '收起來的主題記在這台');
 await pg.click('#tabs .tab[data-tab="all"]'); await pg.click('#tabs .tab[data-tab="news"]'); await pg.waitForTimeout(200);
 chk(!(await pg.locator('#paneNews .news-topic[data-key="rate"]').evaluate(e=>e.open)), '換頁回來還是收著');
 // 手機不撐破版面
 await pg.setViewportSize({width:390,height:800}); await pg.waitForTimeout(200);
 chk(await pg.evaluate(()=>document.documentElement.scrollWidth<=392), '手機寬度不撐破');
 // 載不到
 serve=false; const pg2=await ctx.newPage(); await pg2.goto('http://localhost:9991/index.html?tab=news'); await pg2.waitForTimeout(1500);
 chk(/新聞暫時載不到/.test(await pg2.locator('#paneNews').textContent()), '?tab=news 開得到，載不到有說明');
 chk(!errs.length, `沒有 JS 錯誤：${errs.join('；')}`);
 await br.close(); srv.close();
 console.log(bad?`有 ${bad} 項沒過`:'全部通過'); process.exit(bad?1:0);
})();

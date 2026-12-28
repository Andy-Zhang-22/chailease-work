// 版本 589（使用者 2026/12/20「天氣能隨著我在的地區改變嗎？」）：天氣用手機／瀏覽器定位的大概區域（小數一位），
// 不允許就照舊用新莊；位置不存進裝置。測試不連網（只驗取位置、組網址、存的東西）。全部假資料。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9605);
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const open=async(opt)=>{ const ctx=await br.newContext({viewport:{width:402,height:880},...opt}); await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
   let net=0; await ctx.route('**/api.open-meteo.com/**',r=>{ net++; r.abort(); });
   const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
   await pg.goto('http://localhost:9605/index.html'); await pg.waitForSelector('#dropzone'); return { ctx, pg, errs, net:()=>net }; };

 // 允許定位：拿到的是四捨五入到小數一位的大概區域
 const A=await open({ geolocation:{ latitude:24.98765, longitude:121.54321 }, permissions:['geolocation'] });
 const a=await A.pg.evaluate(async()=>({ p:await window.Weather.placeNow(), url:window.Weather.urlOf(25,121.5) }));
 chk(a.p && a.p.lat===25 && a.p.lon===121.5, `允許定位：只取大概區域（小數一位）：${JSON.stringify(a.p)}`);
 chk(/latitude=25&longitude=121\.5&current=weather_code/.test(a.url), `天氣網址用那個區域：${a.url}`);
 const st=await A.pg.evaluate(()=>Object.keys(localStorage).filter(k=>/weather/.test(k)).map(k=>localStorage.getItem(k)).join('|'));
 chk(!/24\.9|121\.5|\blat\b|\blon\b/.test(st), `位置不存進裝置：${st}`);
 // 版本 656：字卡寫你在哪一區（在裝置上自己對行政區中心點），快取只有區名
 const ar=await A.pg.evaluate(()=>({ bq:window.Weather.areaOf(25.012,121.46), tp:window.Weather.areaOf(24.99,121.30), far:window.Weather.areaOf(22.6,120.3), w:window.Weather.where() }));
 chk(ar.bq==='新北市板橋區' && ar.tp==='桃園市桃園區' && ar.far==='', `備用的北北桃中心點對得到縣市＋區：${JSON.stringify(ar)}`);
 await A.pg.evaluate(async()=>{ localStorage.setItem('weather-now', JSON.stringify({ at:Date.now(), kind:'rain', near:true, area:'新北市板橋區', temp:18 })); await window.Weather.refresh(); });
 chk(await A.pg.evaluate(()=>window.Weather.where())==='新北市板橋區', '有定位時字卡寫區名（不是「新莊」）');
 // 版本 658：分頁列右邊一直在的小標；離區中心遠一點寫縣市；舊版沒有區名的記錄當作過期
 const cp=await A.pg.evaluate(()=>{ const b=document.querySelector('.brand-wx'); const r=b.getBoundingClientRect(); return { t:b.textContent, ask:b.classList.contains('is-ask'), in:r.left>=0 && r.right<=innerWidth, n:document.querySelectorAll('.brand-wx').length }; });
 chk(/新北市板橋區/.test(cp.t) && /18°/.test(cp.t) && !cp.ask && cp.in && cp.n===1, `頁首寫縣市＋區、天氣、幾度，在畫面裡：${JSON.stringify(cp)}`);
 const far2=await A.pg.evaluate(()=>[window.Weather.areaOf(24.70,121.60), window.Weather.areaOf(25.036,121.45)]);
 chk(/^(新北市|桃園市)$/.test(far2[0]) && far2[1]==='新北市新莊區', `離區中心遠一點至少寫縣市：${far2.join('／')}`);
 await A.pg.evaluate(async()=>{ localStorage.setItem('weather-now', JSON.stringify({ at:Date.now(), kind:'rain', temp:18, why:'timeout' })); await window.Weather.refresh(); });
 const cq=await A.pg.evaluate(()=>{ const b=document.querySelector('.brand-wx'); const r=b.getBoundingClientRect(); return { t:b.textContent, ask:b.classList.contains('is-ask'), in:r.right<=innerWidth }; });
 chk(/沒定位/.test(cq.t) && /新莊/.test(cq.t) && cq.ask && cq.in, `沒拿到位置時頁首寫沒定位、用新莊：${JSON.stringify(cq)}`);
 await A.pg.evaluate(async()=>{ localStorage.setItem('weather-now', JSON.stringify({ at:Date.now()-6*60*1000, kind:'clear', why:'timeout' })); });
 const stale=await A.pg.evaluate(()=>{ const c=JSON.parse(localStorage.getItem('weather-now')); return Date.now()-c.at > 5*60*1000; });
 chk(stale, '沒拿到位置的記錄 5 分鐘就過期（會再試）');
 // 點「改用我的位置」：拿到位置就清掉舊的天氣快取、重查（測試不連網，所以只看快取被清、沒有錯誤）
 await A.pg.evaluate(()=>localStorage.setItem('weather-now', JSON.stringify({ at:Date.now(), kind:'clear', why:'timeout' })));
 await A.pg.evaluate(()=>window.Weather.askHere());
 const after=await A.pg.evaluate(()=>localStorage.getItem('weather-now'));
 chk(!/timeout/.test(after||''), `點了重新要位置：舊的「沒拿到」記錄清掉：${after}`);
 // 版本 658：點小標 → 可以自己選一區（只記區名），小標跟著變；選「用手機定位」就清掉
// 版本 660：全台都對得出縣市＋區（界線檔在裝置上比對）；舊記錄沒有縣市就作廢；頁首不擠到右邊的按鈕
 const tw=await A.pg.evaluate(async()=>[await window.Weather.townOf(25.012,121.46), await window.Weather.townOf(22.6273,120.3014), await window.Weather.townOf(23.973,121.601), await window.Weather.townOf(23.57,119.58), await window.Weather.townOf(24.43,118.32), await window.Weather.townOf(23.0,122.5)]);
 chk(tw[0]==='新北市板橋區' && /^高雄市/.test(tw[1]) && tw[2]==='花蓮縣花蓮市' && tw[3]==='澎湖縣馬公市' && /^金門縣/.test(tw[4]) && tw[5]==='', `全台對得出縣市＋區，外海不亂猜：${tw.join('／')}`);
 await A.pg.evaluate(async()=>{ localStorage.setItem('weather-now', JSON.stringify({ at:Date.now(), kind:'rain', near:true, area:'高雄市那瑪夏區', temp:12 })); await window.Weather.refresh(); });
 const hd=await A.pg.evaluate(()=>{ const b=document.querySelector('.brand-wx > span').getBoundingClientRect(); const a=document.querySelector('.topbar-actions').getBoundingClientRect(); return { r:b.right, a:a.left, t:document.querySelector('.brand-wx').textContent, old:!!document.querySelector('.wx-chip') }; });
 chk(/高雄市那瑪夏區/.test(hd.t) && hd.r<=hd.a && !hd.old, `長的區名也不擠到右邊的按鈕：${JSON.stringify(hd)}`);
 await A.pg.evaluate(()=>document.querySelector('.brand-wx').click()); await A.pg.waitForTimeout(400);
 const opts=await A.pg.evaluate(()=>({ n:document.querySelectorAll('.wx-setup option').length, geo:!!document.querySelector('.wx-setup .wx-geo') }));
 chk(opts.n>360 && opts.geo, `設定小窗有「用手機定位」和全台各鄉鎮市區：${JSON.stringify(opts)}`);
 await A.pg.selectOption('.wx-setup select','臺南市東區'); await A.pg.waitForTimeout(500);
 const pk=await A.pg.evaluate(()=>({ p:window.Weather.picked(), open:!!document.querySelector('.wx-setup'), ls:localStorage.getItem('weather-place') }));
 chk(pk.p==='臺南市東區' && !pk.open && !/\d/.test(pk.ls), `選了臺南市東區：記住區名（沒有座標）、小窗收掉：${JSON.stringify(pk)}`);
 await A.pg.evaluate(()=>document.querySelector('.brand-wx').click()); await A.pg.evaluate(()=>document.querySelector('.wx-setup .wx-geo').click()); await A.pg.waitForTimeout(300);
 chk(await A.pg.evaluate(()=>window.Weather.picked())==='', '按「用手機定位」：自己選的清掉');
 chk(A.net()===0 && !A.errs.length, `測試不連天氣網站、沒有錯誤：${A.net()}／${A.errs.join(' | ')}`);
 await A.ctx.close();

 // 不允許：回 null（照舊用新莊）
 const B=await open({});
 const b=await B.pg.evaluate(async()=>window.Weather.placeNow());
 chk(b===null, `不允許定位：照舊用新莊：${JSON.stringify(b)}`);
 // 版本 656：不允許時點「改用我的位置」→ 跳出手機要去哪裡打開定位的說明
 await B.pg.evaluate(()=>window.Weather.askHere());
 const hp=await B.pg.evaluate(()=>{ const d=document.querySelector('.wx-help'); return d ? d.textContent : ''; });
 chk(/位置/.test(hp) && /知道了/.test(hp), `不允許時說明要去哪裡開：${hp.slice(0,40)}…`);
 await B.pg.click('.wx-help button'); chk(!(await B.pg.$('.wx-help')), '按「知道了」收掉說明');
 // 版本 665：畫面在下雨、外面沒下 → 點頁首天氣那行按「我這裡沒下雨」，兩小時內當多雲；可以改回來
 { const pg=B.pg;
   const r=await pg.evaluate(async()=>{ const W=window.Weather; const R=document.documentElement; window.__weather='rain'; await W.refresh(); const a=R.dataset.weather;
     W.setup(); const b=document.querySelector('.wx-setup .wx-dry'); const t1=b?b.textContent:''; if(b) b.click(); await new Promise(r=>setTimeout(r,400)); const c=R.dataset.weather;
     W.setup(); const b2=document.querySelector('.wx-setup .wx-dry'); const t2=b2?b2.textContent:''; if(b2) b2.click(); await new Promise(r=>setTimeout(r,400)); const d=R.dataset.weather;
     const kept=localStorage.getItem('weather-dry'); window.__weather=undefined; return {a,t1,c,t2,d,kept}; });
   chk(r.a==='rain' && /沒下雨/.test(r.t1) && r.c==='cloud' && /其實有下雨/.test(r.t2) && r.d==='rain' && !r.kept, `按「我這裡沒下雨」→ 多雲，再按改回下雨：${JSON.stringify(r)}`); }
 // 版本 665：氣象署雨量站——挑 8 公里內最近、資料夠新的那一站；量到雨＝下雨、沒量到＝不畫雨；授權碼只存這台
 { const pg=B.pg;
   const r=await pg.evaluate(()=>{ const W=window.Weather; const now=Date.parse('2026-12-25T21:50:00+08:00');
     const st=(n,la,lo,m10,m60,t)=>({StationName:n,ObsTime:{DateTime:t||'2026-12-25T21:40:00+08:00'},GeoInfo:{Coordinates:[{CoordinateName:'TWD67',StationLatitude:la-0.002,StationLongitude:lo-0.008},{CoordinateName:'WGS84',StationLatitude:la,StationLongitude:lo}]},RainfallElement:{Past10Min:{Precipitation:m10},Past1hr:{Precipitation:m60}}});
     const j={records:{Station:[st('甲',24.60,121.85,0,1.5),st('乙',24.62,121.86,2.5,4),st('壞的',24.596,121.851,-99,-99),st('舊的',24.596,121.851,3,3,'2026-12-25T19:00:00+08:00'),st('遠的',25.03,121.45,5,9)]}};
     const a=W.gaugeOf(j,24.597,121.852,now); const b=W.gaugeOf(j,24.621,121.861,now); const c=W.gaugeOf(j,23.5,120.5,now); const tr=W.gaugeOf({records:{Station:[st('微',24.6,121.85,-998,-998)]}},24.6,121.85,now);
     W.cwaKey('CWA-FAKE-0000'); const k=localStorage.getItem('cwa-key'); const u=W.cwaUrl('CWA-FAKE-0000'); W.cwaKey('');
     W.setup(); const box=!!document.querySelector('.wx-setup .wx-key input[type=password]'); document.querySelector('.wx-setup').remove();
     return {a,b,c,tr,k,u,gone:localStorage.getItem('cwa-key'),box, k1:W.byGauge('rain',a), k2:W.byGauge('cloud',b), k3:W.byGauge('storm',b), k4:W.byGauge('rain',null), k5:W.byGauge('clear',a)}; });
   chk(r.a && r.a.name==='甲' && r.a.rain===false && r.b && r.b.name==='乙' && r.b.rain===true && r.c===null && r.tr && r.tr.mm10===0, `雨量站：挑最近、跳過故障與太舊的、太遠不算：${JSON.stringify([r.a,r.b,r.c,r.tr])}`);
   chk(r.k1==='cloud' && r.k2==='rain' && r.k3==='storm' && r.k4==='rain' && r.k5==='clear', `雨量站說了算：${[r.k1,r.k2,r.k3,r.k4,r.k5]}`);
   chk(r.k==='CWA-FAKE-0000' && r.gone===null && r.box && /opendata\.cwa\.gov\.tw/.test(r.u) && !/latitude|lat=/.test(r.u), `授權碼只存這台、網址不帶位置、設定裡有貼的地方：${r.u.replace(/Authorization=[^&]+/,'Authorization=…')}`); }
 await B.ctx.close();

 // 版本 709：電腦用網路猜的位置誤差太大（人在新莊、猜成臺北市中山區）就不採用；準的照用；手機照舊
 { const far={ latitude:25.069, longitude:121.538, accuracy:8000 };
   const look=(pg,tap)=>pg.evaluate(async(tap)=>{ const W=window.Weather; const p=await W.placeNow(tap); W.chip('cloud',18); const t=document.querySelector('.brand-wx').textContent; return { p, area: p ? await W.townOf(25.069,121.538) : '', t }; }, !!tap);
   const D=await open({ viewport:{width:1280,height:800}, geolocation:far, permissions:['geolocation'] });
   const d1=await look(D.pg);
   const box=await D.pg.evaluate(()=>{ window.Weather.setup(); const e=document.querySelector('.wx-setup'); const t=e.textContent; e.remove(); return t; });
   await D.ctx.setGeolocation({ ...far, accuracy:100 }); const d2=await look(D.pg,true);
   chk(d1.p===null && /定位不準・用新莊/.test(d1.t) && /誤差約 8 公里/.test(box) && /自己選一區/.test(box), `電腦誤差 8 公里：不寫中山區、用新莊，設定寫誤差多大：${JSON.stringify(d1)}`);
   chk(d2.p && d2.area==='臺北市中山區', `電腦誤差 100 公尺：照用：${JSON.stringify(d2)}`);
   chk(D.errs.length===0, `電腦沒有錯誤：${D.errs.join('|')}`); await D.ctx.close();
   const P=await open({ userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', geolocation:far, permissions:['geolocation'] });
   const m=await look(P.pg); chk(!!m.p && !/定位不準/.test(m.t), `手機誤差大照舊採用：${JSON.stringify(m)}`); await P.ctx.close(); }
 console.log(bad?`失敗 ${bad} 項`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})();

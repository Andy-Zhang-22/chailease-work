// 約到拜訪寫進 Google 日曆（版本 606）：行事曆「📅 放進手機日曆」→ 接上（多要 calendar.events 權限）→
// 今天以後的拜訪／庶務寫進日曆（抵達時間、地點、出發前提醒）；改期跟著改、取消跟著刪、過去的不動、內容沒變不重寫。假 Google、假公司。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9966);
const TODAY='2026-12-22';
const SHOT=process.env.GCAL_SHOT||'';
const STUB = () => {
  window.__scopes = [];
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => { window.__scopes.push(cfg.scope); setTimeout(() => cfg.callback({ access_token: 'fake-token', expires_in: 3600, scope: cfg.scope }), 0); } }) } } };
  window.__cal = {}; window.__calCalls = [];
  window.__driveFile = null;
  const realFetch = window.fetch;
  window.fetch = async (url, opts = {}) => {
    const u = String(url); const method = opts.method || 'GET';
    if (!u.includes('googleapis.com')) return realFetch(url, opts);
    if (u.includes('/calendar/v3/')) {
      window.__calCalls.push(method);
      const C = window.__cal;
      const m = u.match(/events\/([0-9a-v]+)$/);
      if (method === 'GET') return new Response(JSON.stringify({ items: Object.values(C) }), { status: 200 });
      if (method === 'POST') { const ev = JSON.parse(opts.body); if (C[ev.id]) return new Response('', { status: 409 }); C[ev.id] = ev; return new Response('{}', { status: 200 }); }
      if (method === 'PUT') { C[m[1]] = JSON.parse(opts.body); return new Response('{}', { status: 200 }); }
      if (method === 'DELETE') { delete C[m[1]]; return new Response('', { status: 204 }); }
    }
    // 雲端硬碟：最簡單的一個檔
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?q=')) return new Response(JSON.stringify({ files: window.__driveFile ? [{ id: 'f1', name: 'x', modifiedTime: 't' }] : [] }), { status: 200 });
    if (/drive\/v3\/files\/f1\?alt=media/.test(u)) return new Response(window.__driveFile, { status: 200 });
    if (/drive\/v3\/files\/f1\?fields=modifiedTime/.test(u)) return new Response(JSON.stringify({ modifiedTime: 't' }), { status: 200 });
    if (/upload\/drive\/v3\/files\/f1/.test(u)) { window.__driveFile = opts.body; return new Response('{}', { status: 200 }); }
    if (u.includes('upload/drive/v3/files?uploadType=multipart')) { const parts = String(opts.body).split('\r\n\r\n'); window.__driveFile = parts[2].split('\r\n--')[0]; return new Response(JSON.stringify({ id: 'f1' }), { status: 200 }); }
    return new Response(JSON.stringify({ files: [] }), { status: 200 });
  };
};
const mk=(id,company,address,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-000'+id,phones:[{digits:'022222000'+id,ext:'',note:''}],owner:'王小明',keyman:'',industry:'',address,city:'新北市',district:(address.match(/新北市(..區)/)||[])[1]||'',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01',...extra});
const SEED=[
 mk('1','明天拜訪甲有限公司','新北市板橋區文化路一段1號'),
 mk('2','週五庶務乙有限公司','新北市新莊區中正路300號'),
 mk('3','上週去過丙有限公司','新北市泰山區明志路1號'),
];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(SHOT?{viewport:{width:390,height:844},deviceScaleFactor:2}:{viewport:{width:1300,height:1000}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(STUB);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('https://accounts.google.com/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9966/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach((k)=>localStorage.setItem(k,'0'));
   const now=Date.now();
   await window.Store.addLog({recordId:'1',date:'2026-12-21',text:'老闆說明天下午可以過去',outcome:'contacted',meeting:true,meetingDate:'2026-12-23',meetingDepart:'13:20',meetingArrive:'14:00',createdAt:now-6e7});
   await window.Store.addLog({recordId:'2',date:'2026-12-22',text:'送對保文件',kind:'note',meeting:true,errand:true,meetingDate:'2026-12-25',createdAt:now-5e7});
   await window.Store.addLog({recordId:'3',date:'2026-12-10',text:'約好上週',outcome:'contacted',meeting:true,meetingDate:'2026-12-15',meetingArrive:'10:00',createdAt:now-9e8});
   for (const [id,nextDate] of [['1','2026-12-23'],['2','2026-12-25'],['3','2026-12-15']]) await window.Store.setState({recordId:id,nextDate,outcome:'contacted',updatedAt:now});
 },SEED);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 await pg.click('.tab[data-tab="cal"]'); await pg.waitForTimeout(300);
 const btn=pg.locator('#paneCal .gcal-btn');
 if (SHOT) await pg.screenshot({path:`${SHOT}/0-手機-行事曆多一顆放進手機日曆.png`});
 chk(await btn.count()===1 && /放進手機日曆/.test(await btn.textContent()), `行事曆上有「📅 放進手機日曆」：${await btn.count()}`);
 await btn.click(); await pg.waitForTimeout(200);
 chk(await pg.locator('#syncSetup').isVisible() && await pg.locator('#btnGcalOn').isVisible() && /還沒接上/.test(await pg.textContent('#gcalStatus')), '打開雲端同步設定、日曆那塊寫還沒接上');
 if (SHOT) await pg.screenshot({path:`${SHOT}/1-手機-接上Google日曆.png`});
 // 沒填用戶端 ID：先叫他去設定
 await pg.click('#btnGcalOn'); await pg.waitForTimeout(200);
 chk(/請先填 Google 用戶端 ID/.test(await pg.textContent('#toast').catch(()=>'')) || (await pg.evaluate(()=>!window.GCal.isOn())), '還沒接雲端同步：不開');
 await pg.evaluate(()=>{ window.DriveSync.setClientId('fake.apps.googleusercontent.com'); window.GCal.setOn(false); });
 await pg.click('#btnGcalOn'); await pg.waitForTimeout(800);
 const cal=async()=>pg.evaluate(()=>Object.values(window.__cal).sort((a,b)=>JSON.stringify(a.start).localeCompare(JSON.stringify(b.start))));
 let evs=await cal();
 chk(await pg.evaluate(()=>window.__scopes.some((s)=>/calendar\.events/.test(s)&&/drive\.file/.test(s))), `授權多要日曆權限、同步權限照舊：${await pg.evaluate(()=>window.__scopes.join(' | '))}`);
 chk(evs.length===2, `今天以後的 2 場寫進日曆（上週去過的不寫）：${evs.map(e=>e.summary).join('、')}`);
 const a=evs.find(e=>/甲/.test(e.summary)), b=evs.find(e=>/乙/.test(e.summary));
 chk(a && a.summary==='🚗 拜訪 明天拜訪甲' && a.start.dateTime==='2026-12-23T14:00:00+08:00' && a.end.dateTime==='2026-12-23T15:00:00+08:00', `拜訪：抵達 14:00 開始、談 1 小時：${a&&a.summary} ${a&&a.start.dateTime}`);
 chk(a && a.location==='新北市板橋區文化路一段1號' && /建議 13:20 出發/.test(a.description) && JSON.stringify(a.reminders.overrides.map(r=>r.minutes))==='[55,40]', `地點、建議出發、出發前 15 分＋該出發各提醒：${a&&JSON.stringify(a.reminders)}`);
 chk(a && /找：.*王小明/.test(a.description) && /電話：/.test(a.description), `描述有找誰、電話：${a&&a.description}`);
 chk(b && b.summary==='📋 庶務 週五庶務乙' && b.start.date==='2026-12-25', `庶務沒填時間：整天的事件：${b&&b.summary} ${b&&JSON.stringify(b.start)}`);
 chk(/已接上 ✓/.test(await pg.textContent('#gcalStatus')) && await pg.locator('#btnGcalNow').isVisible() && await pg.locator('#btnGcalOn').isHidden(), `狀態寫已接上：${await pg.textContent('#gcalStatus')}`);
 if (SHOT) await pg.screenshot({path:`${SHOT}/2-手機-已接上.png`});
 // 內容沒變：再對一次不寫
 await pg.evaluate(()=>{ window.__calCalls.length=0; });
 await pg.click('#btnGcalNow'); await pg.waitForTimeout(500);
 chk(JSON.stringify(await pg.evaluate(()=>window.__calCalls))==='["GET"]', `沒變就只讀不寫：${JSON.stringify(await pg.evaluate(()=>window.__calCalls))}`);
 // 改期：甲改到 12/24 10:30
 await pg.evaluate(async()=>{ const now=Date.now(); await window.Store.addLog({recordId:'1',date:'2026-12-22',text:'老闆改到週四早上',outcome:'contacted',meeting:true,meetingDate:'2026-12-24',meetingArrive:'10:30',createdAt:now}); await window.Store.setState({recordId:'1',nextDate:'2026-12-24',outcome:'contacted',updatedAt:now}); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 await pg.click('.tab[data-tab="cal"]'); await pg.click('#paneCal .gcal-btn'); await pg.click('#btnGcalNow'); await pg.waitForTimeout(800);
 evs=await cal();
 const a2=evs.filter(e=>/甲/.test(e.summary));
 chk(a2.length===1 && a2[0].start.dateTime==='2026-12-24T10:30:00+08:00', `改期：舊的 12/23 拿掉、新的 12/24 10:30：${a2.map(e=>e.start.dateTime).join('、')}`);
 // 取消：行事曆把乙拿掉
 await pg.evaluate(async()=>{ const logs=await window.Store.exportAll(); const l=logs.logs.find(x=>x.recordId==='2'&&x.meeting); await window.Store.updateLog(l.logId,{meeting:false,errand:false,meetingDate:''},l.uid); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(500);
 await pg.click('.tab[data-tab="cal"]'); await pg.click('#paneCal .gcal-btn'); await pg.click('#btnGcalNow'); await pg.waitForTimeout(800);
 evs=await cal();
 chk(evs.length===1 && !evs.some(e=>/乙/.test(e.summary)), `取消的從日曆刪掉：${evs.map(e=>e.summary).join('、')}`);
 chk(/📅 手機日曆 ✓/.test(await pg.textContent('#paneCal .gcal-btn')), '接上後行事曆按鈕變小勾');
 // 同步成功後自動對帳
 await pg.evaluate(()=>{ window.__calCalls.length=0; });
 await pg.click('#syncSetup .drawer-close').catch(()=>{});
 await pg.evaluate(()=>document.querySelector('#btnSync').click()); await pg.waitForTimeout(1500);
 chk((await pg.evaluate(()=>window.__calCalls)).includes('GET'), '按同步後自動對一次日曆');
 // 關掉：不再寫
 await pg.click('#paneCal .gcal-btn'); await pg.click('#btnGcalOff'); await pg.waitForTimeout(200);
 chk(await pg.evaluate(()=>!window.GCal.isOn()) && await pg.locator('#btnGcalOn').isVisible(), '這台不寫了：關掉');
 chk(!errs.length, `沒有頁面錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

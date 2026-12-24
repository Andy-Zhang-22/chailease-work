// 手機日曆的開關跟著雲端同步（版本 625；使用者：「手機行事曆沒有跟著我的系統行事曆即時做更新」）：
// 一台接上 → 開關寫進同步設定；另一台同步下來就自己開始寫日曆（不用再按接上）、在那台改時間日曆馬上跟著變；
// 那台拿不到日曆權限 → 不重複要、畫面提醒「這台還沒接上」；自動對帳失敗 → 跳一次提醒。假 Google、假公司。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9974);
const TODAY='2026-12-22';
const STUB = () => {
  window.__scopes = []; window.__denyCal = false; window.__calFail = false;
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => { window.__scopes.push(cfg.scope);
    const scope = window.__denyCal ? cfg.scope.split(' ').filter((s) => !/calendar/.test(s)).join(' ') : cfg.scope;
    setTimeout(() => cfg.callback({ access_token: 'fake-token', expires_in: 3600, scope }), 0); } }) } } };
  window.__cal = {}; window.__calCalls = [];
  window.__driveFile = null;
  const realFetch = window.fetch;
  window.fetch = async (url, opts = {}) => {
    const u = String(url); const method = opts.method || 'GET';
    if (!u.includes('googleapis.com')) return realFetch(url, opts);
    if (u.includes('/calendar/v3/')) {
      window.__calCalls.push(method);
      if (window.__calFail) return new Response('boom', { status: 500 });
      const C = window.__cal;
      const m = u.match(/events\/([0-9a-v]+)$/);
      if (method === 'GET') return new Response(JSON.stringify({ items: Object.values(C) }), { status: 200 });
      if (method === 'POST') { const ev = JSON.parse(opts.body); if (C[ev.id]) return new Response('', { status: 409 }); C[ev.id] = ev; return new Response('{}', { status: 200 }); }
      if (method === 'PUT') { C[m[1]] = JSON.parse(opts.body); return new Response('{}', { status: 200 }); }
      if (method === 'DELETE') { delete C[m[1]]; return new Response('', { status: 204 }); }
    }
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?q=')) return new Response(JSON.stringify({ files: window.__driveFile ? [{ id: 'f1', name: 'x', modifiedTime: 't' }] : [] }), { status: 200 });
    if (/drive\/v3\/files\/f1\?alt=media/.test(u)) return new Response(window.__driveFile, { status: 200 });
    if (/drive\/v3\/files\/f1\?fields=modifiedTime/.test(u)) return new Response(JSON.stringify({ modifiedTime: 't' }), { status: 200 });
    if (/upload\/drive\/v3\/files\/f1/.test(u)) { window.__driveFile = opts.body; return new Response('{}', { status: 200 }); }
    if (u.includes('upload/drive/v3/files?uploadType=multipart')) { const parts = String(opts.body).split('\r\n\r\n'); window.__driveFile = parts[2].split('\r\n--')[0]; return new Response(JSON.stringify({ id: 'f1' }), { status: 200 }); }
    return new Response(JSON.stringify({ files: [] }), { status: 200 });
  };
};
const mk=(id,company,address,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-000'+id,phones:[{digits:'022222000'+id,ext:'',note:''}],owner:'王小明',keyman:'',industry:'',address,city:'新北市',district:(address.match(/新北市(..區)/)||[])[1]||'',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01',...extra});
const SEED=[ mk('1','明天拜訪甲有限公司','新北市板橋區文化路一段1號') ];
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const open=async()=>{
  const ctx=await br.newContext({viewport:{width:1300,height:1000}});
  await ctx.addInitScript(`{ const real=Date; window.__now=new real('${TODAY}T09:00:00').getTime();
    class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
  await ctx.addInitScript(STUB);
  await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
  await ctx.route('https://accounts.google.com/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
  const pg=await ctx.newPage(); pg.errs=[]; pg.on('pageerror',e=>pg.errs.push(e.message)); pg.on('dialog',d=>d.accept());
  await pg.goto('http://localhost:9974/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
  await pg.evaluate(()=>{ ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach((k)=>localStorage.setItem(k,'0')); window.DriveSync.setClientId('fake.apps.googleusercontent.com'); });
  return pg;
 };
 const sync=async(pg)=>{ await pg.evaluate(()=>document.querySelector('#btnSync').click()); await pg.waitForTimeout(1800); };
 const cal=(pg)=>pg.evaluate(()=>Object.values(window.__cal));

 // ---- 手機：接上、約一場 ----
 const phone=await open();
 await phone.evaluate(async(r)=>{ await window.Store.saveRecords(r); const now=Date.now();
   await window.Store.addLog({recordId:'1',date:'2026-12-21',text:'老闆說明天下午可以過去',outcome:'contacted',meeting:true,meetingDate:'2026-12-23',meetingDepart:'13:20',meetingArrive:'14:00',createdAt:now-6e7});
   await window.Store.setState({recordId:'1',nextDate:'2026-12-23',outcome:'contacted',updatedAt:now}); },SEED);
 await phone.reload(); await phone.waitForSelector('#btnImport'); await phone.waitForTimeout(500);
 await phone.click('.tab[data-tab="cal"]'); await phone.click('#paneCal .gcal-btn'); await phone.click('#btnGcalOn'); await phone.waitForTimeout(900);
 let evs=await cal(phone);
 chk(evs.length===1 && evs[0].start.dateTime==='2026-12-23T14:00:00+08:00', `手機接上：寫進日曆 ${evs.map(e=>e.start.dateTime).join('、')}`);
 chk(await phone.evaluate(async()=>{ const s=(await window.Store.getMeta('settings'))||{}; return !!(s['gcal-on']&&s['gcal-on'].v==='1'); }), '開關登記到同步設定（gcal-on）');
 chk(/手機、電腦都會寫/.test(await phone.textContent('#gcalStatus')), `狀態寫手機電腦都會寫：${await phone.textContent('#gcalStatus')}`);
 await phone.click('#syncSetup .drawer-close').catch(()=>{});
 await sync(phone);
 const drive=await phone.evaluate(()=>window.__driveFile);
 const calNow=await phone.evaluate(()=>window.__cal);
 chk(/"gcal-on"/.test(drive||''), '同步檔裡有日曆開關');

 // ---- 以前就接上的那台（開關只在這台）：下次對帳把開關補登記 ----
 const old=await open();
 await old.evaluate(()=>{ localStorage.setItem('gcal-on','1'); });
 await sync(old);
 chk(await old.evaluate(async()=>{ const s=(await window.Store.getMeta('settings'))||{}; return !!(s['gcal-on']&&s['gcal-on'].v==='1'); }), '以前接上的那台：對完帳自動把開關補登記到同步設定');
 await old.context().close();

 // ---- 電腦：沒按過接上，同步下來就自己寫日曆 ----
 const pc=await open();
 await pc.evaluate(([d,c])=>{ window.__driveFile=d; window.__cal=c; },[drive,calNow]);
 chk(await pc.evaluate(()=>!window.GCal.isOn()), '電腦一開始沒接上');
 await sync(pc);
 chk(await pc.evaluate(()=>window.GCal.isOn()), '電腦同步下來：開關自己開了');
 chk(await pc.evaluate(()=>window.__scopes.some((s)=>/calendar\.events/.test(s))), '電腦自己多要日曆權限（不用按接上）');
 chk((await pc.evaluate(()=>window.__calCalls)).includes('GET'), '電腦同步完自己對一次日曆');
 evs=await cal(pc);
 chk(evs.length===1, `同一場不會多寫一筆（編號跨裝置一樣）：${evs.length}`);
 // 在電腦改抵達時間 → 同步 → 日曆跟著變
 await pc.evaluate(async()=>{ const d=await window.Store.exportAll(); const l=d.logs.find(x=>x.meeting); await window.Store.updateLog(l.logId,{meetingArrive:'16:30',meetingDepart:'15:50'},l.uid); await window.reloadRecords(); });
 await sync(pc);
 evs=await cal(pc);
 chk(evs.length===1 && evs[0].start.dateTime==='2026-12-23T16:30:00+08:00', `在電腦改時間，日曆跟著變：${evs.map(e=>e.start.dateTime).join('、')}`);
 await pc.click('.tab[data-tab="cal"]'); await pc.waitForTimeout(300);
 chk(/📅 手機日曆 ✓/.test(await pc.textContent('#paneCal .gcal-btn')), `電腦行事曆按鈕是小勾：${await pc.textContent('#paneCal .gcal-btn')}`);
 // 自動對帳失敗：跳一次提醒、按鈕變 ⚠
 await pc.evaluate(()=>{ window.__calFail=true; const t=document.querySelector('#toast'); if(t) t.textContent=''; });
 await sync(pc);
 chk(/手機日曆沒寫進去/.test(await pc.textContent('#toast').catch(()=>'')), `自動寫失敗會提醒：${await pc.textContent('#toast').catch(()=>'')}`);
 chk(/⚠ 沒寫進去/.test(await pc.textContent('#paneCal .gcal-btn')), `按鈕變 ⚠：${await pc.textContent('#paneCal .gcal-btn')}`);
 await pc.evaluate(()=>{ window.__calFail=false; });
 await sync(pc);
 chk(/📅 手機日曆 ✓/.test(await pc.textContent('#paneCal .gcal-btn')), '恢復後按鈕變回小勾');
 // 這台不寫了：只關這台，同步設定不動
 await pc.click('#paneCal .gcal-btn'); await pc.click('#btnGcalOff'); await pc.waitForTimeout(200);
 chk(await pc.evaluate(async()=>{ const s=(await window.Store.getMeta('settings'))||{}; return !window.GCal.isOn() && s['gcal-on'].v==='1'; }), '「這台不寫了」只關這台，別台照寫');
 await pc.click('#syncSetup .drawer-close').catch(()=>{});
 await sync(pc);
 chk(await pc.evaluate(()=>!window.GCal.isOn()), '同步後這台還是關的（不會被同步設定打開）');
 chk(!pc.errs.length, `電腦沒有頁面錯誤：${pc.errs.join(' | ')}`);

 // ---- 第三台：拿不到日曆權限 → 不重複要、提醒這台還沒接上 ----
 const pc2=await open();
 await pc2.evaluate((d)=>{ window.__driveFile=d; window.__denyCal=true; },drive);
 await sync(pc2);
 chk(await pc2.evaluate(()=>!window.GCal.isOn() && window.GCal.notHere()==='2'), '拿不到日曆權限：這台先停、記成還沒接上');
 chk(/這台還沒接上 Google 日曆/.test(await pc2.textContent('#toast').catch(()=>'')), `跳提醒：${await pc2.textContent('#toast').catch(()=>'')}`);
 const n=await pc2.evaluate(()=>window.__scopes.filter((s)=>/calendar/.test(s)).length);
 await sync(pc2); await sync(pc2);
 chk(await pc2.evaluate(()=>window.__scopes.filter((s)=>/calendar/.test(s)).length)===n, '之後同步不會一直重要日曆權限');
 await pc2.click('.tab[data-tab="cal"]'); await pc2.waitForTimeout(300);
 chk(/這台還沒接上/.test(await pc2.textContent('#paneCal .gcal-btn')), `行事曆按鈕寫這台還沒接上：${await pc2.textContent('#paneCal .gcal-btn')}`);
 // 在這台按接上（這次有勾）→ 開始寫
 await pc2.evaluate(()=>{ window.__denyCal=false; });
 await pc2.click('#paneCal .gcal-btn'); await pc2.click('#btnGcalOn'); await pc2.waitForTimeout(900);
 chk(await pc2.evaluate(()=>window.GCal.isOn()) && (await cal(pc2)).length===1, '在這台按接上後就會寫');
 chk(!pc2.errs.length && !phone.errs.length, `沒有頁面錯誤：${[...pc2.errs,...phone.errs].join(' | ')}`);
 console.log(bad?`有 ${bad} 項失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

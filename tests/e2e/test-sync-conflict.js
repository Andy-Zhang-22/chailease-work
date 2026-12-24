// 上傳前先確認雲端檔沒被別人改過（版本 474）：
// 手機、電腦、後台都寫同一個同步檔。這台下載、合併完、還沒上傳的時候，別台剛好上傳了一份，
// 以前這台會直接把它蓋掉；現在上傳前比對修改時間，變了就重新下載、再合併一次才上傳，兩邊的資料都留著。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9700);
const STUB = () => {
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'fake-token', expires_in: 3600 }), 0) }) } } };
  if (location.protocol !== 'http:') return;
  // files: id → { name, body, createdTime, mtime }；每次寫入修改時間 +1 秒
  let saved = null; try { saved = JSON.parse(localStorage.getItem('__drive') || 'null'); } catch (e) { saved = null; }
  window.__drive = { files: (saved && saved.files) || {}, seq: (saved && saved.seq) || 0, tick: (saved && saved.tick) || 0, uploads: 0, metaCalls: 0 };
  const persist = () => localStorage.setItem('__drive', JSON.stringify({ files: window.__drive.files, seq: window.__drive.seq, tick: window.__drive.tick }));
  setInterval(persist, 50); window.addEventListener('beforeunload', persist);
  const stamp = () => new Date(Date.UTC(2026, 9, 1) + (++window.__drive.tick) * 1000).toISOString();
  window.__stamp = stamp;
  const realFetch = window.fetch;
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (!u.includes('googleapis.com')) return realFetch(url, opts);
    const D = window.__drive; const method = opts.method || 'GET';
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?q=')) {
      const q = decodeURIComponent(u.split('q=')[1].split('&')[0]);
      let m = q.match(/name='([^']+)'/); const exact = m && m[1];
      m = q.match(/name contains '([^']+)'/); const part = m && m[1];
      const files = Object.entries(D.files).filter(([, f]) => (exact ? f.name === exact : part ? f.name.includes(part) : true))
        .map(([id, f]) => ({ id, name: f.name, createdTime: f.createdTime, modifiedTime: f.mtime, size: String(f.body.length) }));
      return new Response(JSON.stringify({ files }), { status: 200 });
    }
    let m = u.match(/drive\/v3\/files\/([^?]+)\?alt=media/);
    if (m) return new Response(D.files[m[1]].body, { status: 200 });
    m = u.match(/drive\/v3\/files\/([^?]+)\?fields=modifiedTime$/);
    if (m) {
      D.metaCalls += 1;
      if (window.__metaDown) return new Response('down', { status: 500 });
      // 別台裝置剛好在「下載之後、上傳之前」寫了一份
      if (window.__otherWriter) { const w = window.__otherWriter; window.__otherWriter = null; w(D.files[m[1]]); }
      return new Response(JSON.stringify({ modifiedTime: D.files[m[1]].mtime }), { status: 200 });
    }
    m = u.match(/upload\/drive\/v3\/files\/([^?]+)\?uploadType=media/);
    if (m) { D.uploads += 1; D.files[m[1]].body = opts.body; D.files[m[1]].mtime = stamp(); return new Response('{}', { status: 200 }); }
    if (u.includes('upload/drive/v3/files?uploadType=multipart')) {
      const parts = String(opts.body).split('\r\n\r\n');
      const meta = JSON.parse(parts[1].split('\r\n--')[0]);
      const id = `f${++D.seq}`;
      const at = stamp();
      D.files[id] = { name: meta.name, body: parts[2].split('\r\n--')[0], createdTime: at, mtime: at };
      return new Response(JSON.stringify({ id }), { status: 200 });
    }
    m = u.match(/drive\/v3\/files\/([^?]+)$/);
    if (m && method === 'DELETE') { delete D.files[m[1]]; return new Response('', { status: 204 }); }
    return new Response('unexpected ' + u, { status: 500 });
  };
};
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'',grade:'',founded:'2015',capital:'3,000',phoneRaw:'02-2222-3333',phones:[],owner:'',keyman:'',industry:'',address:'新北市新莊區中正路9號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'new',nextDate:'',lastDate:'',addedDate:'2026-09-01',importedAt:1});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(); await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('https://accounts.google.com/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
 await ctx.addInitScript(STUB);
 const pg=await ctx.newPage({viewport:{width:1100,height:1000}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9700/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('registry-auto','0'); window.DriveSync.setClientId('fake.apps.googleusercontent.com'); },[mk('r1','甲一有限公司'),mk('r2','乙二有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 await pg.evaluate(()=>window.DriveSync.sync({interactive:true}));   // 先建好雲端檔

 // 1. 這台記一通電話；同步到一半，別台（另一台裝置或後台）在雲端檔加了丙三、記了一通電話
 const res=await pg.evaluate(async(r3)=>{
   await window.Store.addLog({recordId:'r2',date:'2026-10-05',text:'這台記的',outcome:'contacted'});
   window.__otherWriter=(f)=>{
     const d=JSON.parse(f.body);
     d.records.push(r3);
     d.logs.push({logId:9001,recordId:'r1',date:'2026-10-05',text:'別台記的',outcome:'contacted',createdAt:Date.now(),updatedAt:Date.now()});
     f.body=JSON.stringify(d); f.mtime=window.__stamp();
   };
   const out=await window.DriveSync.sync({interactive:true});
   const f=Object.values(window.__drive.files).find((x)=>x.name==='電話推廣名單-同步資料.json');
   const cloud=JSON.parse(f.body);
   return {
     rebased: out.rebased,
     cloudRecs: cloud.records.map((x)=>x.id).sort(), cloudLogs: cloud.logs.map((l)=>l.text).sort(),
     localRecs: (await window.Store.allRecords()).map((x)=>x.id).sort(), localLogs: (await window.Store.allLogs()).map((l)=>l.text).sort(),
   };
 },mk('r3','丙三有限公司'));
 chk(res.rebased===1, `發現雲端檔被改過，重新合併一次：${res.rebased}`);
 chk(JSON.stringify(res.cloudRecs)==='["r1","r2","r3"]', `雲端沒有把別台加的丙三蓋掉：${JSON.stringify(res.cloudRecs)}`);
 chk(res.cloudLogs.includes('別台記的') && res.cloudLogs.includes('這台記的'), `兩台記的通話雲端都有：${JSON.stringify(res.cloudLogs)}`);
 chk(JSON.stringify(res.localRecs)==='["r1","r2","r3"]' && res.localLogs.includes('別台記的'), `本機也拿到別台的：${JSON.stringify(res.localRecs)} ${JSON.stringify(res.localLogs)}`);

 // 2. 雲端沒變：不重新合併；這台有新東西才上傳一次（版本 611：什麼都沒改就不上傳，才不會蓋到別台剛寫的）
 const quiet=await pg.evaluate(async()=>{ const u0=window.__drive.uploads; const idle=await window.DriveSync.sync({interactive:true}); const u1=window.__drive.uploads-u0;
   await window.Store.addLog({recordId:'r1',date:'2026-10-06',text:'這台又記一通',outcome:'contacted'});
   const out=await window.DriveSync.sync({interactive:true}); return { idleUploads:u1, idleRebased: idle.rebased, rebased: out.rebased, uploads: window.__drive.uploads-u0-u1 }; });
 chk(quiet.idleRebased===0 && quiet.idleUploads===0, `雲端沒變、這台也沒改：不重來、不上傳：${JSON.stringify(quiet)}`);
 chk(quiet.rebased===0 && quiet.uploads===1, `雲端沒變、這台有新紀錄：上傳一次、不重來：${JSON.stringify(quiet)}`);

 // 3. 查不到修改時間（網路不穩、權限）：版本 611 起這次同步算失敗、不盲傳（以前照樣上傳，剛好別台或後台寫過就被蓋掉）；本機的留著，查得到之後再同步就上去
 const down=await pg.evaluate(async()=>{
   window.__metaDown=true; const u0=window.__drive.uploads;
   await window.Store.addLog({recordId:'r3',date:'2026-10-06',text:'查不到時間也要上去',outcome:'contacted'});
   let err=''; try { await window.DriveSync.sync({interactive:true}); } catch(e){ err=e.message; }
   window.__metaDown=false;
   const blind=window.__drive.uploads-u0; const local=(await window.Store.allLogs()).some((l)=>l.text==='查不到時間也要上去');
   const out=await window.DriveSync.sync({interactive:true});
   const f=Object.values(window.__drive.files).find((x)=>x.name==='電話推廣名單-同步資料.json');
   return { err, blind, local, ok: !!out, rebased: out.rebased, has: JSON.parse(f.body).logs.some((l)=>l.text==='查不到時間也要上去') };
 });
 chk(/沒辦法確認雲端檔/.test(down.err) && down.blind===0 && down.local, `查不到修改時間：這次同步算失敗、不盲傳，本機的還在：${JSON.stringify(down)}`);
 chk(down.ok && down.has, `查得到之後再同步就上去了：${JSON.stringify(down)}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})();

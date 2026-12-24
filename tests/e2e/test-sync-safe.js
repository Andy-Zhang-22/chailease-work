// 版本 618（全系統查錯）：同步不會洗掉剛存的東西、沒變不上傳、查不到雲端修改時間不盲傳、同時寫的設定不互蓋
// 1. 同步「合併算完、正要寫回本機」那一瞬間存的通話、改的下次聯絡日、刪的一家，不會被清掉，而且這一次就上到雲端
// 2. 什麼都沒改的同步不上傳（才不會把後台剛寫的蓋掉）；有改才上傳
// 3. 上傳前查不到雲端檔的修改時間：這次同步算失敗、不上傳，雲端上別人寫的還在
// 4. 同時寫三個同步設定，三個都留著
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9970);
const STUB = () => {
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'fake-token', expires_in: 3600 }), 0) }) } } };
  if (location.protocol !== 'http:') return;
  // 假的雲端硬碟：只有一個同步檔，記修改次數（當修改時間）與上傳次數
  const D = window.__drive = { file: null, mtime: 0, uploads: 0, metaFail: false, backups: 0 };
  const iso = (n) => new Date(Date.UTC(2026, 11, 1) + n * 1000).toISOString();
  D.write = (obj) => { D.file = JSON.stringify(obj); D.mtime += 1; };
  const realFetch = window.fetch;
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (!u.includes('googleapis.com')) return realFetch(url, opts);
    const method = opts.method || 'GET';
    const R = (o, status = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status });
    if (u.includes('/drive/v3/files?q=')) {
      const q = decodeURIComponent(u.split('q=')[1].split('&')[0]);
      if (/備份|摘要/.test(q)) return R({ files: [{ id: 'b1', name: '電話推廣名單-備份-x.json', createdTime: new Date().toISOString() }] });   // 這週備份過了
      return R({ files: D.file ? [{ id: 'f1', name: '電話推廣名單-同步資料.json', modifiedTime: iso(D.mtime) }] : [] });
    }
    if (/files\/f1\?alt=media/.test(u)) return R(D.file);
    if (/files\/f1\?fields=modifiedTime/.test(u)) { if (D.metaFail) return R('net', 500); return R({ modifiedTime: iso(D.mtime) }); }
    if (u.includes('/upload/drive/v3/files/f1') && method === 'PATCH') { D.file = opts.body; D.mtime += 1; D.uploads += 1; return R({ id: 'f1' }); }
    if (u.includes('upload/drive/v3/files?uploadType=multipart')) {
      const parts = String(opts.body).split('\r\n\r\n');
      const meta = JSON.parse(parts[1].split('\r\n--')[0]);
      if (/備份|摘要/.test(meta.name)) { D.backups += 1; return R({ id: 'b9' }); }
      D.file = parts[2].split('\r\n--')[0]; D.mtime += 1; D.uploads += 1; return R({ id: 'f1' });
    }
    return R('unexpected ' + u, 500);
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
 await pg.goto('http://localhost:9970/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('registry-auto','0'); },[mk('r1','甲一有限公司'),mk('r2','乙二有限公司'),mk('r3','丙三有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 // 這一頁不讓網站自己在背景同步（不設用戶端 ID 給 app 的自動同步用；測試自己呼叫 DriveSync）
 await pg.evaluate(()=>{ window.DriveSync.setClientId('fake.apps.googleusercontent.com'); });
 const first=await pg.evaluate(async()=>{ const o=await window.DriveSync.sync({interactive:true}); return { up:o.uploaded, n:window.__drive.uploads }; });
 chk(first.up===true && first.n===1, `第一次同步建好雲端檔（上傳 ${first.n} 次）`);

 // 2. 什麼都沒改：不上傳
 const idle=await pg.evaluate(async()=>{ const D=window.__drive; const n0=D.uploads; const a=await window.DriveSync.sync({interactive:true}); const b=await window.DriveSync.sync({interactive:true}); return { up:[a.uploaded,b.uploaded], more:D.uploads-n0, changed:[a.changedDuring,b.changedDuring] }; });
 chk(idle.more===0 && idle.up.every((x)=>x===false), `什麼都沒改的兩次同步都沒有上傳（多傳 ${idle.more} 次）`);
 chk(idle.changed.every((x)=>x===false), '也不會回報「同步途中有變動」');

 // 1. 合併算完、正要寫回本機的那一瞬間，存一通電話、改下次聯絡日、刪一家
 const race=await pg.evaluate(async()=>{
   const S=window.Store; const D=window.__drive; const n0=D.uploads;
   await S.setState({ recordId:'r2', nextDate:'2026-12-20', updatedAt:Date.now(), fieldAt:{ nextDate: Date.now() } });
   const orig=S.replaceAll; let hit=0;
   S.replaceAll=async function(dump, reconcile){
     if(!hit){ hit=1;
       await S.addLog({recordId:'r2',date:'2026-12-24',text:'寫回前一瞬間記的',outcome:'contacted'});
       const st=await S.getState('r2'); const now=Date.now();
       await S.setState({ ...st, nextDate:'2027-01-15', updatedAt:now, fieldAt:{ ...(st.fieldAt||{}), nextDate: now } });
       await S.deleteRecord('r1');
     }
     return orig.call(S, dump, reconcile);
   };
   const out=await window.DriveSync.sync({interactive:true});
   S.replaceAll=orig;
   const cloud=JSON.parse(D.file);
   return { hit,
     localLogs:(await S.allLogs()).map((l)=>l.text), localNext:((await S.getState('r2'))||{}).nextDate, localRecs:(await S.allRecords()).map((r)=>r.id).sort(),
     cloudLogs:cloud.logs.map((l)=>l.text), cloudNext:(cloud.states.find((s)=>s.recordId==='r2')||{}).nextDate, cloudRecs:cloud.records.map((r)=>r.id).sort(),
     tomb:!!(cloud.tombstones&&cloud.tombstones.records&&cloud.tombstones.records.r1), more:D.uploads-n0 };
 });
 chk(race.hit===1, '有在「寫回本機前」那個時間點動手（測得到）');
 chk(race.localLogs.includes('寫回前一瞬間記的'), `剛記的通話還在本機：${JSON.stringify(race.localLogs)}`);
 chk(race.localNext==='2027-01-15', `剛改的下次聯絡日沒有變回去：${race.localNext}`);
 chk(JSON.stringify(race.localRecs)==='["r2","r3"]', `剛刪的那家沒有回來：${JSON.stringify(race.localRecs)}`);
 chk(race.cloudLogs.includes('寫回前一瞬間記的') && race.cloudNext==='2027-01-15' && JSON.stringify(race.cloudRecs)==='["r2","r3"]' && race.tomb, `而且這一次就上到雲端：紀錄 ${JSON.stringify(race.cloudLogs)}、日期 ${race.cloudNext}、名單 ${JSON.stringify(race.cloudRecs)}`);
 chk(race.more===1, `有東西要推所以上傳 1 次（${race.more}）`);

 // 3. 別台（後台）剛寫過，而這台查不到修改時間：不上傳，後台寫的還在；之後查得到了就合併進來
 const blind=await pg.evaluate(async()=>{
   const S=window.Store; const D=window.__drive; const n0=D.uploads;
   await S.addLog({recordId:'r3',date:'2026-12-24',text:'這台新記的',outcome:'contacted'});
   // 這台下載完之後，後台寫進一個設定（用 replaceAll 當時間點：那時已經下載完了）
   const orig=S.replaceAll; let hit=0;
   S.replaceAll=async function(dump, reconcile){ if(!hit){ hit=1; const c=JSON.parse(D.file); c.settings={ ...(c.settings||{}), 'found-phones':{ v:'{"by":{"22222222":{"tel":"02-2222-0000"}}}', at:Date.now() } }; D.write(c); D.metaFail=true; } return orig.call(S, dump, reconcile); };
   let err=''; try { await window.DriveSync.sync({interactive:true}); } catch(e){ err=e.message; }
   S.replaceAll=orig;
   const mid={ err, more:D.uploads-n0, kept:!!JSON.parse(D.file).settings['found-phones'], local:(await S.allLogs()).some((l)=>l.text==='這台新記的') };
   D.metaFail=false;
   const out=await window.DriveSync.sync({interactive:true});
   const cloud=JSON.parse(D.file);
   return { ...mid, after:{ phones:!!cloud.settings['found-phones'], log:cloud.logs.some((l)=>l.text==='這台新記的'), localPhones:!!localStorage.getItem('found-phones'), up:out.uploaded } };
 });
 chk(/沒辦法確認雲端檔/.test(blind.err) && blind.more===0, `查不到修改時間：這次同步算失敗、沒有上傳（${blind.err.slice(0,30)}；上傳 ${blind.more} 次）`);
 chk(blind.kept && blind.local, '後台寫的設定還在雲端，這台新記的也還在本機');
 chk(blind.after.phones && blind.after.log && blind.after.localPhones && blind.after.up, '查得到之後再同步：兩邊的東西都在雲端，後台寫的也進到這台');

 // 4. 同時寫三個設定
 const sets=await pg.evaluate(async()=>{ const S=window.Store; await Promise.all([S.setSetting('t-a','1'),S.setSetting('t-b','2'),S.setSetting('t-c','3'),S.addTombstone('records','zz1'),S.addTombstone('records','zz2')]); const m=await S.getMeta('settings'); const t=await S.getTombstones(); return { keys:['t-a','t-b','t-c'].filter((k)=>m[k]&&m[k].v), tomb:['zz1','zz2'].filter((k)=>t.records[k]) }; });
 chk(sets.keys.length===3, `同時寫的三個設定都留著：${sets.keys.join(',')}`);
 chk(sets.tomb.length===2, `同時記的兩張刪除記號都留著：${sets.tomb.join(',')}`);

 chk(errs.length===0, `沒有 JS 錯誤：${errs.join(' | ')}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})();

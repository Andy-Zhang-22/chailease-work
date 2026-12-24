// 版本 631：這台很久沒同步成功，同步鈕上寫「N 小時沒同步」（不跳視窗）；剛失敗一次只變紅；同步成功就恢復
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9975);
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
    if (D.down) return new Response('net', { status: 500 });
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
 await pg.goto('http://localhost:9975/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); localStorage.setItem('daily-feed-auto','0'); localStorage.setItem('auto-rebalance','0'); localStorage.setItem('registry-auto','0'); },[mk('r1','甲一有限公司'),mk('r2','乙二有限公司'),mk('r3','丙三有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(800);
 // 這一頁不讓網站自己在背景同步（不設用戶端 ID 給 app 的自動同步用；測試自己呼叫 DriveSync）
 await pg.evaluate(()=>{ window.DriveSync.setClientId('fake.apps.googleusercontent.com'); });
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(1500);
 const btn=()=>pg.evaluate(()=>{ const b=document.querySelector('#btnSync'); return { hidden:b.hidden, text:b.textContent, err:b.classList.contains('is-error'), stale:b.classList.contains('is-stale'), title:b.title }; });
 const sync=async()=>{ await pg.click('#btnSync'); await pg.waitForTimeout(1500); };
 await sync();
 let b=await btn();
 chk(!b.hidden && b.text==='⟳' && !b.err && !b.stale, `同步成功：同步鈕是平常的樣子（${b.text}）`);

 // 1. 剛同步成功沒多久，失敗一次：只變紅，不寫字（網路抖一下不吵）
 await pg.evaluate(()=>{ window.__drive.down=true; });
 await sync(); b=await btn();
 chk(b.err && !b.stale && b.text==='⟳', `剛同步過、失敗一次：只變紅不寫字（${b.text}）`);

 // 2. 離上次成功 3 小時了還是失敗：同步鈕上寫「3 小時沒同步」，沒有跳視窗
 await pg.evaluate(()=>window.Store.setMeta('lastSyncAt', Date.now()-3*3600e3-60e3));
 await sync(); b=await btn();
 chk(b.err && b.stale && /3 小時沒同步/.test(b.text), `3 小時沒同步成功：同步鈕寫「${b.text}」`);
 chk(/別台看不到/.test(b.title) && /重新同步/.test(b.title), '滑鼠移上去有說明：這段時間記的別台看不到、按一下重新同步');
 const pop=await pg.evaluate(()=>!!document.querySelector('.ask-overlay, dialog[open]'));
 chk(!pop, '沒有跳視窗');
 // 兩天以上用「天」
 await pg.evaluate(()=>window.Store.setMeta('lastSyncAt', Date.now()-3*86400e3-60e3));
 await sync(); b=await btn();
 chk(/3 天沒同步/.test(b.text), `三天沒同步成功：「${b.text}」`);

 // 3. 恢復了：按一下同步成功，字拿掉
 await pg.evaluate(()=>{ window.__drive.down=false; });
 await sync(); b=await btn();
 chk(!b.err && !b.stale && b.text==='⟳', `同步成功後恢復原樣（${b.text}）`);
 chk(!errs.length, `沒有頁面錯誤${errs.length?'：'+errs[0]:''}`);
 await br.close(); srv.close();
 console.log(bad?`\n${bad} 項失敗`:'\n全部通過'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });

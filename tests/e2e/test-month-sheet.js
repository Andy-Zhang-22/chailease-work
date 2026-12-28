// 每月月報存成 Google 試算表（版本 609）：同步成功後自動做上個月的（一次）；選單「📊 月報」做這個月／上個月，
// 同一個月再做是更新同一份；表上有本月合計（撥出、有人接、講到老闆、約到拜訪、拜訪場數、庶務、成交）、每天、拜訪明細。假 Google、假公司。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9969);
const STUB = () => {
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'fake-token', expires_in: 3600, scope: cfg.scope }), 0) }) } } };
  window.__sheets = {}; window.__sheetOps = []; window.__opened = []; window.__seq = 0; window.__sync = null;
  window.open = (u) => { const w = { closed: false, close() { this.closed = true; }, location: { set href(v) { window.__opened.push(v); } } }; return w; };
  const realFetch = window.fetch;
  window.fetch = async (url, opts = {}) => {
    const u = String(url); const method = opts.method || 'GET';
    if (!u.includes('googleapis.com')) return realFetch(url, opts);
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?q=')) {
      const q = decodeURIComponent(u.split('q=')[1].split('&')[0]);
      const name = (q.match(/name='([^']+)'/) || [])[1];
      if (/spreadsheet/.test(q)) { const hit = Object.entries(window.__sheets).find(([, f]) => f.name === name); return new Response(JSON.stringify({ files: hit ? [{ id: hit[0] }] : [] }), { status: 200 }); }
      return new Response(JSON.stringify({ files: window.__sync && name === '電話推廣名單-同步資料.json' ? [{ id: 'sync', name, modifiedTime: 't' }] : [] }), { status: 200 });
    }
    if (/files\/sync\?alt=media/.test(u)) return new Response(window.__sync, { status: 200 });
    if (/files\/sync\?fields=modifiedTime/.test(u)) return new Response('{"modifiedTime":"t"}', { status: 200 });
    if (/upload\/drive\/v3\/files\/sync/.test(u)) { window.__sync = opts.body; return new Response('{}', { status: 200 }); }
    let m = u.match(/upload\/drive\/v3\/files\/(s\d+)\?uploadType=media/);
    if (m) { window.__sheets[m[1]].csv = opts.body; window.__sheetOps.push(['update', window.__sheets[m[1]].name]); return new Response('{}', { status: 200 }); }
    if (u.includes('upload/drive/v3/files?uploadType=multipart')) {
      const parts = String(opts.body).split('\r\n\r\n');
      const meta = JSON.parse(parts[1].split('\r\n--')[0]);
      if (meta.mimeType === 'application/vnd.google-apps.spreadsheet') { const id = `s${++window.__seq}`; window.__sheets[id] = { name: meta.name, csv: parts.slice(2).join('\r\n\r\n').split('\r\n--')[0] }; window.__sheetOps.push(['create', meta.name]); return new Response(JSON.stringify({ id }), { status: 200 }); }
      window.__sync = parts.slice(2).join('\r\n\r\n').split('\r\n--')[0]; return new Response(JSON.stringify({ id: meta.name === '電話推廣名單-同步資料.json' ? 'sync' : 'x' }), { status: 200 });
    }
    return new Response(JSON.stringify({ files: [] }), { status: 200 });
  };
};
const mk=(id,company)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-000'+id,phones:[{digits:'022222000'+id,ext:'',note:''}],owner:'王小明',keyman:'',industry:'',address:'新北市新莊區假路'+id+'號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'',lastDate:'',addedDate:'2026-09-01'});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext({viewport:{width:1300,height:1000}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('2026-12-22T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(STUB);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('https://accounts.google.com/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9969/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach((k)=>localStorage.setItem(k,'0'));
   const now=Date.now(); const A=window.Store.addLog;
   // 11 月：11/3（一）三通（沒接、老闆接約到 11/5 拜訪、備註）；11/5 去過回來記一筆
   await A({recordId:'1',date:'2026-11-03',text:'沒接',who:'none',createdAt:now-9e9});
   await A({recordId:'2',date:'2026-11-03',text:'老闆說可以過去',who:'boss',outcome:'contacted',meeting:true,meetingDate:'2026-11-05',meetingArrive:'14:00',createdAt:now-8.9e9});
   await A({recordId:'1',date:'2026-11-03',text:'查資料',kind:'note',createdAt:now-8.8e9});
   await A({recordId:'2',date:'2026-11-05',text:'去了，老闆要看方案',who:'boss',outcome:'contacted',createdAt:now-8.7e9});
   // 12 月：一通財務接
   await A({recordId:'1',date:'2026-12-21',text:'財務接，再打',who:'fin',outcome:'contacted',createdAt:now-1e6});
   await window.Store.setState({recordId:'2',nextDate:'2027-01-05',outcome:'contacted',dealWon:'2026-11-20',updatedAt:now});
 },[mk('1','月報甲有限公司'),mk('2','月報乙有限公司')]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 // 沒接 Google：選單做月報會叫他先接
 await pg.evaluate(()=>{ document.querySelector('[data-act="month-sheet"]').click(); }); await pg.waitForTimeout(200);
 chk(/要先到/.test(await pg.textContent('#toast').catch(()=>'')), '還沒接 Google：講要先接');
 await pg.evaluate(()=>window.DriveSync.setClientId('fake.apps.googleusercontent.com'));
 // 同步成功 → 自動做上個月（11 月）
 await pg.evaluate(()=>document.querySelector('#btnSync').click()); await pg.waitForTimeout(2000);
 let ops=await pg.evaluate(()=>window.__sheetOps);
 chk(ops.length===1 && ops[0][0]==='create' && ops[0][1]==='電話推廣月報 2026-11', `同步後自動做上個月：${JSON.stringify(ops)}`);
 const nov=(await pg.evaluate(()=>Object.values(window.__sheets)[0].csv)).replace(/^\ufeff/,'');
 if (process.env.SHEET_SHOT) require('fs').writeFileSync(process.env.SHEET_SHOT, nov);
 const lines=nov.split('\n');
 const tot=lines[lines.indexOf('本月合計')+2];
 chk(/^電話推廣月報 2026 年 11 月/.test(lines[0]) && tot==='3,2,2,1,1,1,0,0,1,0', `本月合計：撥出 3（沒接＋老闆兩通）、有人接 2、老闆 2、約到 1、拜訪去過 1、含已排 1、成交 1：${tot}`);
 chk(lines.includes('11/3,二,2,1,1,1,0') && lines.includes('11/5,四,1,1,1,0,1'), `每天：11/3 兩通約到一場、11/5 去過一場：${lines.filter(l=>/^11\/3,/.test(l))}`);
 chk(lines.some((l)=>/^11\/05,14:00,月報乙有限公司,拜訪,去過$/.test(l)), `拜訪明細：${lines.filter(l=>/月報乙/.test(l))}`);
 chk(!lines.some((l)=>/^11\/1,/.test(l)), '假日沒做事的不列（11/1 週日）');
 // 再同步：不重做
 await pg.evaluate(()=>document.querySelector('#btnSync').click()); await pg.waitForTimeout(1500);
 chk((await pg.evaluate(()=>window.__sheetOps.length))===1, '同一個月不重做');
 // 選單：這個月
 await pg.evaluate(()=>{ document.querySelector('[data-act="month-sheet"]').click(); }); await pg.waitForSelector('.ask-list button');
 await pg.click('.ask-list button:has-text("這個月")'); await pg.waitForTimeout(800);
 ops=await pg.evaluate(()=>window.__sheetOps);
 chk(ops.length===2 && ops[1][1]==='電話推廣月報 2026-12' && ops[1][0]==='create', `選單做這個月：${JSON.stringify(ops[1])}`);
 chk((await pg.evaluate(()=>window.__opened)).some((u)=>/docs\.google\.com\/spreadsheets\/d\/s2\/edit/.test(u)), '做好打開那份試算表');
 // 選單：上個月＝更新同一份
 await pg.evaluate(()=>{ document.querySelector('[data-act="month-sheet"]').click(); }); await pg.waitForSelector('.ask-list button');
 await pg.click('.ask-list button:has-text("上個月")'); await pg.waitForTimeout(800);
 ops=await pg.evaluate(()=>window.__sheetOps);
 chk(ops.length===3 && ops[2][0]==='update' && ops[2][1]==='電話推廣月報 2026-11' && (await pg.evaluate(()=>Object.keys(window.__sheets).length))===2, `再做上個月：更新同一份、不多一份：${JSON.stringify(ops[2])}`);
 chk(!errs.length, `沒有頁面錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

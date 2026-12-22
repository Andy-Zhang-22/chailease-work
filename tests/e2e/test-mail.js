// 用 Gmail 寄應備資料清單（版本 607）：詳細頁「✉️ 寄應備資料」→ 範本帶公司名 → 寄出（要 gmail.send 權限、打 Gmail API）→
// 紀錄記一筆備註、信箱記著下次自動帶；改了內容可以存成自己的範本（換回 {公司}），下一家照新範本帶。假 Google、假公司、假信箱。
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=require('path').resolve(__dirname,'../..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((rq,rs)=>{const f=path.join(ROOT,rq.url==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
 fs.readFile(f,(e,b)=>{if(e){rs.writeHead(404);return rs.end();}rs.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});rs.end(b);});}).listen(9967);
const SHOT=process.env.MAIL_SHOT||'';
const STUB = () => {
  window.__scopes = []; window.__sent = [];
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => { window.__scopes.push(cfg.scope); setTimeout(() => cfg.callback({ access_token: 'fake-token', expires_in: 3600, scope: cfg.scope }), 0); } }) } } };
  const realFetch = window.fetch;
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('gmail.googleapis.com')) { window.__sent.push(JSON.parse(opts.body).raw); return new Response('{"id":"m1"}', { status: 200 }); }
    if (u.includes('googleapis.com')) return new Response(JSON.stringify({ files: [] }), { status: 200 });
    return realFetch(url, opts);
  };
};
const mk=(id,company,extra)=>({id,source:'A.csv',company,aliases:[],taxId:'1000000'+id,grade:'',founded:'2018',capital:'15,000',phoneRaw:'02-2222-000'+id,phones:[{digits:'022222000'+id,ext:'',note:''}],owner:'王小明',keyman:'',industry:'',address:'新北市新莊區假路1號',city:'新北市',district:'新莊區',notesRaw:'',timeline:[],outcome:'contacted',nextDate:'2026-12-22',lastDate:'2026-12-20',addedDate:'2026-09-01',...extra});
(async()=>{
 let bad=0; const chk=(ok,m)=>{ if(!ok)bad++; console.log(`${ok?'PASS':'FAIL'} ${m}`); };
 const br=await chromium.launch({executablePath:process.env.PW_CHROMIUM||undefined});
 const ctx=await br.newContext(SHOT?{viewport:{width:390,height:844},deviceScaleFactor:2}:{viewport:{width:1300,height:1000}});
 await ctx.addInitScript(`{ const real=Date; window.__now=new real('2026-12-22T09:00:00').getTime();
   class D extends real { constructor(...a){ if(!a.length) super(window.__now); else super(...a); } static now(){ return window.__now; } } Date=D; }`);
 await ctx.addInitScript(STUB);
 await ctx.route('**/leads/**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('https://accounts.google.com/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
 const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
 await pg.goto('http://localhost:9967/index.html'); await pg.waitForSelector('#dropzone'); await pg.click('#importer .drawer-close');
 await pg.evaluate(async(r)=>{ await window.Store.saveRecords(r); ['registry-auto','daily-feed-auto','auto-rebalance','leads-hunt'].forEach((k)=>localStorage.setItem(k,'0')); },[mk('1','測試甲實業有限公司'),mk('2','測試乙工程有限公司',{owner:'李大同'})]);
 await pg.reload(); await pg.waitForSelector('#btnImport'); await pg.waitForTimeout(600);
 const open=async(name)=>{ await pg.evaluate(()=>{ const d=document.getElementById('drawer'); if(d) d.hidden=true; }); await pg.evaluate(()=>window.switchTab('all')); await pg.waitForTimeout(200); await pg.locator(`#cards .card:has-text("${name}") .card-name`).click(); await pg.waitForSelector('#drawerBody h2'); };
 await open('測試甲');
 chk(await pg.locator('#drawerBody .mail-btn').count()===1, '詳細頁有「✉️ 寄應備資料」');
 await pg.click('#drawerBody .mail-btn'); await pg.waitForSelector('.mail-box');
 chk(/申請應備資料｜測試甲實業有限公司/.test(await pg.inputValue('.mail-subj')) && /王小明 您好/.test(await pg.inputValue('.mail-body')) && /公司變更登記表/.test(await pg.inputValue('.mail-body')), `範本帶好公司名、稱呼：${await pg.inputValue('.mail-subj')}`);
 // 沒接 Google：講要先接
 await pg.fill('.mail-to','boss@example.com'); await pg.click('.mail-box .btn-primary'); await pg.waitForTimeout(200);
 chk(/要先到/.test(await pg.textContent('.mail-status')) && !(await pg.evaluate(()=>window.__sent.length)), '還沒接 Google：不寄、講要先接');
 await pg.evaluate(()=>window.DriveSync.setClientId('fake.apps.googleusercontent.com'));
 await pg.fill('.mail-to','不是信箱'); await pg.click('.mail-box .btn-primary'); await pg.waitForTimeout(200);
 chk(/信箱看起來不對/.test(await pg.textContent('.mail-status')), '信箱不對不寄');
 await pg.fill('.mail-to','boss@example.com');
 await pg.fill('.mail-sign','新莊分公司 小張 0900-000-000'); await pg.dispatchEvent('.mail-sign','change');
 chk(/小張 0900-000-000\s*$/.test(await pg.inputValue('.mail-body')), '填署名：內文最後帶上');
 if (process.env.MAIL_DEBUG) console.log(await pg.evaluate(()=>{const b=document.querySelector('.mail-box .btn-primary'); const c=getComputedStyle(b); return b.outerHTML+' '+c.color+' '+c.backgroundColor+' '+c.opacity;}));
 if (SHOT) await pg.screenshot({path:`${SHOT}/1-手機-寄應備資料.png`});
 await pg.click('.mail-box .btn-primary'); await pg.waitForTimeout(800);
 const sent=await pg.evaluate(()=>window.__sent);
 chk(sent.length===1, `打 Gmail API 寄出一封：${sent.length}`);
 const msg=sent[0]?Buffer.from(sent[0].replace(/-/g,'+').replace(/_/g,'/'),'base64').toString('utf8'):'';
 chk(/^To: boss@example\.com/.test(msg) && /Subject: =\?UTF-8\?B\?/.test(msg), '收件人、中文主旨編碼');
 chk(await pg.evaluate(()=>window.__scopes.some((s)=>/gmail\.send/.test(s)&&/drive\.file/.test(s))), `要了 gmail.send 權限：${await pg.evaluate(()=>window.__scopes.join(' | '))}`);
 chk(await pg.locator('.mail-box').count()===0, '寄完視窗關掉');
 const logs=await pg.evaluate(async()=>(await window.Store.exportAll()).logs.filter(l=>l.recordId==='1'));
 chk(logs.length===1 && logs[0].kind==='note' && /✉️ 寄應備資料清單給 boss@example\.com/.test(logs[0].text), `紀錄記一筆備註（不算通數）：${logs.map(l=>l.text).join('|')}`);
 if (SHOT) { await pg.waitForTimeout(300); await pg.screenshot({path:`${SHOT}/2-手機-寄完記在紀錄.png`}); }
 // 再開：信箱自動帶；改內容存成範本
 await pg.click('#drawerBody .mail-btn'); await pg.waitForSelector('.mail-box');
 chk(await pg.inputValue('.mail-to')==='boss@example.com', '同一家再寄：信箱自動帶');
 await pg.fill('.mail-body', (await pg.inputValue('.mail-body')).replace('6. 目前銀行、租賃的借款明細','6. 目前銀行、租賃的借款明細\n7. 近三個月應收帳款明細'));
 await pg.click('.mail-box button:has-text("存成我的範本")'); await pg.waitForTimeout(300);
 const tpl=await pg.evaluate(()=>JSON.parse(localStorage.getItem('mail-docs-template')));
 chk(/7\. 近三個月應收帳款明細/.test(tpl.body) && /\{稱呼\} 您好/.test(tpl.body) && /\{公司\}/.test(tpl.subject) && tpl.sign==='新莊分公司 小張 0900-000-000' && /\{署名\}/.test(tpl.body) && !/測試甲/.test(tpl.body+tpl.subject), `存範本：公司名、稱呼、署名換回欄位：${JSON.stringify(tpl).slice(-200)}`);
 await pg.click('.mail-box button:has-text("取消")');
 await open('測試乙');
 await pg.click('#drawerBody .mail-btn'); await pg.waitForSelector('.mail-box');
 const b2=await pg.inputValue('.mail-body');
 chk(/李大同 您好/.test(b2) && /7\. 近三個月應收帳款明細/.test(b2) && /小張 0900-000-000/.test(b2) && await pg.inputValue('.mail-to')==='' && /測試乙工程/.test(await pg.inputValue('.mail-subj')), '下一家照新範本帶自己的公司名、稱呼，信箱空著');
 chk(!errs.length, `沒有頁面錯誤：${errs.join(' | ')}`);
 console.log(bad?`有 ${bad} 項失敗`:'全部通過');
 await br.close(); srv.close(); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

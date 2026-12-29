import fs from 'node:fs'; import readline from 'node:readline'; import {Readable} from 'node:stream';
const {parseLine,halfWidth,inCity}=await import('../tools/fetch-einv.mjs');
const e=JSON.parse(fs.readFileSync('leads/exclusion/index.json')).wage, o=JSON.parse(fs.readFileSync('leads/openfun/index.json')).wage;
const ty=Object.keys(e).filter(t=>e[t].city==='桃園市');
const all=new Set([...ty,...Object.keys(o)]); const inT=new Set(), seen=new Set(), co=new Set(), cap=new Set();
const r=await fetch('https://eip.fia.gov.tw/data/BGMOPEN1.csv'); let n=0;
for await (const l of readline.createInterface({input:Readable.fromWeb(r.body)})){ if(!n++)continue; const c=parseLine(l); const t=String(c[1]||'').replace(/\D/g,''); if(!all.has(t))continue; seen.add(t); if(inCity(halfWidth(c[0]),['桃園市']))inT.add(t); if(/公司$/.test(halfWidth(c[3]).trim()))co.add(t); if(Number(c[4])>=5e6)cap.add(t);}
const d='2026-10-01';
console.log('桃園市府收',ty.length,'登記在桃園',ty.filter(t=>inT.has(t)).length,'公司',ty.filter(t=>co.has(t)).length,'資本額500萬以上',ty.filter(t=>cap.has(t)).length);
console.log('其中歐噴也有',ty.filter(t=>o[t]).length,'歐噴沒有',ty.filter(t=>!o[t]).length);
const ot=Object.keys(o).filter(t=>inT.has(t)); 
console.log('歐噴登記在桃園的',ot.length,'公司',ot.filter(t=>co.has(t)).length,'市府也收到',ot.filter(t=>e[t]).length,'公司中市府收到',ot.filter(t=>co.has(t)&&e[t]).length,'公司且500萬以上',ot.filter(t=>co.has(t)&&cap.has(t)).length,'其中市府收到',ot.filter(t=>co.has(t)&&cap.has(t)&&e[t]).length);
const same=ot.filter(t=>e[t]&&e[t].city==='桃園市'&&e[t].d===o[t].d).length; console.log('兩邊都有且最近日期一樣',same);
const y={};ot.filter(t=>!e[t]).forEach(t=>{const k=o[t].d.slice(0,4);y[k]=(y[k]||0)+1});console.log('歐噴有市府沒收到，依年',JSON.stringify(y));
{ // 歐噴有、市府沒收到的公司：在市府名單上嗎
const X=await import('../tools/fetch-exclusion.mjs'); const UA={'User-Agent':'Mozilla/5.0'};
const j=(await (await fetch('https://data.gov.tw/api/v2/rest/dataset/31950',{headers:UA})).json()).result.distribution;
const any=new Set(), wg=new Set(); for(const f of j){const ym=X.dataMonth(f.resourceDescription); if(ym&&ym<'2023-12')continue; try{const b=Buffer.from(await(await fetch(f.resourceDownloadUrl,{headers:UA})).arrayBuffer());let t=b.toString('utf8');if(/�/.test(t.slice(0,400)))t=new TextDecoder('big5').decode(b);(X.taoyuanRows(t,'2023-12-30')||[]).forEach(r=>wg.add(r.k)); t.split(/\r?\n/).slice(1).forEach(l=>{const c=parseLine(l);if(c[1])any.add(X.shopOf(X.nameKey(c[1])))});}catch(e){}}
const miss=new Set(ot.filter(t=>!e[t])); const c={},m={}; const add=(o,k)=>o[k]=(o[k]||0)+1; let i=0;
const r2=await fetch('https://eip.fia.gov.tw/data/BGMOPEN1.csv');
for await (const l of readline.createInterface({input:Readable.fromWeb(r2.body)})){ if(!i++)continue; const x=parseLine(l); const t=String(x[1]||'').replace(/\D/g,''); if(!miss.has(t))continue; const k=X.nameKey(x[3]); const ym=o[t].d.slice(0,7); const gap=['2024-08','2026-08','2026-10','2026-11','2026-12'].includes(ym); add(c, wg.has(k)?'市府欠薪名單上有同名':gap?'市府缺檔或還沒公布的月份':any.has(k)?'市府名單有但不是欠薪條文':'市府名單完全沒有'); }
console.log('歐噴有市府沒收到的原因',JSON.stringify(c)); }

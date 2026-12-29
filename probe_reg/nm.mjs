import fs from 'node:fs'; import readline from 'node:readline'; import {Readable} from 'node:stream';
const {parseLine}=await import('../tools/fetch-einv.mjs'); const X=await import('../tools/fetch-exclusion.mjs');
const UA={'User-Agent':'Mozilla/5.0'};
const j=(await (await fetch('https://data.gov.tw/api/v2/rest/dataset/31950',{headers:UA})).json()).result.distribution;
const rows=[]; for(const d of j){const ym=X.dataMonth(d.resourceDescription); if(ym<'2023-12')continue; try{const b=Buffer.from(await(await fetch(d.resourceDownloadUrl,{headers:UA})).arrayBuffer());let t=b.toString('utf8');if(/�/.test(t.slice(0,400)))t=new TextDecoder('big5').decode(b);const g=X.taoyuanRows(t,'2023-12-30');if(g)rows.push(...g);}catch(e){}}
const names=new Set(rows.map(r=>r.k)); const hit=new Set(); let n=0;
const r=await fetch('https://eip.fia.gov.tw/data/BGMOPEN1.csv'); const br=new Set();
for await(const l of readline.createInterface({input:Readable.fromWeb(r.body)})){if(!n++)continue;const c=parseLine(l);const k=X.nameKey(c[3]);if(names.has(k)){(String(c[2]||'').replace(/\D/g,'')?br:hit).add(k);}}
const miss=[...names].filter(k=>!hit.has(k)); const cnt={}; const add=k=>cnt[k]=(cnt[k]||0)+1;
for(const k of miss){ const t=[]; if(br.has(k))t.push('稅籍是分支'); if(/[(（]/.test(k))t.push('括號'); if(/即/.test(k))t.push('即'); if(/分公司|分店|營業所|廠$/.test(k))t.push('分支字樣'); if(/公司$/.test(k))t.push('公司結尾'); else if(/公司/.test(k))t.push('公司在中間'); if(/[�?？□]/.test(k))t.push('缺字'); if(/公寓|社區|管理委員會|醫院|診所|協會|學校|幼兒園|事務所|基金會/.test(k))t.push('非營利事業'); if(!t.length)t.push(k.length<=4?'短名(多半是人名)':'其他名稱'); add(t.join('+')); }
console.log('名稱',names.size,'沒對到',miss.length); Object.entries(cnt).sort((a,b)=>b[1]-a[1]).forEach(x=>console.log(x[1],x[0]));
const pat={}; miss.filter(k=>/[(（即]/.test(k)).forEach(k=>{const p=k.replace(/[^()（）即公司商行社店廠分]/g,'x').replace(/x+/g,'x'); pat[p]=(pat[p]||0)+1}); console.log(Object.entries(pat).sort((a,b)=>b[1]-a[1]).slice(0,15).map(x=>x.join(' ')).join('\n'));

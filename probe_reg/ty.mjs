const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'};
const g=(u,ms=60000)=>fetch(u,{headers:UA,signal:AbortSignal.timeout(ms)});
const {parseLine}=await import('../tools/fetch-einv.mjs');
for (const id of [31950]) {
 const j=(await (await g(`https://data.gov.tw/api/v2/rest/dataset/${id}`)).json()).result;
 const ds=j.distribution||[]; console.log(id,j.title,'檔數',ds.length);
 const agg={};let ok=0;
 for (const [i,d] of ds.entries()){ 
  const meta=`[${i}] ${d.resourceFormat} ${String(d.resourceDescription||'').slice(0,60)} ${new URL(d.resourceDownloadUrl).host}`;
  try{ const r=await g(d.resourceDownloadUrl); const b=Buffer.from(await r.arrayBuffer()); let t=b.toString('utf8'),enc='utf8'; if(/�/.test(t.slice(0,2000))){t=new TextDecoder('big5').decode(b);enc='big5';}
   const L=t.replace(/^\ufeff/,'').split(/\r?\n/).filter(x=>x.trim()); const h=parseLine(L[0]||'').map(x=>x.trim());
   const li=h.findIndex(x=>/法令條|條款|法條/.test(x)),di=h.findIndex(x=>/處分日期/.test(x)),ni=h.findIndex(x=>/名稱/.test(x));
   const R=L.slice(1).map(l=>parseLine(l)); const bad=R.filter(c=>c.length!==h.length).length;
   const w=R.filter(c=>/2[23]\s*條/.test(c[li]||''));
   const dates=R.map(c=>String(c[di]||'').replace(/\d/g,'9')); const pat=[...new Set(dates)].slice(0,4);
   const lawpat=[...new Set(R.map(c=>String(c[li]||'').slice(0,40)))].slice(0,5);
   const co=w.filter(c=>/公司/.test(c[ni]||'')).length;
   const ds2=R.map(c=>c[di]).filter(Boolean).sort();
   console.log(meta,r.status,enc,'列',R.length,'欄數不齊',bad,'22/23',w.length,'公司',co,'日期',ds2[0],ds2.at(-1),pat.join('|')); 
   const hk=h.join(','); if(!agg[hk]){agg[hk]=1;console.log('  表頭:',hk.slice(0,300));console.log('  法條樣式:',lawpat.join(' ; '));} 
  }catch(e){console.log(meta,'ERR',e.message)}
 }
}
// 官方登記（能不能用統編查負責人）
const r=await g('https://data.gcis.nat.gov.tw/od/data/api/5F64D864-61CB-4D0D-8AD9-492047CC1EA6?$format=json&$filter=Business_Accounting_NO%20eq%2022099131&$skip=0&$top=1');
const t=await r.text(); console.log('gcis',r.status,t.slice(0,2)==='[{'?Object.keys(JSON.parse(t)[0]).join(','):t.length);

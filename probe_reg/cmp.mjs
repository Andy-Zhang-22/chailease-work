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

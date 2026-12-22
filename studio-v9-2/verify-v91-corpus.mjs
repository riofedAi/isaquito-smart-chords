import fs from "node:fs";
import {extract} from "./public/astra/v91-engine/studio.mjs";
import {structural91} from "./public/astra/v92.mjs";
const [manifest,folder]=process.argv.slice(2);
if(!manifest||!folder)throw Error("Usage : node verify-v91-corpus.mjs manifeste.json dossier-benchmark");
const entries=JSON.parse(fs.readFileSync(manifest,"utf8")),results=[];
for(const e of entries){
 const b=fs.readFileSync(e.pcm),pcm=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 const fast=structural91(extract(pcm,48000,()=>{},true),pcm.length/48000);
 const lines=fs.readFileSync(folder+"/"+e.name+".csv","utf8").trim().split(/\r?\n/);
 const cells=s=>s.split(";").map(x=>x.replace(/^"|"$/g,""));
 const header=cells(lines.shift()),col=header.indexOf("v91");
 if(col<0)throw Error("Colonne V9.1 absente");
 const original=[];
 for(const line of lines){
  const row=cells(line),id=row[col],start=+row[0],end=+row[1],last=original.at(-1);
  if(!id)continue;
  if(last?.id===id&&Math.abs(last.end-start)<1e-7)last.end=end;
  else original.push({id,start,end});
 }
 let i=0,j=0,diff=0;
 while(i<original.length&&j<fast.length){
  const a=original[i],b=fast[j],d=Math.max(0,Math.min(a.end,b.end)-Math.max(a.start,b.start));
  if(a.id!==b.id)diff+=d;
  if(a.end<=b.end)i++;else j++;
 }
 results.push({name:e.name,disagreementSeconds:diff});
}
fs.writeFileSync("reports/v91-fast-path-check.json",JSON.stringify(results,null,2));
console.log(results);

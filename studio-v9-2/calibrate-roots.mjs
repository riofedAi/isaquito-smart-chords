import fs from "node:fs";
import {extract} from "./public/astra/studio.mjs";
import {triads} from "./public/astra/v4.mjs";
import {features,select} from "./public/astra/root-policy.mjs";
const entries=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const flats={Db:"C#",Eb:"D#",Gb:"F#",Ab:"G#",Bb:"A#",Cb:"B"};
function truth(file){
  return fs.readFileSync(file,"utf8").trim().split(/\r?\n/).slice(1).map(l=>{
    const [a,b,c]=l.replaceAll('"',"").split(";"),[r]=c.split(":");
    return {start:+a,end:+b,root:flats[r]??r};
  }).filter(t=>t.root!=="N" && t.root!=="X");
}
const sets=entries.map(e=>{
  const b=fs.readFileSync(e.pcm), pcm=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  const f=extract(pcm,48000), anchors=triads(f,pcm.length/48000,"context");
  return {name:e.name,features:features(f,anchors),truth:truth(e.reference)};
});
function score(set,policy){
  let hit=0,total=0;
  for(const f of set.features){
    const s=select(f,policy),root=s.id.match(/^[A-G]#?/)?.[0];
    for(const t of set.truth){
      const dt=Math.max(0,Math.min(s.end,t.end)-Math.max(s.start,t.start));
      total+=dt;if(root===t.root)hit+=dt;
    }
  }
  return hit/total;
}
const baseline=sets.map(s=>score(s,null)), trials=[];
for(const bassWeight of [0,.10,.25,.45])for(const margin of [.04,.08,.14,.24]){
  const policy={bassWeight,margin}, scores=sets.map(s=>score(s,policy));
  trials.push({policy,scores,mean:scores.reduce((a,b)=>a+b,0)/scores.length,
    safe:scores.every((v,i)=>v>=baseline[i]-.01)});
}
const baseMean=baseline.reduce((a,b)=>a+b,0)/baseline.length;
const best=trials.filter(t=>t.safe&&t.mean>baseMean+.002).sort((a,b)=>b.mean-a.mean)[0];
const report={titles:sets.map(s=>s.name),baseline,baseMean,trials,
  selected:best?.policy??null,rule:"gain moyen >0,2 point et perte maximale <=1 point par titre"};
fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2));
console.log("Politique retenue",report.selected,"moyenne référence",baseMean);

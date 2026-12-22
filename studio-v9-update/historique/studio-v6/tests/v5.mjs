import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {decodeV5,analyzeV5} from "../public/astra/v5.mjs";
import {TEMPLATES,midiToFrequency} from "../public/astra/dsp.mjs";
const sr=48000;
function signal(ids,seconds=1.4){
 const out=new Float32Array(Math.round(ids.length*seconds*sr));
 ids.forEach((id,k)=>{
  const t=TEMPLATES.find(x=>x.id===id);assert(t);
  const start=Math.round(k*seconds*sr),end=Math.min(out.length,Math.round((k+1)*seconds*sr));
  for(let i=start;i<end;i++){
   const x=(i-start)/sr,env=Math.min(1,x*40,(end-i)/sr*35);
   for(const interval of t.intervals){
    const f=midiToFrequency(48+t.root+interval);
    out[i]+=.11*env*(Math.sin(2*Math.PI*f*x)+.2*Math.sin(4*Math.PI*f*x));
   }
  }
 });
 return out;
}
const labels=["C","Am","G7","Cmaj7","Dm7","Fadd9","B","F#","G#m","D#m"];
const pcm=signal(labels),report=analyzeV5(pcm);
let good=0,total=0;
labels.forEach((id,k)=>{
 for(let i=0;i<100;i++){
  const time=k*1.4+(i+.5)*1.4/100;
  const s=report.segments.find(s=>s.start<=time&&s.end>time);
  if(s?.id.split("/")[0]===id)good++;total++;
 }
});
console.log("Synthèse simple, accords exacts",good/total,report.segments.map(s=>s.id).join(" "));
assert(good/total>.65);
assert.deepEqual(decodeV5([],0),[]);
assert.equal(analyzeV5(new Float32Array(sr)).segments[0].id,"N");
for(const [i,p] of process.argv.slice(2).entries()){
 const b=readFileSync(p),samples=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 const r=analyzeV5(samples);
 const compact={fileIndex:i,duration:r.duration,key:r.key,rhythm:r.rhythm,
  segments:r.segments.length,coverage:r.segments.reduce((a,s)=>a+(s.id==="N"?0:s.duration),0)/r.duration,
  progression:r.segments,limitation:"Aucune référence annotée. Estimation non validée."};
 console.log(JSON.stringify({...compact,progression:undefined},null,2));
 if(process.env.REPORT_DIR)writeFileSync(process.env.REPORT_DIR+"/audio-"+i+".json",JSON.stringify(compact,null,2));
}

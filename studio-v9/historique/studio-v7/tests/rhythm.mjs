import assert from "node:assert/strict";
import { estimateRhythm, beatChords } from "../public/astra/rhythm.mjs";
const sr=22050, duration=16, pcm=new Float32Array(sr*duration);
for(let t=0.25;t<duration-0.1;t+=0.5){
  const p=Math.round(t*sr);
  for(let j=0;j<700;j++) pcm[p+j]=Math.sin(2*Math.PI*1000*j/sr)*Math.exp(-j/100);
}
const r=estimateRhythm(pcm,sr);
assert(Math.abs(r.bpm-120)<3, JSON.stringify(r));
assert.equal(estimateRhythm(new Float32Array(sr*3),sr).bpm,null);
const chroma=Array(12).fill(0);for(const p of [0,4,7])chroma[p]=1;
const frames=Array.from({length:100},(_,i)=>({time:i/10,db:-20,chroma}));
const g=beatChords(frames,10,{bpm:120,offset:0});
assert.equal(g.segments[0].id,"C");
assert.equal(g.segments.at(-1).end,10);
console.log("Rythme synthétique",r,"accord",g.segments[0].id);

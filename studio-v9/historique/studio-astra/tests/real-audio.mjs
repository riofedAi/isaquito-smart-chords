// Input: mono 48 kHz float32 PCM, decoded locally. No reference labels are assumed.
import fs from "node:fs";
import { extract, decode } from "../public/astra/studio.mjs";
import { estimateRhythm, beatChords } from "../public/astra/rhythm.mjs";
const input=process.argv[2];
if(!input) throw Error("Usage: node tests/real-audio.mjs mono-48k.f32 [report.json]");
const raw=fs.readFileSync(input);
const pcm=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const sr=48000,duration=pcm.length/sr,start=performance.now();
const rhythm=estimateRhythm(pcm,sr), frames=extract(pcm,sr);
const profiles={};
for(const name of ["original","short","studio"]){
  const segments=decode(frames,sr,duration,name);
  profiles[name]={coverage:segments.reduce((s,x)=>s+(x.id==="N"?0:x.duration),0)/duration,segments};
}
const grid=beatChords(frames,duration,rhythm);
if(grid) profiles.beat={coverage:grid.segments.reduce((s,x)=>s+(x.id==="N"?0:x.duration),0)/duration,segments:grid.segments};
const report={duration,sampleRate:sr,frames:frames.length,rhythm,profiles,
  elapsedMs:Math.round(performance.now()-start),
  limitation:"Couverture sans référence annotée. BPM et accords estimés, précision inconnue."};
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,profiles:Object.fromEntries(Object.entries(profiles).map(([k,v])=>[k,{coverage:v.coverage,segments:v.segments.length}]))},null,2));

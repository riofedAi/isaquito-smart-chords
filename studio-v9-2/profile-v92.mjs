import fs from "node:fs";
import {extract} from "./public/astra/v91-engine/studio.mjs";
import {triads} from "./public/astra/v91-engine/v4.mjs";
import {applyPolicy} from "./public/astra/root-policy.mjs";
import {rootPolicy} from "./public/astra/root-config.mjs";
import {fuse} from "./public/astra/v92.mjs";
import {estimateRhythm} from "./public/astra/rhythm.mjs";
const results=[];
for(const entry of JSON.parse(fs.readFileSync(process.argv[2],"utf8"))){
  const b=fs.readFileSync(entry.pcm), pcm=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  const cost={};
  function run(name,fn){const c=process.cpuUsage(),w=performance.now(),v=fn(),u=process.cpuUsage(c);
    cost[name]={wallMs:performance.now()-w,cpuMs:(u.user+u.system)/1000,rssMiB:process.memoryUsage().rss/1048576};return v;}
  const frames=run("spectre",()=>extract(pcm,48000,()=>{},true));
  const baseline=run("triades",()=>triads(frames,pcm.length/48000,"context"));
  const anchors=run("structure91",()=>triads(frames,pcm.length/48000,"context",true));
  const simple=run("politique",()=>applyPolicy(frames,anchors,rootPolicy));
  run("fusion",()=>fuse(frames,simple,pcm.length/48000));
  run("rythme",()=>estimateRhythm(pcm,48000,true));
  results.push({name:entry.name,cost});
}
fs.writeFileSync(process.argv[3]??"reports/module-costs.json",JSON.stringify(results,null,2));

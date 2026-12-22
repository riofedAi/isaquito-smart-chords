import assert from "node:assert/strict";
import fs from "node:fs";
import {analyzeV91} from "./public/astra/v91-engine/v91.mjs";
import {analyzeV92} from "./public/astra/v92.mjs";
const simplify=a=>a.map(({id,start,end})=>({id,start,end}));
const samples=[new Float32Array(48000)];
const tone=new Float32Array(48000*2);
for(let i=0;i<tone.length;i++)tone[i]=.2*Math.sin(2*Math.PI*246.94*i/48000);
samples.push(tone);
for(const file of process.argv.slice(2)){
 const b=fs.readFileSync(file);samples.push(new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
}
for(const pcm of samples){
 const original=analyzeV91(pcm),next=analyzeV92(pcm);
 assert.deepEqual(simplify(next.profiles.v91),simplify(original.profiles.v91));
 console.log("V9.1 identique",+(pcm.length/48000).toFixed(2),"s",next.profiles.v91[0]?.id);
}

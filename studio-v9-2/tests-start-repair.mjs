import assert from "node:assert/strict";
import fs from "node:fs";
import {repairInitialTransient} from "./public/astra/start-repair.mjs";
import {NOTES} from "./public/astra/dsp.mjs";
import {analyzeV92} from "./public/astra/v92.mjs";
const chord=(id,start,end)=>({id,start,end,duration:end-start});
const frame=(time,notes,bass)=>({time,db:-20,bass,chroma:Array.from({length:12},(_,i)=>notes.includes(NOTES[i])?1:0)});
const anchors=[chord("F",0,.17),chord("B",.17,2.9)];
const frames=[frame(.13,["F"],5),...Array.from({length:7},(_,i)=>frame(.18+i*.04,["B","D#","F#"],11))];
assert.equal(repairInitialTransient(frames,anchors)[0].id,"N");
const realOpening=[0,.04,.08,.12].map(t=>frame(t,["F","A","C"],5));
assert.equal(repairInitialTransient([...realOpening,...frames],anchors)[0].id,"F");
assert.equal(repairInitialTransient(frames,[chord("F",0,.4),chord("B",.4,2)])[0].id,"F");
assert.deepEqual(repairInitialTransient([],[]),[]);
if(process.argv[2]){
 const b=fs.readFileSync(process.argv[2]),pcm=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 const result=analyzeV92(pcm);
 assert.notEqual(result.profiles.v92[0].id,"F");
 assert.equal(result.profiles.v92.find(s=>s.end>.4)?.id,"B");
 console.log("Audio réel",result.profiles.v92.slice(0,2));
}
console.log("Tests de correction initiale réussis");

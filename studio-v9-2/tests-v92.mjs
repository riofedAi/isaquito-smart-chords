import assert from "node:assert/strict";
import { analyzeV92, refineWindow, fuse } from "./public/astra/v92.mjs";
import { applyPolicy } from "./public/astra/root-policy.mjs";
const frames=(notes,bass)=>Array.from({length:10},(_,i)=>({
  time:i*.04, db:-20,bass,chroma:Array.from({length:12},(_,n)=>notes.includes(n)?1:0)
}));
assert.equal(refineWindow("B",frames([11,3,6],11)).id,"B");
assert.equal(refineWindow("B",frames([11,3,6,9],11)).id,"B7");
assert.equal(refineWindow("E",frames([4,8,11],11)).id,"E/B");
assert.equal(refineWindow("B",frames([11,4,6],11)).id,"Bsus4");
assert.equal(refineWindow("N",frames([11],11)).id,"N");
assert.equal(refineWindow("B",[]).id,"B");
const anchor=[{id:"B",start:0,end:.4,duration:.4}];
assert.equal(fuse(frames([11,3,6,9],11),anchor,.4)[0].id,"B7");
assert.deepEqual(applyPolicy(frames([11,3,6],11),anchor,null),anchor);
const silent=analyzeV92(new Float32Array(48000));
assert(silent.profiles.v92.every(s=>s.id==="N"));
assert(silent.profiles.expert92.every(s=>s.id==="N"));
for(const p of Object.values(silent.profiles)){
  assert(Math.abs(p[0].start)<1e-6);
  assert(Math.abs(p.at(-1).end-1)<1e-6);
  for(let i=1;i<p.length;i++)assert(Math.abs(p[i-1].end-p[i].start)<1e-6);
}
console.log("V9.2 : preuves, extensions, basses, silence et continuité OK");

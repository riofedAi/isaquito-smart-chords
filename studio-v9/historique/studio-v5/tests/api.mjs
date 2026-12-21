import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
const child=spawn(process.execPath,["server.mjs"],{env:{...process.env,HOST:"127.0.0.1",PORT:"0",API_TOKEN:""},stdio:["ignore","pipe","inherit"]});
try{
 const [chunk]=await once(child.stdout,"data");
 const {port}=JSON.parse(chunk.toString()),base="http://127.0.0.1:"+port;
 assert.equal((await fetch(base+"/api/health")).status,200);
 assert.equal((await fetch(base+"/api/schema")).status,200);
 assert.equal((await fetch(base+"/web/")).status,200);
 assert.equal((await fetch(base+"/../audio/refais-ma-vie.m4a")).status,404);
 assert.equal((await fetch(base+"/api/analyze",{method:"POST",body:"x"})).status,415);
 const pcm=new Float32Array(48000);
 const r=await fetch(base+"/api/analyze",{method:"POST",headers:{"Content-Type":"application/octet-stream","X-Sample-Rate":"48000"},body:pcm.buffer});
 assert.equal(r.status,200);
 const {result}=await r.json();assert.equal(result.segments[0].id,"N");
 console.log("API santé, schéma, statique, rejet et analyse : OK");
}finally{child.kill();}

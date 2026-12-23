import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
const child = spawn(process.execPath, ["server.mjs"], {
  env:{...process.env, HOST:"127.0.0.1", PORT:"0", API_TOKEN:""},
  stdio:["ignore","pipe","inherit"],
});
try {
  const [chunk] = await once(child.stdout,"data");
  const base = "http://127.0.0.1:" + JSON.parse(chunk.toString()).port;
  assert.equal((await fetch(base+"/api/health")).status,200);
  assert.equal((await fetch(base+"/api/schema")).status,200);
  assert.equal((await fetch(base+"/api/analyze",{method:"POST",body:"x"})).status,415);
  const r = await fetch(base+"/api/analyze", {method:"POST",
    headers:{"Content-Type":"application/octet-stream","X-Sample-Rate":"48000"},
    body:new Float32Array(48000).buffer});
  assert.equal(r.status,200);
  const body=await r.json();
  assert.equal(body.result.version,"9.0");
  assert.equal(body.result.profiles.v9[0].id,"N");
  assert.equal(body.result.profiles.v8[0].id,"N");
  assert.equal(body.result.profiles.v7[0].id,"N");
  console.log("API : santé, schéma, entrée invalide et analyse PCM OK");
} finally { child.kill(); }

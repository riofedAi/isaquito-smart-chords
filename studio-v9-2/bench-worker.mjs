import fs from "node:fs";
import { extract } from "./public/astra/studio.mjs";
import { triads } from "./public/astra/v4.mjs";
import { analyzeV8 } from "./public/astra/v8.mjs";
import { analyzeV9 } from "./public/astra/v9.mjs";
import { analyzeV91 } from "./public/astra/v91-engine/v91.mjs";
import { analyzeV92 } from "./public/astra/v92.mjs";
const [engine, input, output] = process.argv.slice(2);
const b = fs.readFileSync(input);
const pcm = new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
const cpu = process.cpuUsage(), start = performance.now();
let segments, expert;
if (engine === "v91") { const r=analyzeV91(pcm); segments=r.profiles.v91; expert=r.profiles.expert91; }
else if (engine === "v51") segments = triads(extract(pcm,48000),pcm.length/48000,"context");
else if (engine === "v8") segments = analyzeV8(pcm).profiles.v8;
else if (engine === "v9") segments = analyzeV9(pcm).profiles.v9;
else if (engine === "v92") {
  const result = analyzeV92(pcm);
  segments = result.profiles.v92;
  expert = result.profiles.expert92;
}
else throw Error("Moteur inconnu");
const elapsed = performance.now()-start, used=process.cpuUsage(cpu);
fs.writeFileSync(output,JSON.stringify({segments,expert,wallMs:elapsed,
  cpuMs:(used.user+used.system)/1000,peakMiB:process.resourceUsage().maxRSS/1024}));

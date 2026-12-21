import { midiToFrequency } from "../public/astra/dsp.mjs";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
let current;
globalThis.self = {
  postMessage(d) {
    assert(!d.error);
    current = d.id;
  },
};
await import("../public/live.mjs");
let change;
const start = performance.now();
for (let i = 0; i < 22; i++) {
  const samples = new Float32Array(8192);
  for (let j = 0; j < 8192; j++) {
    const pos = i * 5760 + j - 8192;
    for (const n of pos < 57600 ? [48, 52, 55] : [55, 59, 62])
      samples[j] +=
        0.11 * Math.sin((2 * Math.PI * midiToFrequency(n) * pos) / 48000);
  }
  await wait(Math.max(0, start + i * 120 - performance.now()));
  self.onmessage({ data: { samples, rate: 48000 } });
  if (i === 10) assert.equal(current, "C");
  if (i > 10 && current === "G" && !change)
    change = performance.now() - start - 1200;
}
assert(change);
console.log("C → G, délai simulé sans matériel :", change.toFixed(1), "ms");

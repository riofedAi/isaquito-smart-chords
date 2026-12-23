import assert from "node:assert/strict";
import { midiToFrequency, TEMPLATES } from "../public/astra/dsp.mjs";
const predictions = [];
globalThis.self = {
  postMessage: ({ id, error }) => {
    assert(!error, error);
    predictions.push(id);
  },
};
await import("../public/live.mjs");
const rate = 48000;
function windowOf(id, k) {
  const samples = new Float32Array(8192),
    t = TEMPLATES.find((x) => x.id === id);
  for (const interval of t?.intervals || []) {
    const f = midiToFrequency(48 + t.root + interval);
    for (let i = 0; i < samples.length; i++)
      samples[i] += 0.11 * Math.sin((2 * Math.PI * f * (i + k * 5760)) / rate);
  }
  self.onmessage({ data: { samples, rate } });
}
let k = 0;
for (const [id, n] of [
  ["C", 12],
  ["D", 1],
  ["C", 12],
  ["G", 14],
  ["N", 3],
]) {
  for (let j = 0; j < n; j++) windowOf(id, k++);
  console.log(id, predictions.slice(-n).join(" "));
}
assert(predictions.slice(10, 25).every((id) => id === "C"));
assert.equal(predictions[38], "G");
assert.equal(predictions[39], "N");

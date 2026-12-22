import assert from "node:assert/strict";
import { encodeMidi } from "../src/midi.mjs";
import { TEMPLATES } from "../public/astra/dsp.mjs";
const bytes = Buffer.from(encodeMidi([
  { id: "E/B", start: 0, end: 1 },
  { id: "B", start: 1, end: 2 },
  { id: "N", start: 2, end: 3 },
], TEMPLATES, 120));
assert.equal(bytes.toString("ascii", 0, 4), "MThd");
assert.equal(bytes.readUInt16BE(8), 0);
assert.equal(bytes.readUInt16BE(12), 480);
assert.equal(bytes.toString("ascii", 14, 18), "MTrk");
assert.equal(bytes.readUInt32BE(18), bytes.length - 22);
let p = 22, tick = 0;
const on = [], off = [];
while (p < bytes.length) {
  let delta = 0, x;
  do { x = bytes[p++]; delta = delta * 128 + (x & 127); } while (x & 128);
  tick += delta;
  const status = bytes[p++];
  if (status === 0xff) {
    const type = bytes[p++], len = bytes[p++];
    p += len;
    if (type === 0x2f) break;
  } else if (status === 0xc0) p++;
  else {
    const pitch = bytes[p++]; p++;
    (status === 0x90 ? on : off).push([tick, pitch]);
  }
}
assert(on.some(([t, n]) => t === 0 && n === 59));
assert(on.some(([t, n]) => t === 0 && n === 64));
assert(on.some(([t, n]) => t === 960 && n % 12 === 11));
assert.equal(on.length, off.length);
assert(off.every(([t]) => t === 960 || t === 1920));
console.log("MIDI format 0 : en-tête, tempo, notes, basse et durées OK");

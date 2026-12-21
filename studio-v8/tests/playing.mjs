import { build } from "vite";
import assert from "node:assert/strict";
import { TEMPLATES, NOTES } from "../public/astra/dsp.mjs";
import { estimateRhythm } from "../public/astra/rhythm.mjs";
const [lib] = await build({
  configFile: false,
  logLevel: "silent",
  build: {
    lib: { entry: "src/Instrument.tsx", formats: ["es"] },
    write: false,
  },
});
const { shapes, choose } = await import(
  "data:text/javascript;base64," +
    Buffer.from(lib.output[0].code).toString("base64")
);
let prev,
  total = 0;
for (const id of [
  "E",
  "E/B",
  "B",
  "Bsus4",
  "B",
  "F#",
  "G#m",
  "Cmaj7",
  "Dm7",
  "G7",
  "C",
]) {
  const [name, b] = id.split("/"),
    t = TEMPLATES.find((x) => x.id === name);
  const options = choose(shapes(id, TEMPLATES), prev);
  assert(options.length > 1, id);
  prev = options[0];
  for (const v of options) {
    total++;
    const midi = v.frets.flatMap((f, i) =>
      f < 0 ? [] : [f + [40, 45, 50, 55, 59, 64][i]],
    );
    assert.equal(Math.min(...midi) % 12, b ? NOTES.indexOf(b) : t.root);
    assert(t.notes.every((n) => midi.some((m) => m % 12 === n)));
    assert(
      v.digits.every((d, i) => (v.frets[i] > 0 ? d >= 1 && d <= 4 : d === 0)),
    );
  }
}
console.log(total, "positions : notes, basses et doigts OK");
const pcm = new Float32Array(32 * 48000);
for (const [start, step] of [
  [0, 0.5],
  [16, 0.625],
])
  for (let t = start + 0.1; t < start + 16; t += step)
    for (let k = 0; k < 700; k++)
      pcm[Math.round(t * 48000) + k] =
        Math.sin((k * Math.PI) / 24) * Math.exp(-k / 100);
console.log(
  "120 puis 96 BPM, estimation globale",
  estimateRhythm(pcm, 48000, true),
);

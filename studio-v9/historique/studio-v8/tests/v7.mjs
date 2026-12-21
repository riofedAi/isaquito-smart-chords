import { stabilize, pulse, refine } from "../public/astra/v7.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const b = { id: "B", detected: ["B", "D#", "F#"] },
  sus = { id: "Bsus4", detected: ["B", "E", "F#"], start: 1 };
const trials = [0.1, 0.2, 0.3, 0.4, 0.55, 0.7];
for (const d of trials) {
  const raw = [b, { ...sus, end: 1 + d }, b];
  assert.equal(stabilize(raw, 0.69)[1].id, d < 0.36 ? "B" : "Bsus4");
  assert.equal(raw[1].id, "Bsus4");
}
assert.equal(
  stabilize([b, { ...sus, id: "Bsus4/E", end: 1.2 }, b], 0.69)[1].id,
  "Bsus4/E",
);
assert.equal(
  refine({ id: "E", bass: null, alternatives: [] }, [11, 11, 11, 11, 2]).id,
  "E/B",
);
assert.equal(
  refine({ id: "E", bass: null, alternatives: [] }, [11, 11, 2, 2, 2]).id,
  "E",
);
const song = JSON.parse(
  fs.readFileSync("public/data/il-nous-appartient-tous.json"),
);
assert.deepEqual(
  song.profiles.v7.slice(21, 25).map((s) => s.id),
  ["E", "E/B", "B", "B"],
);
for (const m of [3, 4]) {
  const pcm = new Float32Array(48000 * 24);
  for (let i = 0; i < 48; i++) pcm[i * 24000] = i % m === 0 ? 1 : 0.25;
  const r = pulse(pcm, { bpm: 120, offset: 0 });
  assert.equal(r.beats.length, 48);
  assert.equal(r.meter, m);
}
console.log("V7 : suspensions, basse, mesure 6 et accents 3/4, 4/4 OK");

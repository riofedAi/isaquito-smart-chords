import { decide, analyzeV6 } from "../public/astra/v6.mjs";
import assert from "node:assert/strict";
for (const [id, rich, tones, bass, expected] of [
  ["B", "B", [11, 3, 6], 6, "B/F#"],
  ["E", "E", [4, 8, 11], 11, "E/B"],
  ["F#", "F#", [6, 10, 1], 11, "F#/B"],
  ["C", "Cmaj7", [0, 4, 7, 11], 0, "Cmaj7"],
  ["C", "C", [0, 7], 0, "N"],
  ["C", "C", [0, 4, 7], null, "C"],
]) {
  const r = decide(id, rich, Array(7).fill({ tones, bass }));
  assert.equal(r.id, expected);
  if (bass === null) assert.equal(r.bass, null);
}
for (const [notes, id] of [
  [[48, 55], "N"],
  [[40, 48, 55], "C/E"],
  [[48, 52, 55, 59], "Cmaj7"],
]) {
  const a = analyzeV6(
    Float32Array.from({ length: 96000 }, (_, i) =>
      notes.reduce(
        (s, n) =>
          s +
          0.12 *
            Math.sin((i * 2 * Math.PI * 440 * 2 ** ((n - 69) / 12)) / 48000),
        0,
      ),
    ),
  );
  assert.equal(a.profiles.v6.find((s) => s.start <= 1 && s.end > 1).id, id);
}
console.log("V6: 6 décisions et 3 signaux PCM OK");

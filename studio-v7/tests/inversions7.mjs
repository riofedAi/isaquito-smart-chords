import { analyzeV7 } from "../public/astra/v7.mjs";
import { NOTES, TEMPLATES } from "../public/astra/dsp.mjs";
const signals = [],
  expected = [];
for (const root of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  for (const suffix of [
    "",
    "m",
    "maj7",
    "7",
    "m7",
    "6",
    "maj9",
    "m9",
    "m7b5",
  ]) {
    const t = TEMPLATES.find((x) => x.root === root && x.suffix === suffix);
    for (const bass of t.notes) {
      const midi = [
        36 + bass,
        ...t.notes.filter((n) => n !== bass).map((n) => 60 + n),
      ];
      const signal = Float32Array.from(
        { length: 72000 },
        (_, i) =>
          midi.reduce(
            (s, n, j) =>
              s +
              (j === 0 ? 0.14 : 0.11) *
                Math.sin(
                  (i * 2 * Math.PI * 440 * 2 ** ((n - 69) / 12)) / 48000,
                ),
            0,
          ) * Math.min(1, i / 500, (72000 - i) / 500),
      );
      signals.push(signal);
      expected.push([
        t.id + (bass === root ? "" : "/" + NOTES[bass]),
        NOTES[bass],
        suffix || "maj",
      ]);
    }
  }
const pcm = new Float32Array(72000 * signals.length);
signals.forEach((s, i) => pcm.set(s, i * 72000));
const { profiles } = analyzeV7(pcm);
const results = {};
for (const [i, [id, bass, quality]] of expected.entries()) {
  const group = (results[quality] ??= {
    n: 0,
    v51: 0,
    v5: 0,
    v6: 0,
    v7: 0,
    bass: 0,
  });
  group.n++;
  for (const v of ["v51", "v5", "v6", "v7"]) {
    const s = profiles[v].find(
      (s) => s.start <= i * 1.5 + 0.75 && s.end > i * 1.5 + 0.75,
    );
    if (s.id === id) group[v]++;
    if (v === "v7" && s.bass === bass) group.bass++;
  }
}
console.table(results);

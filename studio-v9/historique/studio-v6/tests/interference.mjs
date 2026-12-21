import { analyzeV6 } from "../public/astra/v6.mjs";
import { NOTES } from "../public/astra/dsp.mjs";
const reference = [0, 5, 7, 9, 4, 2, 7, 0, 9, 5, 7, 0].map((r) => ({
  id: NOTES[r] + ([2, 4, 9].includes(r) ? "m" : ""),
  midi: [48 + r, 60 + r, 60 + r + ([2, 4, 9].includes(r) ? 3 : 4), 67 + r],
}));
const sine = (m, t) => Math.sin(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * t);
function measure(mix) {
  let seed = 1;
  const pcm = Float32Array.from(
    { length: reference.length * 96000 },
    (_, i) => {
      const t = i / 48000,
        local = t % 2,
        p = t % 0.5,
        ref = reference[Math.floor(t / 2)];
      const chord =
        ref.midi.reduce((s, n) => s + 0.08 * sine(n, local), 0) *
        Math.min(1, local * 90, (2 - local) * 90);
      const melody =
        [76, 74, 72, 71, 69][Math.floor(t * 2) % 5] + 0.12 * Math.sin(32 * t);
      const tone =
        (0.105 * sine(melody, p) + 0.04 * sine(melody + 12, p)) *
        Math.sin(2 * Math.PI * p);
      seed = (seed * 16807) % 2147483647;
      const hit =
        0.24 * Math.exp(-22 * p) * Math.sin(p * 2 * Math.PI * (105 - 180 * p)) +
        0.22 * Math.exp(-28 * p) * (seed / 1073741824 - 1);
      return chord + (mix ? tone + hit : 0);
    },
  );
  const { profiles } = analyzeV6(pcm);
  const result = {};
  for (const v of ["v51", "v6"]) {
    let hit = 0,
      bass = 0;
    for (const [i, ref] of reference.entries())
      for (const s of profiles[v]) {
        const dt = Math.max(
          0,
          Math.min(s.end, i * 2 + 2) - Math.max(s.start, i * 2),
        );
        if (s.id.split("/")[0] === ref.id) hit += dt;
        if (s.bass === ref.id[0]) bass += dt;
      }
    result[v] = {
      exactNoBass: hit / 24,
      ...(v === "v6" ? { bass: bass / 24 } : {}),
    };
  }
  return result;
}
console.log(
  JSON.stringify({ clean: measure(false), mix: measure(true) }, null, 2),
);

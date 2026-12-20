import fs from "node:fs";
export const chart =
  "Am F C G Am F C G F G Am Em F C G Am Am F C G Am F C G F G Am Em F G C Am".split(
    " ",
  );
const notes = {
  Am: [57, 60, 64],
  F: [53, 57, 60],
  C: [60, 64, 67],
  G: [55, 59, 62],
  Em: [52, 55, 59],
};
export function render(list = chart, sr = 48000) {
  let seed = 167;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const out = new Float32Array(list.length * 2 * sr);
  list.forEach((ch, i) => {
    const keys = notes[ch];
    if (!keys) return;
    const gain =
      (0.65 + 0.23 * Math.sin(i * 1.69) + 0.13 * Math.cos(i * 0.7)) *
      (i >= 8 && i < 16 ? 0.78 : 1);
    for (let j = 0; j < 2 * sr; j++) {
      const t = j / sr,
        beat = t % 0.5,
        eighth = t % 0.25;
      let x = 0;
      for (let k = 0; k < 3; k++) {
        const a = t * 2 * Math.PI * 440 * 2 ** ((keys[k] - 69) / 12);
        const strum = beat - k * 0.012,
          pluck = t - [0, 0.25, 0.75, 1, 1.5, 1.75][(i + k) % 6];
        const env =
          0.42 +
          (strum > 0
            ? Math.exp(-8 * strum) * [1, 0.5, 0.84, 0.32][Math.floor(t * 2)]
            : 0);
        x +=
          env * (Math.sin(a) + 0.24 * Math.sin(2 * a) + 0.09 * Math.sin(a * 3));
        if (pluck > 0)
          x +=
            0.7 *
            Math.exp(-6 * pluck) *
            Math.min(1, pluck * 150) *
            Math.sin(a * 2);
        if (!k) x += 0.64 * Math.sin(a / 2);
      }
      const drums =
        (i < 4 ? 0.18 : 1) *
        (0.85 *
          Math.sin(310 * beat + 12 * (1 - Math.exp(-70 * beat))) *
          Math.exp(-18 * beat) +
          noise() *
            (0.28 * Math.exp(-130 * eighth) +
              (t % 1 >= 0.5 ? 0.65 : 0) * Math.exp(-34 * beat)));
      out[i * 2 * sr + j] =
        0.15 *
        gain *
        (x + drums) *
        Math.min(1, t * 80, (2 - t) * 15) *
        (i === list.length - 1 ? Math.min(1, 2 - t) : 1);
    }
  });
  return out;
}
if (process.argv[1]?.endsWith("demo.mjs")) {
  const samples = render(),
    b = Buffer.alloc(samples.length * 2 + 44);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  [16, 65537, 48000, 96000, 1048578].forEach((v, i) =>
    b.writeUInt32LE(v, 16 + 4 * i),
  );
  b.write("data", 36);
  b.writeUInt32LE(b.length - 44, 40);
  samples.forEach((x, i) => b.writeInt16LE(Math.round(x * 32767), 44 + i * 2));
  fs.writeFileSync("public/horizons.wav", b);
}

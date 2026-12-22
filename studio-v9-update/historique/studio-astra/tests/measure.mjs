import assert from "node:assert/strict";
import fs from "node:fs";
import { chart, render } from "./demo.mjs";
import { analyze, extract, decode } from "../public/astra/studio.mjs";
const audio = fs.readFileSync("public/horizons.wav");
const samples = Float32Array.from(
  new Int16Array(audio.buffer, audio.byteOffset + 44, (audio.length - 44) / 2),
  (n) => n / 32768,
);
const test = (pcm, sr, labels) => {
  const duration = pcm.length / sr,
    t = performance.now(),
    frames = extract(pcm, sr);
  console.log("FFT + DSP ms", Math.round(performance.now() - t));
  for (const profile of [
    "original",
    "short",
    "balanced",
    "extended",
    "studio",
  ]) {
    const seg = decode(frames, sr, duration, profile);
    let correct = 0,
      covered = 0;
    for (const [i, s] of seg.entries()) {
      assert.equal(s.start, seg[i - 1]?.end ?? 0);
      assert(s.duration > 0);
      if (s.id !== "N") covered += s.duration;
      labels.forEach((l, k) => {
        if (s.id === l)
          correct += Math.max(
            0,
            Math.min(s.end, 2 * k + 2) - Math.max(s.start, 2 * k),
          );
      });
    }
    assert.equal(seg.at(-1).end, duration);
    console.log(
      profile,
      seg.length,
      "segments, couverture %",
      ((covered * 100) / duration).toFixed(2),
      "exact % durée",
      ((correct * 100) / duration).toFixed(2),
    );
    if (profile === "studio") {
      console.log(seg.map((s) => s.id).join(" "));
      assert(correct / duration > 0.8);
    }
  }
};
test(samples, 48000, chart);
const extra = ["N", "Em", "C", "Am", "G", "F", "N"];
test(render(extra, 44100), 44100, extra);
assert.deepEqual(
  analyze(new Float32Array(48000), 48000, "studio").segments.map((s) => s.id),
  ["N"],
);
const result = analyze(samples, 48000, "studio");
console.log(result.key, result.segments.slice(0, 4));
fs.writeFileSync("src/app/demo.json", JSON.stringify(result));

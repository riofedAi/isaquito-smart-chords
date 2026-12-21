import {analyzeV6} from "../public/astra/v6.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { extract, decode } from "../public/astra/studio.mjs";
import { triads } from "../public/astra/v4.mjs";
import { decodeV5 } from "../public/astra/v5.mjs";
import { TEMPLATES } from "../public/astra/dsp.mjs";
const [raw, csv, output] = process.argv.slice(2);
if (!raw || !csv)
  throw Error(
    "Usage : node tests/fmp.mjs mono48k.f32 chords.csv [report.json]",
  );
const bytes = readFileSync(raw),
  pcm = new Float32Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
const duration = pcm.length / 48000;
const flats = {
  Cb: "B",
  Db: "C#",
  Eb: "D#",
  Fb: "E",
  Gb: "F#",
  Ab: "G#",
  Bb: "A#",
  "E#": "F",
  "B#": "C",
};
const labels = readFileSync(csv, "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const [a, b, c] = line.replaceAll('"', "").split(";");
    const [root, quality = "maj"] = c.split(":");
    if (!["maj", "min"].includes(quality) && root !== "N")
      throw Error("Qualité non gérée : " + c);
    return {
      start: +a,
      end: Math.min(+b, duration),
      id: (flats[root] ?? root) + (quality === "min" ? "m" : ""),
    };
  })
  .filter((x) => x.end > x.start);
const frames = extract(pcm, 48000);
const profiles = {
  v6: analyzeV6(pcm).profiles.v6,
  v51: triads(frames, duration, "context"),
  bass: triads(frames, duration, true),
  v5: decodeV5(frames, duration),
  v4: triads(frames, duration),
  studio: decode(frames, 48000, duration, "studio"),
  original: decode(frames, 48000, duration, "original"),
};
function reduce(id) {
  const t = TEMPLATES.find((x) => x.id === id.split("/")[0]);
  if (!t) return "N";
  if (t.intervals.includes(3) && !t.intervals.includes(6)) return t.root + "m";
  if (t.intervals.includes(4) && !t.intervals.includes(8))
    return String(t.root);
  return "?";
}
function exact(id) {
  return id.split("/")[0];
}
function key(id) {
  return id === "N" ? "N" : reduce(id);
}
function refkey(id) {
  if (id === "N") return "N";
  const t = TEMPLATES.find((x) => x.id === id);
  return t ? reduce(id) : "?";
}
function changes(segs) {
  return segs
    .filter((s, i) => i && exact(s.id) !== exact(segs[i - 1].id))
    .map((s) => s.start);
}
function boundaries(segs) {
  const ref = changes(labels),
    hyp = changes(segs);
  let j = 0,
    hits = 0;
  for (const t of ref) {
    while (j < hyp.length && hyp[j] < t - 0.2) j++;
    if (j < hyp.length && hyp[j] <= t + 0.2) {
      hits++;
      j++;
    }
  }
  return {
    reference: ref.length,
    predicted: hyp.length,
    matches: hits,
    F1: (2 * hits) / (ref.length + hyp.length || 1),
  };
}
const scores = {};
for (const [name, segs] of Object.entries(profiles)) {
  let total = 0,
    strict = 0,
    triad = 0,
    root = 0;
  for (const l of labels) {
    total += l.end - l.start;
    for (const s of segs) {
      const dt = Math.max(
        0,
        Math.min(l.end, s.end) - Math.max(l.start, s.start),
      );
      if (exact(s.id) === l.id) strict += dt;
      if (key(s.id) === refkey(l.id)) triad += dt;
      const a = s.id.match(/^[A-G]#?/)?.[0] ?? "N",
        b = l.id.match(/^[A-G]#?/)?.[0] ?? "N";
      if (a === b) root += dt;
    }
  }
  scores[name] = {
    boundary200ms: boundaries(segs),
    segments: segs.length,
    annotatedSeconds: total,
    exact: strict / total,
    majmin: triad / total,
    root: root / total,
  };
}
const report = {
  duration,
  reference: "FMP simplified major/minor; slash bass ignored",
  scores,
};
console.log(JSON.stringify(report, null, 2));
if (output) writeFileSync(output, JSON.stringify(report, null, 2));

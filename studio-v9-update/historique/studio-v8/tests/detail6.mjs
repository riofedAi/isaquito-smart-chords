import fs from "node:fs";
import { analyzeV6 } from "../public/astra/v6.mjs";
const [file, csv] = process.argv.slice(2);
const b = fs.readFileSync(file);
const { profiles } = analyzeV6(
  new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4),
);
const names = {
  "A:min": "Am",
  "A:min/b7": "Am/G",
  C: "C",
  "C/7": "C/B",
  "E:min/b3": "Em/G",
  F: "F",
  "F:maj6": "F6",
  "F:maj6/5": "F6/C",
  "F:maj7": "Fmaj7",
  G: "G",
  N: "N",
};
const rows = fs
  .readFileSync(csv, "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((l) => {
    const [a, b, c] = l.replaceAll('"', "").split(";");
    if (!names[c]) throw Error(c);
    return [+a, +b, names[c]];
  });
const out = {};
for (const [name, segs] of Object.entries(profiles)) {
  const scores = (out[name] = {});
  for (const [group, filter] of Object.entries({
    all: () => true,
    slash: (id) => id.includes("/"),
    extensions: (id) => id.startsWith("F6") || id === "Fmaj7",
    maj7: (id) => id === "Fmaj7",
    six: (id) => id.startsWith("F6"),
  })) {
    let total = 0,
      hit = 0,
      base = 0;
    for (const [a, b, id] of rows) {
      if (!filter(id)) continue;
      total += b - a;
      for (const s of segs) {
        const dt = Math.max(0, Math.min(s.end, b) - Math.max(s.start, a));
        if (s.id === id) hit += dt;
        if (s.id.split("/")[0] === id.split("/")[0]) base += dt;
      }
    }
    scores[group] = {
      seconds: total,
      exact: hit / total,
      ignoringBass: base / total,
    };
  }
}
console.log(JSON.stringify(out, null, 2));

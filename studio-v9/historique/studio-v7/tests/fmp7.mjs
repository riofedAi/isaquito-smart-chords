import { readFileSync, writeFileSync } from "node:fs";
import { analyzeV7 } from "../public/astra/v7.mjs";
import { TEMPLATES } from "../public/astra/dsp.mjs";
const [raw, csv, output] = process.argv.slice(2);
if (!raw || !csv) throw Error("Usage : node tests/fmp7.mjs mono48k.f32 chords.csv [report.json]");
const bytes = readFileSync(raw);
const pcm = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const duration = pcm.length / 48000;
const flats = { Cb:"B", Db:"C#", Eb:"D#", Fb:"E", Gb:"F#", Ab:"G#", Bb:"A#", "E#":"F", "B#":"C" };
const labels = readFileSync(csv, "utf8").trim().split(/\r?\n/).slice(1).map(line => {
  const [a,b,c] = line.replaceAll('"',"").split(";");
  const [root, quality="maj"] = c.split(":");
  if (root !== "N" && !["maj","min"].includes(quality)) throw Error("Label inconnu : " + c);
  return { start:+a, end:Math.min(+b,duration), id:(flats[root] ?? root) + (quality === "min" ? "m" : "") };
}).filter(s => s.end > s.start);
const result = analyzeV7(pcm);
const dict = new Map(TEMPLATES.map(t => [t.id,t]));
function reduced(id) {
  if (id === "N") return "N";
  const t = dict.get(id.split("/")[0]);
  if (!t) return "?";
  if (t.intervals.includes(3) && !t.intervals.includes(6)) return t.root + "m";
  if (t.intervals.includes(4) && !t.intervals.includes(8)) return String(t.root);
  return "?";
}
const scores = {};
for (const name of ["v51","v7"]) {
  let total=0, exact=0, majmin=0;
  for (const l of labels) {
    total += l.end-l.start;
    for (const s of result.profiles[name]) {
      const d=Math.max(0,Math.min(l.end,s.end)-Math.max(l.start,s.start));
      if (s.id.split("/")[0] === l.id) exact+=d;
      if (reduced(s.id) === reduced(l.id)) majmin+=d;
    }
  }
  scores[name]={ annotatedSeconds:total, exactNoBass:exact/total, majmin:majmin/total };
}
const report={duration, reference:"FMP simplifiée, basse ignorée", scores};
console.log(JSON.stringify(report,null,2));
if (output) writeFileSync(output,JSON.stringify(report,null,2));

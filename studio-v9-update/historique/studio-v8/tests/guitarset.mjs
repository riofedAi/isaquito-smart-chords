import fs from "node:fs";
import { analyzeV7 } from "../public/astra/v7.mjs";
import { NOTES } from "../public/astra/dsp.mjs";
const dir = process.argv[2],
  result = [];
const norm = (name) =>
  NOTES[
    (NOTES.indexOf(name[0]) +
      (name[1] === "b" ? -1 : name[1] === "#" ? 1 : 0) +
      12) %
      12
  ];
function label(value) {
  if (["N", "X"].includes(value)) return { id: value, bass: null };
  const [root, desc] = value.split(":"),
    [quality, degree] = desc.split("/");
  const distance = degree
    ? [0, 2, 4, 5, 7, 9, 11][parseInt(degree.replace(/^[b#]/, "")) - 1] +
      (degree[0] === "b" ? -1 : degree[0] === "#" ? 1 : 0)
    : null;
  const bass =
    distance === null
      ? null
      : NOTES[(NOTES.indexOf(norm(root)) + distance + 12) % 12];
  const name =
    norm(root) +
    ({
      maj: "",
      min: "m",
      maj6: "6",
      min6: "m6",
      min7: "m7",
      min9: "m9",
      hdim7: "m7b5",
    }[quality] ?? quality);
  return { id: name + (bass && bass !== norm(root) ? "/" + bass : ""), bass };
}
function match(a, b, window) {
  let i = 0,
    ok = 0;
  for (const t of a) {
    while (i < b.length && b[i] < t - window) i++;
    if (i < b.length && b[i] <= t + window) {
      i++;
      ok++;
    }
  }
  return [2 * ok, a.length + b.length];
}
const changes = (arr) =>
  arr.filter((s, i) => i && s.id !== arr[i - 1].id).map((s) => s.start);
for (const name of fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".f32"))
  .sort()) {
  const buf = fs.readFileSync(dir + "/" + name);
  const out = analyzeV7(
    new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4),
  );
  const jams = JSON.parse(
    fs.readFileSync(dir + "/" + name.replace(".f32", ".jams")),
  );
  const get = (key) =>
    jams.annotations.filter((a) => a.namespace === key).at(-1).data;
  const truth = get("chord").map((s) => ({
    ...label(s.value),
    start: s.time,
    end: s.time + s.duration,
  }));
  const beats = get("beat_position"),
    [tonic, mode] = get("key_mode")[0].value.split(":"),
    key = norm(tonic) + " " + mode.slice(0, 3);
  const { beats: p, meter, bpm } = out.rhythm;
  const row = {
    name,
    key,
    predicted: out.key,
    profile: {},
    bpm,
    tempo: get("tempo")[0].value,
    beats: match(
      beats.map((x) => x.time),
      p,
      0.07,
    ),
    down: match(
      beats.filter((x) => x.value.position === 1).map((x) => x.time),
      meter ? p.filter((_, i) => i % meter === 0) : [],
      0.07,
    ),
  };
  for (const profile of ["v6", "raw7", "v7"]) {
    const pred = out.profiles[profile],
      m = (row.profile[profile] = {
        exact: 0,
        quality: 0,
        bass: 0,
        bs: 0,
        total: 0,
        covered: 0,
        slash: 0,
        inversions: 0,
        changes: match(changes(truth), changes(pred), 0.2),
      });
    for (const t of truth)
      for (const s of pred) {
        const dt = Math.min(t.end, s.end) - Math.max(t.start, s.start);
        if (dt <= 0 || t.id === "X") continue;
        m.total += dt;
        if (s.id === t.id) m.exact += dt;
        if (s.id.split("/")[0] === t.id.split("/")[0]) m.quality += dt;
        if (s.id !== "N") m.covered += dt;
        if (t.bass) {
          m.bs += dt;
          if (t.bass === s.bass) m.bass += dt;
        }
        if (t.id.includes("/")) {
          m.inversions += dt;
          if (s.id === t.id) m.slash += dt;
        }
      }
  }
  result.push(row);
}
const sum = (f) => result.reduce((s, x) => s + f(x), 0),
  score = (a, b) => +((100 * sum(a)) / sum(b)).toFixed(3),
  f1 = (f) =>
    score(
      (x) => f(x)[0],
      (x) => f(x)[1],
    );
const totals = {
  seconds: sum((r) => r.profile.v7.total),
  key: score(
    (r) => +(r.key === r.predicted),
    () => 1,
  ),
  beats: f1((r) => r.beats),
  down: f1((r) => r.down),
  tempoWithin3percent: score(
    (r) => +(Math.abs(r.bpm / r.tempo - 1) < 0.03),
    () => 1,
  ),
};
for (const k of ["v6", "raw7", "v7"]) {
  const ratio = (a, b = "total") =>
    score(
      (r) => r.profile[k][a],
      (r) => r.profile[k][b],
    );
  totals[k] = {
    exact: ratio("exact"),
    quality: ratio("quality"),
    bass: ratio("bass", "bs"),
    covered: ratio("covered"),
    slash: ratio("slash", "inversions"),
    changes: f1((r) => r.profile[k].changes),
  };
}
console.log(totals);
fs.writeFileSync(
  "guitarset-results.json",
  JSON.stringify({ totals, result }, null, 2),
);

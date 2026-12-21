import { execFileSync } from "node:child_process";
import fs from "node:fs";
import assert from "node:assert/strict";
import { analyzeV5 } from "./public/astra/v5.mjs";
import { analyzeV6 } from "./public/astra/v6.mjs";
import { analyzeV7 } from "./public/astra/v7.mjs";
import { analyzeV8 } from "./public/astra/v8.mjs";
import { analyzeV9, describe } from "./public/astra/v9.mjs";
import { TEMPLATES, midiToFrequency } from "./public/astra/dsp.mjs";
const path = "public/bench/",
  read = (f) => JSON.parse(fs.readFileSync(path + f + ".json"));
const engines = {
  v51: analyzeV5,
  v6: analyzeV6,
  v7: analyzeV7,
  v8: analyzeV8,
  v9: analyzeV9,
};
if (process.argv[2]) {
  const v = process.argv[2],
    song = process.argv[3];
  const bytes = fs.readFileSync("/tmp/" + song + ".f32");
  const a = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  const t = process.cpuUsage(),
    start = performance.now();
  const x = engines[v](a),
    ms = performance.now() - start,
    cpu = process.cpuUsage(t),
    rss = process.resourceUsage().maxRSS / 1024;
  assert.deepEqual(x.profiles[v], read(song).profiles[v]);
  console.log(
    JSON.stringify({ song, v, ms, cpuMs: (cpu.user + cpu.system) / 1000, rss }),
  );
  process.exit(0);
}
const resources = [],
  tests = [];
for (const song of ["refais-ma-vie", "il-nous-appartient-tous"]) {
  execFileSync(
    process.env.FFMPEG || "node_modules/@ffmpeg-installer/linux-x64/ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-i",
      "public/audio/" + song + ".m4a",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-f",
      "f32le",
      "/tmp/" + song + ".f32",
    ],
  );
  for (const v of Object.keys(engines))
    resources.push(
      JSON.parse(execFileSync(process.execPath, ["controls.mjs", v, song])),
    );
  const p = read(song).profiles,
    lines = [
      "profile;id;start;end;duration;root;quality;bass;structural;detail;status",
    ];
  for (const v of [...Object.keys(engines), "expert", "swaram", "chordmini"])
    for (const t of p[v]) {
      const d = describe(t.id),
        triad = d.mode
          ? d.root + (d.mode === "min" ? "m" : "")
          : d.root
            ? "?"
            : "N";
      lines.push(
        [
          v,
          t.id,
          t.start,
          t.end,
          t.duration,
          d.root,
          d.quality,
          t.bass || d.bass,
          t.structural || triad,
          t.id,
          t.status,
        ].join(";"),
      );
    }
  fs.writeFileSync(path + song + ".csv", lines.join("\n"));
}
for (const chart of [
  "B Bsus4 B",
  "B Bsus2 E",
  "E Emaj7 B",
  "F# F#7",
  "E Em6 E",
  "arpège",
  "note seule",
  "silence",
]) {
  const special = ["arpège", "note seule", "silence"].includes(chart),
    ids = special ? ["B"] : chart.split(" "),
    pcm = new Float32Array(48000 * ids.length * 2);
  for (const [i, id] of ids.entries()) {
    const t = TEMPLATES.find((x) => x.id === id);
    for (let j = 0; j < 96000; j++)
      for (const [n, semitone] of t.intervals.entries()) {
        if (
          chart === "silence" ||
          (chart === "note seule" && n) ||
          (chart === "arpège" && n !== Math.floor(j / 8000) % 3)
        )
          continue;
        const f = midiToFrequency(48 + t.root + semitone);
        pcm[i * 96000 + j] +=
          0.09 *
          Math.sin((2 * Math.PI * f * j) / 48000) *
          Math.min(1, j / 500, (96000 - j) / 500);
      }
  }
  const p = analyzeV9(pcm).profiles,
    trace = (v) =>
      p[v]
        .filter((s, i) => !i || s.id !== p[v][i - 1].id)
        .map((s) => s.id + "@" + s.start.toFixed(3))
        .join(" ");
  tests.push({ chart, structure: trace("v9"), expert: trace("expert") });
  if (chart === "silence" || chart === "note seule")
    assert([...p.expert, ...p.v9].every((s) => s.id === "N"));
  if (chart === "arpège") assert.equal(trace("v9"), "B@0.000");
  if (!special)
    assert.deepEqual(
      p.expert
        .filter((s, i) => !i || s.id !== p.expert[i - 1].id)
        .map((s) => s.id),
      ids,
    );
}
const summary = { resources, tests };
console.log(summary);
fs.writeFileSync(path + "controls.json", JSON.stringify(summary, null, 2));

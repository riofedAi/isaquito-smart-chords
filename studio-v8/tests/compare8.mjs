import { reserve } from "./reserve.mjs";
import { analyzeV7 } from "../public/astra/v7.mjs";
import { analyzeV8 } from "../public/astra/v8.mjs";
import assert from "node:assert/strict";
function pair(a, b, t) {
  let j = 0,
    hit = 0;
  for (const x of a) {
    while (b[j] < x - t) j++;
    if (b[j] <= x + t) {
      hit++;
      j++;
    }
  }
  return [2 * hit, a.length + b.length];
}
const changes = (a) =>
  a.filter((s, i) => i && a[i - 1].id !== s.id).map((s) => s.start);
const rows = [];
for (const { name, pcm, truth, key, beats } of reserve()) {
  let baseline;
  for (const [profile, fn] of [
    ["v7", analyzeV7],
    ["v8", analyzeV8],
  ]) {
    const start = performance.now(),
      x = fn(pcm),
      ms = performance.now() - start;
    if (!baseline) baseline = x;
    else assert.deepEqual(x.profiles.v7, baseline.profiles.v7);
    const pred = x.profiles[profile],
      { meter, beats: p } = x.rhythm;
    const r = {
      name,
      profile,
      ms,
      seconds: truth.at(-1).end,
      key,
      predKey: x.key,
      exact: 0,
      quality: 0,
      bass: 0,
      abstain: 0,
      changes: pair(changes(truth), changes(pred), 0.2),
      beats: pair(beats, p, 0.07),
      down: pair(
        beats.filter((_, i) => i % 4 === 0),
        meter ? p.filter((_, i) => i % meter === 0) : [],
        0.07,
      ),
    };
    for (const s of pred)
      for (const t of truth) {
        const d = Math.max(
          0,
          Math.min(s.end, t.end) - Math.max(s.start, t.start),
        );
        if (s.id === "N") r.abstain += d;
        if (s.bass === t.bass) r.bass += d;
        if (s.id.split("/")[0] === t.id.split("/")[0]) {
          r.quality += d;
          if (s.bass === t.bass) r.exact += d;
        }
      }
    rows.push(r);
  }
}
const summary = {};
for (const profile of ["v7", "v8"]) {
  const f = rows.filter((r) => r.profile === profile),
    sum = (g) => f.reduce((s, r) => s + g(r), 0),
    seconds = sum((r) => r.seconds),
    o = (summary[profile] = {
      seconds,
      ms: sum((r) => r.ms),
      key: (100 * sum((r) => +(r.key === r.predKey))) / f.length,
    });
  for (const k of ["exact", "quality", "bass", "abstain"])
    o[k] = (100 * sum((r) => r[k])) / seconds;
  for (const k of ["changes", "beats", "down"])
    o[k] = (100 * sum((r) => r[k][0])) / sum((r) => r[k][1]);
  o.coverage = 100 - o.abstain;
}
console.log(JSON.stringify({ summary, rows }, null, 2));

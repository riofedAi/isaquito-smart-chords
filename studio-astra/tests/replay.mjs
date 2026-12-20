import fs from "node:fs";
import assert from "node:assert/strict";
import { decode } from "../public/astra/studio.mjs";
const a = JSON.parse(
  fs.readFileSync(new URL("./diagnostic.json", import.meta.url)),
);
assert.equal(a.frames.length, 704);
for (const [profile, count] of Object.entries({
  original: 153,
  short: 331,
  balanced: 462,
  extended: 520,
  studio: 363,
})) {
  const segments = decode(a.frames, a.sampleRate, a.end, profile);
  const ids = a.frames.map(
    (f) => segments.find((s) => s.start <= f.time && s.end > f.time)?.id,
  );
  assert(!ids.includes(undefined));
  const n = ids.filter((id) => id !== "N").length;
  assert.equal(n, count);
  console.log(
    profile,
    n,
    "/ 704",
    ((100 * n) / 704).toFixed(2) + " %",
    segments.filter((s) => s.id !== "N").length,
    "segments avec accord",
  );
}

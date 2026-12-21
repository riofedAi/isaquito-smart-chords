import assert from "node:assert/strict";
import { cadences } from "../src/cadences";
import { shapes, choose } from "../src/Instrument";
import { TEMPLATES, NOTES } from "../public/astra/dsp.mjs";
const sequence = (s: string, key = "C maj") =>
  cadences(
    s.split(" ").map((id, start) => ({ id, start, end: start + 1 })),
    key,
  );
assert.equal(sequence("Dm9 G7/B G9 Cmaj7")[0].label, "V – I");
assert.equal(sequence("Dm9 G7/B Cmaj7")[0].label, "ii – V – I");
assert.equal(sequence("Bm7b5 E7 Am", "A min").length, 1);
for (const s of ["Dm Gm C", "G7 N C", "G7 Am", "G7 Cm"])
  assert.equal(sequence(s).length, 0);
assert.equal(sequence("G7 C", "—").length, 0);
for (const id of ["G#m", "Cmaj9", "G7/B", "Dm9", "Emaj7/B", "Bm7b5", "F#m7"]) {
  const set = choose(shapes(id, TEMPLATES));
  assert(set.length, id);
  const [base, bass] = id.split("/");
  const t = TEMPLATES.find((x) => x.id === base);
  for (const shape of set) {
    const midi = shape.frets.flatMap((f, i) =>
      f < 0 ? [] : [f + [40, 45, 50, 55, 59, 64][i]],
    );
    assert.equal(Math.min(...midi) % 12, bass ? NOTES.indexOf(bass) : t.root);
    assert(t.notes.every((n) => midi.some((m) => m % 12 === n)));
    assert(shape.digits.every((n) => n >= 0 && n <= 4));
  }
}
assert.deepEqual(shapes("G#m", TEMPLATES)[0].digits, [1, 3, 4, 1, 1, 1]);
console.log("Cadences, exclusions, positions jazz et basses : OK");

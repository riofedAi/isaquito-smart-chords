import assert from "node:assert/strict";
import { build } from "vite";
import { TEMPLATES } from "../public/astra/dsp.mjs";
const [output] = await build({
  configFile: false,
  logLevel: "silent",
  build: { lib: { entry: "src/music.ts", formats: ["es"] }, write: false },
});
const { describe, note } = await import(
  "data:text/javascript;base64," +
    Buffer.from(output.output[0].code).toString("base64")
);
const chord = (id) => describe({ id }, TEMPLATES);
assert.equal(note("Eb"), "Mi♭");
assert.equal(note("E/B"), "Mi/Si");
assert.equal(chord("Eb").name, "Mi♭ majeur");
assert.deepEqual(chord("Eb").notes, ["Mi♭", "Sol", "Si♭"]);
assert.equal(chord("E/B").position, "2ᵉ renversement");
assert.equal(chord("F#/B").position, "Basse hors accord");
assert.equal(chord("B").bass, "Non déterminée");
assert.deepEqual(chord("G#m").notes, ["Sol♯", "Si", "Ré♯"]);
console.log("Notation : 8 contrôles réussis");

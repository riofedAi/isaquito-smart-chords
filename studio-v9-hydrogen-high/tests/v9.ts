import assert from "node:assert/strict";
import { TEMPLATES, NOTES } from "../public/astra/dsp.mjs";
import { analyzeV9 } from "../public/astra/v9.mjs";
import {
  classifyInversion,
  formatChordId,
  formatKeyName,
  normalizeChordId,
  preferFlatsForKey,
} from "../src/lib/harmony.mjs";
import { describe, note } from "../src/music";
import { cadences } from "../src/cadences";
import { encodeMidi } from "../src/midi.mjs";
import { shapes } from "../src/Instrument";
import { evaluatePrediction } from "../src/lib/benchmark";

console.log("=== 1. Règles théoriques d'inversion (source unique de vérité) ===");

const pos = (id: string, bass: string | null = null, key = "") =>
  classifyInversion(id, TEMPLATES, bass, key, true).position;

// Triades majeures et mineures (fondamentale, 1er, 2e)
assert.equal(pos("C", "C"), "Position fondamentale");
assert.equal(pos("C/E"), "1er renversement");
assert.equal(pos("C/G"), "2e renversement");
assert.equal(pos("Am", "A"), "Position fondamentale");
assert.equal(pos("Am/C"), "1er renversement");
assert.equal(pos("Am/E"), "2e renversement");

// Triades diminuées (quinte diminuée -> 2e renversement) et augmentées
assert.equal(pos("Bdim", "B"), "Position fondamentale");
assert.equal(pos("Bdim/D"), "1er renversement");
assert.equal(pos("Bdim/F"), "2e renversement");
assert.equal(pos("Caug/E"), "1er renversement");
assert.equal(pos("Caug/G#"), "Basse : Sol♯");

// Accords 7e jusqu'au 3e renversement
assert.equal(pos("G7", "G"), "Position fondamentale");
assert.equal(pos("G7/B"), "1er renversement");
assert.equal(pos("G7/D"), "2e renversement");
assert.equal(pos("G7/F"), "3e renversement");

assert.equal(pos("Cmaj7/E"), "1er renversement");
assert.equal(pos("Cmaj7/G"), "2e renversement");
assert.equal(pos("Cmaj7/B"), "3e renversement");

assert.equal(pos("Dm7/F"), "1er renversement");
assert.equal(pos("Dm7/A"), "2e renversement");
assert.equal(pos("Dm7/C"), "3e renversement");

assert.equal(pos("Bm7b5/D"), "1er renversement");
assert.equal(pos("Bm7b5/F"), "2e renversement");
assert.equal(pos("Bm7b5/A"), "3e renversement");

assert.equal(pos("Cdim7/A"), "3e renversement");
assert.equal(pos("AmMaj7/G#"), "3e renversement");

// sus2 / sus4 / add9 / 6 / 9 / slash chords (jamais de faux renversement!)
assert.equal(pos("A#sus4/D#"), "Basse : Ré♯");
assert.equal(pos("A#sus4/D#", null, "D# maj"), "Basse : Mi♭");
assert.equal(pos("Csus2/D"), "Basse : Ré");
assert.equal(pos("Csus4/F"), "Basse : Fa");
assert.equal(pos("Cadd9/D"), "Basse : Ré");
assert.equal(pos("Cadd9/E"), "1er renversement");
assert.equal(pos("C6/A"), "Basse : La");
assert.equal(pos("C9/D"), "Basse : Ré");
assert.equal(pos("F#/B"), "Basse : Si");
assert.equal(pos("C/D"), "Basse : Ré");

// Vérification cohérence via describe()
assert.equal(describe({ id: "A#sus4/D#", start: 0, end: 1 }, TEMPLATES).position, "Basse : Ré♯");
assert.equal(describe({ id: "A#sus4/D#", start: 0, end: 1 }, TEMPLATES, "D# maj").position, "Basse : Mi♭");
assert.equal(describe({ id: "G7/F", start: 0, end: 1 }, TEMPLATES).position, "3e renversement");

console.log("Règles d'inversion : OK");

console.log("=== 2. Cohérence harmonique, enharmonie, cadences, guitare & MIDI ===");

assert.equal(preferFlatsForKey("F maj"), true);
assert.equal(preferFlatsForKey("D# maj"), true);
assert.equal(preferFlatsForKey("C min"), true);
assert.equal(preferFlatsForKey("B maj"), false);
assert.equal(preferFlatsForKey("F# min"), false);

assert.equal(formatKeyName("D# maj"), "Eb maj");
assert.equal(formatChordId("A#sus4/D#", "D# maj"), "Bbsus4/Eb");
assert.equal(formatChordId("D#sus2", "D# maj"), "Ebsus2");
assert.equal(formatChordId("A#7", "F maj"), "Bb7");
assert.equal(formatChordId("F#m7", "B maj"), "F#m7");
assert.equal(note(formatChordId("A#m7", "F maj"), false), "B♭m7");

// Cadences en tonalité bémol
const flatCad = cadences(
  [
    { id: "Fm7", start: 0, end: 2 },
    { id: "Bb7", start: 2, end: 4 },
    { id: "Ebmaj7", start: 4, end: 8 },
  ],
  "D# maj",
);
assert.equal(flatCad.length, 1);
assert.equal(flatCad[0].label, "ii – V – I");
assert.equal(flatCad[0].chords, "Fm7 → Bb7 → Ebmaj7");

// Guitar voicings pour accords bémols et slash
assert(shapes("Ebsus2", TEMPLATES).length > 0);
assert(shapes("Bbsus4/Eb", TEMPLATES).length > 0);
assert(shapes("Bbm7", TEMPLATES).length > 0);

// Export MIDI pour accords dièses, bémols et slash
const midiSharp = Buffer.from(
  encodeMidi([{ id: "D#sus2", start: 0, end: 1 }], TEMPLATES, 120),
);
const midiFlat = Buffer.from(
  encodeMidi([{ id: "Ebsus2", start: 0, end: 1 }], TEMPLATES, 120),
);
assert.deepEqual(midiSharp, midiFlat);

console.log("Enharmonie, cadences, guitare et MIDI : OK");

console.log("=== 3. Résolution D#sus2 vs A#sus4/D# et Benchmark V9 ===");

const tplMap = new Map(TEMPLATES.map((t) => [t.id, t]));
function synthTrack(
  chart: string[],
  tempos: number[],
  { arpeggio = false, voice = false, kick = true, meter = 4 } = {},
) {
  let time = 0;
  const beats: number[] = [];
  const truth: Array<{
    id: string;
    base: string;
    bass: string;
    bassPc: number;
    start: number;
    end: number;
    t: (typeof TEMPLATES)[number];
  }> = [];
  chart.forEach((id, i) => {
    const norm = normalizeChordId(id);
    const [base, slash] = norm.split("/");
    const t = tplMap.get(base)!;
    const bassPc = slash ? NOTES.indexOf(slash) : t.root;
    const start = time;
    const bpm = tempos[i] ?? tempos[0];
    for (let j = 0; j < meter; j++) {
      beats.push(time);
      time += 60 / bpm;
    }
    truth.push({ id: norm, base, bass: NOTES[bassPc], bassPc, start, end: time, t });
  });
  const pcm = new Float32Array(Math.round(time * 48000));
  beats.forEach((start, bi) => {
    const seg = truth[Math.floor(bi / meter)];
    const len = (beats[bi + 1] ?? time) - start;
    const nSamp = Math.floor(len * 48000);
    const notes = seg.t.intervals.map((iv) => 60 + ((seg.t.root + iv) % 12));
    const bassMidi = 36 + seg.bassPc;
    for (let j = 0; j < nSamp; j++) {
      const t = j / 48000;
      const k = Math.floor(start * 48000) + j;
      if (k >= pcm.length) break;
      const bFreq = 440 * 2 ** ((bassMidi - 69) / 12);
      let y =
        0.16 *
        (Math.sin(2 * Math.PI * bFreq * t) +
          0.35 * Math.sin(4 * Math.PI * bFreq * t) +
          0.14 * Math.sin(6 * Math.PI * bFreq * t)) *
        Math.exp(-t * 1.6);
      notes.forEach((m, q) => {
        const delay = arpeggio ? q * 0.08 : 0;
        if (t < delay) return;
        const dt = t - delay;
        const f = 440 * 2 ** ((m - 69) / 12);
        y +=
          0.075 *
          (Math.sin(2 * Math.PI * f * dt) + 0.25 * Math.sin(4 * Math.PI * f * dt)) *
          Math.exp(-dt * 2.1);
      });
      if (kick && bi % meter === 0 && t < 0.09) {
        const kf = 110 * Math.exp(-t * 28) + 48;
        y += 0.22 * Math.sin(2 * Math.PI * kf * t) * Math.exp(-t * 22);
      }
      if (voice && bi % 2 === 1 && t < 0.35) {
        const vf = 260 + 40 * Math.sin(t * 12);
        y += 0.09 * Math.sin(2 * Math.PI * vf * t) * Math.sin((Math.PI * t) / 0.35);
      }
      pcm[k] = y * Math.min(1, t * 250, (len - t) * 80);
    }
  });
  return { pcm, truth, beats, meter };
}

const scenarios: Array<
  [string, string, string[], number[], { arpeggio?: boolean; voice?: boolean; kick?: boolean; meter?: number }]
> = [
  ["Jazz Reserve", "C maj", "Dm9 G9 Cmaj9 C6/E Fmaj7 Dm7 G7/B Cmaj7".split(" "), [110], {}],
  ["Rubato Reserve", "A min", "Am Fmaj7 Dm/F E7 Am/C Bm7b5 E7/G# Am".split(" "), [68, 75, 83, 95, 91, 81, 77, 64], {}],
  ["Bossa Nova", "C maj", "Cmaj7 D7 Dm7 G7 Em7 A7 Dm7 G7".split(" "), [124], {}],
  ["Pop-Rock + voix", "G maj", "G D/F# Em7 C G/B Am7 D7 G".split(" "), [102], { voice: true }],
  ["Blues 12 mesures", "A maj", "A7 D7 A7 A7 D7 D7 A7 F#m7 Bm7 E7 A7 E7".split(" "), [112], {}],
  ["Neo-Soul Rhodes + voix", "Eb maj", "Fm9 Bb9 Ebmaj7 Cm7 Fm7 Bb7 Ebmaj7 C7".split(" "), [88], { voice: true }],
  ["Valse 3/4", "C maj", "C G7/B Am Em/G F C/E Dm7 G7".split(" "), [108], { meter: 3 }],
  ["Baroque / Renversements", "C maj", "C G/B Am C/G F C/E Dm7 G7".split(" "), [92], { arpeggio: true }],
  ["Folk Arpège + voix", "D maj", "D A/C# Bm Bm/A G D/F# Em7 A7".split(" "), [96], { arpeggio: true, voice: true }],
  ["Modulation C -> Eb", "C maj", "C F Dm7 G7 C Fm7 Bb7 Ebmaj7".split(" "), [104], {}],
  ["Sus2 vs Sus4/bass (Eb maj)", "Eb maj", "Ebmaj7 Ebsus2 Bb7 Ebmaj7 Ab Bb Ebsus2 Eb".split(" "), [100], {}],
];

let exactSum8 = 0;
let exactSum9 = 0;
let downSum8 = 0;
let downSum9 = 0;
let invSum9 = 0;

for (const [name, key, chart, tempos, opts] of scenarios) {
  const { pcm, truth, beats, meter } = synthTrack(chart, tempos, opts);
  const res = analyzeV9(pcm);

  const m8 = evaluatePrediction({
    name,
    profile: "v8",
    pred: res.profiles.v8,
    truth,
    templates: TEMPLATES,
    truthKey: key,
    predKey: res.key,
    truthBeats: beats,
    predBeats: res.rhythm.beats,
    truthMeter: meter,
    predMeter: res.rhythm.meter,
  });
  const m9 = evaluatePrediction({
    name,
    profile: "v9",
    pred: res.profiles.v9,
    truth,
    templates: TEMPLATES,
    truthKey: key,
    predKey: res.key,
    truthBeats: beats,
    predBeats: res.rhythm.beats,
    truthMeter: meter,
    predMeter: res.rhythm.meter,
  });

  exactSum8 += m8.exactPct;
  exactSum9 += m9.exactPct;
  downSum8 += m8.downbeatsF1;
  downSum9 += m9.downbeatsF1;
  invSum9 += m9.inversionPct;

  console.log(
    `${name.padEnd(28)} V8:${m8.exactPct.toFixed(1)}% -> V9:${m9.exactPct.toFixed(1)}% (bass:${m9.bassPct.toFixed(1)}% inv:${m9.inversionPct.toFixed(1)}% beats:${m9.beatsF1.toFixed(1)}% down:${m9.downbeatsF1.toFixed(1)}% meter:${res.rhythm.meter}/${meter})`,
  );

  // Verify Eb maj sus2 track never falsely chooses A#sus4/D# over Ebsus2
  if (name.includes("Sus2")) {
    assert(m9.exactPct >= 95, `Expected Ebsus2 accuracy >= 95%, got ${m9.exactPct}%`);
    assert(
      !res.profiles.v9.some((s: { id: string }) => s.id === "A#sus4/D#"),
      "V9 should resolve {D#,F,A#} with D# bass in Eb maj as D#sus2 (Ebsus2), not A#sus4/D#",
    );
  }
  if (name === "Valse 3/4") {
    assert.equal(res.rhythm.meter, 3, "Valse 3/4 must detect 3/4 meter");
  }
}

const avg8 = exactSum8 / scenarios.length;
const avg9 = exactSum9 / scenarios.length;
const avgInv9 = invSum9 / scenarios.length;
const avgDown9 = downSum9 / scenarios.length;
console.log(
  `MOYENNE (${scenarios.length} pistes) : V8=${avg8.toFixed(2)}% -> V9=${avg9.toFixed(2)}% | Renversements V9=${avgInv9.toFixed(2)}% | Premiers temps F1 V9=${avgDown9.toFixed(2)}%`,
);
assert(avg9 > avg8, "V9 average exact accuracy must improve on V8");
assert(avg9 >= 95, `V9 average exact accuracy expected >= 95%, got ${avg9.toFixed(2)}%`);
assert(avgInv9 >= 95, `V9 inversion accuracy expected >= 95%, got ${avgInv9.toFixed(2)}%`);
console.log("Tous les tests V9 et règles harmoniques : OK");

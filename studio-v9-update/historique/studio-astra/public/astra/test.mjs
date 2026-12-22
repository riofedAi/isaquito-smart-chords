/*
 * ISAQUITO SMART CHORDS
 * Suite synthétique v0.1.0
 */

import assert from "node:assert/strict";

import { performance } from "node:perf_hooks";

import { writeFileSync } from "node:fs";

import {
  VERSION,
  FFT,
  NOTES,
  TEMPLATES,
  CHORD_TYPES,
  ChordEngine,
  ChordStabilizer,
  midiToFrequency,
  frequencyToMidi,
  noteName,
  chordName,
  chordNotes,
  calculateRMS,
  amplitudeToDb,
  pitchClassSignature,
  getChordTemplate,
  equivalentChords,
  synthesize
} from "./dsp.mjs";

const SAMPLE_RATE = 48000;
const FFT_SIZE = 8192;
const HOP_SIZE = 2048;

const engine = new ChordEngine({
  sampleRate: SAMPLE_RATE,
  fftSize: FFT_SIZE
});

const tests = [];
const transitions = [];

const produceReport = process.argv.includes("--report");

function runTest(group, label, callback) {
  const started = performance.now();

  try {
    const detail = callback();

    tests.push({
      group,
      label,
      passed: true,
      durationMs: performance.now() - started,
      detail: detail ?? null
    });
  } catch (error) {
    tests.push({
      group,
      label,
      passed: false,
      durationMs: performance.now() - started,
      error: error.message
    });
  }
}

function assertClose(actual, expected, tolerance) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Attendu ${expected}, obtenu ${actual}, tolérance ${tolerance}`
  );
}

function analyzeSignal(notes, options = {}) {
  const signal = synthesize(notes, {
    sampleRate: SAMPLE_RATE,
    length: FFT_SIZE,
    ...options
  });

  return engine.analyze(signal);
}

function verifyAudio(
  group,
  label,
  notes,
  expectedIds,
  options = {}
) {
  runTest(group, label, () => {
    const result = analyzeSignal(notes, options);

    const detected = result.chord?.id ?? null;

    assert.ok(
      expectedIds.includes(detected),
      [
        `Attendu : ${expectedIds.map(x => x ?? "Aucun").join(" ou ")}`,
        `Obtenu : ${detected ?? "Aucun"}`,
        `État : ${result.state}`,
        `Score : ${result.score.toFixed(4)}`,
        `Notes candidates : ${result.active.map(pc => NOTES[pc]).join(", ")}`
      ].join(" | ")
    );

    return {
      expected: expectedIds,
      detected,
      state: result.state,
      score: result.score,
      margin: result.margin
    };
  });
}

function verifyEquivalentAudio(
  group,
  label,
  notes,
  expectedTemplate,
  options = {}
) {
  const allowed = equivalentChords(
    expectedTemplate
  ).map(template => template.id);

  verifyAudio(
    group,
    label,
    notes,
    allowed,
    options
  );
}

console.log("");
console.log("==============================================");
console.log("        ISAQUITO SMART CHORDS");
console.log(`        TESTS DSP - VERSION ${VERSION}`);
console.log("==============================================");
console.log("");

console.log("Node.js :", process.version);
console.log("Plateforme :", process.platform);
console.log("Architecture :", process.arch);
console.log("Fréquence :", SAMPLE_RATE, "Hz");
console.log("FFT :", FFT_SIZE);
console.log("Avancement :", HOP_SIZE);
console.log("Profils nominaux :", TEMPLATES.length);
console.log("");

/*
 * Fonctions mathématiques et théorie musicale.
 */

runTest("Mathématiques", "La4 = 440 Hz", () => {
  assertClose(midiToFrequency(69), 440, 1e-10);
});

runTest("Mathématiques", "La3 = 220 Hz", () => {
  assertClose(midiToFrequency(57), 220, 1e-10);
});

runTest("Mathématiques", "Do4", () => {
  assertClose(
    midiToFrequency(60),
    261.625565,
    0.0001
  );
});

runTest("Mathématiques", "Conversion 440 Hz vers MIDI", () => {
  assertClose(frequencyToMidi(440), 69, 1e-10);
});

runTest("Mathématiques", "Accordage 442 Hz", () => {
  assertClose(midiToFrequency(69, 442), 442, 1e-10);
});

runTest("Mathématiques", "Conversion réversible MIDI", () => {
  for (let midi = 0; midi <= 127; midi++) {
    const frequency = midiToFrequency(midi);

    assertClose(
      frequencyToMidi(frequency),
      midi,
      1e-9
    );
  }
});

runTest("Mathématiques", "RMS d'un signal constant", () => {
  const signal = new Float32Array(1024);

  signal.fill(0.5);

  assertClose(calculateRMS(signal), 0.5, 1e-12);
});

runTest("Mathématiques", "Amplitude 1 = 0 dBFS", () => {
  assertClose(amplitudeToDb(1), 0, 1e-12);
});

runTest("Notation", "Notation internationale", () => {
  assert.equal(noteName(0), "C");
  assert.equal(noteName(9), "A");
  assert.equal(noteName(11), "B");
});

runTest("Notation", "Notation française", () => {
  assert.equal(noteName(0, true), "Do");
  assert.equal(noteName(2, true), "Ré");
  assert.equal(noteName(9, true), "La");
  assert.equal(noteName(11, true), "Si");
});

runTest("Notation", "Nom d'accord français", () => {
  assert.equal(
    chordName(getChordTemplate("Am7"), true),
    "Lam7"
  );
});

runTest("Notation", "Notes de Do majeur", () => {
  assert.deepEqual(
    chordNotes(getChordTemplate("C"), true),
    ["Do", "Mi", "Sol"]
  );
});

/*
 * Validation des paramètres.
 */

runTest("Validation", "FFT non puissance de deux", () => {
  assert.throws(() => new FFT(1000));
});

runTest("Validation", "Fréquence négative", () => {
  assert.throws(() => frequencyToMidi(-10));
});

runTest("Validation", "Accordage nul", () => {
  assert.throws(() => midiToFrequency(60, 0));
});

runTest("Validation", "Échantillonnage invalide", () => {
  assert.throws(
    () => new ChordEngine({ sampleRate: 0 })
  );
});

runTest("Validation", "Fenêtre incorrecte", () => {
  assert.throws(
    () => engine.analyze(new Float32Array(100))
  );
});

runTest("Validation", "Chromagramme incorrect", () => {
  assert.throws(
    () => engine.classify(new Float64Array(8))
  );
});

runTest("Validation", "Échantillon non fini", () => {
  const signal = new Float32Array(FFT_SIZE);

  signal[10] = Number.NaN;

  assert.throws(() => engine.analyze(signal));
});

runTest("Validation", "Stabilisation invalide", () => {
  assert.throws(() => new ChordStabilizer(0, 4));
});

/*
 * FFT et extraction fréquentielle.
 */

runTest("FFT", "FFT du silence", () => {
  const fft = new FFT(FFT_SIZE);
  const spectrum = fft.transform(new Float32Array(FFT_SIZE));

  for (const magnitude of spectrum) {
    assert.equal(magnitude, 0);
  }
});

runTest("FFT", "Fréquence exactement centrée sur un bin", () => {
  const fft = new FFT(FFT_SIZE);
  const signal = new Float32Array(FFT_SIZE);

  const targetBin = 75;

  for (let i = 0; i < FFT_SIZE; i++) {
    signal[i] = Math.sin(
      2 * Math.PI * targetBin * i / FFT_SIZE
    );
  }

  const spectrum = fft.transform(signal);

  let maximumIndex = 0;

  for (let i = 1; i < spectrum.length; i++) {
    if (spectrum[i] > spectrum[maximumIndex]) {
      maximumIndex = i;
    }
  }

  assert.equal(maximumIndex, targetBin);
  assertClose(spectrum[targetBin], 1, 0.001);
});

runTest("FFT", "Interpolation de La4", () => {
  const signal = synthesize([69], {
    sampleRate: SAMPLE_RATE,
    length: FFT_SIZE
  });

  const spectrum = engine.fft.transform(signal);
  const peaks = engine.extractPeaks(spectrum);

  assert.ok(peaks.length > 0);

  peaks.sort((a, b) => b.amplitude - a.amplitude);

  assertClose(peaks[0].frequency, 440, 0.5);

  return {
    detectedFrequency: peaks[0].frequency
  };
});

/*
 * Dictionnaire des accords.
 */

runTest("Dictionnaire", "20 familles d'accords", () => {
  assert.equal(CHORD_TYPES.length, 20);
});

runTest("Dictionnaire", "240 profils nominaux", () => {
  assert.equal(TEMPLATES.length, 240);
});

runTest("Dictionnaire", "Identifiants uniques", () => {
  const ids = new Set(
    TEMPLATES.map(template => template.id)
  );

  assert.equal(ids.size, TEMPLATES.length);
});

runTest("Dictionnaire", "Chaque accord contient sa fondamentale", () => {
  for (const template of TEMPLATES) {
    assert.ok(template.notes.includes(template.root));
  }
});

runTest("Dictionnaire", "Équivalence C6 et Am7", () => {
  const c6 = getChordTemplate("C6");
  const am7 = getChordTemplate("Am7");

  assert.equal(c6.signature, am7.signature);
});

runTest("Dictionnaire", "Équivalence Csus2 et Gsus4", () => {
  const first = getChordTemplate("Csus2");
  const second = getChordTemplate("Gsus4");

  assert.equal(first.signature, second.signature);
});

/*
 * Tests de classification des 240 profils idéaux.
 */

for (const template of TEMPLATES) {
  runTest(
    "Classification idéale",
    template.id,
    () => {
      const chroma = new Float64Array(12);

      for (const pc of template.notes) {
        chroma[pc] = 1;
      }

      const result = engine.classify(chroma);

      assert.ok(result.chord);

      assert.equal(
        pitchClassSignature(result.chord.notes),
        template.signature
      );

      assertClose(result.score, 1, 1e-10);

      return {
        expected: template.id,
        detected: result.chord.id
      };
    }
  );
}

/*
 * Tests audio des 240 profils nominaux.
 *
 * Les profils acoustiquement équivalents sont acceptés.
 */

for (const template of TEMPLATES) {
  const rootMidi = 60 + template.root;

  const notes = template.intervals.map(
    interval => rootMidi + interval
  );

  verifyEquivalentAudio(
    "Audio 240 profils",
    template.id,
    notes,
    template
  );
}

/*
 * Tests de rejet.
 */

verifyAudio(
  "Rejet",
  "Silence",
  [],
  [null]
);

verifyAudio(
  "Rejet",
  "Note isolée La4",
  [69],
  [null]
);

verifyAudio(
  "Rejet",
  "Note isolée Do3",
  [48],
  [null]
);

verifyAudio(
  "Rejet",
  "Quinte isolée",
  [60, 67],
  [null]
);

verifyAudio(
  "Rejet",
  "Tierce isolée",
  [60, 64],
  [null]
);

verifyAudio(
  "Rejet",
  "Bruit seul",
  [],
  [null],
  { noise: 0.02 }
);

verifyAudio(
  "Rejet",
  "Signal très faible",
  [60, 64, 67],
  [null],
  { amplitude: 0.00001 }
);

verifyAudio(
  "Rejet",
  "Do3 avec harmoniques",
  [48],
  [null],
  {
    partials: [1, 0.45, 0.30, 0.20, 0.16, 0.10]
  }
);

verifyAudio(
  "Rejet",
  "La2 avec harmoniques",
  [45],
  [null],
  {
    partials: [1, 0.50, 0.30, 0.20, 0.15, 0.10]
  }
);

/*
 * Triades dans plusieurs registres.
 */

for (const base of [48, 60, 72]) {
  for (let root = 0; root < 12; root++) {
    const midi = base + root;

    verifyAudio(
      "Registres majeurs",
      `${NOTES[root]} MIDI ${midi}`,
      [midi, midi + 4, midi + 7],
      [NOTES[root]]
    );

    verifyAudio(
      "Registres mineurs",
      `${NOTES[root]}m MIDI ${midi}`,
      [midi, midi + 3, midi + 7],
      [NOTES[root] + "m"]
    );
  }
}

/*
 * Voicings et renversements.
 *
 * Cette version vérifie la famille harmonique,
 * pas l'identification de la basse.
 */

verifyAudio(
  "Voicings",
  "Do majeur ouvert guitare",
  [48, 52, 55, 60, 64],
  ["C"]
);

verifyAudio(
  "Voicings",
  "La mineur ouvert guitare",
  [45, 52, 57, 60, 64],
  ["Am"]
);

verifyAudio(
  "Voicings",
  "Do majeur premier renversement",
  [52, 55, 60],
  ["C"]
);

verifyAudio(
  "Voicings",
  "Do majeur deuxième renversement",
  [55, 60, 64],
  ["C"]
);

verifyAudio(
  "Voicings",
  "Do majeur position ouverte piano",
  [48, 55, 64],
  ["C"]
);

verifyAudio(
  "Voicings",
  "Do majeur avec octaves",
  [48, 60, 64, 67, 72],
  ["C"]
);

/*
 * Accords enrichis sélectionnés.
 */

verifyAudio(
  "Extensions",
  "G7",
  [55, 59, 62, 65],
  ["G7"]
);

verifyAudio(
  "Extensions",
  "Cmaj7",
  [60, 64, 67, 71],
  ["Cmaj7"]
);

verifyAudio(
  "Extensions",
  "Cadd9",
  [48, 52, 55, 62],
  ["Cadd9"]
);

verifyAudio(
  "Extensions",
  "Cmaj9",
  [48, 52, 55, 59, 62],
  ["Cmaj9"]
);

verifyAudio(
  "Ambiguïtés",
  "Am7 et C6",
  [57, 60, 64, 67],
  ["Am7", "C6"]
);

verifyAudio(
  "Ambiguïtés",
  "Dm7 et F6",
  [50, 53, 57, 60],
  ["Dm7", "F6"]
);

verifyAudio(
  "Ambiguïtés",
  "Csus2 et Gsus4",
  [60, 62, 67],
  ["Csus2", "Gsus4"]
);

verifyAudio(
  "Ambiguïtés",
  "Caug",
  [60, 64, 68],
  ["Caug", "Eaug", "G#aug"]
);

verifyAudio(
  "Ambiguïtés",
  "Cdim7",
  [60, 63, 66, 69],
  ["Cdim7", "D#dim7", "F#dim7", "Adim7"]
);

/*
 * Timbres synthétiques.
 */

verifyAudio(
  "Harmoniques",
  "Do majeur avec harmoniques",
  [48, 52, 55],
  ["C"],
  {
    partials: [1, 0.45, 0.25, 0.18, 0.10]
  }
);

verifyAudio(
  "Harmoniques",
  "La mineur avec harmoniques",
  [45, 48, 52],
  ["Am"],
  {
    partials: [1, 0.50, 0.33, 0.20, 0.15]
  }
);

verifyAudio(
  "Harmoniques",
  "Mi mineur avec harmoniques",
  [52, 55, 59],
  ["Em"],
  {
    partials: [1, 0.40, 0.25, 0.15]
  }
);

/*
 * Bruit synthétique déterministe.
 */

for (const noise of [0.005, 0.01, 0.02, 0.05]) {
  verifyAudio(
    "Bruit",
    `Do majeur bruit ${noise}`,
    [60, 64, 67],
    ["C"],
    { noise }
  );

  verifyAudio(
    "Bruit",
    `Mi mineur bruit ${noise}`,
    [52, 55, 59],
    ["Em"],
    { noise }
  );
}

/*
 * Accordages.
 */

for (const tuning of [438, 440, 442]) {
  verifyAudio(
    "Accordage",
    `Do majeur La=${tuning} Hz`,
    [60, 64, 67],
    ["C"],
    { tuning }
  );
}

runTest(
  "Échantillonnage",
  "Détection à 44100 Hz",
  () => {
    const localEngine = new ChordEngine({
      sampleRate: 44100,
      fftSize: FFT_SIZE
    });

    const signal = synthesize(
      [60, 64, 67],
      {
        sampleRate: 44100,
        length: FFT_SIZE
      }
    );

    const result = localEngine.analyze(signal);

    assert.equal(result.chord?.id, "C");
  }
);

/*
 * Tests unitaires de stabilisation.
 */

runTest(
  "Stabilisation",
  "Confirmation après trois observations",
  () => {
    const stabilizer = new ChordStabilizer(3, 4);
    const c = getChordTemplate("C");

    assert.equal(stabilizer.update({ chord: c }), null);
    assert.equal(stabilizer.update({ chord: c }), null);
    assert.equal(stabilizer.update({ chord: c }).id, "C");
  }
);

runTest(
  "Stabilisation",
  "Rejet d'un changement parasite",
  () => {
    const stabilizer = new ChordStabilizer(3, 4);

    const c = getChordTemplate("C");
    const g = getChordTemplate("G");

    const sequence = [
      c, c, c,
      g,
      c,
      g, g, g,
      null, null, null, null
    ];

    const expected = [
      null, null, "C",
      "C",
      "C",
      "C", "C", "G",
      "G", "G", "G", null
    ];

    const actual = sequence.map(
      chord => stabilizer.update({ chord })?.id ?? null
    );

    assert.deepEqual(actual, expected);

    return { expected, actual };
  }
);

runTest(
  "Stabilisation",
  "Réinitialisation",
  () => {
    const stabilizer = new ChordStabilizer(1, 2);

    stabilizer.update({
      chord: getChordTemplate("C")
    });

    stabilizer.reset();

    assert.equal(stabilizer.current, null);
    assert.equal(stabilizer.pending, null);
    assert.equal(stabilizer.pendingCount, 0);
    assert.equal(stabilizer.missingCount, 0);
  }
);

/*
 * Transitions audio synthétiques.
 */

function testTransition(label, firstChord, secondChord) {
  runTest("Transitions", label, () => {
    const segmentLength = SAMPLE_RATE;

    const first = synthesize(
      firstChord.notes,
      {
        sampleRate: SAMPLE_RATE,
        length: segmentLength,
        seed: 12345
      }
    );

    const second = synthesize(
      secondChord.notes,
      {
        sampleRate: SAMPLE_RATE,
        length: segmentLength,
        seed: 67890
      }
    );

    const audio = new Float32Array(segmentLength * 2);

    audio.set(first, 0);
    audio.set(second, segmentLength);

    const stabilizer = new ChordStabilizer(3, 4);

    const changes = [];

    let previous = null;
    let sawFirst = false;
    let secondDetection = null;

    for (
      let end = FFT_SIZE;
      end <= audio.length;
      end += HOP_SIZE
    ) {
      const frame = audio.subarray(
        end - FFT_SIZE,
        end
      );

      const observation = engine.analyze(frame);

      const stable = stabilizer.update(
        observation
      )?.id ?? null;

      if (stable !== previous) {
        changes.push({
          timeMs: 1000 * end / SAMPLE_RATE,
          chord: stable
        });

        previous = stable;
      }

      if (end <= segmentLength && stable === firstChord.id) {
        sawFirst = true;
      }

      if (
        end >= segmentLength &&
        stable === secondChord.id &&
        secondDetection === null
      ) {
        secondDetection = end;
      }
    }

    const delayMs = secondDetection === null
      ? null
      : 1000 * (secondDetection - segmentLength) /
        SAMPLE_RATE;

    const transition = {
      label,
      sawFirst,
      delayMs,
      changes
    };

    transitions.push(transition);

    assert.ok(
      sawFirst,
      `Premier accord non confirmé : ${firstChord.id}`
    );

    assert.notEqual(
      secondDetection,
      null,
      `Deuxième accord non confirmé : ${secondChord.id}`
    );

    return transition;
  });
}

testTransition(
  "C vers G",
  { id: "C", notes: [60, 64, 67] },
  { id: "G", notes: [55, 59, 62] }
);

testTransition(
  "G vers Am",
  { id: "G", notes: [55, 59, 62] },
  { id: "Am", notes: [57, 60, 64] }
);

testTransition(
  "Am vers F",
  { id: "Am", notes: [57, 60, 64] },
  { id: "F", notes: [53, 57, 60] }
);

testTransition(
  "F vers C",
  { id: "F", notes: [53, 57, 60] },
  { id: "C", notes: [60, 64, 67] }
);

/*
 * Calcul des statistiques.
 */

const groups = new Map();

for (const test of tests) {
  if (!groups.has(test.group)) {
    groups.set(test.group, {
      category: test.group,
      total: 0,
      passed: 0,
      failed: 0
    });
  }

  const group = groups.get(test.group);

  group.total++;

  if (test.passed) {
    group.passed++;
  } else {
    group.failed++;
  }
}

const summary = Array.from(groups.values()).map(group => ({
  categorie: group.category,
  tests: group.total,
  reussis: group.passed,
  echecs: group.failed,
  taux: (
    100 * group.passed / group.total
  ).toFixed(2) + "%"
}));

console.log("RÉSULTATS PAR CATÉGORIE");
console.log("");

console.table(summary);

const failures = tests.filter(test => !test.passed);
const passed = tests.length - failures.length;

if (failures.length > 0) {
  console.log("");
  console.log("DÉTAIL DES ÉCHECS");
  console.log("");

  for (const failure of failures) {
    console.log(
      `[ÉCHEC] ${failure.group} : ${failure.label}`
    );

    console.log(failure.error);
    console.log("");
  }
}

console.log("");
console.log("TRANSITIONS AUDIO SYNTHÉTIQUES");
console.log("");

console.table(
  transitions.map(transition => ({
    transition: transition.label,
    premierAccordDetecte: transition.sawFirst,
    delaiAlgorithmiqueMs:
      transition.delayMs === null
        ? "Non détecté"
        : transition.delayMs.toFixed(2),
    changements: transition.changes
      .map(change => change.chord ?? "Silence")
      .join(" -> ")
  }))
);

/*
 * Microbenchmark DSP.
 */

function benchmarkDSP() {
  const benchmarkSignal = synthesize(
    [48, 52, 55, 59],
    {
      sampleRate: SAMPLE_RATE,
      length: FFT_SIZE,
      partials: [1, 0.40, 0.20, 0.15],
      noise: 0.005
    }
  );

  const warmupIterations = 100;
  const iterations = 1000;

  for (let i = 0; i < warmupIterations; i++) {
    engine.analyze(benchmarkSignal);
  }

  const durations = [];

  const memoryBefore = process.memoryUsage();
  const cpuBefore = process.cpuUsage();

  const start = performance.now();

  for (let i = 0; i < iterations; i++) {
    const before = performance.now();

    engine.analyze(benchmarkSignal);

    durations.push(performance.now() - before);
  }

  const elapsed = performance.now() - start;

  const cpu = process.cpuUsage(cpuBefore);
  const memoryAfter = process.memoryUsage();

  durations.sort((a, b) => a - b);

  const percentile = p => durations[
    Math.floor((durations.length - 1) * p)
  ];

  const mean =
    durations.reduce((sum, value) => sum + value, 0) /
    durations.length;

  return {
    iterations,
    meanMs: mean,
    medianMs: percentile(0.50),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    maximumMs: durations[durations.length - 1],
    elapsedMs: elapsed,
    cpuUserMs: cpu.user / 1000,
    cpuSystemMs: cpu.system / 1000,
    rssBeforeMiB: memoryBefore.rss / 1048576,
    rssAfterMiB: memoryAfter.rss / 1048576,
    heapUsedMiB: memoryAfter.heapUsed / 1048576,
    frameWindowMs: 1000 * FFT_SIZE / SAMPLE_RATE,
    frameHopMs: 1000 * HOP_SIZE / SAMPLE_RATE
  };
}

console.log("");
console.log("MICROBENCHMARK DSP");
console.log("");

const benchmark = benchmarkDSP();

console.table(
  Object.entries(benchmark).map(([metric, value]) => ({
    mesure: metric,
    valeur: Number.isInteger(value)
      ? value
      : Number(value.toFixed(4))
  }))
);

const globalSummary = {
  total: tests.length,
  passed,
  failed: failures.length,
  successRate: 100 * passed / tests.length
};

console.log("");
console.log("==============================================");
console.log("RÉSULTAT GLOBAL");
console.log("==============================================");

console.log("Tests exécutés :", globalSummary.total);
console.log("Tests réussis :", globalSummary.passed);
console.log("Échecs :", globalSummary.failed);

console.log(
  "Taux de réussite de la suite :",
  globalSummary.successRate.toFixed(2) + "%"
);

console.log("");
console.log(
  "Ce taux concerne uniquement les tests de cette suite."
);

console.log(
  "Il ne représente pas la précision sur des instruments réels."
);

console.log(
  "La mémoire mesurée inclut le processus Node.js."
);

console.log(
  "Les délais de transition sont algorithmiques et synthétiques."
);

console.log(
  "Ils ne mesurent pas la latence physique microphone-écran."
);

if (produceReport) {
  const report = {
    project: "ISAQUITO SMART CHORDS",
    version: VERSION,
    timestamp: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch
    },
    dsp: {
      sampleRate: SAMPLE_RATE,
      fftSize: FFT_SIZE,
      hopSize: HOP_SIZE
    },
    summary: globalSummary,
    categories: summary,
    tests,
    transitions,
    benchmark
  };

  writeFileSync(
    "test-results.json",
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("");
  console.log("Rapport enregistré : test-results.json");
}

if (failures.length > 0) {
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}

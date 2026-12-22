import assert from "node:assert/strict";

import {
  synthesize
} from "./dsp.mjs";

import {
  formatTime,
  findSegmentIndex,
  analyzeTrack,
  exportCSV
} from "./file-analysis.mjs";

let passed = 0;
let failed = 0;

function test(name, callback) {
  try {
    callback();

    passed++;

    console.log("[OK]", name);
  } catch (error) {
    failed++;

    console.error("[ÉCHEC]", name);
    console.error(error.message);
  }
}

const mockSegments = [
  {
    id: "C",
    start: 0,
    end: 2,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  },
  {
    id: "G",
    start: 2,
    end: 4,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  },
  {
    id: "Am",
    start: 4,
    end: 6,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  },
  {
    id: "F",
    start: 6,
    end: 8,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  }
];

console.log("");
console.log("ISAQUITO SMART CHORDS");
console.log("Tests de l'analyse des fichiers audio");
console.log("");

test("Formatage 65 secondes", () => {
  assert.equal(formatTime(65), "01:05");
});

test("Formatage une heure", () => {
  assert.equal(formatTime(3600), "01:00:00");
});

test("Début du premier accord", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 0),
    0
  );
});

test("Position au milieu du premier accord", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 1.5),
    0
  );
});

test("Transition exacte C vers G", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 2),
    1
  );
});

test("Position dans Am", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 5.2),
    2
  );
});

test("Position dans F", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 7.9),
    3
  );
});

test("Fin de la musique", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 8),
    -1
  );
});

test("Temps négatif", () => {
  assert.equal(
    findSegmentIndex(mockSegments, -1),
    -1
  );
});

test("Chronologie vide", () => {
  assert.equal(
    findSegmentIndex([], 0),
    -1
  );
});

test("Exportation CSV", () => {
  const csv = exportCSV(mockSegments);

  assert.ok(csv.includes("start_seconds"));
  assert.ok(csv.includes("Am"));

  assert.equal(csv.split("\r\n").length, 5);
});

test("Fichier vide", () => {
  const result = analyzeTrack(
    new Float32Array(0),
    48000
  );

  assert.deepEqual(result, []);
});

test("Fichier silencieux", () => {
  const result = analyzeTrack(
    new Float32Array(48000),
    48000
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].id, "N");
  assert.equal(result[0].start, 0);
  assert.equal(result[0].end, 1);
});

const sampleRate = 48000;

const progression = [
  { id: "C", notes: [60, 64, 67] },
  { id: "G", notes: [55, 59, 62] },
  { id: "Am", notes: [57, 60, 64] },
  { id: "F", notes: [53, 57, 60] }
];

const segmentSamples = 2 * sampleRate;

const fullSignal = new Float32Array(
  progression.length * segmentSamples
);

for (let i = 0; i < progression.length; i++) {
  const audio = synthesize(
    progression[i].notes,
    {
      sampleRate,
      length: segmentSamples,
      seed: 100 + i
    }
  );

  fullSignal.set(
    audio,
    i * segmentSamples
  );
}

const progressValues = [];

let detected = [];

test("Analyse de la progression synthétique", () => {
  detected = analyzeTrack(
    fullSignal,
    sampleRate,
    {
      fftSize: 8192,
      hopSize: 2048,
      stability: 3
    },
    progress => {
      progressValues.push(progress);
    }
  );

  assert.ok(detected.length >= 4);
});

test("Progression d'analyse jusqu'à 100 %", () => {
  assert.equal(progressValues.at(-1), 100);

  for (let i = 1; i < progressValues.length; i++) {
    assert.ok(
      progressValues[i] >= progressValues[i - 1]
    );
  }
});

test("Chronologie continue", () => {
  assert.ok(detected.length > 0);

  assert.equal(detected[0].start, 0);

  for (let i = 1; i < detected.length; i++) {
    assert.ok(
      Math.abs(
        detected[i - 1].end -
        detected[i].start
      ) < 0.000001
    );
  }

  assert.equal(detected.at(-1).end, 8);
});

for (let i = 0; i < progression.length; i++) {
  const reference = progression[i];

  test(
    "Synchronisation audio : " + reference.id,
    () => {
      const position = i * 2 + 1;

      const index = findSegmentIndex(
        detected,
        position
      );

      assert.ok(index >= 0);

      assert.equal(
        detected[index].id,
        reference.id
      );
    }
  );
}

console.log("");
console.log("Chronologie calculée :");

console.table(
  detected.map(segment => ({
    accord: segment.id,
    debut: segment.start.toFixed(3),
    fin: segment.end.toFixed(3),
    duree: segment.duration.toFixed(3),
    similarite: segment.meanScore.toFixed(3)
  }))
);

console.log("");
console.log("Tests réussis :", passed);
console.log("Tests échoués :", failed);

if (failed > 0) {
  process.exitCode = 1;
}

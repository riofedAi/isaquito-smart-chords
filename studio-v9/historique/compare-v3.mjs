/*
 * ISAQUITO SMART CHORDS
 * Comparateur expérimental A/B
 */

import {
  readFileSync,
  writeFileSync,
  existsSync
} from "node:fs";

import {
  resolve
} from "node:path";

import {
  performance
} from "node:perf_hooks";

import {
  HARMONIC_VERSION,
  PRESETS,
  analyzeDiagnosticFrames,
  summarizeFrames
} from "./harmonic-v3.mjs";

const input = process.argv[2] ??
  "isaquito-diagnostic.json";

const inputPath = resolve(input);

if (!existsSync(inputPath)) {
  console.error("");
  console.error(
    "Fichier de diagnostic introuvable :"
  );

  console.error(inputPath);

  console.error("");
  console.error(
    "Télécharge le JSON depuis diagnostic.html."
  );

  process.exit(1);
}

const content = readFileSync(
  inputPath,
  "utf8"
).replace(/^\uFEFF/, "");

const diagnostic = JSON.parse(content);

if (
  !Array.isArray(diagnostic.frames) ||
  diagnostic.frames.length === 0
) {
  console.error(
    "Le fichier ne contient pas les fenêtres audio."
  );

  console.error(
    "Utilise le JSON de diagnostic.html, " +
    "pas l'export des accords du lecteur."
  );

  process.exit(1);
}

for (const frame of diagnostic.frames) {
  if (
    !Array.isArray(frame.chroma) ||
    frame.chroma.length !== 12 ||
    !frame.chroma.every(Number.isFinite) ||
    !Number.isFinite(frame.time) ||
    !Number.isFinite(frame.db)
  ) {
    throw new Error(
      "Fenêtre de diagnostic invalide."
    );
  }
}

const frames = diagnostic.frames;

const sampleRate = diagnostic.sampleRate;

const hopSize = diagnostic.hopSize ?? 2048;

const endTime = diagnostic.end ??
  (
    frames.at(-1).time +
    hopSize / sampleRate
  );

console.log("");

console.log(
  "=============================================="
);

console.log(
  "       ISAQUITO HARMONIC ENGINE V3"
);

console.log(
  "=============================================="
);

console.log("");

console.log(
  "Version :",
  HARMONIC_VERSION
);

console.log(
  "Fenêtres analysées :",
  frames.length
);

console.log(
  "Échantillonnage :",
  sampleRate
);

console.log(
  "Début :",
  diagnostic.start
);

console.log(
  "Fin :",
  endTime
);

console.log("");

const results = {};

results.original = {
  summary: summarizeFrames(
    frames,
    endTime
  ),

  elapsedMs: null
};

for (const preset of Object.keys(PRESETS)) {
  console.log(
    "Analyse du profil :",
    preset
  );

  const before = performance.now();

  const observations = analyzeDiagnosticFrames(
    frames,
    {
      sampleRate,
      hopSize,
      silenceDb:
        diagnostic.silenceDb ?? -55,
      preset
    }
  );

  const elapsedMs =
    performance.now() - before;

  const summary = summarizeFrames(
    observations,
    endTime
  );

  results[preset] = {
    settings: PRESETS[preset],
    elapsedMs,
    summary,
    observations
  };
}

console.log("");

console.log(
  "COMPARAISON DES MOTEURS"
);

console.log("");

const comparison = [];

for (const [name, result] of Object.entries(results)) {
  const summary = result.summary;

  comparison.push({
    moteur: name,

    couverture:
      summary.coverage.toFixed(2) + "%",

    avecAccord:
      summary.recognized,

    sansAccord:
      summary.unknown,

    accordsDistincts:
      summary.distinctChordCount,

    segmentsAccords:
      summary.chordSegmentCount,

    segmentsCourts:
      summary.shortSegmentCount,

    quintesDetectees:
      name === "original"
        ? "Non mesuré"
        : summary.intervalFrames,

    calculMs:
      result.elapsedMs === null
        ? "Déjà calculé"
        : result.elapsedMs.toFixed(2)
  });
}

console.table(comparison);

for (const [name, result] of Object.entries(results)) {
  console.log("");

  console.log(
    "=============================================="
  );

  console.log(
    "PROFIL :",
    name.toUpperCase()
  );

  console.log(
    "=============================================="
  );

  const ranking = Object.entries(
    result.summary.counts
  ).sort(
    (a, b) => b[1] - a[1]
  );

  console.log("");
  console.log("Répartition des accords :");

  console.table(
    ranking.slice(0, 15).map(
      ([id, count]) => ({
        accord: id,
        fenetres: count,

        proportion:
          (
            100 * count /
            result.summary.frameCount
          ).toFixed(2) + "%"
      })
    )
  );

  console.log("");
  console.log("Chronologie complète :");

  console.table(
    result.summary.segments.map(
      segment => ({
        debut: segment.start.toFixed(2),
        fin: segment.end.toFixed(2),
        duree: segment.duration.toFixed(2),
        accord: segment.id
      })
    )
  );
}

console.log("");

console.log(
  "COMPARAISON PAR DEMI-SECONDE"
);

console.log("");

function findFrame(observations, time) {
  if (!observations.length) {
    return null;
  }

  const first = observations[0].time;

  const index = Math.round(
    (time - first) *
    sampleRate / hopSize
  );

  if (
    index < 0 ||
    index >= observations.length
  ) {
    return null;
  }

  return observations[index];
}

const timeline = [];

const startTime =
  diagnostic.start ?? frames[0].time;

for (
  let time = startTime;
  time < endTime;
  time += 0.5
) {
  const row = {
    seconde: time.toFixed(2),

    original:
      findFrame(frames, time)?.stable ??
      "N"
  };

  for (const preset of Object.keys(PRESETS)) {
    const current = findFrame(
      results[preset].observations,
      time
    );

    row[preset] =
      current?.stable ?? "N";
  }

  timeline.push(row);
}

console.table(timeline);

const output = {
  application: "ISAQUITO SMART CHORDS",

  version: HARMONIC_VERSION,

  generatedAt: new Date().toISOString(),

  sampleRate,
  hopSize,

  start: startTime,
  end: endTime,

  comparison,
  timeline,
  results
};

writeFileSync(
  "comparison-v3.json",

  JSON.stringify(
    output,
    null,
    2
  ),

  "utf8"
);

console.log("");

console.log(
  "Rapport enregistré : comparison-v3.json"
);

console.log("");

console.log(
  "IMPORTANT : la couverture mesure la proportion"
);

console.log(
  "de fenêtres avec un accord proposé."
);

console.log(
  "Elle ne mesure pas la justesse musicale."
);

console.log(
  "Aucune transcription de référence n'a été fournie."
);

console.log(
  "Les chromagrammes du diagnostic sont arrondis."
);

console.log("");

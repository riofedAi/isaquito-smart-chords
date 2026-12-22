/*
 * ISAQUITO SMART CHORDS
 * Harmonic Engine V3 - expérimentation A
 *
 * Classification après agrégation temporelle.
 * Aucun module externe.
 */

import {
  TEMPLATES,
  ChordStabilizer
} from "./dsp.mjs";

export const HARMONIC_VERSION = "0.3.0-experimental-A";

export const PRESETS = {
  short: {
    contextMs: 350,
    activeThreshold: 0.18,
    compression: 0.80,
    minimumScore: 0.74,
    transitionFrames: 3,
    releaseFrames: 5
  },

  balanced: {
    contextMs: 650,
    activeThreshold: 0.16,
    compression: 0.75,
    minimumScore: 0.74,
    transitionFrames: 3,
    releaseFrames: 6
  },

  extended: {
    contextMs: 950,
    activeThreshold: 0.15,
    compression: 0.75,
    minimumScore: 0.74,
    transitionFrames: 3,
    releaseFrames: 7
  }
};

const PENALTIES = {
  "": 0,
  "m": 0,

  "dim": 0.015,
  "aug": 0.015,

  "sus2": 0.020,
  "sus4": 0.020,

  "7": 0.035,
  "maj7": 0.035,
  "m7": 0.035,

  "mMaj7": 0.045,
  "dim7": 0.040,
  "m7b5": 0.040,

  "6": 0.040,
  "m6": 0.040,

  "add9": 0.045,
  "madd9": 0.045,

  "9": 0.070,
  "maj9": 0.070,
  "m9": 0.070,

  "7sus4": 0.045
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isSilent(frame, silenceDb) {
  return (
    !frame ||
    frame.state === "silence" ||
    frame.reason === "SILENCE" ||
    frame.db < silenceDb
  );
}

export function aggregateChroma(
  frames,
  center,
  radius,
  options
) {
  const chroma = new Float64Array(12);
  const persistence = new Float64Array(12);

  const silenceDb = options.silenceDb ?? -55;

  if (!frames[center]) {
    return {
      chroma,
      persistence,
      weight: 0,
      observations: 0
    };
  }

  let totalWeight = 0;
  let observations = 0;

  const first = Math.max(0, center - radius);

  const last = Math.min(
    frames.length - 1,
    center + radius
  );

  const sigma = Math.max(1, radius * 0.65);

  for (let index = first; index <= last; index++) {
    const frame = frames[index];

    if (
      isSilent(frame, silenceDb) ||
      !frame.chroma ||
      frame.chroma.length !== 12
    ) {
      continue;
    }

    const distance = index - center;

    const timeWeight = Math.exp(
      -0.5 * Math.pow(distance / sigma, 2)
    );

    const signalWeight = clamp(
      (frame.db - silenceDb) / 20,
      0.15,
      1
    );

    const weight = timeWeight * signalWeight;

    for (let pc = 0; pc < 12; pc++) {
      const value = clamp(
        Number(frame.chroma[pc]) || 0,
        0,
        1
      );

      chroma[pc] += value * weight;

      if (value >= 0.12) {
        persistence[pc] += weight;
      }
    }

    totalWeight += weight;
    observations++;
  }

  if (totalWeight <= 0) {
    return {
      chroma,
      persistence,
      weight: 0,
      observations
    };
  }

  let maximum = 0;

  for (let pc = 0; pc < 12; pc++) {
    chroma[pc] /= totalWeight;
    persistence[pc] /= totalWeight;

    maximum = Math.max(maximum, chroma[pc]);
  }

  if (maximum < 1e-9) {
    return {
      chroma,
      persistence,
      weight: totalWeight,
      observations
    };
  }

  for (let pc = 0; pc < 12; pc++) {
    const normalized = chroma[pc] / maximum;

    const persistenceWeight =
      0.65 + 0.35 * persistence[pc];

    chroma[pc] =
      Math.pow(normalized, options.compression) *
      persistenceWeight;
  }

  const finalMaximum = Math.max(...chroma);

  if (finalMaximum > 0) {
    for (let pc = 0; pc < 12; pc++) {
      chroma[pc] /= finalMaximum;
    }
  }

  return {
    chroma,
    persistence,
    weight: totalWeight,
    observations
  };
}

export function detectFifth(
  chroma,
  activeThreshold = 0.20
) {
  const active = [];

  for (let pc = 0; pc < 12; pc++) {
    if (chroma[pc] >= activeThreshold) {
      active.push(pc);
    }
  }

  if (active.length !== 2) {
    return null;
  }

  const [a, b] = active;

  if ((a + 7) % 12 === b) {
    return {
      root: a,
      fifth: b,
      type: "perfect-fifth"
    };
  }

  if ((b + 7) % 12 === a) {
    return {
      root: b,
      fifth: a,
      type: "perfect-fifth"
    };
  }

  return null;
}

export function classifyAggregatedChroma(
  chroma,
  options
) {
  const threshold = options.activeThreshold;

  const active = [];

  let normSquared = 0;

  for (let pc = 0; pc < 12; pc++) {
    const value = chroma[pc];

    normSquared += value * value;

    if (value >= threshold) {
      active.push(pc);
    }
  }

  const emptyResult = {
    chord: null,
    score: 0,
    margin: 0,
    alternatives: [],
    active,
    state: "uncertain",
    interval: null
  };

  if (normSquared < 1e-12) {
    return {
      ...emptyResult,
      state: "silence"
    };
  }

  if (active.length === 1) {
    return {
      ...emptyResult,
      state: "single-note"
    };
  }

  if (active.length === 2) {
    return {
      ...emptyResult,
      state: "interval",
      interval: detectFifth(chroma, threshold)
    };
  }

  if (active.length < 3) {
    return emptyResult;
  }

  const norm = Math.sqrt(normSquared);

  const ranking = [];

  for (const template of TEMPLATES) {
    let dot = 0;
    let present = 0;
    let minimumNote = 1;

    for (const pc of template.notes) {
      const value = chroma[pc];

      dot += value;

      minimumNote = Math.min(
        minimumNote,
        value
      );

      if (value >= threshold) {
        present++;
      }
    }

    const cosine = dot / (
      norm * Math.sqrt(template.notes.length)
    );

    const coverage =
      present / template.notes.length;

    const penalty =
      PENALTIES[template.suffix] ?? 0.04;

    const rootSupport = chroma[template.root];

    const complexity = template.notes.length;

    const extensionPenalty =
      complexity >= 4 && minimumNote < 0.25
        ? 0.035
        : 0;

    const rawScore =
      0.82 * cosine +
      0.18 * coverage;

    const score = clamp(
      rawScore -
      penalty -
      extensionPenalty,
      0,
      1
    );

    ranking.push({
      ...template,
      score,
      rawScore,
      coverage,
      rootSupport,
      minimumNote
    });
  }

  ranking.sort((a, b) => b.score - a.score);

  const best = ranking[0];

  const second = ranking[1];

  const margin = Math.max(
    0,
    best.score - second.score
  );

  const accepted =
    best.score >= options.minimumScore &&
    best.coverage >= 0.75 &&
    best.rootSupport >= 0.10;

  let state = "uncertain";

  if (accepted) {
    state = margin < 0.035
      ? "ambiguous"
      : "detected";
  }

  return {
    chord: accepted ? best : null,
    score: best.score,
    margin,
    active,
    state,
    interval: null,
    alternatives: ranking.slice(0, 5)
  };
}

export function analyzeDiagnosticFrames(
  frames,
  {
    sampleRate = 48000,
    hopSize = 2048,
    silenceDb = -55,
    preset = "balanced",
    overrides = {}
  } = {}
) {
  if (!Array.isArray(frames)) {
    throw new TypeError(
      "Les observations audio doivent être un tableau."
    );
  }

  const selected = PRESETS[preset];

  if (!selected) {
    throw new RangeError(
      "Profil expérimental inconnu : " + preset
    );
  }

  const options = {
    ...selected,
    silenceDb,
    ...overrides
  };

  const hopMs = 1000 * hopSize / sampleRate;

  const radius = Math.max(
    1,
    Math.round(
      options.contextMs / (2 * hopMs)
    )
  );

  const stabilizer = new ChordStabilizer(
    options.transitionFrames,
    options.releaseFrames
  );

  const results = [];

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];

    const aggregate = aggregateChroma(
      frames,
      i,
      radius,
      options
    );

    let classification = classifyAggregatedChroma(
      aggregate.chroma,
      options
    );

    if (isSilent(frame, silenceDb)) {
      classification = {
        ...classification,
        chord: null,
        state: "silence",
        interval: null
      };

      stabilizer.reset();
    }

    const stable = stabilizer.update(
      classification
    );

    results.push({
      time: frame.time,
      db: frame.db,
      chord: classification.chord?.id ?? "N",
      stable: stable?.id ?? "N",
      state: classification.state,
      score: classification.score,
      margin: classification.margin,
      interval: classification.interval,
      active: classification.active,
      chroma: Array.from(aggregate.chroma),
      alternatives: classification.alternatives.map(
        candidate => ({
          id: candidate.id,
          score: candidate.score
        })
      )
    });
  }

  return results;
}

export function summarizeFrames(
  frames,
  endTime
) {
  const counts = {};

  const segments = [];

  let recognized = 0;
  let unknown = 0;
  let intervals = 0;

  let current = null;

  for (const frame of frames) {
    const id = frame.stable ?? "N";

    counts[id] = (counts[id] ?? 0) + 1;

    if (id === "N") {
      unknown++;
    } else {
      recognized++;
    }

    if (frame.interval) {
      intervals++;
    }

    if (!current || current.id !== id) {
      if (current) {
        current.end = frame.time;

        current.duration =
          current.end - current.start;
      }

      current = {
        id,
        start: frame.time,
        end: frame.time,
        duration: 0
      };

      segments.push(current);
    }
  }

  if (current) {
    current.end = endTime;

    current.duration = Math.max(
      0,
      endTime - current.start
    );
  }

  const chordSegments = segments.filter(
    segment => segment.id !== "N"
  );

  const shortSegments = chordSegments.filter(
    segment => segment.duration < 0.30
  );

  const recognizedDuration = chordSegments.reduce(
    (sum, segment) => sum + segment.duration,
    0
  );

  const startTime =
    frames.length > 0 ? frames[0].time : 0;

  const duration = Math.max(
    0,
    endTime - startTime
  );

  const distinctChords = Object.keys(counts).filter(
    id => id !== "N"
  );

  return {
    frameCount: frames.length,
    recognized,
    unknown,
    intervalFrames: intervals,

    coverage:
      frames.length > 0
        ? 100 * recognized / frames.length
        : 0,

    durationCoverage:
      duration > 0
        ? 100 * recognizedDuration / duration
        : 0,

    recognizedDuration,

    distinctChordCount: distinctChords.length,

    chordSegmentCount: chordSegments.length,

    shortSegmentCount: shortSegments.length,

    totalSegmentCount: segments.length,

    counts,
    segments
  };
}

import {
  ChordEngine,
  ChordStabilizer
} from "./dsp.mjs";

export function formatTime(seconds, decimals = false) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    seconds = 0;
  }

  const total = Math.floor(seconds);

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const pad = value => String(value).padStart(2, "0");

  const base = hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(secs)}`
    : `${pad(minutes)}:${pad(secs)}`;

  if (!decimals) {
    return base;
  }

  const fraction = Math.floor(
    (seconds - total) * 100
  );

  return base + "." + pad(fraction);
}

export function findSegmentIndex(segments, time) {
  if (
    !Array.isArray(segments) ||
    segments.length === 0 ||
    !Number.isFinite(time) ||
    time < 0
  ) {
    return -1;
  }

  let low = 0;
  let high = segments.length - 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const segment = segments[middle];

    if (time < segment.start) {
      high = middle - 1;
    } else if (time >= segment.end) {
      low = middle + 1;
    } else {
      return middle;
    }
  }

  return -1;
}

export function compactObservation(result, stable) {
  return {
    chord: stable,
    state: result.state,
    score: result.score,
    margin: result.margin,
    active: Array.from(result.active),
    chroma: Array.from(result.chroma),
    db: result.db,
    rms: result.rms,
    alternatives: result.alternatives.slice(0, 4)
  };
}

export function analyzeTrack(
  samples,
  sampleRate,
  options = {},
  onProgress = () => {}
) {
  if (!(samples instanceof Float32Array)) {
    throw new TypeError(
      "Le signal doit être un Float32Array."
    );
  }

  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new RangeError(
      "Fréquence d'échantillonnage invalide."
    );
  }

  if (samples.length === 0) {
    return [];
  }

  const fftSize = options.fftSize ?? 8192;
  const hopSize = options.hopSize ?? 2048;

  const stability = options.stability ?? 3;
  const release = options.release ?? 4;

  if (
    !Number.isInteger(hopSize) ||
    hopSize <= 0 ||
    hopSize > fftSize
  ) {
    throw new RangeError(
      "Avancement de fenêtre invalide."
    );
  }

  const engine = new ChordEngine({
    sampleRate,
    fftSize,
    tuning: options.tuning ?? 440,
    silenceDb: options.silenceDb ?? -55
  });

  const stabilizer = new ChordStabilizer(
    stability,
    release
  );

  const duration = samples.length / sampleRate;

  const frame = new Float32Array(fftSize);

  const half = Math.floor(fftSize / 2);

  const totalFrames = Math.ceil(
    samples.length / hopSize
  );

  const segments = [];

  let current = null;
  let previousProgress = -1;

  onProgress(0);

  for (
    let frameIndex = 0;
    frameIndex < totalFrames;
    frameIndex++
  ) {
    const center = frameIndex * hopSize;

    const begin = center - half;

    const sourceStart = Math.max(0, begin);

    const sourceEnd = Math.min(
      samples.length,
      begin + fftSize
    );

    frame.fill(0);

    if (sourceEnd > sourceStart) {
      frame.set(
        samples.subarray(sourceStart, sourceEnd),
        sourceStart - begin
      );
    }

    const result = engine.analyze(frame);

    const stable = stabilizer.update(result);

    const id = stable?.id ?? "N";

    const time = center / sampleRate;

    if (!current || current.id !== id) {
      const confirmationFrames = stable
        ? stability
        : release;

      const correctedTime = Math.max(
        0,
        time -
        (confirmationFrames - 1) *
        hopSize / sampleRate
      );

      let boundary = current
        ? Math.max(current.start, correctedTime)
        : 0;

      boundary = Math.min(boundary, duration);

      if (current) {
        current.end = boundary;
        current.duration = current.end - current.start;

        if (current.duration <= 0) {
          segments.pop();
        }
      }

      current = {
        id,
        start: boundary,
        end: duration,
        duration: duration - boundary,
        chord: stable,
        ambiguous: result.state === "ambiguous",
        observation: compactObservation(result, stable),
        frameCount: 1,
        scoreSum: stable ? result.score : 0,
        meanScore: stable ? result.score : 0
      };

      segments.push(current);
    } else {
      if (
        stable &&
        result.chord?.id === stable.id
      ) {
        current.frameCount++;

        current.scoreSum += result.score;

        current.meanScore =
          current.scoreSum / current.frameCount;

        if (
          result.score >
          current.observation.score
        ) {
          current.observation = compactObservation(
            result,
            stable
          );
        }

        if (result.state === "ambiguous") {
          current.ambiguous = true;
        }
      } else if (!stable) {
        current.frameCount++;
      }
    }

    const progress = Math.floor(
      100 * (frameIndex + 1) / totalFrames
    );

    if (progress !== previousProgress) {
      previousProgress = progress;
      onProgress(progress);
    }
  }

  if (segments.length > 0) {
    const last = segments[segments.length - 1];

    last.end = duration;
    last.duration = last.end - last.start;
  }

  for (const segment of segments) {
    delete segment.scoreSum;
  }

  return segments.filter(
    segment => segment.duration > 0
  );
}

export function exportCSV(segments) {
  const rows = [
    "start_seconds,end_seconds,duration_seconds,chord,similarity,ambiguous"
  ];

  for (const segment of segments) {
    rows.push([
      segment.start.toFixed(4),
      segment.end.toFixed(4),
      segment.duration.toFixed(4),
      segment.id,
      segment.meanScore.toFixed(5),
      segment.ambiguous ? "true" : "false"
    ].join(","));
  }

  return rows.join("\r\n");
}

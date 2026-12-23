import { analyzeV8 } from "./v8.mjs";
import { ChordEngine, NOTES, TEMPLATES, mod } from "./dsp.mjs";
import { trackBeatsAndMeter } from "./rhythm.mjs";

const KEY_PROFILES = [
  [
    "maj",
    [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  ],
  [
    "min",
    [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
  ],
];

function estimateKeyFromChroma(chromaSum) {
  const sum = chromaSum.reduce((a, b) => a + b, 0);
  if (sum <= 1e-9) return { root: 0, mode: "maj", score: 0, label: "—" };
  let best = { root: 0, mode: "maj", score: -Infinity, label: "—" };
  for (const [mode, profile] of KEY_PROFILES) {
    const meanP = profile.reduce((a, b) => a + b, 0) / 12;
    for (let r = 0; r < 12; r++) {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let i = 0; i < 12; i++) {
        const x = profile[i] - meanP;
        const y = chromaSum[(r + i) % 12] - sum / 12;
        xy += x * y;
        xx += x * x;
        yy += y * y;
      }
      const score = xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0;
      if (score > best.score) {
        best = { root: r, mode, score, label: `${NOTES[r]} ${mode}` };
      }
    }
  }
  return best;
}

// 4x box-filtered decimation (48 kHz -> 12 kHz) for 1.465 Hz/bin bass FFT with 8192 samples.
function decimate4x(pcm) {
  const len = Math.floor(pcm.length / 4);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const j = i * 4;
    out[i] = 0.25 * (pcm[j] + pcm[j + 1] + pcm[j + 2] + pcm[j + 3]);
  }
  return out;
}

function extractFrameEvidence(
  chromaRes,
  bassRes,
  shortRms,
  avgNeighborRms,
) {
  const { peaks, db } = chromaRes;
  const bassPeaksAll = bassRes.peaks;
  const maxBassAmp = Math.max(0, ...bassPeaksAll.map((p) => p.amplitude));
  const bassDist = new Float64Array(12);
  const vocalDampedChroma = new Float64Array(12);

  // Percussive transient factor: down-weight bass votes on sharp kick spikes
  const transientRatio =
    avgNeighborRms > 1e-6 ? shortRms / avgNeighborRms : 1;
  const transientWeight = transientRatio > 2.3 ? 0.55 : 1.0;

  // Build vocal/percussion-resistant chroma with mild perceptual compression
  for (const p of peaks) {
    if (p.frequency < 50 || p.frequency > 2400) continue;
    const bandWeight =
      p.frequency <= 1500 ? 1.0 : Math.max(0.4, 1500 / p.frequency);
    const rawW = Math.max(
      0,
      (p.weight ?? p.residual ?? p.amplitude) * bandWeight,
    );
    const w = Math.pow(rawW, 0.72);
    vocalDampedChroma[p.pc] += w;
  }
  const maxC = Math.max(...vocalDampedChroma);
  if (maxC > 1e-12) {
    for (let i = 0; i < 12; i++) vocalDampedChroma[i] /= maxC;
  } else {
    for (let i = 0; i < 12; i++)
      vocalDampedChroma[i] = chromaRes.chroma[i] || 0;
  }

  // High-resolution bass extraction (36..220 Hz) from 1.465 Hz/bin spectrum
  const lowPeaks = bassPeaksAll
    .filter(
      (p) =>
        p.frequency >= 36 &&
        p.frequency <= 220 &&
        p.amplitude > maxBassAmp * 0.08,
    )
    .sort((a, b) => a.frequency - b.frequency);

  for (let idx = 0; idx < lowPeaks.length; idx++) {
    const p = lowPeaks[idx];
    const maxCents = p.frequency < 95 ? 42 : p.frequency < 165 ? 36 : 28;
    if (Math.abs(p.cents) > maxCents) continue;

    // Sub-octave guard: reject 2nd harmonic of a lower peak
    const hasLowerFundamental = lowPeaks.some(
      (q, qIdx) =>
        qIdx < idx &&
        q.amplitude > p.amplitude * 0.35 &&
        Math.abs(p.frequency / q.frequency - 2) < 0.055,
    );
    if (hasLowerFundamental) continue;

    // Harmonic series confirmation (2f and 3f)
    let harmonicBoost = 1.0;
    const has2f = bassPeaksAll.some(
      (h) =>
        h.amplitude > p.amplitude * 0.12 &&
        Math.abs(1200 * Math.log2(h.frequency / (p.frequency * 2))) < 42,
    );
    const has3f = bassPeaksAll.some(
      (h) =>
        h.amplitude > p.amplitude * 0.08 &&
        Math.abs(1200 * Math.log2(h.frequency / (p.frequency * 3))) < 45,
    );
    if (has2f) harmonicBoost += 0.32;
    if (has3f) harmonicBoost += 0.18;

    // Register weight & separation check from upper voices
    let registerWeight = 1.0;
    if (p.frequency > 185) {
      const nextHigher = bassPeaksAll.find((h) => h.frequency > p.frequency + 15);
      const sepSemis = nextHigher
        ? 12 * Math.log2(nextHigher.frequency / p.frequency)
        : 12;
      registerWeight = sepSemis >= 5 ? 0.55 : 0.25;
    } else if (p.frequency > 145) {
      registerWeight = 0.82;
    }

    const tuningWeight = Math.exp(-0.5 * Math.pow(p.cents / 26, 2));
    const score =
      (p.amplitude / Math.max(1e-9, maxBassAmp)) *
      harmonicBoost *
      registerWeight *
      tuningWeight *
      transientWeight;
    bassDist[p.pc] = Math.max(bassDist[p.pc], score);
  }

  return {
    db,
    chroma: vocalDampedChroma,
    rawChroma: chromaRes.chroma,
    bassDist,
    activeCount: vocalDampedChroma.filter((v) => v >= 0.24).length,
  };
}

function buildBeatWindows(duration, rhythm) {
  const beats = rhythm?.beats?.length ? rhythm.beats : [];
  const points = [0];
  if (beats.length >= 2) {
    for (let i = 0; i < beats.length; i++) {
      const t = beats[i];
      if (t > points.at(-1) + 0.04 && t < duration - 0.04) points.push(t);
      const next = beats[i + 1] ?? duration;
      const dt = next - t;
      // Split slower beats (> 0.52s, < 115 BPM) into half-beats to capture syncopated changes
      if (dt > 0.52 && t + dt * 0.5 < duration - 0.04) {
        points.push(t + dt * 0.5);
      }
    }
  } else {
    const step = 0.4;
    for (let t = step; t < duration - 0.04; t += step) points.push(t);
  }
  points.push(duration);
  const windows = [];
  for (let i = 0; i < points.length - 1; i++) {
    if (points[i + 1] - points[i] >= 0.04) {
      windows.push({ start: points[i], end: points[i + 1] });
    }
  }
  return windows.length ? windows : [{ start: 0, end: duration }];
}

export function analyzeV9(pcm, progress = () => {}, inspect) {
  // Preserve all V4..V8 profiles untouched
  const x = analyzeV8(pcm, (p) => progress(Math.floor(p * 0.55)));
  const sr = 48000;
  const duration = pcm.length / sr;
  const hop = 4800; // 100 ms
  const chromaFft = 8192; // 170 ms window -> crisp temporal localization
  const bassFft = 8192; // @ 12 kHz -> 1.465 Hz/bin deep-bass resolution

  const chromaEngine = new ChordEngine({
    sampleRate: sr,
    fftSize: chromaFft,
    tuning: 440,
    silenceDb: -54,
    minFrequency: 45,
    maxFrequency: 4200,
    peakThreshold: 0.04,
  });

  const bassPcm = decimate4x(pcm);
  const bassEngine = new ChordEngine({
    sampleRate: 12000,
    fftSize: bassFft,
    tuning: 440,
    silenceDb: -58,
    minFrequency: 35,
    maxFrequency: 1000,
    peakThreshold: 0.035,
    harmonicAttenuation: false,
  });

  const totalFrames = Math.ceil(pcm.length / hop);
  const shortRms = new Float64Array(totalFrames);
  for (let fi = 0; fi < totalFrames; fi++) {
    const center = fi * hop;
    const s0 = Math.max(0, center - 1200);
    const s1 = Math.min(pcm.length, center + 1200);
    let sum = 0;
    for (let j = s0; j < s1; j++) sum += pcm[j] * pcm[j];
    shortRms[fi] = Math.sqrt(sum / Math.max(1, s1 - s0));
  }

  const frames = [];
  const winChroma = new Float32Array(chromaFft);
  const winBass = new Float32Array(bassFft);
  const bassHop = hop / 4;

  for (let fi = 0; fi < totalFrames; fi++) {
    const center = fi * hop;
    const cBegin = center - chromaFft / 2;
    const cStart = Math.max(0, cBegin);
    const cEnd = Math.min(pcm.length, cBegin + chromaFft);
    winChroma.fill(0);
    if (cEnd > cStart) {
      winChroma.set(pcm.subarray(cStart, cEnd), cStart - cBegin);
    }

    const bCenter = fi * bassHop;
    const bBegin = bCenter - bassFft / 2;
    const bStart = Math.max(0, bBegin);
    const bEnd = Math.min(bassPcm.length, bBegin + bassFft);
    winBass.fill(0);
    if (bEnd > bStart) {
      winBass.set(bassPcm.subarray(bStart, bEnd), bStart - bBegin);
    }

    const cRes = chromaEngine.analyze(winChroma);
    const bRes = bassEngine.analyze(winBass);
    inspect?.(cRes);

    const prevRms = shortRms[Math.max(0, fi - 1)];
    const nextRms = shortRms[Math.min(totalFrames - 1, fi + 1)];
    const ev = extractFrameEvidence(
      cRes,
      bRes,
      shortRms[fi],
      0.5 * (prevRms + nextRms),
    );
    frames.push({ time: center / sr, ...ev });
    if (fi % 25 === 0) progress(55 + Math.floor((30 * fi) / totalFrames));
  }

  // Refine beats, downbeat phase, and meter (3/4 vs 4/4)
  const tracked = trackBeatsAndMeter(pcm, sr, x.rhythm, frames);
  if (tracked.beats.length >= 4) {
    x.rhythm.beats = tracked.beats;
    x.rhythm.offset = tracked.offset;
    if (tracked.meter !== null) x.rhythm.meter = tracked.meter;
    if (tracked.bpm) x.rhythm.bpm = tracked.bpm;
  }

  // Global & sliding-window local key estimation (handles modulations like C -> Eb)
  const globalChroma = new Float64Array(12);
  for (const f of frames) {
    if (f.db < -54) continue;
    for (let p = 0; p < 12; p++) globalChroma[p] += f.chroma[p];
  }
  const globalKey = estimateKeyFromChroma(globalChroma);
  if (globalKey.score > 0.55) {
    x.key = globalKey.label;
  }

  const windows = buildBeatWindows(duration, x.rhythm);
  const states = [...TEMPLATES, null];
  const N = states.length;
  const unknownIdx = N - 1;

  const winData = windows.map((w) => {
    // Only pick frames whose centers are cleanly inside the window
    const i0 = Math.max(0, Math.floor((w.start + 0.02) * 10));
    const i1 = Math.min(frames.length, Math.ceil((w.end - 0.02) * 10));
    const startIdx = i1 > i0 ? i0 : Math.min(frames.length - 1, Math.floor(w.start * 10));
    const endIdx = i1 > i0 ? i1 : Math.min(frames.length, startIdx + 1);

    const chroma = new Float64Array(12);
    const bassDist = new Float64Array(12);
    let count = 0;
    let dbSum = 0;

    for (let i = startIdx; i < endIdx; i++) {
      const f = frames[i];
      dbSum += f.db;
      if (f.db < -53) continue;
      count++;
      for (let p = 0; p < 12; p++) {
        chroma[p] += f.chroma[p];
        bassDist[p] += f.bassDist[p];
      }
    }

    const maxC = Math.max(...chroma);
    if (maxC > 1e-12) {
      for (let p = 0; p < 12; p++) chroma[p] /= maxC;
    }
    const norm = Math.hypot(...chroma);
    const meanDb = endIdx > startIdx ? dbSum / (endIdx - startIdx) : -80;

    // Dominant bass in this window
    const bassNorm = count > 0 ? bassDist.map((v) => v / count) : bassDist;
    let bestBass = -1;
    let bestBassScore = 0;
    for (let p = 0; p < 12; p++) {
      if (bassNorm[p] > bestBassScore) {
        bestBassScore = bassNorm[p];
        bestBass = p;
      }
    }
    const dominantBass = bestBassScore >= 0.16 ? bestBass : null;

    // Local key (±4.5s window around midpoint)
    const midIdx = Math.floor((startIdx + endIdx) / 2);
    const k0 = Math.max(0, midIdx - 45);
    const k1 = Math.min(frames.length, midIdx + 45);
    const localChroma = new Float64Array(12);
    for (let i = k0; i < k1; i++) {
      if (frames[i].db < -53) continue;
      for (let p = 0; p < 12; p++) localChroma[p] += frames[i].chroma[p];
    }
    const localEst = estimateKeyFromChroma(localChroma);
    const activeKey =
      localEst.score > 0.6 && localEst.score > globalKey.score + 0.04
        ? localEst
        : globalKey;

    const scaleSet = new Set(
      (activeKey.mode === "min"
        ? [0, 2, 3, 5, 7, 8, 10, 11]
        : [0, 2, 4, 5, 7, 9, 11]
      ).map((d) => mod(activeKey.root + d, 12)),
    );

    const active = [];
    for (let p = 0; p < 12; p++) if (chroma[p] >= 0.22) active.push(p);

    const scores = states.map((t) => {
      if (!count || norm < 1e-6 || meanDb < -52 || active.length < 2) {
        return t ? -10 : 0.9;
      }
      if (!t) return 0.68;

      let dot = 0;
      let support = 0;
      for (const p of t.notes) {
        dot += chroma[p];
        support += Math.min(1, chroma[p] / 0.26);
      }
      const cosine = dot / (norm * Math.sqrt(t.notes.length));
      const coverage = support / t.notes.length;

      // Third presence penalty
      const third = t.notes.includes(mod(t.root + 3, 12))
        ? mod(t.root + 3, 12)
        : t.notes.includes(mod(t.root + 4, 12))
          ? mod(t.root + 4, 12)
          : null;
      const thirdPenalty = third !== null && chroma[third] < 0.18 ? 0.13 : 0;

      // Extension / extra-tone sustained check
      const triadCore = new Set([
        t.root,
        mod(t.root + 3, 12),
        mod(t.root + 4, 12),
        mod(t.root + 7, 12),
      ]);
      const extra = t.notes.filter((p) => !triadCore.has(p));
      let extraPenalty = extra.reduce(
        (s, p) => s + 0.015 + Math.max(0, 0.30 - chroma[p]) * 0.52,
        0,
      );

      // Mild bias against non-root 6th chords (e.g. Bm/A vs D6/A)
      if ((t.suffix === "6" || t.suffix === "m6") && dominantBass !== t.root) {
        extraPenalty += 0.032;
      }

      // Unexplained strong chord-tone penalty (calibrated for vocal passing tones)
      let alienPenalty = 0;
      for (let p = 0; p < 12; p++) {
        if (!t.notes.includes(p) && chroma[p] >= 0.32) {
          alienPenalty += 0.13 * chroma[p];
        }
      }

      // Bass evidence & root-position preference
      let bassBonus = 0;
      if (dominantBass !== null) {
        const conf = Math.min(1, bestBassScore / 0.50);
        const rootBoost = t.suffix === "dim" ? 0.035 : 0.095;
        if (dominantBass === t.root) bassBonus = rootBoost * conf;
        else if (t.notes.includes(dominantBass)) bassBonus = 0.03 * conf;
        else bassBonus = -0.13 * conf;
      }

      // Diatonic local-key prior
      let scaleHits = 0;
      for (const p of t.notes) if (scaleSet.has(p)) scaleHits++;
      const diatonicPrior =
        0.045 * (scaleHits / t.notes.length) +
        (scaleSet.has(t.root) ? 0.025 : 0) +
        (t.root === activeKey.root ? 0.016 : 0);

      return (
        0.84 * cosine +
        0.16 * coverage -
        thirdPenalty -
        extraPenalty -
        alienPenalty +
        bassBonus +
        diatonicPrior
      );
    });

    return {
      start: w.start,
      end: w.end,
      chroma,
      bassNorm,
      dominantBass,
      bestBassScore,
      active,
      scores,
    };
  });

  // Viterbi HMM decoding with harmonic voice-leading transition costs
  let prev = Float64Array.from(winData[0].scores);
  const links = [];
  for (let k = 1; k < winData.length; k++) {
    const link = new Uint16Array(N);
    const next = new Float64Array(N);
    let bestOverall = 0;
    for (let i = 1; i < N; i++) if (prev[i] > prev[bestOverall]) bestOverall = i;

    for (let j = 0; j < N; j++) {
      let bestPrev = bestOverall;
      let bestScore =
        prev[bestOverall] -
        (j === bestOverall
          ? 0
          : j === unknownIdx || bestOverall === unknownIdx
            ? 0.15
            : 0.21);

      if (prev[j] > bestScore) {
        bestScore = prev[j];
        bestPrev = j;
      }

      const tj = states[j];
      if (tj) {
        for (let i = 0; i < N - 1; i++) {
          if (i === j) continue;
          const ti = states[i];
          const rootStep = mod(tj.root - ti.root, 12);
          const transCost = rootStep === 5 || rootStep === 7 ? 0.16 : 0.21;
          const cand = prev[i] - transCost;
          if (cand > bestScore) {
            bestScore = cand;
            bestPrev = i;
          }
        }
      }

      link[j] = bestPrev;
      next[j] = bestScore + winData[k].scores[j];
    }
    links.push(link);
    prev = next;
  }

  let state = 0;
  for (let i = 1; i < N; i++) if (prev[i] > prev[state]) state = i;
  const path = new Uint16Array(winData.length);
  for (let k = winData.length - 1; k >= 0; k--) {
    path[k] = state;
    if (k > 0) state = links[k - 1][state];
  }

  // Construct V9 segments with refined bass & alternatives
  const rawSegments = [];
  for (let k = 0; k < winData.length; k++) {
    const wd = winData[k];
    const t = states[path[k]];
    const detected = wd.active.map((p) => NOTES[p]);
    if (!t) {
      rawSegments.push({
        start: wd.start,
        end: wd.end,
        duration: wd.end - wd.start,
        id: "N",
        bass: wd.dominantBass !== null ? NOTES[wd.dominantBass] : null,
        detected,
        stable: [],
        alternatives: [],
      });
      continue;
    }

    let bassPc = wd.dominantBass;
    if (bassPc === null) {
      if (wd.bassNorm[t.root] >= 0.08) bassPc = t.root;
    } else if (!t.notes.includes(bassPc)) {
      if (
        wd.bestBassScore < 0.32 &&
        wd.bassNorm[t.root] >= wd.bestBassScore * 0.65
      ) {
        bassPc = t.root;
      }
    }

    const bass = bassPc !== null ? NOTES[bassPc] : null;
    const id = t.id + (bass && bassPc !== t.root ? "/" + bass : "");

    const alts = TEMPLATES.map((tpl, idx) => ({
      id: tpl.id,
      score: wd.scores[idx],
    }))
      .filter((a) => a.id !== t.id)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((a) => a.id);

    rawSegments.push({
      start: wd.start,
      end: wd.end,
      duration: wd.end - wd.start,
      id,
      bass,
      detected,
      stable: t.notes.map((p) => NOTES[p]),
      alternatives: alts,
    });
  }

  const v9 = [];
  for (const seg of rawSegments) {
    const last = v9.at(-1);
    if (last && last.id === seg.id && last.bass === seg.bass) {
      last.end = seg.end;
      last.duration = last.end - last.start;
      last.detected = [...new Set([...last.detected, ...seg.detected])];
    } else {
      v9.push(seg);
    }
  }

  x.profiles.v9 = v9;
  x.version = "9.0";
  progress(100);
  return x;
}

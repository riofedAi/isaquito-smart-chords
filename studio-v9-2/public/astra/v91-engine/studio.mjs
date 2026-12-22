import { ChordEngine, ChordStabilizer, NOTES } from "./dsp.mjs";
import { analyzeDiagnosticFrames, summarizeFrames } from "./harmonic-v3.mjs";
export function extract(samples, sampleRate, progress = () => {}, featuresOnly=false) {
  const engine = new ChordEngine({
    sampleRate,
    fftSize: 8192,
    tuning: 440,
    silenceDb: -55,
  });
  const win = new Float32Array(8192),
    frames = [],
    stable = new ChordStabilizer(3, 4);
  for (let i = 0; i < samples.length; i += 2048) {
    win.fill(0);
    win.set(
      samples.subarray(Math.max(i - 4096, 0), i + 4096),
      Math.max(4096 - i, 0),
    );
    const r = engine.analyze(win,featuresOnly);
    frames.push({
      time: i / sampleRate,
      db: r.db,
      chroma: r.chroma,
      bass: r.peaks.filter(p=>p.frequency<190).sort((a,b)=>b.weight-a.weight)[0]?.pc,
      state: r.state,
      stable: featuresOnly ? undefined : stable.update(r)?.id ?? "N",
    });
    if (i % 131072 === 0) progress(Math.floor((i / samples.length) * 84));
  }
  return frames;
}
export function decode(frames, sampleRate, duration, profile = "studio") {
  const obs =
    profile === "original"
      ? frames
      : analyzeDiagnosticFrames(frames, {
          sampleRate,
          preset: profile === "studio" ? "short" : profile,
        });
  if (profile === "studio") {
    // Reposition confirmed transitions only onto consecutive matching raw evidence.
    for (let i = 1; i < obs.length; i++) {
      const id = obs[i].stable;
      if (id === "N" || id === obs[i - 1].stable) continue;
      for (let j = i - 1; j >= 0 && j >= i - 2 && obs[j].chord === id; j--)
        obs[j].stable = id;
    }
  }
  return summarizeFrames(obs, duration).segments;
}
export function estimateKey(frames) {
  const c = new Float64Array(12);
  for (const f of frames) for (let i = 0; i < 12; i++) c[i] += f.chroma[i];
  const sum = c.reduce((a, b) => a + b);
  if (!sum) return "—";
  const keys = [];
  for (const [mode, p] of [
    [
      "maj",
      [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    ],
    [
      "min",
      [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
    ],
  ]) {
    const m = p.reduce((a, b) => a + b) / 12;
    for (let r = 0; r < 12; r++) {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let i = 0; i < 12; i++) {
        const x = p[i] - m,
          y = c[(r + i) % 12] - sum / 12;
        xy += x * y;
        xx += x * x;
        yy += y * y;
      }
      keys.push({
        name: NOTES[r] + " " + mode,
        score: xy / Math.sqrt(xx * yy),
      });
    }
  }
  const top = keys.sort((a, b) => b.score - a.score)[0];
  return top.score > 0.55 ? top.name : "—";
}
export function analyze(samples, sr, profile, progress = () => {}) {
  const duration = samples.length / sr,
    frames = extract(samples, sr, progress);
  progress(85);
  const segments = decode(frames, sr, duration, profile);
  progress(95);
  const wave = Array.from({ length: 600 }, (_, i) => {
    let s = 0;
    const n = samples.length / 600;
    for (let j = Math.floor(i * n); j < Math.floor((i + 1) * n); j++)
      s += samples[j] ** 2;
    return Math.sqrt(s / n);
  });
  const max = Math.max(...wave) || 1;
  return {
    duration,
    segments,
    key: estimateKey(frames),
    wave: wave.map((x) => +(x / max).toFixed(4)),
    profile,
    sr,
    coverage:
      segments.reduce((v, s) => (s.id === "N" ? v : v + s.duration), 0) /
      duration,
  };
}

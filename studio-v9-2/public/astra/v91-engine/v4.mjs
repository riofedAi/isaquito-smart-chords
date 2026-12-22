import { extract, decode, estimateKey } from "./studio.mjs";
import { estimateRhythm, beatChords } from "./rhythm.mjs";
import { NOTES } from "./dsp.mjs";

// Semi-continuous harmonic path independent of grid drift.
export function triads(frames, duration, stable = false, attack = false) {
  const cost = stable === true ? 0.44 : 0.34;
  const prior = new Map();
  if (stable === "context") {
    for (const s of triads(frames, duration, false, attack))
      prior.set(s.id, (prior.get(s.id) || 0) + s.duration);
  }
  const dt = (4 * 2048) / 48000;
  let prev = Array(25).fill(0),
    links = [];
  for (let i = 0; i < frames.length; i += 4) {
    const c = Array(12).fill(0),
      b = Array(12).fill(0);
    let n = 0;
    for (const f of frames.slice(i, i + 4)) {
      if (f.db < -55) continue;
      for (let j = 0; j < 12; j++) c[j] += f.chroma[j];
      if (f.bass != null) b[f.bass]++;
      n++;
    }
    const norm = Math.hypot(...c),
      max = Math.max(...prev),
      best = prev.indexOf(max),
      link = [];
    prev = prev.map((s, k) => {
      const r = k % 12,
        third = (r + (k < 12 ? 4 : 3)) % 12;
      const score = norm
        ? k === 24
          ? stable === true
            ? 0.42
            : 0.58
          : (c[r] * 1.12 + c[third] + c[(r + 7) % 12] * 0.88) / (norm * 1.74) +
            ((stable === true ? 0.32 : 0.21) * b[r]) / n
        : k === 24
          ? 1
          : 0;
      link.push(s >= max - cost ? k : best);
      const id = NOTES[r] + (k >= 12 ? "m" : "");
      const bias =
        k === 24 || !norm
          ? 0
          : 0.085 * Math.min(1, (prior.get(id) || 0) / (0.08 * duration));
      // A partial onset must not receive the weight of four voiced frames.
      const partial = attack && n && n < 4 && frames[i].db < -55 && (!i || frames[i-1].db < -55);
      return Math.max(s, max - cost) + (partial ? (score + bias) * n / 4 : score + bias);
    });
    links.push(link);
  }
  let state = prev.indexOf(Math.max(...prev)),
    out = [];
  for (let i = links.length - 1; i >= 0; i--) {
    const id =
        state === 24 ? "N" : NOTES[state % 12] + (state >= 12 ? "m" : ""),
      start = i * dt;
    if (out[0]?.id === id) out[0].start = start;
    else out.unshift({ id, start, end: Math.min(duration, (i + 1) * dt) });
    state = links[i][state];
  }
  return out.map((s) => ({ ...s, duration: s.end - s.start }));
}
export function run(pcm, progress = () => {}) {
  const sr = 48000,
    duration = pcm.length / sr,
    frames = extract(pcm, sr, progress);
  const rhythm = estimateRhythm(pcm, sr, true),
    profiles = { astra: triads(frames, duration) };
  if (rhythm.bpm > 160) {
    rhythm.alternative = rhythm.bpm;
    rhythm.bpm = +(rhythm.bpm / 2).toFixed(2);
  }
  progress(88);
  for (const k of ["original", "studio"])
    profiles[k] = decode(frames, sr, duration, k);
  const grid = beatChords(frames, duration, estimateRhythm(pcm, sr));
  if (grid) profiles.beat = grid.segments;
  const wave = Array.from({ length: 420 }, (_, i) => {
    let s = 0;
    for (
      let j = Math.floor((i * pcm.length) / 420);
      j < Math.floor(((i + 1) * pcm.length) / 420);
      j++
    )
      s += pcm[j] ** 2;
    return Math.sqrt(s);
  });
  const max = Math.max(...wave) || 1;
  const votes = [0, 0, 0, 0];
  if (rhythm.bpm) {
    const period = 60 / rhythm.bpm;
    for (const s of profiles.astra) {
      if (s.id === "N") continue;
      const x = (s.start - rhythm.offset) / period,
        k = Math.round(x);
      votes[(k + 4) % 4] +=
        Math.exp(-10 * (x - k) ** 2) * Math.min(2, s.duration);
    }
    rhythm.offset += votes.indexOf(Math.max(...votes)) * period;
  }
  return {
    duration,
    profiles,
    key: estimateKey(frames),
    rhythm,
    wave: wave.map((x) => x / max),
  };
}

import { analyzeV5 } from "./v5.mjs";
import { ChordEngine, NOTES, TEMPLATES } from "./dsp.mjs";
const templates = new Map(TEMPLATES.map((t) => [t.id, t]));
export function observe(r) {
  const peaks = r.peaks.filter(
    (p) => Math.abs(p.cents) < 39 && p.frequency < 1300,
  );
  const max = Math.max(0, ...peaks.map((p) => p.amplitude));
  const pitched = peaks.filter(
    (p) => p.amplitude > max * 0.19 && Math.abs(p.cents) < 30,
  );
  // For higher bass voicings, require separation from the upper voices.
  const candidate = pitched[0];
  const low = candidate && (candidate.frequency < 181 ||
    (candidate.frequency < 250 && pitched.length >= 3 &&
     pitched[1].midi - candidate.midi >= 7 && candidate.amplitude > max * .35))
    ? candidate : null;
  const chroma = Array.from(r.chroma),
    top = Math.max(...chroma);
  return {
    bass: low?.pc,
    tones: chroma
      .map((v, i) => (v > top * 0.11 ? i : -1))
      .filter((i) => i >= 0),
  };
}
export function decide(anchor, rich, frames, context = frames) {
  const votes = NOTES.map((_, i) => frames.filter((f) => f.bass === i).length);
  const peak = Math.max(...votes),
    pc = votes.indexOf(peak);
  const bass = peak >= Math.max(2, frames.length * 0.64) ? NOTES[pc] : null;
  const detected = NOTES.filter(
    (_, i) =>
      frames.filter((f) => f.tones.includes(i)).length >=
      Math.max(1, frames.length * 0.33),
  );
  const evidence = NOTES.filter(
    (_, i) =>
      context.filter((f) => f.tones.includes(i)).length >=
      Math.max(1, context.length * 0.16),
  );
  let t = templates.get(anchor),
    j = templates.get(rich.split("/")[0]);
  const supported = (x) => x.notes.every((n) => detected.includes(NOTES[n]));
  if (
    j &&
    supported(j) &&
    (!t ||
      (j.root === t.root &&
        j.notes.length > 3 &&
        t.notes.every((n) => j.notes.includes(n))))
  )
    t = j;
  if (
    !t ||
    evidence.length < 3 ||
    detected.length < 2 ||
    t.notes.filter((n) => evidence.includes(NOTES[n])).length <
      Math.min(3, t.notes.length)
  )
    t = null;
  // Test a voicing independently of the contextual triad. A single extra
  // partial is insufficient: require a complete, persistent pitch-class set.
  const sustained = NOTES.map((_, n) => n).filter(
    (n) =>
      frames.filter((f) => f.tones.includes(n)).length >= frames.length * 0.76,
  );
  const matches =
    frames.length >= 4 &&
    sustained.length >= 3 &&
    sustained.length === detected.length
      ? TEMPLATES.filter(
          (x) =>
            x.notes.length === sustained.length &&
            x.notes.every((n) => sustained.includes(n)),
        )
      : [];
  if (matches.length && evidence.length >= 3) {
    const specific =
      matches.find((x) => x.id === j?.id) ??
      matches.find((x) => x.root === t?.root) ??
      matches.find((x) => bass && x.root === pc);
    if (specific || matches.length === 1) t = specific ?? matches[0];
  }
  const alternatives = matches.filter((x) => x !== t).map((x) => x.id);
  const id = t ? t.id + (bass && pc !== t.root ? "/" + bass : "") : "N";
  return { id, bass, detected, alternatives };
}
export function analyzeV6(pcm, progress = () => {}, inspect, capture) {
  const result = analyzeV5(pcm, (p) => progress(Math.floor(p * 0.72)), capture);
  const { duration, rhythm, profiles } = result,
    engine = new ChordEngine({ fftSize: 16384 }),
    frames = [],
    win = new Float32Array(16384);
  for (let i = 0; i < pcm.length; i += 4800) {
    win.fill(0);
    win.set(
      pcm.subarray(Math.max(0, i - 8192), i + 8192),
      Math.max(0, 8192 - i),
    );
    const observation=engine.analyze(win,!!capture); inspect?.(observation); frames.push(observe(observation));
    if (i % 96000 === 0) progress(72 + Math.floor((27 * i) / pcm.length));
  }
  const out = [],
    beat = 60 / (rhythm.bpm || 100);
  const snap = (t) => {
    const b = rhythm.offset + Math.round((t - rhythm.offset) / beat) * beat;
    return b > 0 &&
      b < duration &&
      Math.abs(b - t) < Math.min(0.08, beat * 0.16)
      ? b
      : t;
  };
  for (const a of profiles.v51) {
    const begin = a.start === 0 ? 0 : snap(a.start),
      end = a.end >= duration ? duration : snap(a.end);
    const context = frames.slice(Math.ceil(begin * 10), Math.ceil(end * 10));
    let start = begin;
    while (start < end - 1e-6) {
      let stop =
        rhythm.offset +
        (Math.floor((start - rhythm.offset) / beat + 0.001) + 1) * beat;
      if (stop - start < 0.28) stop += beat;
      if (stop > end - 0.25 || !Number.isFinite(stop)) stop = end;
      const mid = (start + stop) / 2,
        rich =
          profiles.v5.find((s) => s.start <= mid && s.end > mid)?.id || "N";
      const f = frames.slice(Math.ceil(start * 10), Math.ceil(stop * 10));
      out.push({
        start,
        end: stop,
        duration: stop - start,
        ...decide(a.id, rich, f, context),
      });
      start = stop;
    }
  }
  result.profiles.v6 = out;
  result.version = "6.0";
  progress(100);
  return result;
}

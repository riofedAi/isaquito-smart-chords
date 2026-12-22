import { analyzeV6 } from "./v6.mjs";
import { NOTES, TEMPLATES } from "./dsp.mjs";
const dict = new Map(TEMPLATES.map((t) => [t.id, t]));
export function stabilize(raw, beat) {
  return raw.map((s, i) => {
    const left = raw[i - 1],
      right = raw[i + 1];
    if (
      !left ||
      left.id !== right?.id ||
      s.end - s.start >= Math.min(0.36, 0.65 * beat)
    )
      return s;
    const [name, b] = left.id.split("/"),
      [mid, mb] = s.id.split("/");
    if (
      mid !== name + "sus4" ||
      b !== mb ||
      !dict
        .get(name)
        ?.notes.every((n) =>
          [left, right].some((x) => x.detected.includes(NOTES[n])),
        )
    )
      return s;
    return { ...s, id: left.id, ornament: s.id };
  });
}
export function refine(s, lows) {
  const [base] = s.id.split("/");
  let t = dict.get(base),
    bass = s.bass;
  if (!t) return s;
  const votes = NOTES.map((_, i) => lows.filter((x) => x === i).length),
    max = Math.max(...votes);
  if (!bass && max >= Math.max(3, lows.length * 0.72))
    bass = NOTES[votes.indexOf(max)];
  const candidates = [t, ...s.alternatives.map((a) => dict.get(a))].filter(
    Boolean,
  );
  // Prefer a root-position interpretation only among equally supported extensions.
  if (bass && t.notes.length >= 4)
    t = candidates.find((x) => NOTES[x.root] === bass) ?? t;
  const id = t.id + (bass && bass !== NOTES[t.root] ? "/" + bass : "");
  return {
    ...s,
    bass,
    id,
    alternatives: candidates.filter((x) => x !== t).map((x) => x.id),
  };
}
export function pulse(pcm, r) {
  if (!r.bpm) return { meter: null, beats: [] };
  const step = 60 / r.bpm,
    beats = [],
    power = [];
  for (let t = r.offset; t < pcm.length / 48000; t += step) {
    beats.push(t);
    let e = 0;
    for (
      let j = Math.max(1, Math.round((t - 0.04) * 48000));
      j < Math.min(pcm.length, (t + 0.1) * 48000);
      j += 4
    )
      e += (pcm[j] - pcm[j - 1]) ** 2;
    power.push(Math.sqrt(e));
  }
  function contrast(m) {
    const means = Array.from({ length: m }, (_, i) => {
      const a = power.filter((_, k) => k % m === i);
      return a.reduce((x, y) => x + y, 0) / Math.max(a.length, 1);
    });
    return Math.max(...means) / (means.reduce((x, y) => x + y, 0) / m || 1);
  }
  const a = contrast(3),
    b = contrast(4);
  return {
    beats,
    meter:
      beats.length < 12 || Math.max(a, b) < 1.08 ? null : a > b * 1.16 ? 3 : 4,
  };
}
export function analyzeV7(pcm, progress = () => {}, inspect, capture) {
  const lows = [];
  const x = analyzeV6(pcm, progress, (r) => {
    inspect?.(r);
    const max = Math.max(0, ...r.peaks.map((p) => p.amplitude));
    lows.push(
      r.peaks.find(
        (p) =>
          p.frequency >= 40 &&
          p.frequency < 155 &&
          Math.abs(p.cents) < 26 &&
          p.amplitude > max * 0.135,
      )?.pc,
    );
  }, capture);
  Object.assign(x.rhythm, pulse(pcm, x.rhythm));
  x.profiles.raw7 = x.profiles.v6.map((s) =>
    refine(s, lows.slice(Math.ceil(s.start * 10), Math.ceil(s.end * 10))),
  );
  x.profiles.v7 = stabilize(x.profiles.raw7, 60 / (x.rhythm.bpm || 100));
  x.version = "7.0";
  return x;
}

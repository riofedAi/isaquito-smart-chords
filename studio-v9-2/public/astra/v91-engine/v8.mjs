import { analyzeV7 } from "./v7.mjs";
import { NOTES, TEMPLATES } from "./dsp.mjs";
// Reuse V7's FFT. Reject weak overtones of stronger lower peaks.
function evidence({ peaks }) {
  const max = Math.max(0, ...peaks.map((p) => p.amplitude));
  const clear = peaks
    .filter(
      (p) =>
        p.frequency >= 38 &&
        p.frequency < 1250 &&
        Math.abs(p.cents) < 30 &&
        p.amplitude > max * 0.2,
    )
    .sort((a, b) => a.frequency - b.frequency);
  const tones = new Set();
  for (const p of clear) {
    if (
      !clear.some(
        (q) =>
          q.frequency < p.frequency * 0.6 &&
          q.amplitude > p.amplitude * 2.4 &&
          Math.abs(
            p.frequency / q.frequency - Math.round(p.frequency / q.frequency),
          ) < 0.035,
      )
    )
      tones.add(p.pc);
  }
  return { tones, low: clear[0]?.frequency < 165 ? clear[0].pc : null };
}
export function resolve(s, frames) {
  if (frames.length < 3) return s;
  const count = (test) => frames.filter(test).length / frames.length;
  const votes = NOTES.map((_, n) => count((f) => f.low === n));
  const low =
    Math.max(...votes) >= 0.66
      ? votes.indexOf(Math.max(...votes))
      : NOTES.indexOf(s.bass);
  const supported = NOTES.map((_, n) => n).filter(
    (n) => count((f) => f.tones.has(n)) >= 0.6,
  );
  const old = TEMPLATES.find((t) => t.id === s.id.split("/")[0]);
  const exact =
    supported.length >= 3 && supported.length <= 5
      ? TEMPLATES.filter(
          (t) =>
            t.notes.length === supported.length &&
            t.notes.every((n) => supported.includes(n)),
        )
      : [];
  const choice =
    exact.find((t) => t.root === low) ??
    exact.find((t) => t.root === old?.root) ??
    (exact.length === 1 ? exact[0] : null);
  const t = choice ?? old;
  if (!t) return s;
  const bass = NOTES[low] ?? null;
  return {
    ...s,
    id: t.id + (bass && low !== t.root ? "/" + bass : ""),
    bass,
    stable: supported.map((n) => NOTES[n]),
    alternatives: [
      ...new Set([
        ...exact.map((x) => x.id),
        ...s.alternatives,
        s.id.split("/")[0],
      ]),
    ].filter((x) => x !== t.id && x !== "N"),
  };
}
export function analyzeV8(pcm, progress, capture, inspect) {
  const frames = [];
  const x = analyzeV7(pcm, progress, (r) => frames.push(evidence(r)), capture);
  inspect?.(frames);
  x.profiles.v8 = x.profiles.v7.map((s) =>
    resolve(s, frames.slice(Math.ceil(s.start * 10), Math.ceil(s.end * 10))),
  );
  x.version = "8.0";
  return x;
}

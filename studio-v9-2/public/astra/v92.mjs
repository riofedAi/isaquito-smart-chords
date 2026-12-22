import { extract, estimateKey } from "./studio.mjs";
import { triads } from "./v4.mjs";
import { estimateRhythm } from "./rhythm.mjs";
import { NOTES, TEMPLATES } from "./dsp.mjs";
import { applyPolicy } from "./root-policy.mjs";
import { rootPolicy } from "./root-config.mjs";
import { extract as extract91 } from "./v91-engine/studio.mjs";
import { triads as triads91 } from "./v91-engine/v4.mjs";

const dict = new Map(TEMPLATES.map(t => [t.id, t]));
const richSuffixes = new Set(["7","maj7","m7","6","m6","add9","madd9","sus2","sus4","7sus4"]);
// Evidence fractions are diagnostic features, not calibrated probabilities.
export function refineWindow(anchor, frames) {
  const t = dict.get(anchor);
  const base = { id: anchor, structural: anchor, status: "structure seule", bass: null,
    evidence: null, alternatives: [] };
  if (!t) return { ...base, id: "N", status: "indéterminé" };
  const active = frames.filter(f => f.db >= -55 && f.chroma && Math.max(...f.chroma) > 0);
  if (active.length < 3) return base;
  const support = Array(12).fill(0), lows = Array(12).fill(0);
  for (const f of active) {
    const peak = Math.max(...f.chroma);
    for (let n = 0; n < 12; n++) if (f.chroma[n] >= peak * .30) support[n]++;
    if (Number.isInteger(f.bass) && f.bass >= 0 && f.bass < 12) lows[f.bass]++;
  }
  const fraction = n => support[n] / active.length;
  const low = lows.indexOf(Math.max(...lows));
  const bass = lows[low] >= Math.max(3, active.length * .78) ? NOTES[low] : null;
  const candidates = TEMPLATES.filter(c => c.root === t.root && richSuffixes.has(c.suffix));
  const ranked = [];
  for (const c of candidates) {
    const common = c.notes.filter(n => t.notes.includes(n));
    const added = c.notes.filter(n => !t.notes.includes(n));
    const removed = t.notes.filter(n => !c.notes.includes(n));
    if (common.length < 2 || added.length !== 1 || common.some(n => fraction(n) < .60)) continue;
    if (fraction(added[0]) < .78 || removed.some(n => fraction(n) > .25)) continue;
    ranked.push({ id: c.id, support: fraction(added[0]) });
  }
  ranked.sort((a,b) => b.support-a.support);
  // Ambiguous equal evidence is kept as an alternative, not forced into a label.
  const choice = ranked.length && (ranked.length === 1 || ranked[0].support-ranked[1].support >= .12)
    ? ranked[0].id : anchor;
  const id = choice + (bass && bass !== NOTES[t.root] ? "/" + bass : "");
  return { ...base, id, bass, status: choice !== anchor || bass ? "indices locaux" : base.status,
    evidence: { frames: active.length, root: fraction(t.root), bass: Math.max(...lows)/active.length },
    alternatives: ranked.filter(c => c.id !== choice).map(c => c.id) };
}

export function fuse(frames, anchors, duration) {
  const expert = [];
  let cursor = 0;
  for (const a of anchors) {
    const windows = [];
    for (let start = a.start; start < a.end - 1e-8;) {
      const end = Math.min(a.end, start + .43);
      while (cursor < frames.length && frames[cursor].time < start) cursor++;
      let j = cursor;
      while (j < frames.length && frames[j].time < end) j++;
      windows.push({ ...refineWindow(a.id, frames.slice(cursor,j)), start, end });
      cursor = j;
      start = end;
    }
    for (let i=0; i<windows.length; i++) {
      const w = windows[i];
      // Keep a detail only with confirmation in a neighbouring window, or
      // when the whole structural event fits in one adequately long window.
      const confirmed = windows.length === 1 && a.end-a.start >= .28 ||
        windows[i-1]?.id === w.id || windows[i+1]?.id === w.id;
      const s = confirmed ? w : { ...w, id: a.id, bass: null, status: "structure seule" };
      const last = expert.at(-1);
      if (last?.id === s.id && last.structural === s.structural && Math.abs(last.end-s.start)<1e-7) {
        last.end=s.end; last.duration=last.end-last.start;
      } else expert.push({ ...s, duration: s.end-s.start });
    }
  }
  return expert;
}

export function structural91(frames, duration) {
  const seen = Array(12).fill(0);
  for (const f of frames) {
    if (f.db < -55) continue;
    const peak = Math.max(...f.chroma);
    if (peak) for (let n=0; n<12; n++) if (f.chroma[n] >= peak*.30) seen[n]++;
  }
  // Like V9.1's global single-pitch guard, abstain on a lone pitch.
  return seen.filter(n=>n>=2).length < 2
    ? [{id:"N",start:0,end:duration,duration}]
    : triads91(frames, duration, "context", true);
}

export function analyzeV92(pcm, progress = () => {}) {
  if (!(pcm instanceof Float32Array) || pcm.length < 24000 || pcm.length > 48000*900)
    throw RangeError("PCM mono 48 kHz de 0,5 à 900 s requis.");
  const duration = pcm.length/48000;
  // One shared spectral pass. No historical V6/V8 decoder or remote model is run.
  const frames = extract91(pcm, 48000, p => progress(Math.floor(p*.85)), true);
  const baseline = triads(frames, duration, "context");
  // Exact structural decoder and attack weighting from the supplied V9.1.
  const anchors91 = structural91(frames, duration);
  const simple = applyPolicy(frames, anchors91, rootPolicy);
  const expert = fuse(frames, simple, duration);
  const rhythm = estimateRhythm(pcm, 48000, true);
  const wave = Array.from({length:420}, (_,i) => {
    let e=0;
    for(let j=Math.floor(i*pcm.length/420);j<Math.floor((i+1)*pcm.length/420);j++) e+=pcm[j]**2;
    return Math.sqrt(e);
  });
  const peak=Math.max(...wave)||1;
  progress(100);
  return { version:"9.2-experimental", duration, sr:48000, key:estimateKey(frames), rhythm,
    segments:simple, profiles:{v92:simple, expert92:expert, v91:anchors91, v51:baseline}, wave:wave.map(v=>v/peak) };
}

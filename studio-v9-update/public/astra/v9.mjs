import { analyzeV8 } from "./v8.mjs";
import { NOTES, TEMPLATES } from "./dsp.mjs";
const templates = new Map(TEMPLATES.map((t) => [t.id, t]));
export function describe(id) {
  const [name, bass] = id.split("/"),
    t = templates.get(name);
  const root = t ? NOTES[t.root] : (name.match(/^[A-G]#?/)?.[0] ?? null);
  const quality = root ? name.slice(root.length) || "maj" : null;
  const mode = t?.intervals.includes(4)
    ? "maj"
    : t?.intervals.includes(3)
      ? "min"
      : null;
  return { root, quality, mode, bass: bass || null };
}
export function project(x) {
  const { v51, v8, raw7, v7 } = x.profiles;
  // A single observed pitch class over the entire recording cannot establish a chord.
  const observed = new Set(
    v8.flatMap((s) => [...(s.detected ?? []), ...(s.stable ?? [])]),
  );
  const anchors =
    observed.size < 2
      ? [{ id: "N", start: 0, end: x.duration, duration: x.duration }]
      : v51;
  const v9 = anchors.map((a) => ({
    ...a,
    ...describe(a.id),
    structural: a.id,
  }));
  const expert = [];
  let k = 0;
  for (const a of v9) {
    while (k < v8.length && v8[k].end <= a.start) k++;
    for (let i = k; i < v8.length && v8[i].start < a.end; i++) {
      const s = v8[i],
        start = Math.max(a.start, s.start),
        end = Math.min(a.end, s.end);
      if (end - start < 1e-9) continue;
      const detail = v7[i].ornament ? raw7[i] : s;
      const fallback = detail.id === "N";
      const id = fallback ? a.id : detail.id;
      const d = describe(id);
      const conflict = d.root !== a.root || !!(d.mode && d.mode !== a.mode);
      expert.push({
        ...detail,
        ...d,
        id,
        start,
        end,
        duration: end - start,
        structural: a.id,
        bass: detail.bass ?? d.bass,
        status:
          id === "N"
            ? "abstention"
            : fallback
              ? "structure seule"
              : conflict
                ? "divergence"
                : v7[i].ornament
                  ? "ornement"
                  : "compatible",
        alternatives: [
          ...new Set([a.id, s.id, ...(detail.alternatives || [])]),
        ].filter((t) => t !== id && t !== "N"),
      });
    }
  }
  return {
    ...x,
    version: "9.0-rc",
    segments: v9,
    profiles: { ...x.profiles, v9, expert },
  };
}
export function analyzeV9(pcm, progress) {
  return project(analyzeV8(pcm, progress));
}

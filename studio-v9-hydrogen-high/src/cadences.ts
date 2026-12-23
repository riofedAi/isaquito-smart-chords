import {
  formatChordId,
  mod12,
  parseChordSymbol,
  parsePitchClass,
} from "./lib/harmony.mjs";
import { type Seg } from "./music";

// Harmonic patterns only: phrase boundaries cannot be inferred from labels.
export function cadences(grid: Seg[], key: string) {
  const [tonic, mode] = (key || "").trim().split(/\s+/),
    root = parsePitchClass(tonic);
  if (root < 0 || !["maj", "min"].includes(mode)) return [];
  const events = grid.filter((s, i) => {
    const prev = parseChordSymbol(grid[i - 1]?.id || "");
    const curr = parseChordSymbol(s.id);
    return !i || prev?.canonicalBase !== curr?.canonicalBase;
  });
  const match = (s: Seg | undefined, d: number, qualities: string[]) => {
    const parsed = parseChordSymbol(s?.id || "");
    return (
      !!parsed &&
      mod12(root + d) === parsed.rootPc &&
      qualities.includes(parsed.suffix)
    );
  };
  return events.flatMap((s, i) => {
    if (
      !match(
        s,
        0,
        mode === "maj" ? ["", "maj7", "maj9", "6"] : ["m", "m6", "mMaj7"],
      ) ||
      !match(events[i - 1], 7, ["", "7", "9", "7sus4"])
    )
      return [];
    const ii = match(
      events[i - 2],
      2,
      mode === "maj" ? ["m", "m7", "m9"] : ["dim", "m7b5"],
    );
    const seq = events.slice(i - (ii ? 2 : 1), i + 1);
    return [
      {
        start: seq[0].start,
        label:
          (ii ? (mode === "maj" ? "ii – " : "iiø / ii° – ") : "") +
          (mode === "maj" ? "V – I" : "V – i"),
        chords: seq.map((e) => formatChordId(e.id, key)).join(" → "),
      },
    ];
  });
}

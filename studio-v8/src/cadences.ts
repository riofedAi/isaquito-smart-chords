import { names, type Seg } from "./music";
// Harmonic patterns only: phrase boundaries cannot be inferred from labels.
export function cadences(grid: Seg[], key: string) {
  const [tonic, mode] = key.split(" "),
    root = names.indexOf(tonic);
  if (root < 0 || !["maj", "min"].includes(mode)) return [];
  const events = grid.filter(
    (s, i) => !i || grid[i - 1].id.split("/")[0] !== s.id.split("/")[0],
  );
  const match = (s: Seg | undefined, d: number, qualities: string[]) => {
    const id = s?.id.split("/")[0] || "",
      r = id.match(/^[A-G]#?/)?.[0];
    return (
      !!r &&
      names[(root + d) % 12] === r &&
      qualities.includes(id.slice(r.length))
    );
  };
  return events.flatMap((s, i) => {
    if (
      !match(
        s,
        0,
        mode === "maj" ? ["", "maj7", "maj9", "6"] : ["m", "m6", "mMaj7"],
      ) ||
      !match(events[i - 1], 7, ["", "7", "9"])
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
        chords: seq.map((e) => e.id).join(" → "),
      },
    ];
  });
}

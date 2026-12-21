export const names = "C C# D D# E F F# G G# A A# B".split(" ");
const fr: Record<string, string> = {
  A: "La",
  B: "Si",
  C: "Do",
  D: "Ré",
  E: "Mi",
  F: "Fa",
  G: "Sol",
};
export const note = (n: string, f = true) =>
  n.replace(
    /[A-G][#b]?/g,
    (x) =>
      (f ? fr[x[0]] : x[0]) + x.slice(1).replace("#", "♯").replace("b", "♭"),
  );
export type Seg = {
  id: string;
  start: number;
  end: number;
  bass?: string | null;
  detected?: string[];
  alternatives?: string[];
};
export function describe(s: Seg, templates: any[]) {
  const [id, slash] = s.id.split("/"),
    b = s.bass ?? slash;
  const root = id.match(/^[A-G][#b]?/)?.[0] ?? "";
  const flats = "C Db D Eb E F Gb G Ab A Bb B".split(" ");
  const spelling = root.endsWith("b") ? flats : names;
  const normalized = root.endsWith("b")
    ? names[flats.indexOf(root)] + id.slice(root.length)
    : id;
  const t = templates.find((x) => x.id === normalized);
  const roles: Record<number, string> = {
    0: "Fondamentale",
    2: "Seconde",
    3: "Tierce mineure",
    4: "Tierce majeure",
    5: "Quarte",
    6: "Quinte diminuée",
    7: "Quinte juste",
    8: "Quinte augmentée",
    9: "Sixte",
    10: "Septième mineure",
    11: "Septième majeure",
    14: "Neuvième",
  };
  const i =
    t && b ? t.notes.indexOf(Math.max(names.indexOf(b), flats.indexOf(b))) : -1;
  return {
    roles: t?.intervals.map((v: number) => roles[v]) ?? [],
    name: t
      ? note(spelling[t.root]) + " " + t.type.toLowerCase()
      : "Accord incertain",
    notes: t
      ? t.notes.map((n: number) => note(spelling[n]))
      : s.detected?.map((n) => note(n)) || [],
    bass: b ? note(b) : "Non déterminée",
    position:
      !b || !t
        ? "Non déterminé"
        : i < 0
          ? "Basse hors accord"
          : i === 0
            ? "Position fondamentale"
            : i === 1
              ? "1er renversement"
              : `${i}ᵉ renversement`,
  };
}
export const clock = (v: number) =>
  `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`;

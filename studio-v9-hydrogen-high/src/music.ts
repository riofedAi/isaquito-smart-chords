import {
  SHARP_NAMES,
  classifyInversion,
  formatChordId,
  formatKeyName,
  formatNote,
  normalizeChordId,
  parseChordSymbol,
  parsePitchClass,
  preferFlatsForKey,
  spellPitchClass,
  type ChordTemplateLike,
} from "./lib/harmony.mjs";

export const names = [...SHARP_NAMES];

export const note = (n: string, f = true) => formatNote(n, f);

export {
  classifyInversion,
  formatChordId,
  formatKeyName,
  normalizeChordId,
  parseChordSymbol,
  parsePitchClass,
  preferFlatsForKey,
  spellPitchClass,
};

export type Seg = {
  id: string;
  start: number;
  end: number;
  bass?: string | null;
  detected?: string[];
  alternatives?: string[];
  stable?: string[];
};

const ROLES: Record<number, string> = {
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

export function describe(
  s: Seg,
  templates: ChordTemplateLike[],
  key = "",
) {
  const parsed = parseChordSymbol(s.id);
  const inv = classifyInversion(s.id, templates, s.bass ?? null, key, true);
  const t = inv.template;
  const fallbackFlat =
    Boolean(parsed?.rawRoot.includes("b")) ||
    Boolean(parsed?.rawBass?.includes("b")) ||
    Boolean(s.bass?.includes("b"));

  return {
    roles: t?.intervals.map((v: number) => ROLES[v]) ?? [],
    name: t
      ? note(spellPitchClass(t.root, key, fallbackFlat)) +
        " " +
        (t.type || "").toLowerCase()
      : "Accord incertain",
    notes: t
      ? t.notes.map((n: number) =>
          note(spellPitchClass(n, key, fallbackFlat)),
        )
      : s.detected?.map((n) => note(n)) || [],
    bass: inv.bassDisplay,
    position: inv.position,
    inversion: inv.inversion,
    isSlashBass: inv.isSlashBass,
  };
}

export const clock = (v: number) =>
  `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`;

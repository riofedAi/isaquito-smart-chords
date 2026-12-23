export const SHARP_NAMES = Object.freeze([
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
]);

export const FLAT_NAMES = Object.freeze([
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
]);

const FRENCH_LETTERS = Object.freeze({
  A: "La",
  B: "Si",
  C: "Do",
  D: "Ré",
  E: "Mi",
  F: "Fa",
  G: "Sol",
});

export function mod12(n) {
  return ((n % 12) + 12) % 12;
}

export function parsePitchClass(symbol) {
  if (!symbol || typeof symbol !== "string") return -1;
  const clean = symbol.trim().replace(/♯/g, "#").replace(/♭/g, "b");
  const idxSharp = SHARP_NAMES.indexOf(clean);
  if (idxSharp >= 0) return idxSharp;
  const idxFlat = FLAT_NAMES.indexOf(clean);
  if (idxFlat >= 0) return idxFlat;
  if (clean === "Cb") return 11;
  if (clean === "Fb") return 4;
  if (clean === "E#") return 5;
  if (clean === "B#") return 0;
  return -1;
}

export function preferFlatsForKey(key) {
  if (!key || typeof key !== "string" || key.trim() === "—") return false;
  const [tonicRaw, modeRaw] = key.trim().split(/\s+/);
  const pc = parsePitchClass(tonicRaw);
  if (pc < 0) return false;
  const mode = (modeRaw || "maj").toLowerCase();
  if (tonicRaw.includes("b") || tonicRaw.includes("♭")) return true;
  if (mode === "min" || mode === "m" || mode === "minor") {
    // D min (2), G min (7), C min (0), F min (5), Bb min (10)
    return [0, 2, 5, 7, 10].includes(pc);
  }
  // F maj (5), Bb maj (10), Eb maj (3), Ab maj (8), Db maj (1)
  return [1, 3, 5, 8, 10].includes(pc);
}

export function spellPitchClass(pc, key = "", fallbackFlat = false) {
  if (!Number.isInteger(pc)) return "";
  const useFlats = key && key !== "—" ? preferFlatsForKey(key) : fallbackFlat;
  return (useFlats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)];
}

export function formatNote(n, french = true) {
  if (!n) return "";
  return n.replace(
    /[A-G][#b♯♭]?/g,
    (x) =>
      (french ? FRENCH_LETTERS[x[0]] : x[0]) +
      x.slice(1).replace("#", "♯").replace("b", "♭"),
  );
}

export function parseChordSymbol(id) {
  if (!id || id === "N") return null;
  const [basePart, slashPart] = String(id).trim().split("/");
  const m = basePart.match(/^([A-G](?:[#b♯♭])?)(.*)$/);
  if (!m) return null;
  const rawRoot = m[1].replace(/♯/g, "#").replace(/♭/g, "b");
  const suffix = m[2] ?? "";
  const rootPc = parsePitchClass(rawRoot);
  if (rootPc < 0) return null;
  const canonicalRoot = SHARP_NAMES[rootPc];
  let bassPc = null;
  let rawBass = null;
  if (slashPart !== undefined && slashPart !== "") {
    rawBass = slashPart.trim().replace(/♯/g, "#").replace(/♭/g, "b");
    const parsedBass = parsePitchClass(rawBass);
    if (parsedBass < 0) return null;
    bassPc = parsedBass;
  }
  const canonicalBase = canonicalRoot + suffix;
  const canonicalBass = bassPc !== null ? SHARP_NAMES[bassPc] : null;
  return {
    rootPc,
    suffix,
    bassPc,
    rawRoot,
    rawBass,
    canonicalBase,
    canonicalBass,
    canonicalId: canonicalBass ? `${canonicalBase}/${canonicalBass}` : canonicalBase,
  };
}

export function normalizeChordId(id) {
  if (!id || id === "N") return "N";
  const parsed = parseChordSymbol(id);
  return parsed ? parsed.canonicalId : id;
}

export function findTemplate(chordId, templates) {
  const parsed = parseChordSymbol(chordId);
  if (!parsed || !Array.isArray(templates)) return null;
  return templates.find((t) => t.id === parsed.canonicalBase) ?? null;
}

export function formatChordId(id, key = "") {
  if (!id || id === "N") return id || "N";
  const parsed = parseChordSymbol(id);
  if (!parsed) return id;
  const fallbackFlat =
    parsed.rawRoot.includes("b") || Boolean(parsed.rawBass?.includes("b"));
  const root = spellPitchClass(parsed.rootPc, key, fallbackFlat);
  const bass =
    parsed.bassPc !== null
      ? spellPitchClass(parsed.bassPc, key, fallbackFlat)
      : null;
  return bass && parsed.bassPc !== parsed.rootPc
    ? `${root}${parsed.suffix}/${bass}`
    : `${root}${parsed.suffix}`;
}

export function formatKeyName(key) {
  if (!key || key === "—") return "—";
  const [tonic, mode] = key.trim().split(/\s+/);
  const pc = parsePitchClass(tonic);
  if (pc < 0) return key;
  const spelled = spellPitchClass(pc, key, tonic.includes("b"));
  return mode ? `${spelled} ${mode}` : spelled;
}

/**
 * Single source of truth for theoretical chord inversion / bass position.
 * Rules:
 * - "Position fondamentale": bass equals chord root.
 * - "1er renversement": ONLY if chord has a 3rd (minor=3 or major=4) and bass equals that 3rd.
 * - "2e renversement": ONLY if chord has a perfect (7) or diminished (6) 5th and bass equals that 5th.
 * - "3e renversement": ONLY if chord has a 7th (10, 11, or 9 exclusively for dim7) and bass equals that 7th.
 * - For sus2, sus4, add9, 6/m6 with 6th in bass, 9/maj9/m9 with 9th in bass, aug with aug5 in bass,
 *   or any non-chord / non-inversion slash bass (e.g. A#sus4/D#, F#/B):
 *   returns "Basse : <note>" and NEVER a false inversion.
 */
export function classifyInversion(
  chordId,
  templates,
  bassOverride = null,
  key = "",
  french = true,
) {
  const parsed = parseChordSymbol(chordId);
  const template = findTemplate(chordId, templates);
  const bassCandidate =
    bassOverride !== undefined && bassOverride !== null && bassOverride !== ""
      ? String(bassOverride).trim()
      : parsed?.rawBass ?? null;
  const bassPc = bassCandidate ? parsePitchClass(bassCandidate) : null;

  if (!template || bassPc === null || bassPc < 0) {
    return {
      inversion: null,
      position: "Non déterminé",
      bassPc: null,
      bassSpelled: null,
      bassDisplay: "Non déterminée",
      isValidInversion: false,
      isSlashBass: false,
      template,
    };
  }

  const fallbackFlat =
    Boolean(parsed?.rawRoot.includes("b")) ||
    Boolean(bassCandidate?.includes("b"));
  const bassSpelled = spellPitchClass(bassPc, key, fallbackFlat);
  const bassDisplay = formatNote(bassSpelled, french);

  const rel = mod12(bassPc - template.root);
  const intervals = template.intervals || [];
  const hasMinorThird = intervals.includes(3);
  const hasMajorThird = intervals.includes(4);
  const thirdInterval = hasMinorThird ? 3 : hasMajorThird ? 4 : null;

  const hasDimFifth = intervals.includes(6);
  const hasPerfFifth = intervals.includes(7);
  const fifthInterval = hasDimFifth ? 6 : hasPerfFifth ? 7 : null;

  const hasMinSeventh = intervals.includes(10);
  const hasMajSeventh = intervals.includes(11);
  const hasDimSeventh = template.suffix === "dim7" && intervals.includes(9);
  const seventhInterval = hasMinSeventh
    ? 10
    : hasMajSeventh
      ? 11
      : hasDimSeventh
        ? 9
        : null;

  if (rel === 0) {
    return {
      inversion: 0,
      position: "Position fondamentale",
      bassPc,
      bassSpelled,
      bassDisplay,
      isValidInversion: true,
      isSlashBass: false,
      template,
    };
  }

  if (thirdInterval !== null && rel === thirdInterval) {
    return {
      inversion: 1,
      position: "1er renversement",
      bassPc,
      bassSpelled,
      bassDisplay,
      isValidInversion: true,
      isSlashBass: false,
      template,
    };
  }

  if (fifthInterval !== null && rel === fifthInterval) {
    return {
      inversion: 2,
      position: "2e renversement",
      bassPc,
      bassSpelled,
      bassDisplay,
      isValidInversion: true,
      isSlashBass: false,
      template,
    };
  }

  if (seventhInterval !== null && rel === seventhInterval) {
    return {
      inversion: 3,
      position: "3e renversement",
      bassPc,
      bassSpelled,
      bassDisplay,
      isValidInversion: true,
      isSlashBass: false,
      template,
    };
  }

  return {
    inversion: null,
    position: `Basse : ${bassDisplay}`,
    bassPc,
    bassSpelled,
    bassDisplay,
    isValidInversion: false,
    isSlashBass: true,
    template,
  };
}

export function getChordMidiPitches(id, templates) {
  const parsed = parseChordSymbol(id);
  const template = findTemplate(id, templates);
  if (!parsed || !template) return [];
  const pitches = new Set(template.intervals.map((i) => 60 + template.root + i));
  if (parsed.bassPc !== null) {
    pitches.add(48 + parsed.bassPc);
  }
  return Array.from(pitches).filter((p) => p >= 0 && p <= 127);
}

export const SHARP_NAMES: readonly string[];
export const FLAT_NAMES: readonly string[];

export interface ChordTemplateLike {
  id: string;
  root: number;
  suffix: string;
  type?: string;
  intervals: number[];
  notes: number[];
  signature?: string;
}

export interface ParsedChordSymbol {
  rootPc: number;
  suffix: string;
  bassPc: number | null;
  rawRoot: string;
  rawBass: string | null;
  canonicalBase: string;
  canonicalBass: string | null;
  canonicalId: string;
}

export interface InversionClassification {
  inversion: 0 | 1 | 2 | 3 | null;
  position: string;
  bassPc: number | null;
  bassSpelled: string | null;
  bassDisplay: string;
  isValidInversion: boolean;
  isSlashBass: boolean;
  template: ChordTemplateLike | null;
}

export function mod12(n: number): number;
export function parsePitchClass(symbol: string): number;
export function preferFlatsForKey(key?: string): boolean;
export function spellPitchClass(
  pc: number,
  key?: string,
  fallbackFlat?: boolean,
): string;
export function formatNote(n: string, french?: boolean): string;
export function parseChordSymbol(id: string): ParsedChordSymbol | null;
export function normalizeChordId(id: string): string;
export function findTemplate<T extends ChordTemplateLike>(
  chordId: string,
  templates: T[],
): T | null;
export function formatChordId(id: string, key?: string): string;
export function formatKeyName(key?: string): string;
export function classifyInversion(
  chordId: string,
  templates: ChordTemplateLike[],
  bassOverride?: string | null,
  key?: string,
  french?: boolean,
): InversionClassification;
export function getChordMidiPitches(
  id: string,
  templates: ChordTemplateLike[],
): number[];

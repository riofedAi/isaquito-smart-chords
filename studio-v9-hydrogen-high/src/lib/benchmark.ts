import {
  classifyInversion,
  parseChordSymbol,
  parsePitchClass,
  type ChordTemplateLike,
} from "./harmony.mjs";
import type { Seg } from "../music";

export interface TruthSegment {
  id: string;
  start: number;
  end: number;
  bass?: string | null;
}

export interface BenchmarkMetrics {
  name: string;
  profile: string;
  seconds: number;
  exactPct: number;
  qualityPct: number;
  bassPct: number;
  inversionPct: number;
  abstainPct: number;
  coveragePct: number;
  changesF1: number;
  beatsF1: number;
  downbeatsF1: number;
  keyMatch: boolean;
}

function pairEvents(a: number[], b: number[], toleranceSec: number): [number, number] {
  let j = 0;
  let hit = 0;
  for (const x of a) {
    while (j < b.length && b[j] < x - toleranceSec) j++;
    if (j < b.length && b[j] <= x + toleranceSec) {
      hit++;
      j++;
    }
  }
  return [2 * hit, a.length + b.length];
}

function f1FromPair([num, den]: [number, number]): number {
  return den > 0 ? (100 * num) / den : 100;
}

function chordChanges(segs: Array<{ id: string; start: number }>): number[] {
  const out: number[] = [];
  for (let i = 1; i < segs.length; i++) {
    if (segs[i - 1].id !== segs[i].id) out.push(segs[i].start);
  }
  return out;
}

export function keysEquivalent(a: string, b: string): boolean {
  const [ta, ma] = (a || "").trim().split(/\s+/);
  const [tb, mb] = (b || "").trim().split(/\s+/);
  const pa = parsePitchClass(ta);
  const pb = parsePitchClass(tb);
  return pa >= 0 && pa === pb && (ma || "") === (mb || "");
}

export function evaluatePrediction(params: {
  name: string;
  profile: string;
  pred: Seg[];
  truth: TruthSegment[];
  templates: ChordTemplateLike[];
  truthKey: string;
  predKey: string;
  truthBeats?: number[];
  predBeats?: number[];
  truthMeter?: number;
  predMeter?: number | null;
}): BenchmarkMetrics {
  const {
    name,
    profile,
    pred,
    truth,
    templates,
    truthKey,
    predKey,
    truthBeats = [],
    predBeats = [],
    truthMeter = 4,
    predMeter = 4,
  } = params;

  const totalSec =
    truth.reduce((acc, t) => acc + Math.max(0, t.end - t.start), 0) || 1;

  let exact = 0;
  let quality = 0;
  let bass = 0;
  let inversionOk = 0;
  let abstain = 0;

  for (const s of pred) {
    const sParsed = parseChordSymbol(s.id);
    const sBassPc =
      s.bass !== undefined && s.bass !== null
        ? parsePitchClass(s.bass)
        : sParsed?.bassPc ?? sParsed?.rootPc ?? -1;
    const sInv = classifyInversion(
      s.id,
      templates,
      s.bass ?? null,
      predKey,
      true,
    );

    for (const t of truth) {
      const overlap = Math.max(
        0,
        Math.min(s.end, t.end) - Math.max(s.start, t.start),
      );
      if (overlap <= 0) continue;

      if (s.id === "N") {
        abstain += overlap;
        continue;
      }

      const tParsed = parseChordSymbol(t.id);
      const tBassPc =
        t.bass !== undefined && t.bass !== null
          ? parsePitchClass(t.bass)
          : tParsed?.bassPc ?? tParsed?.rootPc ?? -1;
      const tInv = classifyInversion(
        t.id,
        templates,
        t.bass ?? null,
        truthKey,
        true,
      );

      if (sBassPc >= 0 && sBassPc === tBassPc) {
        bass += overlap;
      }
      if (sParsed && tParsed && sParsed.canonicalBase === tParsed.canonicalBase) {
        quality += overlap;
        if (sBassPc >= 0 && sBassPc === tBassPc) {
          exact += overlap;
        }
        if (sInv.inversion === tInv.inversion && sInv.isSlashBass === tInv.isSlashBass) {
          inversionOk += overlap;
        }
      }
    }
  }

  const changesPair = pairEvents(chordChanges(truth), chordChanges(pred), 0.2);
  const beatsPair = pairEvents(truthBeats, predBeats, 0.07);
  const truthDown = truthBeats.filter((_, i) => i % truthMeter === 0);
  const predDown =
    predMeter && predMeter > 0
      ? predBeats.filter((_, i) => i % predMeter === 0)
      : [];
  const downPair = pairEvents(truthDown, predDown, 0.07);

  const abstainPct = (100 * abstain) / totalSec;
  return {
    name,
    profile,
    seconds: +totalSec.toFixed(3),
    exactPct: +((100 * exact) / totalSec).toFixed(2),
    qualityPct: +((100 * quality) / totalSec).toFixed(2),
    bassPct: +((100 * bass) / totalSec).toFixed(2),
    inversionPct: +((100 * inversionOk) / totalSec).toFixed(2),
    abstainPct: +abstainPct.toFixed(2),
    coveragePct: +(100 - abstainPct).toFixed(2),
    changesF1: +f1FromPair(changesPair).toFixed(2),
    beatsF1: +f1FromPair(beatsPair).toFixed(2),
    downbeatsF1: +f1FromPair(downPair).toFixed(2),
    keyMatch: keysEquivalent(truthKey, predKey),
  };
}

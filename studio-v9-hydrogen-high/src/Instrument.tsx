import { useMemo } from "react";
import {
  Guitar,
  Piano,
  ChevronLeft,
  ChevronRight,
  Volume2,
} from "lucide-react";
import {
  classifyInversion,
  findTemplate,
  formatChordId,
  normalizeChordId,
  parseChordSymbol,
  spellPitchClass,
} from "./lib/harmony.mjs";
import { note } from "./music";

export type Template = {
  id: string;
  notes: number[];
  root: number;
  intervals: number[];
  suffix: string;
  type?: string;
};

const tuning = [40, 45, 50, 55, 59, 64];
const known: Record<string, string> = {
  C: "x32010",
  D: "xx0232",
  E: "022100",
  F: "133211",
  G: "320003",
  A: "x02220",
  B: "x24442",
  Em: "022000",
  Am: "x02210",
  Dm: "xx0231",
  Bm: "x24432",
  "G#m": "466444",
  "F#": "244322",
  Bsus4: "x24452",
  "E/B": "x22100",
};

type Shape = {
  frets: number[];
  digits: number[];
  cost: number;
  start: number;
  bar: number[];
};

const cache = new Map<string, Shape[]>();

export function shapes(id: string, templates: Template[]) {
  const canonical = normalizeChordId(id);
  if (cache.has(canonical)) return cache.get(canonical)!;
  const parsed = parseChordSymbol(canonical);
  const t = findTemplate(canonical, templates);
  const options: Shape[] = [];
  if (!t || !parsed) return [];
  const bass = parsed.bassPc ?? t.root;
  function walk(f: number[], midi: number[], lo: number, hi: number) {
    const i = f.length;
    if (i === 6) {
      if (
        Math.min(...midi) % 12 !== bass ||
        !t!.notes.every((n) => midi.some((m) => m % 12 === n))
      )
        return;
      const at = f.indexOf(lo),
        end = f.lastIndexOf(lo),
        bar =
          at >= 0 &&
          end > at &&
          f.slice(at, end + 1).every((x) => x >= lo) &&
          (hi >= lo + 2 || lo > 1 || end - at > 1)
            ? [at, end]
            : [];
      const digits = f.map(() => 0);
      let finger = 0;
      for (let k = lo; k <= hi; k++)
        for (let j = 0; j < 6; j++)
          if (f[j] === k) {
            if (k !== lo || !bar.length || j === at) finger++;
            digits[j] = finger;
          }
      if (finger > 4) return;
      const standard =
        f.map((v) => (v < 0 ? "x" : v)).join("") === known[canonical];
      // Conventional closed minor E-shape: index barre, ring and little fingers.
      if (
        bar[0] === 0 &&
        bar[1] === 5 &&
        f[1] === lo + 2 &&
        f[2] === lo + 2 &&
        f[3] === lo &&
        f[4] === lo
      ) {
        digits[1] = 3;
        digits[2] = 4;
      }
      const gaps = f
        .slice(
          f.findIndex((x) => x >= 0),
          f.map((x) => x >= 0).lastIndexOf(true) + 1,
        )
        .filter((x) => x < 0).length;
      const cost =
        (standard ? -6 : 0) +
        hi * 0.45 +
        (hi ? hi - lo : 0) * 0.6 +
        gaps * 4 +
        (6 - midi.length) * 1.3 +
        bar.length * 0.4;
      options.push({ frets: f, digits, bar, cost, start: hi <= 4 ? 1 : lo });
      return;
    }
    walk([...f, -1], midi, lo, hi);
    for (let fret = 0; fret <= 12; fret++) {
      const n = tuning[i] + fret;
      if (!midi.length ? n % 12 !== bass : !t!.notes.includes(n % 12)) continue;
      const l = fret ? Math.min(lo, fret) : lo,
        h = Math.max(hi, fret);
      if (h - l > 3) continue;
      walk([...f, fret], [...midi, n], l, h);
    }
  }
  walk([], [], Infinity, 0);
  options.sort((a, b) => a.cost - b.cost);
  cache.set(canonical, options);
  return options;
}

export function choose(options: Shape[], prev?: Shape) {
  const cost = (o: Shape) =>
    o.cost +
    (prev
      ? Math.abs(prev.start - o.start) * 0.65 +
        o.frets.reduce(
          (v, f, i) =>
            v +
            (f === prev.frets[i] && f > 0
              ? -1
              : Math.min(4, Math.abs(f - prev.frets[i])) * 0.15),
          0,
        )
      : 0);
  const sorted = [...options].sort((a, b) => cost(a) - cost(b));
  return [
    ...new Set([
      ...sorted.filter(
        (s, i) => sorted.findIndex((v) => v.start === s.start) === i,
      ),
      ...sorted,
    ]),
  ].slice(0, 4);
}

let ctx: AudioContext;
function play(midi: number[], g: boolean) {
  ctx ??= new AudioContext();
  void ctx.resume();
  midi.forEach((m, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      s = ctx.currentTime + (g ? i * 0.045 : 0);
    osc.type = "triangle";
    osc.frequency.value = 440 * 2 ** ((m - 69) / 12);
    gain.gain.setValueAtTime(0, s);
    gain.gain.linearRampToValueAtTime(0.12, s + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, s + 2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(s);
    osc.stop(s + 2);
  });
}

export type InstrumentSettings = {
  g: boolean;
  variation: Record<string, number>;
};

function voicing(
  id: string,
  previous: string,
  templates: Template[],
  settings: InstrumentSettings,
) {
  const { g, variation } = settings;
  const canonical = normalizeChordId(id);
  const prevCanonical = normalizeChordId(previous);
  const list = choose(
    shapes(canonical, templates),
    shapes(prevCanonical, templates)[variation[prevCanonical + true] || 0],
  );
  const parsed = parseChordSymbol(canonical);
  const t = findTemplate(canonical, templates);
  const n = g ? list.length : t ? t.notes.length : 0;
  const index = (variation[canonical + g] || 0) % Math.max(1, n);
  const v = list[index];
  const bassPc = parsed?.bassPc ?? t?.root ?? 0;
  const midi = g
    ? v?.frets.flatMap((f, i) => (f < 0 ? [] : [tuning[i] + f])) || []
    : t
      ? [
          36 + bassPc,
          ...t.intervals
            .map((x, i) => 48 + t.root + x + (i < index ? 12 : 0))
            .sort((a, b) => a - b),
        ]
      : [];
  return { list, n, index, v, t, midi, canonical };
}

export function auditionChord(
  id: string,
  previous: string,
  templates: Template[],
  settings: InstrumentSettings,
) {
  const { midi } = voicing(id, previous, templates, settings);
  if (midi.length) play(midi, settings.g);
}

export default function Instrument({
  id,
  previous,
  templates,
  settings,
  update,
  keySignature = "",
  bassOverride = null,
}: {
  id: string;
  previous: string;
  templates: Template[];
  settings: InstrumentSettings;
  update: React.Dispatch<React.SetStateAction<InstrumentSettings>>;
  keySignature?: string;
  bassOverride?: string | null;
}) {
  const { g, variation } = settings;
  const { n, index, v, t, midi, canonical } = useMemo(
    () => voicing(id, previous, templates, settings),
    [id, previous, templates, settings],
  );

  const displayedId = useMemo(
    () => (id === "N" ? "—" : note(formatChordId(id, keySignature), false)),
    [id, keySignature],
  );

  const harmonic = useMemo(() => {
    if (id === "N" || !t) return null;
    const parsed = parseChordSymbol(id);
    const effectiveBass =
      bassOverride ??
      (parsed?.bassPc !== null && parsed?.bassPc !== undefined
        ? spellPitchClass(parsed.bassPc, keySignature)
        : spellPitchClass(t.root, keySignature));
    return classifyInversion(
      id,
      templates as any,
      effectiveBass,
      keySignature,
      true,
    );
  }, [id, t, templates, bassOverride, keySignature]);

  const setG = (value: boolean) => update((s) => ({ ...s, g: value }));
  const move = (d: number) =>
    update((s) => ({
      ...s,
      variation: { ...variation, [canonical + g]: (index + d + n) % n },
    }));

  const parsed = parseChordSymbol(id);
  const useFallbackFlat = Boolean(parsed?.rawRoot.includes("b"));

  return (
    <aside className="panel instrument">
      <div className="tabs">
        {["Guitare", "Piano"].map((a, i) => (
          <button
            key={a}
            className={g === !i ? "active" : ""}
            onClick={() => setG(!i)}
          >
            {i ? <Piano /> : <Guitar />}
            {a}
          </button>
        ))}
      </div>
      <div className="chordrow">
        <div className="chord">{displayedId}</div>{" "}
        <button
          className="icon"
          title="Écouter l’accord"
          disabled={!midi.length}
          onClick={() => play(midi, g)}
        >
          <Volume2 />
        </button>
      </div>
      <div className="notes">
        {t
          ? [
              ...new Set([
                ...(parsed?.bassPc !== null && parsed?.bassPc !== undefined
                  ? [
                      spellPitchClass(
                        parsed.bassPc,
                        keySignature,
                        useFallbackFlat,
                      ),
                    ]
                  : []),
                ...t.notes.map((p) =>
                  spellPitchClass(p, keySignature, useFallbackFlat),
                ),
              ]),
            ]
              .map((p) => note(p, false))
              .join("  ·  ")
          : "Indéterminé"}
      </div>
      {harmonic && t && (
        <div className="harmonic-meta">
          <span>
            {note(
              spellPitchClass(t.root, keySignature, useFallbackFlat),
              true,
            )}{" "}
            {t.type?.toLowerCase() ?? ""}
          </span>
          <span className="pos-badge">{harmonic.position}</span>
        </div>
      )}
      {g && v ? (
        <svg
          viewBox="0 0 270 223"
          className="neck"
          aria-label="Diagramme de guitare"
        >
          <g textAnchor="middle">
            {tuning.map((_, i) => (
              <g key={i}>
                <path
                  d={`M${40 + i * 38} 31v148`}
                  stroke="#808c9d"
                  strokeWidth={2 - i * 0.2}
                />
                {i < 5 && (
                  <path
                    d={`M40 ${31 + i * 37}h190`}
                    stroke={i === 0 && v.start === 1 ? "#d9e4ee" : "#667082"}
                    strokeWidth={i === 0 && v.start === 1 ? 4 : 1.4}
                  />
                )}
              </g>
            ))}
            {v.bar.length > 0 && (
              <path
                stroke="var(--accent)"
                strokeWidth="25"
                strokeLinecap="round"
                d={`M${40 + v.bar[0] * 38} ${49.5 + 37 * (v.frets[v.bar[0]] - v.start)}h${38 * (v.bar[1] - v.bar[0])}`}
              />
            )}
            {v.frets.map((f, i) => {
              const x = 40 + i * 38,
                y = 49.5 + 37 * (f - v.start);
              return (
                <g key={i}>
                  <text x={x} y="18" fontSize="19" fill="#a2adbc">
                    {f === -1 ? "×" : f === 0 ? "○" : ""}
                  </text>
                  {f > 0 && (
                    <>
                      <circle cx={x} cy={y} r="13" fill="var(--accent)" />
                      <text
                        x={x}
                        y={y + 5}
                        fontWeight="800"
                        fontSize="14"
                        fill="#082620"
                      >
                        {v.digits[i]}
                      </text>
                    </>
                  )}
                  <text x={x} y="205" fill="#b7c2cf" fontSize="14">
                    {f < 0
                      ? ""
                      : note(
                          spellPitchClass(
                            (tuning[i] + f) % 12,
                            keySignature,
                            useFallbackFlat,
                          ),
                          false,
                        )}
                  </text>
                </g>
              );
            })}
            <text x="16" y="54" fill="#8994a7" fontSize="13">
              {v.start}
            </text>
          </g>
        </svg>
      ) : !g && t ? (
        <div className="keys">
          {Array.from(
            { length: midi.some((m) => m >= 72) ? 48 : 36 },
            (_, i) => {
              const black = [1, 3, 6, 8, 10].includes(i % 12);
              return (
                <div
                  key={i}
                  className={
                    (black ? "black " : "") +
                    (midi.includes(i + 36) ? "hit" : "")
                  }
                >
                  {midi.includes(i + 36) ? midi.indexOf(i + 36) || "G" : ""}
                </div>
              );
            },
          )}
        </div>
      ) : (
        <div className="unknown">Aucune position disponible</div>
      )}
      {n > 0 && (
        <div className="positions">
          <button
            title="Position précédente"
            disabled={n < 2}
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          Position {index + 1} / {n}
          <button
            title="Position suivante"
            disabled={n < 2}
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </aside>
  );
}

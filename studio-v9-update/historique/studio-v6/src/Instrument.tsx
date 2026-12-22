import { useState, useEffect, useRef } from "react";
import { Guitar, Piano, Box, Volume2, X } from "lucide-react";
const names = "C C# D D# E F F# G G# A A# B".split(" ");
const french = "Do Do♯ Ré Ré♯ Mi Fa Fa♯ Sol Sol♯ La La♯ Si".split(" ");
export function label(id: string, fr = false) {
  return id === "N"
    ? "—"
    : id.replace(/[A-G]#?/g, (x) =>
        fr ? french[names.indexOf(x)] : x.replace("#", "♯"),
      );
}
let context: AudioContext;
function preview(notes: number[]) {
  context ??= new AudioContext();
  void context.resume();
  notes.forEach((n, i) => {
    const o = context.createOscillator(),
      g = context.createGain(),
      s = context.currentTime + i * 0.045;
    o.type = "triangle";
    o.frequency.value = 440 * 2 ** ((n - 69) / 12);
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(0.13, s + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 2);
    o.connect(g).connect(context.destination);
    o.start(s);
    o.stop(s + 2);
  });
}
const dynamic = (url: string) => import(/* @vite-ignore */ url);
const load = Promise.all([
  dynamic("/instrument.mjs"),
  dynamic("/astra/dsp.mjs"),
]);
export default function Instrument({ id, fr }: { id: string; fr: boolean }) {
  const [modules, setModules] = useState<any>(null),
    [mode, setMode] = useState("guitar"),
    [box, setBox] = useState(false),
    [angle, turn] = useState(-9);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    load.then(setModules);
  }, []);
  useEffect(() => {
    if (canvas.current && modules)
      modules[0].drawInstrument(canvas.current, id, mode, angle);
  }, [id, mode, angle, box, modules]);
  const [name, bass] = id.split("/"),
    t = modules?.[1].TEMPLATES.find((x: any) => x.id === name);
  const g = mode === "guitar",
    v = t && modules[0].voicing(t, bass ? names.indexOf(bass) : null),
    frets: number[] = v?.frets || [],
    start = Math.max(1, ...frets.map((f) => f - 4));
  const midi = g
    ? frets
        .map((f, i) => (f < 0 ? -1 : [40, 45, 50, 55, 59, 64][i] + f))
        .filter((n) => n >= 0)
    : t
      ? [
          ...(bass ? [36 + names.indexOf(bass)] : []),
          ...t.intervals.map((i: number) => 48 + t.root + i),
        ]
      : [];
  return (
    <section className="panel instrument">
      <div className="flex items-center gap-2 instrumentBar">
        <div className="tabs">
          {["guitar", "piano"].map((x, i) => (
            <button
              key={x}
              className={mode === x ? "selected" : ""}
              onClick={() => setMode(x)}
            >
              {i ? <Piano /> : <Guitar />}
              {i ? "Piano" : "Guitare"}
            </button>
          ))}
        </div>
        <button className="box" onClick={() => setBox(true)}>
          <Box /> 3D
        </button>
        <button
          className="listen"
          title="Écouter l’accord"
          disabled={!midi.length}
          onClick={() => preview(midi)}
        >
          <Volume2 />
        </button>
      </div>
      {g ? (
        <svg className="neck" viewBox="0 0 242 202">
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i}>
              <path
                d={`M41 ${26 + 29 * i}H201 M${41 + 32 * i} 26V171`}
                stroke="#657186"
                strokeWidth={1.3}
              />
              {i < 5 && (
                <text x="15" y={45 + i * 29} fill="#8a97ad" fontSize="11">
                  {start + i}
                </text>
              )}
            </g>
          ))}
          {start === 1 && (
            <path d="M40 26H202" stroke="#c0ccda" strokeWidth="4" />
          )}
          {frets.map((f, i) => {
            const x = 41 + i * 32,
              y = 40.5 + 29 * (f - start);
            return (
              <g key={i} textAnchor="middle">
                <text x={x} y="16" fill="#a7b6ca" fontSize="15">
                  {f < 0 ? "×" : f === 0 ? "○" : ""}
                </text>
                {f > 0 && <circle cx={x} cy={y} r="10" fill="#36e3cd" />}
                <text
                  x={x}
                  y="192"
                  fill={f < 0 ? "#66748a" : "#dce6f2"}
                  fontSize="12"
                >
                  {f < 0
                    ? "–"
                    : label(names[([40, 45, 50, 55, 59, 64][i] + f) % 12], fr)}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <div className="keys">
          {Array.from({ length: 48 }, (_, i) => {
            const black = names[i % 12].includes("#");
            return black && i === 47 ? null : (
              <div
                key={i}
                className={
                  (black ? "black " : "") + (midi.includes(i + 36) ? "lit" : "")
                }
              />
            );
          })}
        </div>
      )}
      {g && (v?.missing > 0 || (bass && names[v?.low] !== bass)) && (
        <small>Position simplifiée · basse à vérifier</small>
      )}
      {box && (
        <div className="shade" onClick={() => setBox(false)}>
          <div className="dialog wide" onClick={(e) => e.stopPropagation()}>
            <div className="line">
              <h2>
                {label(id, fr)} · {g ? "Guitare" : "Piano"} 3D
              </h2>
              <button onClick={() => setBox(false)}>
                <X />
              </button>
            </div>
            <canvas width="1000" height="510" ref={canvas} />
            <label>
              Rotation
              <input
                type="range"
                min="-28"
                max="28"
                value={angle}
                onChange={(e) => turn(+e.target.value)}
              />
            </label>
            {g && (
              <p>
                Cases, du grave à l’aigu :{" "}
                {frets.map((f) => (f < 0 ? "×" : f)).join(" · ")}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

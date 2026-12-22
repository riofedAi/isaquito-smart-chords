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
      <div className="line">
        <h2>Positions</h2>
        <button className="box" onClick={() => setBox(true)}>
          <Box /> Vue 3D
        </button>
      </div>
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
      <div className="current">
        <strong>{label(id, fr)}</strong>
        <div>
          <b>
            {t ? french[t.root] + " " + t.type.toLowerCase() : "En attente"}
          </b>
          <small>
            {t?.notes.map((n: number) => label(names[n], fr)).join("  ·  ")}
          </small>
        </div>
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
        <svg className="neck" viewBox="0 0 354 164">
          <defs>
            <linearGradient id="wood" x2="0" y2="1">
              <stop stopColor="#644537" />
              <stop offset=".5" stopColor="#382820" />
              <stop offset="1" stopColor="#533b31" />
            </linearGradient>
            <linearGradient id="silver" x2="1" y2="0">
              <stop stopColor="#777" />
              <stop offset=".42" stopColor="#efeee6" />
              <stop offset="1" stopColor="#736959" />
            </linearGradient>
          </defs>
          <rect
            x="28"
            y="6"
            width="322"
            height="132"
            rx="5"
            fill="url(#wood)"
          />
          {Array.from({ length: 95 }, (_, i) => (
            <path
              key={i}
              d={`M30 ${8 + i * 1.34}q130 ${Math.sin(i) * 6} 318 0`}
              stroke={i % 3 ? "#150e0b" : "#cb9878"}
              opacity=".18"
            />
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i}>
              <rect
                x={28 + 63.6 * i}
                y="6"
                width={i ? 4 : 7}
                height="132"
                fill={!i && start === 1 ? "#e6ddc8" : "url(#silver)"}
              />
              {i > 0 && (
                <text
                  x={63 * i}
                  y="158"
                  fill="#969dab"
                  fontSize="12"
                  textAnchor="middle"
                >
                  {i + start - 1}
                </text>
              )}
              {[3, 5, 7, 9, 12].includes(i + start - 1) && i > 0 && (
                <circle cx={63 * i} cy="72" r="5" fill="#b5a795" />
              )}
            </g>
          ))}
          {[...frets].reverse().map((f, i) => {
            const y = 17 + 22 * i,
              x = 63 * (f - start + 1);
            return (
              <g key={i}>
                <path
                  d={`M33 ${y + 1}H350`}
                  stroke="#201713"
                  strokeWidth={2 + i * 0.5}
                />
                <path
                  d={`M33 ${y}H350`}
                  stroke="#d4d0c6"
                  strokeWidth={1 + i * 0.42}
                />
                <text
                  x="11"
                  y={y + 4}
                  fill="#abb2c2"
                  textAnchor="middle"
                  fontSize="13"
                >
                  {f < 0 ? "×" : f === 0 ? "○" : "EBGDAE"[i]}
                </text>
                {f > 0 && (
                  <>
                    <circle
                      cx={x}
                      cy={y}
                      r="11"
                      fill="#377bff"
                      stroke="#a4c6ff"
                      strokeWidth="1.4"
                    />
                    <text
                      fontSize="10"
                      fontWeight="700"
                      textAnchor="middle"
                      fill="white"
                      x={x}
                      y={y + 3.5}
                    >
                      {label(names[([64, 59, 55, 50, 45, 40][i] + f) % 12])}
                    </text>
                  </>
                )}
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
      {v?.missing > 0 && g && <small>Position simplifiée</small>}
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

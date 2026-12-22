import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Library,
  Mic,
  Settings2,
  Upload,
  ChevronDown,
  Download,
  Music2,
  Metronome,
  Repeat2,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Volume2,
  VolumeX,
  LayoutGrid,
  Maximize2,
  Minimize2,
  X,
  Check,
  FileText,
  Activity,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  AudioWaveform,
  Cpu,
  Music4,
  Ellipsis,
  Headphones,
} from "lucide-react";
import Instrument from "./Instrument";
import { clock, describe, note, type Seg } from "./music";
import one from "./il-nous-appartient-tous.json";
import two from "./refais-ma-vie.json";

type Track = {
  title: string;
  src: string;
  data: {
    key: string;
    duration: number;
    wave: number[];
    rhythm: { offset: number; bpm: number };
    profiles: Record<string, Seg[]>;
  };
};
const initial: Track[] = [
  {
    title: "Il nous appartient tous",
    src: "/audio/il-nous-appartient-tous.m4a",
    data: one,
  },
  { title: "Refais ma vie", src: "/audio/refais-ma-vie.m4a", data: two },
];
const versions: Record<string, string> = {
  v6: "ASTRA 6",
  v51: "ASTRA 5.1",
  v5: "ASTRA 5 enrichi",
  v4: "ASTRA 4",
};
const dsp = "/astra/dsp.mjs";
function App() {
  const [library, setLibrary] = useState(initial),
    [track, setTrack] = useState(initial[0]),
    [modal, setModal] = useState(""),
    [templates, setTemplates] = useState<any[]>([]);
  const [version, profile] = useState("v6"),
    [fr, french] = useState(false),
    [detailed, detail] = useState(false),
    [follow, auto] = useState(true),
    [full, expand] = useState(false);
  const [time, setTime] = useState(10),
    [playing, play] = useState(false),
    [speed, rate] = useState(1),
    [volume, vol] = useState(0.74),
    [loop, repeat] = useState<number | null>(null),
    [meter, metre] = useState(4),
    [tempo, bpm] = useState(0),
    [shift, offset] = useState(0);
  const [mic, live] = useState("N"),
    [error, err] = useState(""),
    [progress, update] = useState(0);
  const audio = useRef<HTMLAudioElement>(null),
    file = useRef<HTMLInputElement>(null),
    grid = useRef<HTMLDivElement>(null),
    task = useRef<Worker | null>(null),
    generation = useRef(0);
  const { duration, wave, key, rhythm, profiles } = track.data,
    segments = profiles[version],
    speedBpm = tempo || rhythm.bpm || 120,
    beat = 60 / speedBpm,
    start = (rhythm.offset || 0) + shift,
    bar = beat * meter,
    count = Math.max(1, Math.ceil((duration - start) / bar)),
    index = Math.max(
      0,
      Math.min(count * meter - 1, Math.floor((time - start + 0.001) / beat)),
    ),
    measure = Math.floor(index / meter);
  const bars = useMemo(() => {
    let i = 0;
    return Array.from({ length: count }, (_, m) =>
      Array.from({ length: meter }, (_, n) => {
        const at = start + (m * meter + n) * beat;
        const sample = Math.min(
          duration - 0.001,
          Math.max(0, at + beat * 0.46),
        );
        while (i < segments.length - 1 && segments[i].end <= sample) i++;
        return { at, s: segments[i] || { id: "N", start: at, end: at + beat } };
      }),
    );
  }, [segments, count, meter, beat, duration, start]);
  const current =
      segments.find((s) => s.start <= time && s.end > time) ||
      bars[measure][index % meter].s,
    info = describe(current, templates),
    symbol = (s: Seg) => (s.id === "N" ? "—" : note(s.id, fr));
  function seek(t: number) {
    const v = Math.min(duration, Math.max(0, t));
    if (audio.current) audio.current.currentTime = v;
    setTime(v);
  }
  function go(t: number) {
    repeat(null);
    seek(t);
  }
  function toggle() {
    const a = audio.current!;
    if (!a.paused) a.pause();
    else
      a.play().catch(() => {
        err("Lecture impossible. Vérifiez le format audio.");
        setModal("Lecture");
      });
  }
  function open(t: Track) {
    audio.current?.pause();
    setTrack(t);
    go(0);
    bpm(0);
    offset(0);
    metre(4);
    setModal("");
    grid.current?.scrollTo(0, 0);
  }
  function close() {
    generation.current++;
    task.current?.terminate();
    setModal("");
    err("");
  }
  useEffect(() => {
    import(/* @vite-ignore */ dsp).then((m) => setTemplates(m.TEMPLATES));
  }, []);
  useEffect(() => {
    const a = audio.current!;
    a.volume = volume;
    a.playbackRate = speed;
  }, [volume, speed, track]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    function tick() {
      const a = audio.current!;
      if (
        loop !== null &&
        a.currentTime >= Math.min(duration - 0.025, start + (loop + 1) * bar)
      )
        a.currentTime = Math.max(0, start + loop * bar);
      setTime((v) =>
        Math.abs(v - a.currentTime) >= 0.045 ? a.currentTime : v,
      );
      raf = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(raf);
  }, [playing, loop, bar, start, duration]);
  useEffect(() => {
    if (!follow) return;
    const el = grid.current?.children[measure] as HTMLElement,
      g = grid.current;
    if (!g || !el) return;
    if (
      el.offsetTop < g.scrollTop ||
      el.offsetTop + el.offsetHeight > g.scrollTop + g.clientHeight
    )
      g.scrollTo({ top: el.offsetTop, behavior: "smooth" });
  }, [follow, measure, full, detailed]);
  useEffect(() => {
    function hot(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        expand(false);
      }
      if (
        modal ||
        ["INPUT", "SELECT", "BUTTON"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight") go(time + beat);
      if (e.key === "ArrowLeft") go(time - beat);
    }
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  });
  useEffect(() => {
    if (modal !== "Microphone") return;
    live("N");
    audio.current?.pause();
    let stop = false,
      stream: MediaStream | undefined,
      ctx: AudioContext | undefined,
      w: Worker | undefined,
      timer = 0;
    async function listen() {
      try {
        ctx = new AudioContext();
        await ctx.resume();
        const source = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        if (stop) {
          source.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = source;
        const analyzer = ctx.createAnalyser();
        analyzer.fftSize = 8192;
        ctx.createMediaStreamSource(stream).connect(analyzer);
        w = new Worker("/live.mjs", { type: "module" });
        w.onmessage = ({ data }) =>
          data.error ? err(data.error) : live(data.id);
        timer = window.setInterval(() => {
          const samples = new Float32Array(8192);
          analyzer.getFloatTimeDomainData(samples);
          w?.postMessage({ samples, rate: ctx?.sampleRate });
        }, 120);
      } catch {
        if (!stop)
          err(
            "Microphone inaccessible. Autorisez son accès dans votre navigateur via HTTPS ou localhost.",
          );
      }
    }
    void listen();
    return () => {
      stop = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      w?.terminate();
      void ctx?.close();
    };
  }, [modal]);
  async function analyze(f: File) {
    const id = ++generation.current;
    update(0);
    err("");
    setModal("Analyse locale");
    audio.current?.pause();
    try {
      if (f.size > 120 * 1024 * 1024) throw Error("Taille maximale : 120 Mo.");
      const b = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(
        await f.arrayBuffer(),
      );
      if (id !== generation.current) return;
      if (b.duration < 0.5 || b.duration > 900)
        throw Error("Durée requise : 0,5 seconde à 15 minutes.");
      const pcm = new Float32Array(b.length);
      for (let i = 0; i < b.numberOfChannels; i++) {
        const channel = b.getChannelData(i);
        for (let j = 0; j < pcm.length; j++)
          pcm[j] += channel[j] / b.numberOfChannels;
      }
      const w = (task.current = new Worker("/worker.mjs", { type: "module" }));
      w.onerror = () => err("Moteur indisponible");
      w.onmessage = ({ data }) => {
        if (id !== generation.current) return;
        if (data.error) return err(data.error);
        if (!data.result) return update(data.progress);
        const t = {
          title: f.name.replace(/\.[^.]+$/, ""),
          src: URL.createObjectURL(f),
          data: data.result,
        };
        setLibrary((x) => [...x, t]);
        open(t);
        w.terminate();
      };
      w.postMessage(pcm, [pcm.buffer]);
    } catch (e) {
      if (id === generation.current)
        err(e instanceof Error ? e.message : "Format audio non pris en charge");
    }
  }
  function download(format: string) {
    const csv = [
      "Début (s);Fin (s);Symbole;Nom;Notes;Basse estimée;Position",
      ...segments.map((s) => {
        const d = describe(s, templates);
        return [
          s.start,
          s.end,
          s.id,
          d.name,
          d.notes.join(" "),
          d.bass,
          d.position,
        ].join(";");
      }),
    ].join("\n");
    const blob = new Blob(
      [
        format === "csv"
          ? "\uFEFF" + csv
          : JSON.stringify(
              {
                title: track.title,
                profile: version,
                bpm: speedBpm,
                meter,
                start,
                key,
                segments,
              },
              null,
              2,
            ),
      ],
      { type: format === "csv" ? "text/csv" : "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = track.title + "." + format;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const chart = useMemo(
    () => (
      <div className="measures" ref={grid}>
        {bars.map((row, m) => {
          const selected = m === measure;
          const runs = row.reduce<{ s: Seg; n: number }[]>((list, x, n) => {
            if (
              x.at < duration &&
              (!list.length || list[list.length - 1].s.id !== x.s.id)
            )
              list.push({ s: x.s, n });
            return list;
          }, []);
          return (
            <div
              className={
                "cell " +
                (selected ? "selected " : "") +
                (detailed ? "detailed" : "")
              }
              key={m}
            >
              <small>{m + 1}</small>
              {selected && <AudioWaveform className="pulse" />}
              <div
                className={
                  "chords " +
                  (runs.length > 1 ? `multi size${runs.length}` : "")
                }
              >
                {runs.map(({ s, n }) => {
                  const d = describe(s, templates);
                  return (
                    <button
                      key={n}
                      onClick={() => go(Math.max(row[n].at, s.start))}
                      title={`${d.name} · ${d.notes.join(" – ")} · Basse : ${d.bass} · ${d.position}`}
                    >
                      <strong>{symbol(s)}</strong>
                      <span>{d.name}</span>
                      {detailed && (
                        <em>
                          {d.notes.join(" · ")}
                          <br />
                          Basse : {d.bass}
                          <br />
                          {d.position}
                        </em>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="beats">
                {row.map(({ at }, n) => (
                  <button
                    key={n}
                    disabled={at >= duration}
                    onClick={() => go(Math.max(at, row[n].s.start))}
                    aria-label={`Mesure ${m + 1}, temps ${n + 1}`}
                    className={selected && n <= index % meter ? "lit" : ""}
                  >
                    <i />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    ),
    [bars, index, detailed, templates, fr, duration, meter, measure],
  );
  const upload = (
    <button className="primary" onClick={() => file.current?.click()}>
      <Upload />
      <span>
        Importer<span className="desk"> un audio</span>
      </span>
    </button>
  );
  const player = (
    <section className="player panel">
      <div className="trackHead flex justify-between gap-3">
        <div className="min-w-0">
          <h1>{track.title}</h1>
          <div className="meta flex items-center">
            <span>
              <Music2 />
              {note(key.split(" ")[0])}
              {key.includes("maj")
                ? " majeur"
                : key.includes("min")
                  ? " mineur"
                  : ""}
            </span>
            <i />
            <span>
              <Metronome />
              {speedBpm.toLocaleString("fr-FR")} BPM
            </span>
            <i />
            <button
              title="Régler le rythme"
              onClick={() => setModal("Réglages")}
            >
              <Music4 />
              {meter}/4
            </button>
          </div>
        </div>
        <div className="flex gap-2 actions">
          <button
            className="engine"
            onClick={() => setModal("Moteur d’analyse")}
          >
            <Cpu />
            {versions[version]}
            <ChevronDown />
          </button>
          <button
            className="exportBtn"
            title="Exporter"
            onClick={() => setModal("Exporter")}
          >
            <Download />
            <span className="desk">Exporter</span>
          </button>
          <button
            className="exportBtn more"
            title="Plus d’options"
            onClick={() => setModal("Morceau")}
          >
            <Ellipsis />
          </button>
        </div>
      </div>
      <div
        className="wave"
        style={
          { "--position": `${(time / duration) * 100}%` } as React.CSSProperties
        }
      >
        <div className="bars">
          {wave.map((v, i) => (
            <b
              key={i}
              style={{ height: `${Math.max(3, v * 99)}%` }}
              className={i / wave.length < time / duration ? "ahead" : ""}
            />
          ))}
        </div>
        <div className="cursor" />
        <input
          type="range"
          aria-label="Position de lecture"
          min={0}
          max={duration}
          step={0.01}
          value={time}
          onChange={(e) => go(+e.target.value)}
        />
      </div>
      <div className="transport">
        <div className="time">
          <b>{clock(time)}</b> <span>/</span> {clock(duration)}
        </div>
        <div className="controls">
          <button
            title="Boucler la mesure"
            className={loop !== null ? "active" : ""}
            onClick={() => {
              repeat(loop === null ? measure : null);
              if (loop === null) seek(start + measure * bar);
            }}
          >
            <Repeat2 />
          </button>
          <button
            title="Mesure précédente"
            onClick={() => go(start + (measure - 1) * bar)}
          >
            <SkipBack fill="currentColor" />
          </button>
          <button
            className="play"
            aria-label={playing ? "Pause" : "Lire"}
            onClick={toggle}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <button
            title="Mesure suivante"
            onClick={() => go(start + (measure + 1) * bar)}
          >
            <SkipForward fill="currentColor" />
          </button>
          <button
            className="speed"
            title="Vitesse"
            onClick={() => setModal("Vitesse de lecture")}
          >
            {speed}×
          </button>
        </div>
        <div className="volume">
          <button title="Son" onClick={() => vol(volume ? 0 : 0.74)}>
            {volume ? <Volume2 /> : <VolumeX />}
          </button>
          <input
            aria-label="Volume"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => vol(+e.target.value)}
            style={{
              background: `linear-gradient(to right,var(--mint) ${volume * 100}%,#384356 ${volume * 100}%)`,
            }}
          />
        </div>
      </div>
    </section>
  );
  return (
    <>
      <header>
        <div className="wrap">
          <button
            className="brand"
            onClick={() => {
              close();
              expand(false);
            }}
          >
            <span className="mark">
              {[13, 25, 37, 21, 31, 17, 9].map((h, i) => (
                <i key={i} style={{ height: h }} />
              ))}
            </span>
            <span>
              ISAQUITO<small>SMART CHORDS</small>
            </span>
          </button>
          <nav>
            {[
              ["Studio", AudioLines],
              ["Bibliothèque", Library],
              ["Microphone", Mic],
            ].map(([name, Icon]: any) => (
              <button
                key={name}
                className={
                  modal === name ||
                  (name === "Studio" &&
                    !["Bibliothèque", "Microphone"].includes(modal))
                    ? "chosen"
                    : ""
                }
                onClick={() => {
                  close();
                  setModal(name === "Studio" ? "" : name);
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button title="Réglages" onClick={() => setModal("Réglages")}>
              <Settings2 />
            </button>
            {upload}
          </div>
        </div>
      </header>
      <input
        hidden
        type="file"
        accept="audio/*,.m4a,.wav,.mp3"
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void analyze(f);
          e.target.value = "";
        }}
      />
      <audio
        ref={audio}
        src={track.src}
        preload="auto"
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = time;
          e.currentTarget.playbackRate = speed;
        }}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onEnded={() => {
          play(false);
          go(0);
        }}
      />
      <main className="wrap">
        {player}
        <div className={"workspace " + (full ? "full" : "")}>
          <section className="panel chart">
            <div className="line top">
              <h2>
                <LayoutGrid />
                Grille d’accords
              </h2>
              <div className="flex items-center gap-4">
                <button
                  className="follow"
                  aria-label="Suivi automatique"
                  role="switch"
                  aria-checked={follow}
                  onClick={() => auto(!follow)}
                >
                  <span>Suivi auto</span>
                  <i />
                </button>
                <button
                  title="Options d’affichage"
                  onClick={() => setModal("Réglages")}
                >
                  <SlidersHorizontal />
                </button>
                <button
                  title={full ? "Réduire" : "Agrandir"}
                  onClick={() => expand(!full)}
                >
                  {full ? <Minimize2 /> : <Maximize2 />}
                </button>
              </div>
            </div>
            {chart}
            <div className="line bottom">
              <span>{count} mesures</span>
              <button onClick={() => detail(!detailed)}>
                {detailed ? "Vue simple" : "Vue détaillée"}
              </button>
            </div>
          </section>
          {!full && (
            <aside className="panel">
              <div className="line top">
                <h2>
                  <Activity />
                  Accord actuel
                </h2>
                <div className="arrows">
                  <button
                    title="Temps précédent"
                    onClick={() => go(start + (index - 1) * beat)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    title="Temps suivant"
                    onClick={() => go(start + (index + 1) * beat)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div className="readout">
                <strong>{symbol(current)}</strong>
                <div>
                  <b>{info.name}</b>
                  <div className="notes">
                    {info.notes.map((n: string) => (
                      <span key={n}>{n}</span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="bass">
                Basse estimée : <b>{info.bass}</b>
                {info.position !== "Non déterminé" && <> · {info.position}</>}
              </div>
              {current.id !== "N" ? (
                <Instrument id={current.id} fr={fr} />
              ) : (
                <p>
                  Notes détectées insuffisantes ou ambiguës pour proposer une
                  position.
                </p>
              )}
              <button
                className="explain"
                onClick={() => {
                  audio.current?.pause();
                  setModal("Détail harmonique");
                }}
              >
                Comprendre cet accord <ChevronRight />
              </button>
            </aside>
          )}
        </div>
      </main>
      {modal && (
        <div className="shade" onClick={close}>
          <div
            className="dialog"
            role="dialog"
            aria-label={modal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="line">
              <h2>{modal}</h2>
              <button onClick={close} title="Fermer">
                <X />
              </button>
            </div>
            {error && <p>{error}</p>}
            {modal === "Bibliothèque" && (
              <>
                <p>
                  Les morceaux importés restent sur cet appareil pour la
                  session.
                </p>
                {library.map((t) => (
                  <button key={t.src} className="row" onClick={() => open(t)}>
                    <Headphones />
                    {t.title}
                    <small>{clock(t.data.duration)}</small>
                    {track === t && <Check />}
                  </button>
                ))}
                {upload}
              </>
            )}
            {modal === "Analyse locale" && !error && (
              <>
                <p>Analyse sur CPU · {progress} %</p>
                <progress value={progress} max="100" />
                <button className="row" onClick={close}>
                  Annuler
                </button>
              </>
            )}
            {modal === "Microphone" && !error && (
              <>
                <p>Reconnaissance locale stabilisée · ASTRA 6 Live</p>
                <div className="readout">
                  <strong>{symbol({ id: mic, start: 0, end: 0 })}</strong>
                  {mic === "N"
                    ? "En écoute…"
                    : describe({ id: mic, start: 0, end: 0 }, templates).name}
                </div>
                {mic !== "N" && <Instrument id={mic} fr={fr} />}
                <button className="primary" onClick={close}>
                  Arrêter
                </button>
              </>
            )}
            {modal === "Vitesse de lecture" &&
              [0.5, 0.75, 0.9, 1, 1.25, 1.5, 2].map((v) => (
                <button
                  key={v}
                  className="row"
                  onClick={() => {
                    rate(v);
                    close();
                  }}
                >
                  {v}× {v === speed && <Check />}
                </button>
              ))}
            {modal === "Moteur d’analyse" && (
              <>
                {Object.entries(versions).map(([v, name]) => (
                  <button
                    key={v}
                    className="row"
                    onClick={() => {
                      profile(v);
                      close();
                    }}
                  >
                    <Cpu />
                    {name}
                    {version === v && <Check />}
                  </button>
                ))}
                <p>
                  ASTRA 6 est expérimental. Les basses sont estimées, pas
                  certifiées. Préférez ASTRA 5.1 pour les triades seules.
                </p>
              </>
            )}
            {modal === "Réglages" && (
              <>
                <label>
                  Notation
                  <select
                    value={Number(fr)}
                    onChange={(e) => french(!!+e.target.value)}
                  >
                    <option value="0">Internationale · B</option>
                    <option value="1">Française · Si</option>
                  </select>
                </label>
                <label>
                  Affichage
                  <select
                    value={Number(detailed)}
                    onChange={(e) => detail(!!+e.target.value)}
                  >
                    <option value="0">Simple</option>
                    <option value="1">Détaillé</option>
                  </select>
                </label>
                <label>
                  Mesure
                  <select
                    value={meter}
                    onChange={(e) => {
                      metre(+e.target.value);
                      repeat(null);
                    }}
                  >
                    {[2, 3, 4, 5, 6].map((m) => (
                      <option key={m} value={m}>
                        {m}/4
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Tempo · BPM
                  <input
                    type="number"
                    min="25"
                    max="300"
                    value={tempo || ""}
                    placeholder={String(speedBpm)}
                    onChange={(e) => {
                      bpm(Math.max(0, Math.min(300, +e.target.value)));
                      repeat(null);
                    }}
                  />
                </label>
                <label>
                  Décalage · {shift.toFixed(2)} s
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step=".01"
                    value={shift}
                    onChange={(e) => offset(+e.target.value)}
                  />
                </label>
                <button
                  className="row"
                  onClick={() => {
                    metre(4);
                    bpm(0);
                    offset(0);
                    repeat(null);
                  }}
                >
                  Réinitialiser le rythme
                </button>
                <button className="primary" onClick={close}>
                  Terminé
                </button>
              </>
            )}
            {modal === "Morceau" && (
              <>
                <button className="row" onClick={() => setModal("Réglages")}>
                  <Settings2 />
                  Réglages
                </button>
                <button className="row" onClick={() => setModal("Exporter")}>
                  <Download />
                  Exporter la grille
                </button>
                <a className="row" href="/rapport-v6.txt" download>
                  <FileText />
                  Rapport ASTRA 6
                </a>
                <a className="row" href="/studio-v6.zip" download>
                  <Download />
                  Sources et tests ASTRA 6
                </a>
                <a className="row" href="/rapport.txt" download>
                  <FileText />
                  Rapport Studio 5.1
                </a>
              </>
            )}
            {modal === "Exporter" && (
              <>
                <p>
                  {track.title} · {versions[version]}
                </p>
                {["csv", "json"].map((ext) => (
                  <button
                    className="row"
                    key={ext}
                    onClick={() => download(ext)}
                  >
                    <Download />
                    Télécharger en {ext.toUpperCase()}
                  </button>
                ))}
              </>
            )}
            {modal === "Détail harmonique" && (
              <>
                <h3>
                  {note(current.id, false)} · {info.name}
                </h3>
                <p>
                  {current.id === "N"
                    ? "Notes détectées"
                    : "Notes théoriques, fondamentale en premier"}{" "}
                  : {info.notes.join(" – ") || "—"}
                </p>
                <p>
                  Basse estimée : {info.bass}
                  <br />
                  {info.position}
                </p>
                {info.roles.map((role: string, i: number) => (
                  <div className="line" key={i}>
                    <span>{role}</span>
                    <b>{info.notes[i]}</b>
                  </div>
                ))}
                {current.alternatives?.length ? (
                  <p>
                    Autres accords composés des mêmes notes :{" "}
                    {current.alternatives.map((a) => note(a, fr)).join(", ")}
                  </p>
                ) : null}
                <p>
                  La barre oblique indique la basse : E/B signifie Mi majeur
                  avec Si à la basse. E♭ signifie Mi bémol.
                </p>
                <p>
                  Une basse non déterminée ne permet pas de confirmer un
                  renversement. La grille résume chaque temps ; le lecteur suit
                  les segments audio.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
export default App;

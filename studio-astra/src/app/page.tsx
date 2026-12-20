"use client";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Library,
  Settings2,
  CircleHelp,
  Mic,
  Upload,
  ChevronDown,
  Download,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Volume2,
  VolumeX,
  Minus,
  Plus,
  LayoutGrid,
  ListMusic,
  X,
  FileMusic,
  Trash2,
  Check,
  Square,
  Music2,
  LoaderCircle,
  Headphones,
  HardDrive,
  ArrowDownToLine,
  Activity,
} from "lucide-react";
import { get, set, del, keys } from "idb-keyval";
import demo from "./demo.json";

type Report = typeof demo;
type Track = { name: string; format: string; report: Report; file?: Blob };
const first: Track = { name: "Horizons", format: "WAV", report: demo };
const notes = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const fr = [
  "Do",
  "Do♯",
  "Ré",
  "Ré♯",
  "Mi",
  "Fa",
  "Fa♯",
  "Sol",
  "Sol♯",
  "La",
  "La♯",
  "Si",
];
const profiles: Record<string, string> = {
  studio: "Studio · court recalé",
  original: "Original · v0.2",
  short: "Short · 350 ms",
  balanced: "Balanced · 650 ms",
  extended: "Extended · 950 ms",
};
function clock(n: number) {
  n = Math.max(0, Math.floor(n));
  return (
    String(Math.floor(n / 60)).padStart(2, "0") +
    ":" +
    String(n % 60).padStart(2, "0")
  );
}
function Wave({
  values,
  ratio,
  seek,
}: {
  values: number[];
  ratio: number;
  seek: (r: number) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [count, size] = useState(300);
  useEffect(() => {
    const ro = new ResizeObserver(([entry]) =>
      size(Math.max(1, Math.floor(entry.contentRect.width / 3.6))),
    );
    ro.observe(node.current!);
    return () => ro.disconnect();
  }, []);
  function jump(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    seek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
  }
  return (
    <div
      className="wave"
      ref={node}
      role="slider"
      aria-label="Position de lecture"
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft")
          seek(
            Math.min(
              1,
              Math.max(0, ratio + (e.key === "ArrowLeft" ? -0.01 : 0.01)),
            ),
          );
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        jump(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) jump(e);
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            height: `${Math.max(2, values[Math.floor((i * values.length) / count)] * 99)}%`,
            background: i / count <= ratio ? "var(--mint)" : undefined,
          }}
        />
      ))}
      <b style={{ left: `${ratio * 100}%` }} />
    </div>
  );
}
export default function Studio() {
  const [track, change] = useState(first),
    [time, position] = useState(18.45),
    [playing, playState] = useState(false),
    [volume, vol] = useState(0.76),
    [speed, rate] = useState(1),
    [loop, repeat] = useState(false);
  const [list, view] = useState(false),
    [shift, transpose] = useState(0),
    [panel, open] = useState(""),
    [progress, busy] = useState(-1),
    [error, warn] = useState(""),
    [profile, choose] = useState("studio"),
    [french, notation] = useState(false),
    [library, store] = useState<string[]>([]),
    [drag, hover] = useState(false),
    [recording, record] = useState(false);
  const player = useRef<HTMLAudioElement>(null),
    input = useRef<HTMLInputElement>(null),
    worker = useRef<Worker | null>(null),
    rec = useRef<MediaRecorder | null>(null),
    generation = useRef(0),
    grid = useRef<HTMLDivElement>(null);
  const { segments, duration, wave, key, coverage, sr } = track.report;
  const index = Math.max(
    0,
    segments.findLastIndex((s) => s.start <= time),
  );
  function label(id: string) {
    return id.replace(
      /^[A-G]#?/,
      (n) => (french ? fr : notes)[(notes.indexOf(n) + shift + 12) % 12],
    );
  }
  function seek(t: number) {
    const a = player.current!;
    a.currentTime = Math.max(0, Math.min(t, duration));
    position(a.currentTime);
  }
  function toggle() {
    const a = player.current!;
    if (!a.paused) a.pause();
    else
      a.play().catch(() =>
        warn("Lecture impossible. Essayez un fichier WAV ou MP3."),
      );
  }
  useEffect(() => {
    const a = player.current!,
      url = track.file ? URL.createObjectURL(track.file) : "/horizons.wav";
    a.src = url;
    a.volume = volume;
    a.playbackRate = speed;
    a.currentTime = track.file ? 0 : 18.45;
    position(a.currentTime);
    return () => {
      a.pause();
      if (track.file) URL.revokeObjectURL(url);
    };
  }, [track]);
  useEffect(() => {
    player.current!.volume = volume;
    player.current!.playbackRate = speed;
  }, [volume, speed]);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => position(player.current!.currentTime), 75);
    return () => clearInterval(id);
  }, [playing]);
  useEffect(() => {
    const g = grid.current,
      item = g?.children[index] as HTMLElement;
    if (!g || !item) return;
    if (
      item.offsetTop < g.scrollTop ||
      item.offsetTop + item.offsetHeight > g.scrollTop + g.clientHeight
    )
      g.scrollTop = item.offsetTop;
  }, [index, list, track]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel !== "analyse") close();
      if (
        e.code === "Space" &&
        !panel &&
        !(
          e.target instanceof HTMLButtonElement ||
          e.target instanceof HTMLInputElement
        )
      ) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [panel]);
  useEffect(
    () => () => {
      worker.current?.terminate();
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  function close() {
    open("");
    if (rec.current?.state === "recording") {
      rec.current.onstop = null;
      rec.current.stop();
      rec.current.stream.getTracks().forEach((t) => t.stop());
      record(false);
    }
  }
  function cancel() {
    generation.current++;
    worker.current?.terminate();
    busy(-1);
    close();
  }
  function load(t: Track) {
    player.current?.pause();
    change({ ...t });
    transpose(0);
    close();
  }
  async function analyze(
    file: Blob,
    name: string,
    format: string,
    preset = profile,
  ) {
    close();
    player.current?.pause();
    warn("");
    const run = ++generation.current;
    worker.current?.terminate();
    open("analyse");
    busy(0);
    function fail(msg: string) {
      if (run !== generation.current) return;
      cancel();
      warn(msg);
    }
    try {
      if (file.size > 120 * 1024 * 1024)
        return fail("Fichier trop lourd. Limite : 120 Mo.");
      const ctx = new OfflineAudioContext(1, 1, 48000);
      const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
      if (run !== generation.current) return;
      if (buffer.duration > 900 || !buffer.length)
        return fail("Choisissez un extrait non vide de 15 minutes maximum.");
      const samples = new Float32Array(buffer.length);
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const channel = buffer.getChannelData(c);
        for (let i = 0; i < samples.length; i++)
          samples[i] += channel[i] / buffer.numberOfChannels;
      }
      const w = new Worker("/astra/worker.mjs", { type: "module" });
      worker.current = w;
      w.onerror = () => fail("Le moteur ASTRA n’a pas pu démarrer.");
      w.onmessage = ({ data }) => {
        if (run !== generation.current) return;
        if (data.error) return fail("Analyse interrompue : " + data.error);
        if (!data.result) {
          busy(data.progress);
          return;
        }
        const t = { name, format, file, report: data.result };
        w.terminate();
        busy(-1);
        load(t);
        set("isa:" + name, t).catch(() =>
          warn(
            "Stockage local indisponible. Exportez votre grille avant de fermer.",
          ),
        );
      };
      w.postMessage({ samples, sr: buffer.sampleRate, profile: preset }, [
        samples.buffer,
      ]);
    } catch {
      fail(
        "Fichier illisible ou format non pris en charge. Essayez un WAV ou un MP3 valide.",
      );
    }
  }
  function upload(f?: File) {
    if (f)
      analyze(
        f,
        f.name.replace(/\.[^.]+$/, "") || f.name,
        f.name.split(".").pop()!.toUpperCase().slice(0, 6),
      );
  }
  async function mic() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!document.getElementById("mic")) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      let r: MediaRecorder;
      try {
        r = new MediaRecorder(stream);
      } catch {
        stream.getTracks().forEach((t) => t.stop());
        throw Error();
      }
      player.current?.pause();
      rec.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        record(false);
        analyze(
          new Blob(chunks, { type: r.mimeType }),
          `Micro ${new Date().toLocaleTimeString("fr-FR")}`,
          r.mimeType.split(/[\/;]/)[1].toUpperCase(),
        );
      };
      r.start();
      record(true);
    } catch {
      close();
      warn(
        "Microphone inaccessible. Autorisez le micro ou importez un enregistrement.",
      );
    }
  }
  async function showLibrary() {
    open("Bibliothèque");
    try {
      store(
        (await keys()).filter((k) => String(k).startsWith("isa:")).map(String),
      );
    } catch {
      warn("Bibliothèque locale indisponible.");
    }
  }
  function save(ext: string) {
    const items = segments.map((s) => ({ ...s, id: label(s.id) }));
    const content =
      ext === "json"
        ? JSON.stringify(
            {
              titre: track.name,
              profil: track.report.profile,
              transposition: shift,
              segments: items,
            },
            null,
            2,
          )
        : ext === "csv"
          ? "debut_s,fin_s,accord\n" +
            items
              .map((s) => `${s.start.toFixed(4)},${s.end.toFixed(4)},${s.id}`)
              .join("\n")
          : items.map((s) => `${clock(s.start)}  ${s.id}`).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([content], { type: "text/plain;charset=utf-8" }),
    );
    a.download = `${track.name}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    close();
  }
  const icon = { size: 18, strokeWidth: 1.9 };
  return (
    <div
      className="app"
      onDragOver={(e) => {
        e.preventDefault();
        if (!panel) hover(true);
      }}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        if (!panel) upload(e.dataTransfer.files[0]);
      }}
    >
      <audio
        ref={player}
        loop={loop}
        onPlay={() => playState(true)}
        onPause={(e) => {
          playState(false);
          position(e.currentTarget.currentTime);
        }}
        onEnded={() => position(duration)}
      />
      <input
        hidden
        ref={input}
        type="file"
        accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg"
        onChange={(e) => {
          upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <header>
        <div className="bar">
          <div className="brand">
            <span>
              {[12, 23, 34, 19, 28, 14].map((h) => (
                <i key={h} style={{ height: h }} />
              ))}
            </span>
            Isaquito
          </div>
          <nav>
            <button className="active" onClick={close}>
              <AudioLines {...icon} />
              Studio
            </button>
            <button onClick={showLibrary}>
              <Library {...icon} />
              Bibliothèque
            </button>
          </nav>
          <div className="tools">
            <span className="online">
              <i /> ASTRA local
            </span>
            <button aria-label="Aide" onClick={() => open("Guide du studio")}>
              <CircleHelp size={21} />
            </button>
            <button aria-label="Réglages" onClick={() => open("Réglages")}>
              <Settings2 size={21} />
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="heading">
          <h1>Studio d’analyse</h1>
          <div className="actions">
            <button className="btn" onClick={() => open("Microphone")}>
              <Mic {...icon} />
              Microphone
            </button>
            <button
              className="btn primary"
              onClick={() => input.current?.click()}
            >
              <Upload {...icon} />
              Importer un audio
            </button>
          </div>
        </div>
        <section className="player">
          <div className="track">
            <div className={"art " + (!track.file ? "cover" : "")}>
              {track.file && <Music2 size={32} />}
            </div>
            <div className="info">
              <div>
                <h2>{track.name}</h2>
                {!track.file && <small>Démo</small>}
              </div>
              <p>
                {track.format}
                <em /> {sr / 1000} kHz <em />
                {clock(duration)}
              </p>
            </div>
            <div className="metrics">
              <div title="Estimation globale de tonalité">
                <p>Tonalité</p>
                <strong>{key}</strong>
              </div>
              <div title="Durée avec accord proposé, pas un score de précision">
                <p>Couverture</p>
                <strong>{Math.round(coverage * 100)} %</strong>
              </div>
            </div>
            <button
              aria-label="Exporter"
              className="btn export"
              onClick={() => open("Exporter la grille")}
            >
              <Download size={17} />
              <span>Exporter</span>
              <ChevronDown size={15} />
            </button>
          </div>
          <Wave
            values={wave}
            ratio={time / duration}
            seek={(r) => seek(r * duration)}
          />
          <div className="ticks">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i}>{clock((duration * i) / 8)}</span>
            ))}
          </div>
          <div className="transport">
            <div className="timer">
              <b>{clock(time)}</b>
              <span>/</span>
              {clock(duration)}
            </div>
            <div className="buttons">
              <button
                title="Accord précédent"
                onClick={() => seek(segments[Math.max(0, index - 1)].start)}
              >
                <SkipBack size={20} fill="currentColor" />
              </button>
              <button
                className="play"
                title={playing ? "Pause" : "Lecture"}
                onClick={toggle}
              >
                {playing ? (
                  <Pause size={22} fill="currentColor" />
                ) : (
                  <Play
                    size={22}
                    fill="currentColor"
                    style={{ marginLeft: 3 }}
                  />
                )}
              </button>
              <button
                title="Accord suivant"
                onClick={() =>
                  seek(segments[Math.min(index + 1, segments.length - 1)].start)
                }
              >
                <SkipForward size={20} fill="currentColor" />
              </button>
            </div>
            <div className="sound">
              <button
                title="Lecture en boucle"
                className={loop ? "selected" : ""}
                onClick={() => repeat(!loop)}
              >
                <Repeat size={19} />
              </button>
              <button
                className="speed"
                title="Vitesse de lecture"
                onClick={() => rate(speed === 1.5 ? 0.5 : speed + 0.25)}
              >
                {speed}×
              </button>
              <button title="Son" onClick={() => vol(volume ? 0 : 0.76)}>
                {volume ? <Volume2 size={20} /> : <VolumeX size={20} />}
              </button>
              <input
                type="range"
                aria-label="Volume"
                value={volume}
                onChange={(e) => vol(+e.target.value)}
                min="0"
                max="1"
                step="0.01"
                style={{
                  background: `linear-gradient(to right,var(--mint) ${volume * 100}%,#39424f ${volume * 100}%)`,
                }}
              />
            </div>
          </div>
        </section>
        <div className="gridhead">
          <h2>Grille d’accords</h2>
          <div className="right">
            <span>Transposer</span>
            <div className="group">
              <button
                title="Descendre d’un demi-ton"
                disabled={shift <= -11}
                onClick={() => transpose(shift - 1)}
              >
                <Minus size={16} />
              </button>
              <button title="Réinitialiser" onClick={() => transpose(0)}>
                {shift > 0 ? "+" : ""}
                {shift}
              </button>
              <button
                title="Monter d’un demi-ton"
                disabled={shift >= 11}
                onClick={() => transpose(shift + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="group modes">
              <button
                className={!list ? "on" : ""}
                title="Grille"
                onClick={() => view(false)}
              >
                <LayoutGrid size={17} />
              </button>
              <button
                className={list ? "on" : ""}
                title="Liste"
                onClick={() => view(true)}
              >
                <ListMusic size={18} />
              </button>
            </div>
          </div>
        </div>
        <div className={"chords " + (list ? "list" : "")} ref={grid}>
          {segments.map((s, i) => (
            <button
              key={i}
              aria-current={index === i}
              title={`${label(s.id)} · ${s.start.toFixed(2)} s`}
              className={"tile " + (index === i ? "current" : "")}
              data-note={s.id[0]}
              onClick={() => seek(s.start + 0.00001)}
            >
              <span>{clock(Math.round(s.start))}</span>
              <b>{s.id === "N" ? "—" : label(s.id)}</b>
              {index === i && <AudioLines size={18} />}{" "}
              {list && <small>{s.duration.toFixed(2)} s</small>}
            </button>
          ))}
        </div>
        <footer>
          <span>
            <HardDrive size={15} /> Traitement local ·{" "}
            {profiles[track.report.profile]}
          </span>
          <a download href="/isaquito.zip">
            <ArrowDownToLine size={15} /> Télécharger le projet
          </a>
        </footer>
      </main>
      {drag && (
        <div className="overlay" onDragLeave={() => hover(false)}>
          <h2 style={{ pointerEvents: "none" }}>Déposez votre fichier audio</h2>
        </div>
      )}
      {panel && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && panel !== "analyse") close();
          }}
        >
          <section className="dialog" role="dialog" aria-modal="true">
            <div className="row">
              <h2>{panel === "analyse" ? "Analyse en cours" : panel}</h2>
              {panel !== "analyse" && (
                <button onClick={close} aria-label="Fermer">
                  <X />
                </button>
              )}
            </div>
            {panel === "analyse" && (
              <>
                <p>
                  <LoaderCircle className="spin" /> ASTRA · {progress}%
                </p>
                <progress max={100} value={progress} />
                <button className="btn" onClick={cancel}>
                  Annuler
                </button>
              </>
            )}
            {panel === "Microphone" && (
              <div id="mic">
                <p>
                  {recording
                    ? "Enregistrement en cours…"
                    : "Enregistrez un passage, puis arrêtez pour lancer la détection des accords sur votre appareil."}
                </p>
                <button
                  className="btn primary"
                  onClick={() =>
                    recording
                      ? rec.current?.state === "recording" && rec.current.stop()
                      : mic()
                  }
                >
                  {recording ? (
                    <>
                      <Square size={16} />
                      Arrêter et analyser
                    </>
                  ) : (
                    <>
                      <Mic size={16} />
                      Démarrer l’enregistrement
                    </>
                  )}
                </button>
              </div>
            )}
            {panel === "Bibliothèque" && (
              <>
                <p>
                  Sur cet appareil uniquement. Un nouvel import du même nom
                  remplace le précédent.
                </p>
                <div className="row">
                  <button onClick={() => load(first)}>
                    <Headphones {...icon} />
                    Horizons · Démo
                  </button>
                </div>
                {library.map((k) => (
                  <div className="row" key={k}>
                    <button
                      onClick={async () => {
                        const t = await get(k);
                        if (t) load(t);
                      }}
                    >
                      <FileMusic {...icon} />
                      {k.slice(4)}
                    </button>
                    <button
                      title="Supprimer"
                      onClick={async () => {
                        await del(k);
                        showLibrary();
                      }}
                    >
                      <Trash2 {...icon} />
                    </button>
                  </div>
                ))}
              </>
            )}
            {panel === "Exporter la grille" && (
              <>
                <p>
                  Accords et horodatages · Transposition : {shift} demi-ton(s)
                </p>
                {["csv", "txt", "json"].map((f) => (
                  <button className="row" key={f} onClick={() => save(f)}>
                    <FileMusic size={19} />
                    {f.toUpperCase()}
                    <Download size={17} />
                  </button>
                ))}
              </>
            )}
            {panel === "Réglages" && (
              <>
                <p>Notation des accords</p>
                <button className="btn" onClick={() => notation(!french)}>
                  {french ? "Do · Ré · Mi" : "C · D · E"}
                  <Repeat size={16} />
                </button>
                <p>Profil ASTRA pour les analyses</p>
                {Object.entries(profiles).map(([k, v]) => (
                  <button className="row" key={k} onClick={() => choose(k)}>
                    {v}
                    {profile === k && <Check color="var(--mint)" size={17} />}
                  </button>
                ))}
                <button
                  className="btn primary"
                  onClick={async () => {
                    const f =
                      track.file ??
                      (await (await fetch("/horizons.wav")).blob());
                    analyze(f, track.name, track.format);
                  }}
                >
                  <Activity size={17} />
                  Réanalyser le morceau
                </button>
              </>
            )}
            {panel === "Guide du studio" && (
              <>
                <p>
                  Importez ou déposez un fichier WAV, MP3 ou tout format
                  décodable par votre navigateur (120 Mo et 15 minutes maximum).
                  L’analyse reste locale.
                </p>
                <p>
                  Utilisez la barre d’espace pour lire ou mettre en pause.
                  Cliquez sur l’onde ou sur un accord pour vous déplacer. La
                  transposition modifie la grille et l’export, pas le son ni la
                  tonalité estimée.
                </p>
                <p>
                  Un tiret signale un silence ou une décision incertaine. La
                  couverture mesure la durée associée à un accord, pas la
                  justesse. Les résultats sur les mixages complexes restent
                  expérimentaux.
                </p>
                <a className="btn" download href="/isaquito.zip">
                  <Download size={17} />
                  Projet local et tests
                </a>
              </>
            )}
          </section>
        </div>
      )}
      {error && (
        <button role="alert" className="toast" onClick={() => warn("")}>
          {error}
          <X size={17} />
        </button>
      )}
    </div>
  );
}

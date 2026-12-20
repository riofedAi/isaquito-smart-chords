import { useState, useEffect, useRef, useMemo } from "react";
import {
  AudioLines,
  Library,
  Mic,
  Settings2,
  Upload,
  Download,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Music2,
  Timer,
  Hash,
  X,
  SlidersHorizontal,
  Check,
  Maximize,
  Minimize,
} from "lucide-react";
import Instrument, { label } from "./Instrument";
import first from "./il-nous-appartient-tous.json";
import second from "./refais-ma-vie.json";
import "@fontsource-variable/inter";
import "./studio.css";
type Song = { title: string; src: string; data: typeof first };
const songs: Song[] = [
  {
    title: "Il nous appartient tous",
    src: "/audio/il-nous-appartient-tous.m4a",
    data: first,
  },
  { title: "Refais ma vie", src: "/audio/refais-ma-vie.m4a", data: second },
];
const time = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const colors = [
  "#77a5ff",
  "#e899cc",
  "#edad75",
  "#d39cff",
  "#53daca",
  "#ed9980",
  "#ffb66c",
  "#7ddab0",
  "#b99aff",
  "#f3cf78",
  "#f293ae",
  "#79a7ff",
];
const color = (id: string) =>
  colors[
    "C C# D D# E F F# G G# A A# B"
      .split(" ")
      .indexOf(id.match(/^[A-G]#?/)?.[0] || "")
  ] || "#aaa";
const profiles = {
  v51: "ASTRA 5.1 · Contextuel",
  v4: "ASTRA 4 · Triades",
  v5: "ASTRA 5 · Accords enrichis",
};
export default function App() {
  const [list, library] = useState(songs),
    [song, choose] = useState(songs[0]),
    [pos, setPos] = useState(24.2),
    [play, playing] = useState(false),
    [speed, rate] = useState(1),
    [vol, volume] = useState(0.76),
    [loop, repeat] = useState<number | null>(null);
  const [modal, show] = useState(""),
    [progress, update] = useState(0),
    [error, fail] = useState(""),
    [live, listen] = useState(false),
    [chord, detect] = useState("N"),
    [page, paginate] = useState(0),
    [big, expand] = useState(false),
    [follow, track] = useState(true);
  const [profile, select] = useState<keyof typeof profiles>("v51"),
    [fr, french] = useState(false),
    [meter, setMeter] = useState(4),
    [bpm, tempo] = useState(first.rhythm.bpm),
    [offset, shift] = useState(first.rhythm.offset);
  const audio = useRef<HTMLAudioElement>(null!),
    file = useRef<HTMLInputElement>(null!),
    worker = useRef<Worker | null>(null),
    generation = useRef(0);
  const { duration, wave, key, profiles: results } = song.data,
    beat = 60 / bpm,
    bar = beat * meter,
    count = Math.ceil((duration - offset) / bar),
    active = Math.max(
      0,
      Math.min(count - 1, Math.floor((pos - offset) / bar + 1e-7)),
    ),
    part = Math.max(0, Math.floor((pos - offset) / beat + 1e-7) % meter);
  const segs = results[profile],
    at = (s: number) => segs.find((x) => x.start <= s && s < x.end)?.id || "N";
  const id = at(Math.min(duration - 0.001, pos)),
    per = 12;
  const grid = useMemo(
    () =>
      Array.from({ length: count }, (_, i) =>
        Array.from({ length: meter }, (_, j) => {
          const start = offset + i * bar + j * beat;
          return at(Math.min(duration - 0.001, start + beat * 0.46));
        }),
      ),
    [count, offset, bar, meter, segs],
  );
  function seek(n: number) {
    const p = Math.max(0, Math.min(duration, n));
    audio.current.currentTime = p;
    setPos(p);
    if (
      loop !== null &&
      (p < offset + loop * bar || p >= offset + (loop + 1) * bar)
    )
      repeat(null);
    paginate(Math.max(0, Math.floor((p - offset) / bar / per)));
  }
  function toggle() {
    const a = audio.current;
    if (!a.paused) a.pause();
    else {
      if (a.ended) seek(0);
      a.play().catch(() => {
        fail("Lecture indisponible. Vérifiez le format audio.");
        show("Erreur");
      });
    }
  }
  function open(s: Song) {
    audio.current.pause();
    listen(false);
    choose(s);
    setPos(0);
    audio.current.currentTime = 0;
    paginate(0);
    repeat(null);
    tempo(s.data.rhythm.bpm || 120);
    shift(s.data.rhythm.offset || 0);
    show("");
    track(true);
  }
  useEffect(() => {
    audio.current.volume = vol;
    audio.current.playbackRate = speed;
  }, [vol, speed, song]);
  useEffect(() => {
    if (follow) paginate(Math.floor(active / per));
  }, [active, follow]);
  useEffect(() => {
    if (!play) return;
    let f = 0;
    function tick() {
      const a = audio.current;
      if (
        loop !== null &&
        a.currentTime >= Math.min(duration - 0.03, offset + (loop + 1) * bar)
      )
        a.currentTime = offset + loop * bar;
      setPos(a.currentTime);
      f = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(f);
  }, [play, loop, bar, offset, duration]);
  function close() {
    generation.current++;
    worker.current?.terminate();
    show("");
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        expand(false);
      }
      if (e.code === "Space" && !modal && !live && e.target === document.body) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(() => {
    if (!live) return;
    let done = false,
      stream: MediaStream | undefined,
      ctx: AudioContext | undefined,
      w: Worker | undefined,
      timer = 0;
    audio.current.pause();
    detect("N");
    function stop() {
      done = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      w?.terminate();
      void ctx?.close();
    }
    function problem() {
      if (!done) {
        listen(false);
        fail(
          "Micro indisponible. Autorisez le microphone sur HTTPS ou localhost.",
        );
        show("Erreur");
      }
    }
    async function start() {
      try {
        ctx = new AudioContext();
        await ctx.resume();
        if (done) return;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            autoGainControl: false,
            noiseSuppression: false,
            echoCancellation: false,
          },
        });
        if (done) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const a = ctx.createAnalyser();
        a.fftSize = 8192;
        ctx.createMediaStreamSource(stream).connect(a);
        w = new Worker("/live.mjs", { type: "module" });
        let busy = false;
        w.onerror = problem;
        w.onmessage = ({ data }) => {
          busy = false;
          if (data.error) problem();
          else detect(data.id);
        };
        const samples = new Float32Array(8192);
        timer = window.setInterval(() => {
          if (busy) return;
          a.getFloatTimeDomainData(samples);
          w?.postMessage({ samples, rate: ctx?.sampleRate });
          busy = true;
        }, 120);
      } catch {
        problem();
      }
    }
    void start();
    return stop;
  }, [live]);
  async function load(f?: File) {
    if (!f) return;
    listen(false);
    audio.current.pause();
    show("Analyse locale");
    update(0);
    const n = ++generation.current;
    worker.current?.terminate();
    function bad(msg: string) {
      if (n === generation.current) {
        worker.current?.terminate();
        fail(msg);
        show("Erreur");
      }
    }
    try {
      if (f.size > 120 * 1024 ** 2) return bad("Limite de 120 Mo dépassée.");
      const b = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(
        await f.arrayBuffer(),
      );
      if (n !== generation.current) return;
      if (b.duration < 0.5 || b.duration > 900)
        return bad("Choisissez un extrait de 0,5 seconde à 15 minutes.");
      const pcm = new Float32Array(b.length);
      for (let i = 0; i < b.numberOfChannels; i++) {
        const ch = b.getChannelData(i);
        for (let j = 0; j < b.length; j++) pcm[j] += ch[j] / b.numberOfChannels;
      }
      const w = (worker.current = new Worker("/worker.mjs", {
        type: "module",
      }));
      w.onerror = () => bad("Moteur indisponible.");
      w.onmessage = ({ data }) => {
        if (n !== generation.current) return;
        if (data.error) return bad(data.error);
        if (!data.result) return update(data.progress);
        const item = {
          title: f.name.replace(/\.[^.]+$/, ""),
          src: URL.createObjectURL(f),
          data: data.result,
        };
        library((a) => [...a, item]);
        open(item);
        w.terminate();
      };
      w.postMessage(pcm, [pcm.buffer]);
    } catch {
      bad("Décodage impossible. Essayez un fichier MP3 ou WAV.");
    }
  }
  function save(csv: boolean) {
    const data = csv
      ? "Début (s);Fin (s);Accord\n" +
        segs.map((x) => `${x.start};${x.end};${x.id}`).join("\n")
      : JSON.stringify(
          {
            title: song.title,
            profile,
            key,
            bpm,
            meter,
            offset,
            segments: segs,
            grid,
          },
          null,
          2,
        );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
    a.download = song.title + (csv ? ".csv" : ".json");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    close();
  }
  const settings = (
    <button title="Réglages" className="icon" onClick={() => show("Réglages")}>
      <Settings2 />
    </button>
  );
  const controls = (
    <div className="actions">
      <button className="secondary" onClick={() => show("Exporter")}>
        <Download />
        Exporter
      </button>
      <button className="primary" onClick={() => file.current.click()}>
        <Upload />
        Importer <span>un audio</span>
      </button>
    </div>
  );
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void load(e.dataTransfer.files[0]);
      }}
    >
      <input
        hidden
        type="file"
        ref={file}
        accept="audio/*,.m4a"
        onChange={(e) => {
          void load(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <audio
        src={song.src}
        ref={audio}
        preload="auto"
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = pos;
          e.currentTarget.playbackRate = speed;
        }}
        onPlay={() => playing(true)}
        onPause={() => {
          playing(false);
          setPos(audio.current.currentTime);
        }}
        onEnded={() => {
          if (loop !== null) {
            seek(offset + loop * bar);
            toggle();
          }
        }}
      />
      <header>
        <div className="shell top">
          <button className="logo" onClick={() => listen(false)}>
            <i>
              {[12, 23, 34, 20, 29, 15, 8].map((v, i) => (
                <em key={i} style={{ height: v }} />
              ))}
            </i>
            <span>
              ISAQUITO<small>SMART CHORDS</small>
            </span>
          </button>
          <nav>
            <button className={!live ? "on" : ""} onClick={() => listen(false)}>
              <AudioLines />
              Studio
            </button>
            <button onClick={() => show("Bibliothèque")}>
              <Library />
              Bibliothèque
            </button>
            <button className={live ? "on" : ""} onClick={() => listen(!live)}>
              <Mic />
              Micro live
            </button>
          </nav>
          <div className="tools">
            <button onClick={() => show("Réglages")}>
              <i className="dot" />
              ASTRA {live ? "5" : profile === "v51" ? "5.1" : profile.slice(1)}
              <ChevronDown />
            </button>
            {settings}
          </div>
        </div>
      </header>
      <main className="shell">
        <div className="heading line">
          <h1>{live ? "Micro live" : "Studio d’accords"}</h1>
          {!live ? (
            controls
          ) : (
            <button className="primary" onClick={() => listen(false)}>
              Arrêter le micro
            </button>
          )}
        </div>
        {live ? (
          <div className="workspace">
            <section className="panel live">
              <Mic />
              <h2>Écoute en direct</h2>
              <strong style={{ color: color(chord) }}>
                {label(chord, fr)}
              </strong>
              <p>Jouez un accord et laissez-le sonner.</p>
            </section>
            <Instrument id={chord} fr={fr} />
          </div>
        ) : (
          <>
            <section className="player panel">
              <div className="song">
                <img src="/cover.jpg" alt="" />
                <div className="info">
                  <h2>{song.title}</h2>
                  <div className="meta">
                    <span>
                      <Music2 />
                      {label(key, fr)}
                    </span>
                    <span>
                      <Timer />
                      {Number(bpm.toFixed(1))} BPM
                    </span>
                    <span>
                      <Hash />
                      {meter}/4
                    </span>
                  </div>
                </div>
                <button
                  title="Options du morceau"
                  className="icon more"
                  onClick={() => show("Morceau")}
                >
                  <MoreHorizontal />
                </button>
              </div>
              <div className="wave">
                <svg viewBox="0 0 1260 90" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="played">
                      <stop stopColor="#416fff" />
                      <stop offset="1" stopColor="#6dbbff" />
                    </linearGradient>
                    <clipPath id="cut">
                      <rect width={(1260 * pos) / duration} height="90" />
                    </clipPath>
                  </defs>
                  {[false, true].map((b) => (
                    <g
                      key={String(b)}
                      clipPath={b ? "url(#cut)" : undefined}
                      fill={b ? "url(#played)" : "#626c80"}
                    >
                      {wave.map((v, i) => {
                        const h = Math.max(3, 86 * Math.pow(v, 0.68));
                        return (
                          <rect
                            key={i}
                            x={i * 3}
                            y={(90 - h) / 2}
                            width="2.05"
                            height={h}
                            rx="1"
                          />
                        );
                      })}
                    </g>
                  ))}
                </svg>
                <i style={{ left: `${(pos * 100) / duration}%` }} />
                <input
                  aria-label="Position audio"
                  type="range"
                  min="0"
                  max={duration}
                  step=".01"
                  value={pos}
                  onChange={(e) => seek(+e.target.value)}
                />
              </div>
              <div className="times">
                <span>{time(pos)}</span>
                <span>{time(duration)}</span>
              </div>
              <div className="transport">
                <div className="speed">
                  <select
                    aria-label="Vitesse"
                    value={speed}
                    onChange={(e) => rate(+e.target.value)}
                  >
                    {[0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2].map((x) => (
                      <option key={x} value={x}>
                        {x}×
                      </option>
                    ))}
                  </select>
                  <ChevronDown />
                </div>
                <div className="middle">
                  <button
                    title="Boucler la mesure"
                    className={loop !== null ? "blue" : ""}
                    onClick={() => repeat(loop === null ? active : null)}
                  >
                    <Repeat />
                  </button>
                  <button
                    title="Mesure précédente"
                    onClick={() => seek(offset + Math.max(0, active - 1) * bar)}
                  >
                    <SkipBack fill="currentColor" />
                  </button>
                  <button
                    className="play"
                    title={play ? "Pause" : "Lecture"}
                    onClick={toggle}
                  >
                    {play ? <Pause fill="white" /> : <Play fill="white" />}
                  </button>
                  <button
                    title="Mesure suivante"
                    onClick={() =>
                      seek(offset + Math.min(count - 1, active + 1) * bar)
                    }
                  >
                    <SkipForward fill="currentColor" />
                  </button>
                  <button
                    className="counter"
                    title="Régler la mesure"
                    onClick={() => show("Réglages")}
                  >
                    <Timer />
                  </button>
                </div>
                <div className="volume">
                  <button title="Son" onClick={() => volume(vol ? 0 : 0.76)}>
                    {vol ? <Volume2 /> : <VolumeX />}
                  </button>
                  <input
                    aria-label="Volume"
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    value={vol}
                    style={{
                      background: `linear-gradient(to right,#6797ff ${vol * 100}%,#39404e ${vol * 100}%)`,
                    }}
                    onChange={(e) => volume(+e.target.value)}
                  />
                </div>
              </div>
            </section>
            <div className="workspace">
              <section className={"gridPanel panel " + (big ? "big" : "")}>
                <div className="line">
                  <h2>Grille d’accords</h2>
                  <div className="actions">
                    <button className="follow" onClick={() => track(!follow)}>
                      Suivi auto <i className={follow ? "yes" : ""} />
                    </button>
                    <button
                      title="Agrandir ou réduire"
                      onClick={() => expand(!big)}
                    >
                      {big ? <Minimize /> : <Maximize />}
                    </button>
                  </div>
                </div>
                <div className="bars">
                  {grid.slice(page * per, page * per + per).map((row, k) => {
                    const i = page * per + k;
                    return (
                      <div
                        key={i}
                        className={"bar " + (active === i ? "active" : "")}
                        onClick={() => seek(offset + i * bar)}
                      >
                        <small>{i + 1}</small>
                        <div className="symbols">
                          {row.map((c, j) =>
                            j && row[j - 1] === c ? null : (
                              <button
                                key={j}
                                style={{
                                  color: color(c),
                                  fontSize:
                                    row.join("").length > 16
                                      ? "15px"
                                      : undefined,
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  seek(offset + i * bar + j * beat);
                                }}
                              >
                                {label(c, fr)}
                              </button>
                            ),
                          )}
                        </div>
                        <div className="beats">
                          {row.map((_, j) => (
                            <button
                              key={j}
                              title={`Mesure ${i + 1}, temps ${j + 1}`}
                              className={
                                active === i && part === j ? "now" : ""
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                seek(offset + i * bar + j * beat);
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="line pages">
                  <span>
                    Mesure <b>{active + 1}</b> / {count}
                    {loop !== null ? ` · Boucle ${loop + 1}` : ""}
                  </span>
                  <div className="actions">
                    <button
                      title="Page précédente"
                      disabled={!page}
                      onClick={() => {
                        track(false);
                        paginate(page - 1);
                      }}
                    >
                      <ChevronLeft />
                    </button>
                    {page + 1} / {Math.ceil(count / per)}
                    <button
                      title="Page suivante"
                      disabled={(page + 1) * per >= count}
                      onClick={() => {
                        track(false);
                        paginate(page + 1);
                      }}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </div>
              </section>
              <Instrument id={id} fr={fr} />
            </div>
          </>
        )}
      </main>
      {modal && (
        <div className="shade" onClick={close}>
          <section
            className="dialog"
            role="dialog"
            aria-label={modal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="line">
              <h2>{modal}</h2>
              <button title="Fermer" onClick={close}>
                <X />
              </button>
            </div>
            {modal === "Réglages" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  tempo(Number(d.get("bpm")));
                  setMeter(Number(d.get("meter")));
                  shift(Number(d.get("offset")));
                  select(d.get("model") as keyof typeof profiles);
                  french(d.get("notation") === "fr");
                  repeat(null);
                  track(true);
                  paginate(
                    Math.max(
                      0,
                      Math.floor(
                        ((pos - Number(d.get("offset"))) *
                          Number(d.get("bpm"))) /
                          60 /
                          Number(d.get("meter")) /
                          per,
                      ),
                    ),
                  );
                  close();
                }}
              >
                <label>
                  Profil des fichiers
                  <select name="model" defaultValue={profile}>
                    {Object.entries(profiles).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  5.1 stabilise les triades. ASTRA 5 explore les extensions et
                  les renversements, avec plus d’erreurs possibles.
                </p>
                <label>
                  Notation
                  <select name="notation" defaultValue={fr ? "fr" : "en"}>
                    <option value="en">C · D · E</option>
                    <option value="fr">Do · Ré · Mi</option>
                  </select>
                </label>
                <label>
                  Tempo (BPM)
                  <input
                    type="number"
                    name="bpm"
                    step="any"
                    min="30"
                    max="300"
                    required
                    defaultValue={bpm}
                  />
                </label>
                <label>
                  Temps par mesure
                  <select name="meter" defaultValue={meter}>
                    {[2, 3, 4, 5, 6, 7, 8, 9, 12].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Premier temps (s)
                  <input
                    type="number"
                    name="offset"
                    min="0"
                    max={duration - 0.001}
                    required
                    step="any"
                    defaultValue={offset}
                  />
                </label>
                <button className="primary">Appliquer</button>
              </form>
            )}
            {modal === "Bibliothèque" && (
              <>
                <p>Vos morceaux de cette session</p>
                {list.map((s, i) => (
                  <button className="item" key={i} onClick={() => open(s)}>
                    <Music2 />
                    {s.title} {song === s && <Check />}
                    <small>{time(s.data.duration)}</small>
                  </button>
                ))}
                <button
                  className="primary"
                  onClick={() => file.current.click()}
                >
                  <Upload />
                  Importer un audio
                </button>
              </>
            )}
            {modal === "Analyse locale" && (
              <>
                <progress max="100" value={progress} />
                <p>
                  {progress
                    ? `Analyse des accords · ${progress} %`
                    : "Décodage audio…"}
                </p>
                <button className="secondary" onClick={close}>
                  Annuler
                </button>
              </>
            )}
            {modal === "Erreur" && <p>{error}</p>}
            {modal === "Exporter" && (
              <>
                <p>
                  {song.title} · {profiles[profile]}
                </p>
                <button className="item" onClick={() => save(true)}>
                  <Download />
                  Accords horodatés (.csv)
                </button>
                <button className="item" onClick={() => save(false)}>
                  <Download />
                  Grille et analyse (.json)
                </button>
              </>
            )}
            {modal === "Morceau" && (
              <>
                <p>
                  {song.title} · {time(duration)} · {segs.length} segments
                </p>
                <button
                  className="item"
                  onClick={() => {
                    seek(0);
                    close();
                  }}
                >
                  <SkipBack />
                  Revenir au début
                </button>
                <button className="item" onClick={() => show("Réglages")}>
                  <SlidersHorizontal />
                  Ajuster la grille
                </button>
                <button className="item" onClick={() => show("Bibliothèque")}>
                  <Library />
                  Changer de morceau
                </button>
                <a
                  className="item flex items-center gap-2"
                  href="/rapport.txt"
                  download
                >
                  <Download size={18} />
                  Rapport des tests
                </a>
                <a
                  className="item flex items-center gap-2"
                  href="/studio-v51.zip"
                  download
                >
                  <Download size={18} />
                  Sources et passation (.zip)
                </a>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Settings,
  ChevronDown,
  CloudUpload,
  FolderOpen,
  Mic,
  LockKeyhole,
  Play,
  Pause,
  X,
  Trash2,
  Download,
  Square,
  Music2,
  Piano,
  Metronome,
  ArrowUpRight,
  Minus,
  Plus,
  Repeat2,
  LibraryBig,
  ChevronRight,
  Headphones,
  Shuffle,
} from "lucide-react";
import {
  audio,
  analyse,
  demos,
  synth,
  clock,
  names,
  tones,
  type Song,
} from "./audio";
import deck from "./deck.webp";
import art from "./art.webp";
const tools = [
  {
    title: "Explorateur d’accords",
    icon: Piano,
    text: "Visualisez et écoutez chaque accord.",
  },
  {
    title: "Suites d’accords",
    icon: AudioLines,
    text: "Composez une progression harmonique.",
  },
  {
    title: "Métronome",
    icon: Metronome,
    text: "Travaillez votre sens du rythme.",
  },
];
function load<T>(key: string, init: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? init;
  } catch {
    return init;
  }
}
function save(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
function downloadApp() {
  const script = Array.from(
    document.querySelectorAll('script[type="module"]:not([src])'),
  ).find(
    (s) =>
      s.textContent?.includes("download") && s.textContent.includes("Accordia"),
  );
  const stylesheet = Array.from(document.querySelectorAll("style")).find((s) =>
    s.textContent?.includes(".deck"),
  );
  if (!script || !stylesheet) {
    alert("Le téléchargement est disponible dans la version compilée.");
    return;
  }
  const content =
    '<!doctype html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Accordia — Studio local</title>' +
    script.outerHTML +
    stylesheet.outerHTML +
    '</head><body><div id="root"></div></body></html>';
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([content], { type: "text/html;charset=utf-8" }),
  );
  link.download = "Accordia.html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function App() {
  const [panel, setPanel] = useState(""),
    [menu, setMenu] = useState(false),
    [drag, setDrag] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState(-1);
  const [library, setLibrary] = useState<Song[]>(() => load("songs", [])),
    [keep, setKeep] = useState(() => load("keep", true)),
    [fr, setFr] = useState(() => load("fr", false));
  const [song, setSong] = useState<Song>(),
    [transpose, setTranspose] = useState(0),
    [pos, setPos] = useState(0),
    [playing, setPlaying] = useState(false),
    [loop, setLoop] = useState(false);
  const [rec, setRec] = useState(-1),
    recorder = useRef<MediaRecorder | null>(null),
    input = useRef<HTMLInputElement>(null),
    buffer = useRef<AudioBuffer | null>(null),
    source = useRef<AudioBufferSourceNode | null>(null),
    timer = useRef(0),
    pending = useRef(false);
  const [root, setRoot] = useState(0),
    [minor, setMinor] = useState(false),
    [tempo, setTempo] = useState(100),
    [pattern, setPattern] = useState(0);
  const scale = fr
    ? [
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
      ]
    : names;
  const label = (c: number, t = 0) =>
    c < 0 ? "—" : scale[(c + t + 120) % 12] + (c >= 12 ? "m" : "");
  function stop() {
    clearInterval(timer.current);
    if (source.current) {
      source.current.onended = null;
      source.current.stop();
      source.current = null;
    }
    setPlaying(false);
  }
  function play(b: AudioBuffer, offset = 0, repeat = false) {
    stop();
    const ctx = audio(),
      s = ctx.createBufferSource();
    s.buffer = b;
    s.loop = repeat;
    s.connect(ctx.destination);
    source.current = s;
    const at = ctx.currentTime;
    s.start(0, offset);
    setPlaying(true);
    timer.current = window.setInterval(() => {
      if (buffer.current === b)
        setPos((ctx.currentTime - at + offset) % b.duration);
    }, 65);
    s.onended = () => {
      clearInterval(timer.current);
      source.current = null;
      setPlaying(false);
      if (buffer.current === b) setPos(0);
    };
  }
  function open(p: string) {
    stop();
    setMenu(false);
    setPanel(p);
    setPos(0);
    setTranspose(0);
    setLoop(false);
    setError("");
    buffer.current = null;
    if (!p) {
      pending.current = false;
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      recorder.current = null;
      setRec(-1);
    }
  }
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape" && !pending.current) open("");
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  useEffect(() => {
    if (rec < 0) return;
    const id = setTimeout(() => {
      if (rec >= 119) finish();
      else setRec(rec + 1);
    }, 1000);
    return () => clearTimeout(id);
  }, [rec]);
  function view(s: Song, b?: AudioBuffer) {
    open("Lecture");
    setSong(s);
    buffer.current = b ?? null;
    if (b) play(b);
  }
  function demo(i: number) {
    const d = demos[i],
      step = 240 / d.bpm,
      chords = Array.from({ length: 16 }, (_, j) => d.seq[j % 4]);
    const b = synth(chords, step, i);
    view({ id: "demo", name: d.name, chords, duration: b.duration, step }, b);
  }
  async function processFile(file: Blob, name: string) {
    if (pending.current || progress >= 0) return;
    open("");
    pending.current = true;
    setProgress(0);
    try {
      if (file.size > 35000000)
        throw Error("Choisissez un fichier de moins de 35 Mo.");
      audio();
      const ctx = new OfflineAudioContext(1, 1, 24000);
      const b = await ctx.decodeAudioData(await file.arrayBuffer());
      if (b.duration > 600) throw Error("Durée maximale : 10 minutes.");
      const s = await analyse(b, name, setProgress);
      if (!s.chords.some((c) => c >= 0))
        throw Error(
          "Aucun accord reconnu. Essayez un extrait musical plus clair.",
        );
      view(s, b);
      if (keep) {
        const list = [s, ...library].slice(0, 60);
        setLibrary(list);
        if (!save("songs", list))
          setError(
            "Stockage local indisponible. Exportez la grille avant de quitter.",
          );
      }
    } catch (e) {
      setError(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Lecture impossible. Essayez un fichier MP3 ou WAV valide.",
      );
    } finally {
      pending.current = false;
      setProgress(-1);
    }
  }
  async function record() {
    open("Microphone");
    pending.current = true;
    try {
      audio();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false },
      });
      if (!pending.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      try {
        const m = new MediaRecorder(stream),
          parts: Blob[] = [];
        recorder.current = m;
        m.ondataavailable = (e) => parts.push(e.data);
        m.onstop = () => {
          if (recorder.current !== m) return;
          recorder.current = null;
          setRec(-1);
          pending.current = false;
          void processFile(
            new Blob(parts, { type: m.mimeType }),
            "Micro · " + new Date().toLocaleString("fr-FR"),
          );
        };
        m.start();
        setRec(0);
      } catch {
        stream.getTracks().forEach((t) => t.stop());
        throw Error();
      }
    } catch {
      pending.current = false;
      setError(
        "Micro indisponible. Autorisez le microphone dans un navigateur compatible, sur HTTPS ou localhost.",
      );
    }
  }
  function finish() {
    const m = recorder.current;
    if (m?.state === "recording") {
      m.stop();
      m.stream.getTracks().forEach((t) => t.stop());
    }
  }
  const chord = root + (minor ? 12 : 0),
    seq = [
      [0, 7, 21, 5],
      [21, 5, 0, 7],
      [14, 7, 0, 21],
      [0, 5, 7, 0],
    ][pattern].map((c) => ((c + root) % 12) + (c >= 12 ? 12 : 0));
  function tick(t: number) {
    const ctx = audio(),
      beat = 60 / t,
      b = ctx.createBuffer(
        1,
        Math.round(4 * beat * ctx.sampleRate),
        ctx.sampleRate,
      ),
      x = b.getChannelData(0);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 0.06 * ctx.sampleRate; i++)
        x[Math.round(j * beat * ctx.sampleRate) + i] =
          0.45 *
          Math.sin(i * (j ? 0.14 : 0.2)) *
          Math.exp((-130 * i) / ctx.sampleRate);
    play(b, 0, true);
  }
  function seek(n: number) {
    setPos(n);
    if (playing && buffer.current) play(buffer.current, n, loop);
  }
  const grid =
    song?.chords
      .map((c, i) => ({ c, time: i * song.step }))
      .filter(({ c }, i) => !i || c !== song.chords[i - 1]) ?? [];
  const current = grid.findIndex(
    (g, i) => g.time <= pos && (!grid[i + 1] || grid[i + 1].time > pos),
  );
  useEffect(() => {
    if (playing && panel === "Lecture")
      document.querySelector(".hit")?.scrollIntoView({ block: "nearest" });
  }, [current, playing, panel]);
  const chooser = (
    <div className="row">
      <select
        aria-label="Tonique"
        value={root}
        onChange={(e) => {
          stop();
          setRoot(+e.target.value);
        }}
      >
        {scale.map((s, i) => (
          <option key={s} value={i}>
            {s}
          </option>
        ))}
      </select>
      {panel === tools[0].title ? (
        <select
          aria-label="Type"
          value={+minor}
          onChange={(e) => {
            stop();
            setMinor(!!+e.target.value);
          }}
        >
          <option value="0">Majeur</option>
          <option value="1">Mineur</option>
        </select>
      ) : (
        <button
          className="light"
          onClick={() => {
            stop();
            setPattern((pattern + 1) % 4);
          }}
        >
          <Shuffle /> Autre suite
        </button>
      )}
    </div>
  );
  const toolButtons = tools.map(({ title, icon: Icon, text }) => (
    <button key={title} className="card tool" onClick={() => open(title)}>
      <span className="tile">
        <Icon />
      </span>
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
      <ArrowUpRight className="end" />
    </button>
  ));
  const lib = () => open("Bibliothèque");
  return (
    <>
      <header inert={progress >= 0}>
        <div className="wrap bar">
          <button className="brand" onClick={() => open("")}>
            <AudioLines />
            Accordia
          </button>
          <nav>
            <button className="active" onClick={() => open("")}>
              Studio
            </button>
            <button onClick={lib}>Bibliothèque</button>
            <button onClick={() => setMenu(!menu)} aria-expanded={menu}>
              Outils <ChevronDown size={16} />
            </button>
          </nav>
          <div className="status">
            <i />
            Mode local
          </div>
          <button className="mobile" aria-label="Bibliothèque" onClick={lib}>
            <LibraryBig />
          </button>
          <button
            className="settings"
            aria-label="Paramètres"
            onClick={() => open("Paramètres")}
          >
            <Settings />
          </button>
          {menu && (
            <>
              <div className="dismiss" onClick={() => setMenu(false)} />
              <div className="menu">{toolButtons}</div>
            </>
          )}
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <img className="deck" src={deck} alt="" />
          <div className="intro">
            <h1>
              Détecteur <em>d’accords</em>
            </h1>
            <p>Retrouvez les accords de vos morceaux en quelques secondes.</p>
            <div
              className={"drop " + (drag ? "drag" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) processFile(f, f.name);
              }}
            >
              {progress < 0 ? (
                <>
                  <CloudUpload className="cloud" />
                  <strong>Glissez-déposez un fichier audio ici</strong>
                  <small>MP3, WAV, M4A, OGG, FLAC · 35 Mo max.</small>
                  <div className="actions">
                    <button
                      className="primary"
                      onClick={() => input.current?.click()}
                    >
                      <FolderOpen />
                      Importer un fichier
                    </button>
                    <button className="light" onClick={record}>
                      <Mic />
                      Microphone
                    </button>
                  </div>
                  <input
                    hidden
                    type="file"
                    accept="audio/*,.m4a,.flac"
                    ref={input}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) processFile(f, f.name);
                      e.target.value = "";
                    }}
                  />
                </>
              ) : (
                <>
                  <AudioLines size={44} />
                  <strong>Analyse locale · {progress} %</strong>
                  <progress max="100" value={progress} />
                </>
              )}
            </div>
            <div className="privacy">
              <LockKeyhole />
              Vos fichiers restent sur votre appareil
            </div>
            {!panel && error && <p role="alert">{error}</p>}
          </div>
        </section>
        <section inert={progress >= 0}>
          <div className="heading">
            <h2>Morceaux de démo</h2>
            <button onClick={lib}>
              Ma bibliothèque <ChevronRight />
            </button>
          </div>
          <div className="cards">
            {demos.map((d, i) => (
              <button
                key={d.name}
                className="card demo"
                onClick={() => demo(i)}
              >
                <span
                  className="cover"
                  style={{
                    backgroundImage: `url(${art})`,
                    backgroundPosition: `${i * 50}% center`,
                  }}
                />
                <span>
                  <b>{d.name}</b>
                  <small>
                    {d.style} <span>·</span> {clock(3840 / d.bpm)}
                  </small>
                </span>
                <span className="circle">
                  <Play fill="currentColor" />
                </span>
              </button>
            ))}
          </div>
        </section>
        <section inert={progress >= 0}>
          <h2>Outils musicaux</h2>
          <div className="cards">{toolButtons}</div>
        </section>
      </main>
      {panel && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) open("");
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={panel}
            className="modal"
          >
            <div className="row">
              <h2>{panel === "Lecture" ? song?.name : panel}</h2>
              <button aria-label="Fermer" onClick={() => open("")}>
                <X />
              </button>
            </div>
            {panel === "Paramètres" && (
              <>
                <label>
                  Notation française (Do, Ré, Mi)
                  <input
                    type="checkbox"
                    checked={fr}
                    onChange={() => {
                      save("fr", !fr);
                      setFr(!fr);
                    }}
                  />
                </label>
                <label>
                  Enregistrer les analyses
                  <input
                    type="checkbox"
                    checked={keep}
                    onChange={() => {
                      save("keep", !keep);
                      setKeep(!keep);
                    }}
                  />
                </label>
                <p>
                  Les 60 dernières grilles sont conservées dans ce navigateur,
                  sans fichier audio. La détection estime les accords majeurs et
                  mineurs. Elle peut être moins précise sur les morceaux
                  complexes.
                </p>
                <button className="primary" onClick={downloadApp}>
                  <Download />
                  Télécharger la version hors ligne
                </button>
                <small>
                  Ouvrez Accordia.html dans votre navigateur. Cette copie ne
                  contient ni fichiers audio ni historique.
                </small>
              </>
            )}
            {panel === "Bibliothèque" && (
              <>
                {!library.length ? (
                  <div className="center">
                    <Headphones size={44} />
                    <b>Aucune analyse enregistrée</b>
                    <p>Importez un morceau pour retrouver sa grille ici.</p>
                    <button
                      className="primary"
                      onClick={() => {
                        open("");
                        input.current?.click();
                      }}
                    >
                      Importer un fichier
                    </button>
                  </div>
                ) : (
                  library.map((s) => (
                    <div key={s.id} className="entry">
                      <button onClick={() => view(s)}>
                        <Music2 />
                        {s.name} · {clock(s.duration)}
                      </button>
                      <button
                        aria-label="Supprimer"
                        onClick={() => {
                          const list = library.filter((x) => x.id !== s.id);
                          setLibrary(list);
                          save("songs", list);
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))
                )}
              </>
            )}
            {panel === "Microphone" && !error && (
              <div className="center">
                <Mic size={40} />
                <h2>
                  {rec < 0 ? "Autorisez le microphone" : clock(rec) + " / 2:00"}
                </h2>
                {rec >= 0 && (
                  <button className="primary" onClick={finish}>
                    <Square />
                    Arrêter et analyser
                  </button>
                )}
              </div>
            )}
            {panel === "Lecture" && song && (
              <>
                <div className="now">
                  {label(grid[current]?.c ?? -1, transpose)}
                </div>
                {buffer.current ? (
                  <>
                    <div className="row">
                      <button
                        aria-label={playing ? "Pause" : "Lire"}
                        onClick={() =>
                          playing ? stop() : play(buffer.current!, pos, loop)
                        }
                      >
                        {playing ? <Pause /> : <Play />}
                      </button>
                      {clock(pos)}
                      <input
                        aria-label="Lecture"
                        type="range"
                        min={0}
                        max={song.duration}
                        step="0.01"
                        value={pos}
                        onChange={(e) => seek(+e.target.value)}
                      />
                      {clock(song.duration)}
                      <button
                        aria-label="Boucle"
                        className={loop ? "on" : ""}
                        onClick={() => {
                          if (source.current) source.current.loop = !loop;
                          setLoop(!loop);
                        }}
                      >
                        <Repeat2 />
                      </button>
                    </div>
                  </>
                ) : (
                  <small>Grille enregistrée · Audio non conservé</small>
                )}
                <div className="row">
                  Transposer la grille{" "}
                  <button
                    aria-label="Baisser"
                    onClick={() => setTranspose(transpose - 1)}
                  >
                    <Minus />
                  </button>
                  {transpose}
                  <button
                    aria-label="Monter"
                    onClick={() => setTranspose(transpose + 1)}
                  >
                    <Plus />
                  </button>
                </div>
                <div className="timeline">
                  {grid.map(({ c, time }, i) => (
                    <button
                      className={current === i ? "hit" : ""}
                      key={time}
                      onClick={() => {
                        seek(time);
                        if (!buffer.current && c >= 0)
                          play(
                            synth(
                              [
                                ((c + (transpose % 12) + 12) % 12) +
                                  (c >= 12 ? 12 : 0),
                              ],
                              1,
                            ),
                          );
                      }}
                    >
                      {label(c, transpose)}
                      <small>
                        {clock(time)}
                        {time % 1 ? ",5" : ""}
                      </small>
                    </button>
                  ))}
                </div>
                <a
                  download={song.name + ".txt"}
                  href={
                    "data:text/plain;charset=utf-8," +
                    encodeURIComponent(
                      grid
                        .map((g) => `${g.time}s\t${label(g.c, transpose)}`)
                        .join("\n"),
                    )
                  }
                >
                  <Download />
                  Exporter la grille
                </a>
              </>
            )}
            {panel === tools[0].title && (
              <>
                {chooser}
                <div className="keys">
                  {Array.from({ length: 20 }, (_, i) => (
                    <div
                      key={i}
                      className={
                        (names[i % 12].includes("♯") ? "black " : "") +
                        (tones(chord).includes(i) ? "pressed" : "")
                      }
                    />
                  ))}
                </div>
                <b>
                  {tones(chord)
                    .map((i) => scale[i % 12])
                    .join(" · ")}
                </b>
                <button
                  className="primary"
                  onClick={() => play(synth([chord], 2))}
                >
                  <Play />
                  Écouter {label(chord)}
                </button>
              </>
            )}
            {panel === tools[1].title && (
              <>
                {chooser}
                <div className="now progression">
                  {seq.map((n) => label(n)).join("  ·  ")}
                </div>
                <button
                  className="primary"
                  onClick={() =>
                    playing ? stop() : play(synth(seq, 2), 0, true)
                  }
                >
                  {playing ? "Arrêter" : "Écouter en boucle"}
                </button>
              </>
            )}
            {panel === tools[2].title && (
              <>
                <div className="now">{tempo} BPM</div>
                <input
                  aria-label="Tempo"
                  type="range"
                  min="35"
                  max="220"
                  value={tempo}
                  onChange={(e) => {
                    setTempo(+e.target.value);
                    if (playing) tick(+e.target.value);
                  }}
                />
                <button
                  className="primary"
                  onClick={() => (playing ? stop() : tick(tempo))}
                >
                  {playing ? "Arrêter" : "Démarrer"}
                </button>
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </section>
        </div>
      )}
    </>
  );
}
export default App;

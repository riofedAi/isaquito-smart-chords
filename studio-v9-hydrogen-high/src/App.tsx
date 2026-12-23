import { cadences } from "./cadences";
import { useState, useMemo, useRef, useEffect } from "react";
import {
  AudioLines,
  Library,
  Mic,
  Upload,
  Settings,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat2,
  Volume2,
  VolumeX,
  Grid2X2,
  Maximize,
  Minimize,
  Pencil,
  Download,
  X,
  Music2,
  Timer,
  AudioWaveform,
  ChevronDown,
  Check,
  PanelsTopLeft,
  SlidersHorizontal,
  Headphones,
  FolderOpen,
  Sparkles,
  UserCheck,
} from "lucide-react";
import Instrument, {
  auditionChord,
  type Template,
  type InstrumentSettings,
} from "./Instrument";
import {
  findTemplate,
  formatChordId,
  formatKeyName,
  normalizeChordId,
  parseChordSymbol,
} from "./lib/harmony.mjs";
import { describe, note, clock, type Seg } from "./music";
import { encodeMidi } from "./midi.mjs";

type Analysis = {
  version: string;
  key: string;
  duration: number;
  rhythm: {
    bpm: number | null;
    offset: number;
    meter: number | null;
    beats?: number[];
  };
  wave: number[];
  profiles: Record<string, Seg[]>;
};

type Track = {
  title: string;
  src: string;
  data: Analysis;
  corrections?: Record<number, string>;
};

type TrialProfile = {
  name: string;
  email: string;
  instrument: "guitar" | "piano";
  level: "Débutant" | "Intermédiaire" | "Expert";
  startedAt: number;
  trialDays: number;
};

const TRIAL_KEY = "isaquito_trial_v9";
const demos = ["il-nous-appartient-tous", "refais-ma-vie"];
const symbol = (id: string, key = "") =>
  id === "N" ? "—" : note(formatChordId(id, key), false);
const dsp = "/astra/dsp.mjs";

const initial = Promise.all(
  demos.map(async (slug, i) => ({
    title: i ? "Refais ma vie" : "Il nous appartient tous",
    src: "/audio/" + slug + ".mp3",
    data: (await fetch("/data/" + slug + ".json").then((r) =>
      r.json(),
    )) as Analysis,
  })),
);

const timecode = (t: number) => clock(t).padStart(5, "0");

function loadTrial(): TrialProfile | null {
  try {
    const raw = localStorage.getItem(TRIAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TrialProfile;
    if (!parsed?.name || !parsed?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveTrial(profile: TrialProfile | null) {
  try {
    if (profile) localStorage.setItem(TRIAL_KEY, JSON.stringify(profile));
    else localStorage.removeItem(TRIAL_KEY);
  } catch {
    // ignore storage errors in private mode
  }
}

function trialDaysLeft(profile: TrialProfile): number {
  const elapsedDays = Math.floor(
    (Date.now() - profile.startedAt) / (1000 * 60 * 60 * 24),
  );
  return Math.max(0, (profile.trialDays || 14) - elapsedDays);
}

function Micro() {
  const [label, set] = useState("N"),
    [hint, status] = useState("Autorisez l’accès au microphone…");
  useEffect(() => {
    let stream: MediaStream | undefined,
      ctx: AudioContext | undefined,
      w: Worker | undefined,
      timer = 0,
      done = false;
    async function start() {
      try {
        ctx = new AudioContext();
        await ctx.resume();
        const s = await navigator.mediaDevices.getUserMedia({
          audio: {
            autoGainControl: false,
            noiseSuppression: false,
            echoCancellation: false,
          },
        });
        if (done) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const a = ctx.createAnalyser();
        a.fftSize = 8192;
        ctx.createMediaStreamSource(s).connect(a);
        w = new Worker("/live.mjs", { type: "module" });
        w.onmessage = ({ data }) =>
          data.error ? status(data.error) : set(data.id);
        status("À l’écoute · Jouez un accord");
        timer = window.setInterval(() => {
          const samples = new Float32Array(8192);
          a.getFloatTimeDomainData(samples);
          w?.postMessage({ samples, rate: ctx?.sampleRate });
        }, 120);
      } catch {
        if (!done)
          status(
            "Micro inaccessible. Vérifiez les autorisations et utilisez HTTPS ou localhost.",
          );
      }
    }
    void start();
    return () => {
      done = true;
      clearInterval(timer);
      w?.terminate();
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
    };
  }, []);
  return (
    <div className="center">
      <Mic size={30} />
      <div className="chord">{symbol(label)}</div>
      <p>{hint}</p>
    </div>
  );
}

export default function App() {
  const [tracks, setTracks] = useState<Track[]>([]),
    [templates, setTemplates] = useState<Template[]>([]),
    [issue, error] = useState(""),
    [trial, setTrial] = useState<TrialProfile | null>(() => loadTrial()),
    [bannerDismissed, setBannerDismissed] = useState(false);

  const [trialName, setTrialName] = useState(trial?.name || "");
  const [trialEmail, setTrialEmail] = useState(trial?.email || "");
  const [trialInst, setTrialInst] = useState<"guitar" | "piano">(
    trial?.instrument || "guitar",
  );
  const [trialLevel, setTrialLevel] = useState<
    "Débutant" | "Intermédiaire" | "Expert"
  >(trial?.level || "Intermédiaire");
  const [trialErr, setTrialErr] = useState("");
  const [editingTrial, setEditingTrial] = useState(false);

  useEffect(() => {
    initial
      .then(setTracks)
      .catch(() => error("Chargement des pistes impossible."));
    import(/* @vite-ignore */ new URL(dsp, window.location.origin).href).then((m) => setTemplates(m.TEMPLATES));
  }, []);

  const [idx, setIdx] = useState(0),
    [modal, open] = useState(""),
    [pct, setPct] = useState(0);
  const input = useRef<HTMLInputElement>(null),
    worker = useRef<Worker | null>(null),
    generation = useRef(0);

  const close = () => {
    generation.current++;
    worker.current?.terminate();
    open("");
    error("");
    setTrialErr("");
    setEditingTrial(false);
  };

  function submitTrial(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = trialName.trim();
    const cleanEmail = trialEmail.trim();
    if (cleanName.length < 2) {
      setTrialErr("Indiquez votre nom ou pseudo (2 caractères minimum).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setTrialErr("Indiquez une adresse e-mail valide.");
      return;
    }
    const next: TrialProfile = {
      name: cleanName,
      email: cleanEmail,
      instrument: trialInst,
      level: trialLevel,
      startedAt: trial?.startedAt ?? Date.now(),
      trialDays: 14,
    };
    saveTrial(next);
    setTrial(next);
    setTrialErr("");
    setEditingTrial(false);
  }

  async function analyze(f: File) {
    const token = ++generation.current;
    open("Analyse locale");
    setPct(0);
    error("");
    try {
      if (f.size > 120 * 1024 * 1024)
        throw Error("Fichier trop volumineux (120 Mo maximum).");
      const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(
        await f.arrayBuffer(),
      );
      if (token !== generation.current) return;
      if (audio.duration < 0.5 || audio.duration > 900)
        throw Error("Durée requise : 0,5 s à 15 minutes.");
      const pcm = new Float32Array(audio.length);
      for (let c = 0; c < audio.numberOfChannels; c++) {
        const a = audio.getChannelData(c);
        for (let i = 0; i < a.length; i++)
          pcm[i] += a[i] / audio.numberOfChannels;
      }
      const w = new Worker("/worker.mjs", { type: "module" });
      worker.current = w;
      w.onerror = () => error("Analyse indisponible.");
      w.onmessage = ({ data }) => {
        if (token !== generation.current) return;
        if (data.error) error(data.error);
        if (data.progress != null) setPct(data.progress);
        if (data.result) {
          setTracks([
            ...tracks,
            {
              title: f.name.replace(/\.[^.]+$/, ""),
              src: URL.createObjectURL(f),
              data: data.result,
            },
          ]);
          setIdx(tracks.length);
          close();
        }
      };
      w.postMessage(pcm, [pcm.buffer]);
    } catch (e) {
      error(
        e instanceof Error ? e.message : "Format audio non pris en charge.",
      );
    }
  }

  if (!tracks[idx])
    return <div className="loading">{issue || "Chargement du studio…"}</div>;

  const daysLeft = trial ? trialDaysLeft(trial) : 14;
  const firstName = trial?.name.split(/\s+/)[0] || "";

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void analyze(f);
          e.target.value = "";
        }}
      />
      <header>
        <div className="shell top">
          <div className="brand">
            <div className="mark">
              <AudioLines />
            </div>
            <div>
              ISAQUITO<small>SMART CHORDS</small>
            </div>
          </div>
          <nav>
            {[<PanelsTopLeft />, <Library />, <Mic />].map((icon, i) => {
              const text = ["Studio", "Bibliothèque", "Micro"][i];
              return (
                <button
                  className={
                    (
                      i === 0
                        ? !["Bibliothèque", "Micro"].includes(modal)
                        : modal === text
                    )
                      ? "selected"
                      : ""
                  }
                  key={text}
                  onClick={() => {
                    close();
                    if (i) open(text);
                  }}
                >
                  {icon}
                  {text}
                </button>
              );
            })}
          </nav>
          <div className="actions">
            <button
              className={"trial-btn " + (trial ? "active" : "")}
              title="Inscription et statut de la version d’essai"
              onClick={() => {
                setEditingTrial(false);
                open("Version d’essai");
              }}
            >
              {trial ? <UserCheck /> : <Sparkles />}
              <span>
                {trial ? `Essai · ${daysLeft} j (${firstName})` : "Essai 14 j"}
              </span>
            </button>
            <button className="primary" onClick={() => input.current?.click()}>
              <Upload />
              Importer<span> un audio</span>
            </button>
            <button
              className="icon"
              title="Paramètres"
              onClick={() => open("Paramètres")}
            >
              <Settings />
            </button>
          </div>
        </div>
      </header>
      <Studio
        key={idx}
        track={tracks[idx]}
        templates={templates}
        modal={modal}
        open={open}
        close={close}
        first={!idx}
        defaultGuitar={trial?.instrument !== "piano"}
        trialBanner={
          !trial && !bannerDismissed ? (
            <div className="trial-banner">
              <span>
                <strong>Version d’essai 14 jours</strong> · Activez votre accès
                gratuit pour personnaliser guitare/piano et suivre votre
                utilisation locale.
              </span>
              <div className="trial-banner-actions">
                <button
                  className="primary"
                  onClick={() => open("Version d’essai")}
                >
                  S’inscrire (essai gratuit)
                </button>
                <button
                  className="icon"
                  title="Masquer le bandeau"
                  onClick={() => setBannerDismissed(true)}
                >
                  <X />
                </button>
              </div>
            </div>
          ) : null
        }
      >
        {modal === "Micro" ? (
          <Micro />
        ) : modal === "Bibliothèque" ? (
          <>
            <p>Mes morceaux · {tracks.length}</p>
            {tracks.map((t, i) => (
              <button
                className="file"
                key={i}
                onClick={() => {
                  setIdx(i);
                  close();
                }}
              >
                <Music2 />
                <strong>{t.title}</strong>
                {i === idx && <Check />}
                {clock(t.data.duration)}
              </button>
            ))}
            <button className="primary" onClick={() => input.current?.click()}>
              <FolderOpen />
              Importer un audio
            </button>
            <p>Les imports restent sur cet appareil jusqu’au rechargement.</p>
          </>
        ) : modal === "Analyse locale" ? (
          issue ? (
            <p>{issue}</p>
          ) : (
            <>
              <progress max={100} value={pct} />
              <p>Analyse CPU ASTRA 9 · {pct} %</p>
            </>
          )
        ) : modal === "Version d’essai" ? (
          trial && !editingTrial ? (
            <>
              <div className="trial-card">
                <strong>Version d’essai active · {daysLeft} jours restants</strong>
                <small>
                  Titulaire : {trial.name} ({trial.email})
                  <br />
                  Instrument principal :{" "}
                  {trial.instrument === "guitar" ? "Guitare" : "Piano"} · Niveau{" "}
                  {trial.level}
                </small>
              </div>
              <p>
                Toutes les fonctionnalités du studio sont débloquées localement
                : moteur haute résolution ASTRA 9, suivi rythmique, renversements
                certifiés, mode micro et export MIDI / JSON.
              </p>
              <div className="trial-actions">
                <button
                  className="primary"
                  onClick={() => setEditingTrial(true)}
                >
                  Modifier mon profil
                </button>
                <button
                  className="trial-secondary"
                  onClick={() => {
                    saveTrial(null);
                    setTrial(null);
                  }}
                >
                  Réinitialiser l’essai
                </button>
                <button className="trial-secondary" onClick={close}>
                  Fermer
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={submitTrial}>
              <p>
                Inscrivez-vous pour activer votre{" "}
                <strong>version d’essai gratuite de 14 jours</strong>. Aucune
                donnée audio ne quitte votre appareil.
              </p>
              <label>
                Nom complet
                <input
                  type="text"
                  required
                  placeholder="Ex. Camille Martin"
                  value={trialName}
                  onChange={(e) => setTrialName(e.target.value)}
                />
              </label>
              <label>
                Adresse e-mail
                <input
                  type="email"
                  required
                  placeholder="camille@exemple.fr"
                  value={trialEmail}
                  onChange={(e) => setTrialEmail(e.target.value)}
                />
              </label>
              <label>
                Instrument principal
                <select
                  value={trialInst}
                  onChange={(e) =>
                    setTrialInst(e.target.value as "guitar" | "piano")
                  }
                >
                  <option value="guitar">Guitare</option>
                  <option value="piano">Piano</option>
                </select>
              </label>
              <label>
                Niveau
                <select
                  value={trialLevel}
                  onChange={(e) =>
                    setTrialLevel(
                      e.target.value as
                        | "Débutant"
                        | "Intermédiaire"
                        | "Expert",
                    )
                  }
                >
                  <option value="Débutant">Débutant</option>
                  <option value="Intermédiaire">Intermédiaire</option>
                  <option value="Expert">Expert</option>
                </select>
              </label>
              {trialErr && <p className="trial-error">{trialErr}</p>}
              <div className="trial-actions">
                <button type="submit" className="primary">
                  {trial ? "Enregistrer" : "Activer l’essai gratuit (14 j)"}
                </button>
                <button
                  type="button"
                  className="trial-secondary"
                  onClick={close}
                >
                  Continuer sans inscription
                </button>
              </div>
            </form>
          )
        ) : null}
      </Studio>
    </>
  );
}

function Studio({
  track,
  templates,
  modal,
  open,
  close,
  first,
  defaultGuitar,
  trialBanner,
  children,
}: {
  track: Track;
  templates: Template[];
  modal: string;
  open: (s: string) => void;
  close: () => void;
  first: boolean;
  defaultGuitar: boolean;
  trialBanner: React.ReactNode;
  children: React.ReactNode;
}) {
  const { data, title, src } = track,
    { duration, rhythm, wave } = data;
  const [time, setTime] = useState(first ? 10.5 : 0),
    [instrument, setInstrument] = useState<InstrumentSettings>({
      g: defaultGuitar,
      variation: {},
    }),
    [playing, run] = useState(false),
    [volume, vol] = useState(0.75),
    [speed, rate] = useState(1),
    [loop, repeat] = useState(false),
    [auto, follow] = useState(true),
    [full, expand] = useState(false),
    [edit, editing] = useState(false),
    [warning, warn] = useState("");

  const [meter, setMeter] = useState(rhythm.meter || 4),
    [bpm, tempo] = useState(rhythm.bpm || 100),
    [offset, shift] = useState(rhythm.offset),
    [profile, mode] = useState(data.profiles.v9 ? "v9" : "v8"),
    [fix, correct] = useState<Record<number, string>>(track.corrections || {}),
    [draft, write] = useState("");
  const audio = useRef<HTMLAudioElement>(null),
    scroll = useRef<HTMLDivElement>(null);

  useEffect(() => {
    track.corrections = fix;
  }, [track, fix]);

  const period = 60 / bpm,
    segments = data.profiles[profile] || data.profiles.v8;

  // Use tracked acoustic beats when BPM & offset match analysis (rigorous rubato sync),
  // and switch smoothly to constant grid if user manually adjusts BPM or offset.
  const beatTimes = useMemo(() => {
    const tracked = rhythm.beats;
    const isUnmodified =
      tracked &&
      tracked.length >= 2 &&
      Math.abs(bpm - (rhythm.bpm || 100)) < 0.01 &&
      Math.abs(offset - rhythm.offset) < 0.002;
    if (isUnmodified) {
      const list = tracked.filter((t) => t >= 0 && t < duration - 0.001);
      if (list.length >= 2) {
        const lastStep = list[list.length - 1] - list[list.length - 2];
        while (list[list.length - 1] + lastStep < duration - 0.001) {
          list.push(list[list.length - 1] + lastStep);
        }
        return list;
      }
    }
    const list: number[] = [];
    for (let i = 0; offset + i * period < duration - 0.001; i++) {
      list.push(offset + i * period);
    }
    return list.length ? list : [0];
  }, [rhythm.beats, rhythm.bpm, rhythm.offset, bpm, offset, period, duration]);

  const cells = useMemo(() => {
    let cursor = 0;
    const arr: Seg[][] = [];
    for (let i = 0; i < beatTimes.length; i++) {
      const start = beatTimes[i],
        end = Math.min(beatTimes[i + 1] ?? duration, duration);
      while (segments[cursor]?.end <= start) cursor++;
      let best = 0,
        id = "N",
        bass: string | null | undefined = null;
      for (
        let j = cursor;
        j < segments.length && segments[j].start < end;
        j++
      ) {
        const s = segments[j],
          d = Math.min(end, s.end) - Math.max(start, s.start);
        if (d > best) {
          best = d;
          id = s.id;
          bass = s.bass;
        }
      }
      if (fix[i] !== undefined) {
        id = fix[i];
        const parsed = parseChordSymbol(id);
        bass = parsed?.canonicalBass ?? parsed?.rawRoot ?? null;
      }
      const barGroup = (arr[Math.floor(i / meter)] ??= []),
        last = barGroup[barGroup.length - 1];
      if (last?.id === id) last.end = end;
      else barGroup.push({ start, end, id, bass });
    }
    return arr.length ? arr : [[{ id: "N", start: 0, end: duration }]];
  }, [beatTimes, meter, segments, duration, fix]);

  const beat = useMemo(() => {
    let idxFound = 0;
    for (let i = 0; i < beatTimes.length; i++) {
      if (beatTimes[i] <= time + 0.001) idxFound = i;
      else break;
    }
    return idxFound;
  }, [beatTimes, time]);

  const bar = Math.floor(beat / meter),
    row = cells[bar] || cells[0],
    current = row.filter((c) => c.start <= time + 0.001).pop() || row[0];
  const path = useMemo(() => cells.flat(), [cells]);
  const patterns = useMemo(
    () => cadences(path, data.key || ""),
    [path, data.key],
  );
  const idx = path.indexOf(current);
  const prev = useMemo(
    () =>
      path
        .slice(0, idx)
        .reverse()
        .find((c) => c.id !== current.id && c.id !== "N"),
    [path, idx, current.id],
  );

  const go = (s: number) => {
    const t = Math.min(duration, Math.max(0, s));
    if (audio.current) audio.current.currentTime = t;
    setTime(t);
  };

  const toggle = () => {
    if (!audio.current) return;
    if (playing) audio.current.pause();
    else {
      warn("");
      audio.current
        .play()
        .catch(() => warn("Lecture impossible. Vérifiez le format audio."));
    }
  };

  useEffect(() => {
    const a = audio.current!;
    a.volume = volume;
    a.playbackRate = speed;
  }, [volume, speed]);

  useEffect(() => {
    if (modal) audio.current?.pause();
  }, [modal]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const t = audio.current!.currentTime;
      setTime((old) => (Math.abs(old - t) > 0.015 ? t : old));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const area = scroll.current,
      active = area?.children[bar] as HTMLElement;
    if (!area || !active || !auto) return;
    const y = active.offsetTop;
    if (
      y < area.scrollTop ||
      y + active.offsetHeight > area.scrollTop + area.clientHeight
    )
      area.scrollTo({ top: Math.max(0, y - 80), behavior: "smooth" });
  }, [bar, auto, full]);

  useEffect(() => {
    const hot = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (modal) close();
        else expand(false);
      }
      if (
        modal ||
        ["INPUT", "SELECT", "TEXTAREA"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (
        e.code === "Space" &&
        (e.target as HTMLElement).tagName === "BUTTON" &&
        (e.target as HTMLElement).matches(":focus-visible")
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight") go(time + period);
      if (e.key === "ArrowLeft") go(time - period);
    };
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  });

  function download() {
    const a = document.createElement("a");
    a.download = title + ".json";
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              title,
              ...data,
              display: {
                bpm,
                offset,
                meter,
                profile,
                fix,
                cells,
                cadences: patterns,
              },
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function downloadMidi() {
    const bytes = encodeMidi(path, templates, bpm);
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/midi" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = title + ".mid";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const grid = useMemo(
    () =>
      cells.map((group, i) => (
        <div className={"measure " + (bar === i ? "now" : "")} key={i}>
          <div className="num">{i + 1}</div>
          {bar === i && <AudioLines className="equal" />}
          <div className="ticks">
            {Array.from({ length: meter }, (_, j) => (
              <i
                key={j}
                className={bar === i && beat % meter === j ? "lit" : ""}
              />
            ))}
          </div>
          <div className="group">
            {group.map((s, k) => (
              <button
                key={k}
                className={
                  (s === current ? "sounding " : "") +
                  (s.id === "N" ? "quiet" : "")
                }
                style={{
                  fontSize: `clamp(12px, ${Math.min(25, (145 / group.map((x) => x.id.length + 1).reduce((a, b) => a + b)) * 1.48)}px, 26px)`,
                }}
                title={
                  "Mesure " +
                  (i + 1) +
                  " · " +
                  timecode(s.start) +
                  " · Écouter l’accord · Double-clic : détails"
                }
                onDoubleClick={() => {
                  write(formatChordId(s.id, data.key));
                  open("Détail de la mesure");
                }}
                onClick={() => {
                  go(s.start);
                  audio.current?.pause();
                  const position = path.indexOf(s);
                  const before = path
                    .slice(0, position)
                    .reverse()
                    .find((x) => x.id !== s.id && x.id !== "N");
                  auditionChord(s.id, before?.id || "N", templates, instrument);
                  if (edit) {
                    write(formatChordId(s.id, data.key));
                    open("Détail de la mesure");
                  }
                }}
              >
                {symbol(s.id, data.key)}
              </button>
            ))}
          </div>
        </div>
      )),
    [
      cells,
      bar,
      beat,
      meter,
      current,
      edit,
      open,
      path,
      templates,
      instrument,
      data.key,
    ],
  );

  const formattedKey = formatKeyName(data.key);
  const [keyTonic, quality] = formattedKey?.split(" ") || [];
  const keyKnown = keyTonic && keyTonic !== "—";
  const progress = (time / duration) * 100;

  const valid =
    draft === "N" || Boolean(findTemplate(draft, templates as any) && parseChordSymbol(draft));

  const barStart = beatTimes[bar * meter] ?? offset + bar * meter * period;
  const barEnd =
    beatTimes[(bar + 1) * meter] ?? offset + (bar + 1) * meter * period;

  const currentDesc = useMemo(
    () =>
      templates.length
        ? describe(current, templates as any, data.key || "")
        : null,
    [current, templates, data.key],
  );

  return (
    <main className={"shell " + (full ? "wide" : "")}>
      <audio
        src={src}
        preload="auto"
        loop={loop}
        ref={audio}
        onLoadedMetadata={() => {
          if (first) go(10.5);
        }}
        onPlay={() => run(true)}
        onPause={() => run(false)}
        onEnded={() => {
          go(0);
          run(false);
        }}
      />
      <section className="panel player">
        <div className={first ? "scenery" : "scenery other"} />
        <div className="playerbody">
          <div className="song">
            <div>
              <h1>{title}</h1>
              <div className="stats">
                <button onClick={() => open("Paramètres")}>
                  <Music2 />
                  {keyKnown ? note(keyTonic, false) : "—"}{" "}
                  {quality === "maj" ? "maj" : quality}
                </button>
                <button onClick={() => open("Paramètres")}>
                  <Timer />
                  {Math.round(bpm)} BPM
                </button>
                <button onClick={() => open("Paramètres")}>{meter}/4</button>
              </div>
            </div>
            <div className="exports">
              <button
                title="Exporter les accords en MIDI"
                disabled={!templates.length}
                onClick={downloadMidi}
              >
                <Download /> MIDI
              </button>
              <button
                className="export"
                title="Exporter en JSON"
                onClick={download}
              >
                <Download /> JSON
              </button>
            </div>
          </div>
          <div
            className="wave"
            style={{ "--played": progress + "%" } as React.CSSProperties}
          >
            <div className="bars">
              {wave.map((a, i) => (
                <i
                  key={i}
                  style={{
                    height:
                      Math.max(5, Math.min(1, Math.pow(a, 0.8) * 1.12) * 100) +
                      "%",
                    background:
                      (i / wave.length) * 100 <= progress
                        ? "var(--accent)"
                        : undefined,
                  }}
                />
              ))}
            </div>
            <span />
            <input
              type="range"
              aria-label="Position de lecture"
              max={duration}
              step="0.01"
              value={time}
              onChange={(e) => go(+e.target.value)}
            />
          </div>
          <div className="transport">
            <div className="time">
              <b>{timecode(time)}</b> <span>/</span> {timecode(duration)}
            </div>
            <div className="controls">
              <button
                className={loop ? "on" : ""}
                title="Lecture en boucle"
                onClick={() => repeat(!loop)}
              >
                <Repeat2 />
              </button>
              <button
                title="Mesure précédente"
                onClick={() =>
                  go(bar ? (beatTimes[(bar - 1) * meter] ?? 0) : 0)
                }
              >
                <SkipBack fill="currentColor" />
              </button>
              <button
                className="play"
                title={playing ? "Pause" : "Lecture"}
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
                onClick={() =>
                  go(
                    beatTimes[(bar + 1) * meter] ??
                      offset + (bar + 1) * meter * period,
                  )
                }
              >
                <SkipForward fill="currentColor" />
              </button>
              <label className="speed">
                {speed}×<ChevronDown />
                <select
                  aria-label="Vitesse"
                  value={speed}
                  onChange={(e) => rate(+e.target.value)}
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => (
                    <option key={v} value={v}>
                      {v}×
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="volume">
              <button title="Volume" onClick={() => vol(volume ? 0 : 0.75)}>
                {volume ? <Volume2 /> : <VolumeX />}
              </button>
              <input
                type="range"
                aria-label="Volume"
                style={{
                  background: `linear-gradient(to right,var(--accent) ${volume * 100}%,#414859 ${volume * 100}%)`,
                }}
                min="0"
                max="1"
                step=".01"
                value={volume}
                onChange={(e) => vol(+e.target.value)}
              />
            </div>
          </div>
        </div>
        {warning && <p>{warning}</p>}
      </section>
      {trialBanner}
      <div className="workspace">
        <section className="panel gridpanel">
          <div className="panelhead">
            <h2>
              <Grid2X2 />
              Grille d’accords
            </h2>
            <div className="gridactions">
              <button
                title="Cadences possibles"
                className="icon"
                onClick={() => open("Cadences possibles")}
              >
                <AudioWaveform />
              </button>
              <button onClick={() => follow(!auto)} className="follow">
                Suivi auto
                <i className={auto ? "enabled" : ""} />
              </button>
              <button
                className={"icon " + (edit ? "on" : "")}
                title="Modifier les accords"
                onClick={() => editing(!edit)}
              >
                <Pencil />
              </button>
              <button
                className="icon"
                title={full ? "Réduire" : "Agrandir"}
                onClick={() => expand(!full)}
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </div>
          {edit && (
            <div className="editmessage">
              Sélectionnez un accord à corriger.
              <button onClick={() => editing(false)}>Terminer</button>
            </div>
          )}
          <div className="measures" ref={scroll}>
            {grid}
          </div>
          <div className="gridfoot">
            <button
              onClick={() => {
                write(formatChordId(current.id, data.key));
                open("Détail de la mesure");
              }}
            >
              <SlidersHorizontal />
              Mesure {bar + 1} / {cells.length}
            </button>
            {!full && (
              <button
                className="jump"
                onClick={() =>
                  document
                    .querySelector(".instrument")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                Doigté <ChevronDown />
              </button>
            )}
            <div className="pulse">
              Temps {(beat % meter) + 1} / {meter}
              {Array.from({ length: meter }, (_, i) => (
                <i key={i} className={i === beat % meter ? "lit" : ""} />
              ))}
            </div>
          </div>
        </section>
        {!full && (
          <Instrument
            id={current.id}
            previous={prev?.id || "N"}
            templates={templates}
            settings={instrument}
            update={setInstrument}
            keySignature={data.key || ""}
            bassOverride={current.bass ?? null}
          />
        )}
      </div>
      <footer>
        <span>
          <i />
          ASTRA{" "}
          {profile === "raw7"
            ? "7 brut"
            : profile === "v51"
              ? "5.1"
              : profile.slice(1)}{" "}
          · CPU local · V9-Hydrogen-High
        </span>
        <button onClick={() => open("Aide")}>
          <Headphones />
          Aide du studio
        </button>
      </footer>
      {modal && (
        <div
          className="backdrop"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) close();
          }}
        >
          <section role="dialog" aria-modal="true" className="panel dialog">
            <div className="panelhead">
              <h2>{modal}</h2>
              <button title="Fermer" onClick={close}>
                <X />
              </button>
            </div>
            {children}
            {modal === "Cadences possibles" && (
              <>
                <p>
                  Tonalité estimée : {formattedKey || "inconnue"}. Recherche de
                  résolutions de dominante sur la tonique, avec ou sans
                  préparation au degré II. La fin de phrase reste à confirmer à
                  l’oreille.
                </p>
                {!patterns.length && (
                  <p>
                    Aucune résolution suffisamment étayée dans cette grille.
                  </p>
                )}
                {patterns.map((p) => (
                  <button
                    key={p.start}
                    className="file"
                    onClick={() => {
                      go(p.start);
                      close();
                    }}
                  >
                    <strong>
                      {p.label}
                      <br />
                      {p.chords}
                    </strong>
                    {timecode(p.start)}
                    <Play />
                  </button>
                ))}
              </>
            )}
            {modal === "Paramètres" && (
              <>
                <p>
                  Estimations · {formattedKey || "Tonalité indéterminée"} ·{" "}
                  {rhythm.bpm || "—"} BPM ·{" "}
                  {rhythm.meter ? rhythm.meter + "/4" : "Métrique indéterminée"}
                </p>
                <label>
                  Profil
                  <select
                    value={profile}
                    onChange={(e) => mode(e.target.value)}
                  >
                    {Object.keys(data.profiles)
                      .reverse()
                      .map((x) => (
                        <option key={x} value={x}>
                          {
                            (
                              {
                                v9: "ASTRA 9 · Haute résolution",
                                v8: "ASTRA 8 · Expérimental",
                                v7: "ASTRA 7 · Expérimental",
                                raw7: "ASTRA 7 · Brut",
                                v6: "ASTRA 6",
                                v51: "ASTRA 5.1",
                                v5: "ASTRA 5 enrichi",
                                v4: "ASTRA 4",
                              } as Record<string, string>
                            )[x]
                          }
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Tempo (BPM)
                  <input
                    type="number"
                    min={30}
                    max={300}
                    step="any"
                    defaultValue={bpm}
                    onChange={(e) => {
                      if (+e.target.value >= 30 && +e.target.value <= 300)
                        tempo(+e.target.value);
                    }}
                  />
                </label>
                <label>
                  Mesure
                  <select
                    value={meter}
                    onChange={(e) => setMeter(+e.target.value)}
                  >
                    {[2, 3, 4, 5, 6, 7].map((v) => (
                      <option value={v} key={v}>
                        {v}/4
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Décalage (s)
                  <input
                    type="number"
                    step=".01"
                    min={0}
                    max={Math.min(duration - 0.01, 10)}
                    value={offset}
                    onChange={(e) =>
                      shift(
                        Math.min(
                          10,
                          duration - 0.01,
                          Math.max(0, +e.target.value),
                        ),
                      )
                    }
                  />
                </label>
                <p>
                  Le tempo et les battements suivis synchronisent la grille.
                  Les corrections restent attachées au numéro du temps.
                </p>
                <button className="primary" onClick={close}>
                  Terminer
                </button>
              </>
            )}
            {modal === "Détail de la mesure" && (
              <>
                {currentDesc && current.id !== "N" && (
                  <p>
                    Accord courant : <strong>{currentDesc.name}</strong> ·{" "}
                    {currentDesc.position}
                  </p>
                )}
                <p>
                  Mesure {bar + 1} · Événements{" "}
                  {data.profiles.v9 ? "ASTRA 9" : "ASTRA 7"}
                </p>
                <div className="events">
                  {(data.profiles.v9 || data.profiles.raw7)
                    .filter(
                      (s) => s.end > barStart + 0.001 && s.start < barEnd - 0.001,
                    )
                    .map((s) => {
                      const desc = describe(s, templates as any, data.key || "");
                      return (
                        <div key={s.start}>
                          {s.start.toFixed(2)} – {s.end.toFixed(2)} s
                          <strong>{symbol(s.id, data.key)}</strong>
                          <span>{desc.position}</span>
                          {!!s.alternatives?.length && (
                            <small>
                              Autres lectures :{" "}
                              {s.alternatives
                                .map((a) => formatChordId(a, data.key))
                                .join(", ")}
                            </small>
                          )}
                        </div>
                      );
                    })}
                </div>
                <label>
                  Accord sélectionné
                  <input
                    list="symbols"
                    value={draft}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                <datalist id="symbols">
                  {templates.map((t) => (
                    <option key={t.id}>
                      {formatChordId(t.id, data.key)}
                    </option>
                  ))}
                </datalist>
                <p>
                  Ex. B, Bsus4, E/B, F#m7, Bbm7, Ebsus2 ou N pour indéterminé.
                </p>
                <button
                  disabled={!valid}
                  className="primary"
                  onClick={() => {
                    const changes = { ...fix };
                    const canonicalDraft = normalizeChordId(draft);
                    for (let i = 0; i < beatTimes.length; i++) {
                      const bt = beatTimes[i];
                      if (bt >= current.start - 0.002 && bt < current.end - 0.002) {
                        changes[i] = canonicalDraft;
                      }
                    }
                    correct(changes);
                    close();
                  }}
                >
                  Appliquer
                </button>
                <button
                  onClick={() => {
                    correct({});
                    close();
                  }}
                >
                  Réinitialiser toutes les corrections
                </button>
              </>
            )}
            {modal === "Aide" && (
              <>
                <p>
                  Un clic sur un symbole met la piste en pause et joue l’accord.
                  Sur téléphone, touchez le crayon puis l’accord pour le
                  corriger. Le bouton d’onde ouvre les cadences possibles. MIDI
                  exporte les accords corrigés au piano, sans les tirets, à
                  tempo constant. Un double-clic ouvre les événements de la
                  mesure, la position harmonique et les corrections.
                </p>
                <p>
                  Espace : lecture ou pause. Flèches : avancer ou reculer d’un
                  temps. Le bouton de téléchargement exporte les analyses et la
                  grille en JSON.
                </p>
                <p>
                  Guitare : de la corde grave à l’aiguë, × muette, ○ à vide, 1 à
                  4 de l’index à l’auriculaire. Piano : G à la main gauche. Les
                  positions sont des suggestions.
                </p>
                <p>
                  ASTRA 9 améliore la résolution grave, le suivi rythmique, les
                  renversements et l’enharmonie selon la tonalité. Vérifiez
                  toujours les passages complexes à l’oreille.
                </p>
                <a href="/rapport-v8.txt" target="_blank">
                  Consulter le rapport de validation V8
                </a>
                <p>
                  <a href="/scores-v8.json" target="_blank">
                    Résultats détaillés par piste
                  </a>
                </p>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}


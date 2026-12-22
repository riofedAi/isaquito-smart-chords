import {
  useState,
  useEffect,
  useRef,
  useMemo,
  type CSSProperties,
} from "react";
import {
  AudioLines,
  ChartNoAxesCombined,
  FileText,
  Settings2,
  Upload,
  Download,
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Volume2,
  VolumeX,
  Music2,
  Timer,
  Clock3,
  Pencil,
  Grid2X2,
  ListMusic,
  X,
  Check,
  Cpu,
  ChevronsLeft,
  ChevronsRight,
  Undo2,
  FileAudio,
  Activity,
  ArrowUpRight,
  FolderOpen,
} from "lucide-react";
import { encodeMidi } from "./midi.mjs";
import Review from "./Review92";
export type Seg = {
  id: string;
  start: number;
  end: number;
  duration: number;
  bass?: string;
  structural?: string;
  status?: string;
  alternatives?: string[];
  detected?: string[];
  root?: string;
  quality?: string;
};
export type Analysis = {
  duration: number;
  key: string;
  rhythm: { bpm: number };
  profiles: Record<string, Seg[]>;
  wave: number[];
};
const songs = [
  { key: "refais-ma-vie", title: "Refais ma vie" },
  { key: "il-nous-appartient-tous", title: "Il nous appartient tous" },
];
export const versions: Record<string, string> = {
  v92: "V9.2 Â· SimplifiÃ©",
  expert92: "V9.2 Â· Expert",
  v9: "ASTRA V9",
  expert: "V9 Expert",
  v8: "ASTRA V8",
  v7: "ASTRA V7",
  v6: "ASTRA V6",
  v51: "ASTRA V5.1",
  v5: "ASTRA V5",
  v4: "ASTRA V4",
  swaram: "Swaram",
  chordnet: "ChordNet local",
};
const colors: Record<string, string> = {
  B: "#50e7cc",
  "F#": "#ae94ff",
  "G#": "#ffbc73",
  "D#": "#ff8cb3",
  E: "#73afff",
  "C#": "#7de3a0",
  A: "#f99972",
  C: "#7ebdff",
  G: "#b4e884",
  F: "#fca5ab",
  D: "#fca4e7",
};
export const tint = (id: string) =>
  colors[id.match(/^[A-G]#?/)?.[0] || ""] || "#a1aabd";
export const clock = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const dsp = () => {
  const url = "/astra/dsp.mjs";
  return import(/* @vite-ignore */ url);
};
function download(name: string, body: BlobPart) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export default function App() {
  const [tab, setTab] = useState(0),
    [song, setSong] = useState(songs[0]),
    [data, setData] = useState<Analysis>(),
    [v, version] = useState("v92"),
    [popup, show] = useState(""),
    [time, at] = useState(0),
    [playing, play] = useState(false),
    [loop, repeat] = useState(false),
    [volume, vol] = useState(0.8),
    [speed, rate] = useState(1),
    [editing, edit] = useState(false),
    [page, openPage] = useState(0),
    [selected, select] = useState(-1),
    [value, write] = useState(""),
    [corrections, change] = useState<Record<string, string>>(() =>
      JSON.parse(localStorage.astraEdits || "{}"),
    ),
    [message, notify] = useState(""),
    [follow, auto] = useState(true),
    [progress, setProgress] = useState(-1);
  const [audioExt] = useState(() =>
    document.createElement("audio").canPlayType("audio/mp4") ? ".m4a" : ".mp3",
  );
  const audio = useRef<HTMLAudioElement>(null),
    input = useRef<HTMLInputElement>(null),
    local = useRef<
      Record<string, { title: string; url: string; data: Analysis }>
    >({});
  const raw = data?.profiles[v] || [],
    duration = data?.duration || 1,
    key = song.key + ":" + v + ":";
  const list = useMemo(
    () =>
      raw.map((s, i) => {
        const id = corrections[key + i];
        if (!id) return s;
        const root = id.match(/^[A-G]#?/)?.[0];
        return {
          ...s,
          id,
          bass: id.split("/")[1],
          root,
          quality: root
            ? id.split("/")[0].slice(root.length) || "maj"
            : undefined,
          status: "corrigÃ©",
          structural: v === "expert" || v === "expert92" ? s.structural : id,
        };
      }),
    [raw, corrections, key, v],
  );
  const changesFromV9 = useMemo(() => {
    const old = data?.profiles.v9;
    if (!old || (v !== "v92" && v !== "expert92")) return null;
    let i=0, j=0, seconds=0;
    const examples: {time:number; before:string; after:string}[]=[];
    while(i<old.length && j<raw.length) {
      const a=old[i], b=raw[j], start=Math.max(a.start,b.start), end=Math.min(a.end,b.end);
      if(end>start && a.id!==b.id) {
        seconds+=end-start;
        if(examples.length<5) examples.push({time:start,before:a.id,after:b.id});
      }
      if(a.end<=b.end) i++; else j++;
    }
    return {seconds,examples};
  }, [data,v,raw]);
  const index = list.findIndex((s) => time >= s.start && time < s.end),
    size = v === "expert" || v === "expert92" ? 12 : 32,
    pages = Math.ceil(list.length / size);
  function seek(t: number) {
    if (!audio.current) return;
    at(t);
    audio.current.currentTime = t;
    const n = list.findIndex((s) => t >= s.start && t < s.end);
    if (n >= 0) openPage(Math.floor(n / size));
  }
  function toggle() {
    const a = audio.current!;
    if (a.paused)
      a.play().catch(() => notify("Lecture impossible dans ce navigateur."));
    else a.pause();
  }
  function switchSong(t: typeof song) {
    if (t.key !== song.key) {
      audio.current?.pause();
      setData(undefined);
      setSong(t);
      at(0);
      version("v92");
      openPage(0);
      edit(false);
    }
    show("");
  }
  useEffect(() => {
    let valid = true;
    const cached = local.current[song.key];
    if (cached) setData(cached.data);
    else
        fetch("/data-v92/" + song.key + ".json")
        .then((r) => r.json())
        .then((x) => valid && setData(x))
        .catch(() => notify("Analyse introuvable"));
    return () => {
      valid = false;
    };
  }, [song]);
  useEffect(() => {
    if (audio.current) {
      audio.current.volume = volume;
      audio.current.playbackRate = speed;
    }
  }, [volume, speed, song, data]);
  useEffect(() => {
    if (index >= 0 && follow && playing) openPage(Math.floor(index / size));
  }, [index, follow, playing, size]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") show("");
      if (e.code === "Space" && e.target === document.body && !popup) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [popup]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => notify(""), 4200);
      return () => clearTimeout(t);
    }
  }, [message]);
  async function load(file: File) {
    setProgress(0);
    audio.current?.pause();
    let worker: Worker | undefined;
    try {
      const context = new AudioContext({ sampleRate: 48000 });
      const b = await context.decodeAudioData(await file.arrayBuffer());
      await context.close();
      if (b.duration > 900 || b.duration < 0.5)
        throw Error("DurÃ©e acceptÃ©e : de 0,5 Ã  900 secondes.");
      const pcm = new Float32Array(b.length);
      for (let c = 0; c < b.numberOfChannels; c++) {
        const a = b.getChannelData(c);
        for (let i = 0; i < b.length; i++) pcm[i] += a[i] / b.numberOfChannels;
      }
        worker = new Worker("/v92-worker.mjs", { type: "module" });
      const w = worker;
      const result = await new Promise<Analysis>((ok, fail) => {
        w.onerror = () => fail(Error("Erreur du moteur local"));
        w.onmessage = ({ data: m }) =>
          m.error
            ? fail(Error(m.error))
            : m.result
              ? ok(m.result)
              : setProgress(m.progress);
        w.postMessage(pcm, [pcm.buffer]);
      });
      const key = file.name + file.size + "-" + file.lastModified,
        title = file.name.replace(/\.[^.]+$/, "");
      local.current[key] = {
        data: result,
        title,
        url: URL.createObjectURL(file),
      };
      switchSong({ key, title });
      setTab(0);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Format non pris en charge");
    } finally {
      worker?.terminate();
      setProgress(-1);
    }
  }
  async function exportFile(ext: string) {
    show("");
    const name = song.title + "-" + v + "." + ext;
    const { TEMPLATES, NOTES } = await dsp();
    if (ext === "mid")
      return download(name, encodeMidi(list, TEMPLATES, data!.rhythm.bpm));
    const segments = list.map((s) => {
      const t = TEMPLATES.find((x: Seg) => x.id === s.id.split("/")[0]);
      return {
        ...s,
        root: t ? NOTES[t.root] : "",
        quality: t ? t.suffix || "maj" : "",
        bass: s.bass || s.id.split("/")[1] || "",
        structural: s.structural || s.id,
      };
    });
    if (ext === "json")
      download(
        name,
        JSON.stringify({ ...data, profile: v, segments }, null, 2),
      );
    else
      download(
        name,
        "start;end;duration;id;root;quality;bass;structural;status\n" +
          segments
            .map((s) =>
              [
                s.start,
                s.end,
                s.duration,
                s.id,
                s.root,
                s.quality,
                s.bass,
                s.structural,
                s.status,
              ].join(";"),
            )
            .join("\n"),
      );
  }
  async function save(reset = false) {
    const [base, bass, ...rest] = value.split("/"),
      { TEMPLATES, NOTES } = await dsp();
    if (
      !reset &&
      value !== "N" &&
      (!TEMPLATES.some((t: Seg) => t.id === base) ||
        rest.length ||
        (bass !== undefined && !NOTES.includes(bass)))
    )
      return notify("Accord inconnu. Exemples : B, G#m, F#7, E/B, N.");
    const copy = { ...corrections };
    if (reset || value === raw[selected].id) delete copy[key + selected];
    else copy[key + selected] = value;
    localStorage.astraEdits = JSON.stringify(copy);
    change(copy);
    show("");
  }
  const choose = (idx: number) => {
    if (editing) {
      select(idx);
      write(list[idx].id);
      show("edit");
    } else seek(list[idx].start);
  };
  const setMode = (id: string) => {
    version(id);
    edit(false);
    openPage(0);
    show("");
  };
  const menu = (name: string) => show(popup === name ? "" : name);
  const wave = useMemo(
    () =>
      data?.wave.map((n, i) => (
        <rect
          x={i * 4}
          y={50 - Math.max(1, n * 50)}
          width="2.55"
          height={Math.max(2, n * 100)}
          rx="1.25"
          key={i}
        />
      )),
    [data],
  );
  const active = tab === 0;
  return (
    <>
      <header>
        <div className="shell top">
          <button className="brand" onClick={() => setTab(0)}>
            <AudioLines size={37} strokeWidth={2.6} />
            <span>
              ISAQUITO<small>SMART CHORDS</small>
            </span>
          </button>
          <nav>
            {["Studio", "Comparaison", "Rapport"].map((t, i) => {
              const Icon = [AudioLines, ChartNoAxesCombined, FileText][i];
              return (
                <button
                  key={t}
                  className={tab === i ? "on" : ""}
                  onClick={() => {
                    setTab(i);
                    show("");
                  }}
                >
                  <Icon />
                  {t}
                </button>
              );
            })}
          </nav>
          <div className="right">
            <span className="status">
              <i /> CPU local
            </span>
            <button title="ParamÃ¨tres" onClick={() => show("settings")}>
              <Settings2 size={21} />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        <section className="bar">
          <div className="flex items-center gap-3">
            <h1>
              {
                ["Studio dâ€™analyse", "Comparaison", "Rapport de validation"][
                  tab
                ]
              }
            </h1>
            <button className="badge" onClick={() => show("settings")}>
              {versions[v]}
            </button>
          </div>
          <div className="flex gap-3 actions">
            <input
              hidden
              ref={input}
              type="file"
              accept="audio/*,.m4a"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) load(f);
                e.target.value = "";
              }}
            />
            <button
              className="btn primary"
              onClick={() => input.current?.click()}
            >
              <Upload />
              Importer<span> un audio</span>
            </button>
            <div className="relative">
              <button
                className="btn"
                disabled={!data}
                onClick={() => menu("export")}
              >
                <Download />
                Exporter
                <ChevronDown size={15} />
              </button>
              {popup === "export" && (
                <div className="drop end">
                  {["JSON", "CSV", "MIDI"].map((s, i) => (
                    <button
                      key={s}
                      onClick={() => exportFile(["json", "csv", "mid"][i])}
                    >
                      <FileAudio />
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
        <audio
          ref={audio}
          src={local.current[song.key]?.url || "/audio/" + song.key + audioExt}
          loop={loop}
          onTimeUpdate={(e) => at(e.currentTarget.currentTime)}
          onPlay={() => play(true)}
          onPause={() => play(false)}
          onEnded={() => seek(0)}
        />
        {data && tab !== 2 && (
          <section className="player">
            <div className="land">
              <div className="relative w-fit max-w-full">
                <button className="track" onClick={() => menu("song")}>
                  <span>{song.title}</span>
                  <ChevronDown size={22} />
                </button>
                {popup === "song" && (
                  <div className="drop songs">
                    {[
                      ...songs,
                      ...Object.entries(local.current).map(([key, x]) => ({
                        key,
                        title: x.title,
                      })),
                    ].map((t) => (
                      <button key={t.key} onClick={() => switchSong(t)}>
                        <Music2 />
                        {t.title}
                        {song.key === t.key && <Check />}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        show("");
                        input.current?.click();
                      }}
                    >
                      <FolderOpen />
                      Ouvrir un fichier
                    </button>
                  </div>
                )}
              </div>
              <div className="meta">
                <span>
                  <Music2 />
                  {data.key
                    ?.replace(" maj", " majeur")
                    .replace(" min", " mineur") || "â€”"}
                </span>
                <b />
                <span>
                  <Timer />
                  {Math.round(data.rhythm.bpm) || "â€”"} BPM
                </span>
                <b />
                <span>
                  <Clock3 />
                  {clock(duration)}
                </span>
              </div>
              <div className="wave">
                <svg viewBox="0 0 1680 100" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="ocean">
                      <stop stopColor="#57f6d5" />
                      <stop offset=".48" stopColor="#53d8e4" />
                      <stop offset="1" stopColor="#ac97ff" />
                    </linearGradient>
                  </defs>
                  <g fill="url(#ocean)">{wave}</g>
                </svg>
                <div
                  className="played"
                  style={{ width: (time / duration) * 100 + "%" }}
                />
                <input
                  aria-label="Position de lecture"
                  type="range"
                  min={0}
                  max={duration}
                  step="0.01"
                  value={time}
                  onChange={(e) => seek(+e.target.value)}
                />
              </div>
              <div className="ticks">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i}>
                    {clock(i === 6 ? duration : Math.floor(duration / 6) * i)}
                  </span>
                ))}
              </div>
            </div>
            <div className="transport">
              <div className="timer">
                <strong>{clock(time)}</strong>
                <em>/</em>
                {clock(duration)}
              </div>
              <div className="controls">
                <button
                  title="Accord prÃ©cÃ©dent"
                  onClick={() => seek(list[Math.max(0, index - 1)]?.start || 0)}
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
                  title="Accord suivant"
                  onClick={() => seek(list[index + 1]?.start || 0)}
                >
                  <SkipForward fill="currentColor" />
                </button>
              </div>
              <div className="sound">
                <button
                  title="Lecture en boucle"
                  className={loop ? "accent" : ""}
                  onClick={() => repeat(!loop)}
                >
                  <Repeat />
                </button>
                <select
                  title="Vitesse"
                  value={speed}
                  onChange={(e) => rate(+e.target.value)}
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((x) => (
                    <option key={x} value={x}>
                      {x}Ã—
                    </option>
                  ))}
                </select>
                <button title="Volume" onClick={() => vol(volume ? 0 : 0.8)}>
                  {volume ? <Volume2 /> : <VolumeX />}
                </button>
                <input
                  aria-label="Volume"
                  type="range"
                  min={0}
                  max="1"
                  step=".01"
                  value={volume}
                  style={{
                    background: `linear-gradient(to right,var(--accent) ${volume * 100}%, #364154 0)`,
                  }}
                  onChange={(e) => vol(+e.target.value)}
                />
              </div>
            </div>
          </section>
        )}
        {active && data && (
          <>
            <section className="gridbar">
              <div className="flex items-center gap-3">
                <h2>Grille dâ€™accords</h2>
                <span className="count">{list.length}</span>
              </div>
              <div className="tools">
                <div className="switch">
                  <button
                      className={v !== "expert" && v !== "expert92" ? "chosen" : ""}
                      onClick={() => setMode("v92")}
                  >
                    <Grid2X2 />
                    SimplifiÃ©
                  </button>
                  <button
                      className={v === "expert" || v === "expert92" ? "chosen" : ""}
                      onClick={() => setMode("expert92")}
                  >
                    <ListMusic />
                    Expert
                  </button>
                </div>
                <button
                  className={"btn edit " + (editing ? "chosen" : "")}
                  onClick={() => edit(!editing)}
                >
                  {editing ? <Check /> : <Pencil />}
                  {editing ? "Terminer" : "Corriger"}
                </button>
              </div>
            </section>
            {changesFromV9 && (
              <details className="hint">
                <summary>
                  Différences avec V9 · {changesFromV9.seconds.toFixed(2)} s
                  {changesFromV9.examples[0] && ` · ${changesFromV9.examples[0].before} → ${changesFromV9.examples[0].after}`}
                </summary>
                <p>Les différences de symboles ne prouvent pas à elles seules une meilleure détection.</p>
                {changesFromV9.examples.map((e,i)=><button className="btn" key={i} onClick={()=>seek(e.time)}>
                  {clock(e.time)} · {e.before} → {e.after}
                </button>)}
              </details>
            )}
            {editing && (
              <p className="hint">
                SÃ©lectionnez un accord pour le corriger. Les corrections de
                cette vue restent sur cet appareil.
              </p>
            )}
            <div className={v === "expert" || v === "expert92" ? "details" : "chords"}>
              {list.slice(page * size, (page + 1) * size).map((s, i) => {
                const n = page * size + i;
                return (
                  <button
                    style={{ "--note": tint(s.id) } as CSSProperties}
                    key={n}
                    className={
                      "chord " +
                      (n === index ? "current " : "") +
                      (editing ? "editing" : "")
                    }
                    onClick={() => choose(n)}
                    title={`${s.start.toFixed(3)} â€“ ${s.end.toFixed(3)} s Â· ${s.duration.toFixed(3)} s`}
                  >
                    <time>
                      {clock(s.start)}
                      {v === "expert" || v === "expert92"
                        ? "." + (s.start % 1).toFixed(3).slice(2)
                        : ""}
                    </time>
                    <strong>{s.id}</strong>
                      {v === "expert" || v === "expert92" ? (
                      <>
                        <span>{s.duration.toFixed(3)} s</span>
                        <span>Structure : {s.structural}</span>
                        <span>Basse : {s.bass || "â€”"}</span>
                        <span>{s.status}</span>
                        <span>{s.alternatives?.join(", ") || "â€”"}</span>
                      </>
                    ) : editing || corrections[key + n] ? (
                      <Pencil />
                    ) : n === index ? (
                      <AudioLines />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="pager">
              <button disabled={!page} onClick={() => openPage(page - 1)}>
                <ChevronsLeft /> PrÃ©cÃ©dent
              </button>
              {page + 1} / {pages}
              <button
                disabled={page >= pages - 1}
                onClick={() => openPage(page + 1)}
              >
                Suivant <ChevronsRight />
              </button>
            </div>
          </>
        )}
        {tab !== 0 && data && (
          <Review
            tab={tab}
            data={data}
            song={song.key}
            time={time}
            seek={seek}
          />
        )}
      </main>
      {["export", "song"].includes(popup) && (
        <div className="dismiss" onClick={() => show("")} />
      )}
      {(["settings", "edit"].includes(popup) || progress >= 0) && (
        <div className="shade" onClick={() => show("")}>
          <section className="modal" onClick={(e) => e.stopPropagation()}>
            {progress < 0 && (
              <button className="close" onClick={() => show("")}>
                <X />
              </button>
            )}
            {progress >= 0 ? (
              <>
                <Activity />
                <h2>Analyse locale Â· {progress}%</h2>
                <progress value={progress} max={100} />
              </>
            ) : popup === "settings" ? (
              <>
                <h2>ParamÃ¨tres du studio</h2>
                <label>
                  Moteur dâ€™analyse
                  <select value={v} onChange={(e) => setMode(e.target.value)}>
                    {Object.keys(versions)
                      .filter((n) => data?.profiles[n])
                      .map((n) => (
                        <option key={n} value={n}>
                          {versions[n]}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={follow}
                    onChange={(e) => auto(e.target.checked)}
                  />{" "}
                  Suivre la lecture dans la grille
                </label>
                <p>
                  <Cpu /> Calcul sur cet appareil Â· ASTRA V9.2 expÃ©rimentale
                </p>
                <a className="btn" href="/studio-v8.html" target="_blank">
                  Ouvrir le studio historique V8 <ArrowUpRight />
                </a>
              </>
            ) : (
              <>
                <h2>Corriger lâ€™accord</h2>
                <p>
                  {list[selected]?.start.toFixed(3)} â€“{" "}
                  {list[selected]?.end.toFixed(3)} s Â· {versions[v]}
                </p>
                <input
                  autoFocus
                  value={value}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") save();
                  }}
                />
                <div className="flex justify-between">
                  <button className="btn" onClick={() => save(true)}>
                    <Undo2 />
                    RÃ©tablir
                  </button>
                  <button className="btn primary" onClick={() => save()}>
                    Enregistrer
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {message && <div className="toast">{message}</div>}
    </>
  );
}

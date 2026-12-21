from pathlib import Path
import json
import shutil

ROOT = Path(__file__).resolve().parent

BACKUP = ROOT / "backup-v0.1.0"

ORIGINAL_FILES = [
    "index.html",
    "dsp.mjs",
    "test.mjs",
    "package.json",
    "project.py",
]

print()
print("ISAQUITO SMART CHORDS")
print("Mise à jour vers la version 0.2.0")
print()

for filename in ORIGINAL_FILES:
    path = ROOT / filename

    if not path.is_file():
        raise SystemExit(
            f"Fichier obligatoire absent : {filename}"
        )

html = (ROOT / "index.html").read_text(
    encoding="utf-8-sig"
)

project = (ROOT / "project.py").read_text(
    encoding="utf-8-sig"
)

package = json.loads(
    (ROOT / "package.json").read_text(
        encoding="utf-8-sig"
    )
)

if 'id="fileAudioPanel"' in html:
    raise SystemExit(
        "La mise à jour v0.2 est déjà installée."
    )

required_markers = [
    "</head>",
    '<p id="error" role="alert"></p>',
    'async function stopAudio() {',
    'function updateControls() {',
    'createChroma();',
    'function setMode(mode) {',
    'function render(result, stable) {',
    'function configureEngine(sampleRate) {',
    'function renderHistory() {',
    'window.addEventListener("pagehide", () => {',
]

for marker in required_markers:
    if marker not in html:
        raise SystemExit(
            "Version de index.html incompatible. "
            f"Élément absent : {marker}"
        )

if '    "project.py",' not in project:
    raise SystemExit(
        "Version de project.py incompatible."
    )

BACKUP.mkdir(exist_ok=True)

for filename in ORIGINAL_FILES:
    destination = BACKUP / filename

    if not destination.exists():
        shutil.copy2(
            ROOT / filename,
            destination
        )

print("[OK] Sauvegarde des fichiers originaux")


FILE_ANALYSIS = r'''
import {
  ChordEngine,
  ChordStabilizer
} from "./dsp.mjs";

export function formatTime(seconds, decimals = false) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    seconds = 0;
  }

  const total = Math.floor(seconds);

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const pad = value => String(value).padStart(2, "0");

  const base = hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(secs)}`
    : `${pad(minutes)}:${pad(secs)}`;

  if (!decimals) {
    return base;
  }

  const fraction = Math.floor(
    (seconds - total) * 100
  );

  return base + "." + pad(fraction);
}

export function findSegmentIndex(segments, time) {
  if (
    !Array.isArray(segments) ||
    segments.length === 0 ||
    !Number.isFinite(time) ||
    time < 0
  ) {
    return -1;
  }

  let low = 0;
  let high = segments.length - 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const segment = segments[middle];

    if (time < segment.start) {
      high = middle - 1;
    } else if (time >= segment.end) {
      low = middle + 1;
    } else {
      return middle;
    }
  }

  return -1;
}

export function compactObservation(result, stable) {
  return {
    chord: stable,
    state: result.state,
    score: result.score,
    margin: result.margin,
    active: Array.from(result.active),
    chroma: Array.from(result.chroma),
    db: result.db,
    rms: result.rms,
    alternatives: result.alternatives.slice(0, 4)
  };
}

export function analyzeTrack(
  samples,
  sampleRate,
  options = {},
  onProgress = () => {}
) {
  if (!(samples instanceof Float32Array)) {
    throw new TypeError(
      "Le signal doit être un Float32Array."
    );
  }

  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new RangeError(
      "Fréquence d'échantillonnage invalide."
    );
  }

  if (samples.length === 0) {
    return [];
  }

  const fftSize = options.fftSize ?? 8192;
  const hopSize = options.hopSize ?? 2048;

  const stability = options.stability ?? 3;
  const release = options.release ?? 4;

  if (
    !Number.isInteger(hopSize) ||
    hopSize <= 0 ||
    hopSize > fftSize
  ) {
    throw new RangeError(
      "Avancement de fenêtre invalide."
    );
  }

  const engine = new ChordEngine({
    sampleRate,
    fftSize,
    tuning: options.tuning ?? 440,
    silenceDb: options.silenceDb ?? -55
  });

  const stabilizer = new ChordStabilizer(
    stability,
    release
  );

  const duration = samples.length / sampleRate;

  const frame = new Float32Array(fftSize);

  const half = Math.floor(fftSize / 2);

  const totalFrames = Math.ceil(
    samples.length / hopSize
  );

  const segments = [];

  let current = null;
  let previousProgress = -1;

  onProgress(0);

  for (
    let frameIndex = 0;
    frameIndex < totalFrames;
    frameIndex++
  ) {
    const center = frameIndex * hopSize;

    const begin = center - half;

    const sourceStart = Math.max(0, begin);

    const sourceEnd = Math.min(
      samples.length,
      begin + fftSize
    );

    frame.fill(0);

    if (sourceEnd > sourceStart) {
      frame.set(
        samples.subarray(sourceStart, sourceEnd),
        sourceStart - begin
      );
    }

    const result = engine.analyze(frame);

    const stable = stabilizer.update(result);

    const id = stable?.id ?? "N";

    const time = center / sampleRate;

    if (!current || current.id !== id) {
      const confirmationFrames = stable
        ? stability
        : release;

      const correctedTime = Math.max(
        0,
        time -
        (confirmationFrames - 1) *
        hopSize / sampleRate
      );

      let boundary = current
        ? Math.max(current.start, correctedTime)
        : 0;

      boundary = Math.min(boundary, duration);

      if (current) {
        current.end = boundary;
        current.duration = current.end - current.start;

        if (current.duration <= 0) {
          segments.pop();
        }
      }

      current = {
        id,
        start: boundary,
        end: duration,
        duration: duration - boundary,
        chord: stable,
        ambiguous: result.state === "ambiguous",
        observation: compactObservation(result, stable),
        frameCount: 1,
        scoreSum: stable ? result.score : 0,
        meanScore: stable ? result.score : 0
      };

      segments.push(current);
    } else {
      if (
        stable &&
        result.chord?.id === stable.id
      ) {
        current.frameCount++;

        current.scoreSum += result.score;

        current.meanScore =
          current.scoreSum / current.frameCount;

        if (
          result.score >
          current.observation.score
        ) {
          current.observation = compactObservation(
            result,
            stable
          );
        }

        if (result.state === "ambiguous") {
          current.ambiguous = true;
        }
      } else if (!stable) {
        current.frameCount++;
      }
    }

    const progress = Math.floor(
      100 * (frameIndex + 1) / totalFrames
    );

    if (progress !== previousProgress) {
      previousProgress = progress;
      onProgress(progress);
    }
  }

  if (segments.length > 0) {
    const last = segments[segments.length - 1];

    last.end = duration;
    last.duration = last.end - last.start;
  }

  for (const segment of segments) {
    delete segment.scoreSum;
  }

  return segments.filter(
    segment => segment.duration > 0
  );
}

export function exportCSV(segments) {
  const rows = [
    "start_seconds,end_seconds,duration_seconds,chord,similarity,ambiguous"
  ];

  for (const segment of segments) {
    rows.push([
      segment.start.toFixed(4),
      segment.end.toFixed(4),
      segment.duration.toFixed(4),
      segment.id,
      segment.meanScore.toFixed(5),
      segment.ambiguous ? "true" : "false"
    ].join(","));
  }

  return rows.join("\r\n");
}
'''


FILE_WORKER = r'''
import { analyzeTrack } from "./file-analysis.mjs";

self.addEventListener("message", event => {
  const {
    samples,
    sampleRate,
    options
  } = event.data;

  try {
    const started = performance.now();

    const segments = analyzeTrack(
      samples,
      sampleRate,
      options,
      progress => {
        self.postMessage({
          type: "progress",
          progress
        });
      }
    );

    const elapsedMs = performance.now() - started;

    self.postMessage({
      type: "complete",
      segments,
      elapsedMs
    });
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error?.message ?? String(error)
    });
  }
});
'''


FILE_STYLE = r'''
.file-upload-zone {
  border: 2px dashed #34516f;
  border-radius: 16px;
  padding: 25px 16px;
  background: #0a1423;
  text-align: center;
  margin: 14px 0;
}

.file-upload-zone.dragging {
  border-color: #38e6b8;
  background: #10372f;
}

.file-upload-zone p {
  margin: 8px 0;
}

.file-upload-zone .upload-icon {
  font-size: 35px;
  color: #38e6b8;
}

.file-progress {
  width: 100%;
  height: 12px;
  border: 0;
  border-radius: 10px;
  overflow: hidden;
  accent-color: #38e6b8;
  margin: 12px 0;
}

.file-player {
  width: 100%;
  margin: 15px 0;
}

.file-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px;
  margin: 12px 0;
}

.file-chord-strip {
  display: grid;
  grid-template-columns: 1fr 1.5fr 1fr;
  gap: 10px;
  margin: 20px 0;
}

.file-chord-box {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  min-width: 0;
  min-height: 105px;
  padding: 10px;
  border-radius: 14px;
  background: #152236;
  border: 1px solid #23344d;
}

.file-chord-box.current {
  background: #10372f;
  border-color: #38e6b8;
}

.file-chord-caption {
  font-size: 11px;
  text-transform: uppercase;
  color: #94a9c5;
  text-align: center;
  margin-bottom: 8px;
}

.file-chord-name {
  font-size: clamp(21px, 4vw, 37px);
  font-weight: 800;
  overflow-wrap: anywhere;
  text-align: center;
}

.file-chord-box.current .file-chord-name {
  color: #38e6b8;
}

.file-timeline {
  display: flex;
  overflow-x: auto;
  gap: 5px;
  padding: 10px 0;
  min-height: 90px;
  scrollbar-color: #34516f #0a1423;
}

.file-segment {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 5px;
  min-width: 82px;
  min-height: 76px;
  padding: 7px;
  background: #152236;
  border: 1px solid #294362;
  color: #edf4ff;
}

.file-segment.selected {
  background: #145045;
  border-color: #38e6b8;
  color: #38e6b8;
}

.file-segment.unknown {
  opacity: 0.7;
}

.file-segment-name {
  font-size: 19px;
  font-weight: 750;
}

.file-segment-time {
  color: #94a9c5;
  font-size: 11px;
}

.file-status {
  color: #74a8ff;
  font-size: 14px;
  overflow-wrap: anywhere;
}

.file-name {
  color: #38e6b8;
  font-size: 15px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.file-loop-active {
  background: #145045;
  border-color: #38e6b8;
  color: #38e6b8;
}

.file-error {
  color: #ff8585;
  white-space: pre-wrap;
}

.file-error:empty {
  display: none;
}

.file-hidden {
  display: none !important;
}

.file-time {
  color: #74a8ff;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 600px) {
  .file-chord-strip {
    gap: 6px;
  }

  .file-chord-box {
    min-height: 90px;
    padding: 7px;
  }

  .file-chord-caption {
    font-size: 9px;
  }

  .file-actions button {
    flex-grow: 1;
  }

  .file-upload-zone {
    padding: 18px 10px;
  }
}
'''


FILE_PANEL = r'''
    <section id="fileAudioPanel" class="panel section">
      <div class="toolbar">
        <h2>Importer et analyser une musique</h2>
        <span class="badge">Analyse locale</span>
      </div>

      <div class="file-upload-zone" id="fileDropZone">
        <div class="upload-icon" aria-hidden="true">♫</div>

        <p>Glisse ton fichier audio dans cette zone.</p>

        <p class="hint">ou sélectionne-le depuis ton appareil</p>

        <button id="chooseAudioFile" class="primary">
          Choisir un fichier audio
        </button>

        <input
          id="audioFileInput"
          type="file"
          accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.webm"
          hidden
        >

        <p class="hint">
          MP3 · WAV · FLAC · M4A · AAC · OGG · OPUS
          selon les formats pris en charge par ton navigateur.
        </p>

        <p class="hint">
          Aucun fichier audio n'est envoyé à un serveur distant.
        </p>
      </div>

      <div id="selectedAudioName" class="file-name">
        Aucun fichier sélectionné
      </div>

      <progress
        id="fileAnalysisProgress"
        class="file-progress"
        max="100"
        value="0"
      ></progress>

      <div class="toolbar">
        <span class="file-status" id="fileStatus">
          En attente d'une musique.
        </span>

        <button id="cancelFileAnalysis" disabled>
          Fermer le fichier
        </button>
      </div>

      <p id="fileError" class="file-error" role="alert"></p>

      <div id="filePlaybackArea" class="file-hidden">
        <audio
          id="musicPlayer"
          class="file-player"
          controls
          preload="metadata"
          playsinline
        ></audio>

        <div class="toolbar">
          <span id="fileCurrentTime" class="file-time">
            00:00 / 00:00
          </span>

          <span id="fileAnalysisStats" class="hint"></span>
        </div>

        <div class="file-actions">
          <button id="fileRewind">− 5 s</button>

          <button id="filePlayPause" class="primary">
            Lecture
          </button>

          <button id="fileForward">+ 5 s</button>

          <select
            id="filePlaybackRate"
            aria-label="Vitesse de lecture"
          >
            <option value="0.5">0.50x</option>
            <option value="0.65">0.65x</option>
            <option value="0.75">0.75x</option>
            <option value="0.85">0.85x</option>
            <option value="1" selected>1.00x</option>
            <option value="1.15">1.15x</option>
            <option value="1.25">1.25x</option>
            <option value="1.5">1.50x</option>
            <option value="2">2.00x</option>
          </select>

          <button id="reanalyzeFile">
            Réanalyser
          </button>
        </div>

        <div class="file-chord-strip">
          <div class="file-chord-box">
            <span class="file-chord-caption">
              Précédent
            </span>

            <strong
              id="filePreviousChord"
              class="file-chord-name"
            >—</strong>
          </div>

          <div class="file-chord-box current">
            <span class="file-chord-caption">
              Accord actuel
            </span>

            <strong
              id="fileCurrentChord"
              class="file-chord-name"
              aria-live="polite"
            >—</strong>
          </div>

          <div class="file-chord-box">
            <span class="file-chord-caption">
              Suivant
            </span>

            <strong
              id="fileNextChord"
              class="file-chord-name"
            >—</strong>
          </div>
        </div>

        <div class="row">
          <span>Position de l'accord</span>
          <strong id="fileChordPosition">—</strong>
        </div>

        <div class="row">
          <span>Durée du segment</span>
          <strong id="fileChordDuration">—</strong>
        </div>

        <div class="row">
          <span>Similarité moyenne</span>
          <strong id="fileChordScore">—</strong>
        </div>

        <div class="divider"></div>

        <h2>Chronologie harmonique interactive</h2>

        <div id="fileTimeline" class="file-timeline"></div>

        <p class="hint">
          Clique sur un accord pour rejoindre son début.
          N indique un silence ou une zone non reconnue.
          Le symbole ? indique une ambiguïté harmonique.
          La largeur des blocs est indicative.
        </p>

        <div class="divider"></div>

        <h2>Répétition d'un passage</h2>

        <div class="file-actions">
          <button id="setLoopA">Définir A</button>
          <button id="setLoopB">Définir B</button>
          <button id="toggleLoop">Boucle A-B</button>
          <button id="clearLoop">Effacer boucle</button>
        </div>

        <p class="hint" id="loopStatus">
          A : — · B : — · Boucle désactivée
        </p>

        <div class="divider"></div>

        <h2>Exporter les accords détectés</h2>

        <div class="file-actions">
          <button id="exportChordCSV">
            Exporter CSV
          </button>

          <button id="exportChordJSON">
            Exporter JSON
          </button>
        </div>
      </div>
    </section>
'''


FILE_PLAYER = r'''
import {
  chordName
} from "./dsp.mjs";

import {
  formatTime,
  findSegmentIndex,
  exportCSV
} from "./file-analysis.mjs";

export function installFilePlayer(host) {
  const $ = id => document.getElementById(id);

  const player = $("musicPlayer");

  const MAX_FILE_BYTES = 120 * 1024 * 1024;

  const MAX_DURATION_SECONDS = 12 * 60;

  let selectedFile = null;
  let objectURL = null;
  let worker = null;
  let decodeContext = null;

  let segments = [];

  let activeIndex = -1;
  let animation = null;

  let generation = 0;
  let analysisActive = false;
  let available = false;

  let loopA = null;
  let loopB = null;
  let looping = false;

  let decodedDuration = 0;
  let metadataWait = null;

  let analysisOptions = null;

  function french() {
    return $("notation").value === "fr";
  }

  function setStatus(text) {
    $("fileStatus").textContent = text;
  }

  function showError(message) {
    $("fileError").textContent = message;
  }

  function segmentName(segment) {
    if (!segment) {
      return "—";
    }

    if (!segment.chord) {
      return "N";
    }

    return chordName(segment.chord, french()) +
      (segment.ambiguous ? " ?" : "");
  }

  function setProgress(value) {
    $("fileAnalysisProgress").value =
      Math.max(0, Math.min(100, value));
  }

  function updateLoopUI() {
    const first = loopA === null
      ? "—"
      : formatTime(loopA, true);

    const second = loopB === null
      ? "—"
      : formatTime(loopB, true);

    $("loopStatus").textContent =
      `A : ${first} · B : ${second} · ` +
      (looping ? "Boucle activée" : "Boucle désactivée");

    $("toggleLoop").classList.toggle(
      "file-loop-active",
      looping
    );
  }

  function resetLoop() {
    loopA = null;
    loopB = null;
    looping = false;

    updateLoopUI();
  }

  function clearWorker() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
  }

  function releaseDecodeContext() {
    if (decodeContext) {
      const context = decodeContext;

      decodeContext = null;

      if (context.state !== "closed") {
        void context.close().catch(() => {});
      }
    }
  }

  function stopAnimation() {
    if (animation !== null) {
      cancelAnimationFrame(animation);
      animation = null;
    }
  }

  function clearFile() {
    generation++;

    analysisActive = false;
    available = false;

    clearWorker();
    releaseDecodeContext();
    stopAnimation();

    if (metadataWait) {
      metadataWait();
      metadataWait = null;
    }

    player.pause();

    player.removeAttribute("src");
    player.load();

    if (objectURL) {
      URL.revokeObjectURL(objectURL);
      objectURL = null;
    }

    selectedFile = null;

    segments = [];
    activeIndex = -1;

    decodedDuration = 0;
    analysisOptions = null;

    resetLoop();

    $("audioFileInput").value = "";

    $("filePlaybackArea").classList.add(
      "file-hidden"
    );

    $("fileTimeline").replaceChildren();

    $("selectedAudioName").textContent =
      "Aucun fichier sélectionné";

    $("cancelFileAnalysis").disabled = true;

    $("filePlayPause").textContent = "Lecture";

    $("fileCurrentChord").textContent = "—";
    $("filePreviousChord").textContent = "—";
    $("fileNextChord").textContent = "—";

    $("fileChordDuration").textContent = "—";
    $("fileChordScore").textContent = "—";
    $("fileChordPosition").textContent = "—";

    $("fileAnalysisStats").textContent = "";

    $("fileCurrentTime").textContent =
      "00:00 / 00:00";

    setProgress(0);
    setStatus("En attente d'une musique.");
    showError("");
  }

  function waitForMetadata() {
    return new Promise((resolve, reject) => {
      let completed = false;

      const timeout = setTimeout(() => {
        finish(
          new Error(
            "Impossible de lire les métadonnées audio."
          )
        );
      }, 20000);

      function clean() {
        clearTimeout(timeout);

        player.removeEventListener(
          "loadedmetadata",
          loaded
        );

        player.removeEventListener(
          "error",
          failed
        );

        metadataWait = null;
      }

      function finish(error = null) {
        if (completed) {
          return;
        }

        completed = true;

        clean();

        if (error) {
          reject(error);
        } else {
          resolve(player.duration);
        }
      }

      function loaded() {
        finish();
      }

      function failed() {
        finish(
          new Error(
            "Format audio non pris en charge par ce navigateur."
          )
        );
      }

      metadataWait = () => finish(
        new Error("Analyse annulée.")
      );

      player.addEventListener(
        "loadedmetadata",
        loaded
      );

      player.addEventListener(
        "error",
        failed
      );

      player.src = objectURL;
      player.load();
    });
  }

  async function convertToMono(buffer, token) {
    const channels = buffer.numberOfChannels;

    const mono = new Float32Array(buffer.length);

    const channelData = [];

    for (let c = 0; c < channels; c++) {
      channelData.push(
        buffer.getChannelData(c)
      );
    }

    const block = 262144;

    for (
      let start = 0;
      start < buffer.length;
      start += block
    ) {
      if (generation !== token) {
        throw new Error("Analyse annulée.");
      }

      const end = Math.min(
        buffer.length,
        start + block
      );

      for (let i = start; i < end; i++) {
        let value = 0;

        for (let c = 0; c < channels; c++) {
          value += channelData[c][i];
        }

        mono[i] = value / channels;
      }

      if (start % (block * 4) === 0) {
        await new Promise(
          resolve => setTimeout(resolve, 0)
        );
      }
    }

    return mono;
  }

  function renderTimeline() {
    const container = $("fileTimeline");

    container.replaceChildren();

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];

      const button = document.createElement("button");

      button.type = "button";

      button.className = "file-segment";

      if (!segment.chord) {
        button.classList.add("unknown");
      }

      button.dataset.index = String(i);

      button.style.width =
        Math.max(
          82,
          Math.min(300, segment.duration * 42)
        ) + "px";

      const label = document.createElement("span");
      const time = document.createElement("span");

      label.className = "file-segment-name";

      time.className = "file-segment-time";

      label.textContent = segmentName(segment);

      time.textContent = formatTime(
        segment.start,
        true
      );

      button.title =
        segmentName(segment) +
        " · " +
        formatTime(segment.start, true) +
        " → " +
        formatTime(segment.end, true);

      button.append(label, time);

      fragment.append(button);
    }

    container.append(fragment);
  }

  function updateActiveSegment(index, force = false) {
    if (!force && index === activeIndex) {
      return;
    }

    const timeline = $("fileTimeline");

    const old = timeline.children[activeIndex];

    if (old) {
      old.classList.remove("selected");
    }

    activeIndex = index;

    const current = segments[index];

    const previous = index > 0
      ? segments[index - 1]
      : null;

    const next = index >= 0
      ? segments[index + 1]
      : null;

    $("filePreviousChord").textContent =
      segmentName(previous);

    $("fileCurrentChord").textContent =
      segmentName(current);

    $("fileNextChord").textContent =
      segmentName(next);

    if (!current) {
      $("fileChordPosition").textContent = "—";
      $("fileChordDuration").textContent = "—";
      $("fileChordScore").textContent = "—";

      host.clearObservation();

      return;
    }

    $("fileChordPosition").textContent =
      formatTime(current.start, true) +
      " → " +
      formatTime(current.end, true);

    $("fileChordDuration").textContent =
      current.duration.toFixed(2) + " s";

    $("fileChordScore").textContent =
      current.chord
        ? current.meanScore.toFixed(3)
        : "—";

    const element = timeline.children[index];

    if (element) {
      element.classList.add("selected");

      const elementRect = element.getBoundingClientRect();

      const containerRect = timeline.getBoundingClientRect();

      if (
        elementRect.left < containerRect.left ||
        elementRect.right > containerRect.right
      ) {
        const difference =
          elementRect.left -
          containerRect.left -
          timeline.clientWidth / 2 +
          elementRect.width / 2;

        timeline.scrollLeft += difference;
      }
    }

    host.showObservation(current);
  }

  function synchronize(force = false) {
    if (!available) {
      return;
    }

    let time = player.currentTime;

    if (
      looping &&
      loopA !== null &&
      loopB !== null &&
      !player.paused &&
      time >= loopB
    ) {
      player.currentTime = loopA;
      time = loopA;
    }

    $("fileCurrentTime").textContent =
      formatTime(time, true) +
      " / " +
      formatTime(player.duration);

    const index = findSegmentIndex(
      segments,
      time
    );

    updateActiveSegment(index, force);
  }

  function animate() {
    synchronize();

    if (
      available &&
      !player.paused &&
      !player.ended
    ) {
      animation = requestAnimationFrame(
        animate
      );
    } else {
      animation = null;
    }
  }

  function beginAnimation() {
    stopAnimation();

    animation = requestAnimationFrame(
      animate
    );
  }

  async function play() {
    if (!available) {
      return;
    }

    try {
      if (
        looping &&
        loopA !== null &&
        loopB !== null &&
        (
          player.currentTime < loopA ||
          player.currentTime >= loopB
        )
      ) {
        player.currentTime = loopA;
      }

      await player.play();
    } catch (error) {
      showError(
        "Lecture impossible : " + error.message
      );
    }
  }

  function seek(time) {
    if (!available || !Number.isFinite(player.duration)) {
      return;
    }

    player.currentTime = Math.min(
      player.duration,
      Math.max(0, time)
    );

    synchronize(true);
  }

  function analysisComplete(data, token) {
    if (token !== generation) {
      return;
    }

    clearWorker();

    analysisActive = false;
    available = true;

    segments = data.segments;

    setProgress(100);

    const recognized = segments.filter(
      segment => segment.chord
    ).length;

    setStatus(
      `Analyse terminée : ${recognized} segments avec accord proposé.`
    );

    const durationDifference = Math.abs(
      decodedDuration - player.duration
    );

    $("fileAnalysisStats").textContent =
      "Calcul DSP : " +
      (data.elapsedMs / 1000).toFixed(2) +
      " s · " +
      segments.length +
      " segments";

    if (durationDifference > 0.25) {
      showError(
        "Les durées du décodage et de la lecture diffèrent de " +
        durationDifference.toFixed(2) +
        " s. Un décalage de synchronisation est possible."
      );
    }

    $("filePlaybackArea").classList.remove(
      "file-hidden"
    );

    player.playbackRate = Number(
      $("filePlaybackRate").value
    );

    if ("preservesPitch" in player) {
      player.preservesPitch = true;
    }

    renderTimeline();

    synchronize(true);
  }

  function analysisFailure(message, token) {
    if (token !== generation) {
      return;
    }

    clearWorker();
    releaseDecodeContext();

    analysisActive = false;
    available = false;

    setStatus("Analyse interrompue.");

    showError(message);
  }

  async function loadFile(file) {
    if (!file) {
      return;
    }

    if (file.size === 0) {
      showError("Le fichier sélectionné est vide.");
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      showError(
        "Fichier trop volumineux pour ce prototype. " +
        "Limite : 120 Mo."
      );

      return;
    }

    if (!host.canStart()) {
      showError(
        "Une autre source audio est en cours d'initialisation."
      );

      return;
    }

    const token = ++generation;

    try {
      await host.stopOtherSources();

      if (token !== generation) {
        return;
      }

      selectedFile = file;

      analysisActive = true;
      available = false;

      host.setFileMode();

      $("cancelFileAnalysis").disabled = false;

      $("selectedAudioName").textContent =
        file.name +
        " · " +
        (file.size / 1048576).toFixed(2) +
        " Mo";

      showError("");

      setProgress(0);
      setStatus("Lecture des métadonnées audio.");

      objectURL = URL.createObjectURL(file);

      const duration = await waitForMetadata();

      if (token !== generation) {
        return;
      }

      if (
        !Number.isFinite(duration) ||
        duration <= 0
      ) {
        throw new Error(
          "La durée de ce fichier n'a pas pu être déterminée."
        );
      }

      if (duration > MAX_DURATION_SECONDS) {
        throw new Error(
          "Cette première version accepte les morceaux " +
          "de 12 minutes maximum afin de limiter la mémoire."
        );
      }

      setStatus(
        "Décodage audio : " + formatTime(duration)
      );

      const ContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!ContextClass) {
        throw new Error(
          "Web Audio API n'est pas disponible."
        );
      }

      decodeContext = new ContextClass();

      const context = decodeContext;

      let compressed = await file.arrayBuffer();

      if (token !== generation) {
        return;
      }

      let buffer = await context.decodeAudioData(
        compressed
      );

      compressed = null;

      if (token !== generation) {
        return;
      }

      decodedDuration = buffer.duration;

      if (decodedDuration > MAX_DURATION_SECONDS + 1) {
        throw new Error(
          "Durée décodée supérieure à la limite autorisée."
        );
      }

      const sampleRate = buffer.sampleRate;

      host.setSampleRate(sampleRate);

      setStatus(
        "Préparation du signal mono."
      );

      const mono = await convertToMono(
        buffer,
        token
      );

      buffer = null;

      if (token !== generation) {
        return;
      }

      releaseDecodeContext();

      analysisOptions = {
        fftSize: 8192,
        hopSize: 2048,
        stability: Number(
          $("stability").value
        ),
        release: 4,
        silenceDb: Number(
          $("silenceThreshold").value
        ),
        tuning: Number(
          $("tuning").value
        )
      };

      worker = new Worker(
        new URL(
          "./file-worker.mjs",
          import.meta.url
        ),
        {
          type: "module",
          name: "isaquito-file-analysis"
        }
      );

      worker.addEventListener(
        "message",
        event => {
          if (token !== generation) {
            return;
          }

          const data = event.data;

          if (data.type === "progress") {
            setProgress(data.progress);

            setStatus(
              "Analyse harmonique : " +
              data.progress +
              " %"
            );
          } else if (data.type === "complete") {
            analysisComplete(data, token);
          } else if (data.type === "error") {
            analysisFailure(
              data.message,
              token
            );
          }
        }
      );

      worker.addEventListener(
        "error",
        event => {
          analysisFailure(
            "Erreur du Web Worker : " +
            (event.message || "Analyse impossible."),
            token
          );
        }
      );

      worker.postMessage(
        {
          samples: mono,
          sampleRate,
          options: analysisOptions
        },
        [mono.buffer]
      );

    } catch (error) {
      analysisFailure(
        error.message,
        token
      );
    }
  }

  async function openFile(file) {
    if (!file) {
      return;
    }

    if (!host.canStart()) {
      showError(
        "Attends la fin de l'initialisation audio."
      );

      return;
    }

    clearFile();

    await loadFile(file);
  }

  function download(content, filename, mimeType) {
    const blob = new Blob(
      [content],
      { type: mimeType }
    );

    const url = URL.createObjectURL(blob);

    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename;

    document.body.append(anchor);

    anchor.click();

    anchor.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10000);
  }

  function exportBaseName() {
    if (!selectedFile) {
      return "isaquito";
    }

    return selectedFile.name.replace(
      /\.[^/.]+$/,
      ""
    );
  }

  $("chooseAudioFile").addEventListener(
    "click",
    () => {
      $("audioFileInput").click();
    }
  );

  $("audioFileInput").addEventListener(
    "change",
    event => {
      const file = event.target.files?.[0];

      if (file) {
        void openFile(file);
      }
    }
  );

  const zone = $("fileDropZone");

  zone.addEventListener("dragover", event => {
    event.preventDefault();

    zone.classList.add("dragging");
  });

  zone.addEventListener("dragleave", () => {
    zone.classList.remove("dragging");
  });

  zone.addEventListener("drop", event => {
    event.preventDefault();

    zone.classList.remove("dragging");

    const file = event.dataTransfer?.files?.[0];

    if (file) {
      void openFile(file);
    }
  });

  $("cancelFileAnalysis").addEventListener(
    "click",
    () => {
      clearFile();
      host.leaveFileMode();
    }
  );

  $("reanalyzeFile").addEventListener(
    "click",
    () => {
      const file = selectedFile;

      if (file) {
        void openFile(file);
      }
    }
  );

  $("filePlayPause").addEventListener(
    "click",
    () => {
      if (player.paused) {
        void play();
      } else {
        player.pause();
      }
    }
  );

  $("fileRewind").addEventListener(
    "click",
    () => {
      seek(player.currentTime - 5);
    }
  );

  $("fileForward").addEventListener(
    "click",
    () => {
      seek(player.currentTime + 5);
    }
  );

  $("filePlaybackRate").addEventListener(
    "change",
    () => {
      player.playbackRate = Number(
        $("filePlaybackRate").value
      );

      if ("preservesPitch" in player) {
        player.preservesPitch = true;
      }
    }
  );

  $("fileTimeline").addEventListener(
    "click",
    event => {
      const button = event.target.closest(
        "[data-index]"
      );

      if (!button) {
        return;
      }

      const index = Number(
        button.dataset.index
      );

      const segment = segments[index];

      if (segment) {
        seek(segment.start);
      }
    }
  );

  $("setLoopA").addEventListener(
    "click",
    () => {
      loopA = player.currentTime;

      if (loopB !== null && loopB <= loopA) {
        loopB = null;
      }

      looping = false;

      updateLoopUI();
    }
  );

  $("setLoopB").addEventListener(
    "click",
    () => {
      if (
        loopA === null ||
        player.currentTime <= loopA + 0.1
      ) {
        showError(
          "Le point B doit être situé après le point A."
        );

        return;
      }

      loopB = player.currentTime;

      showError("");

      updateLoopUI();
    }
  );

  $("toggleLoop").addEventListener(
    "click",
    () => {
      if (
        loopA === null ||
        loopB === null ||
        loopB <= loopA
      ) {
        showError(
          "Définis d'abord les points A et B."
        );

        return;
      }

      showError("");

      looping = !looping;

      if (looping) {
        seek(loopA);
      }

      updateLoopUI();
    }
  );

  $("clearLoop").addEventListener(
    "click",
    () => {
      resetLoop();

      showError("");
    }
  );

  $("exportChordCSV").addEventListener(
    "click",
    () => {
      if (!available) {
        return;
      }

      download(
        exportCSV(segments),
        exportBaseName() + "-accords.csv",
        "text/csv;charset=utf-8"
      );
    }
  );

  $("exportChordJSON").addEventListener(
    "click",
    () => {
      if (!available) {
        return;
      }

      const report = {
        application: "ISAQUITO SMART CHORDS",
        version: "0.2.0",
        filename: selectedFile?.name ?? "",
        duration: decodedDuration,
        generatedAt: new Date().toISOString(),
        settings: analysisOptions,
        segments
      };

      download(
        JSON.stringify(report, null, 2),
        exportBaseName() + "-accords.json",
        "application/json;charset=utf-8"
      );
    }
  );

  player.addEventListener("play", () => {
    $("filePlayPause").textContent = "Pause";

    beginAnimation();
  });

  player.addEventListener("pause", () => {
    $("filePlayPause").textContent = "Lecture";

    stopAnimation();

    synchronize();
  });

  player.addEventListener("timeupdate", () => {
    synchronize();
  });

  player.addEventListener("seeking", () => {
    synchronize(true);
  });

  player.addEventListener("seeked", () => {
    synchronize(true);
  });

  player.addEventListener("ended", () => {
    stopAnimation();

    if (
      looping &&
      loopA !== null &&
      available
    ) {
      seek(loopA);
      void play();
    } else {
      synchronize(true);
    }
  });

  $("notation").addEventListener(
    "change",
    () => {
      if (available) {
        renderTimeline();
        synchronize(true);
      }
    }
  );

  return {
    clear: clearFile,

    isActive() {
      return (
        analysisActive ||
        available ||
        selectedFile !== null
      );
    },

    getSegments() {
      return segments;
    }
  };
}
'''


FILE_TESTS = r'''
import assert from "node:assert/strict";

import {
  synthesize
} from "./dsp.mjs";

import {
  formatTime,
  findSegmentIndex,
  analyzeTrack,
  exportCSV
} from "./file-analysis.mjs";

let passed = 0;
let failed = 0;

function test(name, callback) {
  try {
    callback();

    passed++;

    console.log("[OK]", name);
  } catch (error) {
    failed++;

    console.error("[ÉCHEC]", name);
    console.error(error.message);
  }
}

const mockSegments = [
  {
    id: "C",
    start: 0,
    end: 2,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  },
  {
    id: "G",
    start: 2,
    end: 4,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  },
  {
    id: "Am",
    start: 4,
    end: 6,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  },
  {
    id: "F",
    start: 6,
    end: 8,
    duration: 2,
    meanScore: 0.9,
    ambiguous: false
  }
];

console.log("");
console.log("ISAQUITO SMART CHORDS");
console.log("Tests de l'analyse des fichiers audio");
console.log("");

test("Formatage 65 secondes", () => {
  assert.equal(formatTime(65), "01:05");
});

test("Formatage une heure", () => {
  assert.equal(formatTime(3600), "01:00:00");
});

test("Début du premier accord", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 0),
    0
  );
});

test("Position au milieu du premier accord", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 1.5),
    0
  );
});

test("Transition exacte C vers G", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 2),
    1
  );
});

test("Position dans Am", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 5.2),
    2
  );
});

test("Position dans F", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 7.9),
    3
  );
});

test("Fin de la musique", () => {
  assert.equal(
    findSegmentIndex(mockSegments, 8),
    -1
  );
});

test("Temps négatif", () => {
  assert.equal(
    findSegmentIndex(mockSegments, -1),
    -1
  );
});

test("Chronologie vide", () => {
  assert.equal(
    findSegmentIndex([], 0),
    -1
  );
});

test("Exportation CSV", () => {
  const csv = exportCSV(mockSegments);

  assert.ok(csv.includes("start_seconds"));
  assert.ok(csv.includes("Am"));

  assert.equal(csv.split("\r\n").length, 5);
});

test("Fichier vide", () => {
  const result = analyzeTrack(
    new Float32Array(0),
    48000
  );

  assert.deepEqual(result, []);
});

test("Fichier silencieux", () => {
  const result = analyzeTrack(
    new Float32Array(48000),
    48000
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].id, "N");
  assert.equal(result[0].start, 0);
  assert.equal(result[0].end, 1);
});

const sampleRate = 48000;

const progression = [
  { id: "C", notes: [60, 64, 67] },
  { id: "G", notes: [55, 59, 62] },
  { id: "Am", notes: [57, 60, 64] },
  { id: "F", notes: [53, 57, 60] }
];

const segmentSamples = 2 * sampleRate;

const fullSignal = new Float32Array(
  progression.length * segmentSamples
);

for (let i = 0; i < progression.length; i++) {
  const audio = synthesize(
    progression[i].notes,
    {
      sampleRate,
      length: segmentSamples,
      seed: 100 + i
    }
  );

  fullSignal.set(
    audio,
    i * segmentSamples
  );
}

const progressValues = [];

let detected = [];

test("Analyse de la progression synthétique", () => {
  detected = analyzeTrack(
    fullSignal,
    sampleRate,
    {
      fftSize: 8192,
      hopSize: 2048,
      stability: 3
    },
    progress => {
      progressValues.push(progress);
    }
  );

  assert.ok(detected.length >= 4);
});

test("Progression d'analyse jusqu'à 100 %", () => {
  assert.equal(progressValues.at(-1), 100);

  for (let i = 1; i < progressValues.length; i++) {
    assert.ok(
      progressValues[i] >= progressValues[i - 1]
    );
  }
});

test("Chronologie continue", () => {
  assert.ok(detected.length > 0);

  assert.equal(detected[0].start, 0);

  for (let i = 1; i < detected.length; i++) {
    assert.ok(
      Math.abs(
        detected[i - 1].end -
        detected[i].start
      ) < 0.000001
    );
  }

  assert.equal(detected.at(-1).end, 8);
});

for (let i = 0; i < progression.length; i++) {
  const reference = progression[i];

  test(
    "Synchronisation audio : " + reference.id,
    () => {
      const position = i * 2 + 1;

      const index = findSegmentIndex(
        detected,
        position
      );

      assert.ok(index >= 0);

      assert.equal(
        detected[index].id,
        reference.id
      );
    }
  );
}

console.log("");
console.log("Chronologie calculée :");

console.table(
  detected.map(segment => ({
    accord: segment.id,
    debut: segment.start.toFixed(3),
    fin: segment.end.toFixed(3),
    duree: segment.duration.toFixed(3),
    similarite: segment.meanScore.toFixed(3)
  }))
);

console.log("");
console.log("Tests réussis :", passed);
console.log("Tests échoués :", failed);

if (failed > 0) {
  process.exitCode = 1;
}
'''


HOST_INTEGRATION = r'''
    let fileController = null;

    let stoppingForFile = false;

    const fileModule = await import("./file-player.mjs");

    fileController = fileModule.installFilePlayer({
      canStart() {
        return !busy && !stoppingForFile;
      },

      async stopOtherSources() {
        stoppingForFile = true;
        busy = true;

        updateControls();

        try {
          await stopAudio();
        } finally {
          stoppingForFile = false;
          busy = false;

          updateControls();
        }
      },

      setFileMode() {
        setMode("file");

        $("modeBadge").textContent = "Fichier audio";

        $("source").textContent =
          "Analyse d'un fichier local";

        $("status").textContent =
          "Analyse harmonique du fichier en cours.";
      },

      leaveFileMode() {
        if (currentMode === "file") {
          setMode("idle");

          lastResult = null;
          lastStable = null;
          lastStableId = null;

          resetDisplay();
        }
      },

      setSampleRate(rate) {
        $("sampleRate").textContent =
          rate.toLocaleString("fr-FR") + " Hz";

        $("window").textContent =
          (1000 * 8192 / rate).toFixed(1) + " ms";

        $("source").textContent =
          "Fichier audio local";
      },

      showObservation(segment) {
        if (currentMode !== "file") {
          return;
        }

        const observation = {
          ...segment.observation,
          chord: segment.chord
        };

        lastResult = observation;
        lastStable = segment.chord;

        render(observation, segment.chord);

        $("compute").textContent = "Préanalysé";
        $("analysisRate").textContent = "Hors ligne";

        $("db").textContent =
          "Trame de référence : " +
          observation.db.toFixed(1) +
          " dBFS";

        if (!segment.chord) {
          $("status").textContent =
            "Silence ou passage non reconnu.";
        } else if (segment.ambiguous) {
          $("status").textContent =
            "Accord estimé · Interprétation ambiguë.";
        } else {
          $("status").textContent =
            "Accord estimé depuis le fichier audio.";
        }
      },

      clearObservation() {
        if (currentMode !== "file") {
          return;
        }

        lastResult = null;
        lastStable = null;

        $("chord").textContent = "—";
        $("chordType").textContent = "Fin du segment";
        $("chordNotes").textContent = "—";
        $("chordIntervals").textContent = "Intervalles : —";

        $("score").textContent = "—";
        $("margin").textContent = "—";
        $("observed").textContent = "—";
        $("alternatives").textContent = "—";
        $("db").textContent = "—";

        $("level").style.width = "0%";

        renderChroma(new Float64Array(12));
      }
    });

'''


html = html.replace(
    "</head>",
    '  <link rel="stylesheet" href="./file-player.css">\n</head>',
    1
)

html = html.replace(
    '<p id="error" role="alert"></p>',
    '<p id="error" role="alert"></p>\n' + FILE_PANEL,
    1
)

html = html.replace(
    'async function stopAudio() {',
    '''async function stopAudio() {
      if (
        fileController &&
        !stoppingForFile
      ) {
        fileController.clear();
      }
''',
    1
)

html = html.replace(
    'window.addEventListener("pagehide", () => {',
    '''window.addEventListener("pagehide", () => {
      if (fileController) {
        fileController.clear();
      }
''',
    1
)

html = html.replace(
    '    createChroma();',
    HOST_INTEGRATION + '\n    createChroma();',
    1
)

html = html.replace(
    "v0.1.0",
    "v0.2.0"
)

package["version"] = "0.2.0"

package["scripts"]["test:file"] = (
    "node test-file.mjs"
)

package["scripts"]["test:all"] = (
    "node test.mjs && node test-file.mjs"
)

package["scripts"]["check"] = (
    "node --check dsp.mjs && "
    "node --check test.mjs && "
    "node --check file-analysis.mjs && "
    "node --check file-worker.mjs && "
    "node --check file-player.mjs && "
    "node --check test-file.mjs"
)

project = project.replace(
    '    "project.py",',
    '''    "project.py",
    "file-analysis.mjs",
    "file-worker.mjs",
    "file-player.mjs",
    "file-player.css",
    "test-file.mjs",
    "update_v02.py",''',
    1
)

project = project.replace(
    '''        "dsp.mjs",
        "test.mjs",
    ):''',
    '''        "dsp.mjs",
        "test.mjs",
        "file-analysis.mjs",
        "file-worker.mjs",
        "file-player.mjs",
        "test-file.mjs",
    ):''',
    1
)

project = project.replace(
    "Les cinq fichiers sont identiques aux originaux.",
    "Les fichiers de livraison sont identiques aux originaux."
)

new_files = {
    "file-analysis.mjs": FILE_ANALYSIS,
    "file-worker.mjs": FILE_WORKER,
    "file-player.mjs": FILE_PLAYER,
    "file-player.css": FILE_STYLE,
    "test-file.mjs": FILE_TESTS,
    "index.html": html,
    "project.py": project,
    "package.json": json.dumps(
        package,
        indent=2,
        ensure_ascii=False
    )
}

for filename, content in new_files.items():
    destination = ROOT / filename

    destination.write_text(
        content.strip() + "\n",
        encoding="utf-8"
    )

    print(f"[OK] {filename}")

print()
print("Mise à jour v0.2.0 installée.")
print()
print("Commandes de vérification :")
print()
print("  python project.py check --require-node")
print("  node test.mjs --report")
print("  node test-file.mjs")
print("  python project.py zip")
print("  python project.py serve")
print()
print("Application : http://localhost:8080")
print()
print("Sauvegarde : backup-v0.1.0")
print()
print("Les tests doivent encore être exécutés.")

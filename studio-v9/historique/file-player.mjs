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

/*
 * ISAQUITO SMART CHORDS
 * Moteur DSP expérimental v0.1.0
 *
 * Aucun module externe requis.
 */

export const VERSION = "0.1.0";

export const NOTES = Object.freeze([
  "C", "C#", "D", "D#", "E", "F",
  "F#", "G", "G#", "A", "A#", "B"
]);

export const NOTES_FR = Object.freeze([
  "Do", "Do♯", "Ré", "Ré♯", "Mi", "Fa",
  "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"
]);

export const CHORD_TYPES = [
  ["", "Majeur", [0, 4, 7]],
  ["m", "Mineur", [0, 3, 7]],
  ["dim", "Diminué", [0, 3, 6]],
  ["aug", "Augmenté", [0, 4, 8]],
  ["sus2", "Suspendu 2", [0, 2, 7]],
  ["sus4", "Suspendu 4", [0, 5, 7]],
  ["7", "Septième dominante", [0, 4, 7, 10]],
  ["maj7", "Septième majeure", [0, 4, 7, 11]],
  ["m7", "Mineur septième", [0, 3, 7, 10]],
  ["mMaj7", "Mineur majeur 7", [0, 3, 7, 11]],
  ["dim7", "Diminué septième", [0, 3, 6, 9]],
  ["m7b5", "Demi-diminué", [0, 3, 6, 10]],
  ["6", "Sixte majeure", [0, 4, 7, 9]],
  ["m6", "Sixte mineure", [0, 3, 7, 9]],
  ["add9", "Neuvième ajoutée", [0, 4, 7, 14]],
  ["madd9", "Mineur add9", [0, 3, 7, 14]],
  ["9", "Neuvième dominante", [0, 4, 7, 10, 14]],
  ["maj9", "Neuvième majeure", [0, 4, 7, 11, 14]],
  ["m9", "Mineur neuvième", [0, 3, 7, 10, 14]],
  ["7sus4", "Septième suspendue", [0, 5, 7, 10]]
];

export function mod(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function midiToFrequency(midi, tuning = 440) {
  if (!Number.isFinite(midi) || !Number.isFinite(tuning) || tuning <= 0) {
    throw new RangeError("Paramètre MIDI ou accordage invalide.");
  }

  return tuning * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidi(frequency, tuning = 440) {
  if (
    !Number.isFinite(frequency) ||
    frequency <= 0 ||
    !Number.isFinite(tuning) ||
    tuning <= 0
  ) {
    throw new RangeError("Fréquence ou accordage invalide.");
  }

  return 69 + 12 * Math.log2(frequency / tuning);
}

export function noteName(pitchClass, french = false) {
  const names = french ? NOTES_FR : NOTES;
  return names[mod(Math.round(pitchClass), 12)];
}

export function midiNoteName(midi, french = false) {
  const rounded = Math.round(midi);
  const octave = Math.floor(rounded / 12) - 1;

  return noteName(rounded, french) + octave;
}

export function chordName(chord, french = false) {
  if (!chord) {
    return "—";
  }

  return noteName(chord.root, french) + chord.suffix;
}

export function chordNotes(chord, french = false) {
  if (!chord) {
    return [];
  }

  return chord.notes.map(pc => noteName(pc, french));
}

export function calculateRMS(samples) {
  if (!samples || samples.length === 0) {
    return 0;
  }

  let sum = 0;

  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }

  return Math.sqrt(sum / samples.length);
}

export function amplitudeToDb(amplitude) {
  return 20 * Math.log10(Math.max(amplitude, 1e-12));
}

export function pitchClassSignature(notes) {
  return Array.from(
    new Set(notes.map(note => mod(note, 12)))
  ).sort((a, b) => a - b).join(",");
}

export const TEMPLATES = [];

for (let root = 0; root < 12; root++) {
  for (const [suffix, type, intervals] of CHORD_TYPES) {
    const notes = Array.from(
      new Set(intervals.map(interval => mod(root + interval, 12)))
    );

    const template = {
      id: NOTES[root] + suffix,
      root,
      suffix,
      type,
      intervals: Array.from(intervals),
      notes,
      signature: pitchClassSignature(notes)
    };

    TEMPLATES.push(template);
  }
}

export function getChordTemplate(id) {
  return TEMPLATES.find(template => template.id === id) ?? null;
}

export function equivalentChords(chord) {
  if (!chord) {
    return [];
  }

  const signature = pitchClassSignature(chord.notes);

  return TEMPLATES.filter(
    template => template.signature === signature
  );
}

/*
 * FFT radix-2 itérative.
 * Les tables trigonométriques et la fenêtre de Hann
 * sont préparées une seule fois.
 */
export class FFT {
  constructor(size = 8192) {
    if (
      !Number.isInteger(size) ||
      size < 8 ||
      size > 1048576 ||
      (size & (size - 1)) !== 0
    ) {
      throw new RangeError(
        "La taille FFT doit être une puissance de deux valide."
      );
    }

    this.size = size;

    this.real = new Float64Array(size);
    this.imag = new Float64Array(size);

    this.cosTable = new Float64Array(size / 2);
    this.sinTable = new Float64Array(size / 2);

    this.window = new Float64Array(size);
    this.magnitudes = new Float64Array(size / 2);

    this.bitReverse = new Uint32Array(size);

    const bits = Math.log2(size);

    for (let i = 0; i < size; i++) {
      this.window[i] =
        0.5 - 0.5 * Math.cos(2 * Math.PI * i / size);

      let reversed = 0;
      let value = i;

      for (let j = 0; j < bits; j++) {
        reversed = (reversed << 1) | (value & 1);
        value >>= 1;
      }

      this.bitReverse[i] = reversed;
    }

    for (let i = 0; i < size / 2; i++) {
      const angle = -2 * Math.PI * i / size;

      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }
  }

  transform(samples, bins=this.size/2) {
    if (!samples || samples.length !== this.size) {
      throw new RangeError(
        `La FFT attend ${this.size} échantillons.`
      );
    }

    const n = this.size;
    const real = this.real;
    const imag = this.imag;

    for (let i = 0; i < n; i++) {
      const reversed = this.bitReverse[i];

      real[reversed] = samples[i] * this.window[i];
      imag[reversed] = 0;
    }

    for (let length = 2; length <= n; length *= 2) {
      const half = length / 2;
      const stride = n / length;

      for (let start = 0; start < n; start += length) {
        for (let j = 0; j < half; j++) {
          const index = j * stride;

          const first = start + j;
          const second = first + half;

          const cos = this.cosTable[index];
          const sin = this.sinTable[index];

          const tr =
            real[second] * cos -
            imag[second] * sin;

          const ti =
            real[second] * sin +
            imag[second] * cos;

          const ar = real[first];
          const ai = imag[first];

          real[first] = ar + tr;
          imag[first] = ai + ti;

          real[second] = ar - tr;
          imag[second] = ai - ti;
        }
      }
    }

    const normalization = 4 / n;

    for (let i = 0; i < bins; i++) {
      this.magnitudes[i] =
        Math.hypot(real[i], imag[i]) * normalization;
    }

    return this.magnitudes;
  }
}

export class ChordEngine {
  constructor({
    sampleRate = 48000,
    fftSize = 8192,
    tuning = 440,
    silenceDb = -55,
    minFrequency = 35,
    maxFrequency = 5000,
    peakThreshold = 0.045,
    activeThreshold = 0.24,
    minimumScore = 0.76,
    ambiguityMargin = 0.035,
    harmonicAttenuation = true
  } = {}) {
    if (
      !Number.isFinite(sampleRate) ||
      sampleRate < 8000 ||
      sampleRate > 384000
    ) {
      throw new RangeError("Fréquence d'échantillonnage invalide.");
    }

    if (!Number.isFinite(tuning) || tuning <= 0) {
      throw new RangeError("Accordage invalide.");
    }

    if (
      !Number.isFinite(minFrequency) ||
      !Number.isFinite(maxFrequency) ||
      minFrequency <= 0 ||
      maxFrequency <= minFrequency ||
      minFrequency >= sampleRate / 2
    ) {
      throw new RangeError("Bande de fréquences invalide.");
    }

    if (
      !Number.isFinite(silenceDb) ||
      !Number.isFinite(peakThreshold) ||
      !Number.isFinite(activeThreshold) ||
      !Number.isFinite(minimumScore) ||
      !Number.isFinite(ambiguityMargin) ||
      peakThreshold <= 0 ||
      peakThreshold >= 1 ||
      activeThreshold <= 0 ||
      activeThreshold >= 1 ||
      minimumScore < 0 ||
      minimumScore > 1 ||
      ambiguityMargin < 0
    ) {
      throw new RangeError("Seuil de détection invalide.");
    }

    this.sampleRate = sampleRate;
    this.fftSize = fftSize;
    this.tuning = tuning;
    this.silenceDb = silenceDb;

    this.minFrequency = minFrequency;

    this.maxFrequency = Math.min(
      maxFrequency,
      sampleRate / 2
    );

    this.peakThreshold = peakThreshold;
    this.activeThreshold = activeThreshold;
    this.minimumScore = minimumScore;
    this.ambiguityMargin = ambiguityMargin;

    this.harmonicAttenuation = harmonicAttenuation;

    this.fft = new FFT(fftSize);

    this.binHz = sampleRate / fftSize;
    this.windowMs = 1000 * fftSize / sampleRate;
  }

  extractPeaks(spectrum) {
    const first = Math.max(
      1,
      Math.floor(this.minFrequency / this.binHz)
    );

    const last = Math.min(
      spectrum.length - 2,
      Math.ceil(this.maxFrequency / this.binHz)
    );

    let maximum = 0;
    let total = 0;

    for (let i = first; i <= last; i++) {
      maximum = Math.max(maximum, spectrum[i]);
      total += spectrum[i];
    }

    if (maximum < 1e-9) {
      return [];
    }

    const mean = total / Math.max(1, last - first + 1);

    const threshold = Math.max(
      maximum * this.peakThreshold,
      mean * 2.2
    );

    const peaks = [];

    for (let i = first; i <= last; i++) {
      const left = spectrum[i - 1];
      const center = spectrum[i];
      const right = spectrum[i + 1];

      if (
        center < threshold ||
        center <= left ||
        center <= right
      ) {
        continue;
      }

      const a = Math.log(left + 1e-12);
      const b = Math.log(center + 1e-12);
      const c = Math.log(right + 1e-12);

      const denominator = a - 2 * b + c;

      let delta = 0;

      if (Math.abs(denominator) > 1e-12) {
        delta = clamp(
          0.5 * (a - c) / denominator,
          -0.5,
          0.5
        );
      }

      const frequency = (i + delta) * this.binHz;

      if (
        frequency < this.minFrequency ||
        frequency > this.maxFrequency
      ) {
        continue;
      }

      const midiFloat = frequencyToMidi(
        frequency,
        this.tuning
      );

      const midi = Math.round(midiFloat);

      const interpolatedAmplitude = Math.exp(
        b - 0.25 * (a - c) * delta
      );

      peaks.push({
        frequency,
        amplitude: interpolatedAmplitude,
        midi,
        pc: mod(midi, 12),
        cents: 100 * (midiFloat - midi)
      });
    }

    peaks.sort((a, b) => b.amplitude - a.amplitude);

    if (peaks.length > 80) {
      peaks.length = 80;
    }

    peaks.sort((a, b) => a.frequency - b.frequency);

    return peaks;
  }

  buildChroma(peaks) {
    const chroma = new Float64Array(12);
    const candidates = [];

    for (const peak of peaks) {
      let residual = peak.amplitude;

      if (this.harmonicAttenuation) {
        let predictedHarmonic = 0;

        for (const lower of candidates) {
          if (lower.residual <= 0) {
            continue;
          }

          const ratio = peak.frequency / lower.frequency;
          const harmonic = Math.round(ratio);

          if (harmonic < 2 || harmonic > 10) {
            continue;
          }

          const centsDeviation = Math.abs(
            1200 * Math.log2(ratio / harmonic)
          );

          if (centsDeviation > 28) {
            continue;
          }

          const proximity = Math.exp(
            -0.5 * Math.pow(centsDeviation / 18, 2)
          );

          const prediction =
            lower.residual *
            (0.95 / harmonic) *
            proximity;

          predictedHarmonic = Math.max(
            predictedHarmonic,
            prediction
          );
        }

        residual = Math.max(
          0,
          peak.amplitude - predictedHarmonic
        );
      }

      const tuningWeight = Math.exp(
        -0.5 * Math.pow(peak.cents / 36, 2)
      );

      const frequencyWeight =
        1 / Math.sqrt(1 + peak.frequency / 2500);

      const weight =
        residual *
        tuningWeight *
        frequencyWeight;

      const candidate = {
        frequency: peak.frequency,
        amplitude: peak.amplitude,
        midi: peak.midi,
        pc: peak.pc,
        cents: peak.cents,
        residual,
        weight
      };

      candidates.push(candidate);

      chroma[peak.pc] += weight;
    }

    let maxValue = 0;

    for (let i = 0; i < 12; i++) {
      maxValue = Math.max(maxValue, chroma[i]);
    }

    if (maxValue > 1e-12) {
      for (let i = 0; i < 12; i++) {
        chroma[i] /= maxValue;
      }
    }

    return {
      chroma,
      candidates
    };
  }

  classify(chroma) {
    if (!chroma || chroma.length !== 12) {
      throw new RangeError(
        "Un chromagramme doit contenir 12 valeurs."
      );
    }

    const active = [];

    let normSquared = 0;

    for (let i = 0; i < 12; i++) {
      const value = chroma[i];

      if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(
          "Valeur de chromagramme invalide."
        );
      }

      normSquared += value * value;

      if (value >= this.activeThreshold) {
        active.push(i);
      }
    }

    if (
      normSquared < 1e-12 ||
      active.length < 3 ||
      active.length > 7
    ) {
      return {
        chord: null,
        alternatives: [],
        active,
        score: 0,
        margin: 0
      };
    }

    const norm = Math.sqrt(normSquared);
    const ranking = [];

    for (const template of TEMPLATES) {
      let dotProduct = 0;
      let present = 0;

      for (const pc of template.notes) {
        const value = chroma[pc];

        dotProduct += value;

        if (value >= this.activeThreshold) {
          present++;
        }
      }

      const cosine =
        dotProduct /
        (norm * Math.sqrt(template.notes.length));

      const coverage =
        present / template.notes.length;

      const score = clamp(
        0.82 * cosine + 0.18 * coverage,
        0,
        1
      );

      ranking.push({
        id: template.id,
        root: template.root,
        suffix: template.suffix,
        type: template.type,
        notes: template.notes,
        intervals: template.intervals,
        signature: template.signature,
        score,
        coverage
      });
    }

    ranking.sort((a, b) => b.score - a.score);

    const best = ranking[0];
    const second = ranking[1];

    const margin = Math.max(
      0,
      best.score - second.score
    );

    const accepted =
      best.score >= this.minimumScore &&
      best.coverage >= 0.75;

    return {
      chord: accepted ? best : null,
      alternatives: ranking.slice(0, 5),
      active,
      score: best.score,
      margin
    };
  }

  emptyResult(state, db, rms) {
    return {
      state,
      db,
      rms,
      chord: null,
      alternatives: [],
      chroma: new Float64Array(12),
      peaks: [],
      active: [],
      score: 0,
      margin: 0
    };
  }

  analyze(samples, featuresOnly=false) {
    if (!samples || samples.length !== this.fftSize) {
      throw new RangeError(
        `Fenêtre attendue : ${this.fftSize} échantillons.`
      );
    }

    const rms = calculateRMS(samples);

    if (!Number.isFinite(rms)) {
      throw new RangeError(
        "Les échantillons contiennent une valeur non finie."
      );
    }

    const db = amplitudeToDb(rms);

    if (db < this.silenceDb) {
      return this.emptyResult("silence", db, rms);
    }

    // extractPeaks reads up to last+1 for interpolation.
    const bins=featuresOnly ? Math.min(this.fftSize/2,Math.ceil(this.maxFrequency/this.binHz)+2) : this.fftSize/2;
    const spectrum = this.fft.transform(samples,bins);

    const peaks = this.extractPeaks(spectrum);

    if (peaks.length === 0) {
      return this.emptyResult("uncertain", db, rms);
    }

    const chromaResult = this.buildChroma(peaks);
    if(featuresOnly)return {db,rms,chroma:chromaResult.chroma,peaks:chromaResult.candidates};
    const classification = this.classify(chromaResult.chroma);

    let state = "uncertain";

    if (classification.active.length === 1) {
      state = "single-note";
    }

    if (classification.active.length === 2) {
      state = "interval";
    }

    if (classification.active.length > 7) {
      state = "complex";
    }

    if (classification.chord) {
      state =
        classification.margin < this.ambiguityMargin
          ? "ambiguous"
          : "detected";
    }

    return {
      state,
      db,
      rms,
      chroma: chromaResult.chroma,
      peaks: chromaResult.candidates,
      chord: classification.chord,
      alternatives: classification.alternatives,
      active: classification.active,
      score: classification.score,
      margin: classification.margin
    };
  }
}

/*
 * Stabilisation temporelle.
 *
 * Un nouvel accord doit être observé plusieurs fois
 * avant de remplacer l'accord affiché.
 */
export class ChordStabilizer {
  constructor(requiredFrames = 3, releaseFrames = 4) {
    if (
      !Number.isInteger(requiredFrames) ||
      !Number.isInteger(releaseFrames) ||
      requiredFrames < 1 ||
      releaseFrames < 1
    ) {
      throw new RangeError(
        "Les paramètres de stabilisation doivent être positifs."
      );
    }

    this.requiredFrames = requiredFrames;
    this.releaseFrames = releaseFrames;

    this.reset();
  }

  reset() {
    this.current = null;
    this.pending = null;
    this.pendingCount = 0;
    this.missingCount = 0;
  }

  update(observation) {
    const chord = observation?.chord ?? null;

    if (!chord) {
      this.pending = null;
      this.pendingCount = 0;

      this.missingCount++;

      if (this.missingCount >= this.releaseFrames) {
        this.current = null;
      }

      return this.current;
    }

    this.missingCount = 0;

    if (this.current?.id === chord.id) {
      this.current = chord;
      this.pending = null;
      this.pendingCount = 0;

      return this.current;
    }

    if (this.pending?.id === chord.id) {
      this.pendingCount++;
    } else {
      this.pending = chord;
      this.pendingCount = 1;
    }

    if (this.pendingCount >= this.requiredFrames) {
      this.current = chord;
      this.pending = null;
      this.pendingCount = 0;
    }

    return this.current;
  }
}

/*
 * Générateur de signaux de test.
 *
 * Utilisé par Node.js et par le mode démonstration
 * de l'interface Web.
 */
export function synthesize(
  midiNotes,
  {
    sampleRate = 48000,
    length = 8192,
    tuning = 440,
    partials = [1],
    amplitude = 0.65,
    noise = 0,
    seed = 123456789,
    offset = 0
  } = {}
) {
  if (
    !Array.isArray(midiNotes) ||
    !Number.isInteger(length) ||
    length < 1 ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0 ||
    !Array.isArray(partials) ||
    partials.length === 0
  ) {
    throw new RangeError(
      "Paramètres de synthèse invalides."
    );
  }

  let randomState = seed >>> 0;

  function random() {
    randomState = (
      Math.imul(1664525, randomState) + 1013904223
    ) >>> 0;

    return randomState / 4294967296;
  }

  const samples = new Float32Array(length);

  const gain = amplitude / Math.max(1, midiNotes.length);

  for (const midi of midiNotes) {
    const fundamental = midiToFrequency(midi, tuning);

    for (let index = 0; index < partials.length; index++) {
      const frequency = fundamental * (index + 1);
      const phase = random() * 2 * Math.PI;

      if (frequency >= sampleRate / 2) {
        continue;
      }

      const partialGain = gain * partials[index];

      for (let i = 0; i < length; i++) {
        const time = (i + offset) / sampleRate;

        samples[i] += partialGain * Math.sin(
          2 * Math.PI * frequency * time + phase
        );
      }
    }
  }

  if (noise > 0) {
    for (let i = 0; i < samples.length; i++) {
      samples[i] += noise * (2 * random() - 1);
    }
  }

  return samples;
}

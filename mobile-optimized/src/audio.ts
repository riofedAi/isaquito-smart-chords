export const names = [
  "C",
  "C♯",
  "D",
  "D♯",
  "E",
  "F",
  "F♯",
  "G",
  "G♯",
  "A",
  "A♯",
  "B",
];
export const demos = [
  { name: "Golden Hour", style: "Folk", seq: [7, 2, 16, 0], bpm: 96 },
  { name: "Midnight Blue", style: "Piano", seq: [21, 17, 0, 7], bpm: 80 },
  { name: "Palm Breeze", style: "Pop", seq: [0, 7, 21, 5], bpm: 120 },
];
export type Song = {
  name: string;
  id: string;
  duration: number;
  step: number;
  chords: number[];
};
export const clock = (n: number) =>
  `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
export const tones = (n: number) => [
  n % 12,
  (n % 12) + (n >= 12 ? 3 : 4),
  (n % 12) + 7,
];
let context: AudioContext;
export function audio() {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}
export function synth(seq: number[], step: number, style = 0) {
  const rate = 22050,
    b = audio().createBuffer(1, Math.round(seq.length * step * rate), rate),
    data = b.getChannelData(0);
  seq.forEach((chord, i) => {
    const notes = tones(chord);
    const line = [
      notes[0] - 12,
      ...notes,
      ...[0, 2, 1, 2, 0, 1, 2, 1].map((k) => notes[k] + 12),
    ];
    line.forEach((key, j) => {
      const start = Math.round(
          rate * step * (i + (j < 4 ? j * 0.008 : (j - 4) / 8)),
        ),
        w = (2 * Math.PI * 261.6256 * 2 ** (key / 12)) / rate;
      const len = Math.min(
        Math.floor(rate * step * (j < 4 ? 0.97 : 0.24)),
        data.length - start,
      );
      for (let k = 0; k < len; k++) {
        const a = k * w,
          t = k / len;
        data[start + k] +=
          (Math.sin(a) +
            (0.18 + 0.08 * style) * Math.sin(2 * a) +
            0.08 * Math.sin(3 * a)) *
          Math.min(k / 160, 1) *
          (1 - t) ** (style === 1 ? 2 : 1) *
          (j < 4 ? 0.125 : 0.085);
      }
    });
  });
  return b;
}
// Hann-windowed Goertzel filters, four octaves, roughly 8 kHz after decimation.
export async function analyse(
  b: AudioBuffer,
  name: string,
  onProgress: (n: number) => void,
): Promise<Song> {
  const skip = Math.max(1, Math.floor(b.sampleRate / 8000)),
    rate = b.sampleRate / skip,
    size = Math.floor(rate * 0.32),
    step = 0.5;
  const x = new Float32Array(size),
    win = x.map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)),
    coeff = Array.from(
      { length: 48 },
      (_, j) => 2 * Math.cos((2 * Math.PI * 130.8128 * 2 ** (j / 12)) / rate),
    );
  const data = b.getChannelData(0),
    frames: number[][] = [];
  for (let f = 0; f * step < b.duration; f++) {
    const start = Math.round((f * step + 0.07) * b.sampleRate);
    for (let i = 0; i < size; i++) {
      let v = 0;
      for (let j = 0; j < skip; j++) v += data[start + i * skip + j] || 0;
      x[i] = (v * win[i]) / skip;
    }
    const p = Array(12).fill(0);
    coeff.forEach((a, k) => {
      let u = 0,
        v = 0;
      for (let j = 0; j < size; j++) {
        const y = x[j] + a * u - v;
        v = u;
        u = y;
      }
      p[k % 12] += Math.sqrt(Math.max(0, u * u + v * v - a * u * v));
    });
    const max = Math.max(...p);
    frames.push(
      Array.from({ length: 24 }, (_, c) => {
        const [r, m, h] = tones(c);
        return max < 1
          ? 0
          : (p[r] +
              0.9 * p[m % 12] +
              0.85 * p[h % 12] -
              0.45 * p[(m + (c < 12 ? -1 : 1)) % 12]) /
              max;
      }),
    );
    if (f % 40 === 0) {
      onProgress(Math.floor((100 * f * step) / b.duration));
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  const chords = frames.map((row, i) => {
    const scores = row.map(
      (v, c) =>
        v + 0.48 * ((frames[i - 1]?.[c] || 0) + (frames[i + 1]?.[c] || 0)),
    );
    return Math.max(...row) < 1.08 ? -1 : scores.indexOf(Math.max(...scores));
  });
  return { id: String(Date.now()), name, duration: b.duration, chords, step };
}

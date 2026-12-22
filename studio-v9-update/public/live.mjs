import { observe, decide } from "./astra/v6.mjs";
import { ChordEngine } from "./astra/dsp.mjs";
import { decodeV5 } from "./astra/v5.mjs";
let engine,
  history = [],
  last = "N",
  pending = "N",
  votes = 0;
self.onmessage = ({ data: { samples, rate } }) => {
  try {
    engine ??= new ChordEngine({ sampleRate: rate });
    const r = engine.analyze(samples);
    history.push({
      time: history.length * 0.1,
      db: r.db,
      observation: observe(r),
      chroma: r.chroma,
      bass: r.peaks
        .filter((p) => p.frequency < 190)
        .sort((a, b) => b.weight - a.weight)[0]?.pc,
    });
    if (history.length > 7) history.shift();
    // The offline decoder groups frames on a 2048/48000 time base.
    const frameStep = 2048 / 48000;
    history.forEach((f, i) => (f.time = i * frameStep));
    const candidate =
      decodeV5(history, history.length * frameStep).at(-1)?.id ?? "N";
    const recent = history.slice(-4).map((f) => f.observation);
    const id = decide(candidate.split("/")[0], candidate, recent).id;
    if (id === pending) votes++;
    else {
      pending = id;
      votes = 1;
    }
    if (r.state === "silence" || r.db < -55) {
      history = [];
      pending = "N";
      votes = 0;
      last = "N";
    } else if (votes >= (last === "N" ? 2 : 3)) last = id;
    self.postMessage({ id: last });
  } catch (e) {
    self.postMessage({ error: String(e.message || e) });
  }
};

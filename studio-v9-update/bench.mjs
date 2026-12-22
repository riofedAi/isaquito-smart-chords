import fs from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { analyzeV9, describe } from "./public/astra/v9.mjs";
import { analyzeV6, observe, decide } from "./public/astra/v6.mjs";
import { ChordEngine, NOTES } from "./public/astra/dsp.mjs";
import { reserve } from "./historique/studio-v8/tests/reserve.mjs";
const path = "public/bench/",
  rows = [],
  read = (f) => JSON.parse(fs.readFileSync(f)),
  save = (name, x) =>
    fs.writeFileSync(path + name + ".json", JSON.stringify(x, null, 2));
const hash = (data) => createHash("sha256").update(data).digest("hex");
const pcm = (f) => {
  const b = execFileSync(
    process.env.FFMPEG || "node_modules/@ffmpeg-installer/linux-x64/ffmpeg",
    [
      "-loglevel",
      "error",
      "-i",
      f,
      "-ac",
      "1",
      "-ar",
      "48000",
      "-f",
      "f32le",
      "-",
    ],
    { maxBuffer: 100e6 },
  );
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
};
function csv(file) {
  return fs
    .readFileSync(file, "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [a, b, label] = line.replaceAll('"', "").split(";"),
        [body, bass] = label.split("/"),
        [r, q = "maj"] = body.split(":");
      const root =
        { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#", Cb: "B" }[r] || r;
      return {
        start: +a,
        end: +b,
        id:
          root +
          ({ maj: "", min: "m", min7: "m7", hdim7: "m7b5" }[q] ?? q) +
          (bass && bass !== root ? "/" + bass : ""),
        bass,
      };
    });
}
function events(a, begin, end) {
  return a
    .filter(
      (s, i) => i && s.start > begin && s.start < end && s.id !== a[i - 1].id,
    )
    .map((s) => s.start);
}
function metrics(truth, pred) {
  let total = 0,
    voiced = 0,
    correct = 0,
    mode = 0,
    modeTime = 0,
    exact = 0,
    ext = 0,
    extTime = 0,
    bass = 0,
    bt = 0,
    n = 0,
    miss = 0,
    extra = 0,
    wrong = 0;
  const families = {},
    errors = [],
    absent = [];
  for (const t of truth) {
    let found = false;
    const a = describe(t.id),
      family = a.quality ?? "N";
    const fam = (families[family] ??= { seconds: 0, root: 0, exact: 0 });
    for (const s of pred) {
      const start = Math.max(s.start, t.start),
        end = Math.min(s.end, t.end),
        dt = end - start;
      if (dt <= 0) continue;
      const b = describe(s.id),
        ok = a.root === b.root,
        full = t.id === s.id && (!t.bass || t.bass === s.bass);
      total += dt;
      fam.seconds += dt;
      if (s.id === "N") n += dt;
      if (full) {
        exact += dt;
        fam.exact += dt;
      }
      if (a.root) {
        voiced += dt;
        if (ok) {
          correct += dt;
          fam.root += dt;
          found = true;
        } else if (!b.root) miss += dt;
        else wrong += dt;
        if (a.mode) {
          modeTime += dt;
          if (ok && a.mode === b.mode) mode += dt;
        }
        if (!["maj", "m"].includes(family)) {
          extTime += dt;
          if (s.id.split("/")[0] === t.id.split("/")[0]) ext += dt;
        }
      } else if (b.root) extra += dt;
      if (t.bass) {
        bt += dt;
        if (t.bass === s.bass) bass += dt;
      }
      if (!ok) errors.push({ start, end, expected: t.id, actual: s.id });
    }
    if (!found && a.root) absent.push(t);
  }
  const begin = truth[0].start,
    end = Math.min(truth.at(-1).end, pred.at(-1).end),
    p = events(pred, begin, end),
    r = events(truth, begin, end);
  let j = 0,
    hit = 0,
    delay = 0;
  for (const t of r) {
    while (p[j] < t - 0.2) j++;
    if (p[j] <= t + 0.2) {
      delay += p[j++] - t;
      hit++;
    }
  }
  const pct = (x, y) => (y ? +((100 * x) / y).toFixed(3) : null);
  return {
    total,
    voiced,
    root: pct(correct, voiced),
    majmin: pct(mode, modeTime),
    exact: pct(exact, total),
    ext: pct(ext, extTime),
    extTime,
    bass: pct(bass, bt),
    bassTime: bt,
    N: pct(n, total),
    coverage: pct(total - n, total),
    miss,
    extra,
    wrong,
    absent: absent.length,
    F1: pct(2 * hit, r.length + p.length),
    falseChanges: p.length - hit,
    missedChanges: r.length - hit,
    delayMs: hit ? (delay * 1000) / hit : null,
    families,
    errors,
    missing: absent,
  };
}
function consensus(sw, mini, pred) {
  let common = 0,
    agree = 0,
    ok = 0,
    missing = 0,
    foreign = 0,
    ns = 0,
    lastN = -1;
  const disagreements = [],
    missed = [],
    unexpected = [];
  for (const a of sw)
    for (const b of mini) {
      const left = Math.max(a.start, b.start),
        right = Math.min(a.end, b.end);
      if (right <= left) continue;
      common += right - left;
      const ar = describe(a.id).root,
        br = b.root;
      if (ar !== br)
        disagreements.push({
          start: left,
          end: right,
          swaram: a.id,
          chordmini: b.id,
        });
      for (const t of pred) {
        const start = Math.max(left, t.start),
          end = Math.min(right, t.end),
          d = end - start;
        if (d <= 0) continue;
        const r = describe(t.id).root,
          info = { start, end, swaram: a.id, chordmini: b.id, astra: t.id };
        if (r && r !== ar && r !== br) {
          foreign += d;
          unexpected.push(info);
        }
        if (ar && ar === br) {
          agree += d;
          if (ar === r) ok += d;
          else missed.push(info);
          if (!r) {
            missing += d;
            if (start > lastN + 1e-7) ns++;
            lastN = end;
          }
        }
      }
    }
  return {
    common,
    agree,
    ok,
    rate: (100 * ok) / agree,
    missing,
    ns,
    foreign,
    missed,
    unexpected,
    disagreements,
  };
}
function run(name, group, a, truth, file) {
  const cpu = process.cpuUsage(),
    start = performance.now(),
    x = analyzeV9(a),
    ms = performance.now() - start,
    used = process.cpuUsage(cpu),
    p = x.profiles;
  const row = {
    name,
    group,
    sha256: file ? hash(fs.readFileSync(file)) : null,
    pcm: hash(a),
    duration: x.duration,
    ms,
    cpuMs: (used.user + used.system) / 1e3,
    peakMiB: process.resourceUsage().maxRSS / 1024,
    scores: {},
  };
  assert.deepEqual(
    p.v9.map(({ id, start, end, duration }) => ({ id, start, end, duration })),
    p.v51,
  );
  for (let v of ["v51", "v6", "v7", "v8", "v9", "expert"]) {
    const list = p[v];
    assert(
      Math.abs(list.reduce((s, t) => s + t.duration, 0) - x.duration) < 1e-5,
    );
    row.scores[v] = metrics(truth, list);
  }
  if (group === "Swaram") {
    const cache = read("public/data/" + name + ".json");
    row.cache = {};
    for (let v in cache.profiles)
      row.cache[v] = JSON.stringify(cache.profiles[v]) === JSON.stringify(p[v]);
    const swaram = truth.map((t) => ({
      ...t,
      ...describe(t.id),
      duration: t.end - t.start,
    }));
    const source = read(path + "chordnet-" + name + ".json");
    assert.equal(source.sha256, row.sha256);
    const chordmini = source.events.map((t) => {
      const [r, q = ""] = t.id.split(":"),
        id =
          ({ Gb: "F#", Db: "C#", Ab: "G#", Eb: "D#" }[r] || r) +
          q.replace("min", "m"),
        end = Math.min(t.end, x.duration);
      return {
        id,
        start: t.start,
        end,
        duration: end - t.start,
        ...describe(id),
      };
    });
    save(name, { ...x, profiles: { ...p, swaram, chordmini } });
    const alt = { ...row, group: "ChordMini", scores: {} };
    rows.push(alt);
    const three = {};
    for (const v of Object.keys(row.scores)) {
      alt.scores[v] = metrics(chordmini, p[v]);
      three[v] = consensus(swaram, chordmini, p[v]);
      const { common, agree, ok, rate, missing, ns, foreign } = three[v];
      row.scores[v].consensus = {
        common,
        agree,
        ok,
        rate,
        missing,
        ns,
        foreign,
      };
    }
    const changes = p.v8
      .map((s, i) => ({ start: s.start, end: s.end, v7: p.v7[i].id, v8: s.id }))
      .filter((s) => describe(s.v7).root !== describe(s.v8).root);
    save("consensus-" + name, { changes, three });
    row.changedRoots = changes.length;
    alt.scores.swaram = metrics(chordmini, swaram);
    row.scores.chordmini = metrics(swaram, chordmini);
    if (name === "refais-ma-vie") {
      const f = [],
        g = [],
        eng = new ChordEngine({ fftSize: 16384, harmonicAttenuation: false });
      analyzeV6(a, undefined, (r) => {
        f.push(observe(r));
        if (g.length < 30)
          g.push(observe({ ...r, chroma: eng.buildChroma(r.peaks).chroma }));
      });
      row.audit = p.v51.slice(0, 2).map((t) => {
        const c = f.slice(Math.ceil(t.start * 10), Math.ceil(t.end * 10));
        const u = g.slice(Math.ceil(t.start * 10), Math.ceil(t.end * 10));
        return {
          ...t,
          noAttenuation: decide(t.id, t.id, u, u).id,
          frames: c.length,
          counts: Object.fromEntries(
            NOTES.map((note, i) => [
              note,
              c.filter((r) => r.tones.includes(i)).length,
            ]),
          ),
          unsplit: decide(t.id, t.id, c, c).id,
          withoutBass: decide(
            t.id,
            t.id,
            c.map((o) => ({ ...o, bass: null })),
            c,
          ).id,
        };
      });
      assert.deepEqual(
        p.v9.slice(0, 4).map((s) => s.id),
        ["B", "F#", "G#m", "D#m"],
      );
      assert(p.v8.slice(0, 7).every((s) => s.id === "N"));
    }
  }
  rows.push(row);
  console.log(
    name,
    row.cache ?? "",
    Object.values(row.scores).map((s) => [s.root, s.F1]),
  );
}
assert.equal(analyzeV9(new Float32Array(48000)).profiles.v9[0].id, "N");
for (const name of ["refais-ma-vie", "il-nous-appartient-tous"]) {
  const file = "public/audio/" + name + ".m4a",
    sw = read(path + name + ".m4a.json").chords;
  const expected = name.startsWith("refais")
    ? "33a7a5697219a71a9af936d4eb3942ac05a2c85e0b2f4870795ede6086606d07"
    : "9c89b21a79472c2f3478e5d352841a472e9d3e307c79788dd02d10ae6beb4136";
  assert.equal(hash(fs.readFileSync(file)), expected);
  run(
    name,
    "Swaram",
    pcm(file),
    sw.map((s, i) => ({
      id: s.chord,
      start: s.time,
      end: sw[i + 1]?.time ?? s.time + s.duration,
    })),
    file,
  );
}
for (const { name, pcm: a, truth } of reserve())
  run(name, "Synthèse", a, truth);
for (const name of [
  "HereComesTheSun",
  "LetItBe",
  "ObLaDiObLaDa",
  "PennyLane",
  "Schubert_D911-04_HU33",
  "Schubert_D911-05_HU33",
]) {
  const path = "/tmp/astra-corpus/" + name;
  run(
    name,
    name.startsWith("Schubert") ? "SWD indépendant" : "FMP développement",
    pcm(path + ".wav"),
    csv(path + ".csv"),
    path + ".wav",
  );
}
save(
  "results",
  rows.sort(
    (a, b) => Number(a.group === "ChordMini") - Number(b.group === "ChordMini"),
  ),
);

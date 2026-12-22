import { NOTES, TEMPLATES } from "./astra/dsp.mjs";
const open = [40, 45, 50, 55, 59, 64],
  cache = new Map();
const pc = (n) => ((n % 12) + 12) % 12;
export function voicing(t, bass) {
  const common = {
    C: "x32010",
    D: "xx0232",
    E: "022100",
    F: "133211",
    G: "320003",
    A: "x02220",
    B: "x24442",
    Am: "x02210",
    Em: "022000",
    Dm: "xx0231",
    Bm: "x24432",
    "F#": "244322",
    "G#m": "466444",
    "C#m": "x46654",
    "F#m": "244222",
    G7: "320001",
    Cmaj7: "x32000",
    D7: "xx0212",
    A7: "x02020",
    E7: "020100",
  };
  if (bass === null && common[t.id])
    return {
      frets: [...common[t.id]].map((f) => (f === "x" ? -1 : +f)),
      missing: 0,
      low: t.root,
    };
  const key = t.id + "/" + bass;
  if (cache.has(key)) return cache.get(key);
  let best = null,
    score = Infinity;
  function visit(i, frets, notes, min, max) {
    if (i === 6) {
      const unique = new Set(notes.map(pc));
      if (notes.length < 3 || !unique.has(t.root)) return;
      const missing = t.notes.filter((p) => !unique.has(p)).length;
      const low = pc(Math.min(...notes));
      const s =
        missing * 12 +
        (bass !== null && low !== bass ? 30 : 0) +
        (bass === null && low !== t.root ? 3 : 0) +
        frets.slice(frets.findIndex((f) => f >= 0)).filter((f) => f < 0)
          .length *
          4 +
        (max ? max - min : 0) * 1.7 +
        (max || 0) * 0.45 +
        (6 - notes.length) * 0.8;
      if (s < score) {
        score = s;
        best = { frets, missing, low };
      }
      return;
    }
    visit(i + 1, [...frets, -1], notes, min, max);
    for (let f = 0; f <= 12; f++) {
      const n = open[i] + f;
      if (!t.notes.includes(pc(n)) && !(notes.length===0 && pc(n)===bass)) continue;
      const lo = f ? Math.min(min, f) : min,
        hi = f ? Math.max(max, f) : max;
      if (hi && hi - lo > 3) continue;
      visit(i + 1, [...frets, f], [...notes, n], lo, hi);
    }
  }
  visit(0, [], [], Infinity, 0);
  cache.set(key, best);
  return best;
}
// Project actual 3D boxes, strings and note spheres onto a 2D canvas.
export function drawInstrument(canvas, id, mode, angle) {
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const [name, slash] = id.split("/"),
    t = TEMPLATES.find((x) => x.id === name);
  if (!t) return "Aucun accord confirmé.";
  const yaw = (angle * Math.PI) / 180,
    tilt = 0.52,
    objects = [];
  function project([x, y, z]) {
    const a = x * Math.cos(yaw) + z * Math.sin(yaw),
      b = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const c = y * Math.cos(tilt) - b * Math.sin(tilt),
      d = y * Math.sin(tilt) + b * Math.cos(tilt);
    const k = (w * 1.55) / (660 + d);
    return [w / 2 + a * k, h / 2 - c * k, d];
  }
  function face(points, color) {
    const p = points.map(project);
    objects.push({
      depth: p.reduce((a, v) => a + v[2], 0) / p.length,
      paint() {
        ctx.beginPath();
        p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "#40365355";
        ctx.stroke();
      },
    });
  }
  function box(x, y, z, a, b, c, colors) {
    const p = [
      [x, y, z],
      [x + a, y, z],
      [x + a, y + b, z],
      [x, y + b, z],
      [x, y, z + c],
      [x + a, y, z + c],
      [x + a, y + b, z + c],
      [x, y + b, z + c],
    ];
    for (const [idx, col] of [
      [[0, 1, 2, 3], colors[0]],
      [[0, 1, 5, 4], colors[1]],
      [[1, 2, 6, 5], colors[1]],
      [[4, 5, 6, 7], colors[2]],
    ])
      face(
        idx.map((i) => p[i]),
        col,
      );
  }
  let message;
  if (mode === "piano") {
    const root = 48 + t.root,
      tones = new Set(t.intervals.map((v) => root + v));
    if (slash) {
      const b = NOTES.indexOf(slash);
      if (b >= 0) tones.add(36 + b);
    }
    const whites = Array.from(
      { length: 28 },
      (_, i) => 36 + Math.floor(i / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][i % 7],
    );
    const width = 12,
      start = -168;
    whites.forEach((n, i) =>
      box(
        start + i * width,
        0,
        -70,
        width - 0.6,
        7,
        140,
        tones.has(n)
          ? ["#8864f4", "#613bd4", "#a38bff"]
          : ["#eeebf6", "#cbc7d7", "#fffdfc"],
      ),
    );
    whites.forEach((n, i) => {
      if ([0, 2, 5, 7, 9].includes(pc(n)) && i < 27)
        box(
          start + (i + 1) * width - 4,
          7,
          -70,
          8,
          9,
          81,
          tones.has(n + 1)
            ? ["#7852de", "#5934b7", "#a38bff"]
            : ["#262238", "#201b30", "#39334c"],
        );
    });
    message = "Touches éclairées : notes de l’accord.";
  } else {
    const bass = slash ? NOTES.indexOf(slash) : null,
      v = voicing(t, bass);
    if (!v) return "Aucune position trouvée sur 12 cases.";
    box(-160, 0, -75, 320, 4, 150, ["#8c6045", "#573d31", "#ae7955"]);
    for (let f = 0; f <= 12; f++)
      box(-160 + (f * 320) / 12, 4, -75, 1.5, 2, 150, [
        "#aaa2a0",
        "#746e70",
        "#d7d0ca",
      ]);
    for (let s = 0; s < 6; s++) {
      const z = -66 + s * 26.4;
      box(-160, 6, z, 320, 1.1, 1.1, ["#b9b3ab", "#8f8780", "#e0d8ca"]);
      const f = v.frets[s];
      if (f < 0) continue;
      const x = f === 0 ? -164 : -160 + ((f - 0.5) * 320) / 12;
      box(x - 5, 7, z - 7, 10, 9, 14, ["#7851e1", "#5736bc", "#ae98ff"]);
    }
    message =
      "Cases grave → aigu : " +
      v.frets.map((f) => (f < 0 ? "×" : f)).join(" · ") +
      (v.missing ? " · voicing simplifié" : "");
  }
  objects.sort((a, b) => b.depth - a.depth).forEach((o) => o.paint());
  return message;
}

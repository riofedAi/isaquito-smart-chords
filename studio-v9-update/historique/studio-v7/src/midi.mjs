// Standard MIDI File, format 0, one piano track. Times are seconds.
export function encodeMidi(segments, templates, bpm) {
  const tempo = Number.isFinite(bpm) && bpm >= 30 && bpm <= 300 ? bpm : 120;
  const ppq = 480, micros = Math.round(60000000 / tempo);
  const dict = new Map(templates.map(t => [t.id, t]));
  const names = "C C# D D# E F F# G G# A A# B".split(" ");
  const ticks = seconds => Math.max(0, Math.round(seconds * tempo * ppq / 60));
  const events = [];
  for (const s of segments) {
    if (!Number.isFinite(s.start) || !Number.isFinite(s.end) || s.end <= s.start) continue;
    const [base, slash] = s.id.split("/"), t = dict.get(base);
    if (!t) continue;
    const start = ticks(s.start), end = Math.max(start + 1, ticks(s.end));
    const pitches = new Set(t.intervals.map(i => 60 + t.root + i));
    if (slash && names.includes(slash)) pitches.add(48 + names.indexOf(slash));
    for (const pitch of pitches) {
      if (pitch < 0 || pitch > 127) continue;
      events.push({ at: start, order: 1, bytes: [0x90, pitch, 88] });
      events.push({ at: end, order: 0, bytes: [0x80, pitch, 0] });
    }
  }
  events.sort((a, b) => a.at - b.at || a.order - b.order);
  const vlq = n => {
    const out = [n & 127];
    while ((n = Math.floor(n / 128)) > 0) out.unshift((n & 127) | 128);
    return out;
  };
  const track = [0, 0xff, 0x51, 3, (micros >> 16) & 255, (micros >> 8) & 255, micros & 255,
    0, 0xc0, 0];
  let last = 0;
  for (const e of events) {
    track.push(...vlq(e.at - last), ...e.bytes);
    last = e.at;
  }
  track.push(0, 0xff, 0x2f, 0);
  const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  return Uint8Array.from([0x4d,0x54,0x68,0x64,0,0,0,6,0,0,0,1,1,0xe0,
    0x4d,0x54,0x72,0x6b,...u32(track.length),...track]).buffer;
}

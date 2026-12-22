export function encodeMidi(
  segments: { id: string; start: number; end: number }[],
  templates: { id: string; root: number; intervals: number[] }[],
  bpm: number,
): ArrayBuffer;

import { NOTES } from "./dsp.mjs";

// Reject an unsupported short opening event when the following chord is
// sustained. Keep the onset unlabelled until the structural detector settles.
export function repairInitialTransient(frames, segments) {
  if (segments.length < 2) return segments;
  const [first,next] = segments;
  if (first.start > .025 || first.end-first.start > .22 ||
      next.start-first.end > .025 || next.end-next.start < .45 ||
      first.id === "N" || next.id === "N" || first.id === next.id) return segments;
  const tones = id => {
    const root=NOTES.indexOf(id.replace(/m$/,""));
    return root < 0 ? null : [root,(root+(id.endsWith("m")?3:4))%12,(root+7)%12];
  };
  const a=tones(first.id), b=tones(next.id);
  if (!a || !b) return segments;
  const active=(lo,hi)=>frames.filter(f=>f.time>=lo && f.time<hi && f.db>=-50);
  const supported=(f,ns)=>{
    const peak=Math.max(...f.chroma);
    return peak>0 && ns.filter(n=>f.chroma[n]>=peak*.42).length>=2;
  };
  const early=active(first.start,first.end);
  const later=active(next.start,Math.min(next.end,next.start+.30));
  const firstSupport=early.filter(f=>supported(f,a)).length;
  const nextSupport=later.filter(f=>supported(f,b)).length;
  const nextBass=later.filter(f=>f.bass===b[0]).length;
  if (firstSupport>=3 || later.length<4 || nextSupport<later.length*.65 ||
      nextBass<Math.max(2,later.length*.40)) return segments;
  const replacement={id:"N",start:first.start,end:first.end,
    duration:first.end-first.start,status:"attaque indéterminée"};
  return [replacement,...segments.slice(1)];
}

import { TEMPLATES, NOTES } from "./dsp.mjs";
import { extract, estimateKey } from "./studio.mjs";
import { estimateRhythm } from "./rhythm.mjs";
import { triads } from "./v4.mjs";

// Offline decoding at 170 ms resolution, independent of the estimated beat grid.
// Scores are heuristic evidence, not calibrated probabilities.
export function decodeV5(frames, duration) {
  if (!frames.length || duration <= 0) return [];
  const anchors=triads(frames,duration);
  let anchorIndex=0;
  const states = [...TEMPLATES, null], N = states.length, unknown = N-1;
  const groups = [];
  for (let i=0;i<frames.length;i+=4) {
    const c=new Float64Array(12), bass=new Float64Array(12);
    let count=0;
    for (const f of frames.slice(i,i+4)) {
      if (f.db < -55 || !f.chroma) continue;
      count++;
      for(let p=0;p<12;p++) c[p]+=Math.max(0,f.chroma[p]||0);
      if(Number.isInteger(f.bass) && f.bass>=0 && f.bass<12) bass[f.bass]++;
    }
    const max=Math.max(...c);
    if(max>0) for(let p=0;p<12;p++) c[p]/=max;
    const norm=Math.hypot(...c);
    const center=frames[i].time+2*2048/48000;
    while(anchorIndex+1<anchors.length && anchors[anchorIndex].end<=center)anchorIndex++;
    const anchor=anchors[anchorIndex], anchorId=anchor?.duration>=.34?anchor.id:"N";
    const anchorTemplate=TEMPLATES.find(t=>t.id===anchorId);
    const scores=states.map(t=>{
      if(!count || !norm) return t ? -10 : 0;
      if(!t) return .72;
      let dot=0, support=0;
      for(const p of t.notes){dot+=c[p];support+=Math.min(1,c[p]/.30);}
      const cosine=dot/(norm*Math.sqrt(t.notes.length));
      const third=t.notes.includes((t.root+3)%12)?(t.root+3)%12:
        t.notes.includes((t.root+4)%12)?(t.root+4)%12:null;
      const thirdPenalty=third!==null && c[third]<.18 ? .10 : 0;
      const extra=t.notes.filter(p=>p!==t.root && p!==(t.root+3)%12 &&
        p!==(t.root+4)%12 && p!==(t.root+7)%12);
      // Extra tones must be sustained in the averaged chroma.
      const extraPenalty=extra.reduce((s,p)=>s+.045+Math.max(0,.45-c[p])*.45,0);
      const sameQuality=anchorTemplate &&
        ((anchorTemplate.suffix==="m" && t.intervals.includes(3) && !t.intervals.includes(6)) ||
         (anchorTemplate.suffix==="" && t.intervals.includes(4) && !t.intervals.includes(8)));
      const context=anchorTemplate ?
        (t.root===anchorTemplate.root && sameQuality ? .20 : t.root===anchorTemplate.root ? .02 : 0) : 0;
      return cosine*.86 + .14*support/t.notes.length - thirdPenalty - extraPenalty
        + .07*(bass[t.root]/Math.max(1,count)) + context;
    });
    const bassPc=bass.indexOf(Math.max(...bass));
    groups.push({start:frames[i].time, scores, bass:Math.max(...bass)>=Math.max(2,count*.65)?bassPc:null});
  }
  let prev=groups[0].scores.slice(), links=[];
  for(let g=1;g<groups.length;g++){
    let best=0;for(let i=1;i<N;i++)if(prev[i]>prev[best])best=i;
    const link=new Uint16Array(N), next=new Float64Array(N);
    for(let j=0;j<N;j++){
      const penalty=j===unknown || best===unknown ? .16 : .22;
      if(prev[j]>=prev[best]-penalty){link[j]=j;next[j]=prev[j]+groups[g].scores[j];}
      else {link[j]=best;next[j]=prev[best]-penalty+groups[g].scores[j];}
    }
    links.push(link);prev=next;
  }
  let state=0;for(let i=1;i<N;i++)if(prev[i]>prev[state])state=i;
  const path=new Uint16Array(groups.length);
  for(let g=groups.length-1;g>=0;g--){path[g]=state;if(g)state=links[g-1][state];}
  const out=[];
  for(let i=0;i<groups.length;i++){
    const t=states[path[i]], bass=groups[i].bass;
    const inversion=t && bass!==null && bass!==t.root && t.notes.includes(bass)
      && (groups[i-1]?.bass===bass || groups[i+1]?.bass===bass);
    const id=t ? t.id+(inversion?"/"+NOTES[bass]:"") : "N", start=groups[i].start;
    const end=groups[i+1]?.start??duration;
    if(end<=start)continue;
    if(out.at(-1)?.id===id)out.at(-1).end=end;
    else out.push({id,start,end});
  }
  return out.map(s=>({...s,duration:s.end-s.start}));
}

export function analyzeV5(pcm, progress=()=>{}, capture) {
  if(!(pcm instanceof Float32Array) || pcm.length<24000 || pcm.length>48000*900)
    throw new RangeError("Audio mono 48 kHz de 0,5 à 900 secondes requis.");
  const sr=48000,duration=pcm.length/sr,frames=extract(pcm,sr,progress,!!capture);
  capture?.(frames);
  const rhythm=estimateRhythm(pcm,sr,true);
  // Preserve the observed tempo and expose half/double choices to the user.
  rhythm.alternative=rhythm.bpm ? +(rhythm.bpm/2).toFixed(2) : null;
  const segments=decodeV5(frames,duration);
  const wave=Array.from({length:420},(_,i)=>{
    let s=0;for(let j=Math.floor(i*pcm.length/420);j<Math.floor((i+1)*pcm.length/420);j++)s+=pcm[j]**2;
    return Math.sqrt(s);
  });
  const max=Math.max(...wave)||1;
  progress(100);
  return {version:"5.1",duration,sr,key:estimateKey(frames),rhythm,
    segments,profiles:{v51:triads(frames,duration,'context'),v5:segments,v4:triads(frames,duration)},wave:wave.map(v=>v/max)};
}

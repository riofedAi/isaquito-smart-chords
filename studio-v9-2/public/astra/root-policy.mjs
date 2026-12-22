import { NOTES } from "./dsp.mjs";
const triads=Array.from({length:24},(_,i)=>({
  id:NOTES[i%12]+(i>=12?"m":""), root:i%12,
  notes:[i%12,(i%12+(i>=12?3:4))%12,(i%12+7)%12]
}));
const dict=new Map(triads.map(t=>[t.id,t]));
export function features(frames,anchors) {
  let i=0;
  return anchors.map(a=>{
    while(i<frames.length && frames[i].time<a.start)i++;
    let j=i, n=0;
    const c=Array(12).fill(0), bass=Array(12).fill(0);
    while(j<frames.length && frames[j].time<a.end){
      const f=frames[j++], peak=Math.max(...f.chroma);
      if(f.db < -55 || !peak)continue;
      n++;
      for(let k=0;k<12;k++)c[k]+=f.chroma[k]/peak;
      if(Number.isInteger(f.bass))bass[f.bass]++;
    }
    i=j;
    return {anchor:a,n,c:c.map(x=>x/Math.max(1,n)),bass:bass.map(x=>x/Math.max(1,n))};
  });
}
export function select(f,policy) {
  const a=f.anchor, base=dict.get(a.id);
  if(!base || !policy || f.n<6 || a.end-a.start<.28)return a;
  const score=t=>(1.12*f.c[t.notes[0]]+f.c[t.notes[1]]+.88*f.c[t.notes[2]])/3
    + policy.bassWeight*f.bass[t.root];
  const ranked=triads.map(t=>({t,score:score(t)})).sort((x,y)=>y.score-x.score);
  const best=ranked[0];
  if(best.t.id===base.id || best.score-score(base)<policy.margin ||
    f.c[best.t.notes[1]]<.42 || best.score-ranked[1].score<policy.margin/2)return a;
  return {...a,id:best.t.id,previousAnchor:a.id};
}
export function applyPolicy(frames,anchors,policy) {
  if(!policy)return anchors;
  const out=[];
  for(const f of features(frames,anchors)){
    const s=select(f,policy), last=out.at(-1);
    if(last?.id===s.id && Math.abs(last.end-s.start)<1e-8){last.end=s.end;last.duration=last.end-last.start;}
    else out.push({...s});
  }
  return out;
}

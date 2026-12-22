import { FFT, TEMPLATES } from "./dsp.mjs";

// Offline onset envelope and constant-tempo grid. Meter and bar phase are editable.
export function estimateRhythm(pcm, sampleRate, refine=false) {
  const rate = 11025, hop = 256, size = 1024;
  const n = Math.floor(pcm.length * rate / sampleRate);
  if (n < size * 3) return { bpm: null, offset: 0, confidence: 0 };
  const fft = new FFT(size), win = new Float32Array(size);
  const previous = new Float64Array(size / 2), flux = [];
  const ratio = sampleRate / rate;
  for (let pos = 0; pos + size < n; pos += hop) {
    for (let j = 0; j < size; j++) {
      const x = (pos + j) * ratio, k = Math.floor(x), f = x - k;
      win[j] = (pcm[k] || 0) * (1-f) + (pcm[k+1] || 0) * f;
    }
    const mag = fft.transform(win);
    let onset = 0;
    for (let k = 3; k < size / 2; k++) {
      const v = Math.log1p(1000 * mag[k]);
      onset += Math.max(0, v - previous[k]) / Math.sqrt(k);
      previous[k] = v;
    }
    flux.push(onset);
  }
  const prefix = [0];
  for (const v of flux) prefix.push(prefix.at(-1) + v);
  let novelty = flux.map((v,i) => Math.max(0, v -
    (prefix[Math.min(flux.length,i+9)] - prefix[Math.max(0,i-8)]) /
    (Math.min(flux.length,i+9)-Math.max(0,i-8))));
  const peaks = novelty;
  novelty = peaks.map((v,i) => {
    let sum=0;
    for(let j=-2;j<=2;j++) sum+=(peaks[i+j]||0)*Math.exp(-j*j/2);
    return sum;
  });
  const energy = novelty.reduce((a,b) => a+b*b,0);
  if (energy < 1e-8) return { bpm: null, offset: 0, confidence: 0 };
  const step = hop / rate, lo = Math.round(60/200/step), hi = Math.round(60/55/step);
  function corr(lag) {
    let v=0;
    for(let i=lag;i<novelty.length;i++) v += novelty[i]*novelty[i-lag];
    return v / energy;
  }
  const scores = [];
  for(let lag=lo;lag<=hi;lag++) {
    // Prefer recurring subdivisions and a moderate tempo when peaks tie.
    const bpm=60/(lag*step);
    scores.push({lag, score: corr(lag)+0.25*corr(lag*2)+0.1*corr(lag*3)
      - 0.45*corr(Math.round(lag/2))
      + 0.025*Math.exp(-Math.pow(Math.log2(bpm/115),2))});
  }
  scores.sort((a,b)=>b.score-a.score);
  const lag=scores[0].lag, a=corr(lag-1), b=corr(lag), c=corr(lag+1);
  const d=a-2*b+c;
  const refined=lag+(Math.abs(d)>1e-9 ? Math.max(-0.5,Math.min(0.5,0.5*(a-c)/d)) : 0);
  let period=refined*step;
  if(refine){
    let best=-Infinity;
    for(let d=-60;d<=60;d++){
      const p=refined*step*(1+d*0.0005);
      let x=0,y=0;
      for(let i=0;i<novelty.length;i++){const a=i*step*2*Math.PI/p;x+=novelty[i]*Math.cos(a);y+=novelty[i]*Math.sin(a)}
      const score=Math.hypot(x,y);if(score>best){best=score;period=p}
    }
  }
  let phase=0, best=-1;
  for(let q=0;q<64;q++) {
    const t=q*period/64;
    let s=0;
    for(let x=t;x+size/(2*rate)<n/rate;x+=period) {
      const idx=Math.round((x-size/(2*rate))/step);
      for(let j=-1;j<=1;j++) if(idx+j>=0 && idx+j<novelty.length)
        s+=novelty[idx+j]*(j===0?1:0.45);
    }
    if(s>best) { best=s; phase=t; }
  }
  return { bpm: +(60/period).toFixed(2), offset: +phase.toFixed(4),
    confidence: +Math.max(0,Math.min(1,b)).toFixed(3) };
}

export function beatChords(frames, duration, rhythm, meter=4) {
  if(!rhythm?.bpm || !frames.length) return null;
  const period=60/rhythm.bpm, offset=((rhythm.offset%period)+period)%period;
  const boundaries=[0];
  for(let t=offset;t<duration;t+=period) if(t>0.04) boundaries.push(t);
  boundaries.push(duration);
  const templates=TEMPLATES.filter(t=>["","m","7","maj7","m7"].includes(t.suffix));
  const states=[null,...templates], emissions=[];
  let cursor=0;
  for(let k=0;k<boundaries.length-1;k++) {
    const start=boundaries[k], end=boundaries[k+1], chroma=new Float64Array(12);
    let count=0, loud=0;
    while(cursor<frames.length && frames[cursor].time<end) {
      const f=frames[cursor++];
      if(f.time<start || f.db < -55) continue;
      count++; loud+=f.db;
      for(let p=0;p<12;p++) chroma[p]+=Math.sqrt(Math.max(0,f.chroma[p]||0));
    }
    const norm=Math.sqrt(chroma.reduce((s,x)=>s+x*x,0));
    emissions.push(states.map(t=>{
      if(!count || !norm) return t ? -10 : 0;
      if(!t) return 0.78;
      let dot=0;
      for(const p of t.notes) dot+=chroma[p];
      return dot/(norm*Math.sqrt(t.notes.length)) - (t.notes.length>3?0.035:0);
    }));
  }
  let prev=emissions[0].slice(), back=[];
  for(let k=1;k<emissions.length;k++) {
    const links=[], next=states.map((_,j)=>{
      let best=-Infinity, which=0;
      for(let i=0;i<states.length;i++) {
        const score=prev[i]-(i===j?0:0.13);
        if(score>best){best=score;which=i;}
      }
      links[j]=which;
      return best+emissions[k][j];
    });
    back.push(links);prev=next;
  }
  let state=prev.indexOf(Math.max(...prev)), path=[state];
  for(let k=back.length-1;k>=0;k--){state=back[k][state];path.push(state);}
  path.reverse();
  const segments=[];
  for(let k=0;k<path.length;k++){
    const id=states[path[k]]?.id ?? "N", start=boundaries[k], end=boundaries[k+1];
    if(segments.at(-1)?.id===id) {
      segments.at(-1).end=end; segments.at(-1).duration=end-segments.at(-1).start;
    } else segments.push({id,start,end,duration:end-start});
  }
  return {segments, beats:boundaries.slice(1,-1), meter};
}

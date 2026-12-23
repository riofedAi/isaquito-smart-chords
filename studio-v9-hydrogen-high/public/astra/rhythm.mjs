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

// V9 dynamic-programming beat tracking and harmonic + accent downbeat/meter estimation.
export function trackBeatsAndMeter(pcm, sampleRate, baseRhythm, frames = []) {
  const duration = pcm.length / sampleRate;
  if (!baseRhythm?.bpm || duration < 1.0) {
    return { beats: [], meter: null, offset: baseRhythm?.offset ?? 0, bpm: baseRhythm?.bpm ?? null };
  }

  const targetPeriod = 60 / baseRhythm.bpm;
  // 10 ms resolution envelope combining low-band onset energy + broadband flux + chroma change
  const hopSec = 0.01;
  const hop = Math.round(sampleRate * hopSec);
  const win = Math.round(sampleRate * 0.025);
  const nEnv = Math.floor(pcm.length / hop);
  if (nEnv < 20) {
    return { beats: [], meter: null, offset: baseRhythm.offset ?? 0, bpm: baseRhythm.bpm };
  }

  const lowE = new Float64Array(nEnv);
  const fullE = new Float64Array(nEnv);
  // Simple 1-pole lowpass (~160 Hz) for bass/kick onset energy
  const alpha = Math.min(0.5, (2 * Math.PI * 160) / sampleRate);
  let lp = 0;
  let lpIdx = 0;
  for (let k = 0; k < nEnv; k++) {
    const start = k * hop;
    const end = Math.min(pcm.length, start + win);
    let sumFull = 0;
    let sumLow = 0;
    for (let j = lpIdx; j < end; j++) {
      lp += alpha * (pcm[j] - lp);
      if (j >= start) {
        sumLow += lp * lp;
        sumFull += pcm[j] * pcm[j];
      }
    }
    lpIdx = end;
    const cnt = Math.max(1, end - start);
    lowE[k] = Math.log1p(120 * Math.sqrt(sumLow / cnt));
    fullE[k] = Math.log1p(120 * Math.sqrt(sumFull / cnt));
  }

  const onset = new Float64Array(nEnv);
  const lowOnset = new Float64Array(nEnv);
  lowOnset[0] = 0.5 * lowE[0];
  onset[0] = 0.65 * lowOnset[0] + 0.35 * (0.5 * fullE[0]);
  for (let k = 1; k < nEnv; k++) {
    const dl = Math.max(0, lowE[k] - lowE[k - 1]);
    const df = Math.max(0, fullE[k] - fullE[k - 1]);
    lowOnset[k] = dl;
    onset[k] = 0.65 * dl + 0.35 * df;
  }

  // Add harmonic chroma flux from 10 Hz frames if provided
  if (frames.length > 2) {
    const frameFlux = new Float64Array(frames.length);
    for (let f = 1; f < frames.length; f++) {
      const a = frames[f - 1].chroma;
      const b = frames[f].chroma;
      if (!a || !b) continue;
      let diff = 0;
      for (let p = 0; p < 12; p++) diff += Math.abs(b[p] - a[p]);
      frameFlux[f] = diff / 12;
    }
    for (let k = 0; k < nEnv; k++) {
      const t = k * hopSec;
      const fi = Math.min(frames.length - 1, Math.max(0, Math.round(t * 10)));
      onset[k] += 0.35 * frameFlux[fi];
    }
  }

  // Smooth onset curve slightly with Gaussian (±20 ms)
  const smooth = new Float64Array(nEnv);
  for (let k = 0; k < nEnv; k++) {
    let s = 0;
    for (let d = -2; d <= 2; d++) {
      const idx = k + d;
      if (idx >= 0 && idx < nEnv) s += onset[idx] * Math.exp(-0.5 * d * d);
    }
    smooth[k] = s;
  }

  // Normalize smooth onset
  const meanOnset = smooth.reduce((a, b) => a + b, 0) / nEnv || 1;
  for (let k = 0; k < nEnv; k++) smooth[k] /= meanOnset;

  // Measure whether track has steady tempo vs variable tempo by testing phase variance
  const periodFrames = targetPeriod / hopSec;
  const minLag = Math.max(12, Math.round(periodFrames * 0.72));
  const maxLag = Math.min(nEnv - 1, Math.round(periodFrames * 1.38));

  // DP beat tracker (Ellis-inspired with gentle global-tempo anchor)
  const score = new Float64Array(nEnv);
  const back = new Int32Array(nEnv).fill(-1);
  const prevLag = new Float64Array(nEnv).fill(periodFrames);

  for (let k = 0; k < nEnv; k++) {
    const anchorPenalty =
      k < maxLag * 1.5
        ? 0
        : -999;
    score[k] = smooth[k] + (k < maxLag * 1.5 ? 0 : anchorPenalty * 0);
    if (k < minLag) continue;

    let best = -Infinity;
    let bestPrev = -1;
    let bestDt = periodFrames;
    const jStart = Math.max(0, k - maxLag);
    const jEnd = Math.max(0, k - minLag);
    for (let j = jStart; j <= jEnd; j++) {
      const dt = k - j;
      const ratioGlobal = Math.log(dt / periodFrames);
      const ratioLocal = Math.log(dt / prevLag[j]);
      const penalty = 18 * ratioLocal * ratioLocal + 5.5 * ratioGlobal * ratioGlobal;
      const cand = score[j] - penalty;
      if (cand > best) {
        best = cand;
        bestPrev = j;
        bestDt = dt;
      }
    }
    if (bestPrev >= 0 && best > 0) {
      score[k] = smooth[k] + best;
      back[k] = bestPrev;
      prevLag[k] = 0.7 * bestDt + 0.3 * prevLag[bestPrev];
    }
  }

  // Pick best end beat in final 1.8 * targetPeriod
  const tailStart = Math.max(0, nEnv - Math.round(periodFrames * 1.8));
  let endIdx = tailStart;
  for (let k = tailStart + 1; k < nEnv; k++) {
    if (score[k] > score[endIdx]) endIdx = k;
  }

  const rawBeats = [];
  for (let cur = endIdx; cur >= 0; cur = back[cur]) {
    rawBeats.push(cur * hopSec);
  }
  rawBeats.reverse();

  // Fill leading/trailing beats if DP started late or stopped early
  while (rawBeats.length && rawBeats[0] > targetPeriod * 0.85) {
    const first = rawBeats[0];
    const step = rawBeats.length >= 2 ? rawBeats[1] - rawBeats[0] : targetPeriod;
    const prevT = first - Math.max(targetPeriod * 0.72, Math.min(targetPeriod * 1.38, step));
    if (prevT < -0.025) break;
    rawBeats.unshift(Math.max(0, prevT));
  }
  while (rawBeats.length && duration - rawBeats[rawBeats.length - 1] > targetPeriod * 0.85) {
    const last = rawBeats[rawBeats.length - 1];
    const step =
      rawBeats.length >= 2
        ? rawBeats[rawBeats.length - 1] - rawBeats[rawBeats.length - 2]
        : targetPeriod;
    const nextT = last + Math.max(targetPeriod * 0.72, Math.min(targetPeriod * 1.38, step));
    if (nextT >= duration - 0.02) break;
    rawBeats.push(nextT);
  }

  // Fallback to constant grid if DP failed to track reasonably
  let beats = rawBeats;
  if (beats.length < 4) {
    beats = [];
    for (let t = baseRhythm.offset || 0; t < duration - 0.02; t += targetPeriod) {
      beats.push(t);
    }
  }

  // Compute median local BPM
  const diffs = [];
  for (let i = 1; i < beats.length; i++) diffs.push(beats[i] - beats[i - 1]);
  diffs.sort((a, b) => a - b);
  const medianPeriod = diffs.length ? diffs[Math.floor(diffs.length / 2)] : targetPeriod;
  const localBpm = +(60 / medianPeriod).toFixed(2);

  // Downbeat & Meter (3/4 vs 4/4) detection using harmonic change + low-end accent
  if (beats.length < 8) {
    return {
      beats,
      meter: null,
      offset: +(beats[0] ?? baseRhythm.offset ?? 0).toFixed(4),
      bpm: localBpm,
    };
  }

  const beatStrength = beats.map((t, idx) => {
    const k0 = Math.max(0, Math.round((t - 0.03) / hopSec));
    const k1 = Math.min(nEnv - 1, Math.round((t + 0.09) / hopSec));
    let lowPeak = 0;
    let fullPeak = 0;
    for (let k = k0; k <= k1; k++) {
      lowPeak = Math.max(lowPeak, lowOnset[k]);
      fullPeak = Math.max(fullPeak, smooth[k]);
    }

    // Harmonic change across beat t (compare before vs after)
    let harmChange = 0;
    if (frames.length > 4) {
      const pre = new Float64Array(12);
      const post = new Float64Array(12);
      let cPre = 0;
      let cPost = 0;
      const winPre = Math.min(0.35, (t - (beats[idx - 1] ?? Math.max(0, t - medianPeriod))) * 0.8);
      const winPost = Math.min(0.45, ((beats[idx + 1] ?? Math.min(duration, t + medianPeriod)) - t) * 0.8);
      for (const f of frames) {
        if (!f.chroma || f.db < -54) continue;
        if (f.time >= t - winPre && f.time < t - 0.02) {
          cPre++;
          for (let p = 0; p < 12; p++) pre[p] += f.chroma[p];
        } else if (f.time >= t + 0.02 && f.time < t + winPost) {
          cPost++;
          for (let p = 0; p < 12; p++) post[p] += f.chroma[p];
        }
      }
      if (idx === 0 && cPost > 0) {
        // Track entry at t ≈ 0 is a strong harmonic onset
        harmChange = 0.75;
      } else if (cPre > 0 && cPost > 0) {
        let dot = 0;
        let nA = 0;
        let nB = 0;
        for (let p = 0; p < 12; p++) {
          dot += pre[p] * post[p];
          nA += pre[p] * pre[p];
          nB += post[p] * post[p];
        }
        const cos = nA > 0 && nB > 0 ? dot / Math.sqrt(nA * nB) : 1;
        harmChange = Math.max(0, 1 - cos);
      }
    }

    return 0.45 * lowPeak + 0.20 * fullPeak + 1.15 * harmChange;
  });

  function evaluateMeter(m) {
    const phaseMeans = Array.from({ length: m }, (_, phase) => {
      const vals = beatStrength.filter((_, i) => i % m === phase);
      return vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    });
    const avg = phaseMeans.reduce((a, b) => a + b, 0) / m || 1;
    let bestPhase = 0;
    for (let p = 1; p < m; p++) {
      if (phaseMeans[p] > phaseMeans[bestPhase]) bestPhase = p;
    }
    const ratio = phaseMeans[bestPhase] / avg;
    // Periodicity score: compare lag-m autocorrelation of beatStrength
    let ac = 0;
    let norm = 0;
    for (let i = 0; i < beatStrength.length; i++) {
      const v = beatStrength[i] - avg;
      norm += v * v;
      if (i >= m) ac += v * (beatStrength[i - m] - avg);
    }
    const acNorm = norm > 1e-9 ? ac / norm : 0;
    return { meter: m, bestPhase, ratio, acNorm, phaseMeans };
  }

  const m3 = evaluateMeter(3);
  const m4 = evaluateMeter(4);

  let chosen = null;
  if (Math.max(m3.ratio, m4.ratio) >= 1.07) {
    const score3 = m3.ratio + 0.35 * m3.acNorm;
    const score4 = m4.ratio + 0.35 * m4.acNorm;
    chosen = score3 > score4 * 1.03 ? m3 : m4;
  }

  // Align beats so beats[0] starts on the first detected downbeat if confident
  let alignedBeats = beats;
  if (chosen && chosen.bestPhase > 0 && chosen.bestPhase < beats.length - chosen.meter) {
    alignedBeats = beats.slice(chosen.bestPhase);
  }

  return {
    beats: alignedBeats,
    meter: chosen ? chosen.meter : null,
    offset: +(alignedBeats[0] ?? baseRhythm.offset ?? 0).toFixed(4),
    bpm: localBpm,
  };
}

import {readFileSync,writeFileSync} from 'node:fs';
import {run} from '../public/astra/v4.mjs';
import {estimateRhythm} from '../public/astra/rhythm.mjs';
import {render,chart} from './demo.mjs';
const read=f=>readFileSync(f,'utf8').trim().split(/\r?\n/).filter(x=>x&&!x.startsWith('#'));
const pcm=f=>{const b=readFileSync(f);return new Float32Array(b.buffer,b.byteOffset,b.length/4)};
const round=x=>Math.round(x*1000)/1000;
function timing(ref,pred,tol=.07){
 if(!ref.length)return null;
 const errors=[];let i=0;
 for(const t of ref){while(pred[i]<t-tol)i++;if(Math.abs(pred[i]-t)<=tol)errors.push(Math.abs(pred[i++]-t))}
 return {matched:errors.length,reference:ref.length,predicted:pred.length,F1:round(2*errors.length/(ref.length+pred.length)),maeMs:errors.length?round(1000*errors.reduce((a,b)=>a+b,0)/errors.length):null};
}
const root=s=>s.match(/^[A-G]#?/)?.[0]??s;
function evaluate(audio,labels=[],beats=[],bars=[],bpm=null){
 const {profiles,rhythm,duration,key}=run(audio);
 const out={duration:round(duration),key,rhythm,profiles:{}};
 for(const [name,segs] of Object.entries(profiles)){
  const m=out.profiles[name]={segments:segs.length,coverage:round(segs.reduce((v,s)=>v+(s.id==='N'?0:s.duration),0)/duration)};
  if(labels.length){
   let chord=0,r=0,total=0;
   for(const [a,b,id] of labels){total+=b-a;
    for(const s of segs){const dt=Math.max(0,Math.min(b,s.end)-Math.max(a,s.start));if(s.id===id)chord+=dt;if(root(s.id)===root(id))r+=dt}
   }
   Object.assign(m,{chord:round(chord/total),root:round(r/total),changes:timing(labels.slice(1).filter((l,i)=>l[2]!==labels[i][2]).map(x=>x[0]),segs.slice(1).map(s=>s.start),.2)});
  }
 }
 function clock({bpm:rate,offset}){
  const ts=[],bs=[];
  if(rate)for(let i=-4;offset+i*60/rate<duration;i++){const t=offset+i*60/rate;if(t>=0){ts.push(t);if(i%4===0)bs.push(t)}}
  return {bpm:rate,errorBpm:bpm&&rate?round(Math.abs(rate-bpm)):null,beats:timing(beats,ts),downbeats:timing(bars,bs)};
 }
 if(beats.length)out.timing={v4:clock(rhythm),legacy:clock(estimateRhythm(audio,48000))};
 return out;
}
const [lib,lab,mad,beat,ref]=process.argv.slice(2);
const b=read(beat).map(l=>l.split(/\s+/).map(Number));
const report={letItBe:evaluate(pcm(lib),read(lab).slice(1).map(l=>{const [a,b,c]=l.replaceAll('"','').split(';');return [+a,+b,c]})),madmom:evaluate(pcm(mad),[],b.map(x=>x[0]),b.filter(x=>x[1]===1).map(x=>x[0]),87.5),refais:evaluate(pcm(ref)),horizons:evaluate(render(),chart.map((s,i)=>[2*i,2*i+2,s]),Array.from({length:128},(_,i)=>i/2),chart.map((_,i)=>i*2),120)};
writeFileSync('tests/report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));

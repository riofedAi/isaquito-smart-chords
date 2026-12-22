import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { TEMPLATES } from "./public/astra/dsp.mjs";
import { chordnetLabel } from "./chordnet-label.mjs";
// Manifest entries: {name, category, pcm, reference?, format?, swaram?, chordnet?}.
// PCM is mono 48 kHz float32 LE. External predictions are optional archived JSON.
const [manifest, output="reports"] = process.argv.slice(2);
if (!manifest) throw Error("Usage : node bench-v92.mjs manifest.json [reports]");
fs.mkdirSync(output,{recursive:true});
const entries=JSON.parse(fs.readFileSync(manifest,"utf8"));
const dict=new Map(TEMPLATES.map(t=>[t.id,t]));
const flats={Cb:"B",Db:"C#",Eb:"D#",Fb:"E",Gb:"F#",Ab:"G#",Bb:"A#", "E#":"F","B#":"C"};
const normRoot=r=>flats[r]??r;
function label(raw) {
  const [body,rawBass]=raw.split("/"), [r,q="maj"]=body.split(":");
  if (r==="N" || r==="X") return {id:r,root:null,bass:null};
  const root=normRoot(r), bass=rawBass?normRoot(rawBass):null;
  const suffix={maj:"",min:"m",min7:"m7",hdim7:"m7b5",dim:"dim",aug:"aug",
    "7":"7",maj7:"maj7",sus4:"sus4",sus2:"sus2",maj6:"6",min6:"m6",
    "9":"9",maj9:"maj9",min9:"m9"}[q];
  // Unknown qualities retain their identity and count as strict errors.
  return {id:root+(suffix??(":"+q))+(bass?"/"+bass:""),root,bass};
}
function readRef(entry) {
  if (!entry.reference) return [];
  const lines=fs.readFileSync(entry.reference,"utf8").trim().split(/\r?\n/).slice(1);
  return lines.map(line=>{
    const [a,b,c]=line.replaceAll('"',"").split(";");
    return {start:+a,end:+b,...label(c)};
  }).filter(s=>s.end>s.start && s.id!=="X");
}
function normalize(s) {
  const id=s.id??"N", root=id.match(/^[A-G]#?/)?.[0]??null;
  return {...s,id,root,bass:s.bass??id.split("/")[1]??null};
}
function same(t,p) {return t.id.split("/")[0]===p.id.split("/")[0] && (!t.bass || t.bass===p.bass);}
function measure(truth,pred) {
  let total=0,rootTime=0,rootHit=0,exact=0,tp=0,fp=0,fn=0,bassTime=0,bassHit=0,covered=0;
  for(const t of truth) for(const p of pred) {
    const d=Math.max(0,Math.min(t.end,p.end)-Math.max(t.start,p.start));
    if(!d)continue;
    total+=d;
    if(p.id!=="N")covered+=d;
    if(t.root){rootTime+=d;if(t.root===p.root)rootHit+=d;}
    const ok=same(t,p);
    if(ok)exact+=d;
    if(t.root && ok)tp+=d;
    else {if(p.root)fp+=d;if(t.root)fn+=d;}
    if(t.bass){bassTime+=d;if(t.bass===p.bass)bassHit+=d;}
  }
  const changes=a=>a.filter((s,i)=>i && s.id!==a[i-1].id).map(s=>s.start);
  const ref=changes(truth), hyp=changes(pred);
  let k=0,hits=0,delay=0;
  for(const t of ref){while(k<hyp.length && hyp[k]<t-.2)k++;
    if(k<hyp.length && hyp[k]<=t+.2){delay+=hyp[k++]-t;hits++;}}
  const ratio=(a,b)=>b?a/b:null;
  return {annotatedSeconds:total,root:ratio(rootHit,rootTime),exact:ratio(exact,total),
    precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),F1:ratio(2*tp,2*tp+fp+fn),
    bass:ratio(bassHit,bassTime),bassSeconds:bassTime,coverage:ratio(covered,total),
    boundaryF1:ratio(2*hits,ref.length+hyp.length),falseChanges:hyp.length-hits,
    missedChanges:ref.length-hits,meanSignedDelayMs:hits?1000*delay/hits:null};
}
function csvCell(x){return '"'+String(x??"").replaceAll('"','""')+'"';}
function timeline(series, divergentOnly=false) {
  const keys=Object.keys(series), bounds=[...new Set(keys.flatMap(k=>series[k].flatMap(s=>[s.start,s.end])))].sort((a,b)=>a-b);
  const cursor=Object.fromEntries(keys.map(k=>[k,0]));
  const lines=[["start","end",...keys].map(csvCell).join(";")];
  for(let i=0;i+1<bounds.length;i++){
    const a=bounds[i],b=bounds[i+1]; if(b-a<1e-8)continue;
    const row=[a,b];
    for(const k of keys){const arr=series[k];while(cursor[k]<arr.length && arr[cursor[k]].end<=a+1e-9)cursor[k]++;
      const s=arr[cursor[k]];row.push(s && s.start<=a+1e-9 && s.end>a?s.id:"");}
    const roots=row.slice(2).filter(Boolean).map(x=>x.match(/^[A-G]#?/)?.[0]??x);
    if(!divergentOnly || new Set(row.slice(2).filter(Boolean)).size>1) lines.push(row.map(csvCell).join(";"));
  }
  return lines.join("\n");
}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"astra92-")), rows=[];
try {
  for(const entry of entries){
    console.log("Analyse",entry.name);
    const series={}, resources={};
    for(const engine of ["v51","v8","v9","v91","v92"]){
      const dest=path.join(tmp,engine+".json");
      const p=spawnSync(process.execPath,["bench-worker.mjs",engine,entry.pcm,dest],{encoding:"utf8",maxBuffer:10e6});
      if(p.status!==0)throw Error(p.stderr||p.error?.message||"worker failed");
      const r=JSON.parse(fs.readFileSync(dest,"utf8"));
      series[engine]=r.segments.map(normalize);
      resources[engine]={wallMs:r.wallMs,cpuMs:r.cpuMs,peakMiB:r.peakMiB};
      if(r.expert) series[engine==="v91"?"expert91":"expert92"]=r.expert.map(normalize);
    }
    const truth=readRef(entry);
    if(truth.length)series.reference=truth;
    if(entry.swaram){
      const x=JSON.parse(fs.readFileSync(entry.swaram,"utf8")).chords;
      series.swaram=x.map((s,i)=>normalize({id:s.chord,start:s.time,end:x[i+1]?.time??s.time+s.duration}));
    }
    if(entry.chordnet){
      const x=JSON.parse(fs.readFileSync(entry.chordnet,"utf8")).events;
      series.chordnet=x.map(s=>normalize({id:chordnetLabel(s.id),start:s.start,end:s.end}));
    }
    const scores={};
    if(truth.length)for(const [k,v] of Object.entries(series))if(k!=="reference")scores[k]=measure(truth,v);
    const sha256=createHash("sha256").update(fs.readFileSync(entry.pcm)).digest("hex");
    rows.push({name:entry.name,category:entry.category,pcmSha256:sha256,resources,scores,
      reference:truth.length?"annotation externe":"aucune",external:Object.keys(series).filter(k=>["swaram","chordnet"].includes(k))});
    fs.writeFileSync(path.join(output,entry.name+".csv"),timeline(series));
    fs.writeFileSync(path.join(output,entry.name+"-divergences.csv"),timeline(series,true));
  }
  fs.writeFileSync(path.join(output,"summary.json"),JSON.stringify({machine:{platform:process.platform,arch:process.arch,node:process.version,
    cpu:os.cpus()[0]?.model},rows},null,2));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}

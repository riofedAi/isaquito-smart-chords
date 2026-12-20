import { beatChords } from "../public/astra/rhythm.mjs";
import { decode } from "../public/astra/studio.mjs";
import { ChordEngine, ChordStabilizer } from "../public/astra/dsp.mjs";
const $=id=>document.getElementById(id), audio=$("audio");
let worker, url, result, segments=[], rhythm, A=null, B=null, looping=false;
let context, stream, liveTimer;
function status(s){$("status").textContent=s;}
function stopMic(){
  clearInterval(liveTimer); stream?.getTracks().forEach(t=>t.stop());
  context?.close(); context=null; stream=null; $("live").hidden=true;
}
$("stopMic").onclick=stopMic;
$("mic").onclick=async()=>{
  stopMic(); audio.pause();
  try {
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    context=new AudioContext(); await context.resume();
    const analyser=context.createAnalyser(); analyser.fftSize=8192;
    context.createMediaStreamSource(stream).connect(analyser);
    const engine=new ChordEngine({sampleRate:context.sampleRate}), stable=new ChordStabilizer(3,4);
    const samples=new Float32Array(8192); $("live").hidden=false;
    liveTimer=setInterval(()=>{
      analyser.getFloatTimeDomainData(samples);
      const chord=stable.update(engine.analyze(samples));
      $("liveChord").textContent=chord?.id??"—";
    },100);
    status("Microphone actif.");
  } catch(e){stopMic();status("Microphone indisponible. Autorisez-le sur localhost ou HTTPS.");}
};
async function load(file){
  if(!file) return;
  stopMic(); audio.pause(); worker?.terminate();
  if(file.size>120*1024*1024){status("Limite de 120 Mo dépassée.");return;}
  $("progress").hidden=false; $("progress").value=0; status("Décodage…");
  try {
    const ctx=new OfflineAudioContext(1,1,48000);
    const buf=await ctx.decodeAudioData(await file.arrayBuffer());
    if(buf.duration>900 || !buf.length) throw Error("Audio vide ou supérieur à 15 minutes.");
    const samples=new Float32Array(buf.length);
    for(let c=0;c<buf.numberOfChannels;c++){
      const ch=buf.getChannelData(c);
      for(let i=0;i<samples.length;i++) samples[i]+=ch[i]/buf.numberOfChannels;
    }
    status("Analyse harmonique et rythmique…");
    worker=new Worker("./worker.mjs",{type:"module"});
    worker.onerror=()=>{status("Erreur du moteur audio.");$("progress").hidden=true;};
    worker.onmessage=({data})=>{
      if(data.error){status(data.error);$("progress").hidden=true;worker.terminate();return;}
      if(!data.result){$("progress").value=data.progress;return;}
      result=data.result; rhythm=result.rhythm; worker.terminate();
      if(url) URL.revokeObjectURL(url);
      url=URL.createObjectURL(file); audio.src=url;
      $("title").textContent=file.name; $("studio").hidden=false;
      $("bpm").value=rhythm.bpm??""; $("offset").value=rhythm.offset??0;
      A=B=null;looping=false; updateLoop();
      regrid(); $("progress").hidden=true;status("Analyse terminée.");
    };
    worker.postMessage({samples,sr:buf.sampleRate},[samples.buffer]);
  } catch(e){$("progress").hidden=true;status("Impossible de lire ce fichier : "+e.message);}
}
$("file").onchange=e=>load(e.target.files[0]);
for(const ev of ["dragenter","dragover"]) $("drop").addEventListener(ev,e=>{e.preventDefault();$("drop").classList.add("over");});
for(const ev of ["dragleave","drop"]) $("drop").addEventListener(ev,e=>{e.preventDefault();$("drop").classList.remove("over");if(ev==="drop")load(e.dataTransfer.files[0]);});
function current(t){return segments.findLast(s=>s.start<=t && t<s.end);}
function render(){
  const t=audio.currentTime||0, s=current(t), i=segments.indexOf(s);
  $("chord").textContent=s?.id==="N"?"—":s?.id??"—";
  $("next").textContent=segments[i+1]?"Suivant : "+segments[i+1].id:"";
  document.querySelectorAll(".beat").forEach(b=>b.classList.toggle("active",t>=+b.dataset.start && t<+b.dataset.end));
  if(looping && B!==null && t>=B) audio.currentTime=A;
}
function regrid(){
  if(!result)return;
  const bpm=Number($("bpm").value), offset=Number($("offset").value), meter=Number($("meter").value);
  const mode=$("mode").value;
  const selected=mode==="beat" ? null : decode(result.frames,48000,result.duration,mode);
  if(bpm<40 || bpm>240 || offset<0 || offset>=result.duration){
    segments=selected??result.segments; $("grid").replaceChildren();
    $("coverage").textContent=(100*segments.reduce((a,s)=>a+(s.id==="N"?0:s.duration),0)/result.duration).toFixed(1)+" % couverts";
    render(); return;
  }
  rhythm={...rhythm,bpm,offset};
  const grid=beatChords(result.frames,result.duration,rhythm,meter);
  segments=selected??grid?.segments??result.segments;
  const covered=segments.reduce((a,s)=>a+(s.id==="N"?0:s.duration),0);
  $("coverage").textContent=(100*covered/result.duration).toFixed(1)+" % couverts";
  const root=$("grid");root.replaceChildren();
  const period=60/bpm, phase=((offset%period)+period)%period;
  const times=[0];
  for(let t=phase;t<result.duration;t+=period)if(t>0.04)times.push(t);
  times.push(result.duration);
  let bar, lastBar=null;
  for(let i=0;i<times.length-1;i++){
    const start=times[i],end=times[i+1];
    const beat=Math.floor((start+0.001-offset)/period), barIndex=Math.floor(beat/meter);
    if(barIndex!==lastBar || !bar){
      bar=document.createElement("section");bar.className="bar";
      const title=document.createElement("small");title.textContent=barIndex<0?"Anacrouse":"Mesure "+(barIndex+1);
      bar.append(title,document.createElement("div"));root.append(bar);lastBar=barIndex;
    }
    const b=document.createElement("button");b.className="beat";
    b.dataset.start=start;b.dataset.end=end;
    const num=document.createElement("small");num.textContent=String(((beat%meter)+meter)%meter+1);
    b.append(num,document.createTextNode(current((start+end)/2)?.id??"N"));
    b.onclick=()=>{audio.currentTime=start;render();};
    bar.lastElementChild.append(b);
  }
  render();
}
$("regrid").onclick=regrid;
$("mode").onchange=regrid;
$("speed").onchange=()=>audio.playbackRate=Number($("speed").value);
$("back").onclick=()=>audio.currentTime=Math.max(0,audio.currentTime-5);
$("forward").onclick=()=>audio.currentTime=Math.min(audio.duration||0,audio.currentTime+5);
audio.ontimeupdate=render; audio.onseeked=render;
function updateLoop(){$("loop").textContent=looping?"Boucle activée":"Boucle désactivée";
  $("loopInfo").textContent="A : "+(A?.toFixed(2)??"—")+" · B : "+(B?.toFixed(2)??"—");}
$("a").onclick=()=>{A=audio.currentTime;if(B!==null&&B<=A){B=null;looping=false;}updateLoop();};
$("b").onclick=()=>{B=audio.currentTime;if(A===null||B<=A){B=null;status("Placez A avant B.");}updateLoop();};
$("loop").onclick=()=>{looping=!looping&&A!==null&&B!==null;if(looping)audio.currentTime=A;updateLoop();};
$("export").onclick=()=>{
  if(!result)return;
  const blob=new Blob([JSON.stringify({rhythm,mode:$("mode").value,segments,duration:result.duration},null,2)],{type:"application/json"});
  const u=URL.createObjectURL(blob), a=document.createElement("a");a.href=u;a.download="isaquito-grille.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
};
window.addEventListener("pagehide",()=>{stopMic();worker?.terminate();if(url)URL.revokeObjectURL(url);});

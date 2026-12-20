import {NOTES} from "../public/astra/dsp.mjs";
import {drawInstrument} from "./instrument.mjs";
const $=id=>document.getElementById(id),audio=$("audio");
let result,url,worker,micWorker,ctx,stream,timer,mode="guitar",segments=[],bars=[],lastBar=null,lastChord=null;
let looping=false,loopStart=0,loopEnd=0,params={bpm:120,offset:0,meter:4},run=0;
const palette=[["#d8f3e6","#167755"],["#ffe3d4","#a74d2c"],["#dceaff","#315eac"],
 ["#f9ddec","#943d74"],["#d8eefb","#28698e"],["#fcebc9","#925d10"],
 ["#e8dcff","#6935aa"],["#d7f0ee","#21726d"],["#f7dfe2","#a23e55"],
 ["#e4e6ff","#4749a2"],["#f3e3c7","#855c22"],["#ddf1d1","#42722c"]];
function status(s){$("status").textContent=s;}
function stopMic(){
 clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());stream=null;
 if(ctx)void ctx.close();ctx=null;micWorker?.terminate();micWorker=null;$("live").hidden=true;
}
$("stop").onclick=stopMic;
$("mic").onclick=async()=>{
 stopMic();audio.pause();
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true});
  ctx=new AudioContext();await ctx.resume();
  const a=ctx.createAnalyser();a.fftSize=8192;ctx.createMediaStreamSource(stream).connect(a);
  micWorker=new Worker("./live.mjs",{type:"module"});
  micWorker.onmessage=({data})=>{$("liveChord").textContent=data.id&&data.id!=="N"?data.id:"—";};
  const samples=new Float32Array(8192);$("live").hidden=false;
  timer=setInterval(()=>{if(!micWorker||!ctx)return;a.getFloatTimeDomainData(samples);micWorker.postMessage({samples,rate:ctx.sampleRate});},120);
 }catch{stopMic();status("Micro indisponible. Utilisez HTTPS ou localhost et autorisez le microphone.");}
};
async function load(file){
 if(!file)return;
 const generation=++run;stopMic();audio.pause();worker?.terminate();
 if(file.size>120*1024*1024){status("Limite de 120 Mo dépassée.");return;}
 $("progress").hidden=false;$("progress").value=0;status("Décodage local…");
 try{
  const buf=await new OfflineAudioContext(1,1,48000).decodeAudioData(await file.arrayBuffer());
  if(generation!==run)return;
  if(buf.duration<.5||buf.duration>900)throw Error("Durée requise de 0,5 s à 15 min.");
  const pcm=new Float32Array(buf.length);
  for(let c=0;c<buf.numberOfChannels;c++){
   const ch=buf.getChannelData(c);for(let i=0;i<pcm.length;i++)pcm[i]+=ch[i]/buf.numberOfChannels;
  }
  status("Analyse locale des accords et du tempo…");
  worker=new Worker("./worker.mjs",{type:"module"});
  worker.onerror=()=>{status("Erreur du moteur.");$("progress").hidden=true;};
  worker.onmessage=({data})=>{
   if(generation!==run)return;
   if(data.error){status(data.error);$("progress").hidden=true;worker.terminate();return;}
   if(!data.result){$("progress").value=data.progress;return;}
   result=data.result;worker.terminate();if(url)URL.revokeObjectURL(url);
   url=URL.createObjectURL(file);audio.src=url;$("title").textContent=file.name;
   $("bpm").value=result.rhythm.bpm||120;$("offset").value=result.rhythm.offset||0;
   $("meter").value="4";$("workspace").hidden=false;$("progress").hidden=true;
   $("nowKey").textContent=result.key+" · "+(result.rhythm.bpm||"—")+" BPM estimés";
   looping=false;$("loop").textContent="Boucle désactivée";
   apply();status("Analyse terminée · tonalité estimée : "+result.key);
  };
  worker.postMessage(pcm,[pcm.buffer]);
 }catch(e){if(generation===run){$("progress").hidden=true;status("Import impossible : "+e.message);}}
}
$("file").onchange=e=>{void load(e.target.files[0]);e.target.value="";};
document.addEventListener("dragover",e=>e.preventDefault());
document.addEventListener("drop",e=>{e.preventDefault();void load(e.dataTransfer.files[0]);});
function root(id){return NOTES.indexOf(id.match(/^[A-G]#?/)?.[0]);}
function apply(){
 if(!result)return;
 const bpm=Number($("bpm").value), offset=Number($("offset").value),meter=Number($("meter").value);
 if(!Number.isFinite(bpm)||bpm<30||bpm>300||offset<0||offset>=result.duration){status("Tempo ou premier temps invalide.");return;}
 params={bpm,offset,meter};
 segments=result.profiles[$("model").value].map(s=>({...s}));
 if($("snap").checked){
  const period=60/bpm;
  for(let i=1;i<segments.length;i++){
   const old=segments[i].start, target=offset+Math.round((old-offset)/period)*period;
   if(Math.abs(target-old)<=.08 && target>segments[i-1].start+.02 && target<segments[i].end-.02){
    segments[i-1].end=target;segments[i].start=target;
   }
  }
 }
 segments.forEach(s=>s.duration=s.end-s.start);
 renderGrid();update(true);
}
$("apply").onclick=apply;$("model").onchange=apply;
function renderGrid(){
 const grid=$("grid");grid.replaceChildren();bars=[];lastBar=null;
 const {bpm,offset,meter}=params, period=60/bpm, length=period*meter, duration=result.duration;
 for(let n=Math.floor(-offset/length);offset+n*length<duration;n++){
  const a=Math.max(0,offset+n*length),b=Math.min(duration,offset+(n+1)*length);
  if(b<=a)continue;
  const el=document.createElement("div");el.className="measure";
  const label=document.createElement("small");label.textContent=n<0?"Anacrouse":"Mesure "+(n+1);
  const row=document.createElement("div");row.className="cells";row.style.display="flex";
  const hits=segments.filter(s=>s.end>a+1e-6&&s.start<b-1e-6);
  for(const s of hits){
   const start=Math.max(a,s.start),end=Math.min(b,s.end),button=document.createElement("button");
   button.className="cell";button.style.flex=(end-start)+" 1 0";const p=palette[root(s.id)]||["#eeedf3","#686479"];
   button.style.setProperty("--bg",p[0]);button.style.setProperty("--ink",p[1]);
   const name=document.createElement("b");name.textContent=s.id==="N"?"—":s.id;
   const sub=document.createElement("small");sub.textContent=(start-offset)/period>=0?"T"+(Math.floor(((start-offset)/period+1e-5)%meter)+1):"Début";
   button.append(name,sub);button.title=start.toFixed(2)+" – "+end.toFixed(2)+" s";
   button.dataset.start=start;button.dataset.end=end;button.onclick=()=>{looping=false;$("loop").textContent="Boucle désactivée";audio.currentTime=start;update(true);};
   row.append(button);
  }
  const ticks=document.createElement("div");ticks.className="beatline";
  for(let t=offset+n*length,k=0;k<meter;k++,t+=period){
   if(t<a-.001||t>=b-.001)continue;
   const beat=document.createElement("button");beat.textContent=String(k+1);
   beat.dataset.start=t;beat.dataset.end=Math.min(b,t+period);
   beat.title="Écouter le temps "+(k+1);beat.onclick=()=>{audio.currentTime=t;update(true);};
   ticks.append(beat);
  }
  el.append(label,row,ticks);grid.append(el);bars.push({a,b,el});
 }
}
function update(force=false){
 if(!result)return;
 let t=audio.currentTime||0;
 if(looping && t>=loopEnd){audio.currentTime=loopStart;t=loopStart;}
 const s=segments.find(x=>x.start<=t&&t<x.end),id=s?.id??"N";
 $("nowChord").textContent=id==="N"?"—":id;
 if(id!==lastChord){lastChord=id;$("current").textContent=id==="N"?"—":id;draw();}
 const n=bars.findIndex(b=>t>=b.a&&t<b.b);
 if(n!==lastBar||force){
  bars.forEach((b,i)=>{b.el.classList.toggle("active",i===n);
   if(i!==n)b.el.querySelectorAll(".current,.lit").forEach(c=>c.classList.remove("current","lit"));});
  if(n>=0 && $("follow").checked){
   const grid=$("grid"),el=bars[n].el;
   const top=el.offsetTop, bottom=top+el.offsetHeight;
   if(top<grid.scrollTop||bottom>grid.scrollTop+grid.clientHeight)grid.scrollTop=top;
  }
  lastBar=n;
 }
 const beat=Math.floor((t-params.offset)*params.bpm/60+1e-5);
 const bar=Math.floor(beat/params.meter)+1;
 $("position").textContent=(bar>0?"Mesure "+bar+" · temps "+((beat%params.meter+params.meter)%params.meter+1):"Anacrouse");
 $("nowPosition").textContent=$("position").textContent;
 document.querySelectorAll(".measure.active .cell").forEach(c=>c.classList.toggle("current",t>=+c.dataset.start&&t<+c.dataset.end));
 document.querySelectorAll(".measure.active .beatline button").forEach(c=>c.classList.toggle("lit",t>=+c.dataset.start&&t<+c.dataset.end));
}
function draw(){
 $("voicing").textContent=drawInstrument($("diagram"),lastChord??"N",mode,+$("angle").value);
}
$("guitar").onclick=()=>{mode="guitar";$("guitar").classList.add("chosen");$("piano").classList.remove("chosen");draw();};
$("piano").onclick=()=>{mode="piano";$("piano").classList.add("chosen");$("guitar").classList.remove("chosen");draw();};
$("angle").oninput=draw;
$("speed").onchange=()=>audio.playbackRate=+$("speed").value;
$("back").onclick=()=>{audio.currentTime=Math.max(0,audio.currentTime-5);update(true);};
$("forward").onclick=()=>{audio.currentTime=Math.min(audio.duration||0,audio.currentTime+5);update(true);};
$("loop").onclick=()=>{
 if(looping){looping=false;$("loop").textContent="Boucle désactivée";return;}
 const s=segments.find(s=>s.start<=audio.currentTime&&audio.currentTime<s.end);
 if(!s){status("Sélectionnez d’abord un accord.");return;}
 loopStart=s.start;loopEnd=s.end;looping=true;audio.currentTime=loopStart;$("loop").textContent="Boucler cet accord ✓";
};
function tick(){update();if(!audio.paused)requestAnimationFrame(tick);}
audio.onplay=()=>{stopMic();requestAnimationFrame(tick);};
audio.onseeked=()=>update(true);audio.ontimeupdate=()=>update();
$("export").onclick=()=>{
 if(!result)return;
 const blob=new Blob([JSON.stringify({version:result.version,key:result.key,...params,model:$("model").value,segments},null,2)],{type:"application/json"});
 const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="isaquito-grille.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
};
window.addEventListener("pagehide",()=>{stopMic();worker?.terminate();if(url)URL.revokeObjectURL(url);});

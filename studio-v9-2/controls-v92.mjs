import fs from "node:fs";
import {analyzeV92} from "./public/astra/v92.mjs";
import {TEMPLATES} from "./public/astra/dsp.mjs";
const dict=new Map(TEMPLATES.map(t=>[t.id,t]));
const cases=[
 ["A","piano seul",["C","Am","F","G"],1],
 ["B","guitare seule",["E","B","C#m","A"],1],
 ["C","guitare et voix synthÃ©tique",["G","D","Em","C"],1],
 ["D","piano et voix synthÃ©tique",["A#","D#","Gm","F"],1],
 ["E","voix basse percussion synthÃ©tiques",["B","F#","G#m","E"],1],
 ["F","ensemble synthÃ©tique",["C","F","Dm","G7"],1],
 ["G","arpÃ¨ges",["E","A","B","E"],1],
 ["H","suspensions et extensions",["Bsus4","B7","Emaj7","E"],1],
 ["I","bruit et rÃ©verbÃ©ration",["C","Am","F","G"],1],
 ["J","changements rapides",["B","Bsus4","B","E","F#","B"],.3]
];
const out=[];
for(const [category,description,progression,hold] of cases){
 const sr=48000, duration=progression.length*hold, pcm=new Float32Array(Math.round(sr*duration));
 let seed=123;const noise=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/2147483648-1};
 const truth=[];
 for(let c=0;c<progression.length;c++){
  const id=progression[c],t=dict.get(id); if(!t)throw Error("Accord absent "+id);
  truth.push({id,start:c*hold,end:(c+1)*hold});
  for(let j=0;j<Math.round(hold*sr);j++){
   const k=Math.round(c*hold*sr)+j;if(k>=pcm.length)continue;
   const sec=j/sr,env=Math.min(1,sec/.014,(hold-sec)/.025);
   let v=0;
   t.notes.forEach((n,i)=>{
    const midi=60+n, f=440*2**((midi-69)/12);
    const delay=category==="G"?i*.12:0, tt=sec-delay;
    if(tt<0)return;
    const decay=["A","B","G"].includes(category)?Math.exp(-tt*1.9):1;
    for(let h=1;h<=4;h++)v+=Math.sin(2*Math.PI*f*h*tt)*decay/(h*h*5);
   });
   const bf=440*2**((36+t.root-69)/12);
   v+=.20*Math.sin(2*Math.PI*bf*sec);
   if(["C","D","E","F"].includes(category)){
    const f=220*2**((c%3+2)/12);
    v+=.10*Math.sin(2*Math.PI*f*sec+.7*Math.sin(2*Math.PI*5*sec));
   }
   if(["E","F"].includes(category))v+=noise()*.12*Math.exp(-((sec*4)%1)*20);
   if(category==="I")v+=noise()*.035;
   pcm[k]+=v*env;
  }
 }
 if(category==="I")for(let i=pcm.length-1;i>=4800;i--)pcm[i]+=.25*pcm[i-4800];
 const res=analyzeV92(pcm),scores={};
 for(const [name,segments] of Object.entries(res.profiles)){
  let root=0,exact=0;
  for(const t of truth)for(const p of segments){
   const d=Math.max(0,Math.min(t.end,p.end)-Math.max(t.start,p.start));
   const tr=dict.get(t.id)?.root,pr=dict.get(p.id.split("/")[0])?.root;
   if(tr===pr)root+=d;if(t.id===p.id)exact+=d;
  }
  scores[name]={root:root/duration,exact:exact/duration};
 }
 out.push({category,description,duration,scores});
}
fs.writeFileSync("reports/controls-synthetic.json",JSON.stringify(out,null,2));
console.log("ContrÃ´les synthÃ©tiques Aâ€“J terminÃ©s");

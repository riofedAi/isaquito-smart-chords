import fs from "node:fs";
import {analyzeV92} from "./public/astra/v92.mjs";
import {chordnetLabel} from "./chordnet-label.mjs";
const [name,raw]=process.argv.slice(2);
if(!["refais-ma-vie","il-nous-appartient-tous"].includes(name)||!raw)
  throw Error("Usage : node cache-v92.mjs titre mono48k.f32");
const b=fs.readFileSync(raw), pcm=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
const x=analyzeV92(pcm);
const previous=JSON.parse(fs.readFileSync("public/bench/"+name+".json","utf8"));
const {chordmini,...historical}=previous.profiles;
const events=JSON.parse(fs.readFileSync("public/bench/chordnet-"+name+".json","utf8")).events;
const chordnet=events.map(e=>({...e,id:chordnetLabel(e.id),duration:e.end-e.start}));
fs.mkdirSync("public/data-v92",{recursive:true});
fs.writeFileSync("public/data-v92/"+name+".json",JSON.stringify({...previous,...x,
  profiles:{...historical,chordnet:chordnet,...x.profiles}}));

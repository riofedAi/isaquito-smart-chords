import { analyzeV8 } from './v8.mjs';
import { project, describe } from './v9.mjs';
import { triads } from './v4.mjs';
import { NOTES, TEMPLATES } from './dsp.mjs';
const dict = new Map(TEMPLATES.map(t=>[t.id,t]));
export function confirm(s, frames) {
  const base=s.structural, t=dict.get(s.id.split('/')[0]);
  if (!t || s.id===base) return s;
  const supported = fn => frames.length>=2 && frames.filter(fn).length>=Math.max(2,frames.length*.5);
  const persistent = n => supported(f=>f.tones.has(n));
  const bass=s.id.split('/')[1];
  const low=bass && supported(f=>f.low===NOTES.indexOf(bass));
  const conflict=describe(base).root!==s.root;
  const complete=t.notes.every(persistent);
  const aligned=complete && supported(f=>t.notes.filter(n=>f.tones.has(n)).length>=2);
  const change=aligned && (!conflict || supported(f=>f.low===t.root || (low && f.low===NOTES.indexOf(bass))));
  const id=change ? t.id+(low?'/'+bass:'') : base;
  if (id===s.id) return s;
  return {...s,id,...describe(id),bass:low?bass:null,status:'à vérifier',alternatives:[...new Set([s.id,...s.alternatives])].filter(v=>v!==id)};
}
export function analyzeV91(pcm,progress) {
  let short,long;
  const x=analyzeV8(pcm,progress,f=>short=f,f=>long=f);
  const old=project(x), p=old.profiles;
  const anchors=triads(short,x.duration,'context',true);
  const candidate=project({...x,profiles:{...x.profiles,v51:anchors}});
  const expert91=candidate.profiles.expert.map(s=>confirm(s,long.slice(Math.ceil(s.start*10),Math.ceil(s.end*10))));
  const v91=candidate.segments;
  return {...old,version:'9.1-rc',segments:v91,profiles:{...p,v91,expert91}};
}

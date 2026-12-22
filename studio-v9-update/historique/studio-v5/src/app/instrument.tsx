import {Guitar,Piano,Volume2} from 'lucide-react';
import {useState} from 'react';
export const names='C C# D D# E F F# G G# A A# B'.split(' ');
const french='Do Do♯ Ré Ré♯ Mi Fa Fa♯ Sol Sol♯ La La♯ Si'.split(' ');
const shapes:Record<string,string>={C:'x32010',D:'xx0232',E:'022100',F:'133211',G:'320003',A:'x02220',B:'x24442',Am:'x02210',Em:'022000',Dm:'xx0231',Bm:'x24432'};
export function parse(id:string){const root=id.match(/^[A-G]#?/)?.[0]||'N';return {pc:names.indexOf(root),suffix:id.slice(root.length)}}
export function shift(id:string,k:number,fr=false){const {pc,suffix}=parse(id);return pc<0?'—':(fr?french:names)[(pc+k+24)%12]+suffix}
let ctx:AudioContext|undefined;
function sound(keys:number[]){const a=ctx??=new AudioContext();void a.resume();keys.forEach((k,i)=>{const t=a.currentTime+i*.027,o=a.createOscillator(),g=a.createGain();o.type='triangle';o.frequency.value=440*2**((k-69)/12);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.11,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+1.9);o.connect(g).connect(a.destination);o.start(t);o.stop(t+2)})}
export default function Instrument({id,fr}:{id:string,fr:boolean}){
 const [piano,P]=useState(false);const {pc,suffix}=parse(id);const minor=/^m(?!aj)/.test(suffix),triad=names[pc]+(minor?'m':'');
 const fret=(pc+8)%12, shape=shapes[triad]|| (minor?'133111':'133211'), base=shapes[triad]?1:fret;
 const fingers:Record<string,string>={Am:'0002310'.slice(1),C:'032010',G:'210003',D:'000132',E:'023100',Em:'023000',A:'001230',Dm:'000231',F:'134211',Bm:'013421',B:'013331'};
 const keys=[0,minor?3:4,7].map(n=>48+pc+n);
 const guitar=shape.split('').flatMap((c,i)=>c==='x'?[]:[[40,45,50,55,59,64][i]+Number(c)+base-1]);
 return <aside className="card instrument"><div className="switch"><button className={!piano?'chosen':''} onClick={()=>P(false)}><Guitar/>Guitare</button><button className={piano?'chosen':''} onClick={()=>P(true)}><Piano/>Piano</button></div>
 {pc<0?<p>Aucun accord détecté</p>:<><div className="chordname"><strong>{shift(triad,0,fr)}</strong><button title="Écouter la triade" onClick={()=>sound(piano?keys:guitar)}><Volume2/></button></div><div className="quality">{french[pc]} {minor?'mineur':'majeur'}{id!==triad?' · simplifié':''}</div>
 {piano?<svg viewBox="0 0 282 180" aria-label="Touches du piano">{[0,2,4,5,7,9,11,12,14,16,17,19,21,23].map((n,i)=><rect key={n} x={1+i*20} y={22} width="20" height="132" rx="3" stroke="#aca9b9" fill={keys.includes(48+n)?'#8965fa':'white'}/>)}{[1,3,6,8,10,13,15,18,20,22].map((n,i)=><rect key={n} x={14+[0,1,3,4,5,7,8,10,11,12][i]*20} y={22} width="14" height="77" rx="2" fill={keys.includes(48+n)?'#754cf5':'#282538'}/>)}</svg>:<svg viewBox="0 0 220 201" aria-label={'Tablature '+shape}>
 {[0,1,2,3,4].map(i=><path key={i} d={`M30 ${32+i*34}h160`} stroke={i||base>1?'#b0adbd':'#302c40'} strokeWidth={i||base>1?1.4:5}/>)}
 {base>1&&<text x="12" y="55">{base}</text>}
 {shape.split('').map((c,i)=>{const x=30+i*32,y=15+Number(c)*34;return <g key={i}><path d={`M${x} 32v136`} stroke="#898697" strokeWidth={2-i*.2}/>{c==='0'?<circle cx={x} cy="13" r="4.5" fill="none" stroke="#443f53" strokeWidth="1.7"/>:c==='x'?<text x={x} y="18" fontSize="18">×</text>:<><circle cx={x} cy={y} r="12.5" fill="#7549ee"/><text x={x} y={y+4.5} fill="white">{(fingers[triad]||(minor?'134111':'134211'))[i]}</text></>}<text x={x} y="193" fill="#716c80">{'EADGBE'[i]}</text></g>})}</svg>}
 </>}</aside>
}

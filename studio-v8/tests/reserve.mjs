import fs from 'node:fs';
const voice=fs.readFileSync('/tmp/voice.wav');
const pcs='C C# D D# E F F# G G# A A# B'.split(' ');
const charts=[
 ['jazz','C maj','Dm9 G9 Cmaj9 C6/E Fmaj7 Dm7 G7/B Cmaj7',[110]],
 ['voix','G maj','G D/F# Em7 C G/B Am7 D7 G',[94]],
 ['rubato','A min','Am Fmaj7 Dm/F E7 Am/C Bm7b5 E7/G# Am',[68,75,83,95,91,81,77,64]],
 ['mix','F maj','Gm7 C9 Fmaj7/A Dm7 Gm9 C7/E F6 F',[116,120,119,127,122,126,117,108]]];
const intervals={'':[4,7],m:[3,7],6:[4,7,9],maj7:[4,7,11],7:[4,7,10],m7:[3,7,10],m7b5:[3,6,10],9:[4,7,10,14],maj9:[4,7,11,14],m9:[3,7,10,14]};
export function* reserve(){for(const [name,key,chart,tempo] of charts){
 let time=0,seed=31;const beats=[],truth=[];
 chart.split(' ').forEach((id,i)=>{const [ch,b]=id.split('/'),start=time;for(let j=0;j<4;j++){beats.push(time);time+=60/(tempo[i]||tempo[0]);}truth.push({id,bass:b||ch[0],start,end:time})});
 const pcm=new Float32Array(Math.round(time*48000));
 beats.forEach((start,i)=>{const s=truth[i>>2],len=(beats[i+1]??time)-start,root=pcs.indexOf(s.id[0]);
 const notes=[36+pcs.indexOf(s.bass),...[0,...intervals[s.id.split('/')[0].slice(1)]].map(x=>55+(root+5)%12+x)];
 for(let j=0;j<Math.floor(len*48000);j++){const t=j/48000,k=Math.floor(start*48000)+j;
 let y=0;for(const [q,m] of notes.entries()){const p=2*Math.PI*440*2**((m-69)/12)*t;y+=(q?.068:.14)*(Math.sin(p)+.32*Math.sin(2*p)+.13*Math.sin(3*p))*Math.exp(-t*(q?2.4:1.8))}
 y*=Math.min(1,t*250,(len-t)*80);
 seed=seed*16807%2147483647;y+=(seed/2147483647-.5)*Math.exp(-45*t)*(i%4===0?.65:.17)+Math.sin(370*t)*.18*Math.exp(-19*t);
 if(['mix','voix'].includes(name)&&i%2&&j<23316)y+=voice.readInt16LE(44+2*Math.floor(j/6))/65536;
 pcm[k]=y;
 }}); yield {name,key,truth,beats,pcm};}}

import {render,chart} from './demo.mjs';
import {run} from '../public/astra/v4.mjs';
import {writeFileSync} from 'node:fs';
const data=run(render());
data.profiles.score=chart.map((id,i)=>({id,start:i*2,end:i*2+2,duration:2}));
writeFileSync('src/app/demo.json',JSON.stringify(data));

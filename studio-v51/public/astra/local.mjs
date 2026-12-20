import {run} from './v4.mjs';
self.onmessage=({data})=>{try{self.postMessage({result:run(data,p=>self.postMessage({p}))})}catch(e){self.postMessage({error:String(e)})}};

import {parentPort,workerData} from "node:worker_threads";
import {analyzeV5} from "./public/astra/v5.mjs";
try {
 const bytes=workerData;
 const pcm=new Float32Array(bytes);
 for(const x of pcm)if(!Number.isFinite(x))throw Error("PCM non fini.");
 parentPort.postMessage({result:analyzeV5(pcm)});
}catch(e){parentPort.postMessage({error:String(e.message||e)});}

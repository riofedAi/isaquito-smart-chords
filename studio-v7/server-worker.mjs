import {parentPort,workerData} from "node:worker_threads";
import {analyzeV7} from "./public/astra/v7.mjs";
try {
 const bytes=workerData;
 const pcm=new Float32Array(bytes);
 for(const x of pcm)if(!Number.isFinite(x))throw Error("PCM non fini.");
 parentPort.postMessage({result:analyzeV7(pcm)});
}catch(e){parentPort.postMessage({error:String(e.message||e)});}

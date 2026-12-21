import {parentPort,workerData} from "node:worker_threads";
import {analyzeV8} from "./public/astra/v8.mjs";
try {
 const bytes=workerData;
 const pcm=new Float32Array(bytes);
 for(const x of pcm)if(!Number.isFinite(x))throw Error("PCM non fini.");
 parentPort.postMessage({result:analyzeV8(pcm)});
}catch(e){parentPort.postMessage({error:String(e.message||e)});}

import { analyzeV8 } from "./astra/v8.mjs";
self.onmessage=({data})=>{
  try {self.postMessage({result:analyzeV8(data,p=>self.postMessage({progress:p}))});}
  catch(e){self.postMessage({error:String(e.message||e)});}
};

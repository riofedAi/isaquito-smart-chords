import { analyzeV7 } from "./astra/v7.mjs";
self.onmessage=({data})=>{
  try {self.postMessage({result:analyzeV7(data,p=>self.postMessage({progress:p}))});}
  catch(e){self.postMessage({error:String(e.message||e)});}
};

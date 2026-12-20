import { analyzeV5 } from "../public/astra/v5.mjs";
self.onmessage=({data})=>{
  try {self.postMessage({result:analyzeV5(data,p=>self.postMessage({progress:p}))});}
  catch(e){self.postMessage({error:String(e.message||e)});}
};

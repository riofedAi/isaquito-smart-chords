import { analyzeV6 } from "./astra/v6.mjs";
self.onmessage=({data})=>{
  try {self.postMessage({result:analyzeV6(data,p=>self.postMessage({progress:p}))});}
  catch(e){self.postMessage({error:String(e.message||e)});}
};

import { analyzeV92 } from "./astra/v92.mjs";
self.onmessage = ({ data }) => {
  try { self.postMessage({result:analyzeV92(data,p=>self.postMessage({progress:p}))}); }
  catch(e) { self.postMessage({error:String(e.message||e)}); }
};

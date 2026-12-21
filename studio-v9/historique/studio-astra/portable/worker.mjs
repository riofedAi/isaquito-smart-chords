import { extract, decode } from "../public/astra/studio.mjs";
import { estimateRhythm, beatChords } from "../public/astra/rhythm.mjs";
self.onmessage = ({data:{samples,sr}}) => {
  try {
    const rhythm=estimateRhythm(samples,sr);
    const frames=extract(samples,sr,progress=>postMessage({progress}));
    const duration=samples.length/sr;
    const fallback=decode(frames,sr,duration,"studio");
    const grid=beatChords(frames,duration,rhythm);
    postMessage({result:{rhythm,frames,duration,segments:grid?.segments??fallback}});
  } catch(error) { postMessage({error:String(error)}); }
};

import {ChordEngine,ChordStabilizer} from './dsp.mjs';
let engine;const stable=new ChordStabilizer(3,4);
self.onmessage=({data})=>{engine??=new ChordEngine({sampleRate:data.rate});self.postMessage(stable.update(engine.analyze(data.samples))?.id??'N')};

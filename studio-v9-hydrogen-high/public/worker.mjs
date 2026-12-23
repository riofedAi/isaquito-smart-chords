import { analyzeV9 } from "./astra/v9.mjs";

self.onmessage = ({ data }) => {
  try {
    self.postMessage({
      result: analyzeV9(data, (p) => self.postMessage({ progress: p })),
    });
  } catch (e) {
    self.postMessage({ error: String(e.message || e) });
  }
};

import { analyzeV9 } from "./astra/v9.mjs";
onmessage = ({ data }) => {
  try {
    postMessage({
      result: analyzeV9(data, (p) => postMessage({ progress: p })),
    });
  } catch (e) {
    postMessage({ error: e.message });
  }
};

import { analyze } from "./studio.mjs";
self.onmessage = ({ data: { samples, sr, profile } }) => {
  try {
    const result = analyze(samples, sr, profile, (progress) =>
      postMessage({ progress }),
    );
    postMessage({ result });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};

import { analyzeTrack } from "./file-analysis.mjs";

self.addEventListener("message", event => {
  const {
    samples,
    sampleRate,
    options
  } = event.data;

  try {
    const started = performance.now();

    const segments = analyzeTrack(
      samples,
      sampleRate,
      options,
      progress => {
        self.postMessage({
          type: "progress",
          progress
        });
      }
    );

    const elapsedMs = performance.now() - started;

    self.postMessage({
      type: "complete",
      segments,
      elapsedMs
    });
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error?.message ?? String(error)
    });
  }
});

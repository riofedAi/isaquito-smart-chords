import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { timingSafeEqual } from "node:crypto";

const root = path.dirname(fileURLToPath(import.meta.url));
const host = process.env.HOST || "127.0.0.1",
  port = Number(process.env.PORT ?? 8766);
const token = process.env.API_TOKEN || "",
  loopback = ["127.0.0.1", "localhost", "::1"].includes(host);
if (!loopback && !token)
  throw Error("API_TOKEN obligatoire pour une écoute hors localhost.");
const maxBytes = 48000 * 900 * 4;
let active = 0;
const schema = {
  version: "1",
  analysisVersion: "8.0",
  sampleRate: 48000,
  channels: 1,
  input: "application/octet-stream, PCM float32 little-endian, 0.5–900 s",
  output: {
    version: "string",
    duration: "seconds",
    key: "estimated key",
    rhythm: "bpm, offset, confidence, beats (seconds), meter (3, 4 or null)",
    segments: "[{id,start,end,duration}] in seconds",
    profiles: "v8, v7, raw7, v6 (bass: pitch class or null, detected: spectral evidence), v51, v5 and v4",
  },
  endpoints: ["GET /api/health", "GET /api/schema", "POST /api/analyze"],
};
function json(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(body));
}
function authorized(req) {
  if (!token) return true;
  const a = Buffer.from(req.headers.authorization || ""),
    b = Buffer.from("Bearer " + token);
  return a.length === b.length && timingSafeEqual(a, b);
}
const types = {
  ".mp3":"audio/mpeg", ".jpg":"image/jpeg", ".json":"application/json", ".txt":"text/plain; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost"),
      p = decodeURIComponent(url.pathname);
    // Reject browser cross-origin API calls. A reverse proxy can expose a same-origin UI.
    if (p.startsWith("/api/")) {
      if (
        req.headers.origin &&
        req.headers.origin !== "http://" + req.headers.host &&
        req.headers.origin !== "https://" + req.headers.host
      )
        return json(res, 403, { error: "Origine refusée." });
      if (!authorized(req)) return json(res, 401, { error: "Jeton requis." });
      if (req.method === "GET" && p === "/api/health")
        return json(res, 200, { status: "ok", version: "8.0" });
      if (req.method === "GET" && p === "/api/schema")
        return json(res, 200, schema);
      if (req.method !== "POST" || p !== "/api/analyze")
        return json(res, 404, { error: "Endpoint inconnu." });
      if (
        (req.headers["content-type"] || "").split(";")[0] !==
        "application/octet-stream"
      )
        return json(res, 415, { error: "PCM float32 LE requis." });
      if (
        req.headers["x-sample-rate"] &&
        req.headers["x-sample-rate"] !== "48000"
      )
        return json(res, 400, { error: "Fréquence requise : 48000 Hz." });
      const length = Number(req.headers["content-length"]);
      if (length && (length > maxBytes || length < 96000 || length % 4))
        return json(res, 413, { error: "Taille PCM invalide." });
      if (active >= 2) return json(res, 429, { error: "Moteur occupé." });
      active++;
      let worker,
        timeout,
        released = false;
      const release = () => {
        if (released) return;
        released = true;
        active--;
        clearTimeout(timeout);
        if (worker) void worker.terminate();
      };
      res.on("close", release);
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBytes) {
          release();
          return json(res, 413, { error: "Audio trop long." });
        }
        chunks.push(chunk);
      }
      if (size < 96000 || size % 4) {
        release();
        return json(res, 400, { error: "Taille PCM invalide." });
      }
      const raw = Buffer.concat(chunks, size),
        array = new ArrayBuffer(size),
        view = new DataView(array);
      for (let i = 0; i < size; i += 4)
        view.setFloat32(i, raw.readFloatLE(i), true);
      worker = new Worker(new URL("./server-worker.mjs", import.meta.url), {
        workerData: array,
        transferList: [array],
      });
      timeout = setTimeout(() => {
        if (!res.writableEnded) json(res, 504, { error: "Délai dépassé." });
        release();
      }, 180000);
      worker.once("message", (m) => {
        if (!res.writableEnded) json(res, m.error ? 400 : 200, m);
        release();
      });
      worker.once("error", () => {
        if (!res.writableEnded) json(res, 500, { error: "Erreur du moteur." });
        release();
      });
      worker.once("exit", (code) => {
        if (code !== 0 && !released && !res.writableEnded) {
          json(res, 500, { error: "Analyse interrompue." });
          release();
        }
      });
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD")
      return json(res, 405, { error: "Méthode refusée." });
    const rel = p === "/" || p === "/web/" ? "index.html" : p.slice(1);
    if (
      !/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(html|mjs|jpg|mp3|m4a|json|zip|txt)$/.test(
        rel,
      )
    )
      return json(res, 404, { error: "Fichier absent." });
    const type =
      types[path.extname(rel)] ||
      {
        ".m4a": "audio/mp4",
        ".mp3": "audio/mpeg",
        ".jpg": "image/jpeg",
        ".json": "application/json",
        ".zip": "application/zip",
        ".txt": "text/plain; charset=utf-8",
      }[path.extname(rel)];
    const body = await readFile(path.join(root, "dist", rel));
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if (range) {
      const a = +range[1],
        b = range[2] ? Math.min(+range[2], body.length - 1) : body.length - 1;
      if (a > b) return json(res, 416, {});
      res.writeHead(206, {
        "Content-Range": `bytes ${a}-${b}/${body.length}`,
        "Content-Type": type,
        "Content-Length": b - a + 1,
      });
      return res.end(body.subarray(a, b + 1));
    }
    res.writeHead(200, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (e) {
    if (!res.headersSent && !res.writableEnded)
      json(res, e.code === "ENOENT" ? 404 : 400, {
        error: "Requête invalide.",
      });
  }
});
server.requestTimeout = 180000;
server.listen(port, host, () =>
  console.log(
    JSON.stringify({
      host,
      port: server.address().port,
      url: "http://" + host + ":" + server.address().port + "/web/",
    }),
  ),
);

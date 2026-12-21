import { build } from "esbuild";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const dir = "/tmp/isaquito-local";
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir);
for (const f of ["astra", "horizons.wav", "horizons.jpg"])
  fs.cpSync("public/" + f, dir + "/" + f, { recursive: true });
await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client';import Studio from './src/app/page';import '@fontsource-variable/manrope/index.css';import './src/app/globals.css';createRoot(document.getElementById('studio')).render(<Studio/>);`,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  jsx: "automatic",
  minify: true,
  loader: { ".woff2": "file", ".woff": "file" },
  external: ["/horizons.jpg"],
  outfile: dir + "/app.js",
});
fs.writeFileSync(
  dir + "/index.html",
  '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Isaquito Studio</title><link rel="stylesheet" href="app.css"><style>a[download]{display:none}</style><div id="studio"></div><script src="app.js"></script></html>',
);
fs.writeFileSync(
  dir + "/studio.py",
  `import os, webbrowser, http.server
os.chdir(os.path.dirname(os.path.abspath(__file__)))
http.server.SimpleHTTPRequestHandler.extensions_map['.mjs']='text/javascript'
with http.server.ThreadingHTTPServer(('127.0.0.1', 8765),http.server.SimpleHTTPRequestHandler) as server:
    print('Isaquito : http://127.0.0.1:8765 — Ctrl+C pour arrêter')
    webbrowser.open('http://127.0.0.1:8765')
    server.serve_forever()
`,
);
fs.writeFileSync(
  dir + "/Lancer.cmd",
  '@echo off\r\ncd /d "%~dp0"\r\npython studio.py\r\npause\r\n',
);
for (const file of [
  "src/app",
  "tests",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "next.config.ts",
  "postcss.config.mjs",
])
  fs.cpSync(file, dir + "/sources/" + file, { recursive: true });
fs.rmSync(dir + "/sources/src/app/api", { recursive: true, force: true });
fs.mkdirSync(dir + "/sources/public");
fs.cpSync("public/astra", dir + "/sources/public/astra", { recursive: true });
fs.copyFileSync("public/horizons.jpg", dir + "/sources/public/horizons.jpg");
for (const pkg of [
  "react",
  "react-dom",
  "lucide-react",
  "idb-keyval",
  "@fontsource-variable/manrope",
]) {
  for (const f of fs
    .readdirSync("node_modules/" + pkg)
    .filter((x) => /license|ofl/i.test(x)))
    fs.copyFileSync(
      "node_modules/" + pkg + "/" + f,
      dir + "/" + pkg.split("/").pop() + "-" + f + ".txt",
    );
}
if (fs.existsSync("GUIDE.md"))
  fs.copyFileSync("GUIDE.md", dir + "/LISEZ-MOI.md");
const zip = process.cwd() + "/public/isaquito.zip";
fs.rmSync(zip, { force: true });
execFileSync("zip", ["-q", "-r", zip, "."], { cwd: dir });

import fs from "node:fs";
import { analyzeV7 } from "../public/astra/v7.mjs";
const b = fs.readFileSync(process.argv[2]);
const x = analyzeV7(new Float32Array(b.buffer, b.byteOffset, b.length / 4));
fs.writeFileSync(process.argv[3], JSON.stringify(x));

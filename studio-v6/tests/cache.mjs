import fs from "node:fs";
import { analyzeV6 } from "../public/astra/v6.mjs";
const b = fs.readFileSync(process.argv[2]);
const x = analyzeV6(new Float32Array(b.buffer, b.byteOffset, b.length / 4));
fs.writeFileSync(process.argv[3], JSON.stringify(x));

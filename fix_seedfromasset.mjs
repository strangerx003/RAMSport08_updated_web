import { readFileSync, writeFileSync } from "node:fs";
const f = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
let s = f;

// Replace seedFromAsset parameter name from sequenceNumber to index
s = s.replace(
  /function seedFromAsset\(asset: Asset, sequenceNumber: number\):/,
  'function seedFromAsset(asset: Asset, index: number):'
);

writeFileSync("src/components/fmeca/FmecaWorkbench.tsx", s);
console.log("Fixed seedFromAsset parameter name");

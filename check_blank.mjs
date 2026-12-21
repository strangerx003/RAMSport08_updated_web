import { readFileSync } from "node:fs";
const s = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
// Find lines with "return blank" 
const lines = s.split(/\r?\n/);
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('return blank')) {
    console.log((i+1) + ": " + lines[i].trim());
  }
}

// Also check the mode cell rendering code
console.log("\n--- Checking mode cell rendering ---");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('formatMetric') && lines[i].includes('totalFailureRate')) {
    console.log((i+1) + ": " + lines[i].substring(0, 200));
  }
}
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('formatMetric') && lines[i].includes('mtbf')) {
    console.log((i+1) + ": " + lines[i].substring(0, 200));
  }
}

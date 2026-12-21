import { readFileSync } from "node:fs";
const s = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");

// Find the componentRate label
const componentRateMatch = s.match(/label: "([^"]+)"[^}]*componentRate/);
const totalRateMatch = s.match(/label: "([^"]+)"[^}]*totalRate/);
console.log("componentRate label:", componentRateMatch ? componentRateMatch[1] : "not found");
console.log("totalRate label:", totalRateMatch ? totalRateMatch[1] : "not found");

// Also check for all label: lines
const allLabels = s.match(/label: "([^"]+)"/g);
console.log("\nAll labels:", allLabels ? allLabels.slice(0, 30) : "none");

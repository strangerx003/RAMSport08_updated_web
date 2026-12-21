import { readFileSync } from "node:fs";
const s = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");

// Show context around riskLevel occurrences
const lines = s.split(/\r?\n/);
for (let i = 0; i < lines.length; i++) {
  if (lines[i].toLowerCase().includes("risklevel") || lines[i].includes("riskLevel")) {
    console.log((i+1) + ": " + lines[i].trim().substring(0, 200));
  }
}

// Show management occurrences
console.log("\n--- management ---");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].toLowerCase().includes("management")) {
    console.log((i+1) + ": " + lines[i].trim().substring(0, 200));
  }
}

// Show Failure Detection Methods
console.log("\n--- Failure detection ---");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("Failure Detection") || lines[i].includes("failure detection")) {
    console.log((i+1) + ": " + lines[i].trim().substring(0, 200));
  }
}

// Show Corrective Actions
console.log("\n--- Corrective Actions ---");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("Corrective") || lines[i].includes("corrective")) {
    console.log((i+1) + ": " + lines[i].trim().substring(0, 200));
  }
}

// Show Service Category
console.log("\n--- Service Category ---");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("Service") && lines[i].includes("Category")) {
    console.log((i+1) + ": " + lines[i].trim().substring(0, 200));
  }
}

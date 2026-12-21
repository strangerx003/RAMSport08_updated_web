import { readFileSync } from "node:fs";
const s = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");

// Find all occurrences of riskLevel
const matches = s.match(/riskLevel/gi);
console.log("riskLevel matches:", matches ? matches.length : 0);

// Find the exact string "riskLevel: "
const exact = s.match(/riskLevel:\s*"[^"]*"/);
console.log("riskLevel: string matches:", exact ? exact[0] : "none");

// Find "management:" 
const mgmt = s.match(/management:\s*"[^"]*"/);
console.log("management: string matches:", mgmt ? mgmt[0] : "none");

// Check for Failure Detection Methods label
const fdm = s.match(/label: "([^"]*Failure[^"]*)"/);
console.log("Failure detection labels:", fdm ? fdm[0] : "none");

// Check for Corrective Actions
const ca = s.match(/label: "([^"]*Corrective[^"]*)"/);
console.log("Corrective Actions labels:", ca ? ca[0] : "none");

// Check for Service Category
const sc = s.match(/label: "([^"]*Service[^"]*Category[^"]*)"/);
console.log("Service Category labels:", sc ? sc[0] : "none");

import { readFileSync } from "node:fs";
const f = readFileSync("scripts/verify-workbench.mjs", "utf8");

// Just check if the assertion about Subsystem would pass
const api = readFileSync("src/server/api.ts", "utf8");
const fmecaWorkbench = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");

// Check for Subsystem label
const hasSubsystem = fmecaWorkbench.includes('label: "Subsystem"');
console.log(`hasSubsystem: ${hasSubsystem}`);

// Check for Failure ID [No]
const hasFailureId = fmecaWorkbench.includes('label: "Failure ID [No]"');
console.log(`hasFailureId: ${hasFailureId}`);

// Print first 20 labels found
const labels = fmecaWorkbench.match(/label: "[^"]+"/g);
console.log("Labels found:", labels ? labels.slice(0, 20) : "none");

// Check a sample of the 25 headings
const headingsToCheck = [
  "Failure ID [No]",
  "Subsystem",
  "Component",
  "Part Number",
  "Function",
  "Failure Mode",
  "Failure Cause",
  "Failure Effect — Reliability — Local",
  "Failure Effect — Safety — Train Safety",
  "Component Failure Rate [FPMH]",
  "Total Failure Rate [Component Failure Rate × Qty]",
  "Mean Time Between Failures [h]",
  "Percentage of the Failure Mode in reference to Total Failure Rate [%]",
  "Total Failure Rate of Failure Mode",
  "Risk Level — Safety Severity [S1–S5]",
  "Risk Level — Frequency Index [1–6]",
  "Risk Level — Risk",
  "Failure Management Framework — Service Category (train level)",
  "Failure Management Framework — Failure Prevention",
  "Failure Management Framework — Maintenance Actions",
  "Failure Management Framework — Failure Detection Methods",
  "Failure Management Framework — Corrective Actions",
  "Remarks",
];

for (const h of headingsToCheck) {
  const present = fmecaWorkbench.includes(`label: "${h}"`);
  if (!present) console.log(`MISSING: "${h}"`);
}
console.log("Done checking headings");

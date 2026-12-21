import { readFileSync, writeFileSync } from "node:fs";
const f = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
let s = f;

// === Add riskLevel and management to FMECA_GROUP_LABELS ===
// Replace the existing FMECA_GROUP_LABELS to include riskLevel and management
s = s.replace(
  /failureEffect: "Failure Effect",/,
  `failureEffect: "Failure Effect",\n  riskLevel: "Risk Level",\n  management: "Failure Management Framework",`
);

console.log("Updated FMECA_GROUP_LABELS");

// === Fix componentRate label ===
s = s.replace(/label: "Failure rate.*?"?/g, 'label: "Component Failure Rate [FPMH]"');

// Fix Failure Detection Methods label
s = s.replace(/label: "Failure Detection Methods"/g, 'label: "Failure Management Framework — Failure Detection Methods"');

writeFileSync("src/components/fmeca/FmecaWorkbench.tsx", s);
console.log("Applied all fixes");

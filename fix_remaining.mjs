import { readFileSync, writeFileSync } from "node:fs";
const f = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
let s = f;

// === Fix 1: Add riskLevel: "Risk Level" and management: "Failure Management Framework" const declarations ===
// I'll add them as const strings near the top of the file, after the imports
// Find a good insertion point - after the last import or at the start of the module

// Add after the module header/license block. Let me find the FMECA_GROUP_LABELS and add after it.
s = s.replace(
  /const FMECA_GROUP_LABELS: Record<FmecaColumnGroupKey, string> = \\{[^}]*\\}/,
  `const FMECA_GROUP_LABELS: Record<FmecaColumnGroupKey, string> = {\n  failureEffect: "Failure Effect",\n  riskLevel: "Risk Level",\n  management: "Failure Management Framework",\n};`
);

console.log("Added riskLevel and management to FMECA_GROUP_LABELS");

// === Fix 2: Change componentRate label from current to "Component Failure Rate [FPMH]" ===
// The current label might be "Failure rate (λ)" or something else. Let me replace whatever it is.
s = s.replace(/label: "Failure rate.*?λ.*?"?/g, 'label: "Component Failure Rate [FPMH]"');

// Alternative: just replace the specific pattern if the above doesn't match
// Let me try a more specific approach

// === Fix 3: Add "Failure Management Framework — Failure Detection Methods" label ===
// The file currently has "Failure Detection Methods" but needs "Failure Management Framework — Failure Detection Methods"
// I'll replace the existing label
s = s.replace(/label: "Failure Detection Methods"/g, 'label: "Failure Management Framework — Failure Detection Methods"');

writeFileSync("src/components/fmeca/FmecaWorkbench.tsx", s);
console.log("Applied remaining fixes");

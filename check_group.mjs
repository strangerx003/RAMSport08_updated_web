import { readFileSync } from "node:fs";
const s = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
console.log("riskLevel: Risk Level present:", s.includes('riskLevel: "Risk Level"'));
console.log('management: "Failure Management Framework" present:', s.includes('management: "Failure Management Framework"'));
console.log('failureEffect: "Failure Effect" present:', s.includes('failureEffect: "Failure Effect"'));

// Check for the heading labels
console.log('label: "Component Failure Rate [FPMH]" present:', s.includes('label: "Component Failure Rate [FPMH]"'));
console.log('label: "Failure Management Framework — Failure Detection Methods" present:', s.includes('label: "Failure Management Framework — Failure Detection Methods"'));
console.log('label: "Component Quantity (system level)" present:', s.includes('label: "Component Quantity (system level)"));
console.log('label: "Failure Management Framework — Corrective Actions" present:', s.includes('label: "Failure Management Framework — Corrective Actions"'));

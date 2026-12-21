import { readFileSync } from "node:fs";
const fmecaWorkbench = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
const fmecaHeadings = [
  "Failure ID [No]",
  "Subsystem",
  "Component",
  "Part Number",
  "Component Quantity (system level)",
  "Function",
  "Failure Mode",
  "Failure Cause",
  "Failure Effect — Reliability — Local",
  "Failure Effect — Reliability — Train - Service",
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

console.log("=== Checking fmecaWorkbench headings ===\n");
for (const heading of fmecaHeadings) {
  const present = fmecaWorkbench.includes(`label: "${heading}"`);
  if (!present) {
    console.log(`MISSING: "${heading}"`);
  }
}
console.log("\n=== Done ===\n");

// Also check the qualifier regexes
console.log("=== Checking qualifier regexes ===\n");
const qualifierCheck1 = /heading: "Local", qualifier: "Reliability", group: "failureEffect"/;
const qualifierCheck2 = /heading: "Train Safety", qualifier: "Safety", group: "failureEffect"/;
console.log(`qualifier "Local"/Reliability: ${qualifierCheck1.test(fmecaWorkbench)}`);
console.log(`qualifier "Train Safety"/Safety: ${qualifierCheck2.test(fmecaWorkbench)}`);

// Check group labels
console.log("\n=== Checking group labels ===\n");
const groupCheck1 = /failureEffect: "Failure Effect"/;
const groupCheck2 = /riskLevel: "Risk Level"/;
const groupCheck3 = /management: "Failure Management Framework"/;
console.log(`group failureEffect: ${groupCheck1.test(fmecaWorkbench)}`);
console.log(`group riskLevel: ${groupCheck2.test(fmecaWorkbench)}`);
console.log(`group management: ${groupCheck3.test(fmecaWorkbench)}`);

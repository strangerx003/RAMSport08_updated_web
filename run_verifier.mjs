import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Minimal verification - just check the key assertions that were failing
const fmecaWorkbench = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
const api = readFileSync("src/server/api.ts", "utf8");
const fmecaEngine = readFileSync("src/engine/fmeca.ts", "utf8");

// Check 1: Failure ID [No]
try {
  assert.ok(fmecaWorkbench.includes(`label: "Failure ID [No]"`), "FMECA worksheet must show the heading \"Failure ID [No]\"");
  console.log("PASS: Failure ID [No]");
} catch (e) {
  console.log("FAIL: Failure ID [No] -", e.message);
}

// Check 2: fmecaHeadings loop - a few key headings
const fmecaHeadings = [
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
let headingsPassed = 0;
let headingsFailed = 0;
for (const heading of fmecaHeadings) {
  if (fmecaWorkbench.includes(`label: "${heading}"`)) {
    headingsPassed++;
  } else {
    headingsFailed++;
    console.log("MISSING heading:", heading);
  }
}
console.log(`Headings: ${headingsPassed} passed, ${headingsFailed} failed`);

// Check 3: Qualifier regexes
const q1 = /heading: "Local", qualifier: "Reliability", group: "failureEffect"/;
const q2 = /heading: "Train Safety", qualifier: "Safety", group: "failureEffect"/;
console.log("Qualifier Local/Reliability:", q1.test(fmecaWorkbench) ? "PASS" : "FAIL");
console.log("Qualifier Train Safety/Safety:", q2.test(fmecaWorkbench) ? "PASS" : "FAIL");

// Check 4: Group labels
const g1 = /failureEffect: "Failure Effect"/;
const g2 = /riskLevel: "Risk Level"/;
const g3 = /management: "Failure Management Framework"/;
console.log("Group failureEffect:", g1.test(fmecaWorkbench) ? "PASS" : "FAIL");
console.log("Group riskLevel:", g2.test(fmecaWorkbench) ? "PASS" : "FAIL");
console.log("Group management:", g3.test(fmecaWorkbench) ? "PASS" : "FAIL");

// Check 5: fmecaModeRates in engine
try {
  assert.ok(fmecaEngine.includes("export function fmecaModeRates"), "FMECA must have fmecaModeRates");
  console.log("PASS: fmecaModeRates in engine");
} catch (e) {
  console.log("FAIL: fmecaModeRates -", e.message);
}

// Check 6: criticality formula in engine
try {
  assert.ok(fmecaEngine.includes("Cm = beta * alpha * lambdaP * 1e-6 * time"), "Criticality formula in engine");
  console.log("PASS: criticality formula");
} catch (e) {
  console.log("FAIL: criticality formula -", e.message);
}

// Check 7: isBlankFmecaMode in engine
try {
  assert.ok(fmecaEngine.includes("export function isBlankFmecaMode"), "FMECA must have isBlankFmecaMode");
  console.log("PASS: isBlankFmecaMode in engine");
} catch (e) {
  console.log("FAIL: isBlankFmecaMode -", e.message);
}

// Check 8: blank mode row formatting
try {
  assert.ok(fmecaWorkbench.includes('return blank ? "0.00E+00" : formatMetric(rates.totalFailureRate)'), "Blank template rows format");
  console.log("PASS: blank row totalFailureRate format");
} catch (e) {
  console.log("FAIL: blank row totalFailureRate -", e.message);
}

try {
  assert.ok(fmecaWorkbench.includes('return blank ? "0.0" : formatMetric(rates.mtbf, 2)'), "Blank template rows format MTBF");
  console.log("PASS: blank row MTBF format");
} catch (e) {
  console.log("FAIL: blank row MTBF format -", e.message);
}

// Check 9: blank-mode-row class
try {
  assert.ok(fmecaWorkbench.includes('fmeca-mode-row ${blank ? "fmeca-blank-row"'), "Blank worksheet rows must carry the template blank-row class");
  console.log("PASS: fmeca-blank-row class");
} catch (e) {
  console.log("FAIL: fmeca-blank-row class -", e.message);
}

// Check 10: API optionalString for FMECA
try {
  assert.ok(api.includes('optionalString(item.reference, "FMECA item reference"'), "API must accept blank worksheet references");
  console.log("PASS: API optionalString reference");
} catch (e) {
  console.log("FAIL: API optionalString reference -", e.message);
}

try {
  assert.ok(api.includes('optionalString(item.item, "FMECA item name"'), "API must accept blank worksheet item names");
  console.log("PASS: API optionalString item name");
} catch (e) {
  console.log("FAIL: API optionalString item name -", e.message);
}

// Check 11: FMECA matrix in workbench
try {
  assert.ok(fmecaWorkbench.includes('fmeca-matrix'), "FMECA workbench must show the EN 50126 risk matrix");
  console.log("PASS: fmeca-matrix");
} catch (e) {
  console.log("FAIL: fmeca-matrix -", e.message);
}

// Check 12: FMECA total columns
try {
  assert.ok(fmecaWorkbench.includes('const FMECA_TOTAL_COLUMNS = FMECA_COLUMNS.length + 1'), "FMECA must keep the full worksheet plus row actions");
  console.log("PASS: FMECA_TOTAL_COLUMNS");
} catch (e) {
  console.log("FAIL: FMECA_TOTAL_COLUMNS -", e.message);
}

// Check 13: FMECA column resizer
try {
  assert.ok(fmecaWorkbench.includes('className="fmeca-header-resizer"') || fmecaWorkbench.includes('fmeca-column-resizer'), "FMECA columns must remain user-resizable");
  console.log("PASS: FMECA column resizer");
} catch (e) {
  console.log("FAIL: FMECA column resizer -", e.message);
}

console.log("\n=== Verification complete ===");

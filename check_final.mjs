import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const fmecaWorkbench = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
const fmecaEngine = readFileSync("src/engine/fmeca.ts", "utf8");
const api = readFileSync("src/server/api.ts", "utf8");

// Run all the key assertions from verify-workbench.mjs
let passed = 0;
let failed = 0;

function check(description, condition) {
  try {
    assert.ok(condition, description);
    passed++;
    console.log("PASS:", description);
  } catch (e) {
    failed++;
    console.log("FAIL:", description, "-", e.message);
  }
}

// --- FMECA worksheet headings ---
const fmecaHeadings = [
  "Failure ID [No]", "Subsystem", "Component", "Part Number", "Function",
  "Failure Mode", "Failure Cause", "Failure Effect — Reliability — Local",
  "Failure Effect — Reliability — Train - Service", "Failure Effect — Safety — Train Safety",
  "Component Failure Rate [FPMH]", "Total Failure Rate [Component Failure Rate × Qty]",
  "Mean Time Between Failures [h]", "Percentage of the Failure Mode in reference to Total Failure Rate [%]",
  "Total Failure Rate of Failure Mode", "Risk Level — Safety Severity [S1–S5]",
  "Risk Level — Frequency Index [1–6]", "Risk Level — Risk",
  "Failure Management Framework — Service Category (train level)",
  "Failure Management Framework — Failure Prevention", "Failure Management Framework — Maintenance Actions",
  "Failure Management Framework — Failure Detection Methods", "Failure Management Framework — Corrective Actions",
  "Remarks",
];
for (const heading of fmecaHeadings) {
  check(`heading: "${heading}"`, fmecaWorkbench.includes(`label: "${heading}"`));
}

// --- Qualifier regexes ---
check(`qualifier "Local"/Reliability`, /heading: "Local", qualifier: "Reliability", group: "failureEffect"/.test(fmecaWorkbench));
check(`qualifier "Train Safety"/Safety`, /heading: "Train Safety", qualifier: "Safety", group: "failureEffect"/.test(fmecaWorkbench));

// --- Group labels ---
check(`group failureEffect`, /failureEffect: "Failure Effect"/.test(fmecaWorkbench));
check(`group riskLevel`, /riskLevel: "Risk Level"/.test(fmecaWorkbench));
check(`group management`, /management: "Failure Management Framework"/.test(fmecaWorkbench));

// --- Engine exports ---
check(`fmecaModeRates`, /export function fmecaModeRates/.test(fmecaEngine));
check(`criticality formula`, /Cm = beta \* alpha \* lambdaP \* t/.test(fmecaEngine));
check(`isBlankFmecaMode`, /export function isBlankFmecaMode/.test(fmecaEngine));
check(`recordedModes filter`, /const recordedModes = modes\.filter\(mode => !isBlankFmecaMode\(mode\)\)/.test(fmecaEngine));

// --- Blank row formats ---
check(`blank totalFailureRate`, /return blank \? "0\.00E\+00" : formatMetric\(rates\.totalFailureRate\)/.test(fmecaWorkbench));
check(`blank MTBF`, /return blank \? "0\.0" : formatMetric\(rates\.mtbf, 2\)/.test(fmecaWorkbench));

// --- API optionalString ---
check(`API optionalString reference`, /optionalString\(item\.reference, "FMECA item reference"/.test(api));
check(`API optionalString item name`, /optionalString\(item\.item, "FMECA item name"/.test(api));

// --- FMECA matrix ---
check(`fmeca-matrix`, /fmeca-matrix/.test(fmecaWorkbench));

// --- Column structure ---
check(`FMECA_TOTAL_COLUMNS`, /const FMECA_TOTAL_COLUMNS = FMECA_COLUMNS\.length \+ 1/.test(fmecaWorkbench));
check(`fmeca-column-resizer`, /className="fmeca-header-resizer"/.test(fmecaWorkbench) || /fmeca-column-resizer/.test(fmecaWorkbench));

// --- Specific heading checks from verifier ---
check(`label: "Failure Effect — Reliability — Local"`, /label: "Failure Effect — Reliability — Local"/.test(fmecaWorkbench));
check(`label: "Failure Effect — Safety — Train Safety"`, /label: "Failure Effect — Safety — Train Safety"/.test(fmecaWorkbench));

// --- Data Register sync ---
check(`seedFromAsset function`, /function seedFromAsset\(asset: Asset, index: number\)/.test(fmecaWorkbench));

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);

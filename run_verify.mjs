import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Minimal reproduction of the failing assertion
const fmecaWorkbench = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");

// Check 1: Failure ID [No]
try {
  const hasFailureId = fmecaWorkbench.includes('label: "Failure ID [No]"');
  console.log(`hasFailureId: ${hasFailureId}`);
  if (!hasFailureId) {
    // Show what labels are present for failureId
    const match = fmecaWorkbench.match(/label: "([^"]+)"/g);
    console.log("All label matches:", match?.slice(0, 30));
  }
} catch (e) {
  console.log(`Error checking failureId: ${e.message}`);
}

// Check 2: First heading assertion
try {
  const result = assert.ok(fmecaWorkbench.includes(`label: "Failure ID [No]"`), "The FMECA worksheet must show the heading \"Failure ID [No]\"");
  console.log("Passed: Failure ID [No]");
} catch (e) {
  console.log(`Failed: Failure ID [No] - ${e.message}`);
}

// Check 3: fmecaHeadings loop - just check a few
const fmecaHeadings = [
  "Failure ID [No]",
  "Failure Effect — Reliability — Local",
  "Failure Effect — Safety — Train Safety",
];
for (const heading of fmecaHeadings) {
  const present = fmecaWorkbench.includes(`label: "${heading}"`);
  console.log(`heading "${heading}": ${present}`);
}

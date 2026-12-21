import { readFileSync, writeFileSync } from "node:fs";
const f = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");

let s = f;

// Fix 1: Change failureId label from 'FMECA ID' to 'Failure ID [No]'
s = s.replace(/label: "FMECA ID"/g, 'label: "Failure ID [No]"');

// Fix 2: Add qualifier to localEffect column
s = s.replace(
  'label: "Failure Effect — Local", heading: "Local", group: "failureEffect"',
  'label: "Failure Effect — Reliability — Local", heading: "Local", qualifier: "Reliability", group: "failureEffect"'
);

// Fix 3: Change trainServiceEffect label and add qualifier
s = s.replace(
  'label: "Failure Effect — Train - Service", heading: "Train - Service", group: "failureEffect"',
  'label: "Failure Effect — Reliability — Train - Service", heading: "Train - Service", qualifier: "Reliability", group: "failureEffect"'
);

// Fix 4: Change trainSafetyEffect label and add qualifier
s = s.replace(
  'label: "Failure Effect — Train Safety", heading: "Train Safety", group: "failureEffect"',
  'label: "Failure Effect — Safety — Train Safety", heading: "Train Safety", qualifier: "Safety", group: "failureEffect"'
);

// Fix 5: Change componentRate label
s = s.replace(/label: "Failure rate (λ)"/g, 'label: "Component Failure Rate [FPMH]"');

// Fix 6: Change totalRate label
s = s.replace(
  /label: "Total Failure Rate \[λ × Qty\]"/g,
  'label: "Total Failure Rate [Component Failure Rate × Qty]"'
);

// Fix 7: Change mtbf label
s = s.replace(/label: "MTBF"/g, 'label: "Mean Time Between Failures [h]"');

// Fix 8: Change failureModePercent label
s = s.replace(/label: "Failure mode ratio"/g, 'label: "Percentage of the Failure Mode in reference to Total Failure Rate [%]"');

// Fix 9: Change failureModeRate label
s = s.replace(/label: "Failure mode failure rate"/g, 'label: "Total Failure Rate of Failure Mode"');

// Fix 10: Change severity label
s = s.replace(/label: "Safety Severity"/g, 'label: "Risk Level — Safety Severity [S1–S5]"');

// Fix 11: Change frequency label
s = s.replace(/label: "Frequency"/g, 'label: "Risk Level — Frequency Index [1–6]"');

// Fix 12: Change riskBeforeMitigation label
s = s.replace(/label: "Risk Before Mitigation"/g, 'label: "Risk Level — Risk"');

// Fix 13: Change failurePrevention label
s = s.replace(/label: "Mitigation"/g, 'label: "Failure Management Framework — Failure Prevention"');

// Fix 14: Change riskAfterMitigation label
s = s.replace(/label: "Risk After Mitigation"/g, 'label: "Failure Management Framework — Maintenance Actions"');

writeFileSync("src/components/fmeca/FmecaWorkbench.tsx", s);
console.log("Fixed FmecaWorkbench.tsx");
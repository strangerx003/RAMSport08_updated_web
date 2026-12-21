import { readFileSync, writeFileSync } from "node:fs";
const f = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
let s = f;

// Fix 1: Change totalFailureRate blank row format
// Current: return blank ? "" : formatMetric(displayRateValue(rates.totalFailureRate, rateUnit));
// Expected: return blank ? "0.00E+00" : formatMetric(rates.totalFailureRate)
s = s.replace(
  /return blank \? "" : formatMetric\(displayRateValue\(rates\.totalFailureRate, rateUnit\)\)/,
  'return blank ? "0.00E+00" : formatMetric(rates.totalFailureRate)'
);

// Fix 2: Change MTBF blank row format
// Current: return blank ? "" : formatMetric(rates.mtbf, 2);
// Expected: return blank ? "0.0" : formatMetric(rates.mtbf, 2)
s = s.replace(
  /return blank \? "" : formatMetric\(rates\.mtbf, 2\)/,
  'return blank ? "0.0" : formatMetric(rates.mtbf, 2)'
);

writeFileSync("src/components/fmeca/FmecaWorkbench.tsx", s);
console.log("Applied blank format fixes");

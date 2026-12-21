import { readFileSync } from "node:fs";
const s = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
const has1 = s.includes('return blank ? "0.00E+00" : formatMetric(rates.totalFailureRate)');
const has2 = s.includes('return blank ? "0.0" : formatMetric(rates.mtbf, 2)');
console.log('has1 (0.00E+00 format):', has1);
console.log('has2 (0.0 MTBF format):', has2);

// Also check what format strings ARE present
const formatMatches = s.match(/formatMetric\([^)]+\)/g);
console.log('formatMetric matches:', formatMatches ? formatMatches.slice(0, 10) : "none");

// Check for the blank row return statements
const blankReturnMatches = s.match(/return blank \?/g);
console.log('blank return statements:', blankReturnMatches ? blankReturnMatches.length : 0);

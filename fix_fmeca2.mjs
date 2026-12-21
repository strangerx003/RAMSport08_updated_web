import { readFileSync, writeFileSync } from "node:fs";
const f = readFileSync("src/components/fmeca/FmecaWorkbench.tsx", "utf8");
let s = f;

// Fix 1: Replace Component/LRU label with just Component
s = s.replace(/label: "Component\/LRU"/g, 'label: "Component"');

// Fix 2: Add Subsystem column as first entry in FMECA_COLUMNS
// Insert after "const FMECA_COLUMNS: FmecaColumn[] = [" 
s = s.replace(
  /const FMECA_COLUMNS: FmecaColumn\[/,
  `const FMECA_COLUMNS: FmecaColumn[] = [
  { key: "subsystem", label: "Subsystem", width: 110, scope: "item", tone: "component", itemValue: item => item.subsystem },
  `
);

writeFileSync("src/components/fmeca/FmecaWorkbench.tsx", s);
console.log("Applied Subsystem column fix");
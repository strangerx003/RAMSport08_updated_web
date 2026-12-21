import { readFileSync, writeFileSync } from "node:fs";
const f = readFileSync("src/engine/rbd-routing.ts", "utf8");
let s = f;

// Add STRAIGHT_FTA_OFFSET constant after STRAIGHT_RBD_OFFSET
s = s.replace(
  /const STRAIGHT_RBD_OFFSET = 18;/,
  `const STRAIGHT_RBD_OFFSET = 18;\nconst STRAIGHT_FTA_OFFSET = 12;`
);

writeFileSync("src/engine/rbd-routing.ts", s);
console.log("Added STRAIGHT_FTA_OFFSET constant");

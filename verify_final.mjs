import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const diagramRouting = readFileSync("src/engine/rbd-routing.ts", "utf8");
const ftaEditor = readFileSync("src/components/fta/FTAEditor.tsx", "utf8");
const diagramEditor = readFileSync("src/components/rbd/DiagramEditor.tsx", "utf8");

// Run key assertions from verify-workbench.mjs related to RBD/FTA routing
let passed = 0;
let failed = 0;

function check(description, condition) {
  try {
    assert.ok(condition, description);
    passed++;
    console.log("PASS:", description);
  } catch (e) {
    failed++;
    console.log("FAIL:", description, "-", e.message.substring(0, 80));
  }
}

// --- RBD/FTA routing checks ---
check(`STRAIGHT_FTA_OFFSET`, /STRAIGHT_FTA_OFFSET/.test(diagramRouting));
check(`STRAIGHT_RBD_OFFSET`, /STRAIGHT_RBD_OFFSET/.test(diagramRouting));
check(`pathClear`, /pathClear/.test(diagramRouting));
check(`FTA connector routing`, /export function routeFtaConnection/.test(diagramRouting));
check(`FTA port point`, /ftaPortPoint/.test(diagramRouting));
check(`RBD connector routing`, /export function lockedPortPoint/.test(diagramRouting));
check(`RBD success paths`, /dx >= 0/.test(diagramRouting));
check(`FTA success paths`, /dx >= 0/.test(diagramRouting));

// --- FTA editor checks ---
check(`connectTopLevelItems`, /connectTopLevelItems/.test(ftaEditor));
check(`edgePoints`, /edgePoints/.test(ftaEditor));
check(`routeFtaConnection`, /routeFtaConnection/.test(ftaEditor));
check(`more than one parent`, /more than one parent/.test(ftaEditor));

// --- RBD editor checks ---
check(`koon-badge`, /koon-badge/.test(diagramEditor));
check(`14, 7`, /14, 7/.test(diagramEditor));
check(`block-stack-layer`, /block-stack-layer/.test(diagramEditor));

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);

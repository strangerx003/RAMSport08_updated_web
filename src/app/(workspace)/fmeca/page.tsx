"use client";

import { useState } from "react";
import AppShell from "@/components/layout/AppShell";
import FmecaWorkbench from "@/components/fmeca/FmecaWorkbench";
import ExportDialog from "@/components/reporting/ExportDialog";
import { useDocumentContext } from "@/lib/document-context";
import type { ExportRow } from "@/components/reporting/ExportDialog";

const columns = [
  { key: "reference", label: "Part number / reference", width: 16 },
  { key: "item", label: "Item description", width: 18 },
  { key: "failureMode", label: "Failure scenario", width: 18 },
  { key: "cause", label: "Contributing cause", width: 18 },
  { key: "localEffect", label: "Local impact", width: 16 },
  { key: "nextEffect", label: "System impact", width: 16 },
  { key: "endEffect", label: "Service impact", width: 16 },
  { key: "severity", label: "Initial severity", width: 16 },
  { key: "frequency", label: "Initial occurrence", width: 16 },
  { key: "risk", label: "Initial risk class", width: 12 },
  { key: "detection", label: "Detection method", width: 14 },
  { key: "cm", label: "Mode criticality", width: 12 },
  { key: "cr", label: "Item criticality", width: 12 },
];
const explanation = [
  { topic: "EN 50126 risk assessment", description: "Every failure mode is assigned an EN 50126 safety severity and frequency class, then read on the four-tier tolerability matrix.", formula: "Risk = f(severity S1–S5, frequency Frequent×Highly improbable)" },
  { topic: "Safety severity", description: "S1 Catastrophic (multiple fatalities), S2 Critical (single fatality), S3 Severe (major injury), S4 Minor (minor injury), S5 Negligible.", formula: "S1 > S2 > S3 > S4 > S5" },
  { topic: "Frequency classes", description: "Frequent, Probable, Occasional, Remote, Improbable and Highly improbable, with indicative per-hour bands.", formula: "×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — <10⁻⁶ /h" },
  { topic: "Risk tiers", description: "Intolerable, Undesirable, Tolerable and Negligible. Intolerable risk cannot be accepted; Undesirable needs reduction or recorded justified acceptance.", formula: "EN 50126-1:2017 Annex C" },
  { topic: "FMEA — Task 101", description: "Failure mode, cause, local / next-higher / end effect, detection and compensating provision.", formula: "Worksheet columns per MIL-STD-1629A Fig. 101.1" },
  { topic: "Mode criticality Cm", description: "Optional quantitative criticality number for one failure mode.", formula: "Cm = β — α — λp — t" },
  { topic: "Item criticality Cr", description: "Sum of the mode criticality numbers within an EN 50126 severity class.", formula: "Cr = Σ Cm" },
  { topic: "Failure-mode ratio α", description: "Fraction of the item failure rate attributable to the mode; ratios sum to one per item.", formula: "Σα = 1" },
  { topic: "Effect probability β", description: "Conditional probability that the stated end effect occurs given the failure mode.", formula: "0 ≤ β ≤ 1" },
];

export default function Fmeca() {
  const [rows, setRows] = useState<ExportRow[]>([]);
  const document = useDocumentContext("fmeca");
  // FMEA and FMECA show the same full worksheet column set, including Cm/Cr.
  return <AppShell title="FMEA / FMECA" document={document} documentName={document?.name ?? "Untitled FMECA"} eyebrow="EN 50126 — MIL-STD-1629A" actions={<ExportDialog title="Railway FMEA / FMECA — EN 50126 risk assessment" subtitle={document ? `${document.name} — Failure mode, effects and criticality analysis` : "Failure mode, effects and criticality analysis"} columns={columns} rows={rows} captureSelector=".fmeca-workbench .fmeca-summary" explanation={explanation}/>}><FmecaWorkbench documentPath={document?.path} onReportChange={setRows}/></AppShell>;
}

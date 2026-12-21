"use client";

import { useState } from "react";
import AppShell from "@/components/layout/AppShell";
import FmecaWorkbench from "@/components/fmeca/FmecaWorkbench";
import ExportDialog from "@/components/reporting/ExportDialog";
import { useDocumentContext } from "@/lib/document-context";
import type { ExportRow } from "@/components/reporting/ExportDialog";

const columns = [
  { key: "failureId", label: "FMECA ID", width: 14 },
  { key: "component", label: "Component/LRU", width: 20 },
  { key: "partNumber", label: "Part Number", width: 16 },
  { key: "function", label: "Function", width: 20 },
  { key: "failureMode", label: "Failure Mode", width: 20 },
  { key: "cause", label: "Failure Cause", width: 20 },
  { key: "localEffect", label: "Failure Effect — Local", width: 22 },
  { key: "trainServiceEffect", label: "Failure Effect — Train - Service", width: 24 },
  { key: "trainSafetyEffect", label: "Failure Effect — Train Safety", width: 24 },
  { key: "componentRate", label: "Failure rate (λ)", width: 18 },
  { key: "totalRate", label: "Total failure rate (λ × Qty)", width: 20 },
  { key: "mtbf", label: "MTBF", width: 16 },
  { key: "failureModePercent", label: "Failure mode ratio", width: 16 },
  { key: "failureModeRate", label: "Failure mode failure rate", width: 18 },
  { key: "severity", label: "Hazard severity (before mitigation)", width: 20 },
  { key: "frequency", label: "Hazard frequency (before mitigation)", width: 20 },
  { key: "riskBeforeMitigation", label: "Safety risk index (before mitigation)", width: 20 },
  { key: "detection", label: "Failure identification / detection", width: 22 },
  { key: "failurePrevention", label: "Preventive and compensating measures", width: 24 },
  { key: "severityAfterMitigation", label: "Hazard severity (after mitigation)", width: 20 },
  { key: "frequencyAfterMitigation", label: "Hazard frequency (after mitigation)", width: 20 },
  { key: "riskAfterMitigation", label: "Safety risk index (after mitigation)", width: 20 },
  { key: "remarks", label: "Remarks", width: 18 },
];
const explanation = [
  { topic: "EN 50126 risk assessment", description: "Every failure mode is assigned an EN 50126 safety severity and frequency class, then read on the four-tier tolerability matrix.", formula: "Risk = f(severity S1–S5, frequency Frequent×Highly improbable)" },
  { topic: "Safety severity", description: "S1 Catastrophic (multiple fatalities), S2 Critical (single fatality), S3 Severe (major injury), S4 Minor (minor injury), S5 Negligible.", formula: "S1 > S2 > S3 > S4 > S5" },
  { topic: "Frequency classes", description: "Frequent, Probable, Occasional, Remote, Improbable and Highly improbable, with indicative per-hour bands.", formula: "×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — <10⁻⁶ /h" },
  { topic: "Risk tiers", description: "Intolerable, Undesirable, Tolerable and Negligible. Intolerable risk cannot be accepted; Undesirable needs reduction or recorded justified acceptance.", formula: "EN 50126-1:2017 Annex C" },
  { topic: "Safety criticality before / after mitigation", description: "Hazard severity, hazard frequency and the resulting safety risk index are recorded before and after preventive and compensating measures, with the failure identification / detection method alongside.", formula: "Risk index = f(hazard severity, hazard frequency)" },
  { topic: "FMEA — Task 101", description: "Failure mode, cause, local / next-higher / end effect, detection and compensating provision.", formula: "Worksheet columns per MIL-STD-1629A Fig. 101.1" },
  { topic: "Mode criticality Cm", description: "Optional quantitative criticality number for one failure mode.", formula: "Cm = β — α — λp — t" },
  { topic: "Item criticality Cr", description: "Sum of the mode criticality numbers within an EN 50126 severity class.", formula: "Cr = Σ Cm" },
  { topic: "Failure-mode ratio α", description: "Fraction of the item failure rate attributable to the mode; ratios sum to one per item.", formula: "Σα = 1" },
  { topic: "Effect probability β", description: "Conditional probability that the stated end effect occurs given the failure mode.", formula: "0 ≤ β ≤ 1" },
];

export default function Fmeca() {
  const [rows, setRows] = useState<ExportRow[]>([]);
  const document = useDocumentContext("fmeca");
  return <AppShell title="FMEA / FMECA" document={document} documentName={document?.name ?? "Untitled FMECA"} eyebrow="EN 50126 — MIL-STD-1629A" actions={<ExportDialog title="Railway FMEA / FMECA — EN 50126 risk assessment" subtitle={document ? `${document.name} — Failure mode, effects and criticality analysis` : "Failure mode, effects and criticality analysis"} columns={columns} rows={rows} captureSelector=".fmeca-workbench" explanation={explanation}/>}><FmecaWorkbench documentPath={document?.path} onReportChange={setRows}/></AppShell>;
}

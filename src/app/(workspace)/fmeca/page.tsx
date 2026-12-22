"use client";

import { useState } from "react";
import AppShell from "@/components/layout/AppShell";
import FmecaWorkbench from "@/components/fmeca/FmecaWorkbench";
import ExportDialog from "@/components/reporting/ExportDialog";
import { useDocumentContext } from "@/lib/document-context";
import type { ExportRow } from "@/components/reporting/ExportDialog";

const columns = [
  { key: "failureId", label: "Failure ID [No]", width: 14 },
  { key: "component", label: "Component", width: 20 },
  { key: "partNumber", label: "Part Number", width: 16 },
  { key: "function", label: "Function", width: 20 },
  { key: "failureMode", label: "Failure Mode", width: 20 },
  { key: "cause", label: "Failure Cause", width: 20 },
  { key: "localEffect", label: "Failure Effect — Reliability — Local", width: 22 },
  { key: "trainServiceEffect", label: "Failure Effect — Reliability — Train - Service", width: 24 },
  { key: "trainSafetyEffect", label: "Failure Effect — Safety — Train Safety", width: 24 },
  { key: "componentRate", label: "Failure rate (λ)", width: 18 },
  { key: "totalRate", label: "Total failure rate (λ × Qty)", width: 20 },
  { key: "mtbf", label: "MTBF [h]", width: 16 },
  { key: "failureModePercent", label: "Failure mode failure ratio", width: 16 },
  { key: "failureModeRate", label: "Total failure rate of failure mode", width: 18 },
  { key: "severity", label: "Safety Severity [S1–S5]", width: 20 },
  { key: "frequency", label: "Frequency Index [1–6]", width: 20 },
  { key: "riskBeforeMitigation", label: "Risk", width: 20 },
  { key: "failurePrevention", label: "Prevention / Mitigating Measures", width: 24 },
  { key: "detection", label: "Failure Detection", width: 22 },
  { key: "serviceCategory", label: "Reliability Classification", width: 24 },
  { key: "remarks", label: "Remarks", width: 18 },
];
const explanation = [
  { topic: "EN 50126 risk assessment", description: "Every failure mode is assigned an EN 50126 safety severity and frequency class, then read on the four-tier tolerability matrix.", formula: "Risk = f(severity S1–S5, frequency Frequent×Highly improbable)" },
  { topic: "Safety severity", description: "S1 Catastrophic (multiple fatalities), S2 Critical (single fatality), S3 Severe (major injury), S4 Minor (minor injury), S5 Negligible.", formula: "S1 > S2 > S3 > S4 > S5" },
  { topic: "Frequency classes", description: "Frequent, Probable, Occasional, Remote, Improbable and Highly improbable, with indicative per-hour bands.", formula: "×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — 10⁻⁶×10⁻⁶ — <10⁻⁶ /h" },
  { topic: "Risk tiers", description: "Intolerable, Undesirable, Tolerable and Negligible. Intolerable risk cannot be accepted; Undesirable needs reduction or recorded justified acceptance.", formula: "EN 50126-1:2017 Annex C" },
  { topic: "Safety criticality and mitigation", description: "Hazard severity, hazard frequency and the resulting safety risk index are recorded before mitigation, alongside prevention / mitigating measures, failure detection and the reliability classification.", formula: "Risk index = f(hazard severity, hazard frequency)" },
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

# 04 — Functional Modules

Each module is a workbench over a typed JSON document. This document lists what each module does,
the data it consumes, the results it produces, and the standard it follows.

---

## 1. Data Register (`.dreg`)

**Purpose:** the component baseline every other module imports from.

**Inputs per component**

| Field | Meaning |
|---|---|
| `tag` | Equipment tag / identifier |
| `description` | Human description |
| `system` | System or subsystem grouping |
| `qty` | Installed quantity |
| `lambda` | Failure rate (per hour) |
| `mttr` | Mean time to repair (hours) |
| `mission` | Mission time (hours) |
| `criticality` | Criticality class |
| `status` | Lifecycle / operational status |

**Operations**

- Create components manually or import from CSV.
- Edit in a grid with autosave.
- Sort, filter and select.
- Save as a `.dreg` document inside the project.

**Outputs:** the register table, summary counts, and a resolved asset list for other modules.

**Bridge:** `src/services/documents/project-register.ts` resolves the owning project's register for
any module document. Resolution order:

1. `Project/Data Register/Project.data`;
2. any `*.data` under `Project/Data Register/`;
3. any `*.data` under `Project/`;
4. a legacy register saved against the module scope;
5. the built-in starter register.

---

## 2. Reliability Block Diagram — RBD (`.rbd`)

**Purpose:** model system topology and compute system reliability/availability.

**Inputs**

- Diagram nodes (blocks) with position, type, title, linked asset, failure rate, MTTR, mission,
  reliability and redundancy count.
- Edges between nodes.
- Reusable groups with internal members and edges.

**Analysis**

- Series and parallel reliability.
- Failure rate aggregation and MTBF.
- Availability from failure rate and MTTR.
- Redundancy (`r` of `n`) evaluation.
- Group-level results with a recorded formula version (`rbd-sheet-v1`).
- Routing/path enumeration in `rbd-routing.ts`.

**Outputs:** block and system KPIs, group summary, explanation of the calculation, export.

**Workbench interaction**

- The left catalogue lists Data Register assets and reusable groups as compact 98 px cards.
  Asset cards use a 4 px blue rail (`#126496`); reusable groups use a 4 px purple rail
  (`#7055b5`). Cards turn teal and lift on hover.
- Click a card or drag it onto the canvas to add a block. Blocks are 196 × 108 with a 31 px
  `#f4f7f9` header, two-column λ/MTBF/MTTR metrics and a centred caption beneath the frame.
- **Select** mode supports click, Ctrl/Cmd-click to toggle a block, and drag-marquee selection.
  A marquee smaller than 4 × 4 px, or a click on empty canvas, clears the selection and any open
  menus. `Delete` removes the selected blocks or connector.
- **Pan** mode drags the canvas; a click without movement still clears the selection.
- Undo/redo keeps a 60-step history and responds to Ctrl/Cmd+Z and Ctrl/Cmd+Y.
- Select two or more blocks and choose **Name group** to create a reusable group. Groups are
  tagged `GRP-001`, `GRP-002`, … in creation order and are persisted with the document.

**UI:** `src/components/rbd/*`; engine `src/engine/rbd.ts`, `rbd-routing.ts`; shared helpers
`src/lib/rbd-core.ts`, `rbd-formulas.ts`, `rbd-workspace.ts`.

---

## 3. Fault Tree Analysis — FTA (`.fta`)

**Purpose:** top-down deductive failure analysis.

**Inputs**

- Top event, intermediate events, basic events.
- Gates: AND, OR, and other supported gate types.
- Basic-event failure rate and mission time.

**Analysis**

- Basic-event probability `1 − e^(−λt)`.
- Gate evaluation from input probabilities.
- Top-event probability and cut-set style reasoning.
- Gate formula display for explanation.

**Outputs:** event probabilities, top-event result, explanation, export.

**UI:** `src/components/fta/*`; engine `src/engine/fta.ts`.

---

## 4. Weibull Analysis (`.wbl`)

**Purpose:** life-data analysis per **IEC 61649:2008**.

**Inputs**

- Data points: time, quantity, suspended flag.
- Method: MRR, MLE or WeiBayes.
- Regression direction for MRR: x-on-y or y-on-x.
- Confidence level.

**Analysis**

- Two- and three-parameter Weibull.
- Median-rank plotting positions (Benard, Eq. 6).
- Adjusted ranks for suspended items (Eq. 7).
- Median rank regression (Annex E).
- Maximum likelihood for singly censored samples (Eqs. 17–18).
- B-lives and MTTF (Eqs. 19–20).
- WeiBayes with known shape (Eq. 48).
- Beta-binomial plotting bounds (Eqs. 39–40).
- Approximate confidence intervals: Fisher information for MLE, regression standard errors for MRR.

**Outputs:** shape (β), scale (η), location (γ) where applicable, B10/Bx lives, MTTF, probability
plot, confidence bounds, export.

**Caveat:** the source comments state that several IEC interval equations are approximate and the
UI labels them as such.

**UI:** `src/components/weibull/*`; engine `src/engine/weibull.ts`.

---

## 5. RAM Prediction — MIL-HDBK-217F (`.217f`)

**Purpose:** parts-stress reliability prediction per **MIL-HDBK-217F Notice 2**.

**Inputs**

- Part model (resistor, capacitor, IC, etc.).
- Stress ratios, temperature, environment, quality and model-specific factors.
- Part quantity and mission time.

**Analysis**

- Model lookup and default inputs.
- Factor breakdown (πT, πS, πQ, πE, …).
- Arrhenius temperature factor.
- Failure-rate calculation per part and roll-up.
- Environment definition lookup.

**Outputs:** part failure rates, factor table, total system rate, MTBF, export.

**UI:** `src/components/mil217f/*`; engine `src/engine/mil217f.ts`.

---

## 6. FMEA / FMECA (`.fmeca`)

**Purpose:** risk assessment per **EN 50126-1:2017**, with optional **MIL-STD-1629A** criticality.

**Inputs**

- FMECA items seeded from the Data Register.
- Failure modes per item.
- Severity and frequency (EN 50126 scales).
- Detection / occurrence data for MIL-STD-1629A mode.
- Mitigations and remarks.

**Analysis**

- EN 50126 frequency × severity → risk level (`intolerable`, `undesirable`, `tolerable`,
  `negligible`).
- Risk ranking and acceptability.
- Worst-risk roll-up across modes.
- Optional criticality number `Cm` / `Cr`.
- Frequency inference from a failure rate.

**Outputs:** risk matrix, per-item risk, criticality, mitigation status, export.

**Caveat:** `docs/operations/todolist.md` notes the EN 50126 table follows the inferred Annex C
structure and should be validated against the licensed standard before being used as a
certification basis.

**UI:** `src/components/fmeca/*`; engines `src/engine/fmeca.ts`, `en50126.ts`.

---

## 7. LCC — Preventive Maintenance (`.lccpm`)

**Purpose:** life-cycle cost of a preventive-maintenance programme per **IEC 60300-3-3:2017**.

**Inputs**

- Assets from the Data Register.
- PM tasks, intervals, labour and material costs.
- Discount rate, escalation rate, horizon.
- Cost categories and life-cycle stages.

**Analysis**

- Recurring cost present value and nominal value.
- Discount factors.
- Acquisition at t = 0; disposal discounted from the end of the horizon.
- Period table: day, month, 6 months, year, 5/10/20/35 years, custom.

**Outputs:** cost by stage and category, per-period cost, present value, export.

**UI:** `src/components/lcc/*`; engine `src/engine/lcc.ts`.

---

## 8. LCC — Corrective Maintenance (`.lcccm`)

Same engine and standard as PM, with a corrective-maintenance profile: failure-driven interventions,
repair costs, downtime/consequential cost and spares consumption.

---

## 9. Spare Parts (`.spares`)

**Purpose:** recommend stock levels for a target service level.

**Inputs**

- Assets from the Data Register.
- Demand rate (from failure rate and quantity), lead time, review period.
- Target service level, criticality.

**Analysis**

- Poisson PMF and CDF.
- Poisson quantile for the target service level.
- Expected backorders at a given stock level.
- Recommended service level by criticality.

**Outputs:** recommended stock per item, expected backorders, service level, cost, export.

**UI:** `src/components/spares/*`; engine `src/engine/spares.ts`.

---

## 10. RCIL and SCIL

**Status:** placeholder. Both pages render `UnderDevelopmentModule` with the message
"This module is under development." They are present in navigation but have no engine or document
type.

---

## 11. Project Files

**Purpose:** manage the account's project workspace.

**Capabilities**

- Create project folders, sub-folders and typed documents.
- Browse, search, sort, multi-select, rename, delete.
- Preview supported documents.
- Import CSV into the Data Register.
- Open a document in its workbench.
- Save a module document into any folder.

**Storage:** file tree metadata in the record store; document bodies in the connected Google
Drive/OneDrive.

---

## 12. Profile

Display name, avatar preset or uploaded photo. Account-scoped. Photo is served via
`/api/profile/image`.

---

## 13. Administration

- Create and delete password accounts (role `user`).
- List accounts.
- Invite OAuth subscribers by email and provider.
- Approve, update or revoke subscribers.
- Review contact enquiries.
- View audit events.

---

## 14. Export

`ExportDialog` renders the current module result to:

- PDF (jsPDF + autotable);
- DOCX (docx);
- XLSX (exceljs);
- PPTX (pptxgenjs);
- CSV;
- image (html-to-image / canvg).

Exports include inputs, computed results and method notes so a reviewer can reproduce the result.

---

## 15. Module ↔ document ↔ engine map

| Module | Extension | Engine | Page |
|---|---|---|---|
| Data Register | `.dreg` | — | `(workspace)/data-register` |
| RBD | `.rbd` | `rbd.ts`, `rbd-routing.ts` | `(workspace)/rbd` |
| FTA | `.fta` | `fta.ts` | `(workspace)/fta` |
| Weibull | `.wbl` | `weibull.ts` | `(workspace)/weibull` |
| MIL-217F | `.217f` | `mil217f.ts` | `(workspace)/mil-std-217f` |
| FMECA | `.fmeca` | `fmeca.ts`, `en50126.ts` | `(workspace)/fmeca` |
| LCC PM | `.lccpm` | `lcc.ts` | `(workspace)/lcc-pm` |
| LCC CM | `.lcccm` | `lcc.ts` | `(workspace)/lcc-cm` |
| Spare Parts | `.spares` | `spares.ts` | `(workspace)/spare-parts` |
| RCIL | — | — | `(workspace)/rcil` (placeholder) |
| SCIL | — | — | `(workspace)/scil` (placeholder) |

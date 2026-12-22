# RAMSport quality plan

Status: maintained baseline  
Owner: product maintainer  
Review: required for each production release

This plan defines pragmatic software quality controls for RAMSport. It supports an
ISO 9001-style quality system and software lifecycle practices. The product quality
review against ISO/IEC 25010:2023 is recorded in [PRODUCT_QUALITY.md](PRODUCT_QUALITY.md).
These records do not establish certification or full conformity with any standard.

## Controlled sources

- `docs/operations/` is the current operational baseline.
- `docs/operations/TRD.md` defines current product requirements.
- `compliance/compliance-matrix.md` maps implemented engineering methods and known gaps.
- `docs/specifications/` and `docs/status/` are historical unless a maintained document
  explicitly adopts their content.

## Change control

Every production change must identify its requirement or defect, affected modules, risk,
verification method and reviewer. Calculation changes require a controlled reference case,
expected value, units, tolerance, source and independent engineering review. Security,
storage and schema changes require migration, rollback and backup/restore consideration.

## Verification gates

`npm run check` is the intended automated gate. It runs strict TypeScript checking, the
workbench regression script, the static security scan and a production build. The individual
commands are `npm run typecheck`, `npm run test:workbench`, `npm run test:security` and
`npm run build`. As of 22 December 2026 the workbench script passes the current FMECA
heading and shared rate-format assertions; the other gates pass. Structural scans are evidence only; manual
and integration checks in `CHECKLIST.md` remain required until executable tests replace them.

A release record must capture source revision, package version, UTC execution time,
environment, commands, results, tester, reviewer, deviations and approval. Test results in
ordinary prose are snapshots, not permanent proof that a later revision passes.

## Records and protection

Environment files, `.ramsport-data/`, exports and audit records must never enter source or
deployment packages. Production data requires access control, retention, backup, restore
testing and disposal rules set by the deploying organization. Audit retention is currently
bounded and is not suitable as immutable regulatory evidence; see `todolist.md`.

## Nonconformity and corrective action

Record defects with severity, impact, affected version, containment, root cause, correction,
verification and closure approval. Reopen a defect if verification fails. High-risk defects
block release unless an accountable owner documents and approves a time-bounded deviation.

## Release decision

Release approval requires the automated gate, applicable manual checks, resolved or accepted
risks, current traceability, verified backup/restore arrangements and an independent review
of safety- or calculation-significant changes. RAMSport must be described as supporting the
listed methods, not as certified, until an authorized assessment establishes otherwise.

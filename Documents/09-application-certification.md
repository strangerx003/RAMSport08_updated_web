# 09 — Application Certification

## 1. What "certification" means here

Application certification is an **independent, evidence-based judgement** that a specific build of
RAMSport satisfies a defined set of criteria — functional correctness, security, quality,
documentation and operational readiness — to a stated confidence level.

It is **not**:

- a claim that the RAMS calculations are certified by an external body;
- a claim of ISO/IEC 25010 or ISO/IEC 27001 conformity;
- a substitute for a licensed-standard review of EN 50126 or MIL-HDBK-217F.

**No certification has been issued.** This document defines the criteria, the evidence that
exists, and the work required before a certificate could honestly be signed.

## 2. Purpose

Certification gives three groups confidence:

| Audience | Question answered |
|---|---|
| Customers / auditors | Can this build be trusted for RAMS studies and reporting? |
| Engineering management | Is the product fit to release and support? |
| Operators / IT | Is it deployable, securable and maintainable? |

The output is a **certification report** with a pass/fail per criterion, a build identifier, and a
list of exceptions.

## 3. Certification scope

### In scope

- The Next.js application in this repository at version `2.0.0`.
- Authentication, authorisation, session handling.
- The nine analysis engines and their workbenches.
- Project file handling and cloud storage integration.
- Export generation.
- Administration.
- Deployment configuration (`render.yaml`, `vercel.json`).
- Documentation set in `Documents/`.

### Out of scope

- The correctness of Google Drive / Microsoft OneDrive themselves.
- The user's network and browser.
- The licensed text of the cited standards.
- Legal / regulatory acceptance of results.

## 4. Certification criteria

Each criterion is scored **Met / Partial / Not met**, with evidence.

### C1 — Functional completeness

- Every advertised module opens, computes and saves.
- Data Register is the single source of components.
- Export produces a readable report.
- **Evidence:** `src/app/(workspace)/*`, `src/engine/*`, `src/components/reporting/*`.

### C2 — Calculation integrity

- Each engine matches independent reference cases within a stated tolerance.
- Method and assumptions are documented in the UI and report.
- **Evidence required:** unit tests with published examples (not yet present).

### C3 — Security

- Authentication, session, ownership, input validation and headers implemented.
- No High/Critical vulnerability in a current scan.
- Authorised local penetration test completed; independent test still recommended.
- **Evidence:** doc 07; doc 14 (local offensive audit, fixes and re-test).

### C4 — Data protection and privacy

- Personal data minimised.
- Secrets encrypted and never exposed.
- Retention defined.
- **Evidence:** docs 05, 07.

### C5 — Quality process

- Typecheck, regression, build and tests pass in CI.
- Defect log clear of High/Critical items.
- **Evidence:** doc 08; `npm run check` passes locally (CI wiring still to add).

### C6 — Documentation

- System, flow, API, security, quality, operations and user docs exist and match the code.
- **Evidence:** this `Documents/` set.

### C7 — Operational readiness

- Reproducible build and deploy.
- Health check, environment contract, backup/restore, monitoring.
- **Evidence:** doc 10, `render.yaml`, `vercel.json`.

### C8 — Traceability

- Each requirement maps to code and to evidence.
- **Evidence:** doc 12, `compliance/compliance-matrix.md`.

### C9 — Standards alignment

- Claimed standards are implemented to the clause level, with gaps disclosed.
- **Evidence:** `compliance/compliance-matrix.md`.

### C10 — Supportability

- Known limitations documented.
- User manual available.
- **Evidence:** docs 04, 11, 13.

## 5. Readiness assessment (current build)

| Criterion | Score | Rationale |
|---|---|---|
| C1 Functional completeness | **Met** | All nine modules have pages, engines and save/export paths; RCIL/SCIL are explicitly placeholders |
| C2 Calculation integrity | **Not met** | No independent numerical validation in repo |
| C3 Security | **Partial** | Strong controls; authorised local audit completed and issues fixed (doc 14); independent pen test still recommended |
| C4 Data protection | **Met** | Encryption, minimisation, retention documented |
| C5 Quality process | **Partial** | `npm run check` passes; no unit/E2E tests or lint yet |
| C6 Documentation | **Met** | This set is complete and code-verified |
| C7 Operational readiness | **Partial** | Deploy config present; backup/monitoring not automated |
| C8 Traceability | **Partial** | Matrix exists; some rows are "Partial"/"Gap" |
| C9 Standards alignment | **Partial** | Honest gaps disclosed; EN 50126 table inferred |
| C10 Supportability | **Met** | Limitations and manual documented |

**Overall: Not certifiable today.** Five criteria are Partial and one is Not met. None of the gaps
is architectural; they are verification and process gaps.

## 6. Evidence index

| Evidence | Location | Status |
|---|---|---|
| Source code | `src/` | Present |
| Typecheck | `tsc --noEmit` | Pass |
| Regression script | `scripts/verify-workbench.mjs` | Pass |
| Security regression | `scripts/verify-security.mjs` | Pass |
| API security smoke | `scripts/verify-api-security.mjs` | Pass (10 live checks) |
| Production build | `next build` | Pass |
| Unit tests | — | Absent |
| E2E tests | — | Absent |
| Compliance matrix | `compliance/compliance-matrix.md` | Present |
| Security controls | `Documents/07-security-and-threat-model.md` | Present |
| Threat model | `Documents/07`, `docs/operations/THREAT_MODEL.md` | Present |
| Deployment config | `render.yaml`, `vercel.json` | Present |
| Penetration test | `Documents/14-offensive-security-audit.md` | Present (authorised local audit) |
| Dependency scan | `npm audit` | Pass (0 vulnerabilities) |
| Performance benchmark | — | Absent |
| Accessibility audit | — | Absent |

## 7. Certification roadmap

### Phase 1 — Make the gates green (1–2 weeks)

1. Fix `scripts/verify-workbench.mjs` to the current account model. **Done.**
2. Run `npm run check` in CI and make it required. **Local pass; CI wiring still to add.**
3. Add ESLint and a lint gate.
4. Add `npm audit` / Dependabot. **`npm audit` clean; CI automation still to add.**

### Phase 2 — Prove the calculations (2–4 weeks)

5. Add unit tests for every engine with published reference cases.
6. Record tolerances and publish a validation report.
7. Validate the EN 50126 matrix against the licensed standard.

### Phase 3 — Prove the security (2–3 weeks)

8. Independent penetration test.
9. Fix findings; re-test.
10. Add edge rate limiting and external audit logging.
11. Replace CSP `unsafe-inline` with nonces.

### Phase 4 — Prove the operations (1–2 weeks)

12. Automate database backup/restore test.
13. Add uptime and error monitoring.
14. Document an incident response runbook.
15. Run a staging smoke test of the full user journey.

### Phase 5 — Certify

16. Freeze a build (tag + commit SHA).
17. Assemble the evidence pack.
18. Independent reviewer scores C1–C10.
19. Issue the certificate with exceptions and an expiry date.

## 8. Certificate template (when ready)

```text
RAMSport Application Certification

Build:            <version> (<git sha>)
Date:             <date>
Scope:            Documents/09 §3
Criteria:         C1–C10
Result:           <Met / Met with exceptions / Not met>
Exceptions:       <list>
Evidence pack:    <link / hash>
Valid until:      <date or next material change>
Assessor:         <name / organisation>
```

## 9. Statement

> This review found a well-architected, type-safe Beta application with strong authentication and
> ownership controls, honest standards documentation, and a complete module set. The quality gate is
> now green and the authorised local security audit found and fixed eight issues (doc 14). It is
> **not yet certifiable** because the engines lack independent numerical validation, there is no
> unit/E2E/lint automation, and no independent security or operational assurance has been performed.
> The gaps are closable without redesign.

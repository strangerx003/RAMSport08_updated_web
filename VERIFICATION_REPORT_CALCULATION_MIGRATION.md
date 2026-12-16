# Independent verification report — calculation migration

Date: 2026-12-14  
Scope: server-authoritative calculation migration  
Review role: independent technical verifier (read-only review; no implementation changes)

Follow-up remediation deployment: production deployment `2YnnTgfATu1vbBteTbPt8QX7sobf`,
aliased to `https://ramsport08.vercel.app`.

This is an engineering verification review, not an EN 50126/50128/50129
certification, ISA, or AsBo assessment. Formal assurance also requires an
approved lifecycle plan, competent independent personnel, controlled baselines,
requirements evidence, validation, and safety-case records.

## Verdict

**CONDITIONAL FAIL / NOT VERIFIED**

The protected endpoints, authentication, permission checks, and private
responses are present. The migration cannot yet be marked verified because
authoritative calculation code remains in client bundles and the required
golden-reference, robustness, and client/server equivalence evidence is absent.

## Findings and disposition

| ID | Severity | Finding | Evidence | Disposition |
| --- | --- | --- | --- | --- |
| V-01 | Critical | No independent requirements-to-test evidence exists. | `SECURITY_CALCULATION_MIGRATION.md` only records typecheck/build. | Open |
| V-02 | High | RBD calculation engines remain imported by the client. | `src/components/rbd/DiagramEditor.tsx` | Open |
| V-03 | High | FTA reliability helpers remain available in the client bundle. | `src/components/fta/FTAEditor.tsx` | Open |
| V-04 | High | RBD group creation still calculates and persists metrics locally. | `src/components/rbd/DiagramEditor.tsx` around group creation | Open |
| V-05 | High | No golden-reference or independent numerical-equivalence tests. | No test evidence found | Open |
| V-06 | High | FTA gate validation accepted arbitrary `event ` / `gate ` prefixes. | `src/server/calculations/rbd-fta.ts` | Fixed with exact allow-list; deployed |
| V-07 | High | Negative/unbounded FTA rates, MTTR, and mission values were not rejected. | `src/server/calculations/rbd-fta.ts` | Fixed for negative values; upper-bound/complexity tests remain open |
| V-08 | Medium | Duplicate FTA asset identifiers could overwrite one another. | `src/server/calculations/rbd-fta.ts` | Fixed with uniqueness validation |
| V-09 | Medium | FTA duplicate edges were not rejected; cycles/parent structure/arity remain open. | `src/server/calculations/rbd-fta.ts` | Duplicate edges fixed; topology tests remain open |
| V-10 | Medium | RBD negative rates/MTTR and duplicate links were not rejected. | `src/server/calculations/rbd-fta.ts` | Fixed with validation; deployed |
| V-11 | Medium | FTA calculation can submit stale state immediately after a state update. | `src/components/fta/FTAEditor.tsx` | Open |
| V-12 | Medium | Calculation endpoints are not bound to an owned document/version. | `src/server/api.ts` | Open |
| V-13 | Medium | Calculation-specific rate limiting is absent. | `src/server/api.ts` | Open |
| V-14 | Medium | LCC and Spare Parts document validation is shallow. | `src/server/api.ts` | Open |
| V-15 | Low | Migration comments and tracker status overstate completion. | `src/server/api.ts`, tracker | Corrected by this report |

## Passed controls

- Authenticated session required for calculation routes.
- Module permission checks are present.
- Request size limits exist.
- Calculation responses are private and `no-store`.
- Generic server errors are not exposed to clients.
- Existing UI result shapes were preserved at the API boundary.
- Typecheck and production build completed successfully.

## Required verification evidence

The following IDs are the minimum traceability baseline:

| Test ID | Requirement / verification objective | Status |
| --- | --- | --- |
| CAL-RBD-001 | Deterministic single-block and series reference results | Open |
| CAL-RBD-002 | Disconnected, cyclic, duplicate-link, and invalid-input rejection | Open |
| CAL-FTA-001 | AND/OR/XOR/NOT reference results | Open |
| CAL-FTA-002 | Invalid gate, topology, asset, and numeric-input rejection | Open |
| CAL-MOD-001 | Client/server result equivalence for every migrated module | Open |
| SEC-CAL-001 | Unauthenticated request rejected | Open |
| SEC-CAL-002 | Unauthorized module rejected | Open |
| SEC-CAL-003 | Calculation response is private and uncached | Open |
| SEC-CAL-004 | Oversized/malformed payload rejected | Open |
| SEC-CAL-005 | Rate/complexity abuse controlled | Open |
| TRC-CAL-001 | Requirement, implementation, test, reviewer, date, and commit linked | Open |

## Standards basis

The review uses EN 50126/EN 50128/EN 50129-style verification concepts:
documented lifecycle evidence, traceability, verification/validation separation,
and independence. It does not claim compliance or certification. The standards
family covers RAMS, railway software, and safety-related signalling systems;
the exact applicable edition and SIL/assurance target must be confirmed by the
project’s competent safety authority.


# 12 — Traceability

## 1. Purpose

This matrix links each requirement to the code that implements it and to the evidence that proves
it. It complements `compliance/compliance-matrix.md`, which drills into standards clauses.

**Status key**

| Status | Meaning |
|---|---|
| Implemented | Code exists and the behaviour is exercised or directly inspectable |
| Partial | Core behaviour exists but a sub-requirement or verification is missing |
| Gap | Not implemented |
| Drift | Documented behaviour differs from the code |

## 2. Functional requirements

| ID | Requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| F-01 | Users sign in with username/password | `src/server/api.ts` `login`, `src/server/users.ts`, `src/server/crypto.ts` | Manual sign-in; typecheck | Implemented |
| F-02 | Users sign in with Google/Microsoft | `src/server/cloud-auth.ts`, `src/server/api.ts` OAuth routes | Provider config check | Implemented |
| F-03 | OAuth access is invitation/subscriber gated | `cloud-auth.ts` `isSubscriberAuthorized`, `validateInvitation` | `/unauthorized` flow | Implemented |
| F-04 | Session is a signed HttpOnly cookie | `src/server/session.ts` | Cookie attributes in source | Implemented |
| F-05 | Session expires after 8 hours | `session.ts` | Source constant | Implemented |
| F-06 | Admin routes require admin role | `api.ts` `requireUser(request, true)` | Source | Implemented |
| F-07 | Admin can create/delete users | `api.ts` `createUser`, `deleteUser` | Admin UI | Implemented |
| F-08 | Admin can invite subscribers | `api.ts` `sendInvitation`, `cloud-auth.ts` | Admin UI | Implemented |
| F-09 | Admin can review enquiries | `api.ts` `listEnquiries`, `contact.ts` | Admin UI | Implemented |
| F-10 | Users manage projects/folders/documents | `src/components/files/FileManager.tsx`, `api.ts` file handlers | File manager | Implemented |
| F-11 | File operations require cloud storage | `api.ts` `requireCloudStorage` | 409 message | Implemented |
| F-12 | Documents are typed JSON with known extensions | `src/lib/document-kinds.ts`, `document-context.ts` | Registry | Implemented |
| F-13 | Data Register is the component source | `src/services/documents/project-register.ts` | Resolver | Implemented |
| F-14 | RBD computes series/parallel/redundancy | `src/engine/rbd.ts`, `rbd-routing.ts` | Module | Implemented |
| F-15 | FTA evaluates gates and top event | `src/engine/fta.ts` | Module | Implemented |
| F-16 | Weibull supports MRR/MLE/WeiBayes | `src/engine/weibull.ts` | Module | Implemented |
| F-17 | MIL-217F predicts part failure rates | `src/engine/mil217f.ts` | Module | Implemented |
| F-18 | FMECA applies EN 50126 risk | `src/engine/fmeca.ts`, `en50126.ts` | Module | Implemented |
| F-19 | LCC computes PM and CM cost | `src/engine/lcc.ts` | Modules | Implemented |
| F-20 | Spares recommends stock via Poisson | `src/engine/spares.ts` | Module | Implemented |
| F-21 | Users export results | `src/components/reporting/ExportDialog.tsx` | Export UI | Implemented |
| F-22 | Users edit profile/avatar | `api.ts` profile handlers, `src/components/profile` | Profile page | Implemented |
| F-23 | Public contact form | `src/server/contact.ts` | Public endpoint | Implemented |
| F-24 | Health endpoint | `api.ts` `/api/health` | `render.yaml` check | Implemented |
| F-25 | RCIL and SCIL modules | `UnderDevelopmentModule` | Navigation | Gap (placeholder) |

## 3. Non-functional requirements

| ID | Requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| N-01 | Browser is untrusted; server authorises every call | `api.ts`, `session.ts` | Source | Implemented |
| N-02 | Account data is isolated per account | `rowKey(...)` with `accountId` | Source | Implemented |
| N-03 | Passwords are hashed with PBKDF2 310k | `crypto.ts` | Source | Implemented |
| N-04 | OAuth tokens are encrypted at rest | `crypto.ts` AES-256-GCM, `cloud-auth.ts` | Source | Implemented |
| N-05 | Security headers and CSP | `next.config.ts` | Source | Implemented |
| N-06 | API responses are not cached | `next.config.ts` | Source | Implemented |
| N-07 | Input validation and path safety | `api.ts` validators | Source | Implemented |
| N-08 | Production uses PostgreSQL | `store.ts`, `render.yaml` | `/api/health` | Implemented |
| N-09 | Local development works without a database | `store.ts` filesystem fallback | `/api/health` | Implemented |
| N-10 | Reproducible build | `package-lock.json`, `npm ci` | CI config | Implemented |
| N-11 | Quality gate passes | `npm run check` | `npm run check` (pass) | Implemented |
| N-12 | Engine results are independently validated | — | — | Gap |
| N-13 | Automated tests (unit/E2E) | — | — | Gap |
| N-14 | Lint gate | — | — | Gap |
| N-15 | Dependency scanning | `npm audit` | 0 vulnerabilities (doc 14) | Implemented (manual) |
| N-16 | Accessibility audit | — | — | Gap |
| N-17 | Penetration test | `Documents/14` | Authorised local audit | Partial (independent test pending) |
| N-18 | Backup/monitoring automation | — | doc 10 | Partial |

## 4. Standards traceability (summary)

| Standard | Clause / topic | Code | Status |
|---|---|---|---|
| IEC 61649:2008 | Weibull plotting, MRR, MLE, B-lives, WeiBayes | `src/engine/weibull.ts` | Implemented (approx. CIs) |
| MIL-HDBK-217F Notice 2 | Part-stress models, π factors | `src/engine/mil217f.ts` | Implemented (subset of part types) |
| EN 50126-1:2017 | Frequency/severity/risk matrix | `src/engine/en50126.ts` | Partial (inferred Annex C) |
| MIL-STD-1629A | Criticality `Cm`/`Cr` | `src/engine/fmeca.ts` | Partial (optional mode) |
| IEC 60300-3-3:2017 | Life-cycle cost stages/categories | `src/engine/lcc.ts` | Implemented |
| ISO/IEC 25010:2023 | Quality model | `Documents/08` | Assessment only |
| OWASP ASVS / Top 10 | Security controls | `Documents/07` | Partial |
| WCAG 2.2 AA | Accessibility | UI components | Not verified |

## 5. Documentation traceability

| Topic | Authoritative document | Superseded / stale source |
|---|---|---|
| System overview | `Documents/01` | `README.md` (partly) |
| Architecture | `Documents/02` | `docs/operations/STRUCTURE.md` |
| App flow | `Documents/03` | `docs/operations/APP_FLOW.md` |
| Modules | `Documents/04` | `docs/operations/PRODUCT_STATUS.md` |
| Data/API | `Documents/05` | `docs/operations/BACKEND_SCHEMA.md` |
| Auth | `Documents/06` | `docs/operations/AUTH.md` |
| Security | `Documents/07` | `docs/operations/SECURITY.md`, `THREAT_MODEL.md` |
| Quality | `Documents/08` | `docs/operations/QUALITY_PLAN.md`, `PRODUCT_QUALITY.md` |
| Certification | `Documents/09` | — |
| Deployment | `Documents/10` | `docs/operations/DEPLOY.md`, `ENV.md` |
| User manual | `Documents/11` | `docs/operations/MANUAL.md` |
| Traceability | `Documents/12` | `docs/operations/TRACEABILITY.md` |
| Review findings | `Documents/13` | — |
| Offensive audit | `Documents/14` | — |

## 6. Verification coverage

| Area | Covered by | Coverage |
|---|---|---|
| Type safety | `tsc --noEmit` | All source |
| Structural contract | `scripts/verify-workbench.mjs` | Pass |
| Security hardening | `scripts/verify-security.mjs` | Static checks |
| API security | `scripts/verify-api-security.mjs` | 10 live checks (local) |
| Engines | — | None |
| API | — | None automated |
| UI | — | None automated |
| Security | Manual review + local audit (doc 14) | Partial (independent test pending) |
| Deployment | `render.yaml` / `vercel.json` | Config only |

## 7. Open traceability actions

1. ~~Update `scripts/verify-workbench.mjs` to the current account model (F-01, D1).~~ Done.
2. Add unit tests per engine and link them in this matrix (N-12, N-13).
3. Add API integration tests for auth, ownership, 409 and admin paths (N-01, N-02, F-11).
4. Reconcile `docs/operations/*` with this set or mark it superseded (documentation drift).
5. Validate the EN 50126 matrix against the licensed standard (standards traceability).
6. Record an accessibility and penetration test result (N-16, N-17).

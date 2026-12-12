# 08 — Quality Assurance

## 1. Purpose

This document defines how RAMSport's quality is assessed, what evidence exists in the repository,
and what remains unverified. It uses **ISO/IEC 25010:2023** as the assessment model. It is a
project review, not an ISO conformity claim.

## 2. Quality model (ISO/IEC 25010:2023)

| Characteristic | What it means for RAMSport | Current evidence | Verification status |
|---|---|---|---|
| Functional suitability | Engines compute the right RAMS results | Engines in `src/engine/`; module docs; export dialogs | **Partial** — no independent reference cases |
| Performance efficiency | Workbenches stay responsive with large registers | Client-side engines, memoised results, debounced saves | **Partial** — no load benchmark |
| Compatibility | Works in modern browsers; portable JSON documents | Next.js 16/React 19; typed extensions | **Partial** — no cross-browser matrix |
| Interaction capability | Usable, accessible UI | Labelled controls, keyboard shortcuts in file manager, responsive shell | **Partial** — no WCAG 2.2 AA audit |
| Reliability | Data survives failures; saves are atomic | PostgreSQL optimistic concurrency; filesystem fallback | **Partial** — no chaos/failure test |
| Security | See doc 07 | PBKDF2, HMAC, AES-GCM, CSP, ownership keys | **Partial** — authorised local audit done (doc 14); independent pen test pending |
| Maintainability | Code can be changed safely | Modular engines, single API, TypeScript strict | **Partial** — large `api.ts`; no unit tests |
| Portability | Runs on Render/Vercel/Docker | `render.yaml`, `vercel.json`, `.dockerignore` | **Good** — configuration present |

## 3. Quality gates

`package.json` defines:

```text
typecheck       tsc --noEmit
test:workbench  node scripts/verify-workbench.mjs
test:security   node scripts/verify-security.mjs
test:api        node scripts/verify-api-security.mjs   (needs a running instance)
build           next build
check           typecheck && test:workbench && test:security && build
```

### 3.1 Current gate results (review date)

| Gate | Command | Result | Notes |
|---|---|---|---|
| TypeScript | `tsc --noEmit` | **PASS** | Clean compile |
| Regression script | `node scripts/verify-workbench.mjs` | **PASS** | Updated to the current account/UI model (see doc 13) |
| Security regression | `node scripts/verify-security.mjs` | **PASS** | Static checks for the hardening in doc 14 |
| API security smoke | `node scripts/verify-api-security.mjs` | **PASS** | 10 live checks against a local instance (doc 14) |
| Production build | `next build` | **PASS** | 20 routes generated |
| Dependency scan | `npm audit` | **PASS** | 0 vulnerabilities after the `dompurify` override |
| Lint | — | Not configured | No ESLint script in `package.json` |
| Unit tests | — | None | Engines have no unit test suite |
| E2E tests | — | None | `playwright-core` is a dev dependency but no spec files |

**Consequence:** `npm run check` now passes end to end. The remaining quality gaps are the absence
of numerical unit tests, E2E tests, lint and accessibility automation — verification gaps, not
release-gate failures.

### 3.2 What the regression script checks

`scripts/verify-workbench.mjs` walks the source and asserts, among other things:

- the server-backed architecture (no browser-owned data store);
- the presence of the analysis modules and the Data Register bridge;
- the deployment configuration;
- seeded account expectations (currently stale).

It is a structural/contract check, not a numerical test.

## 4. Test strategy (recommended)

| Level | Scope | Suggested tooling |
|---|---|---|
| Unit | Every engine function against published worked examples | Node test runner / Vitest |
| Property | RBD series/parallel identities; Poisson bounds | fast-check |
| Integration | `/api/*` auth, ownership, validation, 409 behaviour | Supertest / route handler harness |
| Contract | Document extension ↔ workbench mapping | Existing script, updated |
| E2E | Sign-in → register → module → save → export | Playwright |
| Accessibility | WCAG 2.2 AA on all workspace pages | axe-core |
| Performance | 1k-component register, 500-node RBD | Lighthouse / custom benchmark |
| Security | Auth bypass, CSRF, path traversal, XSS | Manual + ZAP |

## 5. Reference-case validation plan

Each engine should be validated against at least two independent sources:

| Engine | Reference |
|---|---|
| Weibull | IEC 61649 worked examples; a commercial tool (e.g. ReliaSoft) |
| MIL-217F | MIL-HDBK-217F Notice 2 examples; a published calculator |
| FMECA / EN 50126 | Licensed EN 50126-1 Annex C matrix |
| LCC | IEC 60300-3-3 examples; a spreadsheet cross-check |
| Spares | Poisson tables / a textbook example |
| RBD / FTA | Hand-calculated small networks and trees |

Results should be recorded as a table of input → expected → actual → tolerance, and committed as
test fixtures.

## 6. Defect log (from this review)

| ID | Severity | Description | Location | Status |
|---|---|---|---|---|
| D1 | High | Regression script asserts removed `test` account; `npm run check` fails | `scripts/verify-workbench.mjs:162` | **Fixed** — assertions updated to the current model |
| D2 | Medium | Docs claim MongoDB; code is PostgreSQL-only | `docs/operations/*` | Open (doc drift) |
| D3 | Medium | Docs claim `test`/`user` accounts; only `siva905` is seeded | `MANUAL.md`, `CHECKLIST.md`, `todolist.md` | Open (doc drift) |
| D4 | Medium | Backend schema doc omits cloud/invitation/subscriber/enquiry keys | `BACKEND_SCHEMA.md` | Open (doc drift) |
| D5 | Low | LCC/Spares marked "Planned" but implemented | `PRODUCT_STATUS.md` | Open (doc drift) |
| D6 | Low | RCIL/SCIL are placeholders but appear as modules | navigation | Accepted (labelled under development) |

## 7. Metrics to track

- Typecheck/build pass rate (target 100% on `main`).
- Regression script pass rate (target 100%).
- Unit-test line coverage of `src/engine` (target ≥ 90%).
- Number of open High/Critical defects (target 0 at release).
- Lighthouse performance/accessibility scores (target ≥ 90).
- Dependency vulnerabilities (target 0 High/Critical).

## 8. Definition of done for a release

1. `npm run check` passes end to end.
2. Regression script updated to the current account model.
3. Engine unit tests exist and pass for every module.
4. No open High/Critical defect.
5. Security checklist in doc 07 complete.
6. Documentation set in `Documents/` matches the code.
7. A tagged build is deployed to staging and smoke-tested.

## 9. Quality conclusion

The codebase is **well-structured and type-safe**, with clear separation between engines, UI and
server. The quality gate is now green: typecheck, the regression script and the production build all
pass, and `npm audit` is clean. The main remaining quality gap is **verification breadth**: there are
no numerical unit tests, no E2E suite, and no lint/accessibility automation. Those are addressable
without architectural change and should be closed before any certification claim.

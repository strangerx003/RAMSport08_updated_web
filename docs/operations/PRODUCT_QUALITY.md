# Product quality baseline

Working reference: [ISO/IEC 25010:2023](https://www.iso.org/standard/78176.html).
This standard provides a model for specifying and evaluating software quality; it does
not prescribe a folder layout. This record maps the model to RAMSport's current evidence.
It is a project review, not an ISO conformity or certification claim.

| Quality characteristic | Current evidence | Open verification |
|---|---|---|
| Functional suitability | Calculation engines in `src/engine/`; requirements in `TRD.md` and `TRACEABILITY.md` | Independent reference cases and end-to-end API tests |
| Performance efficiency | Client and server are separated; production build is available | Repeatable load and browser performance measurements |
| Compatibility | Document import/export and same-origin API | Cross-browser and supported-file compatibility matrix |
| Interaction capability | Responsive UI and accessible labels in components | WCAG 2.2 AA audit with keyboard and assistive technology |
| Reliability | PostgreSQL record versions and atomic filesystem fallback in `src/server/store.ts` | Backup restore drill, failure recovery and concurrency tests |
| Security | Signed sessions, ownership checks, origin validation and security headers | Dynamic authorization tests and external review |
| Maintainability | Routes in `src/app/`, UI by feature in `src/components/`, pure engines in `src/engine/`, server modules in `src/server/` | Break up remaining large modules, review dependencies and enforce boundaries |
| Flexibility | Server store abstraction and deployment configuration | Reproducible deployment on each supported host |
| Safety | Engineering results and traceability are available | Independent assessment of safety-significant calculations and use limits |

## Repository placement rules

- `src/app/`: Next.js routing and thin route adapters.
- `src/components/<feature>/`: React screens and feature UI.
- `src/engine/`: calculation and geometry without browser, React or server dependencies.
- `src/server/<feature>.ts`: server-side validation, persistence and external services.
- `src/services/`: browser clients for the application API.
- `public/website/`: public landing page, its assets, manifest and capability PDF.
- `public/brand/` and `public/avatars/`: static assets used by the workspace.
- `scripts/`: repeatable checks, deployment helper and layout/capture utilities.
- `docs/operations/`: maintained documents. `docs/status/` and `docs/specifications/`
  are historical records and must not be used as current release evidence.

## Current gate result

`npm run typecheck`, `npm run test:security` and `npm run build` pass as of 20 December 2026.
The workbench script `scripts/verify-workbench.mjs` fails one pre-existing FMECA assertion:
it expects the heading `Failure ID [No]`, which the current worksheet no longer renders at
that point. Record the gate as not fully passing until that assertion and the intended FMECA
layout are reconciled. See [../DEPLOYMENT_READINESS.md](../DEPLOYMENT_READINESS.md).

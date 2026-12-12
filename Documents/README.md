# RAMSport — Documentation Set

This folder is the authoritative, rechecked documentation for the RAMSport application in this
repository (`RAMSport08 - updated_new web`). It was produced from a direct read of the source
code, configuration, scripts and existing docs, not from marketing material.

**Review date:** 4 December 2026
**Application version:** `package.json` → `2.0.0`
**Reviewer role:** Application / quality / security review

---

## How to read this set

| # | Document | Purpose |
|---|---|---|
| 01 | [System Overview](01-system-overview.md) | What RAMSport is, who uses it, scope and boundaries |
| 02 | [Architecture](02-architecture.md) | Runtime topology, layers, technology stack |
| 03 | [Application Flow](03-application-flow.md) | End-to-end user and request flows |
| 04 | [Functional Modules](04-functional-modules.md) | Every module, its inputs, outputs and standards basis |
| 05 | [Data Model and API](05-data-model-and-api.md) | Storage keys, records, HTTP contract |
| 06 | [Authentication and Access Control](06-authentication-and-access-control.md) | Sessions, roles, OAuth, ownership |
| 07 | [Security and Threat Model](07-security-and-threat-model.md) | Controls, threats, residual risk |
| 08 | [Quality Assurance](08-quality-assurance.md) | Quality model, gates, test evidence, gaps |
| 09 | [Application Certification](09-application-certification.md) | Certification purpose, readiness, evidence index |
| 10 | [Deployment and Operations](10-deployment-and-operations.md) | Environment, build, run, backup, monitoring |
| 11 | [User Manual](11-user-manual.md) | Day-to-day operation of the application |
| 12 | [Traceability](12-traceability.md) | Requirements → code → evidence |
| 13 | [Application Review Findings](13-application-review-findings.md) | Recheck results, defects, documentation drift |
| 14 | [Offensive Security Audit](14-offensive-security-audit.md) | Authorised local testing, confirmed findings, fixes, re-test |

---

## Status at a glance

- **Product stage:** Beta. Calculations, storage model and report layouts may still change.
- **Architecture:** Single Next.js 16 application; browser is untrusted; all state is server-side.
- **Persistence:** PostgreSQL in production (`DATABASE_URL` / `POSTGRES_URL`), local filesystem
  store as a development fallback.
- **Project files:** Stored in the **user's own Google Drive or Microsoft OneDrive** via delegated
  OAuth. The server does not hold project file bodies unless the account has connected a provider.
- **Quality gate:** TypeScript typecheck, the regression script
  `scripts/verify-workbench.mjs`, and the production build all **pass**; `npm run check` is green.
- **Security audit:** An authorised local offensive review was completed on 4 December 2026. Eight
  confirmed issues were fixed and re-tested; `npm audit` reports 0 vulnerabilities. Repeatable checks
  live in `scripts/verify-security.mjs` (static) and `scripts/verify-api-security.mjs` (live). See
  [doc 14](14-offensive-security-audit.md). Remaining items are operational hardening.
- **Certification claim:** None. Documents 08 and 09 map the application to ISO/IEC 25010 and
  related standards, but no external certification has been performed.

> **Important:** Earlier documents under `docs/operations/` contain statements that are no longer
> true (MongoDB references, extra seeded accounts). Where they conflict with this set, **this set
> wins**, because it was verified against the current source. The drift is itemised in
> [doc 13](13-application-review-findings.md).

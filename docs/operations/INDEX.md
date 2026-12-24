# RAMSport documentation

All maintained product and engineering documentation belongs in this directory. This is the
server-backed build: the Next.js `/api/*` route handler stores accounts, profiles, remembered
locations, module snapshots and audit events in PostgreSQL (or a filesystem fallback for local
development). Engineering documents are stored in the signed-in subscriber's Google Drive or
Microsoft OneDrive after they connect a provider; the server stores the encrypted delegated
tokens and file metadata.

| Document | Purpose |
|---|---|
| [MANUAL.md](MANUAL.md) | Step-by-step user manual: start, sign in, and use every module |
| [APP_FLOW.md](APP_FLOW.md) | User journeys, state transitions and module boundaries |
| [AUTH.md](AUTH.md) | Server authentication, signed sessions and authorization matrix |
| [SECURITY.md](SECURITY.md) | Implemented controls and operating requirements |
| [THREAT_MODEL.md](THREAT_MODEL.md) | Assets, boundaries, threats and residual risks |
| [RLS_POLICIES.md](RLS_POLICIES.md) | Account-scoping rules for server records |
| [ENV.md](ENV.md) | Environment variables |
| [BACKEND_SCHEMA.md](BACKEND_SCHEMA.md) | Server storage model (drivers, records and keys) |
| [TRD.md](TRD.md) | Technical requirements |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Delivery state and security milestones |
| [UI_UX_DESIGN.md](UI_UX_DESIGN.md) | Interaction and visual requirements |
| [DEPLOY.md](DEPLOY.md) | Vercel, Render and Hugging Face hosting, PostgreSQL and backups |
| [STRUCTURE.md](STRUCTURE.md) | Repository layout and file-placement rules |
| [CHECKLIST.md](CHECKLIST.md) | Pre-release and regression checks |
| [PRODUCT_STATUS.md](PRODUCT_STATUS.md) | Beta scope, released modules and known constraints |
| [todolist.md](todolist.md) | Open decisions and limitations |
| [QUALITY_PLAN.md](QUALITY_PLAN.md) | Quality controls, responsibilities and release evidence |
| [PRODUCT_QUALITY.md](PRODUCT_QUALITY.md) | ISO/IEC 25010 quality characteristics, evidence and open gaps |
| [TRACEABILITY.md](TRACEABILITY.md) | Requirements-to-implementation verification map |
| [N8N_WORKFLOW_FMECA.md](N8N_WORKFLOW_FMECA.md) | n8n integration for the FMECA calculation endpoint |
| [TRACKER.md](TRACKER.md) | Administrator Tracker and optional monitoring notes |

Supporting records outside this folder:

| Document | Purpose |
|---|---|
| [../DEPLOYMENT_READINESS.md](../DEPLOYMENT_READINESS.md) | Current build, gate and deployment status |
| [../OPEN_POINTS.md](../OPEN_POINTS.md) | Deferred work and decisions for future updates |
| [../security/AUDIT_2026-12-23.md](../security/AUDIT_2026-12-23.md) | Latest full OWASP + agentic security audit (23 December 2026) |
| [../../decepticon.md](../../decepticon.md) | Earlier local security audit (16 December 2026) |

Update the relevant document whenever a route, storage model, export, deployment step or
module status changes. Accessibility ownership must be assigned before production release;
the target is WCAG 2.2 AA with a Lighthouse accessibility floor of 90.

The files under `specifications/` are the original design record. Where they describe
browser storage, MongoDB or a .NET backend, they are superseded historical records; the
maintained documents above describe the current server-backed build. Files under `docs/status/`
are non-authoritative snapshots and must not be used as current release evidence.

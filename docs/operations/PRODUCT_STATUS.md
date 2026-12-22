# Product status

RAMSport is a **Beta** product. The interface, storage model, calculations, and report layouts may change before production release.

This is the **server-backed build**. Accounts, profiles, remembered save locations, module
snapshots and audit events are stored on the server (PostgreSQL in production, a filesystem
fallback for local development). Engineering documents are stored in the signed-in
subscriber's own Google Drive or Microsoft OneDrive after they connect a provider. The browser
holds only a signed HttpOnly session cookie.

| Module | Status | Current scope |
|---|---|---|
| Data Register | Beta | Component reliability and maintainability baseline; source of truth for every module |
| RBD | Beta | System topology, reusable groups, RAM calculation, explanation, export |
| FTA | Beta | Event/gate modelling, top-event evaluation, explanation, export |
| Weibull Analysis | Beta | IEC 61649 life-data analysis, B-lives, confidence, export |
| RAM Prediction | Beta | MIL-HDBK-217F Notice 2 parts-stress prediction, export |
| FMEA / FMECA | Beta | EN 50126-1:2017 risk assessment with optional MIL-STD-1629A Cm/Cr |
| LCC — Preventive Maintenance | Beta | Preventive maintenance tasks, intervals, labour, materials and whole-life cost |
| LCC — Corrective Maintenance | Beta | Corrective maintenance, repair activity, downtime, resources and whole-life cost |
| Spare Parts Analysis | Beta | Demand, stock, repair and lead-time analysis |
| RCIL | In development | Reliability Critical Items List and associated controls |
| SCIL | In development | Safety Critical Items List and associated assurance evidence |

RCIL and SCIL currently open an under-development screen. Marketing and sales material must
preserve the distinction between released modules and product direction.

## Release targets

- Primary environment: desktop and corporate-network browsers; phone layout verified at 390x844.
- Core Web Vitals: LCP at or below 2.0 seconds, INP at or below 200 ms, CLS at or below 0.1 at p75.
- JavaScript budget: 150 KB gzip per public route where practical.
- Lighthouse floors: accessibility 90 and performance 85.
- Accessibility target: WCAG 2.2 AA. A named accessibility owner is required before production release.

## Storage and deployment status

- Server records: PostgreSQL (`DATABASE_URL` / `POSTGRES_URL`) or the filesystem fallback under
  `RAMSPORT_DATA_DIR`. Redis (`REDIS_URL`) is an optional read-through cache.
- Engineering documents: the subscriber's Google Drive or Microsoft OneDrive, reached through
  delegated OAuth. The server stores encrypted refresh/access tokens and folder identifiers.
- Accounts: seeded built-ins plus administrator-created accounts in the server directory.
- Session: signed `ramsport_session` HttpOnly cookie with an eight-hour expiry.
- Hosting: Next.js on a Node.js host (Vercel, Render or a Docker Space). Static hosting is not supported.
- Security boundary: the Next.js `/api/*` route handler. See [SECURITY.md](SECURITY.md).

## Known constraints

- PostgreSQL is required for durable production server records; the filesystem fallback is
  ephemeral on serverless hosts.
- Project files require a connected Google Drive or Microsoft OneDrive account. A standard
  password account must connect a provider before creating or saving project files.
- `RAMSPORT_TOKEN_ENCRYPTION_KEY` must be set in production before cloud sign-in is enabled.
- The EN 50126 frequency/severity/matrix implementation follows the inferred Annex C structure; confirm against the licensed standard before using it as a certification basis.
- There is no MFA, self-service password reset or per-session revocation; rotate `RAMSPORT_SESSION_SECRET` to revoke all sessions.
- The audit trail is bounded to the last 200 events per account.
- The workbench regression script passes the current FMECA heading and rate-format assertions;
  see [../DEPLOYMENT_READINESS.md](../DEPLOYMENT_READINESS.md).

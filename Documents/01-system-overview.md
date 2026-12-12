# 01 — System Overview

## 1. Purpose

RAMSport is a web application for **Reliability, Availability, Maintainability and Safety (RAMS)**
engineering. It gives engineers a single workspace to:

- capture a component baseline (the Data Register);
- model system reliability and fault behaviour;
- analyse life data statistically;
- predict part failure rates;
- assess risk and criticality;
- estimate life-cycle cost;
- size spare parts;
- export engineering results as reports.

The application is deliberately calculation-first: the analysis engines are plain TypeScript
modules with no React or DOM dependency, and the UI is a thin workbench over them.

## 2. Intended users

| User | Needs | Role in the app |
|---|---|---|
| Reliability / RAMS engineer | Build registers, run RBD/FTA/Weibull/FMECA/LCC analyses, export reports | `user` |
| Engineering manager / reviewer | Read results, review criticality and cost, approve exports | `user` |
| Project administrator | Create and remove accounts, approve OAuth subscribers, triage enquiries | `admin` |
| Prospective customer | Submit a contact enquiry before an account exists | public (no account) |

## 3. Scope

### In scope

- Account authentication (password and Google/Microsoft OAuth).
- Per-account project file workspace (folders and typed JSON documents).
- Nine analysis document types: Data Register, RBD, FTA, Weibull, MIL-HDBK-217F, FMECA,
  LCC (PM), LCC (CM), Spare Parts.
- Result export to PDF, DOCX, XLSX, PPTX, CSV and image formats.
- Administrative account and subscriber management.
- Public contact/enquiry intake with email notification.

### Out of scope

- Multi-tenant organisation hierarchy, teams or sharing between accounts.
- Real-time collaborative editing.
- A server-side calculation API (all analysis runs in the browser engine modules).
- Formal certification of the calculations by an external body.
- Long-term archival of project files on the application server (files live in the user's cloud).

## 4. System boundary

```text
                 ┌───────────────────────────────────────────────┐
  Browser        │  Next.js application (same origin)            │
  (untrusted)    │                                               │
  ┌──────────┐   │  ┌──────────────┐   ┌──────────────────────┐  │
  │ React UI │───┼─▶│ /api/* route │──▶│ src/server (session, │  │
  │ engines  │◀──┼──│  handler     │◀──│ users, store, cloud) │  │
  └────┬─────┘   │  └──────┬───────┘   └───────┬──────────────┘  │
       │         │         │                   │                 │
       │         └─────────┼───────────────────┼─────────────────┘
       │                   │                   │
       │                   ▼                   ▼
       │            PostgreSQL (prod)     Google Drive / OneDrive
       │            or filesystem         (delegated OAuth tokens,
       │            fallback (dev)         project file bodies)
       │
       ▼
  Optional SMTP (nodemailer) for invitations and enquiries
```

**Trust boundaries**

1. Browser ↔ Next.js `/api/*`: the browser is untrusted. Every request is authenticated from a
   signed HttpOnly cookie and authorised on the server.
2. Next.js ↔ database: credentials and records are server-side secrets the browser never sees.
3. Next.js ↔ cloud storage: OAuth access/refresh tokens are encrypted at rest (AES-256-GCM) and
   used server-side to read and write project files in the user's own drive.
4. Next.js ↔ SMTP: outbound only, used for access invitations and contact notifications.

## 5. Technology stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router) | 16.4.6 |
| UI runtime | React / React DOM | 19.3.1 |
| Language | TypeScript | ^5.7 |
| Styling | Tailwind CSS + PostCSS | ^4.3 |
| Components | Radix UI primitives, Lucide icons, Sonner toasts | current |
| Database | PostgreSQL via `pg` | ^8.13 |
| Mail | Nodemailer | ^10.6 |
| Export | jsPDF, docx, exceljs, pptxgenjs, html-to-image, canvg | current |
| Runtime | Node.js | 20.18.0 (per `render.yaml`) |

## 6. Key characteristics

- **Server-authoritative.** The browser holds only a session cookie and a per-tab activation
  marker in `sessionStorage`. No project data is trusted from the client.
- **Calculation-local.** Engines run in the browser for responsiveness; the server never needs to
  reproduce a calculation to serve a document.
- **Cloud-owned files.** Project documents are stored in the signed-in user's Google Drive or
  OneDrive. This is a deliberate data-residency choice, not an accident (see doc 05).
- **Same-origin only.** CSP `connect-src 'self'`, no cross-origin API, and API responses are
  marked `no-store`.
- **Typed documents.** Every module reads and writes a JSON document with a known extension, so a
  file can be reopened by its workbench without a database schema migration.

## 7. Standards basis (as claimed by the code)

| Module | Standard / reference |
|---|---|
| Weibull analysis | IEC 61649:2008 |
| RAM prediction | MIL-HDBK-217F Notice 2 |
| FMECA | EN 50126-1:2017; optional MIL-STD-1629A criticality |
| Life-cycle cost | IEC 60300-3-3:2017 |
| Spares | Poisson demand model (project method) |
| RBD / FTA | Boolean reliability and fault-tree algebra (project method) |
| Software quality | ISO/IEC 25010:2023 (assessment model, not certification) |
| Security | OWASP-aligned controls (see doc 07) |

The full clause-by-clause mapping lives in `compliance/compliance-matrix.md`; doc 12 summarises
the traceability.

## 8. Known limitations

1. Verification breadth is thin: there are no engine unit tests or E2E tests, and `npm run check`
   (typecheck, regression scripts, build) is the main gate (doc 08).
2. Project file operations return HTTP 409 until the account connects Google Drive or OneDrive;
   the dashboard shows a connection notice, but older docs imply server-side file storage.
3. Several operation documents under `docs/operations/` still reference MongoDB and removed
   accounts.
4. LCC and Spare Parts are marked "Planned" in older status docs even though their engines and
   pages exist; the current build exposes them as working modules.
5. No independent numerical validation of the engines is included in the repository.

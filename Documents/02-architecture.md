# 02 — Architecture

## 1. Architectural style

RAMSport is a **single Next.js App Router application** with a **same-origin server API**. There is
no separate backend service and no client-side database. The browser renders the workbenches and
runs the analysis engines; the server owns identity, account records, workspace metadata and cloud
storage access.

```text
src/
├── app/                     Next.js routes
│   ├── (workspace)/         Authenticated pages (dashboard + modules)
│   ├── api/[...path]/       Single API route handler
│   ├── login/               Sign-in page
│   ├── unauthorized/        Access-denied page
│   ├── layout.tsx           Root layout + metadata
│   └── route.ts             Public landing route
├── components/              React UI by feature
├── engine/                  Pure TypeScript analysis engines
├── lib/                     Shared client helpers and document metadata
├── server/                  Server-only code (never bundled to the client)
└── services/                Client-side API clients
```

## 2. Layer responsibilities

### 2.1 Presentation layer — `src/app`, `src/components`

- `(workspace)/layout.tsx` wraps authenticated pages in `AppShell`.
- `AppShell` provides navigation, theme toggle, profile menu, and an audit ping.
- Each module page composes a workbench component (RBD editor, FTA editor, FMECA worksheet, etc.).
- `components/files/FileManager.tsx` is the project file manager (browse, create, rename, delete,
  preview, import CSV).
- `components/documents/SaveDialog.tsx` writes a module document to a chosen folder.
- `components/reporting/ExportDialog.tsx` produces PDF/DOCX/XLSX/PPTX/CSV/image exports.

### 2.2 Engine layer — `src/engine`

Pure functions with no React or DOM imports:

| File | Responsibility |
|---|---|
| `reliability.ts` | Core reliability maths (failure rate, MTBF, availability, series/parallel) |
| `rbd.ts`, `rbd-routing.ts` | RBD evaluation and path/group routing |
| `fta.ts` | Fault-tree gate evaluation and basic-event probability |
| `weibull.ts` | IEC 61649 MRR, MLE, WeiBayes, B-lives, confidence bounds |
| `mil217f.ts` | MIL-HDBK-217F Notice 2 part-stress prediction |
| `fmeca.ts`, `en50126.ts` | EN 50126 risk matrix and optional MIL-STD-1629A criticality |
| `lcc.ts` | IEC 60300-3-3 life-cycle cost, PM and CM modes |
| `spares.ts` | Poisson demand, service level, expected backorders |
| `canvas-zoom.ts` | Shared canvas zoom/pan maths |

Engines are memoised by the workbenches, so a calculation is repeated only when its inputs change.

### 2.3 Service layer — `src/services`

Client-side wrappers around the API:

- `auth/session.ts` — reads `/api/auth/session`, memoised per tab, with a `sessionStorage`
  activation marker so every new tab starts at login.
- `auth/users.ts` — admin account directory client.
- `documents/client.ts` — debounced document save/load (`/api/files/content`).
- `documents/project-register.ts` — resolves the owning project's Data Register for a module
  document, with tolerant fallbacks.

### 2.4 Server layer — `src/server`

| File | Responsibility |
|---|---|
| `api.ts` | The entire `/api/*` contract: routing, auth, validation, ownership, handlers |
| `session.ts` | Signed HttpOnly cookie creation/verification, same-origin check |
| `users.ts` | Account directory, password hashing, seeding, OAuth user upsert |
| `crypto.ts` | PBKDF2 password hashing, HMAC signing, AES-256-GCM token encryption |
| `store.ts` | PostgreSQL or filesystem record store, session secret, schema |
| `cloud-auth.ts` | Google/Microsoft OAuth start/callback, token lifecycle |
| `cloud-provider.ts` | Provider abstraction for Drive/OneDrive |
| `cloud-files.ts` | File tree and document read/write against the provider |
| `contact.ts` | Public enquiry intake |
| `mail.ts` | SMTP delivery (invitations, enquiries) |

`src/server` is server-only. It must never be imported from a client component.

## 3. Request lifecycle

```text
Browser fetch
   │
   ▼
Next.js middleware/headers (next.config.ts)
   │  CSP, HSTS, X-Frame-Options, no-store for /api/*
   ▼
src/app/api/[...path]/route.ts
   │
   ▼
src/server/api.ts
   ├─ public paths (login, contact, providers, OAuth start/callback, health)
   ├─ requireUser(request)          ← verifies signed cookie, re-reads account
   ├─ requireUser(request, true)    ← additionally requires role === "admin"
   ├─ handler
   │    ├─ validate input (paths, names, sizes, roles)
   │    ├─ authorise ownership (resource key includes accountId)
   │    └─ persist via store / cloud
   └─ JSON response (no-store)
```

### 3.1 Public endpoints

Only these bypass the session check:

- `POST /api/auth/login`
- `POST /api/contact`
- `GET /api/auth/providers`
- `GET /api/auth/google`, `GET /api/auth/microsoft`
- `GET /api/auth/google/callback`, `GET /api/auth/microsoft/callback`
- `GET /api/health`

Everything else requires a valid session. Any path beginning `/api/admin/` additionally requires
the `admin` role.

### 3.2 Error model

The server throws `ApiError(status, message)`. The route handler converts it to
`{ error: string }` with the matching HTTP status. Validation failures are 400, authentication is
401, authorisation is 403, missing resources are 404, and conflicts (duplicate names, missing cloud
connection) are 409.

## 4. Persistence architecture

### 4.1 Record store

`src/server/store.ts` exposes a key/value record store:

- **PostgreSQL** when `DATABASE_URL` or `POSTGRES_URL` is set (recommended, required on Render).
- **Filesystem** fallback under `.ramsport-data/` for local development.

Records are JSON values under namespaced keys such as `files:<accountId>` and
`workspace:<accountId>:<key>`. See doc 05 for the full key list.

### 4.2 Project files

Project file bodies are **not** stored in the record store. The file tree metadata is kept in
`files:<accountId>`, while document contents are read from and written to the user's connected
Google Drive or OneDrive. If no provider is connected, the file endpoints return **409** with
`"Connect Google Drive or OneDrive before saving project files."`

This is the single most important architectural fact for operators: **the server is not a file
archive.**

### 4.3 Session secret

The signing secret comes from `RAMSPORT_SESSION_SECRET`. If absent, the store generates and keeps
one. In production the environment variable must be set so that secret rotation and multi-instance
deployment are predictable.

## 5. Security architecture (summary)

Detailed controls are in doc 07. In brief:

- PBKDF2-SHA-256, 310,000 iterations, per-account salt.
- HMAC-SHA-256 signed session cookie, 8-hour expiry, HttpOnly, SameSite=Lax, Secure on HTTPS.
- Same-origin check on state-changing requests.
- Per-username login throttling.
- AES-256-GCM encryption for OAuth tokens, key from `RAMSPORT_TOKEN_ENCRYPTION_KEY`.
- Strict path validation to keep file access inside the account's project namespace.
- CSP with `connect-src 'self'`, `frame-ancestors 'none'`, and `unsafe-eval` only in development.
- API responses `no-store`.

## 6. Deployment architecture

- **Render** (`render.yaml`): Node web service, free plan, PostgreSQL required, health check
  `/api/health`, `npm ci && npm run build`, `npm run start -- -p $PORT`.
- **Vercel** (`vercel.json`): Next.js framework preset, `npm ci`, `npm run build`. Note that the
  PostgreSQL database and the token encryption key must be supplied separately.
- **Docker**: `.dockerignore` is present; the app can be containerised with a Node 20 base image.

## 7. Architectural constraints and decisions

| Decision | Rationale | Consequence |
|---|---|---|
| Cloud-owned project files | User keeps data in their own drive; no large binary storage on the server | File features require OAuth connection; server is not a backup |
| Single API route handler | One place for auth, validation, ownership | Large file (`api.ts`), needs careful review |
| Client-side engines | Instant recalculation, no round trips | Server cannot independently verify a calculation |
| PostgreSQL or filesystem store | Production reliability with zero-setup development | Two storage behaviours to test |
| Typed JSON documents | Portable, self-describing, no schema migration per module | Document versioning is the module's responsibility |

## 8. Known architectural risks

1. **`api.ts` is a single large module.** It concentrates authentication, authorisation,
   validation and business logic. A defect there has wide blast radius.
2. **Dual storage backends.** The filesystem fallback can mask PostgreSQL-specific issues in
   testing.
3. **Cloud dependency.** Without Drive/OneDrive, the product's core file workflow is unavailable.
4. **No calculation service.** Exports and results are generated client-side, so a malicious
   client can produce arbitrary "results"; the application does not attest to calculation integrity.

# RAMSport

Reliability, availability, maintainability and safety workbench for RBD, FTA, Weibull,
MIL-HDBK-217F prediction, FMEA/FMECA and the project Data Register.

This is the **server-backed build**. Accounts, profiles, remembered locations, module
snapshots and audit events are stored on the server. When a subscriber connects Google or
Microsoft, engineering documents are stored in that account's own Google Drive or OneDrive
folder; the server holds the encrypted delegated tokens, not the document bodies. The built-in
administrator and development test accounts use separate folders in the central
`rams.port905@gmail.com` Google Drive when central Drive credentials are configured. The browser
only holds a signed, HttpOnly session cookie and writes nothing to localStorage,
sessionStorage or IndexedDB.

## Start

```sh
npm ci
npm run dev
```

Open <http://localhost:3000/>. For a production build:

```sh
npm run build
npm run start
```

Node.js 20 or newer is required.

Without `DATABASE_URL` the server uses a local JSON store under `.ramsport-data/`, which is
enough for development and single-machine installs. **Set `DATABASE_URL` before deploying to
Vercel or any host without a persistent disk** — otherwise data is lost on redeploy. See
[.env.example](.env.example) and [docs/operations/ENV.md](docs/operations/ENV.md).

## Sign in

The public landing page is at `/`. Sign in at `/login`.

- The built-in administrator account opens `/admin` directly.
- Administrators create and remove accounts from the **Admin** tab in the sidebar.
- Built-in accounts are seeded on first use and cannot be removed, so the workspace can
  always be opened again.
- The sign-in card offers Google and Microsoft accounts for approved subscribers.
  Google accounts use Google Drive; Microsoft personal and work accounts use OneDrive.
  Password sign-in is restricted to the built-in administrator and development test accounts;
  ordinary subscriber accounts use their approved Google or Microsoft provider.
- Enquiry acknowledgements, approval emails and invite links are sent through the Gmail API with
  an OAuth2 refresh token. Set `RAMSPORT_GMAIL_USER`, `RAMSPORT_GMAIL_CLIENT_ID`,
  `RAMSPORT_GMAIL_CLIENT_SECRET` and `RAMSPORT_GMAIL_REFRESH_TOKEN` (scope `gmail.send`).
  Approval emails include a one-time confirmation link; a single enquiry can be approved for
  several addresses (for example a group). `RAMSPORT_CONTACT_EMAIL` sets where enquiries arrive.
- To enable cloud sign-in, configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, and
  `RAMSPORT_TOKEN_ENCRYPTION_KEY` on the server. Register the callback URLs
  `https://YOUR_DOMAIN/api/auth/google/callback` and
  `https://YOUR_DOMAIN/api/auth/microsoft/callback` in the respective provider apps.
  Subscriber access is still granted separately by the administrator; possession
  of a Google or Microsoft account alone does not grant access.

## How it works

```text
Browser
  └── Next.js 16 UI  ──HTTPS──▶  /api/* route handler (Node runtime)
                                   ├── src/server/api.ts       endpoints + ownership
                                   ├── src/server/session.ts   signed HttpOnly cookie
                                   ├── src/server/users.ts     account directory
                                   └── src/server/store.ts     PostgreSQL or filesystem store
```

The browser calls a same-origin `/api/*` contract:

- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`
- `GET /api/auth/providers`, `GET /api/auth/google`, `GET /api/auth/microsoft` and their
  `/callback` routes
- `GET /api/cloud/status`, `GET /api/cloud/connect/google`, `GET /api/cloud/connect/microsoft`
- `GET|POST|PATCH|DELETE /api/files`
- `GET|PUT /api/files/content`
- `GET|POST|DELETE /api/profile`, `GET /api/profile/image`
- `GET|POST /api/save-locations`
- `GET|PUT /api/workspace`
- `POST /api/audit`
- `POST /api/contact` (public enquiry form)
- `POST /api/rbd/calculate`, `POST /api/fta/calculate`
- `POST /api/calculate/fmeca`, `/lcc-pm`, `/lcc-cm`, `/spares`, `/weibull`, `/mil217f`
- `GET /api/admin/users`, `POST /api/admin/users`, `PATCH|DELETE /api/admin/users/{id}`
- `POST /api/admin/invitations`
- `GET|POST|PATCH|DELETE /api/admin/subscribers`
- `GET /api/admin/enquiries`, `POST /api/admin/enquiries/{id}`
- `GET /api/admin/tracker`
- `GET /api/health`, `GET /api/metrics` (administrator session required)

Every account-scoped record is keyed by the signed-in account (`resource:accountId`). The
account id is always taken from the signed session cookie — never from a request body.
Administrator endpoints re-check the role. Path validation, filename rules, rate limits and
document-size limits are enforced on the server. Authenticated state changes also require the
session-bound `X-CSRF-Token` header; browser code uses `apiFetch` (`src/lib/api-client.ts`) to
attach it. Password sign-in is throttled to five failed guesses per username and twenty
attempts per IP per 15 minutes. See [docs/operations/INDEX.md](docs/operations/INDEX.md)
for the full API and storage reference.

Optional PostHog analytics is disabled unless `NEXT_PUBLIC_POSTHOG_KEY` is configured. It runs
without autocapture, session recording or persistent browser storage, strips URL query strings
and identity/credential properties, and only adds PostHog hosts to the CSP when enabled. See
[docs/operations/ENV.md](docs/operations/ENV.md) and
[docs/security/AUDIT_2026-12-23.md](docs/security/AUDIT_2026-12-23.md).

### Storage

- **PostgreSQL** when `DATABASE_URL`, `POSTGRES_URL` or `POSTGRES_URL_NON_POOLING` is set.
  This is the production driver. Vercel's Supabase integration supplies `POSTGRES_URL`.
- **Filesystem** otherwise: atomic JSON records under `RAMSPORT_DATA_DIR` (default
  `.ramsport-data/`, or a temp directory on Vercel). Not durable on serverless hosts.
- **Redis** (optional): read-through cache for account, file-index and workspace records when
  `REDIS_URL` is set; falls back to the direct store if unavailable.

Writes use optimistic concurrency in PostgreSQL and a per-key queue plus atomic rename on the
filesystem, so two simultaneous saves cannot silently overwrite each other.

## Modules

| Module | Route | Standard |
|---|---|---|
| Data Register | `/data-register` | Project component source of truth |
| FMEA / FMECA | `/fmeca` | EN 50126-1:2017 · MIL-STD-1629A |
| Reliability Block Diagram | `/rbd` | IEC 61078 |
| Fault Tree Analysis | `/fta` | IEC 61025 |
| Weibull Analysis | `/weibull` | IEC 61649 |
| RAM Prediction | `/mil-std-217f` | MIL-HDBK-217F (Notice 2) |
| LCC — Preventive Maintenance | `/lcc-pm` | Life-cycle cost, preventive maintenance |
| LCC — Corrective Maintenance | `/lcc-cm` | Life-cycle cost, corrective maintenance |
| Spare Parts Analysis | `/spare-parts` | Demand, stock, repair and lead-time analysis |
| RCIL / SCIL | `/rcil`, `/scil` | In development (under-development screens) |
| Admin & Tracker | `/admin`, `/tracker` | Subscription approvals, invitations and activity |

Every module originates its components from the project Data Register. Project files are
plain folders, so documents can live wherever the user creates them; the resolver finds the
project's `.data` register and falls back to a saved register snapshot only when none exists.
Engineering files require a connected Google Drive or Microsoft OneDrive account, except for the
built-in administrator and development test accounts, which use central Drive folders when
`RAMSPORT_CENTRAL_DRIVE_*` credentials are configured.

### Failure-rate display

Failure rates use a shared worksheet formatter. λ values default to engineering scientific
notation such as `1.200E-05` and can be toggled to a three-decimal normal number; FPMH values
remain normal numbers. Mixed λ/FPMH tables show the conversion control disabled. FMECA has
21 columns with Failure Effect and Risk Level grouped; prevention, detection, reliability
classification and remarks are ungrouped.

## Deploy

### Vercel

1. Push this folder to a Git repository.
2. Import it in Vercel. Framework preset: **Next.js**.
3. Set `DATABASE_URL` (and preferably `RAMSPORT_SESSION_SECRET`) in the project environment.
4. Deploy.

`vercel.json` pins the framework and commands. Security headers are defined in
`next.config.ts`.

### Render

Apply `render.yaml` or create a **Web Service**:

- Build command: `npm ci && npm run build`
- Start command: `npm run start -- -p $PORT`
- Set `DATABASE_URL` and `RAMSPORT_SESSION_SECRET` in the service environment.

### Hugging Face Spaces (Docker)

The Space `Strangerx003/RAMSport` runs this build as a **Docker Space**.

1. Keep the Space SDK as Docker; the root `Dockerfile` builds the app in standalone
   mode and serves it on port `7860` (required by Spaces, containers run as UID 1000).
2. In **Space → Settings → Variables and secrets** set:
   - `DATABASE_URL` — PostgreSQL pooler URL (required for durable storage).
   - `RAMSPORT_SESSION_SECRET` — at least 32 random characters.
   - `RAMSPORT_PUBLIC_HOST` — `strangerx003-ramsport.hf.space` (no scheme).
   - Optional: `RAMSPORT_GMAIL_*` for approval and enquiry email.
3. Deploy from a machine with a write token:

   ```powershell
   $env:HF_TOKEN = "hf_..."   # https://huggingface.co/settings/tokens
   .\scripts\deploy-hf.ps1 -Space "Strangerx003/RAMSport"
   ```

   The script stages a clean copy, adds the Space front matter to `README.md`
   (`sdk: docker`, `app_port: 7860`) and pushes one commit; Hugging Face then
   rebuilds the image. The public URL is `https://strangerx003-ramsport.hf.space/`.
4. A Space's default disk is ephemeral; PostgreSQL (or an attached storage bucket
   mounted at `/data` and `RAMSPORT_DATA_DIR=/data`) keeps data across restarts.
   Register `https://strangerx003-ramsport.hf.space/api/auth/google/callback` and
   the Microsoft equivalent if cloud sign-in is enabled.

A static site or GitHub Pages deployment cannot run the `/api/*` route handler. This build
requires a Node.js host plus a durable database.

## Workspace

The dashboard is a server-backed file manager for the signed-in account. It behaves like
Windows Explorer: **New project**, **New folder** and **New document** create the entry with
a unique default name and immediately turn its row into an inline name field — no popup.
`Enter` or clicking elsewhere saves the name, `Escape` cancels, and files keep their
extension while only the base name is selected. The tree also offers search, keyboard
navigation (`F2` rename, `Delete` delete, arrow/Home/End/Enter control), a right-click menu
with an **New** submenu, and a `?folder=1/RBD` deep link.

Opening a document puts its path in the address bar, for example
`/rbd?project=Line%201&file=Line%201/RBD/Line%201.rbd`. The editor loads that file from the
server, autosaves changes after a short debounce, and writes back when the page is closed.

The account menu opens **Profile**, where the display name can be changed and an optional
PNG, JPEG or WebP photo (up to 5 MB) can be uploaded, replaced or removed. Bundled line-art
avatars are mirrored so the character faces left; uploaded photos are never mirrored.

## Structure

- `src/app` — Next.js routes and the `/api/[...path]` handler
- `src/server` — API endpoints, session cookies, accounts, password hashing, record store
- `src/components` - React components: `auth`, `brand`, `documents`, `files`, `fta`, `fmeca`, `layout`, `lcc`, `mil217f`, `profile`, `rbd`, `reporting`, `spares`, `ui`, `weibull`
- `src/engine` - pure calculation and geometry, no React
- `src/services` - document client, project-register bridge, auth clients
- `src/data` - stored models and module document shapes
- `src/lib` - base path, CDN URLs, icons, document URL context, formatting
- `src/styles` - all CSS
- `scripts/` - regression checks, deployment helper and layout/capture utilities
- `docs/` — all maintained project documentation:
  - `docs/specifications/` — original TRD, app flow, UI/UX, schema, plan and architecture (historical design record)
  - `docs/operations/` — maintained operations, security, deployment and product notes
  - `docs/status/` — historical build and UI status records (non-authoritative)
  - `docs/OPEN_POINTS.md` — deferred work and decisions
- `compliance/` — standards compliance matrix and evidence

## Verification

```sh
npm run typecheck
npm run test:security
npm run test:api
npm run build
```

`npm run check` runs typecheck, the workbench regression script, the security scan and the
production build. The current verification pass has all static gates green. `npm run test:api`
requires the app to be running at `http://localhost:3000`. See
[docs/DEPLOYMENT_READINESS.md](docs/DEPLOYMENT_READINESS.md) for the current results.

## Documentation

| File | Contents |
|---|---|
| [docs/operations/INDEX.md](docs/operations/INDEX.md) | Documentation map and ownership |
| [docs/operations/MANUAL.md](docs/operations/MANUAL.md) | Step-by-step user manual |
| [docs/operations/APP_FLOW.md](docs/operations/APP_FLOW.md) | User journeys and engineering workflow |
| [docs/operations/STRUCTURE.md](docs/operations/STRUCTURE.md) | Folder map and where new files belong |
| [docs/operations/DEPLOY.md](docs/operations/DEPLOY.md) | Hosting, environment and backups |
| [docs/operations/SECURITY.md](docs/operations/SECURITY.md) | Security model and limits |
| [docs/operations/CHECKLIST.md](docs/operations/CHECKLIST.md) | Release gates |
| [docs/operations/N8N_WORKFLOW_FMECA.md](docs/operations/N8N_WORKFLOW_FMECA.md) | n8n workflow for the FMECA calculation endpoint |
| [docs/OPEN_POINTS.md](docs/OPEN_POINTS.md) | Deferred work and open decisions |
| [docs/DEPLOYMENT_READINESS.md](docs/DEPLOYMENT_READINESS.md) | Build, security audit and deployment status |
| [docs/security/AUDIT_2026-12-23.md](docs/security/AUDIT_2026-12-23.md) | Latest full OWASP and agentic security audit (23 December 2026) |
| [decepticon.md](decepticon.md) | Earlier local security audit (16 December 2026) |
| [docs/specifications/README.md](docs/specifications/README.md) | Historical technical requirements and design record |
| [compliance/compliance-matrix.md](compliance/compliance-matrix.md) | Standards compliance matrix and evidence |

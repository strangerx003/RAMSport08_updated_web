# RAMSport

Reliability, availability, maintainability and safety workbench for RBD, FTA, Weibull,
MIL-HDBK-217F prediction, FMEA/FMECA and the project Data Register.

This is the **server-backed build**. Accounts, projects, documents, profiles, remembered
locations and module snapshots are stored on the server. The browser only holds a signed,
HttpOnly session cookie; it writes nothing to localStorage, sessionStorage or IndexedDB.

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
  The existing username/password form remains available for the administrator.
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
- `GET|POST|PATCH|DELETE /api/files`
- `GET|PUT /api/files/content`
- `GET|POST|DELETE /api/profile`, `GET /api/profile/image`
- `GET|POST /api/save-locations`
- `GET|PUT /api/workspace`
- `POST /api/audit`
- `GET|POST /api/admin/users`, `DELETE /api/admin/users/{id}`
- `GET /api/health`

Every record is keyed by the signed-in account (`resource:accountId`). The account id is
always taken from the signed session cookie — never from a request body. Administrator
endpoints re-check the role. Path validation, filename rules and document-size limits are
enforced on the server.

### Storage

- **PostgreSQL** when `DATABASE_URL` is set. This is the production driver.
- **Filesystem** otherwise: atomic JSON records under `RAMSPORT_DATA_DIR` (default
  `.ramsport-data/`, or a temp directory on Vercel). Not durable on serverless hosts.

Writes use optimistic concurrency in PostgreSQL and a per-key queue plus atomic rename on the
filesystem, so two simultaneous saves cannot silently overwrite each other.

## Modules

| Module | Route | Standard |
|---|---|---|
| Data Register | `/data-register` | Project component source of truth |
| Reliability Block Diagram | `/rbd` | IEC 61078 |
| Fault Tree Analysis | `/fta` | IEC 61025 |
| Weibull Analysis | `/weibull` | IEC 61649 |
| RAM Prediction | `/mil-std-217f` | MIL-HDBK-217F (Notice 2) |
| FMEA / FMECA | `/fmeca` | EN 50126-1:2017 · MIL-STD-1629A |

Every module originates its components from the project Data Register. Project files are
plain folders, so documents can live wherever the user creates them; the resolver finds the
project's `.data` register and falls back to a saved register snapshot only when none exists.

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
- `src/components` — React components: `marketing`, `auth`, `layout`, `files`, `documents`, `profile`, `rbd`, `fta`, `weibull`, `mil217f`, `fmeca`, `lcc`, `spares`, `reporting`, `ui`, `system`
- `src/engine` — pure calculation and geometry, no React
- `src/services` — document client, project-register bridge, auth clients
- `src/data` — stored models and module document shapes
- `src/lib` — base path, icons, document URL context, formatting and viewport hooks
- `src/styles` — all CSS
- `scripts/` — regression checks plus `scripts/diagnostics/` for CDP and DOM tooling
- `docs/` — all project documentation:
  - `docs/specifications/` — TRD, app flow, UI/UX, schema, plan and architecture
  - `docs/operations/` — operations, security, deployment and product notes
  - `docs/status/` — historical build and UI status records (non-authoritative)
  - `docs/archive/` — historical audits and design references
- `compliance/` — standards compliance matrix and evidence

## Verification

```sh
npm run check
```

## Documentation

| File | Contents |
|---|---|
| [docs/operations/MANUAL.md](docs/operations/MANUAL.md) | Step-by-step user manual |
| [docs/operations/INDEX.md](docs/operations/INDEX.md) | Documentation map and ownership |
| [docs/operations/APP_FLOW.md](docs/operations/APP_FLOW.md) | User journeys and engineering workflow |
| [docs/operations/STRUCTURE.md](docs/operations/STRUCTURE.md) | Folder map and where new files belong |
| [docs/operations/DEPLOY.md](docs/operations/DEPLOY.md) | Hosting, environment and backups |
| [docs/operations/SECURITY.md](docs/operations/SECURITY.md) | Security model and limits |
| [docs/operations/CHECKLIST.md](docs/operations/CHECKLIST.md) | Release gates |
| [docs/DEPLOYMENT_READINESS.md](docs/DEPLOYMENT_READINESS.md) | Build, security audit and deployment status |
| [docs/specifications/README.md](docs/specifications/README.md) | Technical requirements, app flow, UI/UX, schema, plan and architecture |
| [compliance/compliance-matrix.md](compliance/compliance-matrix.md) | Standards compliance matrix and evidence |

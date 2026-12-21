# Deployment

RAMSport is a Next.js application with a server-side `/api/*` route handler. It needs a
Node.js host and a durable database. Accounts, projects, documents, profiles and module
snapshots are stored on the server; the browser only holds an HttpOnly session cookie.

## Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- A PostgreSQL database for production (`DATABASE_URL`), or a persistent disk for the
  filesystem fallback

## Local production build

```sh
npm ci
npm run build
npm run start
```

The app is served at <http://localhost:3000/>. Without `DATABASE_URL` it writes to
`.ramsport-data/`; that is fine for a single machine but not for a serverless host.

## Vercel

1. Push this folder to a Git repository.
2. In Vercel, choose **Add New ? Project** and import the repository.
3. Keep the detected framework as **Next.js**.
4. Build command: `npm run build`. Install command: `npm ci`.
5. Add environment variables:
   - `DATABASE_URL` ? required for durable storage.
   - `RAMSPORT_SESSION_SECRET` ? recommended, at least 32 characters.
6. Deploy.

`vercel.json` pins the framework and commands. Security headers are defined in
`next.config.ts` and are applied by Vercel. The `/api/[...path]` route runs in the Node.js
runtime and is never cached.

## Render

Apply `render.yaml` or create a **Web Service**:

- Runtime: Node
- Build command: `npm ci && npm run build`
- Start command: `npm run start -- -p $PORT`
- Health check path: `/api/health`
- Environment: `DATABASE_URL`, `RAMSPORT_SESSION_SECRET`

Render supplies `PORT`; the start command passes it to `next start`. The free plan does not
provide a persistent disk, so PostgreSQL is required there.

## Hugging Face Spaces (Docker)

`Strangerx003/RAMSport` is a Docker Space. The root `Dockerfile` builds Next.js in
standalone mode (`NEXT_STANDALONE=1`) and runs `node server.js` on port `7860` as UID 1000.
The Space front matter must declare `sdk: docker` and `app_port: 7860`; the deploy script
adds it automatically.

Space secrets/variables:

| Name | Value |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (pooler URL for Supabase) |
| `RAMSPORT_SESSION_SECRET` | At least 32 random characters |
| `RAMSPORT_PUBLIC_HOST` | `strangerx003-ramsport.hf.space` |
| `RAMSPORT_GMAIL_*` | Optional, for outgoing mail |

Deploy:

```powershell
$env:HF_TOKEN = "hf_..."   # write token from https://huggingface.co/settings/tokens
.\scripts\deploy-hf.ps1 -Space "Strangerx003/RAMSport"
```

The script copies only the files the image needs (no `.env*`, `.next`, `node_modules`, docs
or local workspace data), writes the README front matter, and force-pushes a single commit.
Hugging Face rebuilds automatically. Check `/api/health` on the public URL afterwards.

Without `DATABASE_URL`, the container falls back to `/data` (`RAMSPORT_DATA_DIR`), which is
only durable when a storage bucket is attached. The Space default disk is ephemeral.

## Static hosts and GitHub Pages

A static export cannot serve the `/api/*` route handler, so this build is not compatible
with GitHub Pages, `output: "export"` or a static-site plan. Use a Node.js host plus PostgreSQL
instead.

## Data and backups

Server workspace data is stored in PostgreSQL (optionally cached in Redis) or the filesystem:

- **PostgreSQL**: the `ramsport_records` table stores a namespaced key, JSON value,
  version, revision and update timestamp. Back up the database with your normal PostgreSQL tooling.
- **Filesystem**: one JSON file per record under `RAMSPORT_DATA_DIR/records/`, written with
  an atomic rename. Back up that directory.
- **Cloud documents**: project files live in each subscriber's Google Drive or Microsoft
  OneDrive folder and are covered by that provider's backup/versioning.
- **Redis**: cache only; it can be flushed without data loss.

Profiles, uploaded photos, save locations, module snapshots and audit events are records too,
so a database backup captures them. Export important engineering documents as an additional
copy.

## Updating

Deploying a new build does not clear server data. Record keys and document formula versions
are stable; keep them stable when upgrading so existing workspaces remain readable. Changing
`RAMSPORT_SESSION_SECRET` signs out every user.

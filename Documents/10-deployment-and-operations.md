# 10 — Deployment and Operations

## 1. Runtime requirements

| Requirement | Value |
|---|---|
| Node.js | 20.18.0 (as pinned in `render.yaml`); Node 20+ supported |
| Package manager | npm (`package-lock.json`) |
| Database | PostgreSQL 13+ (recommended); filesystem fallback for local only |
| Network | Outbound HTTPS to Google/Microsoft OAuth and APIs; outbound SMTP for mail |
| Disk | None required in production when PostgreSQL is used |

## 2. Environment variables

Copy `.env.example` to `.env.local` for development and set the same values in the host.

### 2.1 Required in production

| Variable | Purpose |
|---|---|
| `DATABASE_URL` **or** `POSTGRES_URL` | PostgreSQL connection string |
| `RAMSPORT_SESSION_SECRET` | ≥ 32 random characters; signs session cookies |
| `RAMSPORT_TOKEN_ENCRYPTION_KEY` | ≥ 32 characters; AES-256-GCM for OAuth tokens (required for cloud sign-in) |

### 2.2 Optional / feature-specific

| Variable | Purpose |
|---|---|
| `RAMSPORT_DATA_DIR` | Filesystem store directory (dev fallback) |
| `ADMIN_EMAILS` | Comma-separated emails always allowed through OAuth |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Enable Google sign-in + Drive |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | Enable Microsoft sign-in + OneDrive |
| `RAMSPORT_COOKIE_SECURE` | Force the Secure cookie flag (`true`/`false`) |
| `RAMSPORT_DEV_ACCOUNTS` | Seed `test`/`test` and `user`/`user` outside production (`true`/`false`) |
| `RAMSPORT_PUBLIC_HOST` | Canonical host for same-origin checks when a proxy rewrites `Host` |
| `NEXT_PUBLIC_BASE_PATH` | Sub-path deployment (requires rebuild) |
| `RAMSPORT_GMAIL_USER` | Sending address for Gmail API mail (defaults to `rams.port905@gmail.com`) |
| `RAMSPORT_GMAIL_CLIENT_ID`, `RAMSPORT_GMAIL_CLIENT_SECRET` | OAuth client used for Gmail API sending (falls back to `GOOGLE_CLIENT_ID`/`_SECRET`) |
| `RAMSPORT_GMAIL_REFRESH_TOKEN` | Refresh token with the `gmail.send` scope; enables the Gmail API sender |
| `RAMSPORT_CONTACT_EMAIL` | Destination for public contact-form enquiries (defaults to `rams.port905@gmail.com`) |
| `RAMSPORT_GMAIL_APP_PASSWORD` | SMTP fallback only, used when no refresh token is configured |

Mail is sent through the Gmail API with OAuth2 by default, so no app password is needed. Create
the OAuth client with the `gmail.send` scope, obtain a refresh token, and set the three
`RAMSPORT_GMAIL_*` values. Keep the Google Cloud OAuth app in **production** publishing status;
refresh tokens created while an app is in **Testing** expire after seven days.

> **Never** prefix a secret with `NEXT_PUBLIC_`. Those values are compiled into the browser bundle.

### 2.3 Reverse-proxy requirements

The app derives the request host from `Host` and compares it with `Origin` for state-changing
requests. If a proxy rewrites `Host`, set `RAMSPORT_PUBLIC_HOST` to the public hostname. The proxy
must **overwrite** `X-Forwarded-Host`, `X-Forwarded-For` and `X-Forwarded-Proto` rather than append
client-supplied values. The contact form keys its throttle on the right-most `X-Forwarded-For` hop
and the submitted email address; a trusted edge limiter is still recommended.

## 3. Build and run

```bash
npm ci
npm run typecheck
npm run test:workbench     # structural/contract regression check
npm run build
npm run start              # next start, default port 3000
```

`npm run check` runs typecheck + regression + build. It must pass before a release.

## 4. Platform deployment

### 4.1 Render (`render.yaml`)

```yaml
services:
  - type: web
    name: ramsport
    runtime: node
    plan: free
    buildCommand: npm ci && npm run build
    startCommand: npm run start -- -p $PORT
    healthCheckPath: /api/health
    autoDeploy: true
    envVars:
      - key: NODE_VERSION
        value: 20.18.0
      - key: DATABASE_URL
        sync: false
      - key: RAMSPORT_SESSION_SECRET
        sync: false
```

Render's free plan has no persistent disk, so **PostgreSQL is mandatory** there. Set
`DATABASE_URL` and `RAMSPORT_SESSION_SECRET` (and `RAMSPORT_TOKEN_ENCRYPTION_KEY` for cloud
storage) in the dashboard.

### 4.2 Vercel (`vercel.json`)

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "installCommand": "npm ci",
  "buildCommand": "npm run build"
}
```

On Vercel the filesystem fallback is **not durable**. Use the Supabase transaction pooler
(port 6543, `sslmode=require`) or another managed PostgreSQL. Vercel's Supabase integration sets
`POSTGRES_URL` automatically.

### 4.3 Docker (optional)

A minimal image:

```dockerfile
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000
CMD ["npm", "run", "start"]
```

Mount no volume when PostgreSQL is used. If you rely on the filesystem store, mount a persistent
volume at `RAMSPORT_DATA_DIR`.

## 5. Database operations

### 5.1 Schema

The store creates the `ramsport_records` table automatically:

```sql
CREATE TABLE IF NOT EXISTS ramsport_records (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  version    INTEGER NOT NULL DEFAULT 0,
  revision   TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 5.2 Backup

- Take managed PostgreSQL automated backups (daily + point-in-time where available).
- Before an upgrade, take a manual snapshot.
- Test restore quarterly into a staging database.
- Project file bodies are **not** in PostgreSQL; they live in each user's drive and are the user's
  responsibility to back up.

### 5.3 Restore

1. Provision an empty database.
2. Restore the snapshot.
3. Point `DATABASE_URL` at it.
4. Restart the service.
5. Verify `GET /api/health` reports `"storage":"postgresql"`.

## 6. Health and monitoring

### 6.1 Health check

```http
GET /api/health
200 { "ok": true, "storage": "postgresql", "time": "2026-12-04T…" }
```

Use it for the platform health check and for uptime monitoring.

### 6.2 Recommended monitoring

| Signal | Source | Alert |
|---|---|---|
| Uptime | `/api/health` every 60 s | 2 consecutive failures |
| HTTP 5xx rate | Platform logs | > 1% over 5 min |
| Login failures | Application logs | Spike above baseline |
| Database connections | PostgreSQL metrics | > 80% of limit |
| Disk (fallback only) | Host metrics | > 80% |
| OAuth errors | Application logs | Sustained failures |

### 6.3 Logs

The app logs to stdout/stderr, which the platform captures. Do not log passwords, tokens, cookies
or full request bodies. The in-app audit trail is not a substitute for centralised logging.

## 7. Security operations

- Rotate `RAMSPORT_SESSION_SECRET` to invalidate all sessions (planned maintenance only).
- Rotate `RAMSPORT_TOKEN_ENCRYPTION_KEY` only with a migration plan; existing tokens become
  unreadable.
- Rotate the seeded `siva905` credential immediately on first production deploy.
- Review `/api/admin/subscribers` and `/api/admin/enquiries` regularly.
- Keep dependencies patched; run `npm audit` before each release.

## 8. Upgrade procedure

1. Announce a maintenance window if the session secret or schema changes.
2. Back up the database.
3. Deploy the new build to staging; run `npm run check`.
4. Smoke-test: sign in, open Data Register, save, open a module, export.
5. Deploy to production.
6. Verify `/api/health` and a real sign-in.
7. Keep the previous build available for rollback.

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `/api/health` shows `filesystem` in production | `DATABASE_URL`/`POSTGRES_URL` missing | Set it and restart |
| File actions return 409 | No Google Drive/OneDrive connected | Connect from the dashboard |
| OAuth buttons missing | Provider env vars absent | Set client id/secret and restart |
| "Cloud sign-in unavailable" | `RAMSPORT_TOKEN_ENCRYPTION_KEY` missing or not PostgreSQL | Set key and database |
| Everyone logged out after deploy | Session secret changed or generated per instance | Set a fixed `RAMSPORT_SESSION_SECRET` |
| Invitations not delivered | `RAMSPORT_GMAIL_APP_PASSWORD` missing/invalid | Set a Gmail app password |
| Build fails on `pg` | Bundler tried to include the driver | Keep `serverExternalPackages: ["pg"]` |

## 10. Capacity notes

- Calculations run in the browser, so server CPU is dominated by API and OAuth traffic.
- The record store holds metadata and profiles, not file bodies; database growth is modest.
- A single small PostgreSQL instance is sufficient for a pilot. Scale reads with the pooler before
  scaling the app.

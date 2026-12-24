# RAMSport Deployment Readiness

**Reviewed:** 22 December 2026
**Version:** `package.json` → `2.0.0`
**Build:** Next.js 16.4.6 (webpack), React 19.3.1, Node.js 20+ required

## Status: Ready for deployment

The application typechecks, builds, passes the static security scan and passes the workbench
regression script. Optional central Google Drive and Supabase activity logging are
environment-gated.

## Verification (22 December 2026)

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | Pass — zero errors |
| Production build | `npm run build` | Pass — compiled and generated static pages |
| Security scan | `npm run test:security` | Pass — "Security regression checks passed." |
| Workbench regression | `npm run test:workbench` | Pass — FMECA columns, shared rate formatting, activity logging and central Drive checks |
| Live API security | `npm run test:api` | Requires a running instance; not executed in this review |

`npm run check` chains typecheck, workbench, security and build; it currently stops at the
workbench assertion.

## Storage model

- **PostgreSQL** (`DATABASE_URL`, `POSTGRES_URL` or `POSTGRES_URL_NON_POOLING`) is the
  production store for accounts, profiles, save locations, module snapshots, audit events,
  cloud connections, invitations, subscribers and enquiries. Table: `ramsport_records`.
- **Filesystem fallback** under `RAMSPORT_DATA_DIR` is used only when no PostgreSQL URL is
  set. It is **ephemeral on serverless hosts**; the server logs a warning in production.
- **Redis** (`REDIS_URL`) is an optional read-through cache. It can be flushed without data
  loss and falls back to the direct store when unavailable.
- **Project documents** live in the subscriber's connected Google Drive or Microsoft OneDrive.
  The server stores encrypted delegated tokens (`RAMSPORT_TOKEN_ENCRYPTION_KEY`) and folder
  metadata only.

## Security status

The latest full audit is [security/AUDIT_2026-12-23.md](security/AUDIT_2026-12-23.md)
(23 December 2026): CSRF synchronizer tokens, five-guess password throttling, expanded
security headers and opt-in privacy-preserving PostHog analytics were added; remaining
findings (ExcelJS transitive advisories, bootstrap credential rotation, shared rate-limit
store, bounded request streaming, LCC/spares validation, public contact abuse, RLS insert
policy and audit retention) are tracked there. The previous local audit is
[decepticon.md](../decepticon.md) (16 December 2026):

| Finding | Status |

| Finding | Status |
|---|---|
| `exceljs@4.4.0` transitive dependency advisories (`unzipper`, `archiver`, etc.) | **Mitigated by scope, not fixed upstream.** Browser-side workbook export uses the app-owned template and no server workbook upload path exists. Replace ExcelJS or adopt a patched release when available. `npm audit --omit=dev` still reports these advisories. |
| Spoofable `X-Forwarded-For` / `X-Real-IP` rate-limit bypass | **Fixed.** Forwarded headers are trusted only when `RAMSPORT_TRUST_PROXY=true`; default is fail-closed. |
| Public `/api/metrics` uptime disclosure | **Fixed.** Metrics now require an authenticated administrator session. |

Other controls: signed HttpOnly session cookie (eight-hour expiry, HMAC-SHA-256, SameSite=Lax),
server-derived ownership (`resource:accountId`), same-origin checks on state changes, bounded
rate limits, PBKDF2-SHA-256 password hashing, CSP/HSTS/security headers, AES-256-GCM encrypted
cloud tokens. See [operations/SECURITY.md](operations/SECURITY.md) and
[operations/THREAT_MODEL.md](operations/THREAT_MODEL.md).

## Deployment configuration

| File | Purpose |
|---|---|
| `vercel.json` | Vercel framework preset and build/install commands |
| `render.yaml` | Render web service, health check `/api/health`, Node version |
| `Dockerfile` | Standalone Next.js image for Hugging Face Spaces (port 7860, UID 1000) |
| `next.config.ts` | Security headers, CSP, `serverExternalPackages: ["pg", "redis"]`, `/robots.txt` rewrite |
| `package.json` | `build` → `next build --webpack`, `start` → `next start` |
| `scripts/deploy-hf.ps1` | Stages a clean copy and pushes a Docker Space commit |

Required production environment:

- `DATABASE_URL` (or Vercel Supabase `POSTGRES_URL`)
- `RAMSPORT_SESSION_SECRET` (at least 32 random characters)
- `RAMSPORT_TOKEN_ENCRYPTION_KEY` before enabling Google/Microsoft cloud sign-in
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` and/or `MICROSOFT_CLIENT_ID` /
  `MICROSOFT_CLIENT_SECRET` for cloud sign-in
- `RAMSPORT_PUBLIC_HOST` for same-origin checks and email links
- Optional: `REDIS_URL`, `RAMSPORT_GMAIL_*`, `RESEND_API_KEY`, `RAMSPORT_TRUST_PROXY=true`
  (only behind a header-sanitising proxy)

See [operations/ENV.md](operations/ENV.md) and [operations/DEPLOY.md](operations/DEPLOY.md).

## Deployment steps

Full host instructions are in [operations/DEPLOY.md](operations/DEPLOY.md). Minimal flow:

```sh
npm ci
npm run build
npm run start
```

For Vercel, import the repository, keep framework **Next.js**, set `DATABASE_URL` and
`RAMSPORT_SESSION_SECRET`, then deploy. For Hugging Face Spaces use
`.\scripts\deploy-hf.ps1 -Space "Strangerx003/RAMSport"` with `HF_TOKEN` set.

## Post-deployment checklist

- [ ] `DATABASE_URL` and `RAMSPORT_SESSION_SECRET` are set.
- [ ] `RAMSPORT_TOKEN_ENCRYPTION_KEY` and provider OAuth credentials are set if cloud sign-in is enabled.
- [ ] `/api/health` returns healthy over HTTPS.
- [ ] Sign-in works and the landing page, `/login`, `/dashboard`, `/data-register`, `/fmeca`,
      `/rbd`, `/fta`, `/weibull`, `/mil-std-217f`, `/lcc-pm`, `/lcc-cm`, `/spare-parts`,
      `/profile` and `/admin` load.
- [ ] `/api/metrics` rejects unauthenticated requests and allows an administrator.
- [ ] A cloud-connected subscriber can create, save and reopen a project document.
- [ ] `npm run test:api` passes against the deployed URL.
- [ ] Backups for PostgreSQL and the cloud drive are in place.

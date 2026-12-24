# Environment configuration

Copy `.env.example` to `.env.local` for local development and set the same values in the
hosting provider for production. Never commit `.env.local`.

The server stores all workspace data. It uses PostgreSQL when `DATABASE_URL` is set and a local
filesystem store otherwise.

| Variable | Required | Purpose |
|---|---:|---|
| `DATABASE_URL`, `POSTGRES_URL` or `POSTGRES_URL_NON_POOLING` | Production | Server-side PostgreSQL connection string. The Vercel Supabase integration provides `POSTGRES_URL`; the app prefers `DATABASE_URL` when both exist. |
| `RAMSPORT_DATA_DIR` | No | Filesystem store directory used when no PostgreSQL URL is set. Defaults to `.ramsport-data/` (or a temp directory on Vercel; `/data` in the Docker image). |
| `REDIS_URL` | Recommended | Redis connection string for the read-through cache of account, file and workspace records (for example `redis://127.0.0.1:6379`). Falls back to the direct store if unset or unavailable. |
| `RAMSPORT_REDIS_PREFIX` | No | Key prefix for the Redis cache. Defaults to `ramsport`. |
| `RAMSPORT_CACHE_TTL_SECONDS` | No | Cache expiry for filled records, 5–86400 seconds. Defaults to `300`. Writes overwrite or invalidate keys immediately. |
| `RAMSPORT_SESSION_SECRET` | Recommended | HMAC key for session cookies, at least 32 characters. When unset a random secret is generated once and stored in the database. |
| `RAMSPORT_COOKIE_SECURE` | No | `true` or `false` to override the Secure cookie flag. By default it follows the request protocol / `X-Forwarded-Proto`. |
| `RAMSPORT_TRUST_PROXY` | No | `true` only behind a proxy that overwrites `X-Forwarded-For` / `X-Real-IP`. The default is fail-closed. |
| `RAMSPORT_PUBLIC_HOST` | Recommended | Canonical host used for same-origin checks and absolute links. |
| `NEXT_PUBLIC_BASE_PATH` | No | Sub-path for a project-site deployment, for example `/RAMSport`. Leave unset for Vercel, Render or a root custom domain. |
| `NEXT_PUBLIC_CDN_URL` | No | Optional CDN origin for public assets and Next.js chunks. Unset keeps the CSP self-only. |
| `NEXT_PUBLIC_SHOW_TEST_ACCESS` | No | Set to `off` to hide the evaluation **Test access** hint on the sign-in card. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | No | Optional Supabase access-control integration; keep the service-role key server-side only. |
| `RAMSPORT_CENTRAL_DRIVE_REFRESH_TOKEN` | No | Google OAuth refresh token with Drive scope for `rams.port905@gmail.com`; routes built-in accounts to central Drive folders. |
| `RAMSPORT_CENTRAL_DRIVE_CLIENT_ID`, `RAMSPORT_CENTRAL_DRIVE_CLIENT_SECRET` | No | Optional OAuth client override for central Drive. |
| `RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_JSON`, `RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_FILE` | No | Alternative service-account credential for central Drive. |
| `RAMSPORT_CENTRAL_DRIVE_ROOT_ID` | No | Existing Drive folder ID under which RAMSport creates `ADMIN` and `TEST` folders. |
| `RAMSPORT_CENTRAL_DRIVE_IMPERSONATE` | No | Optional Workspace user for service-account domain-wide delegation. |
| `NODE_VERSION` | No | Hosting hint for Render. `20.18.0` is used by `render.yaml`. |
| `RAMSPORT_GMAIL_USER` | Mail | Sending address, for example `rams.port905@gmail.com`. Defaults to that address. |
| `RAMSPORT_GMAIL_CLIENT_ID`, `RAMSPORT_GMAIL_CLIENT_SECRET` | Mail (OAuth2) | Separate OAuth client used only for Gmail API sending; not shared with Google sign-in. |
| `RAMSPORT_GMAIL_REFRESH_TOKEN` | Mail (OAuth2) | Refresh token with the `gmail.send` scope. When set, mail is sent through the Gmail API; no app password is needed. |
| `RAMSPORT_GMAIL_APP_PASSWORD` | Mail (SMTP fallback) | Google App Password for SMTP. Used only when no OAuth2 refresh token is configured. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Mail (optional fallback) | Resend provider used when Gmail OAuth/SMTP is not configured. |
| `RAMSPORT_CONTACT_EMAIL` | No | Where public contact-form enquiries are delivered. Defaults to `rams.port905@gmail.com`. |
| `RAMSPORT_TOKEN_ENCRYPTION_KEY` | Cloud sign-in | Long random secret used to encrypt delegated Drive/OneDrive tokens. Required in production when cloud sign-in is enabled. |
| `ADMIN_EMAILS` | No | Comma-separated emails that are always allowed to sign in through Google/Microsoft, in addition to approved subscribers. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in | OAuth web application credentials. Redirect URI: `https://ramsport08.vercel.app/api/auth/google/callback`. |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID` | Microsoft sign-in | OAuth web application credentials; tenant defaults to `common`. Redirect URI: `https://ramsport08.vercel.app/api/auth/microsoft/callback`. |
| `RAMSPORT_DEV_ACCOUNTS` | No | `true` or `false` to force development seed accounts on or off. Defaults to on outside production. |
| `NEXT_PUBLIC_POSTHOG_KEY` | No | PostHog project key for opt-in browser analytics. Unset disables analytics and makes no network calls. |
| `NEXT_PUBLIC_POSTHOG_HOST` | No | PostHog ingestion host; defaults to `https://us.i.posthog.com` (use `https://eu.i.posthog.com` for EU). Added to the CSP only when the key is set. |
| `NEXT_PUBLIC_POSTHOG_UI_HOST`, `NEXT_PUBLIC_POSTHOG_ASSETS_HOST` | No | Optional PostHog UI/asset hosts for custom or EU projects. |
| `POSTHOG_API_KEY`, `POSTHOG_HOST` | No | Optional server-side PostHog key/host for `posthog-node` events. Falls back to the `NEXT_PUBLIC_*` values; keep server-only if you do not want browser analytics. |
| `NODE_ENV` | Managed | Set by Next.js for production builds. Do not set it manually. |

## Notes

- `NEXT_PUBLIC_BASE_PATH` is read at build time. Rebuild after changing it.
- Standard subscriber accounts authenticate with an approved cloud provider and store files in
  their own connected Drive/OneDrive folder. Only built-in accounts use central Drive.
- The `test-user` seed exists outside production by default; `RAMSPORT_DEV_ACCOUNTS` explicitly
  enables or disables development seeds.
- Apply `supabase/migrations/20261222170000_user_activity_logs.sql` before relying on the
  central activity log. Logging is best-effort and does not block user requests.
- Without a PostgreSQL URL on a serverless host, the filesystem store is **ephemeral**; the
  server logs a warning at startup and data is lost on redeploy. Use PostgreSQL in production.
- With Supabase on Vercel, set `DATABASE_URL` to the SSL-enabled Transaction pooler URI
  (port 6543). The app uses one PostgreSQL client per warm serverless instance.
- Set `RAMSPORT_SESSION_SECRET` explicitly when running more than one server instance, or
  after rotating it deliberately to invalidate every existing session.
- Analytics is optional and off unless a PostHog key is configured. Events never include
  usernames, emails, document names, file contents, invite tokens or URL query strings.
- Set `RAMSPORT_DEV_ACCOUNTS=false` on every shared staging/preview environment; the bundled
  `test/test` login is for local development only. See the 23 December audit finding F-02.
- The session cookie is `HttpOnly`, `SameSite=Lax` and `Secure` over HTTPS. It contains no
  account data beyond a signed account id, username, role and expiry.
- PostgreSQL credentials and the session secret are server-only secrets. Do not expose them
  with a `NEXT_PUBLIC_` prefix.

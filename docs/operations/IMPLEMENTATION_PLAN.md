# Implementation plan

## Completed foundation

- Server API in `src/server/api.ts` behind the `/api/[...path]` Node.js route handler.
- Server record store in `src/server/store.ts`: PostgreSQL when `DATABASE_URL`,
  `POSTGRES_URL` or `POSTGRES_URL_NON_POOLING` is set, otherwise atomic filesystem JSON under
  `RAMSPORT_DATA_DIR`. Optional Redis read-through cache when `REDIS_URL` is set.
- Optimistic concurrency in PostgreSQL and a per-key queue plus atomic rename on the filesystem.
- Signed HttpOnly session cookies (`src/server/session.ts`) with an eight-hour expiry,
  constant-time signature checks and same-origin enforcement for state changes.
- Built-in account seeding: `siva905` (administrator, every environment) and `test` (outside
  production by default). The original `user` account has been removed.
- Row-level ownership: every record key is `resource:accountId`, and the account id always
  comes from the signed session.
- Validated paths, filename rules, document, photo and scratchpad size limits, and bounded
  rate limiting per account, username and IP.
- Server audit trail per account, bounded to the last 200 events.
- Browser-side admin route guard.
- Security headers in `next.config.ts` (CSP, HSTS, nosniff, framing, referrer, permissions,
  COOP/CORP); production CSP omits `unsafe-eval`.
- Vercel, Render and Hugging Face Spaces deployment configuration, deployment docs and
  regression checks.
- Module workbenches: RBD, FTA, Weibull (IEC 61649), MIL-HDBK-217F, FMEA/FMECA with
  EN 50126-1:2017 risk assessment, LCC (PM/CM) and spare-parts analysis. RCIL and SCIL are
  under-development screens.
- Cloud sign-in and delegated Google Drive / Microsoft OneDrive storage for project files,
  with encrypted delegated tokens, subscriber approvals and invitations.
- Data Register bridge: every module resolves components from the project register.
- Mobile layout, scrollable workbench toolbars and wrapping risk-matrix cells.
- Avatar mirroring for bundled line-art illustrations only.

## Next security milestones

1. Validate the PostgreSQL driver and cloud connections against the production services.
2. Add password change/reset, account lockout and forced sign-out for all sessions.
3. Add MFA if the product is used beyond a trusted corporate network.
4. Add a permanent automated end-to-end suite for 401/403, cross-account access, expired
   sessions, traversal, oversized uploads, rate limits and administrator boundaries.
5. Add whole-workspace export/import for backup and migration.
6. Add a storage-quota and cleanup flow.
7. Rotate the bootstrap credentials before any shared or public deployment.

No production release should claim completion while roadmap controls relevant to its
deployment remain untested or while default bootstrap credentials remain unchanged.

See [SECURITY.md](SECURITY.md) for the trust boundary: the server authorizes every request,
but it inherits the security of its host, database credentials and data directory.

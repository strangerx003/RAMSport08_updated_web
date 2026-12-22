# RAMSport — Todo List

Open items for the server-backed build. Accounts, profiles, workspace snapshots and audit
events are stored on the server; project documents live in the subscriber's connected Google
Drive or Microsoft OneDrive. The browser holds only a signed HttpOnly session cookie.

## Decisions needed

- [ ] **Rotate the bootstrap credentials.** The built-in `siva905` administrator and the
      `test` / `test` account (seeded outside production only) still use fixed credentials.
      Decide how the administrator password is rotated for a shared installation. The former
      `user` account has been removed.
- [ ] **Confirm the production database.** Set `DATABASE_URL` (or `POSTGRES_URL`) and verify
      the PostgreSQL driver against the real cluster; local verification used the filesystem
      fallback.
- [ ] **Confirm cloud OAuth production settings.** Set `GOOGLE_CLIENT_ID`,
      `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` and
      `RAMSPORT_TOKEN_ENCRYPTION_KEY`, register the callback URLs, and test real Drive and
      OneDrive connections.
- [ ] **Confirm the EN 50126 table.** The frequency/severity/matrix implementation follows the
      inferred Annex C structure; validate against the licensed standard before using it as a
      certification basis.
- [ ] **Decide the audit retention period.** The trail keeps the last 200 events per account.
      Choose whether that is enough or whether export is required.
- [ ] **Decide whether to encrypt records at rest.** PostgreSQL encryption is delegated to the
      hosting provider; cloud tokens are already AES-256-GCM encrypted in the store.

## Known limitations

- [ ] There is no password reset, MFA, account lockout or per-session revocation. Rotating
      `RAMSPORT_SESSION_SECRET` revokes every session.
- [ ] The login, API and calculation rate limiters are per process and reset on restart; move
      them to a shared store or edge limiter for multi-instance deployments.
- [ ] The filesystem fallback is ephemeral on serverless hosts.
- [ ] There is no per-account storage quota.
- [ ] No permanent automated end-to-end browser suite runs in this environment; regression
      checks are static plus runtime verification scripts kept outside the repository.
- [x] `scripts/verify-workbench.mjs` is aligned with the current FMECA headings and passes.
      assertion; the production build and security scan pass.

## Follow-ups

- [ ] Add a script to generate a new PBKDF2 salt/hash pair for rotating the built-in
      administrator password.
- [ ] Add browser tests for login, logout, admin create/delete, cross-account access,
      expired sessions, traversal attempts, oversized uploads and rate limits.
- [ ] Add whole-workspace export/import for backup and migration.
- [ ] Add a storage-quota warning and cleanup flow in the file manager.
- [ ] Update `docs/operations/CHECKLIST.md` whenever the authentication or storage model
      changes again.

## Completed

- [x] Replaced browser storage with a server API and record store.
- [x] Added PostgreSQL support with a filesystem fallback for local development.
- [x] Added an optional Redis read-through cache (`REDIS_URL`).
- [x] Preserved PBKDF2-SHA-256 hashes, seeded accounts and API response shapes.
- [x] Added row-level ownership: `resource:accountId`, with the account id from the session.
- [x] Added endpoint authorization and administrator role re-checks.
- [x] Added account-scoped path validation, size limits and a server audit trail.
- [x] Added signed HttpOnly session cookies and same-origin enforcement.
- [x] Added CSP, HSTS and the other security headers in `next.config.ts`.
- [x] Added Vercel, Render and Hugging Face Space configuration and deployment docs.
- [x] Added Google Drive and Microsoft OneDrive sign-in and delegated document storage.
- [x] Added subscriber approvals, invitations, public enquiries and an administrator tracker.
- [x] Added the Weibull, MIL-217F, FMEA/FMECA, LCC (PM/CM) and Spare Parts modules.
- [x] Added the Data Register bridge for every module.
- [x] Added mobile layout fixes, scrollable toolbars and wrapping risk-matrix cells.
- [x] Updated regression checks to target the server-backed architecture.

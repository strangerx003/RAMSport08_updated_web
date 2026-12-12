# 13 — Application Review Findings

**Review date:** 4 December 2026
**Build:** `2.0.0` (`package.json`)
**Method:** direct source inspection, configuration review, quality-gate execution, documentation
cross-check.

---

## 1. Executive summary

RAMSport is a **well-architected Beta application**. The separation between pure calculation
engines, React workbenches and a server-authoritative API is clean, and the security model is
stronger than typical for a project at this stage. The documentation in `Documents/` now matches the
code.

The quality gate is now **green**: typecheck, the regression script and the production build pass,
and `npm audit` is clean. One thing still prevents a release-quality verdict:

1. **Verification is thin.** There are no unit tests for the engines, no E2E tests, no lint, and no
   independent security or accessibility assurance.

This does not require a redesign. It is closable with focused work. The authorised local security
audit and its remediation are recorded in [doc 14](14-offensive-security-audit.md).

---

## 2. What was checked

| Area | Method |
|---|---|
| Repository structure | Full tree walk |
| Package and scripts | `package.json`, lockfile |
| Configuration | `next.config.ts`, `.env.example`, `render.yaml`, `vercel.json`, `.gitignore` |
| Server | `src/server/*` read in full |
| Client services | `src/services/*` |
| Routing and layout | All `page.tsx` under `src/app` |
| Components | App shell, file manager, save/export dialogs, auth screen |
| Engines | All `src/engine/*` |
| Docs | `README.md`, `docs/operations/*`, `compliance/compliance-matrix.md` |
| Gates | `tsc --noEmit` (pass), `scripts/verify-workbench.mjs` (fail) |

---

## 3. Findings

### F-01 — Regression script was stale; quality gate failed

**Severity:** High
**Status:** **Fixed** (4 December 2026)

`scripts/verify-workbench.mjs` asserted that a seeded `test` account existed and that a `user`
account kept a specific hash. `src/server/users.ts` seeds only the `siva905` administrator. The
script also carried stale assertions for FTA routing, file-browser interaction, the empty state, LCC
navigation and table CSS. Running it exited 1, so `npm run check` could not pass.

**Impact:** The documented release gate was unusable and CI would have been red.

**Evidence (before the fix)**

```text
AssertionError [ERR_ASSERTION]: The test account must remain available
  at scripts/verify-workbench.mjs:162:8
  expected: /username: "test"/
```

**Resolution:** the account assertions now assert the seeded administrator **and** the development
`test`/`user` accounts, and assert the development-account gate (`RAMSPORT_DEV_ACCOUNTS`, never
production). The UI/CSS assertions were aligned with the current
implementation (double-click opens a file, `edgePoints` elbow routing, `emptyState()`, separate
LCC-PM/LCC-CM navigation, `min-width: max(100%, var(--wb-table-min))`). `npm run check` passes.

**Follow-up:** wire `npm run check` into CI and make it required.

---

### F-02 — Project files are cloud-only; older docs imply server storage

**Severity:** Medium (product clarity) / High (expectation management)
**Status:** Open (documentation corrected in this set)

All file endpoints call `requireCloudStorage()`, which throws HTTP 409
`"Connect Google Drive or OneDrive before saving project files."` when no provider is connected.
The record store holds only the file tree metadata. Older docs describe "PostgreSQL/filesystem
record store" in a way that can be read as file storage.

**Impact:** A new user who has not connected a provider cannot save anything; an operator may
believe the server is a backup.

**Recommendation:** keep the dashboard notice (already present), make the 409 message link to the
connect flow, and state clearly in onboarding that files live in the user's drive. This is now
documented in docs 01, 03, 05 and 10.

---

### F-03 — Documentation references MongoDB

**Severity:** Medium (documentation)
**Status:** Open in `docs/operations/`; corrected in `Documents/`

`MANUAL.md`, `CHECKLIST.md`, `AUTH.md`, `THREAT_MODEL.md`, `PRODUCT_STATUS.md`, `todolist.md` and
others still mention MongoDB or `MONGODB_URI`. The code uses PostgreSQL (`pg`, `DATABASE_URL` /
`POSTGRES_URL`).

**Recommendation:** either update the old docs or add a banner marking `Documents/` as
authoritative and `docs/operations/` as historical.

---

### F-04 — Old docs describe a test-access card that no longer exists

**Severity:** Low (documentation)
**Status:** Partially fixed — accounts restored; UI hint still absent

`MANUAL.md`, `CHECKLIST.md` and `todolist.md` mention built-in `test`/`test` and `user`/`user`
accounts and a **Test access** card on the sign-in page. The accounts are restored (development
only; see doc 06), but the sign-in card and the `NEXT_PUBLIC_SHOW_TEST_ACCESS` flag were removed in an
earlier UI refactor. The credentials still work when typed.

**Recommendation:** either restore the gated test-access card or update the old docs to describe the
current sign-in page.

---

### F-05 — Backend schema doc is incomplete

**Severity:** Low–Medium (documentation)
**Status:** Open in `BACKEND_SCHEMA.md`; corrected here

The schema doc omits `cloud-connection:<accountId>`, `cloud-invitations`, `cloud-subscribers` and
`contact-enquiries`.

**Recommendation:** regenerate the schema table from `src/server/*` or point to doc 05.

---

### F-06 — Module status doc is out of date

**Severity:** Low (documentation)
**Status:** Open in `PRODUCT_STATUS.md`; corrected here

LCC and Spare Parts are marked "Planned" although their engines, pages and save/export flows exist.
RCIL/SCIL are not clearly marked as placeholders in the status table.

**Recommendation:** update the status table to match the code.

---

### F-07 — `api.ts` is a single large module

**Severity:** Medium (maintainability)
**Status:** Accepted

`src/server/api.ts` contains routing, authentication, validation, ownership, file, profile, admin,
cloud and audit logic in one file. It is the highest-risk file in the repository.

**Recommendation:** split by domain (`auth`, `files`, `profile`, `admin`, `cloud`, `workspace`) with
a shared router and validation helpers. Add integration tests before refactoring.

---

### F-08 — No engine unit tests or reference cases

**Severity:** High (certification)
**Status:** Open

The engines are the product's core value, yet no numerical test exists. `playwright-core` is a dev
dependency but there are no specs.

**Recommendation:** add published reference cases per engine and assert within a stated tolerance.

---

### F-09 — No lint, SCA or accessibility gate

**Severity:** Medium (quality)
**Status:** Partially fixed — `npm audit` is clean (doc 14); no ESLint or accessibility gate yet.

There is no ESLint script and no accessibility check. Dependency scanning was run manually and the
one high advisory (`dompurify`) was fixed.

**Recommendation:** add ESLint, `npm audit`/Dependabot in CI, and axe-core.

---

### F-10 — CSP retains `unsafe-inline`

**Severity:** Medium (security)
**Status:** Accepted

`script-src 'self' 'unsafe-inline'` is used in production (`unsafe-eval` is correctly development
only). `style-src` also allows `unsafe-inline`.

**Recommendation:** move to nonce/hash-based CSP; at minimum document the residual risk.

---

### F-11 — In-process login throttle and no revocation list

**Severity:** Medium (security)
**Status:** Accepted (eviction bypass fixed — see doc 14, OSA-02)

The throttle resets on restart and is per instance; there is no server-side session revocation. The
audit also found and fixed a bypass where flooding distinct usernames could evict a live counter.

**Recommendation:** move throttling to the shared store or edge; add a session version/revocation
list.

---

### F-12 — Seeded administrator credential

**Severity:** High if deployed unchanged
**Status:** Open (operational)

`siva905` is seeded with a hard-coded PBKDF2 salt/hash. The plaintext is not in the repo, but the
account exists on every deployment.

**Recommendation:** force a credential rotation on first deploy and remove the hard-coded seed in
favour of a bootstrap environment variable.

---

### F-13 — EN 50126 matrix is inferred

**Severity:** Medium (standards)
**Status:** Open

The project's own `todolist.md` states the matrix follows an inferred Annex C structure and should
be validated against the licensed standard.

**Recommendation:** validate against the licensed EN 50126-1:2017 text before using FMECA output as
a certification basis.

---

### F-14 — Client-side calculation integrity

**Severity:** Medium (assurance)
**Status:** Accepted

All analysis runs in the browser. A modified client can produce arbitrary results; exports are not
signed or server-verified.

**Recommendation:** for regulated use, add optional server-side recomputation and a signed export
manifest.

---

### F-15 — No backup of project file bodies

**Severity:** Medium (operations)
**Status:** Accepted

The server does not store file bodies, so it cannot restore them.

**Recommendation:** document that backups are the user's responsibility; optionally provide a bulk
export/archive.

---

### F-16 — Offensive security audit: eight issues fixed, eight accepted

**Severity:** Mixed (see table)
**Status:** Fixed / accepted (doc 14)

An authorised local offensive review was performed on 4 December 2026. Confirmed and fixed:
login timing enumeration (OSA-01), throttle eviction (OSA-02), `X-Forwarded-Host` origin trust
(OSA-03), spoofable contact rate-limit key (OSA-04), unbounded JSON bodies (OSA-05), vulnerable
`DOMPurify` (OSA-06), conditional `Secure` cookie (OSA-07), and the dropped development accounts
(OSA-08, restored and production-gated).
Accepted/operational: CSP `unsafe-inline` (OSA-09), in-memory throttle/no revocation (OSA-10),
seeded admin (OSA-11), health backend disclosure (OSA-12), contact mail abuse (OSA-13), no CSRF token
(OSA-14), untracked `.env.local` OIDC token (OSA-15), old docs drift (OSA-16).

**Evidence:** [doc 14](14-offensive-security-audit.md); `npm run check` pass; `npm audit` 0;
`scripts/verify-security.mjs` and `scripts/verify-api-security.mjs` (10/10).

---

## 4. Documentation drift table

| Old statement | Reality | Location |
|---|---|---|
| MongoDB / `MONGODB_URI` | PostgreSQL / `DATABASE_URL` | `MANUAL.md`, `CHECKLIST.md`, `AUTH.md`, `THREAT_MODEL.md`, `PRODUCT_STATUS.md`, `todolist.md` |
| Seeded `test`/`user` accounts | Only `siva905` | `MANUAL.md`, `CHECKLIST.md`, `todolist.md` |
| LCC/Spares "Planned" | Implemented | `PRODUCT_STATUS.md` |
| File bodies in server store | Cloud-only (409 without provider) | `STRUCTURE.md`, `BACKEND_SCHEMA.md`, `README.md` (partly) |
| Missing cloud/invitation/subscriber/enquiry keys | Present in code | `BACKEND_SCHEMA.md` |
| "Test account must remain" | Restored | `scripts/verify-workbench.mjs` now asserts the development accounts (doc 14) |

---

## 5. Positive findings

- **Clear layering.** Engines are pure and testable; UI is thin; server owns identity.
- **Strong ownership model.** Every record key embeds the session `accountId`; client cannot supply
  another account.
- **Good crypto choices.** PBKDF2-SHA-256 at 310k, HMAC sessions, AES-256-GCM tokens.
- **Sensible headers.** CSP, HSTS, frame denial, `no-store` on API.
- **OAuth is gated.** Invitation/subscriber approval prevents open registration.
- **Honest standards docs.** `compliance-matrix.md` discloses gaps rather than overclaiming.
- **Type-safe build.** `tsc --noEmit` passes cleanly.
- **Good UX details.** Debounced autosave, conflict detection, previews, keyboard shortcuts.
- **Portable documents.** Typed JSON extensions make files self-describing.
- **Deployment ready.** Render blueprint, Vercel config, Docker ignore, health check.

---

## 6. Prioritised action plan

### P0 — before any release

1. ~~Fix `scripts/verify-workbench.mjs` (F-01).~~ **Done.**
2. ~~Run `npm run check` end to end and make it required in CI.~~ **Local pass; wire into CI.**
3. Rotate the seeded administrator credential (F-12). **Still required before first production use.**

### P1 — before certification

4. Add engine unit tests with reference cases (F-08).
5. Add API integration tests (auth, ownership, 409, admin).
6. Add lint + dependency scanning (F-09). **`npm audit` clean; add CI + ESLint.**
7. Validate the EN 50126 matrix (F-13).
8. Add a CAPTCHA and a global send cap to the contact form (OSA-13).
9. Add a nonce-based CSP and a CSRF token (OSA-09, OSA-14).

### P2 — hardening

8. Split `api.ts` by domain (F-07).
9. Move throttling to a shared store and add session revocation (F-11).
10. Replace CSP `unsafe-inline` (F-10).
11. Add accessibility audit and fix findings.
12. Add external audit logging and monitoring.
13. Add optional server-side recomputation/signed exports (F-14).
14. Document backup responsibility and optional archive (F-15).

### P3 — documentation hygiene

15. Reconcile or archive `docs/operations/*` (F-03, F-04, F-05, F-06).
16. Keep `Documents/` as the single source of truth.

---

## 7. Review conclusion

The application is **structurally sound and security-conscious**, with a complete module set and
honest standards documentation. The quality gate is green and the authorised local security audit
found and fixed eight issues. It is **not release-certified** because the calculations and security
posture are not independently verified and the test/CI automation is still thin. The findings are
process-and-verification issues, not architectural defects, and the action plan above closes them in
a predictable sequence.

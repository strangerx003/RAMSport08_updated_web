# Decepticon Security Audit

Date: 2026-12-16

Scope: Local source-code and dependency review of RAMSport, plus the existing
local API security checks. No external systems were tested and no destructive
exploitation was performed.

## Findings and remediation

### 1. High — vulnerable ExcelJS transitive dependencies

`exceljs@4.4.0` currently pulls vulnerable `unzipper`, `archiver`,
`archiver-utils`, `glob`, `rimraf`, and `semver` versions according to
`npm audit`. The high-severity advisory affects Zip Slip handling in
`unzipper`; related moderate advisories are also reported.

The application uses ExcelJS for browser-side workbook export and loads only
the application-owned workbook template. No server-side workbook upload path
was found, so the remotely exploitable impact is reduced, but the dependency
must still be reviewed before production use.

Status: **Mitigated by scope, not fully fixed upstream.** The current ExcelJS
release is already installed (`4.4.0`), and the audit reports no compatible
non-breaking upgrade. Replace ExcelJS with a maintained alternative or adopt a
patched release when available, then retest XLSX exports.

### 2. Medium — spoofable client IP headers could bypass throttling

The rate limiter previously trusted `X-Forwarded-For`/`X-Real-IP` without an
explicit trust boundary. A directly exposed deployment could send forged
headers and obtain fresh rate-limit buckets.

Status: **Fixed.** Forwarded IP headers are now used only when
`RAMSPORT_TRUST_PROXY=true`. The default is fail-closed and groups requests
under the unknown-IP bucket. Set the flag only behind a proxy that sanitizes
these headers.

### 3. Low — public metrics endpoint disclosed process uptime

`GET /api/metrics` was public and revealed process uptime, providing minor
deployment reconnaissance.

Status: **Fixed.** Metrics now require an authenticated administrator session.

## Verification

- `npm run test:security` — passed
- `npm run test:api` — expected unauthenticated metrics behavior should be
  updated if that test is added in the future
- `npm run typecheck` — passed
- `npm run build` — passed before these changes; rerun after applying them
- `npm audit --omit=dev` — dependency findings remain for ExcelJS's current
  transitive tree

## Deployment notes

Set `RAMSPORT_TRUST_PROXY=true` only when the hosting proxy overwrites
forwarding headers. Do not expose the metrics endpoint publicly without an
authenticated admin path or an equivalent network control.

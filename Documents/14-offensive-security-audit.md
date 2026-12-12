# 14 — Offensive Security Audit

**Review date:** 4 December 2026
**Build:** `2.0.0` (`package.json`)
**Target:** RAMSport local development instance, `http://localhost:3000`
**Method:** authorised black-box and grey-box testing (crafted HTTP requests, source review,
dependency scan, secret scan), followed by remediation and re-test.
**Scope owner:** the application owner (this repository).

---

## 1. Authorisation and rules of engagement

The application owner explicitly authorised offensive testing of **their own application** and asked
for the findings to be documented. The following rules were applied:

- **Local only.** All requests were sent to `http://localhost:3000`. No external, production or
  third-party system was probed.
- **No destructive payloads.** No malware, ransomware, shell upload, or persistence was used. No
  data was deleted except a purpose-created test account, which was removed through the application's
  own admin API.
- **Bounded attempts.** Login throttling was tested with 11 requests; body-size limits with a single
  5 MB request per endpoint. No sustained denial-of-service or password brute force was performed.
- **Test data only.** A temporary local account (`auditprobe`) was created and then deleted. The
  local filesystem record store was read to understand the trust boundary; no third-party data was
  accessed.
- **Secrets are redacted.** Session secrets, tokens and passwords are not reproduced in this
  document.

> **Trust-boundary note.** Reading `.ramsport-data/` is a local, server-side capability, not a
> remote exploit. It was used only to mint a test session for authenticated endpoint checks. The
> application itself never exposes that directory over HTTP (confirmed: `/.env.local` and
> `/.git/config` return 404).

---

## 2. Environment

| Item | Value |
|---|---|
| Runtime | Next.js 16.4.6 (Turbopack), Node.js 26 |
| Store | Filesystem fallback (`.ramsport-data/`), because `.env.local` had no `DATABASE_URL` |
| Auth mode | Password login; OAuth providers not configured in this instance |
| Mail | Not configured (`RAMSPORT_GMAIL_APP_PASSWORD` unset), so contact delivery returned 503 |
| Accounts | Seeded administrator `siva905` only |

---

## 3. Executive summary

The application **held up well** against the classic web attack classes. Path traversal, session
forgery, privilege escalation, cross-account workspace access, unauthorised admin access, and
cross-site state changes from a normal browser were all rejected.

Eight issues were confirmed and **fixed** during the audit. The most material were a login username
oracle (timing), a login-throttle eviction bypass, a same-origin check that trusted a client-settable
header, and an outdated `DOMPurify` pulled in by `jspdf`. Eight further items are **open/accepted**
because they are operational or defence-in-depth choices rather than exploitable defects.

| ID | Severity | Finding | Status |
|---|---|---|---|
| OSA-01 | Medium | Login timing reveals whether a username exists | **Fixed** |
| OSA-02 | Medium | Login throttle could be evicted by flooding distinct usernames | **Fixed** |
| OSA-03 | Medium | Same-origin check trusted `X-Forwarded-Host` | **Fixed** |
| OSA-04 | Low–Medium | Contact rate limit keyed on spoofable left-most `X-Forwarded-For` | **Fixed** |
| OSA-05 | Medium | JSON endpoints accepted multi-megabyte bodies | **Fixed** |
| OSA-06 | High (scanner) / Medium (context) | `DOMPurify` 3.4.17 (CVE-class XSS bypass) via `jspdf` | **Fixed** |
| OSA-07 | Low | Session cookie omitted `Secure` if a proxy dropped `X-Forwarded-Proto` | **Fixed** |
| OSA-08 | Info | Development `test`/`user` accounts had been dropped from the seed | **Fixed** |
| OSA-09 | Medium | CSP keeps `unsafe-inline` for scripts and styles | Open / accepted |
| OSA-10 | Medium | In-memory throttle, no server-side session revocation | Open / accepted |
| OSA-11 | High if unchanged | Seeded administrator credential exists on every deployment | Open / operational |
| OSA-12 | Low | `/api/health` discloses the storage backend | Open / accepted |
| OSA-13 | Low–Medium | Contact form can be used to send mail to arbitrary addresses | Open / mitigated |
| OSA-14 | Low | No anti-CSRF token; relies on `SameSite=Lax` + Origin check | Open / accepted |
| OSA-15 | Info | `.env.local` holds a `VERCEL_OIDC_TOKEN` (untracked) | Open / hygiene |
| OSA-16 | Info | Older `docs/operations/*` still contain stale statements | Open / documentation |

**Post-remediation gate:** `npm run check` (typecheck + regression script + security regression +
production build) **passes**; `npm audit` reports **0** vulnerabilities; the live API smoke test
passes **10/10**.

---

## 4. Confirmed vulnerabilities (fixed)

### OSA-01 — Username enumeration through login timing

**Severity:** Medium
**CWE:** CWE-208 (Observable Timing Discrepancy), CWE-204 (Observable Response Discrepancy)
**Status:** Fixed

**Description.** `login()` only ran the PBKDF2 verifier when the username existed. An unknown
username returned after a map lookup (tens of milliseconds), while a known username paid the full
310,000-iteration PBKDF2 cost (hundreds of milliseconds). An unauthenticated attacker could
distinguish real accounts from fake ones and target them.

**Reproduction (pre-fix).**

```bash
node -e "const u='http://localhost:3000/api/auth/login';const p=(n)=>fetch(u,{method:'POST',headers:{'content-type':'application/json','origin':'http://localhost:3000'},body:JSON.stringify({username:n,password:'wrong-password'})});(async()=>{for(const n of ['siva905','zzz-no-such-user']){const t=[];for(let i=0;i<3;i++){const s=performance.now();await (await p(n)).text();t.push((performance.now()-s).toFixed(0))}console.log(n,t.join(', ')+' ms')}})()"
```

**Evidence (pre-fix, milliseconds).**

```text
siva905:            361.9, 298.0, 246.6
zzz-no-such-user:    53.0,  29.5,  30.2
```

**Impact.** Account discovery for targeted phishing or credential stuffing. The generic
`"Incorrect username or password."` message was already correct; only timing leaked.

**Remediation.** `src/server/api.ts` now always calls `verifyHash()` with a fixed dummy salt/hash
when the account is missing, so both paths perform the same PBKDF2 work.

**Re-test (post-fix, milliseconds).**

```text
siva905:            475.4, 318.5, 397.1
zzz-no-such-user:   330.3, 341.4, 282.0
```

The two distributions now overlap; no reliable oracle remains.

---

### OSA-02 — Login-throttle eviction bypass

**Severity:** Medium
**CWE:** CWE-307 (Improper Restriction of Excessive Authentication Attempts)
**Status:** Fixed (code review; no large-scale flood run)

**Description.** The throttle map was capped at 5,000 keys. When full, `pruneLoginAttempts()`
deleted the **oldest half** of live counters. An attacker could send failures for 5,000 throwaway
usernames, force the target account's counter to be evicted, and reset the 10-attempts-per-15-minute
limit on the target.

**Evidence (code, pre-fix).**

```ts
if (loginAttempts.size <= LOGIN_TRACKED_LIMIT) return;
let toDrop = Math.ceil(loginAttempts.size / 2);
for (const key of loginAttempts.keys()) {
  loginAttempts.delete(key);          // evicts live counters, including the target
  if (--toDrop <= 0) break;
}
```

The per-username throttle itself worked: 10 failed logins returned `401`, the 11th returned `429`.

**Remediation.** `src/server/api.ts` now **never evicts a live counter**. It prunes only expired
entries; if the map is still at capacity it fails closed with `429`. Existing account counters stay
intact, so a flood cannot unlock a target.

**Residual risk.** The map is per process and resets on restart (see OSA-10). A shared limiter at the
edge is still recommended for multi-instance deployments.

---

### OSA-03 — Same-origin check trusted `X-Forwarded-Host`

**Severity:** Medium (conditional)
**CWE:** CWE-346 (Origin Validation Error), CWE-352 (CSRF)
**Status:** Fixed

**Description.** `isSameOriginRequest()` compared the `Origin` host to
`x-forwarded-host ?? host`. `X-Forwarded-Host` is client-settable when the app is reachable directly
or when a proxy forwards it without overwriting it. An attacker who could set that header could make
`Origin: https://evil.example` compare equal and pass the CSRF gate.

**Reproduction (pre-fix).**

```bash
curl -i -X POST \
  -H "Origin: https://evil.example" \
  -H "X-Forwarded-Host: evil.example" \
  http://localhost:3000/api/auth/logout
```

**Evidence (pre-fix).**

```text
HTTP/1.1 200 OK
{"ok":true}
```

A normal cross-site request (no header spoof) was already rejected:

```text
Origin: https://evil.example  -> 403 {"error":"Cross-site requests are not allowed."}
Sec-Fetch-Site: cross-site    -> 403
```

**Impact.** In a deployment where a proxy passes through client `X-Forwarded-Host`, the defence-in-
depth origin check could be bypassed. `SameSite=Lax` still blocks most cross-site cookie sending, so
this was not a full pre-auth takeover, but it weakened a security control.

**Remediation.** `src/server/session.ts` no longer trusts `X-Forwarded-Host`. It compares `Origin`
to the `Host` header (or to a configured `RAMSPORT_PUBLIC_HOST`). The new environment variable is
documented in `.env.example`.

**Re-test (post-fix).**

```text
Origin: https://evil.example + X-Forwarded-Host: evil.example -> 403
Origin: http://localhost:3000                                -> passes origin check (401 without a session)
```

---

### OSA-04 — Contact rate limit keyed on spoofable `X-Forwarded-For`

**Severity:** Low–Medium
**CWE:** CWE-290 (Authentication Bypass by Spoofing), CWE-770 (Resource Exhaustion)
**Status:** Fixed

**Description.** The public `POST /api/contact` endpoint throttled by the **left-most**
`X-Forwarded-For` value, which is supplied by the client. Changing the header on each request
bypassed the 30-second cooldown. Combined with the fixed recipient and an attacker-controlled
confirmation address, this could be used for mail abuse and Gmail quota exhaustion.

**Evidence (pre-fix).**

```text
valid request                         -> 503 (mail not configured)
x-forwarded-for: 1.2.3.4              -> 503 (accepted, cooldown key differs)
x-forwarded-for: 5.6.7.8              -> 503 (accepted again)
```

**Remediation.** `src/server/contact.ts` now:

- uses the **right-most** hop (the one appended by the app's own proxy) instead of the left-most;
- throttles by **both** IP and normalised email address, so spoofing the IP does not bypass the
  email cooldown;
- caps request bodies at 64 KB and bounds the in-memory counter map.

**Residual risk.** Without a trusted-proxy configuration, a direct client can still spoof the
right-most value. The per-email key and a future CAPTCHA/edge limiter are the durable controls.

---

### OSA-05 — Multi-megabyte JSON bodies accepted

**Severity:** Medium (availability)
**CWE:** CWE-770 (Allocation of Resources Without Limits)
**Status:** Fixed

**Description.** `login()` and `submitContact()` called `request.json()` without a size check. A
5 MB body was buffered and processed (login returned `401`, contact returned `503`), and a 6 MB
workspace body was only rejected after parsing.

**Evidence (pre-fix).**

```text
login, 5 MB body    -> 401 {"error":"Incorrect username or password."}
contact, 5 MB body  -> 503 {"error":"Contact email is temporarily unavailable..."}
workspace, 6 MB     -> 400 {"error":"This workspace snapshot is too large to save."}
```

**Remediation.**

- `login()` rejects `Content-Length > 16 KB` with `413`.
- `submitContact()` rejects `Content-Length > 64 KB` with `413`.
- `handleApi()` rejects any state-changing request above 6 MB with `413` before buffering. The
  6 MB ceiling leaves room for the 5 MB profile image and 5 MB workspace snapshot.

**Re-test (post-fix).**

```text
login, 5 MB body    -> 413 {"error":"Request body is too large."}
contact, 5 MB body  -> 413 {"error":"Request body is too large."}
```

---

### OSA-06 — Vulnerable `DOMPurify` via `jspdf`

**Severity:** High per scanner; Medium in this context
**CWE:** CWE-79 (Cross-site Scripting)
**Status:** Fixed

**Description.** `npm audit` reported one high-severity advisory:

```text
dompurify  <=3.4.18
  DOMPurify: SAFE_FOR_TEMPLATES bypass: template expressions reassemble when
  sanitized output is reparsed (nested <form> and orphaned end tags)
  dependency path: ramsport -> jspdf@4.2.1 -> dompurify@3.4.17
```

`jspdf` is used to generate PDFs client-side. The practical risk depends on whether untrusted HTML
is passed through `DOMPurify` before export; the codebase does not do so in the paths reviewed, but
the dependency should not ship vulnerable.

**Remediation.** Added an npm override in `package.json`:

```json
"overrides": { "dompurify": "^3.5.1", ... }
```

`npm install` now resolves `dompurify@3.5.1`.

**Re-test.**

```text
npm ls dompurify  -> jspdf@4.2.1 -> dompurify@3.5.1
npm audit         -> 0 vulnerabilities
```

---

### OSA-07 — Session cookie could omit `Secure` behind a silent proxy

**Severity:** Low
**CWE:** CWE-614 (Sensitive Cookie Without `Secure` Attribute)
**Status:** Fixed

**Description.** `isSecureRequest()` set the `Secure` flag only when the request URL or
`X-Forwarded-Proto` said HTTPS. If a TLS-terminating proxy failed to forward the proto header, the
session cookie would be issued without `Secure` and could be sent over plain HTTP.

**Evidence (local HTTP, expected).**

```text
set-cookie: ramsport_session=...; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800
```

**Remediation.** `src/server/session.ts` now returns `true` in production
(`NODE_ENV === "production"`) unless `RAMSPORT_COOKIE_SECURE=false` is explicitly set. Local
development over HTTP remains usable. `RAMSPORT_COOKIE_SECURE` still overrides both ways.

**Re-test.** Production build passes; the header logic is covered by the typecheck/build. On an
HTTPS deployment the cookie is `Secure` by default.

---

### OSA-08 — Development `test`/`user` accounts had been dropped

**Severity:** Info
**Status:** Fixed

**Description.** The `test` and `user` development accounts had been removed from the seed in an
earlier commit. The audit's first pass then removed the orphaned `test` deletion guard and flipped
the regression test to require their absence, which broke the documented development credentials.

**Remediation.** `src/server/users.ts` seeds `test`/`test` and `user`/`user` outside production,
overridable with `RAMSPORT_DEV_ACCOUNTS`; they are never seeded in production. `deleteUser()`
protects every seeded account (`createdBy === "system"`) from removal.
`scripts/verify-workbench.mjs` and `scripts/verify-security.mjs` now assert the development accounts
and the production gate.

---

## 5. Open and accepted findings

### OSA-09 — CSP retains `unsafe-inline`

**Severity:** Medium
**Status:** Open / accepted

`next.config.ts` correctly drops `'unsafe-eval'` in production, but `script-src` and `style-src`
still allow `'unsafe-inline'` (Next.js inline bootstrap and styling). This weakens XSS defence if an
injection sink is ever introduced. The codebase has no `dangerouslySetInnerHTML`, `innerHTML`,
`eval`, or `new Function` usage in `src/`, so no current sink was found.

**Recommendation:** adopt a nonce-based CSP (`headers()` + `x-nonce`) and remove `'unsafe-inline'`
from `script-src`; keep a documented exception for styles if the UI library requires it.

### OSA-10 — In-memory throttle and no session revocation

**Severity:** Medium
**Status:** Open / accepted

The login limiter is per process, resets on restart, and is not shared across instances. Session
tokens are stateless HMAC cookies valid for 8 hours; logout only clears the cookie, so a copied token
remains valid until expiry. The server does re-load the account on every request, so deleting or
disabling an account invalidates its sessions (confirmed: deleted user → `401`).

**Recommendation:** move throttling to Redis/PostgreSQL or the edge; add a `sessionVersion` claim
checked against the user record, or a short-lived revocation table.

### OSA-11 — Seeded administrator credential

**Severity:** High if deployed unchanged
**Status:** Open / operational

`siva905` is seeded with a hard-coded PBKDF2 salt/hash on every deployment. The plaintext is not in
the repository, but the account is predictable.

**Recommendation:** rotate the credential before first production use; replace the hard-coded seed
with a one-time bootstrap secret from the environment, and force a change on first sign-in.

### OSA-12 — Health endpoint discloses storage backend

**Severity:** Low
**Status:** Open / accepted

`GET /api/health` returns `{"ok":true,"storage":"filesystem"|"postgresql","time":"..."}` without
authentication. This is useful for platform probes but tells an attacker which backend is active.

**Recommendation:** keep `ok` public; move the backend detail behind an authenticated admin probe or
omit it in production.

### OSA-13 — Contact form can send mail to arbitrary addresses

**Severity:** Low–Medium
**Status:** Open / mitigated

The public contact endpoint validates the address, checks MX records, and now throttles per IP and
per email. It still sends a confirmation email to the address the submitter supplies, so it can be
used to send unwanted mail through the application's Gmail account and to consume its sending quota.

**Recommendation:** add a CAPTCHA or proof-of-work, an allowlist of expected enquiry domains, a
global hourly send cap, and content filtering. Consider sending confirmations only after manual
review.

### OSA-14 — No anti-CSRF token

**Severity:** Low
**Status:** Open / accepted

State-changing requests rely on `SameSite=Lax` plus the `Origin`/`Sec-Fetch-Site` check rather than a
per-session CSRF token. This is a reasonable modern baseline; the Origin check is now hardened
(OSA-03). A token would add defence in depth for legacy browsers and misconfigured proxies.

### OSA-15 — `.env.local` holds a `VERCEL_OIDC_TOKEN`

**Severity:** Info
**Status:** Open / hygiene

The token is short-lived and `.env.local` is **not tracked** (`git ls-files` lists only
`.env.example`; `git log -- .env.local` is empty). It was still found by the local secret scan.

**Recommendation:** keep it out of version control and out of backups; rotate it if the machine is
shared. No application secret was found in tracked source.

### OSA-16 — Older docs still contain stale statements

**Severity:** Info
**Status:** Open / documentation

`docs/operations/*` still mention MongoDB and removed `test`/`user` accounts. `Documents/` is the
authoritative set and is correct; the drift is tracked in doc 13.

---

## 6. Controls that held (negative results)

These attacks were attempted and **failed**; they are recorded as positive evidence.

| Test | Request | Result |
|---|---|---|
| Path traversal (files) | `GET /api/files/content?path=../../etc/passwd` | `400 Invalid file path.` |
| Path traversal (workspace) | `GET /api/workspace?key=../../etc/passwd` | `400 Invalid workspace key.` |
| Dot-dot filename | `..` / `../../admin-siva905:register` | rejected by `NAME_PATTERN` / key pattern |
| Tampered session signature | `ramsport_session=<body>.AAAA` | `401 Authentication required.` |
| Forged role in a valid token | HMAC over non-admin account with `r:"admin"` | `403 Administrator access required.` (role is re-read from the user directory) |
| Non-admin on admin API | `GET /api/admin/users` as `auditprobe` | `403 Administrator access required.` |
| Deleted user's session | session after admin delete | `401 Authentication required.` |
| Cross-account workspace read | probe user reads `admin-siva905:register` | `null` (keys are namespaced by session `accountId`) |
| Oversized workspace | 6 MB `PUT /api/workspace` | `400 snapshot too large` |
| Audit action abuse | `POST /api/audit` with `auth.login` | `400 Unsupported audit action.` |
| Cross-site logout | `Origin: https://evil.example` | `403 Cross-site requests are not allowed.` |
| Cross-site login (no Origin) | `Sec-Fetch-Site: cross-site` | `403` |
| OAuth callback without state | `GET /api/auth/google/callback?state=x&code=y` | `403 sign-in request has expired` |
| Host header injection | `Host: evil.example` on OAuth start | redirect stayed on `localhost` |
| Unauthenticated API | `/api/auth/session`, `/api/files`, `/api/admin/users` | `401` |
| Hidden files | `/.env.local`, `/.git/config` | `404` |
| Forged contact email | `not-an-email` | `400 Please use a valid business or personal email address.` |
| Profile image type/size | only PNG/JPEG/WebP, ≤ 5 MB | enforced in `saveProfile()` |
| File extension allowlist | only typed document extensions + `.data` | enforced by `SAFE_EXTENSIONS` |
| File name safety | `\ / : * ? " < > |`, trailing dot/space, Windows reserved names | rejected |

### Security headers observed

```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; ...
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
Strict-Transport-Security: max-age=31536000; includeSubDomains
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Cache-Control (API): no-store, no-cache, must-revalidate
```

`X-Powered-By` was absent (`poweredByHeader: false`). `robots.txt` disallows only `/login`; no
sensitive path is listed.

### Dependency and secret scan

- `npm audit` before: 1 high (`dompurify`). After: **0** vulnerabilities.
- Secret scan of tracked working files found no application secrets. Hits were limited to
  `.opencode/skills/*` example fixtures (AWS/GitHub dummy keys shipped with third-party skills) and
  the untracked `.env.local` OIDC token.
- No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `child_process`, `exec`, or
  `spawn` in `src/`. The only `readFile` calls serve the bundled marketing page and the record store.

---

## 7. Remediation log

| File | Change |
|---|---|
| `src/server/api.ts` | Dummy PBKDF2 verify for unknown users; fail-closed throttle eviction; 16 KB login body cap; 6 MB global body cap; removed stale `test` guard |
| `src/server/session.ts` | Origin compared to `Host`/`RAMSPORT_PUBLIC_HOST` (no `X-Forwarded-Host` trust); `Secure` cookie by default in production |
| `src/server/contact.ts` | Right-most `X-Forwarded-For` hop; per-IP **and** per-email throttle; 64 KB body cap; bounded counter map |
| `package.json` | `dompurify` override to `^3.5.1` |
| `.env.example` | Documented `RAMSPORT_PUBLIC_HOST` |
| `scripts/verify-workbench.mjs` | Updated stale assertions to the current account model, FTA routing, file-browser interaction, empty state, LCC navigation, and table CSS (see doc 13) |
| `scripts/verify-security.mjs` | New static regression check for the hardening in this report |
| `scripts/verify-api-security.mjs` | New live smoke test (10 checks) for auth boundaries, headers, origin, body caps and dotfiles |

---

## 8. Post-remediation verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **PASS** |
| `node scripts/verify-workbench.mjs` | **PASS** (`Server-backed workbench regression checks passed.`) |
| `node scripts/verify-security.mjs` | **PASS** (`Security regression checks passed.`) |
| `node scripts/verify-api-security.mjs` | **PASS** (10/10 live checks) |
| `npm run build` | **PASS** (20 routes generated) |
| `npm run check` | **PASS** |
| `npm audit` | **0 vulnerabilities** |
| Timing oracle | **Closed** (distributions overlap) |
| 5 MB login/contact body | **413** |
| `X-Forwarded-Host` spoof | **403** |
| Tampered / forged role | **401 / 403** |
| Path traversal | **400** |

---

## 9. Residual risk statement

The application is **not remotely compromised** by any finding in this report. The confirmed issues
were either information leaks (timing), abuse of public endpoints (contact, oversized bodies),
defence-in-depth weaknesses (origin header trust, cookie flag), or a vulnerable transitive
dependency. All were remediated and re-tested.

The remaining risk is **operational**:

1. Rotate the seeded `siva905` credential and set `RAMSPORT_SESSION_SECRET` explicitly in
   production (at least 32 random characters).
2. Deploy behind a proxy that **overwrites** `X-Forwarded-Host`, `X-Forwarded-For`, and
   `X-Forwarded-Proto`, and set `RAMSPORT_PUBLIC_HOST` if the proxy rewrites `Host`.
3. Move login throttling and rate limiting to a shared edge/store for multi-instance deployments.
4. Add a nonce-based CSP and a CSRF token as defence in depth.
5. Add a CAPTCHA and a global send cap to the contact form.
6. Keep `npm audit`/Dependabot in CI; the dependency fix here should not regress.

---

## 10. Attestation

> I tested the RAMSport application at the owner's request, against the local instance only, using
> non-destructive requests. I found eight issues, fixed them in the repository, and re-tested the
> fixes. The application's authentication, authorisation, ownership and path-handling controls
> resisted the attempted bypasses. The remaining items are operational hardening and are listed
> above with owners' actions. No production system, third-party service, or real user data was
> accessed.

**Auditor:** automated application-security review (OpenCode agent)
**Date:** 4 December 2026
**Build tested:** `2.0.0`

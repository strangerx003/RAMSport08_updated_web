# 07 — Security and Threat Model

## 1. Purpose

This document states the security posture of RAMSport as implemented, not as intended. It lists
assets, trust boundaries, threats, controls, residual risk and hardening actions.

## 2. Assets

| Asset | Sensitivity |
|---|---|
| Account credentials (password hashes, salts) | Critical |
| Session signing secret | Critical |
| OAuth access/refresh tokens | Critical |
| Project files (RBD, FTA, registers, analyses) | Confidential / customer IP |
| Profile data and photo | Personal data |
| Audit trail | Integrity evidence |
| Contact enquiries | Personal data |
| Source code and environment configuration | Confidential |

## 3. Trust boundaries

1. **Browser ↔ Next.js `/api/*`** — browser is untrusted; all authorisation is server-side.
2. **Next.js ↔ PostgreSQL** — database credentials and records are server-side.
3. **Next.js ↔ Google Drive / OneDrive** — delegated tokens are encrypted at rest; file bodies are
   exchanged server-side.
4. **Next.js ↔ SMTP** — outbound only.
5. **Operator ↔ environment** — secrets in environment variables, never in source.

## 4. Threat model

| # | Threat | Control | Residual risk |
|---|---|---|---|
| T1 | Credential guessing / brute force | PBKDF2 310k iterations; timing-equalised verifier; per-username throttle with fail-closed map; generic errors | Throttle is in-process and resets on restart |
| T2 | Credential stuffing | Strong password minimum; OAuth option; invitation gating | No breached-password check |
| T3 | Session forgery | HMAC-SHA-256 signature, constant-time compare | Secret must be protected; no key rotation UI |
| T4 | Session theft / replay | HttpOnly, SameSite=Lax, Secure on HTTPS and by default in production, 8h expiry | A live stolen cookie can be replayed; no revocation list |
| T5 | CSRF | SameSite=Lax + Host-based same-origin check on state changes | Same-site subdomain attacker is out of scope |
| T6 | XSS | React escaping, CSP `script-src 'self'` (no `unsafe-eval` in prod), `unsafe-inline` retained for styles/scripts | `unsafe-inline` weakens CSP; no nonce/hash |
| T7 | Clickjacking | `frame-ancestors 'none'`, `X-Frame-Options: DENY` | None material |
| T8 | Cross-account data access | Keys embed `accountId`; paths normalised; no client-supplied account id | A bug in a handler could still widen scope |
| T9 | Privilege escalation | Admin role re-read server-side on `/api/admin/*` | A compromised admin account is fully trusted |
| T10 | Path traversal | Relative path normalisation; `..` rejected; workspace key pattern | Provider-side path handling must be correct |
| T11 | OAuth token theft | AES-256-GCM at rest; tokens never sent to browser | Key compromise exposes all tokens |
| T12 | OAuth account takeover by email collision | Password accounts cannot be upserted by OAuth; explicit error | Requires admin to resolve manually |
| T13 | Open registration abuse | Invitation/subscriber gate; admin approval | Invitation email compromise |
| T14 | Malicious file content | Typed JSON documents; previews are bounded | No malware scanning (files are user-owned JSON) |
| T15 | Denial of service | Body caps (16 KB login, 64 KB contact, 6 MB global), 5 MB workspace cap, 500-enquiry ring, bounded in-process rate limits per IP/account/calculation endpoint with fail-closed `429` | Limiter state is per process; no distributed/edge rate limit |
| T16 | Information leakage in errors | Generic auth errors; no stack traces to client | Server logs may contain details |
| T17 | Supply-chain compromise | Lockfile (`package-lock.json`), pinned versions, `npm audit` clean | No automated SCA in CI |
| T18 | Secret leakage | `.env*` gitignored; only `.env.example` committed; session secret via env or 0600 record | Operator must not commit secrets |
| T19 | Audit tampering | Audit is server-written; client action allow-list | Only last 200 events; no external log sink |
| T20 | Data loss | Files live in user's cloud drive; DB stores metadata | No server-side backup of file bodies |

## 5. Implemented controls (evidence)

### 5.1 Transport and headers

`next.config.ts` sets on every response:

```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'[ 'unsafe-eval' in dev];
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:;
  connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

API responses add `Cache-Control: no-store, no-cache, must-revalidate`.

### 5.2 Identity

- PBKDF2-SHA-256, 310,000 iterations, per-account salt.
- HMAC-SHA-256 signed session cookie with 8-hour expiry.
- Account re-read on every request.
- Admin role re-checked server-side.
- OAuth access gated by invitation/subscriber.

### 5.3 Data protection

- OAuth tokens encrypted with AES-256-GCM.
- `RAMSPORT_TOKEN_ENCRYPTION_KEY` required in production for cloud sign-in.
- No tokens, hashes, salts or secrets in API responses.
- `.env*` excluded from git.

### 5.4 Input handling

- Strict account id pattern.
- File path normalisation and traversal rejection.
- Workspace key pattern and 5 MB cap.
- Sibling-name uniqueness enforced.
- Allow-listed client audit actions.
- Bounded enquiry store.

### 5.5 Operational

- Health endpoint exposes only storage backend and time.
- `poweredByHeader: false`.
- PostgreSQL driver externalised from the bundler.
- Render blueprint requires PostgreSQL.

## 6. OWASP Top 10 (2021) mapping

| Category | Coverage | Notes |
|---|---|---|
| A01 Broken Access Control | Strong | Server-side ownership + role checks |
| A02 Cryptographic Failures | Strong | PBKDF2, HMAC, AES-GCM, HSTS |
| A03 Injection | Strong | Parameterised SQL (`pg`), no shell, JSON typed |
| A04 Insecure Design | Partial | No formal threat-model review cadence |
| A05 Security Misconfiguration | Partial | CSP allows `unsafe-inline`; no nonce |
| A06 Vulnerable Components | Partial | Lockfile only; no automated SCA |
| A07 Auth Failures | Strong | Throttle, strong hashing, gated OAuth |
| A08 Integrity Failures | Partial | Client-side calculations are not attested |
| A09 Logging/Monitoring | Partial | 200-event in-app audit; no external SIEM |
| A10 SSRF | Low | No user-supplied fetch targets; provider APIs fixed |

## 7. Residual risk register

| ID | Risk | Likelihood | Impact | Treatment |
|---|---|---|---|---|
| R1 | Live session replay after theft | Medium | High | Shorten expiry; add revocation list |
| R2 | In-process login throttle bypass by restart | Medium | Medium | Move throttle to shared store / edge |
| R3 | CSP `unsafe-inline` | Medium | Medium | Adopt nonce/hash-based CSP |
| R4 | No automated SCA in CI | Medium | High | `npm audit` is clean; add Dependabot/CI scanning |
| R5 | Audit only 200 events, local | High | Medium | Ship to external log sink |
| R6 | No malware/content scanning of documents | Low | Medium | Accept (JSON only, user-owned) |
| R7 | Client-side result integrity | Medium | Medium | Add server-side recomputation for signed exports |
| R8 | Seeded admin credential rotation | Medium | High | Force rotation on first deploy |
| R9 | No global rate limit on public endpoints | Medium | Medium | Add edge rate limiting |
| R10 | No backup of cloud file bodies | Low | High | Document user responsibility; optional export archive |

## 8. Hardening checklist before production

- [ ] Set a unique, strong `RAMSPORT_SESSION_SECRET`.
- [ ] Set a unique `RAMSPORT_TOKEN_ENCRYPTION_KEY`.
- [ ] Rotate the seeded `siva905` administrator credential.
- [ ] Confirm `DATABASE_URL` points at a managed PostgreSQL with backups.
- [ ] Enforce HTTPS at the edge; verify HSTS.
- [ ] Add edge rate limiting for `/api/auth/login` and `/api/contact`.
- [ ] Add dependency scanning to CI.
- [ ] Move audit events to an external sink.
- [ ] Replace CSP `unsafe-inline` with nonces/hashes.
- [ ] Review Google/Microsoft OAuth scopes to the minimum needed.
- [ ] Define a session revocation strategy.
- [ ] Run an independent penetration test.

## 9. Reporting a vulnerability

The application's contact address in the source is `rams.port905@gmail.com`. Security reports
should be sent there with reproduction steps and impact. Do not open a public issue for an
unpatched vulnerability.

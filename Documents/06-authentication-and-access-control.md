# 06 — Authentication and Access Control

## 1. Authentication methods

RAMSport supports two authentication paths:

1. **Password account** — username and password, verified against a PBKDF2-SHA-256 hash.
2. **Federated account** — Google or Microsoft OAuth, gated by an invitation or an approved
   subscriber record.

Both produce the same server-side session.

## 2. Password authentication

### 2.1 Hashing

- Algorithm: PBKDF2-SHA-256.
- Iterations: **310,000**.
- Salt: per account, random.
- Stored fields: `passwordSalt`, `passwordHash`.
- Verification uses a constant-time comparison.

### 2.2 Password policy

- Minimum 12 characters.
- Maximum 128 characters.
- Enforced by the user-creation path; the admin UI surfaces the error.

### 2.3 Login throttling

A bounded per-username throttle limits repeated failures. The counter is in-process, so it resets
on restart and is not shared between instances. Live counters are never evicted: when the map is
full, new keys fail closed with `429`, so a flood of throwaway usernames cannot unlock a target
account. The residual multi-instance risk is documented in doc 07.

### 2.4 Generic errors and timing

A failed login returns a generic message. The API does not reveal whether the username exists, and
the verifier runs a dummy PBKDF2 calculation for unknown usernames so response timing does not leak
account existence either.

## 3. Session management

### 3.1 Cookie

| Attribute | Value |
|---|---|
| Name | `ramsport_session` |
| Format | Signed token (payload + HMAC-SHA-256) |
| Expiry | 8 hours |
| `HttpOnly` | Yes |
| `SameSite` | `Lax` |
| `Secure` | Yes when the request is HTTPS, and by default in production |
| `Path` | `/` |

### 3.2 Signing

The token is signed with HMAC-SHA-256 using `RAMSPORT_SESSION_SECRET`. If the variable is absent,
the store generates a secret once and persists it under `system:session-secret`. Signature
comparison is constant-time.

### 3.3 Token payload

```ts
{
  accountId: string;
  username: string;
  role: "admin" | "user";
  signedInAt: string;   // ISO timestamp
}
```

The payload is not trusted on its own: on every request the server re-reads the account from the
`users` record and rejects the session if the account is missing or inactive.

### 3.4 Same-origin enforcement

State-changing requests are checked for a same-origin `Origin`/`Referer`. Cross-site form posts and
cross-origin fetches are rejected. Combined with `SameSite=Lax`, this is the CSRF control.

### 3.5 Client-side session cache

The client memoises `/api/auth/session` for the life of the tab and keeps only a per-tab activation
marker in `sessionStorage`. Sign-in and sign-out clear the cache explicitly. Every new tab starts
at login — a deliberate UX/security trade-off.

### 3.6 Logout

`POST /api/auth/logout` clears the cookie and the client cache. There is no server-side session
revocation list; a stolen live cookie remains valid until expiry. This is a documented residual
risk.

## 4. Federated authentication (OAuth)

### 4.1 Providers

| Provider | Client ID / secret | Storage |
|---|---|---|
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Drive |
| Microsoft | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | OneDrive |

`GET /api/auth/providers` reports which are configured; the login page hides the others.

### 4.2 Access gating

OAuth sign-in is **not open registration**. The callback checks, in order:

1. the email matches a pending invitation (with the right provider), or
2. the email/domain is an active subscriber.

If neither holds, the user is redirected to `/unauthorized`.

### 4.3 Token storage

- Access and refresh tokens are encrypted with **AES-256-GCM**.
- Key: `RAMSPORT_TOKEN_ENCRYPTION_KEY`.
- Cloud OAuth requires **PostgreSQL**; the encrypted token store is disabled on the filesystem
  fallback.
- In production, the app refuses cloud sign-in if the key is missing.

### 4.4 Token lifecycle

- Tokens are refreshed server-side when expired.
- Tokens are never sent to the browser.
- Revoking a subscriber disables future authorisation but does not instantly delete already-issued
  sessions or tokens; the account can be removed by an administrator.

### 4.5 Account upsert

On first successful OAuth sign-in, an account is created keyed by the lower-cased email. If a
password account already uses that email, the sign-in is rejected with a message asking the user to
use a separate username. This prevents account takeover by email collision.

## 5. Authorisation model

### 5.1 Roles

| Role | Capabilities |
|---|---|
| `user` | Own profile, own projects and documents, all analysis modules |
| `admin` | Everything a user can do, plus `/api/admin/*` |

There are no per-document sharing or team roles.

### 5.2 Ownership

Every account-scoped record key includes the session's `accountId`:

```text
files:<accountId>
profile:<accountId>
save-locations:<accountId>
audit:<accountId>
workspace:<accountId>:<key>
cloud-connection:<accountId>
```

Handlers never accept an `accountId` from the request body; they take it from the verified session.
This makes cross-account access inexpressible through the API.

### 5.3 Admin checks

`/api/admin/*` is routed through `requireUser(request, true)`. The role is re-read from the account
record, not trusted from the cookie payload. The client-side admin page is a convenience, not the
control.

### 5.4 Protected resources

- Project files: account namespace plus the connected provider's folder.
- Profile image: only the owning account can read/write; the image endpoint is session-scoped.
- Workspace scratchpads: account + key, validated against a strict pattern.
- Audit: read from the owning account's key; client writes are allow-listed.

## 6. Account lifecycle

```text
Admin creates password account ──▶ user signs in
Admin invites OAuth email       ──▶ user signs in with that email ──▶ account created
Admin revokes subscriber        ──▶ future OAuth sign-in denied
Admin deletes account           ──▶ profile, save-locations, audit records removed
```

Deleting an account removes its record-store rows. It does **not** delete files already written to
the user's Google Drive/OneDrive; those remain the user's data.

## 7. Seeded accounts

`src/server/users.ts` seeds the administrator in every environment:

| Username | Role | Notes |
|---|---|---|
| `siva905` | `admin` | Hard-coded PBKDF2 salt/hash in source; rotate before any shared deployment |

Two **development-only** accounts are also seeded when `NODE_ENV` is not `production`, or when
`RAMSPORT_DEV_ACCOUNTS=true` is set explicitly:

| Username | Password | Role | Notes |
|---|---|---|---|
| `test` | `test` | `user` | Development evaluation login |
| `user` | `user` | `user` | Development standard account |

They are **never** seeded in production; `RAMSPORT_DEV_ACCOUNTS=false` disables them in any
environment. They are re-created on process start, so `deleteUser` refuses to remove them (the
deletion would only be undone). These are development credentials and must not be used on a shared
or public deployment.

## 8. Access-control invariants

1. A request without a valid signed cookie is rejected with 401 for every non-public path.
2. A request with a valid cookie but a deleted/inactive account is rejected.
3. An admin path with a non-admin role is rejected with 403.
4. A resource key always embeds the session's account id.
5. File paths are normalised and rejected if they escape the namespace.
6. OAuth sign-in requires an invitation or an active subscriber.
7. Tokens are encrypted at rest and never leave the server.

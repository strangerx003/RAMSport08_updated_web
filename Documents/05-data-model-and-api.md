# 05 — Data Model and API

## 1. Storage model

RAMSport uses a single key/value record store (`src/server/store.ts`). Values are JSON documents.
PostgreSQL is used when `DATABASE_URL` or `POSTGRES_URL` is set; otherwise a filesystem directory
(`.ramsport-data/`) is used for development.

The PostgreSQL table is `ramsport_records`, with columns for `key`, `value` (JSON), `version`,
`revision`, and `updated_at`. Updates use optimistic concurrency on `revision`.

### 1.1 Record keys

| Key | Contents | Scope |
|---|---|---|
| `users` | Account directory | Global |
| `files:<accountId>` | File tree: path → folder/file record | Per account |
| `profile:<accountId>` | Display name, avatar preset, photo | Per account |
| `save-locations:<accountId>` | Last save folder per module | Per account |
| `audit:<accountId>` | Last 200 audit events | Per account |
| `workspace:<accountId>:<key>` | Module scratchpad / snapshot (≤ 5 MB) | Per account + key |
| `cloud-connection:<accountId>` | Encrypted OAuth tokens and provider metadata | Per account |
| `cloud-invitations` | Invitation tokens (hashed) and provider | Global |
| `cloud-subscribers` | Approved emails/domains | Global |
| `contact-enquiries` | Last 500 public enquiries | Global |
| `system:session-secret` | Fallback signing secret | Global |

`accountId` must match `^[A-Za-z0-9_-]{1,80}$`, so a malformed id cannot escape its namespace.

### 1.2 Account record (`users`)

```ts
type StoredUser = {
  id: string;
  username: string;
  usernameKey: string;          // lower-cased
  role: "admin" | "user";
  createdAt: string;
  createdBy: string;
  active: boolean;
  provider?: "google" | "microsoft";
  accountId: string;
  passwordHash?: string;        // PBKDF2-SHA-256
  passwordSalt?: string;
};
```

The seeded administrator is `siva905` with a hard-coded PBKDF2 salt/hash in
`src/server/users.ts`. The plaintext is not present in the repository; it must be rotated for any
shared deployment. Outside production, `test`/`test` and `user`/`user` are also seeded as
development accounts; `RAMSPORT_DEV_ACCOUNTS` overrides the default. They are never seeded in
production.

### 1.3 File tree record

`files:<accountId>` is a map keyed by relative path. Each entry records whether it is a folder or a
file, its name, parent, size, timestamps and (for files) the document kind derived from its
extension. The tree is metadata only; file bodies live in the cloud provider.

### 1.4 Profile record

```ts
type ProfileRecord = {
  displayName: string;
  avatar: string;               // preset id
  photo?: string;               // data URL
  updatedAt: string;
};
```

### 1.5 Cloud connection record

```ts
type CloudConnection = {
  provider: "google" | "microsoft";
  email: string;
  accessToken: string;          // AES-256-GCM encrypted
  refreshToken?: string;        // AES-256-GCM encrypted
  expiresAt: string;
  scopes: string[];
};
```

Encryption key: `RAMSPORT_TOKEN_ENCRYPTION_KEY`. Cloud OAuth requires PostgreSQL — the encrypted
token store is not enabled on the filesystem fallback.

### 1.6 Audit record

```ts
type AuditRecord = {
  at: string;
  actorId: string;
  action: string;
  resource: string;
  outcome: "success" | "failure";
};
```

Kept to the last 200 events per account. Server-internal actions include `auth.login`,
`auth.cloud-login`, `cloud.connect`, `profile.update`, `profile.photo.remove`, `subscriber.invite`,
`subscriber.revoke`, `admin.user.create`, `admin.user.delete`.

The client-facing `POST /api/audit` accepts only:
`module.open`, `admin.user.create`, `admin.user.delete`, `document.rename`.

### 1.7 Workspace scratchpad

`workspace:<accountId>:<key>` stores module snapshots. The key must match
`^[\p{L}\p{N} _.:@/-]{1,200}$`, must not contain `..`, and the payload is capped at 5 MB.

## 2. HTTP API contract

All endpoints are same-origin. Responses are JSON and carry `Cache-Control: no-store`.
Errors are `{ "error": "message" }` with an appropriate status.

State-changing requests are rejected with `403` when `Origin` does not match the request `Host`
(or `RAMSPORT_PUBLIC_HOST`). Request bodies are capped: 16 KB for sign-in, 64 KB for the contact
form, and 6 MB globally (the profile image and workspace snapshot use 5 MB). Oversized bodies return
`413`. Sign-in and contact are throttled in process; live throttle counters are never evicted, and a
full map fails closed with `429`.

### 2.1 Public

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/login` | Password sign-in |
| `POST` | `/api/contact` | Public enquiry |
| `GET` | `/api/auth/providers` | Which OAuth providers are configured |
| `GET` | `/api/auth/google` | Start Google sign-in |
| `GET` | `/api/auth/microsoft` | Start Microsoft sign-in |
| `GET` | `/api/auth/google/callback` | Google OAuth callback |
| `GET` | `/api/auth/microsoft/callback` | Microsoft OAuth callback |
| `GET` | `/api/health` | `{ ok, storage, time }` |

### 2.2 Authenticated — session and profile

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/logout` | Clear session |
| `GET` | `/api/auth/session` | Current user |
| `GET` | `/api/profile` | Read profile |
| `POST` | `/api/profile` | Save display name / avatar |
| `DELETE` | `/api/profile` | Remove photo |
| `GET` | `/api/profile/image` | Serve profile image |

### 2.3 Authenticated — files

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/files` | List tree |
| `POST` | `/api/files` | Create folder/project/document |
| `PATCH` | `/api/files` | Rename |
| `DELETE` | `/api/files` | Delete |
| `GET` | `/api/files/content?path=…` | Read document |
| `PUT` | `/api/files/content` | Write document |

All six require a connected cloud provider. Without one they return **409**
`"Connect Google Drive or OneDrive before saving project files."`

### 2.4 Authenticated — workspace and cloud

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/save-locations` | Last save folder per module |
| `POST` | `/api/save-locations` | Update a save location |
| `GET` | `/api/workspace?key=…` | Read scratchpad |
| `PUT` | `/api/workspace` | Write scratchpad |
| `POST` | `/api/audit` | Record an allow-listed client audit event |
| `GET` | `/api/cloud/status` | Provider connection status |
| `GET` | `/api/cloud/connect/google` | Connect Drive to current account |
| `GET` | `/api/cloud/connect/microsoft` | Connect OneDrive to current account |

### 2.5 Admin (role required)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/admin/users` | List accounts |
| `POST` | `/api/admin/users` | Create password account |
| `DELETE` | `/api/admin/users/<id>` | Delete account |
| `POST` | `/api/admin/invitations` | Invite an OAuth email |
| `GET` | `/api/admin/subscribers` | List approved subscribers |
| `POST` | `/api/admin/subscribers` | Approve/update subscriber |
| `DELETE` | `/api/admin/subscribers` | Revoke subscriber |
| `GET` | `/api/admin/enquiries` | List enquiries |

Any `/api/admin/*` path requires `role === "admin"`, re-checked on the server for every request.

## 3. Validation rules (server-side)

| Input | Rule |
|---|---|
| Username | Trimmed, case-insensitive uniqueness |
| Password | 12–128 characters |
| Account id | `^[A-Za-z0-9_-]{1,80}$` |
| File path | Relative, normalised, must stay inside the account namespace; no `..` |
| File/folder name | Non-empty; sibling name uniqueness enforced (409) |
| Workspace key | `^[\p{L}\p{N} _.:@/-]{1,200}$`, no `..` |
| Workspace payload | ≤ 5,000,000 bytes |
| Audit action (client) | One of four allow-listed values |
| Contact enquiry | Required fields; stored to a 500-item ring |
| Document kind | Must match the extension resolver |

## 4. Document types

| Extension | Kind | Workbench |
|---|---|---|
| `.dreg` | `data` | Data Register |
| `.rbd` | `rbd` | RBD |
| `.fta` | `fta` | FTA |
| `.wbl` | `weibull` | Weibull |
| `.217f` | `mil217f` | RAM Prediction |
| `.fmeca` | `fmeca` | FMECA |
| `.lccpm` | `lccpm` | LCC PM |
| `.lcccm` | `lcccm` | LCC CM |
| `.spares` | `spares` | Spare Parts |

`src/lib/document-kinds.ts` is the single registry of label, extension and description.
`src/lib/document-context.ts` derives the kind from a path and parses project/folder/name.

## 5. API design notes

- The whole contract lives in `src/server/api.ts`. There is one route handler at
  `src/app/api/[...path]/route.ts`.
- The handler resolves the session once per request and passes the `StoredUser` to each handler.
- Ownership is enforced by construction: every record key is built with the session's
  `accountId`, so a request cannot address another account's rows.
- File operations are additionally constrained by the cloud provider's folder id for the account.
- Admin handlers are behind `requireUser(request, true)`.
- Responses never include password hashes, salts, OAuth tokens or the session secret.

## 6. Data retention

| Data | Retention |
|---|---|
| Audit events | Last 200 per account |
| Contact enquiries | Last 500 globally |
| Project files | Until the user deletes them in the connected drive |
| Sessions | 8 hours |
| Scratchpads | Until overwritten or account deletion |
| Invitations | Expiry recorded per invitation |

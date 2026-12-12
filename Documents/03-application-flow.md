# 03 — Application Flow

This document describes the end-to-end flows a user, administrator or visitor actually experiences,
and the server calls behind them.

## 1. Entry and authentication flows

### 1.1 First visit (unauthenticated)

```text
Visitor → /  (public landing route)
        → /login
```

The login page offers:

- username + password sign-in;
- "Continue with Google" and "Continue with Microsoft" when those providers are configured
  (`GET /api/auth/providers`);
- an optional invitation context passed as `?invite=…`, pre-filling the invited email.

On success the server sets the `ramsport_session` cookie and the client primes its per-tab session
marker, then routes to `/dashboard`.

### 1.2 Password sign-in

```text
LoginScreen
  → POST /api/auth/login { username, password }
  → server: normalise username, load account, verify PBKDF2 hash,
            apply per-username throttle, create signed session cookie
  → 200 { user }
  → client: primeAccountSession(), router.push("/dashboard")
```

Failure returns a generic error and does not reveal whether the username exists.

### 1.3 OAuth sign-in (Google / Microsoft)

```text
LoginScreen → GET /api/auth/google (or /microsoft)
  → server: build authorisation URL with state, redirect
  → provider consent screen
  → GET /api/auth/google/callback?code=…&state=…
  → server: exchange code, read verified email,
            check invitation/subscriber status,
            upsert cloud user, create session
  → redirect to /dashboard (or /unauthorized / ?error=…)
```

The OAuth callback is also how a user **connects storage** to an existing password account
(`/api/cloud/connect/google|microsoft`), which stores encrypted access/refresh tokens.

### 1.4 Access denied

If an OAuth email is not approved, the callback redirects to `/unauthorized`, which explains that
the address needs an invitation and links back to the contact form.

### 1.5 Session expiry and sign-out

- Sessions expire after 8 hours; the next API call returns 401 and the shell returns the user to
  `/login`.
- `POST /api/auth/logout` clears the cookie and the client cache.
- Each new browser tab starts at login by design (`sessionStorage` marker is per tab).

## 2. Workspace flow

### 2.1 Dashboard

```text
/dashboard
  → AppShell (nav, theme, profile, audit ping)
  → file manager (projects, folders, documents, preview)
```

The dashboard is the hub for project files. It opens directly to the file manager; the page does
not show a cloud-connection prompt. File operations still require a storage provider to be
connected for the account on the server.

### 2.2 Navigation

The workspace navigation exposes:

- Dashboard
- Data Register
- RBD
- FTA
- Weibull Analysis
- RAM Prediction (MIL-HDBK-217F)
- FMECA
- LCC — Preventive Maintenance
- LCC — Corrective Maintenance
- Spare Parts
- RCIL
- SCIL
- Profile
- Admin (admin role only)

`RCIL` and `SCIL` currently render `UnderDevelopmentModule` ("This module is under development").

### 2.3 Project and file management

```text
Any module → "Open" / "Save" / Files
  → GET /api/files            (list folders and documents)
  → user creates a project folder, sub-folders and typed documents
  → GET /api/files/content?path=…   (load a document)
  → PUT /api/files/content          (save a document, debounced 650 ms)
  → PATCH /api/files                (rename)
  → DELETE /api/files               (delete)
```

All file operations call `requireCloudStorage()`. Without a connected provider the API returns
**409**. The file manager surfaces the message and the dashboard offers the connect action.

The manager supports:

- folder navigation with breadcrumbs and back/forward history;
- search across the tree;
- sort by name/size/date;
- details and grid views;
- multi-select and bulk delete;
- CSV import into the Data Register;
- inline rename with conflict detection;
- previews for register tables, Weibull points, MIL-217F parts and FMECA rows.

### 2.4 Module workflow (canonical)

```text
1. Data Register
   - create/import components (tag, description, system, qty, λ, MTTR, mission,
     criticality, status)
   - save as a .dreg document in the project folder

2. Analysis module (RBD / FTA / Weibull / MIL-217F / FMECA / LCC / Spares)
   - open the module
   - the module resolves the owning project's Data Register
     (Project/Data Register/Project.data preferred, with fallbacks)
   - build the model / worksheet
   - KPIs update live from the engine
   - save as the module's document type

3. Export
   - ExportDialog → PDF / DOCX / XLSX / PPTX / CSV / image
   - report includes inputs, results and method notes
```

The project is the **first path segment** of a document path. `project-register.ts` uses that to
find the register, so a module document must live inside the project folder it belongs to.

### 2.5 Profile

```text
/profile
  → GET /api/profile
  → edit display name, choose an avatar preset or upload a photo
  → POST /api/profile
  → GET /api/profile/image (served to the shell)
  → DELETE /api/profile (remove photo)
```

Profile data is account-scoped (`profile:<accountId>`).

## 3. Administrator flows

### 3.1 Account management

```text
/admin  (role = admin)
  → GET /api/admin/users
  → POST /api/admin/users { username, password, role: "user" }
  → DELETE /api/admin/users/<id>
```

Password accounts must satisfy 12–128 characters. The server records the creating administrator.
The seeded `siva905` administrator cannot be removed by the normal delete path.

### 3.2 OAuth invitations and subscribers

```text
POST /api/admin/invitations { email, provider? }
  → create invitation record
  → send "Your RAMSport access is ready" email (SMTP)
  → user signs in with that same Google/Microsoft address

GET  /api/admin/subscribers
POST /api/admin/subscribers   (approve / update)
DELETE /api/admin/subscribers (revoke)
```

Invitations and subscribers are what gate OAuth access; there is no open self-registration.

### 3.3 Enquiries

```text
GET /api/admin/enquiries
  → list contact-form submissions
```

## 4. Public contact flow

```text
Visitor → contact form
  → POST /api/contact { name, email, message, … }
  → server validates, stores an enquiry record,
    sends notification to the configured mailbox
  → 200 acknowledgement
```

`POST /api/contact` is public by design and must therefore be validated and rate-limited at the
edge or in the handler. It does not create an account.

## 5. Health and operations flow

```text
GET /api/health
  → 200 { ok: true, storage: "postgresql" | "filesystem", time: "…" }
```

Used by Render's health check and by operators to confirm which storage backend is live.

## 6. Error and recovery flows

| Situation | User sees | Recovery |
|---|---|---|
| Wrong password | Generic sign-in error | Retry; throttle may delay |
| Session expired | Redirect to login | Sign in again |
| OAuth email not approved | `/unauthorized` page | Request an invitation / contact |
| No cloud provider connected | 409 on file actions, dashboard notice | Connect Drive/OneDrive |
| Duplicate file/folder name | 409 conflict message | Choose another name |
| Document not found | Empty editor / 404 | Reopen from file manager |
| SMTP not configured | Invitation/enquiry email not sent | Configure mail or deliver manually |

## 7. Flow invariants

1. **No workspace page is reachable without a session.** The shell resolves the session before
   rendering data.
2. **Every resource key includes the account id.** Cross-account access is not expressible through
   the API.
3. **Every admin route re-checks the role on the server**, not just in the UI.
4. **A module never invents its component list.** It resolves the project's Data Register, falling
   back to a starter register only when no register exists.
5. **A document is only as portable as its JSON.** Any workbench can reopen its own extension; other
   extensions are rejected by the kind resolver.

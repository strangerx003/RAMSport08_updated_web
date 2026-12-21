# RAMSport structure

The application is a single Next.js project. The same-origin `/api/*` contract is served by
a Node.js route handler in `src/app/api/[...path]`, backed by `src/server`.
Public enquiries have their own handler in `src/server/contact.ts`. Accounts, profiles,
save locations, module snapshots and audit events are stored in PostgreSQL (or the filesystem
fallback); project documents are stored in the subscriber's Google Drive or Microsoft
OneDrive through the cloud adapters in `src/server/cloud-*.ts`.

```text
.
|-- src/
|   |-- app/                    Next.js routes and the /api/[...path] handler
|   |-- components/             React UI grouped by feature
|   |   |-- auth/               Sign-in screen
|   |   |-- brand/              Brand logo
|   |   |-- documents/          Save dialog
|   |   |-- files/              File manager, tree and previews
|   |   |-- fta/                Fault tree editor
|   |   |-- fmeca/              FMEA / FMECA worksheet
|   |   |-- layout/             Application shell
|   |   |-- lcc/                Life-cycle cost workbenches
|   |   |-- mil217f/            MIL-HDBK-217F prediction workbench
|   |   |-- profile/            Avatar
|   |   |-- rbd/                Reliability block diagram editor
|   |   |-- reporting/          Export helpers
|   |   |-- spares/             Spare-parts workbench
|   |   |-- ui/                 Shared primitives and dialogs
|   |   `-- weibull/            Weibull analysis workbench
|   |-- data/                   Stored models and module document shapes
|   |-- engine/                 Pure calculation and geometry, no React
|   |-- lib/                    Base path, icons, document URL context, formatting
|   |-- server/
|   |   |-- api.ts              API routing, ownership, workspace and admin endpoints
|   |   |-- cloud-auth.ts     Cloud identity, subscribers, invitations and encrypted tokens
|   |   |-- cloud-files.ts    Google Drive / OneDrive file operations
|   |   |-- cloud-provider.ts OAuth provider metadata and token exchange
|   |   |-- contact.ts        Public enquiry validation and email delivery
|   |   |-- crypto.ts         PBKDF2-SHA-256 password hashing
|   |   |-- mail.ts           Gmail API / Resend / SMTP mail delivery
|   |   |-- rate-limit.ts     Per-account, per-username and per-IP limiters
|   |   |-- redis-cache.ts    Optional Redis read-through cache
|   |   |-- session.ts        Signed HttpOnly session cookies and origin checks
|   |   |-- store.ts          PostgreSQL / filesystem record store
|   |   |-- supabase.ts       Optional Supabase access-control helper
|   |   `-- users.ts          Account directory and seeding
|   |-- services/
|   |   |-- auth/               Session and user-directory clients
|   |   `-- documents/          Document load/save and Data Register bridge
|   `-- styles/                 All CSS
|-- public/
|   |-- website/               Landing page, site assets, manifest and capability PDF
|   |-- brand/                 Workspace brand asset
|   `-- avatars/               Workspace avatar presets
|-- scripts/                    Regression checks, deployment helper and layout utilities
|-- supabase/                   Supabase migration SQL for access requests
|-- monitoring/                 Prometheus / Grafana Docker Compose and scrape config
|-- docs/
|   |-- operations/             Maintained operations, security and product notes
|   |-- specifications/         Historical requirements and design records
|   |-- status/                 Historical snapshots; not current release evidence
|   |-- OPEN_POINTS.md          Deferred work and open decisions
|   `-- DEPLOYMENT_READINESS.md Current build, gate and deployment status
|-- compliance/                 Standards compliance matrix and evidence
|-- decepticon.md               Latest local security audit (16 December 2026)
|-- UPDATES.md                  Running update log
|-- next.config.ts              Security headers and build configuration
|-- vercel.json                 Vercel deployment settings
|-- render.yaml                 Render blueprint
|-- Dockerfile                  Hugging Face Spaces / container build
`-- package.json
```

## Where new code belongs

- A new route: `src/app/<route>/page.tsx`.
- A new endpoint: place feature logic in `src/server/<feature>.ts` and wire the route in `src/server/api.ts`.
- A new stored record: choose a `resource` name and key it with `rowKey(resource, accountId)`.
- A new shared control: `src/components/ui`.
- A new calculation: `src/engine`, with no React imports.
- A new stylesheet rule: `src/styles`, using the existing tokens in `design-system.css`.

## Data model

Server records keyed by a namespaced string:

| Key | Value |
|---|---|
| `users` | Account directory, including password salts and hashes |
| `files:<accountId>` | Map of path ? directory or file record |
| `profile:<accountId>` | Display name, avatar preset and optional photo data URL |
| `save-locations:<accountId>` | Last document per module |
| `audit:<accountId>` | Bounded audit trail (last 200 events) |
| `workspace:<accountId>:<key>` | Module scratchpad (register snapshot, diagram, analysis document) |
| `cloud-connection:<accountId>` | Encrypted Drive/OneDrive connection and folder root |
| `cloud-invitations`, `cloud-subscribers`, `contact-enquiries` | Global invitation, subscriber and enquiry records |

PostgreSQL stores versioned JSON records in `ramsport_records` by key (Redis optionally caches
reads). The filesystem fallback stores one JSON file per key under `RAMSPORT_DATA_DIR/records/`.
Project documents are stored in the connected cloud drive. See
[BACKEND_SCHEMA.md](BACKEND_SCHEMA.md).

/**
 * Server-side record store for RAMSport.
 *
 * Every account, project file, profile, remembered save location, audit entry
 * and module scratchpad is persisted on the server. The browser never owns the
 * data: it only holds an HttpOnly session cookie.
 *
 * Two drivers are supported behind one interface:
 *
 * - `postgresql` when `DATABASE_URL` is set. This is the production driver: it
 *   survives redeploys and works across multiple serverless instances.
 * - `file` otherwise. A local, atomic JSON store under `RAMSPORT_DATA_DIR`.
 *   This keeps `next dev` and single-server installs working without PostgreSQL,
 *   but it is *not* durable on an ephemeral serverless filesystem. Set
 *   `DATABASE_URL` before deploying to Vercel or any host without a persistent
 *   disk.
 *
 * Records are whole JSON documents keyed by a namespaced string. Updates use
 * optimistic concurrency (PostgreSQL) or a per-key queue plus atomic rename
 * (filesystem) so two simultaneous saves cannot silently overwrite each other.
 */

import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { dropCachedRecord, fillCachedRecord, readCachedRecord, redisCacheStatus, redisConfigured, storeCachedRecord } from "./redis-cache";

export class StorageWriteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageWriteError";
  }
}

type RecordDocument = { value: unknown; version: number; updatedAt: Date };

// Some hosted environments expose stale/incompatible pooler variables. An
// explicit file-store switch lets the deployment remain usable while those
// credentials are repaired, without committing or exposing a replacement DSN.
const POSTGRES_URL = process.env.RAMSPORT_DISABLE_POSTGRES === "true"
  ? ""
  : process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || process.env.POSTGRES_URL_NON_POOLING?.trim() || "";
const DATA_DIR = process.env.RAMSPORT_DATA_DIR?.trim()
  || (process.env.VERCEL ? path.join(tmpdir(), "ramsport-data") : path.join(process.cwd(), ".ramsport-data"));

let warnedAboutEphemeralStorage = false;

function warnIfNotDurable() {
  if (POSTGRES_URL || warnedAboutEphemeralStorage) return;
  if (process.env.NODE_ENV !== "production") return;
  warnedAboutEphemeralStorage = true;
  console.warn(
    "[RAMSport] DATABASE_URL is not set. Falling back to local filesystem storage at "
    + `${DATA_DIR}. On serverless hosts this disk is ephemeral and data will be lost on redeploy.`,
  );
}

/* -------------------------------------------------------------------------- */
/* PostgreSQL driver                                                           */
/* -------------------------------------------------------------------------- */

type PostgresResult = { rows: Array<{ value: unknown; version: number; revision?: string }>; rowCount: number | null };
type PostgresClient = { query(query: string, values?: unknown[]): Promise<PostgresResult> };
let postgresPromise: Promise<PostgresClient> | null = null;

async function postgres(): Promise<PostgresClient> {
  if (!postgresPromise) {
    postgresPromise = (async () => {
      const { default: { Pool } } = await import("pg");
      // Each Vercel instance has its own pool; keep one client per instance when
      // using a serverless PostgreSQL pooler such as Supabase Supavisor.
      const connectionUrl = new URL(POSTGRES_URL);
      // Supabase's Vercel integration supplies sslmode=require. Current pg
      // interprets that as verify-full, which fails against the pooler's
      // project-specific CA. libpq compatibility retains encrypted TLS while
      // the project CA is not installed in the function environment.
      if (connectionUrl.hostname.endsWith(".pooler.supabase.com") && connectionUrl.searchParams.get("sslmode") === "require") {
        connectionUrl.searchParams.set("uselibpqcompat", "true");
      }
      const pool = new Pool({ connectionString: connectionUrl.toString(), max: 1, connectionTimeoutMillis: 8_000 });
      // Fresh server instances can race while creating PostgreSQL's internal
      // catalog entries. A duplicate-object result still means the table now
      // exists, so continue with the shared schema rather than failing startup.
      try {
        await pool.query(`CREATE TABLE IF NOT EXISTS ramsport_records (
          key TEXT PRIMARY KEY, value JSON NOT NULL, version INTEGER NOT NULL DEFAULT 1,
          revision TEXT NOT NULL DEFAULT '', updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== "23505" && code !== "42710" && code !== "42P07") throw error;
      }
      // Upgrade stores made before revisions were introduced. PostgreSQL can
      // report a duplicate-column race despite IF NOT EXISTS during a cold
      // multi-instance deployment; in that case the desired column exists.
      try {
        await pool.query("ALTER TABLE ramsport_records ADD COLUMN IF NOT EXISTS revision TEXT NOT NULL DEFAULT ''");
      } catch (error) {
        if ((error as { code?: string }).code !== "42701") throw error;
      }
      pool.on("error", error => {
        // Avoid an unhandled idle-client EventEmitter error and reconnect on a
        // later request after PostgreSQL is restarted or briefly unavailable.
        const code = (error as { code?: string }).code ?? "unknown";
        console.error(`[RAMSport] PostgreSQL pool error (${code}); reconnecting on the next request.`);
        postgresPromise = null;
        void pool.end().catch(() => undefined);
      });
      return pool as unknown as PostgresClient;
    })().catch(error => { postgresPromise = null; throw error; });
  }
  return postgresPromise;
}

/* -------------------------------------------------------------------------- */
/* Filesystem driver                                                           */
/* -------------------------------------------------------------------------- */

const queues = new Map<string, Promise<unknown>>();

function withFileLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.then(task, task);
  const guard = next.then(() => undefined, () => undefined);
  queues.set(key, guard);
  // Drop the queue entry once it is the settled tail, so long-running servers
  // do not accumulate one promise per record key they have ever touched.
  void guard.then(() => {
    if (queues.get(key) === guard) queues.delete(key);
  });
  return next;
}

function recordPath(key: string) {
  const digest = createHash("sha256").update(key).digest("hex");
  return path.join(DATA_DIR, "records", `${digest}.json`);
}

async function readFileDocument(key: string): Promise<RecordDocument | null> {
  try {
    const raw = await readFile(recordPath(key), "utf8");
    const parsed = JSON.parse(raw) as Partial<RecordDocument> & { key?: string };
    if (parsed.key !== key || !("value" in parsed)) return null;
    return {
      value: parsed.value,
      version: typeof parsed.version === "number" ? parsed.version : 1,
      updatedAt: parsed.updatedAt ? new Date(parsed.updatedAt) : new Date(0),
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeFileDocument(key: string, value: unknown, version: number) {
  const target = recordPath(key);
  const directory = path.dirname(target);
  await mkdir(directory, { recursive: true });
  const temporary = `${target}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify({ key, value, version, updatedAt: new Date().toISOString() }), {
      encoding: "utf8",
      mode: 0o600,
    });
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw new StorageWriteError(
      `The server could not persist workspace data. ${(error as Error).message}`,
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Public interface                                                            */
/* -------------------------------------------------------------------------- */

export function usingPostgres(): boolean {
  return Boolean(POSTGRES_URL);
}

export function usingRedis(): boolean {
  return redisConfigured();
}

export { redisCacheStatus };

export function storageDescription(): string {
  const driver = POSTGRES_URL ? "PostgreSQL" : `server filesystem (${DATA_DIR})`;
  return redisConfigured() ? `${driver} + Redis cache` : driver;
}

export async function readRecord<T>(key: string): Promise<T | null> {
  warnIfNotDurable();
  const cached = await readCachedRecord(key);
  if (cached.hit) return cached.value as T | null;

  let value: T | null;
  if (POSTGRES_URL) {
    const result = await (await postgres()).query("SELECT value, version FROM ramsport_records WHERE key = $1", [key]);
    value = result.rows[0] ? (result.rows[0].value as T) : null;
  } else {
    const document = await readFileDocument(key);
    value = document ? (document.value as T) : null;
  }
  await fillCachedRecord(key, value);
  return value;
}

export async function writeRecord(key: string, value: unknown): Promise<void> {
  warnIfNotDurable();
  if (POSTGRES_URL) {
    await (await postgres()).query("INSERT INTO ramsport_records (key, value, version, revision, updated_at) VALUES ($1, $2::json, 1, $3, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, version = ramsport_records.version + 1, revision = EXCLUDED.revision, updated_at = NOW()", [key, JSON.stringify(value), randomBytes(18).toString("base64url")]);
    await storeCachedRecord(key, value);
    return;
  }
  await withFileLock(key, async () => {
    const current = await readFileDocument(key);
    await writeFileDocument(key, value, (current?.version ?? 0) + 1);
    await storeCachedRecord(key, value);
  });
}

/**
 * Atomically reads a record, lets `mutate` change it, and writes the result.
 * The mutator may run more than once under contention, so it must be a pure
 * function of the value it receives.
 */
export async function mutateRecord<T>(
  key: string,
  mutate: (current: unknown) => T | Promise<T>,
): Promise<T> {
  warnIfNotDurable();

  if (POSTGRES_URL) {
    const database = await postgres();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const current = await database.query("SELECT value, version, revision FROM ramsport_records WHERE key = $1", [key]);
      const document = current.rows[0];
      const next = await mutate(document ? document.value : null);
      if (document) {
        const result = await database.query("UPDATE ramsport_records SET value = $1::json, version = version + 1, revision = $2, updated_at = NOW() WHERE key = $3 AND revision = $4", [JSON.stringify(next), randomBytes(18).toString("base64url"), key, document.revision ?? ""]);
        if (result.rowCount) { await storeCachedRecord(key, next); return next; }
      } else {
        const result = await database.query("INSERT INTO ramsport_records (key, value, version, revision, updated_at) VALUES ($1, $2::json, 1, $3, NOW()) ON CONFLICT (key) DO NOTHING", [key, JSON.stringify(next), randomBytes(18).toString("base64url")]);
        if (result.rowCount) { await storeCachedRecord(key, next); return next; }
      }
    }
    throw new StorageWriteError("The workspace is busy. Please try that change again.");
  }

  return withFileLock(key, async () => {
    const document = await readFileDocument(key);
    const next = await mutate(document ? document.value : null);
    await writeFileDocument(key, next, (document?.version ?? 0) + 1);
    await storeCachedRecord(key, next);
    return next;
  });
}

export async function removeRecord(key: string): Promise<void> {
  warnIfNotDurable();
  if (POSTGRES_URL) {
    await (await postgres()).query("DELETE FROM ramsport_records WHERE key = $1", [key]);
    await dropCachedRecord(key);
    return;
  }
  await withFileLock(key, async () => {
    await unlink(recordPath(key)).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    });
    await dropCachedRecord(key);
  });
}

/* -------------------------------------------------------------------------- */
/* Session signing secret                                                      */
/* -------------------------------------------------------------------------- */

const SECRET_KEY = "system:session-secret";
let secretPromise: Promise<string> | null = null;

/**
 * A stable signing secret for session cookies. `RAMSPORT_SESSION_SECRET` wins;
 * otherwise a random secret is generated once and stored server-side so that
 * sessions survive a restart.
 */
export function getSessionSecret(): Promise<string> {
  const fromEnvironment = process.env.RAMSPORT_SESSION_SECRET?.trim();
  if (fromEnvironment && fromEnvironment.length >= 32) return Promise.resolve(fromEnvironment);
  if (!secretPromise) {
    secretPromise = mutateRecord<string>(SECRET_KEY, current => {
      if (typeof current === "string" && current.length >= 32) return current;
      return randomBytes(48).toString("base64url");
    }).catch(error => {
      secretPromise = null;
      throw error;
    });
  }
  return secretPromise;
}

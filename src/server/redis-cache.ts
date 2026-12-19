/**
 * Optional Redis cache for the server record store.
 *
 * RAMSport re-reads account, file-tree, profile and workspace records on many
 * API requests. Caching those records in Redis keeps module switches quick and
 * avoids repeated PostgreSQL/filesystem round trips. Every write invalidates
 * or overwrites its key, so cached data stays consistent with the store.
 *
 * Redis is strictly an optimisation: when `REDIS_URL` is unset, or when the
 * server cannot be reached, the store falls back to its direct driver without
 * failing requests.
 */

import { createHash } from "node:crypto";

type RedisLike = {
  isOpen?: boolean;
  isReady?: boolean;
  connect(): Promise<unknown>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: unknown): Promise<unknown>;
  del(keys: string | string[]): Promise<unknown>;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  disconnect?(): Promise<void>;
};

type CacheState = {
  client: RedisLike | null;
  connecting: Promise<RedisLike | null> | null;
  downUntil: number;
  warned: boolean;
};

const REDIS_URL = (
  process.env.REDIS_URL
  ?? process.env.REDIS_CACHE_URL
  ?? ""
).trim();
const KEY_PREFIX = (process.env.RAMSPORT_REDIS_PREFIX?.trim() || "ramsport").replace(/:+$/, "");
const CACHE_TTL_SECONDS = (() => {
  const parsed = Number(process.env.RAMSPORT_CACHE_TTL_SECONDS);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(86_400, Math.max(5, Math.round(parsed))) : 300;
})();
const RETRY_DELAY_MS = 30_000;

const globalStore = globalThis as typeof globalThis & { __ramsportRedisCache?: CacheState };
const state: CacheState = globalStore.__ramsportRedisCache ?? (
  globalStore.__ramsportRedisCache = { client: null, connecting: null, downUntil: 0, warned: false }
);

function recordCacheKey(key: string) {
  // Hash the record key so account ids, document names and workspace keys do
  // not appear in Redis key listings.
  const digest = createHash("sha256").update(key).digest("hex");
  return `${KEY_PREFIX}:record:${digest}`;
}

async function connectClient(): Promise<RedisLike | null> {
  if (!REDIS_URL) return null;
  const current = state.client;
  if (current) {
    if (current.isReady) return current;
    // An open client with a reconnect strategy recovers on its own; do not
    // block requests or start a second connection while it is reconnecting.
    if (current.isOpen) return null;
    state.client = null;
  }
  if (state.connecting) return state.connecting;
  if (Date.now() < state.downUntil) return null;

  state.connecting = (async () => {
    let client: RedisLike | null = null;
    try {
      const { createClient } = await import("redis");
      client = createClient({
        url: REDIS_URL,
        socket: {
          connectTimeout: 1_500,
          reconnectStrategy: (retries: number) => Math.min(500 * (retries + 1), 5_000),
        },
      }) as unknown as RedisLike;
      // The client emits an error event for every failed reconnect attempt.
      // Logging is handled once below so an offline Redis cannot flood logs.
      client.on("error", () => undefined);
      await Promise.race([
        client.connect(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Redis connection timed out")), 2_000)),
      ]);
      state.client = client;
      state.downUntil = 0;
      return client;
    } catch (error) {
      await client?.disconnect?.().catch(() => undefined);
      state.client = null;
      state.downUntil = Date.now() + RETRY_DELAY_MS;
      if (!state.warned) {
        state.warned = true;
        console.warn(
          `[RAMSport] Redis cache unavailable (${error instanceof Error ? error.message : "connection failed"}); using the direct store until it recovers.`,
        );
      }
      return null;
    } finally {
      state.connecting = null;
    }
  })();

  return state.connecting;
}

export function redisConfigured(): boolean {
  return Boolean(REDIS_URL);
}

export function cacheTtlSeconds(): number {
  return CACHE_TTL_SECONDS;
}

/** Reports the cache backend for health/monitoring without blocking requests. */
export async function redisCacheStatus(): Promise<"redis" | "unavailable" | "disabled"> {
  if (!REDIS_URL) return "disabled";
  return (await connectClient()) ? "redis" : "unavailable";
}

/** Reads a cached record. `hit` distinguishes a cached `null` from a miss. */
export async function readCachedRecord(key: string): Promise<{ hit: boolean; value: unknown }> {
  const client = await connectClient();
  if (!client) return { hit: false, value: null };
  try {
    const raw = await client.get(recordCacheKey(key));
    if (raw === null) return { hit: false, value: null };
    return { hit: true, value: JSON.parse(raw) as unknown };
  } catch {
    return { hit: false, value: null };
  }
}

/** Fills the cache after a read. NX avoids overwriting a concurrent fresh write. */
export async function fillCachedRecord(key: string, value: unknown): Promise<void> {
  const client = await connectClient();
  if (!client) return;
  try {
    await client.set(recordCacheKey(key), JSON.stringify(value), {
      expiration: { type: "EX", value: CACHE_TTL_SECONDS },
      condition: "NX",
    });
  } catch {
    /* cache fill is best-effort */
  }
}

/** Updates the cache after an authoritative write. */
export async function storeCachedRecord(key: string, value: unknown): Promise<void> {
  const client = await connectClient();
  if (!client) return;
  try {
    await client.set(recordCacheKey(key), JSON.stringify(value), {
      expiration: { type: "EX", value: CACHE_TTL_SECONDS },
    });
  } catch {
    /* cache update is best-effort */
  }
}

/** Drops a cached record after a delete. */
export async function dropCachedRecord(key: string): Promise<void> {
  const client = await connectClient();
  if (!client) return;
  try {
    await client.del(recordCacheKey(key));
  } catch {
    /* cache invalidation is best-effort */
  }
}

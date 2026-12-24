/**
 * In-process, bounded rate limiter for RAMSport API endpoints.
 *
 * Each policy owns its counter map so public traffic cannot fill or evict the
 * buckets used by authenticated, calculation or administrator operations.
 * Expired counters are pruned when a map reaches capacity. If live counters
 * still fill the map, new keys fail closed with HTTP 429 instead of evicting an
 * active bucket, because eviction would let an attacker reset a target's
 * throttle by flooding unrelated keys.
 */

export type RateLimitPolicyName =
  | "api-ip"
  | "api-account"
  | "login-ip"
  | "contact-ip"
  | "oauth-ip"
  | "probe-ip"
  | "calculation-account"
  | "admin-account";

type RateLimitPolicy = {
  limit: number;
  windowMs: number;
  maxKeys: number;
};

type Bucket = { count: number; resetAt: number };

const POLICIES: Record<RateLimitPolicyName, RateLimitPolicy> = {
  // Outer guard for every API request. Applied before body parsing or auth.
  "api-ip": { limit: 1_200, windowMs: 60_000, maxKeys: 20_000 },
  // Authenticated request budget per account across all ordinary endpoints.
  "api-account": { limit: 600, windowMs: 60_000, maxKeys: 20_000 },
  // Sign-in IP budget complements the per-username login failure throttle.
  // Every attempt counts, including successful sign-ins.
  "login-ip": { limit: 20, windowMs: 15 * 60_000, maxKeys: 10_000 },
  // Contact submissions are expensive (DNS + email); keep a tight IP budget.
  "contact-ip": { limit: 10, windowMs: 15 * 60_000, maxKeys: 10_000 },
  "oauth-ip": { limit: 60, windowMs: 15 * 60_000, maxKeys: 10_000 },
  "probe-ip": { limit: 300, windowMs: 60_000, maxKeys: 5_000 },
  // Engineering calculations can process large arrays and run on every edit.
  "calculation-account": { limit: 240, windowMs: 60_000, maxKeys: 5_000 },
  "admin-account": { limit: 120, windowMs: 60_000, maxKeys: 5_000 },
};

const buckets = new Map<RateLimitPolicyName, Map<string, Bucket>>(
  (Object.keys(POLICIES) as RateLimitPolicyName[]).map((name) => [name, new Map<string, Bucket>()]),
);

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Unix timestamp in seconds at which the current window resets. */
  reset: number;
  /** Seconds the caller should wait before retrying when blocked. */
  retryAfter: number;
};

function pruneExpired(map: Map<string, Bucket>, now: number) {
  for (const [key, bucket] of map) {
    if (now >= bucket.resetAt) map.delete(key);
  }
}

export function consumeRateLimit(policyName: RateLimitPolicyName, key: string, now = Date.now()): RateLimitResult {
  const policy = POLICIES[policyName];
  const map = buckets.get(policyName)!;
  let bucket = map.get(key);

  if (bucket && now >= bucket.resetAt) {
    map.delete(key);
    bucket = undefined;
  }

  if (!bucket) {
    if (map.size >= policy.maxKeys) {
      pruneExpired(map, now);
      if (map.size >= policy.maxKeys) {
        // Every tracked key still has live history. Fail closed rather than
        // dropping a live entry and resetting someone else's throttle.
        return {
          allowed: false,
          limit: policy.limit,
          remaining: 0,
          reset: Math.ceil((now + policy.windowMs) / 1000),
          retryAfter: Math.max(1, Math.ceil(policy.windowMs / 1000)),
        };
      }
    }
    bucket = { count: 0, resetAt: now + policy.windowMs };
    map.set(key, bucket);
  }

  bucket.count += 1;
  const allowed = bucket.count <= policy.limit;
  return {
    allowed,
    limit: policy.limit,
    remaining: Math.max(0, policy.limit - bucket.count),
    reset: Math.ceil(bucket.resetAt / 1000),
    retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "ratelimit-limit": String(result.limit),
    "ratelimit-remaining": String(result.remaining),
    "ratelimit-reset": String(result.reset),
    ...(result.allowed ? {} : { "retry-after": String(result.retryAfter) }),
  };
}

/**
 * Resolve a client address only when the deployment explicitly trusts its
 * proxy to sanitize forwarding headers. Otherwise return undefined so a
 * direct deployment cannot bypass throttles by supplying fake headers.
 */
export function clientIp(request: Request): string | undefined {
  if (process.env.RAMSPORT_TRUST_PROXY?.trim().toLowerCase() !== "true") return undefined;
  const chain = (request.headers.get("x-forwarded-for") ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  const forwarded = chain.at(-1);
  if (forwarded) return forwarded.slice(0, 128);
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 128) : undefined;
}

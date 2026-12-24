import { apiFetch } from "@/lib/api-client";
import { clientStore } from "@/lib/client-store";

type CacheEntry = { value: unknown; at: number };
type CalculationStore = {
  results: Map<string, CacheEntry>;
  requests: Map<string, Promise<unknown>>;
};

const store = clientStore<CalculationStore>("calculations", () => ({
  results: new Map(),
  requests: new Map(),
}));

const CACHE_TTL_MS = 60_000;
const MAX_ENTRIES = 32;

export function clearCalculationCache() {
  store.results.clear();
  store.requests.clear();
}

if (typeof window !== "undefined") {
  window.addEventListener("ramsport-session-cleared", clearCalculationCache);
}

function cacheKey(path: string, body: unknown) {
  return `${path}\n${JSON.stringify(body)}`;
}

/**
 * Shared POST helper for the module calculation endpoints.
 *
 * Calculations are pure functions of their request body, but each workbench
 * used to POST again on every mount (often twice in development while React
 * probes effects). Results are consequently memoised for a short window and
 * identical in-flight requests are shared. Any edit changes the serialized
 * body, so stale results are never reused for edited data. State lives on the
 * browser window (via clientStore) so route bundles share it across switches.
 */
export async function postCalculation<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw new DOMException("The calculation was cancelled.", "AbortError");
  const key = cacheKey(path, body);
  const cached = store.results.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value as T;

  let pending = store.requests.get(key) as Promise<T> | undefined;
  if (!pending) {
    let request: Promise<T>;
    request = apiFetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(body),
    }).then(async response => {
      const payload = await response.json().catch(() => null) as (T & { error?: string }) | null;
      if (!response.ok) throw new Error(payload?.error || "Calculation failed.");
      store.results.delete(key);
      store.results.set(key, { value: payload, at: Date.now() });
      if (store.results.size > MAX_ENTRIES) {
        const oldest = store.results.keys().next().value;
        if (typeof oldest === "string") store.results.delete(oldest);
      }
      return payload as T;
    }).finally(() => {
      if (store.requests.get(key) === request) store.requests.delete(key);
    });
    store.requests.set(key, request);
    pending = request;
  }

  if (!signal) return await pending;
  return await new Promise<T>((resolve, reject) => {
    const abort = () => reject(new DOMException("The calculation was cancelled.", "AbortError"));
    signal.addEventListener("abort", abort, { once: true });
    pending!.then(
      value => { signal.removeEventListener("abort", abort); resolve(value); },
      error => { signal.removeEventListener("abort", abort); reject(error); },
    );
  });
}

/**
 * Browser-lifetime storage for small client caches.
 *
 * Next's webpack dev server and route-level code splitting can evaluate a
 * shared module once per route bundle. A plain module-level `let` or `Map`
 * therefore resets whenever the engineer switches modules, which defeated the
 * workspace, document, session and shell caches (every switch fetched the same
 * records again). Keeping the state on the browser window makes every route
 * bundle share one cache for the life of the tab.
 *
 * On the server the factory result is returned directly, so no per-account
 * state is ever shared across requests.
 */
type ClientCarrier = { __ramsportClientState?: Map<string, unknown> };

export function clientStore<T>(key: string, create: () => T): T {
  if (typeof window === "undefined") return create();
  const carrier = window as unknown as ClientCarrier;
  const stores = carrier.__ramsportClientState ?? (carrier.__ramsportClientState = new Map<string, unknown>());
  if (!stores.has(key)) stores.set(key, create());
  return stores.get(key) as T;
}

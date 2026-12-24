import { apiFetch } from "@/lib/api-client";
import { clientStore } from "@/lib/client-store";

export type SaveLocations = {
  rbd: string | null;
  fta: string | null;
  weibull: string | null;
  mil217f: string | null;
  fmeca: string | null;
  lccpm: string | null;
  lcccm: string | null;
  spares: string | null;
};

export type SaveLocationKind = keyof SaveLocations | "data";

type SaveLocationStore = {
  cached: { value: Partial<SaveLocations>; at: number } | null;
  pending: Promise<Partial<SaveLocations>> | null;
};

const store = clientStore<SaveLocationStore>("save-locations", () => ({ cached: null, pending: null }));
const CACHE_TTL_MS = 30_000;

export function clearSaveLocationsCache() {
  store.cached = null;
  store.pending = null;
}

if (typeof window !== "undefined") {
  window.addEventListener("ramsport-session-cleared", clearSaveLocationsCache);
}

/**
 * Reads the per-account remembered save targets.
 *
 * Every workbench asks for this record while resuming, so without a shared
 * client cache each module switch added another round trip. A short TTL keeps
 * rename/delete housekeeping on the server visible without fetching on every
 * navigation. The cache lives on the browser window (via clientStore) so every
 * route bundle shares it.
 */
export async function readSaveLocations(force = false): Promise<Partial<SaveLocations>> {
  if (!force && store.cached && Date.now() - store.cached.at < CACHE_TTL_MS) return store.cached.value;
  if (!force && store.pending) return store.pending;
  const request = apiFetch("/api/save-locations", { cache: "no-store" })
    .then(async response => {
      if (!response.ok) return store.cached?.value ?? {};
      const payload = await response.json() as { locations?: Partial<SaveLocations> };
      const value = payload && payload.locations && typeof payload.locations === "object" ? payload.locations : {};
      store.cached = { value, at: Date.now() };
      return value;
    })
    .catch(() => store.cached?.value ?? {});
  store.pending = request;
  try {
    return await request;
  } finally {
    if (store.pending === request) store.pending = null;
  }
}

export async function setSaveLocation(kind: SaveLocationKind, path: string): Promise<void> {
  const current = store.cached?.value ?? {};
  store.cached = { value: { ...current, [kind]: path }, at: Date.now() };
  await apiFetch("/api/save-locations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, path }),
  }).catch(() => undefined);
}

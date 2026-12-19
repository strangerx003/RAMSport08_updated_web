import { clientStore } from "@/lib/client-store";

type PendingSave = { data: unknown; timer: ReturnType<typeof setTimeout> };
type CachedDocument = { value: unknown; at: number };

const documentStore = clientStore("documents", () => ({
  pending: new Map<string, PendingSave>(),
  cache: new Map<string, CachedDocument>(),
  requests: new Map<string, Promise<unknown | null>>(),
}));
const pending = documentStore.pending;
const SAVE_DELAY_MS = 650;

// Short-lived read cache shared by every workbench. When two components open
// the same document at once (for example a module and the component library),
// they share one request; saving updates the cache immediately. The state is
// stored on the window so every route bundle sees the same entries.
const documentCache = documentStore.cache;
const documentRequests = documentStore.requests;
const DOCUMENT_CACHE_TTL_MS = 30_000;

function clearDocumentCache() {
  documentCache.clear();
  documentRequests.clear();
}

if (typeof window !== "undefined") {
  window.addEventListener("ramsport-session-cleared", clearDocumentCache);
}

function endpoint(documentPath: string) {
  return `/api/files/content?${new URLSearchParams({ path: documentPath }).toString()}`;
}

export async function loadDocument(documentPath: string): Promise<unknown | null> {
  const cached = documentCache.get(documentPath);
  if (cached && Date.now() - cached.at < DOCUMENT_CACHE_TTL_MS) return cached.value;
  const existing = documentRequests.get(documentPath);
  if (existing) return existing;
  const request = (async () => {
    try {
      const response = await fetch(endpoint(documentPath), { cache: "no-store" });
      if (!response.ok) return null;
      const payload = await response.json() as { data?: unknown };
      const value = payload.data ?? null;
      documentCache.set(documentPath, { value, at: Date.now() });
      return value;
    } catch {
      return null;
    } finally {
      documentRequests.delete(documentPath);
    }
  })();
  documentRequests.set(documentPath, request);
  return request;
}

export async function saveDocument(documentPath: string, data: unknown, keepalive = false) {
  try {
    const response = await fetch("/api/files/content", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: documentPath, data }),
      keepalive,
    });
    if (!response.ok) {
      console.warn(`Document save failed for ${documentPath}: ${response.status}`);
      return false;
    }
    documentCache.set(documentPath, { value: data, at: Date.now() });
    return true;
  } catch {
    // The edit stays in memory; the next change retries the server file write.
    return false;
  }
}

function sameDocumentState(first: unknown, second: unknown) {
  try {
    return JSON.stringify(first) === JSON.stringify(second);
  } catch {
    return false;
  }
}

/** Debounced write-through so rapid diagram edits produce one file write. */
export function queueDocumentSave(documentPath: string, data: unknown) {
  const cached = documentCache.get(documentPath);
  if (cached && Date.now() - cached.at < DOCUMENT_CACHE_TTL_MS && sameDocumentState(cached.value, data)) {
    // Hydration can re-run the editor's autosave effect with the unchanged
    // server copy. If an earlier edit is still queued for different data,
    // return to the cached state by cancelling that pending write.
    const previous = pending.get(documentPath);
    if (previous) {
      if (sameDocumentState(previous.data, data)) return;
      clearTimeout(previous.timer);
      pending.delete(documentPath);
    }
    return;
  }
  // Keep the cache aligned with the editor even before the debounce fires so
  // navigating away and back never restores the older server copy.
  documentCache.set(documentPath, { value: data, at: Date.now() });
  const previous = pending.get(documentPath);
  if (previous) clearTimeout(previous.timer);
  const timer = setTimeout(() => {
    pending.delete(documentPath);
    void saveDocument(documentPath, data);
  }, SAVE_DELAY_MS);
  pending.set(documentPath, { data, timer });
}

export function flushDocumentSaves() {
  for (const [documentPath, entry] of pending) {
    clearTimeout(entry.timer);
    void saveDocument(documentPath, entry.data, true);
  }
  pending.clear();
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushDocumentSaves);
}

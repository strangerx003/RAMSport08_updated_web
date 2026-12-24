import { apiFetch } from "@/lib/api-client";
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
const documentCache = documentStore.cache;
const documentRequests = documentStore.requests;
const DOCUMENT_CACHE_TTL_MS = 30_000;

function clearDocumentCache() { documentCache.clear(); documentRequests.clear(); }
if (typeof window !== "undefined") window.addEventListener("ramsport-session-cleared", clearDocumentCache);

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
      const response = await apiFetch(endpoint(documentPath), { cache: "no-store" });
      if (!response.ok) return null;
      const payload = await response.json() as { data?: unknown };
      const value = payload.data ?? null;
      documentCache.set(documentPath, { value, at: Date.now() });
      return value;
    } catch { return null; }
    finally { documentRequests.delete(documentPath); }
  })();
  documentRequests.set(documentPath, request);
  return request;
}

export async function saveDocument(documentPath: string, data: unknown, keepalive = false) {
  // Keep the edited document visible immediately. The debounced queue already
  // uses this path for normal edits; this also covers an explicit Save click.
  documentCache.set(documentPath, { value: data, at: Date.now() });
  try {
    const response = await apiFetch("/api/files/content", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: documentPath, data }), keepalive });
    if (!response.ok) { console.warn(`Document save failed for ${documentPath}: ${response.status}`); return false; }
    documentCache.set(documentPath, { value: data, at: Date.now() });
    return true;
  } catch { return false; }
}

function sameDocumentState(first: unknown, second: unknown) {
  try { return JSON.stringify(first) === JSON.stringify(second); } catch { return false; }
}

export function queueDocumentSave(documentPath: string, data: unknown) {
  const cached = documentCache.get(documentPath);
  if (cached && Date.now() - cached.at < DOCUMENT_CACHE_TTL_MS && sameDocumentState(cached.value, data)) {
    const previous = pending.get(documentPath);
    if (previous) { if (sameDocumentState(previous.data, data)) return; clearTimeout(previous.timer); pending.delete(documentPath); }
    return;
  }
  documentCache.set(documentPath, { value: data, at: Date.now() });
  const previous = pending.get(documentPath);
  if (previous) clearTimeout(previous.timer);
  const timer = setTimeout(() => { pending.delete(documentPath); void saveDocument(documentPath, data); }, SAVE_DELAY_MS);
  pending.set(documentPath, { data, timer });
}

export function flushDocumentSaves() {
  for (const [documentPath, entry] of pending) { clearTimeout(entry.timer); void saveDocument(documentPath, entry.data, true); }
  pending.clear();
}
if (typeof window !== "undefined") window.addEventListener("pagehide", flushDocumentSaves);

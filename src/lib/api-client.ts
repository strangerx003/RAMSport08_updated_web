/**
 * Browser fetch helper that attaches the session-bound CSRF token to every
 * state-changing `/api/*` request. GET/HEAD/OPTIONS pass straight through.
 *
 * The token lives in the readable `ramsport_csrf` cookie set alongside the
 * HttpOnly session. If an older session has no CSRF cookie yet, one GET to
 * `/api/auth/session` issues it before the mutation continues.
 */

const CSRF_COOKIE = "ramsport_csrf";
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

let pendingToken: Promise<string | null> | null = null;

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== CSRF_COOKIE) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

async function loadCsrfToken(): Promise<string | null> {
  const existing = readCsrfCookie();
  if (existing) return existing;
  if (!pendingToken) {
    pendingToken = fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" })
      .then(async response => {
        if (!response.ok) return null;
        const payload = await response.json().catch(() => null) as { csrfToken?: string } | null;
        return payload?.csrfToken ?? readCsrfCookie();
      })
      .catch(() => readCsrfCookie())
      .finally(() => { pendingToken = null; });
  }
  return pendingToken;
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  if (!MUTATING_METHODS.has(method)) return fetch(input, init);

  const token = await loadCsrfToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("X-CSRF-Token", token);
  return fetch(input, { ...init, headers, credentials: init.credentials ?? "same-origin" });
}

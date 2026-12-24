/**
 * Client-side view of the server session.
 *
 * The account session is an HttpOnly cookie owned by the server. This module
 * asks `/api/auth/session` who is signed in and keeps only a per-tab activation
 * marker in sessionStorage, so every newly opened tab starts at login.
 *
 * The result is memoised for the life of the tab. Every workspace page mounts
 * the shell, and re-asking the server on each route change made navigation feel
 * slow: the shell showed its skeleton, waited for two round trips, then painted.
 * The cookie cannot change without a sign-in or sign-out, and both paths clear
 * this cache explicitly. State lives on the browser window (via clientStore)
 * so separately loaded route bundles share it.
 */

import { clientStore } from "@/lib/client-store";
import { apiFetch } from "@/lib/api-client";
import { identifyClientUser, resetClientUser } from "@/lib/posthog-client";

export type AccountRole = "admin" | "user";

export type AccountSession = {
  username: string;
  accountId: string;
  role: AccountRole;
  signedInAt: string;
  modules: string[];
};

type SessionStore = {
  cached: AccountSession | null | undefined;
  inflight: Promise<AccountSession | null> | null;
};

const store = clientStore<SessionStore>("session", () => ({ cached: undefined, inflight: null }));
const TAB_SESSION_KEY = "ramsport-tab-session";
const OAUTH_TAB_PARAMETER = "tab-session";

function activateTabSession() {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(TAB_SESSION_KEY, "active");
}

function consumeOAuthTabActivation() {
  if (typeof window === "undefined") return false;
  const url = new URL(window.location.href);
  if (url.searchParams.get(OAUTH_TAB_PARAMETER) !== "activate") return false;
  activateTabSession();
  url.searchParams.delete(OAUTH_TAB_PARAMETER);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return true;
}

function hasActiveTabSession() {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(TAB_SESSION_KEY) === "active" || consumeOAuthTabActivation();
}

/** Synchronous snapshot for the first render, so a returning visit has no flash. */
export function getCachedAccountSession(): AccountSession | null {
  if (!hasActiveTabSession()) return null;
  return store.cached ?? null;
}

export async function getAccountSession(): Promise<AccountSession | null> {
  if (!hasActiveTabSession()) {
    store.cached = null;
    store.inflight = null;
    return null;
  }
  if (store.cached !== undefined) return store.cached;
  if (store.inflight) return store.inflight;

  store.inflight = (async () => {
    try {
      const response = await apiFetch("/api/auth/session", { cache: "no-store" });
      if (!response.ok) {
        store.cached = null;
        return null;
      }
      const payload = await response.json() as { user?: { accountId?: string; username?: string; role?: string; modules?: string[] } };
      const user = payload.user;
      if (!user?.accountId || !user.username) {
        store.cached = null;
        return null;
      }
      store.cached = {
        username: user.username,
        accountId: user.accountId,
        role: user.role === "admin" ? "admin" : "user",
        signedInAt: new Date().toISOString(),
        modules: Array.isArray(user.modules) ? user.modules : [],
      };
      identifyClientUser(store.cached.accountId, store.cached.role);
      return store.cached;
    } catch {
      // A transient network error must not be cached as a signed-out state.
      return null;
    } finally {
      store.inflight = null;
    }
  })();

  return store.inflight;
}

export function clearAccountSessionCache() {
  store.cached = undefined;
  store.inflight = null;
  resetClientUser();
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(TAB_SESSION_KEY);
    window.dispatchEvent(new Event("ramsport-session-cleared"));
  }
}

/**
 * Records the session returned by a successful sign-in.
 *
 * Signing in happens on `/login`, which mounts no shell, so the memo can still
 * hold the `null` read from an earlier signed-out page. Priming it here means
 * the first shell render after sign-in already knows who the user is instead of
 * bouncing straight back to `/login`.
 */
export function primeAccountSession(session: AccountSession) {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("ramsport-session-cleared"));
  activateTabSession();
  store.cached = session;
  store.inflight = null;
  identifyClientUser(session.accountId, session.role);
}

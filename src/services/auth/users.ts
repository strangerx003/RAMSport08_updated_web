import { apiFetch } from "@/lib/api-client";
import type { AccountRole } from "./session";

export const USERS_UPDATED_EVENT = "ramsport-users-updated";

export type StoredUser = {
  id: string;
  username: string;
  usernameKey: string;
  role: AccountRole;
  active: boolean;
  createdAt: string;
  createdBy: string;
};

export type NewUserInput = {
  username: string;
  password: string;
  role?: "user";
  /** Retained for call-site compatibility; the server records the signed-in administrator. */
  createdBy?: string;
};

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

async function readJson<T>(response: Response) {
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "The user directory could not be updated.");
  return payload;
}

function notifyUsersChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(USERS_UPDATED_EVENT));
}

/** Reads the account directory from the authenticated API. */
export async function listUsers(): Promise<StoredUser[]> {
  const response = await apiFetch("/api/admin/users", { cache: "no-store" });
  const payload = await readJson<{ users?: StoredUser[] }>(response);
  return Array.isArray(payload.users)
    ? payload.users.map(user => ({
        id: user.id,
        username: user.username,
        usernameKey: user.usernameKey || user.username.toLocaleLowerCase(),
        role: user.role === "admin" ? "admin" : "user",
        active: user.active !== false,
        createdAt: user.createdAt,
        createdBy: user.createdBy || "system",
      }))
    : [];
}

export async function createUser({ username, password }: NewUserInput): Promise<StoredUser> {
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 32) throw new Error("Username must be between 3 and 32 characters.");
  if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) throw new Error("Username can use letters, numbers, dot, dash and underscore only.");
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (password.length > MAX_PASSWORD_LENGTH) throw new Error(`Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`);
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error("Password must contain at least one uppercase letter, one lowercase letter, and one number.");
  }

  const response = await apiFetch("/api/admin/users", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: trimmed, password }),
  });
  const payload = await readJson<{ user?: StoredUser }>(response);
  if (!payload.user) throw new Error("The user could not be created.");
  notifyUsersChanged();
  return payload.user;
}

export async function removeUser(id: string, actorId?: string): Promise<void> {
  void actorId;
  const response = await apiFetch(`/api/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });
  await readJson<{ ok?: boolean }>(response);
  notifyUsersChanged();
}

export async function setUserActive(id: string, active: boolean): Promise<StoredUser> {
  const response = await apiFetch(`/api/admin/users/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active }) });
  const payload = await readJson<{ user?: StoredUser }>(response);
  if (!payload.user) throw new Error("The account status could not be changed.");
  notifyUsersChanged();
  return payload.user;
}

const BUILT_IN_USERNAME_KEYS = new Set(["siva905", "test"]);

/**
 * Only the bootstrap administrator is protected from accidental self-removal.
 * Every administrator-created user remains removable from the admin panel.
 */
export function isBuiltInAccount(user: StoredUser) {
  return BUILT_IN_USERNAME_KEYS.has(user.usernameKey);
}

/**
 * Server-side account directory.
 *
 * The user list is one document in the record store. Read-modify-write work is
 * serialised by `mutateRecord`, so two administrators creating accounts at the
 * same moment cannot lose one another's rows.
 */

import { ENGINEERING_MODULES } from "./cloud-auth";
import { mutateRecord, readRecord } from "./store";

export type StoredUser = {
  accountId: string;
  username: string;
  usernameKey: string;
  role: "admin" | "user";
  passwordSalt?: string;
  passwordHash?: string;
  provider?: "google" | "microsoft";
  modules?: string[];
  active: boolean;
  createdAt: string;
  createdBy: string;
};

const USERS_KEY = "users";
const SEED_DATE = "2026-01-01T00:00:00.000Z";

/**
 * The test login remains available for local verification, but the ordinary
 * `user` login has been removed. The test account can be restricted by the
 * administrator through the application access controls. Set
 * RAMSPORT_DEV_ACCOUNTS=true or =false to override the default.
 */
export function devAccountsEnabled(): boolean {
  const flag = process.env.RAMSPORT_DEV_ACCOUNTS;
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

/**
 * The administrator kept for initial setup in every environment.
 */
const ADMIN_SEED: StoredUser = {
  accountId: "admin-siva905",
  username: "siva905",
  usernameKey: "siva905",
  role: "admin",
  passwordSalt: "lzBP1OQ/LvtNK4defDCFcA==",
  passwordHash: "UhWHVDm6kJ2LvamLVGFDkCid8tH1otr+KqHwAp4CvkY=",
  active: true,
  createdAt: SEED_DATE,
  createdBy: "system",
};

const TEST_SEED: StoredUser = {
  accountId: "test-user",
  username: "test",
  usernameKey: "test",
  role: "user",
  passwordSalt: "esMYJMh/zQkj2KHRZTWL1w==",
  passwordHash: "+d5I9PdZv6yM/9CAY/KuOTzwhdca0fg4LYjNI+FzAJw=",
  modules: [...ENGINEERING_MODULES],
  active: true,
  createdAt: SEED_DATE,
  createdBy: "system",
};

/**
 * Development-only accounts. They keep the original verifiers so the
 * documented `test` / `test` and `user` / `user` logins continue to work.
 * They are never seeded in production.
 */
function builtInSeeds(): StoredUser[] {
  return devAccountsEnabled() ? [ADMIN_SEED, TEST_SEED] : [ADMIN_SEED];
}

function isStoredUser(value: unknown): value is StoredUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StoredUser>;
  return typeof candidate.accountId === "string"
    && typeof candidate.username === "string"
    && typeof candidate.usernameKey === "string"
    && (candidate.role === "admin" || candidate.role === "user")
    && (candidate.provider === "google" || candidate.provider === "microsoft" || (typeof candidate.passwordSalt === "string" && typeof candidate.passwordHash === "string"));
}

function sanitiseUsers(value: unknown): StoredUser[] {
  return Array.isArray(value) ? value.filter(isStoredUser) : [];
}

function withBuiltIns(users: StoredUser[]) {
  const seeds = builtInSeeds();
  const seedKeys = new Set(seeds.map(seed => seed.usernameKey));
  const seedIds = new Set(seeds.map(seed => seed.accountId));
  const previous = new Map(users.filter(user => seedKeys.has(user.usernameKey)).map(user => [user.usernameKey, user]));
  const merged: StoredUser[] = users
    // Drop the stored copy of every seed row so the current verifier wins, and
    // drop any other system row (for example a development account left behind
    // in a store that is now running in production).
    .filter(user => !seedIds.has(user.accountId) && !seedKeys.has(user.usernameKey))
    .filter(user => user.createdBy !== "system")
    // Only the seeded administrator may be an admin; every other stored account
    // is a standard user.
    .map(user => ({ ...user, role: "user" as const }));
  for (const seed of seeds) merged.push({ ...seed, active: previous.get(seed.usernameKey)?.active ?? seed.active });
  return merged;
}

let seeded = false;

/** Adds any missing built-in account exactly once per process. */
async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  await mutateRecord<StoredUser[]>(USERS_KEY, current => withBuiltIns(sanitiseUsers(current)));
  seeded = true;
}

export async function loadUsers(): Promise<StoredUser[]> {
  await ensureSeeded();
  return sanitiseUsers(await readRecord<unknown>(USERS_KEY));
}

/** Atomically reads, changes and writes the user directory. */
export async function updateUsers<T>(mutate: (users: StoredUser[]) => T | Promise<T>): Promise<T> {
  await ensureSeeded();
  let result!: T;
  await mutateRecord<StoredUser[]>(USERS_KEY, async current => {
    const users = sanitiseUsers(current);
    result = await mutate(users);
    // The record value is the directory itself. The mutator's return value is
    // only for the API caller and must never replace the persisted user array.
    return users;
  });
  return result;
}

export async function findUserByUsername(username: string): Promise<StoredUser | null> {
  const key = username.trim().toLocaleLowerCase();
  const users = await loadUsers();
  return users.find(user => user.usernameKey === key && user.active) ?? null;
}

export async function findUserByAccountId(accountId: string): Promise<StoredUser | null> {
  const users = await loadUsers();
  return users.find(user => user.accountId === accountId && user.active) ?? null;
}

export async function upsertCloudUser(email: string, provider: "google" | "microsoft", modules?: string[]): Promise<StoredUser> {
  const username = email.trim(); const usernameKey = username.toLowerCase();
  let result!: StoredUser;
  await updateUsers(users => {
    const existing = users.find(user => user.usernameKey === usernameKey);
    if (existing) {
      if (!existing.provider) throw new Error("This email is already assigned to a password account. Ask the administrator to use a separate username.");
      existing.provider = provider; existing.active = true; if (modules) existing.modules = modules; result = existing; return result;
    }
    result = { accountId: `cloud-${provider}-${Buffer.from(usernameKey).toString("base64url").slice(0, 48)}`, username, usernameKey, role: "user", provider, modules: modules ?? [], active: true, createdAt: new Date().toISOString(), createdBy: "cloud-sign-in" }; 
    users.push(result); return result;
  });
  return result;
}

export async function setBuiltInAccountActive(accountId: string, active: boolean): Promise<StoredUser> {
  let result!: StoredUser;
  await updateUsers(users => {
    const target = users.find(user => user.accountId === accountId);
    if (!target || target.createdBy !== "system") throw new Error("That built-in account cannot be changed here.");
    target.active = active;
    result = target;
    return target;
  });
  return result;
}

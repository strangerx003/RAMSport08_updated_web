/**
 * Server-side account directory.
 *
 * The user list is one document in the record store. Read-modify-write work is
 * serialised by `mutateRecord`, so two administrators creating accounts at the
 * same moment cannot lose one another's rows.
 */

import { mutateRecord, readRecord } from "./store";

export type StoredUser = {
  accountId: string;
  username: string;
  usernameKey: string;
  role: "admin" | "user";
  passwordSalt?: string;
  passwordHash?: string;
  provider?: "google" | "microsoft";
  active: boolean;
  createdAt: string;
  createdBy: string;
};

const USERS_KEY = "users";
const SEED_DATE = "2026-01-01T00:00:00.000Z";

/**
 * Keep the original administrator account for initial setup. Standard accounts
 * must be created by an administrator and persisted in the account directory.
 */
const SEED_USERS: StoredUser[] = [
  {
    accountId: "admin-siva905",
    username: "siva905",
    usernameKey: "siva905",
    role: "admin",
    passwordSalt: "lzBP1OQ/LvtNK4defDCFcA==",
    passwordHash: "UhWHVDm6kJ2LvamLVGFDkCid8tH1otr+KqHwAp4CvkY=",
    active: true,
    createdAt: SEED_DATE,
    createdBy: "system",
  },
];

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
  const merged: StoredUser[] = users
    .filter(user => user.usernameKey !== "siva905" && user.createdBy !== "system")
    .map(user => ({ ...user, role: "user" as const }));
  merged.push({ ...SEED_USERS[0] });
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

export async function upsertCloudUser(email: string, provider: "google" | "microsoft"): Promise<StoredUser> {
  const username = email.trim(); const usernameKey = username.toLowerCase();
  let result!: StoredUser;
  await updateUsers(users => {
    const existing = users.find(user => user.usernameKey === usernameKey);
    if (existing) {
      if (!existing.provider) throw new Error("This email is already assigned to a password account. Ask the administrator to use a separate username.");
      existing.provider = provider; existing.active = true; result = existing; return result;
    }
    result = { accountId: `cloud-${provider}-${Buffer.from(usernameKey).toString("base64url").slice(0, 48)}`, username, usernameKey, role: "user", provider, active: true, createdAt: new Date().toISOString(), createdBy: "cloud-sign-in" };
    users.push(result); return result;
  });
  return result;
}

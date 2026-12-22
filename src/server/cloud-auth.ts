/**
 * Provider identity, invitation, and encrypted delegated-token storage.
 * Engineering document bodies are deliberately never stored here.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { resolveMx } from "node:dns/promises";
import { mutateRecord, readRecord, usingPostgres, writeRecord } from "./store";

export type CloudProvider = "google" | "microsoft";
export type CloudConnection = {
  accountId?: string;
  provider: CloudProvider;
  email: string;
  displayName: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  rootId: string;
  connectedAt: string;
  /** Set for built-in admin/test connections whose root is a central Drive folder. */
  centralFolder?: "admin" | "test";
};
export type Invitation = { email: string; emailKey: string; tokenHash: string; provider?: CloudProvider; expiresAt: string; acceptedAt?: string; revokedAt?: string; invitedBy: string; createdAt: string };
export type SubscriberAccess = {
  email: string;
  emailKey: string;
  kind?: "email" | "domain";
  provider?: CloudProvider;
  active: boolean;
  expiresAt?: string;
  createdAt: string;
  createdBy: string;
  modules?: string[];
};
export const ENGINEERING_MODULES = ["rbd", "fta", "weibull", "mil-std-217f", "fmeca", "lcc-pm", "lcc-cm", "spare-parts"] as const;

const INVITATIONS_KEY = "cloud-invitations";
const SUBSCRIBERS_KEY = "cloud-subscribers";
const connectionKey = (accountId: string) => `cloud-connection:${accountId}`;
function encryptionKey() {
  const configured = process.env.RAMSPORT_TOKEN_ENCRYPTION_KEY?.trim();
  if (!configured && process.env.NODE_ENV === "production") {
    throw new Error("RAMSPORT_TOKEN_ENCRYPTION_KEY must be configured before cloud sign-in can be used in production.");
  }
  return createHash("sha256").update(configured || "ramsport-development-key-change-before-production").digest();
}

function seal(value: string) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${body.toString("base64url")}`;
}
function open(value: string) {
  const [ivText, tagText, bodyText] = value.split(".");
  if (!ivText || !tagText || !bodyText) throw new Error("Invalid encrypted cloud token.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(bodyText, "base64url")), decipher.final()]).toString("utf8");
}

export function oauthConfigured(provider: CloudProvider) {
  // Local development uses the encrypted filesystem fallback and the
  // development encryption key. Production must use durable PostgreSQL and an
  // explicitly configured token-encryption key.
  const localDevelopment = process.env.NODE_ENV !== "production";
  const encryptedTokenStoreReady = localDevelopment || (Boolean(process.env.RAMSPORT_TOKEN_ENCRYPTION_KEY?.trim()) && usingPostgres());
  if (!encryptedTokenStoreReady) return false;
  return provider === "google" ? Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) : Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET);
}
export function providerLabel(provider: CloudProvider) { return provider === "google" ? "Google Drive" : "Microsoft OneDrive"; }
export function makeInvitationToken() { return randomBytes(32).toString("base64url"); }
export function hashInvitationToken(token: string) { return createHash("sha256").update(token).digest("base64url"); }

const GOOGLE_DOMAINS = new Set(["gmail.com", "googlemail.com"]);
const MICROSOFT_DOMAINS = new Set(["outlook.com", "hotmail.com", "live.com", "msn.com"]);
const CONSUMER_DOMAINS = new Set([...GOOGLE_DOMAINS, ...MICROSOFT_DOMAINS, "yahoo.com", "icloud.com"]);
const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

function adminEmails() {
  return new Set((process.env.ADMIN_EMAILS ?? "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean));
}
function active(access: SubscriberAccess) {
  return access.active && (!access.expiresAt || new Date(access.expiresAt).getTime() > Date.now());
}
function accessTarget(value: string) {
  const normalized = value.trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return { kind: "email" as const, key: normalized, value: value.trim() };
  const domain = normalized.replace(/^@/, "");
  if (!DOMAIN_PATTERN.test(domain) || CONSUMER_DOMAINS.has(domain)) throw new Error("Enter a valid organizational domain. Consumer email domains cannot be authorized as domains.");
  return { kind: "domain" as const, key: domain, value: domain };
}

export async function detectCloudProvider(email: string): Promise<CloudProvider | undefined> {
  const domain = email.trim().toLowerCase().split("@").at(-1) ?? "";
  if (GOOGLE_DOMAINS.has(domain)) return "google";
  if (MICROSOFT_DOMAINS.has(domain)) return "microsoft";
  try {
    const hosts = (await resolveMx(domain)).map(item => item.exchange.toLowerCase());
    if (hosts.some(host => host.includes("google.com") || host.includes("googlemail.com"))) return "google";
    if (hosts.some(host => host.includes("outlook.com") || host.includes("protection.outlook.com"))) return "microsoft";
  } catch { /* Private domains may not expose public MX records. */ }
  return undefined;
}

export async function authorizeSubscriber(email: string, createdBy: string, expiresAt?: string, modules?: string[]) {
  const target = accessTarget(email);
  const provider = target.kind === "email" ? await detectCloudProvider(target.value) : undefined;
  const expiry = expiresAt?.trim();
  if (expiry && (!Number.isFinite(new Date(expiry).getTime()) || new Date(expiry).getTime() <= Date.now())) throw new Error("Access expiry must be a future date.");
  const selectedModules = modules ? [...new Set(modules.filter(module => (ENGINEERING_MODULES as readonly string[]).includes(module)))] : undefined;
  const access: SubscriberAccess = { email: target.value, emailKey: target.key, kind: target.kind, provider, active: true, ...(selectedModules ? { modules: selectedModules } : {}), ...(expiry ? { expiresAt: new Date(expiry).toISOString() } : {}), createdAt: new Date().toISOString(), createdBy };
  await mutateRecord<SubscriberAccess[]>(SUBSCRIBERS_KEY, current => {
    const records = Array.isArray(current) ? current as SubscriberAccess[] : [];
    return [...records.filter(item => item.emailKey !== target.key), access];
  });
  return access;
}

export async function listSubscribers() {
  return (await readRecord<SubscriberAccess[]>(SUBSCRIBERS_KEY) ?? []).filter(item => item.active);
}

export async function isSubscriberAuthorized(email: string) {
  const key = email.trim().toLowerCase();
  if (adminEmails().has(key)) return true;
  const domain = key.split("@").at(-1) ?? "";
  return (await listSubscribers()).some(item => active(item) && ((item.kind ?? "email") === "email" ? item.emailKey === key : item.emailKey === domain));
}
export async function subscriberModules(email: string): Promise<string[]> {
  const key = email.trim().toLowerCase();
  const record = (await readRecord<SubscriberAccess[]>(SUBSCRIBERS_KEY) ?? []).find(item => active(item) && (item.emailKey === key || (item.kind === "domain" && key.endsWith(`@${item.emailKey}`))));
  return record?.modules ? [...new Set(record.modules.filter(module => (ENGINEERING_MODULES as readonly string[]).includes(module)))] : [...ENGINEERING_MODULES];
}

export async function revokeSubscriber(email: string) {
  const key = accessTarget(email).key;
  await mutateRecord<SubscriberAccess[]>(SUBSCRIBERS_KEY, current => (Array.isArray(current) ? current as SubscriberAccess[] : []).map(item => item.emailKey === key ? { ...item, active: false } : item));
}

export async function updateSubscriberAccess(email: string, modules: string[], expiresAt?: string) {
  const key = accessTarget(email).key;
  const selectedModules = [...new Set(modules.filter(module => (ENGINEERING_MODULES as readonly string[]).includes(module)))];
  const expiry = expiresAt?.trim();
  if (expiry && (!Number.isFinite(new Date(expiry).getTime()) || new Date(expiry).getTime() <= Date.now())) throw new Error("Access expiry must be a future date.");
  let result!: SubscriberAccess;
  await mutateRecord<SubscriberAccess[]>(SUBSCRIBERS_KEY, current => {
    const records = Array.isArray(current) ? current as SubscriberAccess[] : [];
    const existing = records.find(item => item.emailKey === key);
    if (!existing) throw new Error("That subscriber no longer exists.");
    existing.modules = selectedModules;
    if (expiry) existing.expiresAt = new Date(expiry).toISOString();
    result = existing;
    return records;
  });
  return result;
}

export async function createInvitation(email: string, invitedBy: string, expiresAt?: string, modules?: string[]) {
  const normalized = email.trim().toLowerCase();
  const token = makeInvitationToken();
  const access = await authorizeSubscriber(email, invitedBy, expiresAt, modules);
  const invitationExpiry = Math.min(Date.now() + 7 * 24 * 60 * 60 * 1000, access.expiresAt ? new Date(access.expiresAt).getTime() : Infinity);
  const invitation: Invitation = { email, emailKey: normalized, tokenHash: hashInvitationToken(token), provider: access.provider, expiresAt: new Date(invitationExpiry).toISOString(), invitedBy, createdAt: new Date().toISOString() };
  await mutateRecord<Invitation[]>(INVITATIONS_KEY, current => {
    const records = Array.isArray(current) ? current as Invitation[] : [];
    return [...records.filter(item => item.emailKey !== normalized), invitation];
  });
  return { invitation, token, access };
}
export async function validateInvitation(token: string | null, email?: string) {
  if (!token) return null;
  const records = await readRecord<Invitation[]>(INVITATIONS_KEY) ?? [];
  const invitation = records.find(item => item.tokenHash === hashInvitationToken(token));
  if (!invitation || invitation.revokedAt || invitation.acceptedAt || new Date(invitation.expiresAt).getTime() < Date.now()) return null;
  if (email && invitation.emailKey !== email.trim().toLowerCase()) return null;
  return invitation;
}
export async function acceptInvitation(token: string) {
  await mutateRecord<Invitation[]>(INVITATIONS_KEY, current => (Array.isArray(current) ? current as Invitation[] : []).map(item => item.tokenHash === hashInvitationToken(token) ? { ...item, acceptedAt: new Date().toISOString() } : item));
}
export async function saveCloudConnection(accountId: string, connection: CloudConnection) {
  const { accountId: _transientAccountId, ...persisted } = connection;
  await writeRecord(connectionKey(accountId), { ...persisted, accessToken: seal(connection.accessToken), refreshToken: seal(connection.refreshToken) });
}
export async function loadCloudConnection(accountId: string): Promise<CloudConnection | null> {
  const stored = await readRecord<Omit<CloudConnection, "accessToken" | "refreshToken"> & { accessToken: string; refreshToken: string }>(connectionKey(accountId));
  if (!stored) return null;
  try { return { ...stored, accountId, accessToken: open(stored.accessToken), refreshToken: open(stored.refreshToken) }; } catch { return null; }
}
export async function cloudStatus(accountId: string) {
  const connection = await loadCloudConnection(accountId);
  return connection ? { provider: connection.provider, label: providerLabel(connection.provider), email: connection.email, rootId: connection.rootId, connectedAt: connection.connectedAt } : null;
}

/**
 * Central Google Drive storage for the built-in admin and test accounts.
 *
 * Ordinary accounts store files in their own connected Google Drive or
 * OneDrive. The two built-in accounts have no personal cloud connection, so
 * their files are stored in the rams.port905@gmail.com Drive under separate
 * `RAMSport/ADMIN` and `RAMSport/TEST` folders.
 *
 * Credentials are server-only environment variables:
 *  - RAMSPORT_CENTRAL_DRIVE_REFRESH_TOKEN (preferred OAuth refresh token for
 *    rams.port905@gmail.com; client id/secret fall back to the Google OAuth
 *    or Gmail client credentials). RAMSPORT_GMAIL_REFRESH_TOKEN is accepted as
 *    a fallback when it carries Drive scope.
 *  - or RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_JSON / _FILE with a Google
 *    service account key. Optionally set RAMSPORT_CENTRAL_DRIVE_IMPERSONATE to
 *    a Workspace user for domain-wide delegation.
 *  - RAMSPORT_CENTRAL_DRIVE_ROOT_ID optionally points at a folder already
 *    shared with the service account / OAuth user. Otherwise a `RAMSport`
 *    folder is created in the Drive root.
 */
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import type { CloudConnection } from "./cloud-auth";

export type CentralFolder = "admin" | "test";

const CENTRAL_FOLDER_NAMES: Record<CentralFolder, string> = { admin: "ADMIN", test: "TEST" };

const CENTRAL_EMAIL = "rams.port905@gmail.com";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_MIME = "application/vnd.google-apps.folder";

export class CentralDriveConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CentralDriveConfigError";
  }
}

/** Built-in accounts that use the shared central Drive instead of their own. */
export function centralFolderForUser(user: { accountId: string }): CentralFolder | null {
  if (user.accountId === "admin-siva905") return "admin";
  if (user.accountId === "test-user") return "test";
  return null;
}

type OAuthCredentials = { clientId: string; clientSecret: string; refreshToken: string };

function oauthCredentials(): OAuthCredentials | null {
  const clientId = process.env.RAMSPORT_CENTRAL_DRIVE_CLIENT_ID?.trim()
    || process.env.GOOGLE_CLIENT_ID?.trim()
    || process.env.RAMSPORT_GMAIL_CLIENT_ID?.trim()
    || "";
  const clientSecret = process.env.RAMSPORT_CENTRAL_DRIVE_CLIENT_SECRET?.trim()
    || process.env.GOOGLE_CLIENT_SECRET?.trim()
    || process.env.RAMSPORT_GMAIL_CLIENT_SECRET?.trim()
    || "";
  const refreshToken = process.env.RAMSPORT_CENTRAL_DRIVE_REFRESH_TOKEN?.trim()
    || process.env.RAMSPORT_GMAIL_REFRESH_TOKEN?.trim()
    || "";
  if (!refreshToken || !clientId || !clientSecret) return null;
  return { clientId, clientSecret, refreshToken };
}

type ServiceAccountKey = { client_email: string; private_key: string; token_uri?: string };

function hasServiceAccountConfig() {
  return Boolean(
    process.env.RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_JSON?.trim()
    || process.env.RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_FILE?.trim(),
  );
}

function serviceAccountKey(): ServiceAccountKey | null {
  if (!hasServiceAccountConfig()) return null;
  let raw = process.env.RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_JSON?.trim() || "";
  if (!raw) {
    const file = process.env.RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_FILE?.trim() || "";
    try { raw = readFileSync(file, "utf8"); }
    catch { throw new CentralDriveConfigError("RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_FILE could not be read."); }
  }
  try {
    let text = raw;
    if (!text.startsWith("{")) {
      try { text = readFileSync(text, "utf8"); }
      catch { text = Buffer.from(raw, "base64").toString("utf8"); }
    }
    const parsed = JSON.parse(text) as Partial<ServiceAccountKey>;
    if (!parsed.client_email || !parsed.private_key) throw new Error("Missing service account fields.");
    return { client_email: parsed.client_email, private_key: parsed.private_key, token_uri: parsed.token_uri };
  } catch {
    throw new CentralDriveConfigError("RAMSPORT_CENTRAL_DRIVE_SERVICE_ACCOUNT_JSON is not a valid Google service account key.");
  }
}

export function centralDriveConfigured() {
  return hasServiceAccountConfig() || Boolean(oauthCredentials());
}

const MISSING_CONFIG_MESSAGE = "Central Google Drive storage for the admin and test accounts is not configured. Set RAMSPORT_CENTRAL_DRIVE_REFRESH_TOKEN to a Google OAuth refresh token for rams.port905@gmail.com with Drive scope (or configure a Drive service account) and try again.";

type TokenPayload = { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };

async function postToken(body: Record<string, string>): Promise<TokenPayload> {
  let response: Response;
  try {
    response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("Google Drive authorization could not be reached. Check the server network connection and try again.");
  }
  const payload = await response.json().catch(() => ({})) as TokenPayload;
  if (!response.ok || !payload.access_token) {
    const detail = payload.error_description || payload.error || `HTTP ${response.status}`;
    throw new CentralDriveConfigError(`Google Drive authorization for ${CENTRAL_EMAIL} failed: ${detail}. Re-issue the central Drive refresh token and update the server environment.`);
  }
  return payload;
}

let serviceTokenCache: { key: string; accessToken: string; expiresAt: number } | null = null;

async function serviceAccountToken(account: ServiceAccountKey): Promise<{ accessToken: string; expiresAt: number }> {
  const subject = process.env.RAMSPORT_CENTRAL_DRIVE_IMPERSONATE?.trim() || "";
  const cacheKey = `${account.client_email}:${subject}`;
  if (serviceTokenCache && serviceTokenCache.key === cacheKey && serviceTokenCache.expiresAt > Date.now() + 60_000) {
    return { accessToken: serviceTokenCache.accessToken, expiresAt: serviceTokenCache.expiresAt };
  }
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claims: Record<string, string | number> = {
    iss: account.client_email,
    scope: DRIVE_SCOPE,
    aud: account.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  if (subject) claims.sub = subject;
  const unsigned = `${header}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}`;
  let assertion: string;
  try {
    assertion = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(account.private_key).toString("base64url")}`;
  } catch {
    throw new CentralDriveConfigError("The central Drive service account private key could not sign an access token.");
  }
  const payload = await postToken({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
  const expiresAt = Date.now() + (payload.expires_in ?? 3600) * 1000;
  serviceTokenCache = { key: cacheKey, accessToken: payload.access_token!, expiresAt };
  return { accessToken: payload.access_token!, expiresAt };
}

export async function refreshCentralTokens(connection: CloudConnection): Promise<{ accessToken: string; refreshToken: string; expiresAt: number }> {
  if (hasServiceAccountConfig()) {
    const account = serviceAccountKey();
    if (!account) throw new CentralDriveConfigError(MISSING_CONFIG_MESSAGE);
    const token = await serviceAccountToken(account);
    return { accessToken: token.accessToken, refreshToken: connection.refreshToken || "", expiresAt: token.expiresAt };
  }
  const credentials = oauthCredentials();
  if (!credentials) throw new CentralDriveConfigError(MISSING_CONFIG_MESSAGE);
  const payload = await postToken({
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    refresh_token: connection.refreshToken || credentials.refreshToken,
    grant_type: "refresh_token",
  });
  return {
    accessToken: payload.access_token!,
    refreshToken: payload.refresh_token || connection.refreshToken || credentials.refreshToken,
    expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000,
  };
}

async function assertDriveScope(accessToken: string) {
  try {
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`, { cache: "no-store" });
    if (!response.ok) return;
    const info = await response.json() as { scope?: string };
    const scopes = (info.scope ?? "").split(/\s+/).filter(Boolean);
    if (scopes.length && !scopes.some(scope => scope === DRIVE_SCOPE || scope === DRIVE_FILE_SCOPE)) {
      throw new CentralDriveConfigError("The Google refresh token currently configured for central storage does not include Google Drive access. Create a refresh token for rams.port905@gmail.com that includes the Google Drive scope and update RAMSPORT_CENTRAL_DRIVE_REFRESH_TOKEN.");
    }
  } catch (error) {
    if (error instanceof CentralDriveConfigError) throw error;
  }
}

async function driveJson<T = Record<string, unknown>>(connection: CloudConnection, url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { authorization: `Bearer ${connection.accessToken}`, ...(init.headers ?? {}) },
      cache: "no-store",
    });
  } catch {
    throw new Error("Central Google Drive could not be reached. Check the server network connection and try again.");
  }
  const payload = await response.json().catch(() => ({})) as T & { error?: { message?: string } };
  if (!response.ok) {
    const detail = payload.error?.message || `HTTP ${response.status}`;
    if (response.status === 401 || response.status === 403) {
      throw new CentralDriveConfigError(`Google Drive refused access for ${CENTRAL_EMAIL}: ${detail}. Confirm the central Drive credential has Drive scope and access to the storage folder.`);
    }
    throw new Error(`Central Google Drive request failed (${response.status}): ${detail}`);
  }
  return payload;
}

async function findOrCreateFolder(connection: CloudConnection, parentId: string, name: string): Promise<string> {
  const escaped = name.replaceAll("'", "\\'");
  const parentClause = parentId ? `'${parentId.replaceAll("'", "\\'")}' in parents and ` : "";
  const query = encodeURIComponent(`${parentClause}name='${escaped}' and mimeType='${FOLDER_MIME}' and trashed=false`);
  const listing = await driveJson<{ files?: { id: string }[] }>(connection, `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&spaces=drive&pageSize=10`);
  const existing = listing.files?.[0]?.id;
  if (existing) return existing;
  const created = await driveJson<{ id?: string }>(connection, "https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }),
  });
  if (!created.id) throw new Error("Google Drive did not return the new folder identifier.");
  return created.id;
}

async function createCentralConnection(folder: CentralFolder): Promise<CloudConnection> {
  if (!centralDriveConfigured()) throw new CentralDriveConfigError(MISSING_CONFIG_MESSAGE);
  const connection: CloudConnection = {
    provider: "google",
    email: CENTRAL_EMAIL,
    displayName: "RAMSport Central Drive",
    accessToken: "",
    refreshToken: "",
    expiresAt: 0,
    rootId: "",
    connectedAt: new Date().toISOString(),
    centralFolder: folder,
  };
  const tokens = await refreshCentralTokens(connection);
  Object.assign(connection, tokens);
  if (!hasServiceAccountConfig()) await assertDriveScope(connection.accessToken);
  const configuredRoot = process.env.RAMSPORT_CENTRAL_DRIVE_ROOT_ID?.trim();
  const appRoot = configuredRoot || await findOrCreateFolder(connection, "", "RAMSport");
  connection.rootId = await findOrCreateFolder(connection, appRoot, CENTRAL_FOLDER_NAMES[folder]);
  return connection;
}

const centralConnections = new Map<CentralFolder, Promise<CloudConnection>>();

/** Returns a Drive connection whose root is the admin or test folder in rams.port905@gmail.com. */
export async function loadCentralConnection(folder: CentralFolder): Promise<CloudConnection> {
  const cached = centralConnections.get(folder);
  if (cached) {
    try {
      const connection = await cached;
      if (connection.expiresAt > Date.now() + 60_000) return connection;
    } catch { /* Retry with fresh credentials below. */ }
    centralConnections.delete(folder);
  }
  const pending = createCentralConnection(folder).catch(error => {
    centralConnections.delete(folder);
    throw error;
  });
  centralConnections.set(folder, pending);
  return pending;
}

/** Lightweight status for the account profile without calling Google. */
export function centralCloudStatus(folder: CentralFolder) {
  if (!centralDriveConfigured()) return null;
  return {
    provider: "google" as const,
    label: "Google Drive",
    email: CENTRAL_EMAIL,
    rootId: `central:${folder}`,
    connectedAt: new Date().toISOString(),
    central: true,
    folder,
  };
}

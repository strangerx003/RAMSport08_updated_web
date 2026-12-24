/**
 * RAMSport server API.
 *
 * This module fulfils the same `/api/*` contract the application was written
 * against, but the implementation and the data now live on the server. Every
 * endpoint except sign-in requires a signed session cookie, and the account id
 * always comes from that cookie ? never from the request body ? so one account
 * cannot read or change another account's rows.
 */

import { stockAvatarPath } from "@/lib/avatar-art";
import { DOCUMENT_KINDS, withDocumentExtension, type DocumentKind } from "@/lib/document-kinds";
import { analyzeLcc, DEFAULT_LCC_INPUTS, defaultCmProfile, defaultPmTask, emptyCmAsset, emptyPmAsset, LCC_PERIODS, type LccDocument, type LccMode, type LccPeriodKey } from "@/engine/lcc";
import { analyzeSpares, DEFAULT_SPARES_INPUTS, emptySpare, type SparesDocument } from "@/engine/spares";
import { analyzeWeibull, DEFAULT_WEIBULL_OPTIONS, evaluateMaterialLife, materialByKey, WEIBULL_MATERIAL_LIBRARY, weibullExample, weibullMaterialExample, type WeibullDataPoint, type WeibullOptions } from "@/engine/weibull";
import { analyzeMil217f, defaultMil217fInputs, mil217fModel, MIL217F_ENVIRONMENTS, MIL217F_METHODS, MIL217F_MODELS, type Mil217fModelDef, type Mil217fOptions, type Mil217fPart } from "@/engine/mil217f";
import { analyzeFmeca, FMECA_FREQUENCIES, FMECA_SEVERITIES, type FmecaItemRecord, type FmecaMode } from "@/engine/fmeca";
import { EN50126_RISK_LEVELS, EN50126_RISK_MATRIX } from "@/engine/en50126";
import { createPassword, newAccountId, verifyHash } from "./crypto";
import { createHash, randomBytes } from "node:crypto";
import { ContactError, submitContact, type ContactEnquiry, type ContactEnquiryReply } from "./contact";
import {
  clearSessionCookie,
  createSessionToken,
  isSameOriginRequest,
  readCookie,
  readSessionFromRequest,
  SESSION_COOKIE,
  sessionCookie,
  transientCookie,
} from "./session";
import { authoriseUrl, cloudAccountEmail, cloudIdentity, exchangeCode } from "./cloud-provider";
import { acceptInvitation, cloudStatus, createInvitation, ENGINEERING_MODULES, isSubscriberAuthorized, listSubscribers, oauthConfigured, revokeSubscriber, saveCloudConnection, subscriberModules, updateSubscriberAccess, validateInvitation, type CloudConnection, type CloudProvider } from "./cloud-auth";
import { createCloudFolder, deleteCloudEntry, listCloudFiles, readCloudFile, renameCloudEntry, writeCloudFile } from "./cloud-files";
import { loadCloudConnection } from "./cloud-auth";
import { CentralDriveConfigError, centralCloudStatus, centralFolderForUser, loadCentralConnection } from "./central-drive";
import { actorFromLogin, actorFromUser, recordActivity } from "./activity-log";
import { mailConfigured, newMessageId, sendMail } from "./mail";
import { mutateRecord, readRecord, removeRecord, storageDescription, StorageWriteError, usingPostgres, usingRedis, writeRecord } from "./store";
import {
  findUserByAccountId,
  findUserByUsername,
  loadUsers,
  setBuiltInAccountActive,
  upsertCloudUser,
  updateUsers,
  type StoredUser,
} from "./users";
import { approveSupabaseAccessRequest, listSupabaseAccessRequests, listSupabaseActivityLogs, rejectSupabaseAccessRequest, supabaseConfigured } from "./supabase";
import { CALCULATION_BODY_LIMIT, calculateFta, calculateRbd } from "./calculations/rbd-fta";
import { clientIp, consumeRateLimit, rateLimitHeaders, type RateLimitPolicyName } from "./rate-limit";
import { clearCsrfCookie, csrfCookie, csrfTokenForSession, hasValidCsrfToken, withSetCookies } from "./csrf";
import { captureServerEvent } from "./posthog";

/* -------------------------------------------------------------------------- */
/* Errors and HTTP helpers                                                     */
/* -------------------------------------------------------------------------- */

class ApiError extends Error {
  constructor(public status: number, message: string, public headers?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
  }
}

const ROBOTS_HEADER = "noindex, nofollow, noarchive";

function json(payload: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, no-cache, must-revalidate",
      "x-robots-tag": ROBOTS_HEADER,
      ...headers,
    },
  });
}

/** Docs, schema and debug probes deliberately answer like missing routes. */
const HIDDEN_PROBE_PATHS = [
  "/api/docs",
  "/api/openapi",
  "/api/openapi.json",
  "/api/swagger",
  "/api/swagger-ui",
  "/api/api-docs",
  "/api/redoc",
  "/api/debug",
  "/api/internal",
  "/api/graphql",
  "/api/source",
  "/api/source-map",
];

function isHiddenProbePath(path: string) {
  const lower = path.toLowerCase().replace(/\/+$/, "") || "/";
  return HIDDEN_PROBE_PATHS.some(prefix => lower === prefix || lower.startsWith(`${prefix}/`));
}

function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) return json({ error: error.message }, error.status, error.headers);
  if (error instanceof ContactError) return json({ error: error.message }, error.status, error.headers);
  if (error instanceof CentralDriveConfigError) return json({ error: error.message }, 503);
  if (error instanceof StorageWriteError) return json({ error: error.message }, 507);
  console.error("[RAMSport] Unhandled API error", error);
  return json({ error: "The server could not complete the request." }, 500);
}

function badRequest(message: string): never {
  throw new ApiError(400, message);
}

function enforceRateLimit(policy: RateLimitPolicyName, key: string) {
  const result = consumeRateLimit(policy, key);
  if (!result.allowed) {
    throw new ApiError(429, "Too many requests. Please wait before trying again.", rateLimitHeaders(result));
  }
}

function isCalculationPath(path: string) {
  return path === "/api/rbd/calculate" || path === "/api/fta/calculate" || path === "/api/weibull/material-life" || path.startsWith("/api/calculate/");
}

async function calculateRbdEndpoint(request: Request): Promise<Response> {
  try { return json(calculateRbd(await calculationBody(request)), 200, { "cache-control": "private, no-store" }); }
  catch (error) { if (error instanceof Error) throw new ApiError(400, error.message); throw error; }
}

async function calculateFtaEndpoint(request: Request): Promise<Response> {
  try { return json(calculateFta(await calculationBody(request)), 200, { "cache-control": "private, no-store" }); }
  catch (error) { if (error instanceof Error) throw new ApiError(400, error.message); throw error; }
}

function calculationJson(payload: unknown, status = 200): Response {
  return json(payload, status, { "cache-control": "private, no-store" });
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function boundedNumber(value: unknown, label: string, min: number, max: number): number {
  if (!isFiniteNumber(value) || value < min || value > max) badRequest(`${label} must be between ${min} and ${max}.`);
  return value;
}

async function calculationBody(request: Request): Promise<Record<string, unknown>> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > CALCULATION_BODY_LIMIT) throw new ApiError(413, "Calculation request is too large.");
  const text = await request.text();
  if (text.length > CALCULATION_BODY_LIMIT) throw new ApiError(413, "Calculation request is too large.");
  let payload: unknown;
  try { payload = JSON.parse(text); } catch { throw new ApiError(400, "Calculation request must contain valid JSON."); }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) badRequest("A JSON object is required.");
  return payload as Record<string, unknown>;
}

async function calculateWeibull(request: Request): Promise<Response> {
  const payload = await calculationBody(request);
  if (!Array.isArray(payload.points) || payload.points.length > 10_000) badRequest("Weibull points must be an array of at most 10,000 items.");
  const points: WeibullDataPoint[] = payload.points.map((item, index) => {
    if (!item || typeof item !== "object") badRequest(`Weibull point ${index + 1} is invalid.`);
    const point = item as Record<string, unknown>;
    const id = typeof point.id === "string" && point.id.length <= 200 ? point.id : `point-${index + 1}`;
    return {
      id,
      time: boundedNumber(point.time, `Weibull point ${index + 1} time`, 0, 1e12),
      quantity: boundedNumber(point.quantity, `Weibull point ${index + 1} quantity`, 1, 1e6),
      suspended: point.suspended === true,
    };
  });
  const rawOptions = payload.options;
  if (!rawOptions || typeof rawOptions !== "object" || Array.isArray(rawOptions)) badRequest("Weibull options are required.");
  const options = rawOptions as Record<string, unknown>;
  if (options.method !== "mrr" && options.method !== "mle" && options.method !== "weibayes") badRequest("Invalid Weibull method.");
  if (options.regression !== "x-on-y" && options.regression !== "y-on-x") badRequest("Invalid Weibull regression.");
  const safeOptions: WeibullOptions = {
    method: options.method,
    regression: options.regression,
    threeParameter: options.threeParameter === true,
    assumedBeta: boundedNumber(options.assumedBeta, "Weibull assumed beta", 1e-6, 1e6),
    confidence: boundedNumber(options.confidence, "Weibull confidence", 0.01, 0.999),
  };
  const missionTimes = Array.isArray(payload.missionTimes)
    ? payload.missionTimes.map((value, index) => boundedNumber(value, `Mission time ${index + 1}`, 0, 1e12))
    : [];
  return calculationJson(analyzeWeibull(points, safeOptions, missionTimes));
}

async function calculateMil217f(request: Request): Promise<Response> {
  const payload = await calculationBody(request);
  if (!Array.isArray(payload.parts) || payload.parts.length > 5_000) badRequest("MIL-STD-217F parts must be an array of at most 5,000 items.");
  const parts: Mil217fPart[] = payload.parts.map((item, index) => {
    if (!item || typeof item !== "object") badRequest(`MIL-STD-217F part ${index + 1} is invalid.`);
    const part = item as Record<string, unknown>;
    if (typeof part.id !== "string" || part.id.length > 200 || typeof part.reference !== "string" || part.reference.length > 200 || typeof part.description !== "string" || part.description.length > 2_000 || typeof part.modelId !== "string" || part.modelId.length > 200) badRequest(`MIL-STD-217F part ${index + 1} has invalid identity fields.`);
    if (!mil217fModel(part.modelId)) badRequest(`MIL-STD-217F part ${index + 1} uses an unknown model.`);
    if (!part.inputs || typeof part.inputs !== "object" || Array.isArray(part.inputs)) badRequest(`MIL-STD-217F part ${index + 1} inputs are invalid.`);
    return { id: part.id, assetId: typeof part.assetId === "string" ? part.assetId : undefined, reference: part.reference, description: part.description, modelId: part.modelId, quantity: boundedNumber(part.quantity, `MIL-STD-217F part ${index + 1} quantity`, 1, 1e6), inputs: part.inputs as Record<string, string | number> };
  });
  const rawOptions = payload.options;
  if (!rawOptions || typeof rawOptions !== "object" || Array.isArray(rawOptions)) badRequest("MIL-STD-217F options are required.");
  const options = rawOptions as Record<string, unknown>;
  if (options.method !== "stress" && options.method !== "count") badRequest("Invalid MIL-STD-217F method.");
  if (typeof options.environment !== "string" || options.environment.length > 100) badRequest("Invalid MIL-STD-217F environment.");
  const safeOptions: Mil217fOptions = { method: options.method, environment: options.environment, ambient: boundedNumber(options.ambient, "Ambient temperature", -273.15, 1e4), temperatureRise: boundedNumber(options.temperatureRise, "Temperature rise", 0, 1e4), missionTime: boundedNumber(options.missionTime, "Mission time", 0, 1e9) };
  return calculationJson(publicMil217fAnalysis(analyzeMil217f(parts, safeOptions)));
}

const LCC_PERIOD_KEYS = new Set<LccPeriodKey>(LCC_PERIODS.map(period => period.key));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedArray(value: unknown, name: string, max: number): unknown[] {
  if (!Array.isArray(value)) throw badRequest(`${name} must be an array.`);
  if (value.length > max) throw badRequest(`${name} contains too many entries.`);
  return value;
}

function finiteNumber(value: unknown, name: string, min = -Infinity, max = Infinity): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw badRequest(`${name} must be a finite number between ${min} and ${max}.`);
  return value;
}

function nonEmptyString(value: unknown, name: string, max = 500): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) throw badRequest(`${name} is invalid.`);
  return value;
}

/** Blank worksheet rows carry no component name or reference yet. */
function optionalString(value: unknown, name: string, max = 500): string {
  if (value === undefined) return "";
  if (typeof value !== "string" || value.length > max) throw badRequest(`${name} is invalid.`);
  return value;
}

function validateFmecaItems(value: unknown): FmecaItemRecord[] {
  const items = boundedArray(value, "items", 10_000);
  for (const item of items) {
    if (!isRecord(item)) throw badRequest("Each FMECA item must be an object.");
    nonEmptyString(item.id, "FMECA item id", 120);
    optionalString(item.reference, "FMECA item reference", 200);
    optionalString(item.item, "FMECA item name", 500);
    if (item.quantity !== undefined) finiteNumber(item.quantity, "FMECA component quantity", 0, 1e9);
    boundedArray(item.modes, "FMECA modes", 200);
    for (const mode of item.modes as unknown[]) {
      if (!isRecord(mode)) throw badRequest("Each FMECA mode must be an object.");
      nonEmptyString(mode.id, "FMECA mode id", 120);
      finiteNumber(mode.beta, "FMECA beta", 0, 1);
      finiteNumber(mode.alpha, "FMECA alpha", 0, 1);
      finiteNumber(mode.lambdaP, "FMECA lambdaP", 0, 1e12);
      finiteNumber(mode.time, "FMECA mode time", 0, 1e9);
    }
  }
  return items as FmecaItemRecord[];
}

function validateCalculationDocument(value: unknown, name: string): Record<string, unknown> {
  if (!isRecord(value)) throw badRequest(`${name} must be an object.`);
  return value;
}

async function calculateFmeca(request: Request): Promise<Response> {
  const body = await calculationBody(request);
  const mode = body.options && isRecord(body.options) ? body.options.mode : undefined;
  if (mode !== "fmea" && mode !== "fmeca") throw badRequest("FMECA mode must be fmea or fmeca.");
  const options = body.options as { mode: FmecaMode; missionTime?: unknown };
  const missionTime = options.missionTime === undefined ? 1 : finiteNumber(options.missionTime, "Mission time", 0, 1e9);
  const result = analyzeFmeca(validateFmecaItems(body.items), { mode, missionTime });
  return json(result, 200, { "cache-control": "private, no-store" });
}

async function calculateLcc(request: Request, mode: LccMode): Promise<Response> {
  const body = await calculationBody(request);
  const document = validateCalculationDocument(body.document, "LCC document") as LccDocument;
  const selectedKey = body.selectedKey === undefined ? "year" : body.selectedKey;
  if (typeof selectedKey !== "string" || !LCC_PERIOD_KEYS.has(selectedKey as LccPeriodKey)) throw badRequest("LCC period is invalid.");
  const result = analyzeLcc(document, mode, selectedKey as LccPeriodKey);
  return json(result, 200, { "cache-control": "private, no-store" });
}

async function calculateSpares(request: Request): Promise<Response> {
  const body = await calculationBody(request);
  const document = validateCalculationDocument(body.document, "Spare-parts document") as SparesDocument;
  const selectedKey = body.selectedKey === undefined ? "year" : body.selectedKey;
  if (typeof selectedKey !== "string" || !LCC_PERIOD_KEYS.has(selectedKey as LccPeriodKey)) throw badRequest("Spare-parts period is invalid.");
  const result = analyzeSpares(document, selectedKey as LccPeriodKey);
  return json(result, 200, { "cache-control": "private, no-store" });
}

/* -------------------------------------------------------------------------- */
/* Sanitised engine metadata and boundary-only helpers                         */
/* -------------------------------------------------------------------------- */

/** Public model metadata: never expose coefficients, exponents or compute functions. */
function publicMil217fModel(model: Mil217fModelDef) {
  return {
    id: model.id,
    category: model.category,
    name: model.name,
    section: model.section,
    equation: model.equation,
    description: model.description,
    defaultInputs: defaultMil217fInputs(model),
    factors: model.factors.map(factor => ({
      key: factor.key,
      label: factor.label,
      kind: factor.kind,
      default: factor.default,
      ...(factor.unit ? { unit: factor.unit } : {}),
      ...(factor.min !== undefined ? { min: factor.min } : {}),
      ...(factor.max !== undefined ? { max: factor.max } : {}),
      ...(factor.step !== undefined ? { step: factor.step } : {}),
      ...(factor.scale !== undefined ? { scale: factor.scale } : {}),
      ...(factor.hint ? { hint: factor.hint } : {}),
      ...(factor.options ? { options: factor.options.map(option => ({ value: option.value, label: option.label })) } : {}),
    })),
  };
}

function publicMil217fAnalysis(result: ReturnType<typeof analyzeMil217f>) {
  return {
    method: result.method,
    totalRate: result.totalRate,
    totalFits: result.totalFits,
    mtbf: result.mtbf,
    categories: result.categories,
    warnings: result.warnings,
    results: result.results.map(item => ({
      part: item.part,
      model: publicMil217fModel(item.model),
      temperature: item.temperature,
      piT: item.piT,
      lambdaB: item.lambdaB,
      lambdaP: item.lambdaP,
      quantity: item.quantity,
      contribution: item.contribution,
      factors: item.factors,
    })),
  };
}

const PUBLIC_MIL217F_MODELS = MIL217F_MODELS.map(publicMil217fModel);

function bootstrapPayload(moduleName: string): unknown {
  if (moduleName === "weibull") {
    return {
      defaults: DEFAULT_WEIBULL_OPTIONS,
      examples: {
        annexB: weibullExample("annexB"),
        annexE: weibullExample("annexE"),
        weibayes: weibullExample("weibayes"),
      },
      materialLibrary: WEIBULL_MATERIAL_LIBRARY,
      materialExample: weibullMaterialExample(),
    };
  }
  if (moduleName === "mil-std-217f") {
    return {
      environments: MIL217F_ENVIRONMENTS.map(option => ({ value: option.value, label: option.label })),
      methods: MIL217F_METHODS,
      models: PUBLIC_MIL217F_MODELS,
      defaultOptions: { method: "stress", environment: "GB", ambient: 40, temperatureRise: 0, missionTime: 8760 },
    };
  }
  if (moduleName === "fmeca") {
    return {
      severities: FMECA_SEVERITIES,
      frequencies: FMECA_FREQUENCIES,
      riskLevels: EN50126_RISK_LEVELS,
      riskMatrix: EN50126_RISK_MATRIX,
      defaultMissionTime: 1,
      defaultMode: { severity: "S3", probability: "remote" },
    };
  }
  if (moduleName === "lcc-pm" || moduleName === "lcc-cm") {
    return {
      defaults: {
        inputs: DEFAULT_LCC_INPUTS,
        pmTask: defaultPmTask(DEFAULT_LCC_INPUTS),
        cmProfile: defaultCmProfile(DEFAULT_LCC_INPUTS),
        pmAsset: emptyPmAsset(DEFAULT_LCC_INPUTS),
        cmAsset: emptyCmAsset(DEFAULT_LCC_INPUTS),
      },
      periods: LCC_PERIODS,
    };
  }
  if (moduleName === "spare-parts") {
    return {
      defaults: {
        inputs: DEFAULT_SPARES_INPUTS,
        spare: emptySpare(DEFAULT_SPARES_INPUTS),
      },
    };
  }
  return null;
}

async function calculateMaterialLife(request: Request): Promise<Response> {
  const payload = await calculationBody(request);
  if (!Array.isArray(payload.lrus) || payload.lrus.length > 500) badRequest("Material-life rows must be an array of at most 500 items.");
  const horizonYears = boundedNumber(payload.horizonYears, "Analysis horizon", 0, 10_000);
  const rows = payload.lrus.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) badRequest(`Material-life row ${index + 1} is invalid.`);
    const lru = entry as Record<string, unknown>;
    if (typeof lru.id !== "string" || lru.id.length > 200) badRequest(`Material-life row ${index + 1} has an invalid id.`);
    const materialKey = typeof lru.materialKey === "string" && lru.materialKey.length <= 200 ? lru.materialKey : "";
    const eta = boundedNumber(lru.eta, `Material-life row ${index + 1} eta`, 0, 1e9);
    const beta = boundedNumber(lru.beta, `Material-life row ${index + 1} beta`, 0, 1e6);
    const replaceAt = boundedNumber(lru.replaceAt, `Material-life row ${index + 1} replacement age`, 0, 1e9);
    return {
      id: lru.id,
      materialKey,
      library: materialByKey(materialKey) ?? null,
      life: evaluateMaterialLife(eta, beta, horizonYears, replaceAt),
    };
  });
  return calculationJson({ horizonYears, rows });
}

/* -------------------------------------------------------------------------- */
/* Session and row-level ownership                                             */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Session and row-level ownership                                             */
/* -------------------------------------------------------------------------- */

const ACCOUNT_ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;

/** The only account id a request may act on is the one bound to the session. */
function ownerAccountId(accountId: string): string {
  if (!ACCOUNT_ID_PATTERN.test(accountId)) {
    throw new ApiError(403, "The requested workspace is not available to this account.");
  }
  return accountId;
}

function rowKey(resource: string, accountId: string): string {
  return `${resource}:${ownerAccountId(accountId)}`;
}

async function requireUser(request: Request, administrator = false): Promise<StoredUser> {
  const session = await readSessionFromRequest(request);
  if (!session) throw new ApiError(401, "Authentication required.");

  const user = await findUserByAccountId(session.accountId);
  if (!user || !user.active) throw new ApiError(401, "Authentication required.");
  if (administrator && user.role !== "admin") throw new ApiError(403, "Administrator access required.");
  return user;
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
// OWASP recommends a small number of failed guesses per account per window.
// Successful sign-in clears the counter; failures never do until expiry.
const LOGIN_LIMIT = 5;
const LOGIN_TRACKED_LIMIT = 5_000;

function pruneLoginAttempts() {
  const now = Date.now();
  for (const [key, entry] of loginAttempts) {
    if (now > entry.resetAt) loginAttempts.delete(key);
  }
  // Never evict a live counter. Dropping the oldest rows (as an earlier version
  // did) let an attacker flood the map with throwaway usernames to erase the
  // throttle on a target account. If the map is still full after pruning, new
  // keys are refused until expired rows free space: bounded memory, fail closed.
  if (loginAttempts.size >= LOGIN_TRACKED_LIMIT) {
    throw new ApiError(429, "Too many sign-in attempts. Try again later.", { "retry-after": String(Math.ceil(LOGIN_WINDOW_MS / 1000)) });
  }
}

// A fixed, well-formed salt/hash pair used to keep the PBKDF2 work identical
// for unknown usernames, so response timing does not reveal which accounts
// exist. These bytes are not a valid password for any account.
const DUMMY_PASSWORD_SALT = Buffer.alloc(16).toString("base64");
const DUMMY_PASSWORD_HASH = Buffer.alloc(32).toString("base64");

function enforceLoginLimit(key: string) {
  const entry = loginAttempts.get(key);
  if (!entry) return;
  if (Date.now() > entry.resetAt) {
    loginAttempts.delete(key);
    return;
  }
  if (entry.count >= LOGIN_LIMIT) {
    throw new ApiError(429, "Too many sign-in attempts. Try again later.", {
      "retry-after": String(Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1000))),
      "ratelimit-limit": String(LOGIN_LIMIT),
      "ratelimit-remaining": "0",
      "ratelimit-reset": String(Math.ceil(entry.resetAt / 1000)),
    });
  }
}

function recordLoginFailure(key: string) {
  if (loginAttempts.size >= LOGIN_TRACKED_LIMIT) pruneLoginAttempts();
  const entry = loginAttempts.get(key);
  if (!entry || Date.now() > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + LOGIN_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

/* -------------------------------------------------------------------------- */
/* Audit trail (bounded, server-side)                                          */
/* -------------------------------------------------------------------------- */

type AuditRecord = { at: string; actorId: string; action: string; resource: string; outcome: string; ip?: string; userAgent?: string; device?: string };

function requestContext(request?: Request) {
  if (!request) return {};
  const forwarded = (request.headers.get("x-forwarded-for") ?? "").split(",").map(value => value.trim()).filter(Boolean);
  const ip = forwarded.at(-1) || request.headers.get("x-real-ip")?.trim() || undefined;
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) || undefined;
  const device = userAgent?.match(/(Windows NT|Mac OS X|Android|iPhone|iPad|Linux)[^;)]*/i)?.[0]?.slice(0, 100) || undefined;
  return { ...(ip ? { ip } : {}), ...(userAgent ? { userAgent } : {}), ...(device ? { device } : {}) };
}

async function appendAudit(user: StoredUser, action: string, resource: string, outcome = "success", request?: Request, detail?: Record<string, unknown>) {
  const local = mutateRecord<AuditRecord[]>(rowKey("audit", user.accountId), current => {
    const records = Array.isArray(current) ? (current as AuditRecord[]) : [];
    return [...records, { at: new Date().toISOString(), actorId: user.accountId, action, resource, outcome, ...requestContext(request) }].slice(-500);
  });
  const remote = recordActivity({
    action,
    status: outcome === "success" ? "success" : outcome === "denied" || outcome === "blocked" ? outcome : "failed",
    actor: actorFromUser(user),
    resource,
    detail,
    request,
  });
  await Promise.all([local, remote]);
}

/* -------------------------------------------------------------------------- */
/* File tree                                                                   */
/* -------------------------------------------------------------------------- */

type StoredFile = { kind: "dir" | "file"; modified: string; created?: string; content?: string };
type FileMap = Record<string, StoredFile>;
type FileNode = {
  name: string;
  path: string;
  type: "project" | "folder" | "rbd" | "fta" | "data" | "weibull" | "mil217f" | "fmeca" | "lccpm" | "lcccm" | "spares";
  modified: string;
  created?: string;
  size?: number;
  children?: FileNode[];
};

// Windows-safe name characters. Path separators and the reserved characters
// (\ / : * ? " < > |) stay banned so a name can never escape its folder.
const NAME_PATTERN = /^[\p{L}\p{N} _.,'&()+!#@$%=;\[\]{}~-]{1,80}$/u;
// Windows device names cannot be used as file names; the filesystem fallback
// must refuse them so a name that works in PostgreSQL also works locally.
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

function validName(name: string) {
  return NAME_PATTERN.test(name)
    && name !== "."
    && name !== ".."
    && !/[. ]$/.test(name)
    && !WINDOWS_RESERVED.test(name);
}
const SAFE_EXTENSIONS = new Set([...DOCUMENT_KINDS.map(entry => entry.extension), ".data"]);
const MAX_DOCUMENT_BYTES = 2_000_000;
const MAX_DEPTH = 8;
const encoder = new TextEncoder();

/**
 * Empty document written when a file is created from the file manager. Each
 * shape matches the validator in `src/data/workspace.ts`, so a brand-new file
 * opens in its workbench without any repair step.
 */
const DOCUMENT_TEMPLATES: Record<DocumentKind, unknown> = {
  rbd: { nodes: [], edges: [] },
  fta: { nodes: [], edges: [] },
  data: [],
  weibull: {
    formulaVersion: "weibull-iec61649-v1",
    points: [],
    options: { method: "mrr", regression: "x-on-y", threeParameter: false, assumedBeta: 2, confidence: 0.9 },
    missionTimes: [],
  },
  mil217f: {
    formulaVersion: "mil217f-notice2-v1",
    parts: [],
    options: { method: "stress", environment: "GB", ambient: 40, temperatureRise: 0, missionTime: 8760 },
  },
  fmeca: {
    formulaVersion: "mil-std-1629a-v1",
    mode: "fmea",
    items: [],
    options: { missionTime: 1 },
  },
  lccpm: {
    formulaVersion: "lcc-pm-iec60300-3-3-v1",
    inputs: { currency: "INR", discountRate: 4, operatingHoursPerYear: 8760, horizonYears: 20, customHorizonYears: 10, includeAcquisition: true, includeDisposal: true, overheadRate: 12, residualRiskPerYear: 0, defaultDowntimeCostPerHour: 500 },
    assets: [],
  },
  lcccm: {
    formulaVersion: "lcc-cm-iec60300-3-3-v1",
    inputs: { currency: "INR", discountRate: 4, operatingHoursPerYear: 8760, horizonYears: 20, customHorizonYears: 10, includeAcquisition: true, includeDisposal: true, overheadRate: 12, residualRiskPerYear: 0, defaultDowntimeCostPerHour: 500 },
    assets: [],
  },
  spares: {
    formulaVersion: "spares-en50126-3-v1",
    inputs: { currency: "EUR", discountRate: 4, escalationRate: 2, horizonYears: 20, operatingHoursPerYear: 8760, defaultServiceLevel: 0.95, defaultProtectionPeriodDays: 365, downtimeCostPerHour: 500 },
    items: [],
  },
};

function nowIso() {
  return new Date().toISOString();
}

function byteLength(value: string) {
  return encoder.encode(value).length;
}

function safeName(value: string | null | undefined): string {
  const name = (value ?? "").trim();
  if (!validName(name)) {
    throw badRequest("Use letters, numbers, spaces, and standard punctuation. Reserved filename characters are not allowed.");
  }
  return name;
}

function normalisePath(value: string | null | undefined): { path: string; segments: string[] } {
  const cleaned = (value ?? "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  const segments = cleaned.split("/");
  if (!cleaned || segments.length > MAX_DEPTH) throw badRequest("Invalid file path.");
  for (const segment of segments) {
    if (!validName(segment)) throw badRequest("Invalid file path.");
  }
  return { path: segments.join("/"), segments };
}

function extensionOf(name: string) {
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(index) : "";
}

function fileType(name: string): FileNode["type"] {
  const extension = extensionOf(name).toLocaleLowerCase();
  if (extension === ".rbd") return "rbd";
  if (extension === ".fta") return "fta";
  if (extension === ".dreg" || extension === ".data") return "data";
  if (extension === ".wbl") return "weibull";
  if (extension === ".217f") return "mil217f";
  if (extension === ".fmeca") return "fmeca";
  if (extension === ".lccpm") return "lccpm";
  if (extension === ".lcccm") return "lcccm";
  if (extension === ".spares") return "spares";
  return "data";
}

function parentOf(path: string) {
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
}

/**
 * Windows-style name check: two entries in the same folder may not differ only
 * by letter case. `ignore` lets a rename keep (or re-case) its own row.
 */
function siblingNameTaken(map: FileMap, parent: string, name: string, ignore?: string) {
  const prefix = parent ? `${parent}/` : "";
  const wanted = name.toLocaleLowerCase();
  for (const key of Object.keys(map)) {
    if (ignore && key === ignore) continue;
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    if (!rest || rest.includes("/")) continue;
    if (rest.toLocaleLowerCase() === wanted) return true;
  }
  return false;
}

function isStoredFile(value: unknown): value is StoredFile {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StoredFile>;
  return (candidate.kind === "dir" || candidate.kind === "file")
    && typeof candidate.modified === "string"
    && (candidate.kind === "dir" || typeof candidate.content === "string");
}

function sanitiseFileMap(value: unknown): FileMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: FileMap = {};
  for (const [path, entry] of Object.entries(value as Record<string, unknown>)) {
    if (isStoredFile(entry)) result[path] = entry;
  }
  return result;
}

async function loadFiles(accountId: string): Promise<FileMap> {
  return sanitiseFileMap(await readRecord<unknown>(rowKey("files", accountId)));
}

/** Atomic read-modify-write of one account's file map. */
async function updateFiles<T>(accountId: string, mutate: (map: FileMap) => T | Promise<T>): Promise<T> {
  let result!: T;
  await mutateRecord<FileMap>(rowKey("files", accountId), async current => {
    const map = sanitiseFileMap(current);
    result = await mutate(map);
    // Persist the file map itself; the caller's return value is not storage.
    return map;
  });
  return result;
}

function touchParents(map: FileMap, path: string, modified: string) {
  let parent = parentOf(path);
  while (parent) {
    const entry = map[parent];
    if (entry?.kind === "dir") map[parent] = { ...entry, modified };
    parent = parentOf(parent);
  }
}

function buildTree(map: FileMap): FileNode[] {
  const nodes = new Map<string, FileNode>();
  const roots: FileNode[] = [];
  for (const path of Object.keys(map).sort()) {
    const entry = map[path];
    if (!entry) continue;
    const segments = path.split("/");
    const name = segments[segments.length - 1];
    const node: FileNode = {
      name,
      path,
      type: entry.kind === "dir" ? (segments.length === 1 ? "project" : "folder") : fileType(name),
      modified: entry.modified,
      created: entry.created ?? entry.modified,
    };
    if (entry.kind === "file") node.size = byteLength(entry.content ?? "");
    else node.children = [];

    nodes.set(path, node);
    const parent = parentOf(path);
    const parentNode = parent ? nodes.get(parent) : null;
    if (parentNode?.children) parentNode.children.push(node);
    else roots.push(node);
  }
  sortNodes(roots);
  return roots;
}

function sortNodes(nodes: FileNode[]) {
  nodes.sort((first, second) => {
    const firstFolder = first.type === "project" || first.type === "folder";
    const secondFolder = second.type === "project" || second.type === "folder";
    if (firstFolder !== secondFolder) return firstFolder ? -1 : 1;
    return first.name.localeCompare(second.name, undefined, { sensitivity: "base", numeric: true });
  });
  for (const node of nodes) if (node.children) sortNodes(node.children);
}

const MAX_FILE_TREE_NODES = 5_000;

/** Bound one list response so a very large workspace cannot be exported in one call. */
function limitFileTree(roots: FileNode[], budget = MAX_FILE_TREE_NODES): { nodes: FileNode[]; truncated: boolean } {
  let remaining = budget;
  let truncated = false;
  const copy = (items: FileNode[]): FileNode[] => {
    const kept: FileNode[] = [];
    for (const item of items) {
      if (remaining <= 0) { truncated = true; break; }
      remaining -= 1;
      if (item.children) {
        const children = copy(item.children);
        kept.push({ ...item, children });
      } else {
        kept.push(item);
      }
    }
    return kept;
  };
  return { nodes: copy(roots), truncated };
}

function flattenFiles(nodes: FileNode[]): FileNode[] {
  const files: FileNode[] = [];
  const visit = (items: FileNode[]) => {
    for (const item of items) {
      if (item.children) visit(item.children);
      else files.push(item);
    }
  };
  visit(nodes);
  return files.sort((first, second) => second.modified.localeCompare(first.modified));
}

function storageStats(map: FileMap) {
  let projects = 0;
  let files = 0;
  let bytes = 0;
  for (const [path, entry] of Object.entries(map)) {
    if (entry.kind === "dir" && !path.includes("/")) projects += 1;
    if (entry.kind === "file") {
      files += 1;
      bytes += byteLength(entry.content ?? "");
    }
  }
  return { projects, files, bytes };
}

/* -------------------------------------------------------------------------- */
/* Profile and save locations                                                  */
/* -------------------------------------------------------------------------- */

type ProfileRecord = {
  displayName: string;
  avatarPreset: string | null;
  avatarDataUrl: string | null;
  updatedAt: string;
};

const MAX_PHOTO_BYTES = 5_000_000;
const PHOTO_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

async function loadProfile(accountId: string, username: string): Promise<ProfileRecord> {
  const stored = await readRecord<Partial<ProfileRecord>>(rowKey("profile", accountId));
  return {
    displayName: typeof stored?.displayName === "string" && stored.displayName.trim() ? stored.displayName : username,
    avatarPreset: typeof stored?.avatarPreset === "string" && stockAvatarPath(stored.avatarPreset) ? stored.avatarPreset : null,
    avatarDataUrl: typeof stored?.avatarDataUrl === "string" ? stored.avatarDataUrl : null,
    updatedAt: typeof stored?.updatedAt === "string" ? stored.updatedAt : new Date(0).toISOString(),
  };
}

function profileDto(user: StoredUser, profile: ProfileRecord) {
  const preset = profile.avatarPreset ? stockAvatarPath(profile.avatarPreset) : null;
  return {
    accountId: user.accountId,
    username: user.username,
    displayName: profile.displayName,
    ...(user.role === "admin" ? { role: "admin" as const } : {}),
    avatarUrl: preset ?? profile.avatarDataUrl,
    avatarPreset: profile.avatarPreset,
    hasPhoto: Boolean(preset || profile.avatarDataUrl),
    updatedAt: profile.updatedAt,
  };
}

type SaveLocations = { rbd: string | null; fta: string | null; weibull: string | null; mil217f: string | null; fmeca: string | null; lccpm: string | null; lcccm: string | null; spares: string | null };

function sanitiseSaveLocations(value: unknown): SaveLocations {
  const stored = (value && typeof value === "object" ? value : {}) as Partial<SaveLocations>;
  return {
    rbd: typeof stored.rbd === "string" ? stored.rbd : null,
    fta: typeof stored.fta === "string" ? stored.fta : null,
    weibull: typeof stored.weibull === "string" ? stored.weibull : null,
    mil217f: typeof stored.mil217f === "string" ? stored.mil217f : null,
    fmeca: typeof stored.fmeca === "string" ? stored.fmeca : null,
    lccpm: typeof stored.lccpm === "string" ? stored.lccpm : null,
    lcccm: typeof stored.lcccm === "string" ? stored.lcccm : null,
    spares: typeof stored.spares === "string" ? stored.spares : null,
  };
}

async function loadSaveLocations(accountId: string): Promise<SaveLocations> {
  return sanitiseSaveLocations(await readRecord<unknown>(rowKey("save-locations", accountId)));
}

/**
 * Keeps remembered save locations consistent when a document or folder is
 * renamed or removed. Without this a module would try to resume a file that no
 * longer exists and log a failed request on every open.
 */
async function rewriteSaveLocations(accountId: string, source: string, target: string | null) {
  const key = rowKey("save-locations", accountId);
  const current = await readRecord<unknown>(key);
  if (!current) return;
  const locations = sanitiseSaveLocations(current);
  let changed = false;
  for (const kind of Object.keys(locations) as (keyof SaveLocations)[]) {
    const value = locations[kind];
    if (!value || (value !== source && !value.startsWith(`${source}/`))) continue;
    changed = true;
    if (target) locations[kind] = `${target}${value.slice(source.length)}`;
    else delete locations[kind];
  }
  if (changed) await writeRecord(key, locations);
}

/* -------------------------------------------------------------------------- */
/* Endpoint implementations                                                    */
/* -------------------------------------------------------------------------- */

async function login(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 16_384) throw new ApiError(413, "Request body is too large.");
  const payload = await request.json().catch(() => null) as { username?: string; password?: string } | null;
  const username = (payload?.username ?? "").slice(0, 64);
  const password = (payload?.password ?? "").slice(0, 256);
  const key = username.trim().toLocaleLowerCase();

  try { enforceLoginLimit(key); }
  catch (error) {
    await recordActivity({
      action: "auth.login",
      status: "blocked",
      actor: actorFromLogin(username, { provider: "password" }),
      reason: "rate_limited",
      request,
      detail: { username },
    });
    throw error;
  }

  const user = await findUserByUsername(username);
  // Always run the PBKDF2 verifier, even for an unknown username, so a wrong
  // username and a wrong password take the same time. Without this the endpoint
  // is a username oracle (unknown users returned roughly ten times faster).
  const valid = await verifyHash(
    password,
    user?.passwordSalt ?? DUMMY_PASSWORD_SALT,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (!user || !user.active || !valid) {
    recordLoginFailure(key);
    const reason = !user ? "unknown_account" : !user.active ? "account_disabled" : user.provider ? "use_cloud_sign_in" : "invalid_password";
    await recordActivity({
      action: "auth.login",
      status: "failed",
      actor: actorFromLogin(username, user ? { accountId: user.accountId, username: user.username, role: user.role, provider: user.provider ?? "password" } : { provider: "password" }),
      reason,
      request,
      detail: { username },
    });
    throw new ApiError(401, "Incorrect username or password.");
  }

  // Ordinary accounts may only sign in through Google/Microsoft so a connected
  // Drive/OneDrive is always present. The built-in admin and test accounts are
  // the exception; their files go to the central rams.port905@gmail.com Drive.
  if (!centralFolderForUser(user)) {
    await recordActivity({
      action: "auth.login",
      status: "denied",
      actor: actorFromLogin(username, { accountId: user.accountId, username: user.username, role: user.role, provider: "password" }),
      reason: "cloud_drive_required",
      request,
      detail: { username, message: "Password login is not available for ordinary accounts." },
    });
    throw new ApiError(403, "Password sign-in is only available for the built-in admin and test accounts. Sign in with Google or Microsoft so your files are stored in your connected Drive or OneDrive.");
  }

  loginAttempts.delete(key);
  await appendAudit(user, "auth.login", "session", "success", request, { provider: "password", storage: centralFolderForUser(user) });
  const session = await createSessionToken({
    accountId: user.accountId,
    username: user.username,
    role: user.role,
    signedInAt: nowIso(),
  });
  await captureServerEvent(user.accountId, "server_auth_login_succeeded", { method: "password", role: user.role });
  return withSetCookies(json({
    user: user.role === "admin"
      ? { username: user.username, accountId: user.accountId, role: user.role }
      : { username: user.username, accountId: user.accountId },
  }, 200), [sessionCookie(session, request), csrfCookie(session, request)]);
}

type OAuthPending = { state: string; verifier: string; invitation?: string; provider: CloudProvider; connectAccountId?: string };
const OAUTH_COOKIE = "ramsport_oauth";

function redirect(path: string, request: Request, cookie?: string) {
  return new Response(null, { status: 302, headers: { location: new URL(path, request.url).toString(), "x-robots-tag": ROBOTS_HEADER, ...(cookie ? { "set-cookie": cookie } : {}) } });
}

async function startCloudLogin(request: Request, provider: CloudProvider, connectUser?: StoredUser): Promise<Response> {
  if (!oauthConfigured(provider)) {
    await recordActivity({ action: "auth.cloud-login", status: "failed", provider, reason: "provider_not_configured", request });
    return redirect(`/login?error=${encodeURIComponent(`${provider === "google" ? "Google" : "Microsoft"} sign-in is not available yet. Please contact the administrator.`)}`, request);
  }
  const invitationToken = new URL(request.url).searchParams.get("invite");
  const invitation = invitationToken ? await validateInvitation(invitationToken) : null;
  if (invitation?.provider && invitation.provider !== provider) {
    await recordActivity({ action: "auth.cloud-login", status: "denied", provider, reason: "provider_mismatch", request, detail: { invitedProvider: invitation.provider } });
    throw new ApiError(403, `This email account uses ${invitation.provider === "google" ? "Google Drive" : "Microsoft OneDrive"}.`);
  }
  const state = randomBytes(24).toString("base64url"), verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const pending: OAuthPending = { state, verifier, ...(invitation ? { invitation: invitationToken! } : {}), ...(connectUser ? { connectAccountId: connectUser.accountId } : {}), provider };
  return new Response(null, { status: 302, headers: { location: authoriseUrl(request, provider, state, challenge), "x-robots-tag": ROBOTS_HEADER, "set-cookie": transientCookie(OAUTH_COOKIE, Buffer.from(JSON.stringify(pending)).toString("base64url"), request) } });
}

async function finishCloudLogin(request: Request, provider: CloudProvider): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const failure = query.get("error");
  if (failure) {
    await recordActivity({ action: "auth.cloud-login", status: "failed", provider, reason: "cancelled", request, detail: { error: failure.slice(0, 200) } });
    return redirect(`/login?error=${encodeURIComponent("Cloud sign-in was cancelled.")}`, request);
  }
  const raw = readCookie(request, OAUTH_COOKIE); let pending: OAuthPending | null = null;
  try { pending = raw ? JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as OAuthPending : null; } catch { pending = null; }
  if (!pending || pending.provider !== provider || pending.state !== query.get("state") || !query.get("code")) {
    await recordActivity({ action: "auth.cloud-login", status: "failed", provider, reason: "invalid_state", request });
    throw new ApiError(403, "The sign-in request has expired. Please start again from the login page.");
  }
  let tokens: Awaited<ReturnType<typeof exchangeCode>>;
  let selectedEmail: string;
  try {
    tokens = await exchangeCode(request, provider, query.get("code")!, pending.verifier);
    // Resolve and authorize the identity before touching Drive/OneDrive or
    // creating a RAMSport session. Unapproved users should never reach the
    // folder-provisioning step or see a post-login access failure.
    selectedEmail = await cloudAccountEmail(provider, tokens.accessToken);
  } catch (error) {
    await recordActivity({
      action: "auth.cloud-login",
      status: "failed",
      provider,
      reason: "oauth_exchange_failed",
      request,
      detail: { message: error instanceof Error ? error.message.slice(0, 300) : "Cloud authorization failed." },
    });
    throw error;
  }
  if (!pending.connectAccountId && !await isSubscriberAuthorized(selectedEmail)) {
    await recordActivity({
      action: "auth.cloud-login",
      status: "denied",
      provider,
      actor: actorFromLogin(selectedEmail, { provider }),
      reason: "not_authorized",
      resource: selectedEmail,
      request,
      detail: { email: selectedEmail, message: "Email is not an approved RAMSport subscriber." },
    });
    return redirect(`/unauthorized?email=${encodeURIComponent(selectedEmail)}`, request);
  }
  let connection: CloudConnection;
  try { connection = await cloudIdentity(provider, tokens); }
  catch (error) {
    await recordActivity({
      action: "auth.cloud-login",
      status: "failed",
      provider,
      actor: actorFromLogin(selectedEmail, { provider }),
      reason: "cloud_connection_failed",
      request,
      detail: { message: error instanceof Error ? error.message.slice(0, 300) : "Cloud connection failed." },
    });
    throw error;
  }
  if (pending.connectAccountId) {
    const user = await requireUser(request);
    if (user.accountId !== pending.connectAccountId || user.provider) {
      await recordActivity({ action: "cloud.connect", status: "denied", actor: actorFromUser(user), provider, reason: "invalid_connect_request", request });
      throw new ApiError(403, "This cloud connection request is no longer valid.");
    }
    await saveCloudConnection(user.accountId, connection);
    for (const folder of ["Projects", "Autosave"]) { try { await createCloudFolder(connection, folder); } catch { /* Existing folders are expected on reconnect. */ } }
    await appendAudit(user, "cloud.connect", provider, "success", request, { email: connection.email, provider });
    return redirect("/dashboard", request);
  }
  if (!await isSubscriberAuthorized(connection.email)) {
    await recordActivity({
      action: "auth.cloud-login",
      status: "denied",
      provider,
      actor: actorFromLogin(connection.email, { provider }),
      reason: "not_authorized",
      resource: connection.email,
      request,
      detail: { email: connection.email, message: "Email is not an approved RAMSport subscriber." },
    });
    return redirect(`/unauthorized?email=${encodeURIComponent(connection.email)}`, request);
  }
  const user = await upsertCloudUser(connection.email, provider, await subscriberModules(connection.email)); await saveCloudConnection(user.accountId, connection);
  for (const folder of ["Projects", "Autosave"]) { try { await createCloudFolder(connection, folder); } catch { /* Existing folders are expected on reconnect. */ } }
  if (pending.invitation && await validateInvitation(pending.invitation, connection.email)) await acceptInvitation(pending.invitation);
  await appendAudit(user, "auth.cloud-login", provider, "success", request, { email: connection.email, provider, rootId: connection.rootId });
  const session = await createSessionToken({ accountId: user.accountId, username: user.username, role: user.role, signedInAt: nowIso() });
  await captureServerEvent(user.accountId, "server_auth_login_succeeded", { method: provider, role: user.role });
  return withSetCookies(new Response(null, { status: 302, headers: { location: new URL("/dashboard?tab-session=activate", request.url).toString(), "x-robots-tag": ROBOTS_HEADER } }), [sessionCookie(session, request), csrfCookie(session, request)]);
}

/** Splits a comma/space separated list into validated, de-duplicated emails. */
function parseEmails(value: unknown, fallback?: string): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[\s,;]+/) : [];
  const candidates = [fallback ?? "", ...raw].map(item => String(item).trim()).filter(Boolean);
  const unique: string[] = [];
  for (const candidate of candidates) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) throw badRequest(`"${candidate}" is not a valid email address.`);
    const key = candidate.toLowerCase();
    if (!unique.includes(key)) unique.push(key);
  }
  return unique;
}

function approvalMessage(name: string, inviteUrl: string, expiresAt: string): string {
  const expiry = new Date(expiresAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  return [
    `Hello${name ? ` ${name}` : ""},`,
    "",
    "Your email address has been approved for RAMSport.",
    "",
    "Confirm your access and create your account with this one-time link:",
    inviteUrl,
    "",
    `The link expires on ${expiry}.`,
    "",
    "Clicking the link opens Google or Microsoft sign-in. Sign in with this same email address and grant RAMSport access to a RAMSport folder in your own Drive or OneDrive, where your project files are stored.",
    "",
    "If you were not expecting this email, please ignore it or contact rams.port905@gmail.com.",
    "",
    "RAMSport",
  ].join("\n");
}

type EnquiryGrant = { email: string; inviteUrl: string | null; expiresAt: string | null; emailSent: boolean; error: string | null };

/**
 * Authorises each email, issues a fresh one-time invitation and emails the
 * confirmation link. A failed delivery is reported per address so the
 * administrator can share the link manually.
 */
async function grantEnquiryAccess(request: Request, user: StoredUser, enquiry: ContactEnquiry, emails: string[]): Promise<EnquiryGrant[]> {
  const results: EnquiryGrant[] = [];
  const defaultExpiry = new Date(); defaultExpiry.setMonth(defaultExpiry.getMonth() + 1);
  for (const email of emails) {
    try {
      const { invitation, token } = await createInvitation(email, user.username, defaultExpiry.toISOString());
      const providerQuery = invitation.provider ? `&provider=${invitation.provider}` : "";
      const inviteUrl = new URL(`/login?invite=${encodeURIComponent(token)}${providerQuery}`, request.url).toString();
      let emailSent = false;
      let error: string | null = null;
      if (mailConfigured()) {
        try {
          await sendMail(email, "Your RAMSport access is approved", approvalMessage(enquiry.name, inviteUrl, invitation.expiresAt));
          emailSent = true;
        } catch (issue) {
          error = issue instanceof Error ? issue.message : "The approval email could not be sent.";
        }
      } else {
        error = "Email delivery is not configured. Share the invite link manually.";
      }
      results.push({ email, inviteUrl, expiresAt: invitation.expiresAt, emailSent, error });
      await appendAudit(user, "subscriber.authorize", email, "success", request, { invitedBy: user.username });
    } catch (issue) {
      results.push({ email, inviteUrl: null, expiresAt: null, emailSent: false, error: issue instanceof Error ? issue.message : "Access could not be authorized." });
    }
  }
  return results;
}

async function approveEnquiry(request: Request, user: StoredUser, id: string): Promise<Response> {
  const payload = await request.json().catch(() => null) as { emails?: unknown; expiresAt?: string } | null;
  const enquiries = await readRecord<ContactEnquiry[]>("contact-enquiries") ?? [];
  let enquiry = enquiries.find(item => item.id === id);
  if (!enquiry) {
    const remote = (await listSupabaseAccessRequests()).find(item => item.id === id);
    if (remote) enquiry = { id: remote.id, name: remote.name, organisation: remote.organisation, email: remote.email, query: remote.reason, createdAt: remote.created_at, status: remote.status === "pending" ? "new" : remote.status, approvedEmails: remote.status === "approved" ? [remote.email] : [] };
  }
  if (!enquiry) throw new ApiError(404, "That enquiry no longer exists.");
  const emails = parseEmails(payload?.emails, enquiry.email);
  const results = await grantEnquiryAccess(request, user, enquiry, emails);
  if (supabaseConfigured()) await approveSupabaseAccessRequest(enquiry.email, user.username);
  const approvedEmails = results.filter(result => result.inviteUrl).map(result => result.email);
  if (!approvedEmails.length) throw new ApiError(502, results[0]?.error || "The access email could not be sent.");

  const now = nowIso();
  let updated: ContactEnquiry | null = null;
  await mutateRecord<ContactEnquiry[]>("contact-enquiries", current => (Array.isArray(current) ? current as ContactEnquiry[] : []).map(item => {
    if (item.id !== id) return item;
    updated = {
      ...item,
      status: "approved",
      approvedEmails: Array.from(new Set([...(item.approvedEmails ?? []), ...approvedEmails])),
      approvedAt: now,
      approvedBy: user.username,
    };
    return updated;
  }));
  if (!updated) updated = { ...enquiry, status: "approved", approvedEmails, approvedAt: now, approvedBy: user.username };
  await appendAudit(user, "enquiry.approve", id, "success", request, { approvedEmails });
  return json({ ok: true, enquiry: updated, results }, 201);
}

async function rejectEnquiry(request: Request, user: StoredUser, id: string): Promise<Response> {
  await request.json().catch(() => null);
  const now = nowIso();
  let updated: ContactEnquiry | null = null;
  let found = false;
  await mutateRecord<ContactEnquiry[]>("contact-enquiries", current => (Array.isArray(current) ? current as ContactEnquiry[] : []).map(item => {
    if (item.id !== id) return item;
    found = true;
    updated = { ...item, status: "rejected", rejectedAt: now, rejectedBy: user.username };
    return updated;
  }));
  if (!found) {
    const remote = (await listSupabaseAccessRequests()).find(item => item.id === id);
    if (!remote) throw new ApiError(404, "That enquiry no longer exists.");
    updated = { id: remote.id, name: remote.name, organisation: remote.organisation, email: remote.email, query: remote.reason, createdAt: remote.created_at, status: "rejected" };
  }
  if (updated) await rejectSupabaseAccessRequest(updated.email, user.username);
  await appendAudit(user, "enquiry.reject", id, "success", request, { email: updated?.email });
  return json({ ok: true, enquiry: updated });
}

async function resendEnquiryInvites(request: Request, user: StoredUser, id: string): Promise<Response> {
  const payload = await request.json().catch(() => null) as { emails?: unknown } | null;
  const enquiries = await readRecord<ContactEnquiry[]>("contact-enquiries") ?? [];
  const enquiry = enquiries.find(item => item.id === id);
  if (!enquiry) throw new ApiError(404, "That enquiry no longer exists.");
  const targets = payload?.emails
    ? parseEmails(payload.emails)
    : Array.from(new Set([enquiry.email, ...(enquiry.approvedEmails ?? [])]));
  if (!targets.length) throw badRequest("There is no approved email to send to.");
  const results = await grantEnquiryAccess(request, user, enquiry, targets);
  return json({ ok: true, results });
}

async function replyToEnquiry(request: Request, user: StoredUser, id: string): Promise<Response> {
  const payload = await request.json().catch(() => null) as { message?: unknown } | null;
  const body = String(payload?.message ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) throw badRequest("Write a reply before sending.");
  if (body.length > 10_000) throw badRequest("Keep replies under 10,000 characters.");

  const enquiries = await readRecord<ContactEnquiry[]>("contact-enquiries") ?? [];
  let enquiry = enquiries.find(item => item.id === id);
  if (!enquiry) {
    const remote = (await listSupabaseAccessRequests()).find(item => item.id === id);
    if (remote) enquiry = { id: remote.id, name: remote.name, organisation: remote.organisation, email: remote.email, query: remote.reason, createdAt: remote.created_at, status: remote.status === "pending" ? "new" : remote.status, approvedEmails: remote.status === "approved" ? [remote.email] : [] };
  }
  if (!enquiry) throw new ApiError(404, "That enquiry no longer exists.");
  const target = enquiry;
  if (!mailConfigured()) throw new ApiError(503, "Email delivery is not configured. Set up the shared mailbox before sending replies.");

  const existingReplies = Array.isArray(target.replies) ? target.replies : [];
  const referenceIds = [target.confirmationMessageId, ...existingReplies.map(reply => reply.messageId)].filter((value): value is string => Boolean(value));
  const inReplyTo = referenceIds.at(-1);
  const subject = "Re: Your RAMSport enquiry";
  const sentAt = nowIso();
  const messageId = newMessageId();
  const originalDate = new Date(target.createdAt);
  const quoted = target.query.split("\n").map(line => `> ${line}`).join("\n");
  const dateLabel = Number.isNaN(originalDate.getTime()) ? target.createdAt : originalDate.toUTCString();
  const text = `${body}\n\nOn ${dateLabel}, ${target.name} wrote:\n${quoted}`;

  try {
    await sendMail(target.email, subject, text, undefined, {
      messageId,
      ...(inReplyTo ? { inReplyTo } : {}),
      ...(referenceIds.length ? { references: referenceIds } : {}),
    });
  } catch (issue) {
    throw new ApiError(502, issue instanceof Error ? `The reply could not be sent: ${issue.message}` : "The reply could not be sent.");
  }

  const reply: ContactEnquiryReply = { id: randomBytes(12).toString("hex"), body, subject, messageId, sentAt, sentBy: user.username };
  let saved: ContactEnquiry | null = null;
  await mutateRecord<ContactEnquiry[]>("contact-enquiries", current => {
    const list = Array.isArray(current) ? current as ContactEnquiry[] : [];
    const existing = list.find(item => item.id === id);
    if (existing) {
      saved = { ...existing, replies: [...(Array.isArray(existing.replies) ? existing.replies : []), reply] };
      return list.map(item => item.id === id ? saved! : item);
    }
    saved = { ...target, replies: [...existingReplies, reply] };
    return [...list, saved].slice(-500);
  });
  const updated = saved ?? { ...target, replies: [...existingReplies, reply] };
  await appendAudit(user, "enquiry.reply", id, "success", request, { subject });
  return json({ ok: true, enquiry: updated, reply }, 201);
}

async function sendInvitation(request: Request, user: StoredUser): Promise<Response> {
  const payload = await request.json().catch(() => null) as { email?: string; expiresAt?: string; modules?: unknown } | null;
  const email = String(payload?.email ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest("Enter a valid subscriber email address.");
  const { invitation, token } = await createInvitation(email, user.username, payload?.expiresAt);
  const providerQuery = invitation.provider ? `&provider=${invitation.provider}` : "";
  const inviteUrl = new URL(`/login?invite=${encodeURIComponent(token)}${providerQuery}`, request.url).toString();
  let emailSent = false;
  if (mailConfigured()) {
    try {
      await sendMail(invitation.email, "Your RAMSport access is approved", approvalMessage("", inviteUrl, invitation.expiresAt));
      emailSent = true;
    } catch { /* The link is returned so the administrator can share it. */ }
  }
  await appendAudit(user, "subscriber.invite", email, "success", request, { provider: invitation.provider, expiresAt: invitation.expiresAt });
  return json({ ok: true, email: invitation.email, provider: invitation.provider, expiresAt: invitation.expiresAt, inviteUrl, emailSent });
}

async function manageSubscriber(request: Request, user: StoredUser): Promise<Response> {
  const payload = await request.json().catch(() => null) as { email?: string; expiresAt?: string; modules?: unknown } | null;
  const email = String(payload?.email ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest("Enter a valid subscriber email address.");
  if (request.method === "DELETE") {
    await revokeSubscriber(email);
    await updateUsers(users => { const existing = users.find(candidate => candidate.usernameKey === email.toLowerCase() && candidate.provider); if (existing) existing.active = false; });
    await appendAudit(user, "subscriber.revoke", email, "success", request);
    return json({ ok: true });
  }
  if (request.method === "PATCH") {
    const modules = Array.isArray(payload?.modules) ? payload.modules.filter(value => typeof value === "string") as string[] : [];
    try { const access = await updateSubscriberAccess(email, modules, payload?.expiresAt); await appendAudit(user, "subscriber.update", email, "success", request, { modules, expiresAt: access.expiresAt }); return json({ access }); }
    catch (error) { throw badRequest(error instanceof Error ? error.message : "Subscriber access could not be updated."); }
  }
  const modules = Array.isArray(payload?.modules) ? payload.modules.filter(value => typeof value === "string") as string[] : undefined;
  let created;
  try { created = await createInvitation(email, user.username, payload?.expiresAt, modules); } catch (error) { throw badRequest(error instanceof Error ? error.message : "Access could not be authorized."); }
  const { access, invitation, token } = created;
  const providerQuery = invitation.provider ? `&provider=${invitation.provider}` : "";
  const inviteUrl = new URL(`/login?invite=${encodeURIComponent(token)}${providerQuery}`, request.url).toString();
  let emailSent = false;
  let deliveryError: string | undefined;
  if (mailConfigured()) { try { await sendMail(access.email, "Your RAMSport access is approved", approvalMessage("", inviteUrl, invitation.expiresAt)); emailSent = true; } catch (error) { deliveryError = error instanceof Error ? error.message : "The configured mail provider rejected the message."; } }
  else deliveryError = "Email delivery is not configured.";
  await appendAudit(user, "subscriber.authorize", email, "success", request, { expiresAt: access.expiresAt });
  return json({ access, inviteUrl, expiresAt: invitation.expiresAt, emailSent, ...(deliveryError ? { deliveryError } : {}) }, 201);
}

async function logout(request: Request, user: StoredUser): Promise<Response> {
  await appendAudit(user, "auth.logout", "session", "success", request);
  await captureServerEvent(user.accountId, "server_auth_logout", { role: user.role });
  return withSetCookies(json({ ok: true }, 200), [clearSessionCookie(request), clearCsrfCookie(request)]);
}

/**
 * Modules an account may open. Accounts without a stored allow-list (the
 * built-in development/test logins) keep the complete engineering set, which
 * is also what `/api/auth/session` reports for them. An explicit empty list
 * still denies every module.
 */
function allowedModules(user: StoredUser): readonly string[] {
  return user.modules ?? ENGINEERING_MODULES;
}

function requiredModuleForPath(path: string) {
  const module = ({ "/rbd": "rbd", "/fta": "fta", "/weibull": "weibull", "/mil-std-217f": "mil-std-217f", "/fmeca": "fmeca", "/lcc-pm": "lcc-pm", "/lcc-cm": "lcc-cm", "/spare-parts": "spare-parts" } as Record<string, string>)[path];
  if (module) return module;
  if (path === "/rbd/calculate") return "rbd";
  if (path === "/fta/calculate") return "fta";
  if (path === "/calculate/fmeca") return "fmeca";
  if (path === "/calculate/lcc-pm") return "lcc-pm";
  if (path === "/calculate/lcc-cm") return "lcc-cm";
  if (path === "/calculate/spares") return "spare-parts";
  if (path === "/calculate/weibull" || path === "/weibull/material-life") return "weibull";
  if (path === "/calculate/mil217f") return "mil-std-217f";
  if (path === "/bootstrap/weibull") return "weibull";
  if (path === "/bootstrap/mil217f" || path === "/bootstrap/mil-std-217f") return "mil-std-217f";
  if (path === "/bootstrap/fmeca") return "fmeca";
  if (path === "/bootstrap/lcc-pm") return "lcc-pm";
  if (path === "/bootstrap/lcc-cm") return "lcc-cm";
  if (path === "/bootstrap/spares" || path === "/bootstrap/spare-parts") return "spare-parts";
  return undefined;
}

const MAX_TRACKER_USERS = 200;
const MAX_TRACKER_EVENTS = 200;

async function tracker(request: Request, actor: StoredUser): Promise<Response> {
  const users = (await loadUsers()).slice(0, MAX_TRACKER_USERS);
  const activity: Array<AuditRecord & { username: string; email?: string }> = [];
  const remoteLogs = await listSupabaseActivityLogs(MAX_TRACKER_EVENTS).catch(() => null);
  if (remoteLogs && remoteLogs.length) {
    for (const row of remoteLogs) {
      activity.push({
        at: row.created_at,
        actorId: row.actor_account_id ?? "",
        action: row.action,
        resource: row.resource,
        outcome: row.status,
        ...(row.ip ? { ip: row.ip } : {}),
        ...(row.user_agent ? { userAgent: row.user_agent } : {}),
        ...(row.device ? { device: row.device } : {}),
        username: row.actor_username || row.actor_email || "(unknown)",
        ...(row.actor_email ? { email: row.actor_email } : {}),
      });
    }
  } else {
    for (const user of users) {
      const records = (await readRecord<AuditRecord[]>(rowKey("audit", user.accountId)) ?? []).slice(-MAX_TRACKER_EVENTS);
      for (const record of records) activity.push({ ...record, username: user.username });
    }
  }
  activity.sort((a, b) => b.at.localeCompare(a.at));
  const now = Date.now();
  const events = activity.slice(0, MAX_TRACKER_EVENTS);
  const fileEvents = events.filter(event => /^(project\.(create|document\.create|folder\.create|save|rename|delete))$/.test(event.action));
  const lastLogin = events.find(event => (event.action === "auth.login" || event.action === "auth.cloud-login") && event.outcome === "success");
  return json({
    generatedAt: new Date().toISOString(),
    application: { status: "operational", checkedAt: new Date().toISOString(), storage: storageDescription(), uptimeSeconds: Math.round(process.uptime()) },
    users: users.map(user => ({ accountId: user.accountId, username: user.username, role: user.role, createdAt: user.createdAt, activityCount: events.filter(event => event.actorId === user.accountId).length, saves: events.filter(event => event.actorId === user.accountId && event.action === "project.save").length, files: events.filter(event => event.actorId === user.accountId && /^(project\.(create|document\.create|folder\.create))$/.test(event.action)).length, lastActivity: events.find(event => event.actorId === user.accountId)?.at ?? null })),
    activity: events,
    summary: { totalEvents: events.length, fileEvents: fileEvents.length, saves: events.filter(event => event.action === "project.save").length, failedLogins: events.filter(event => event.action.startsWith("auth.") && event.outcome !== "success").length, activeLast24Hours: new Set(events.filter(event => now - new Date(event.at).getTime() < 86_400_000).map(event => event.actorId)).size, lastLogin: lastLogin ? { username: lastLogin.username, at: lastLogin.at, device: lastLogin.device, ip: lastLogin.ip } : null },
    subscription: { status: "review-required", message: "Configure subscription expiry monitoring when organisation subscription dates are connected." },
    viewer: actor.username,
  });
}

/** Central Drive storage for built-in admin/test; personal cloud for everyone else. */
async function storageConnectionForUser(user: StoredUser): Promise<CloudConnection | null> {
  const centralFolder = centralFolderForUser(user);
  if (centralFolder) return loadCentralConnection(centralFolder);
  return loadCloudConnection(user.accountId);
}

async function requireCloudStorage(user: StoredUser): Promise<CloudConnection> {
  let connection: CloudConnection | null;
  try { connection = await storageConnectionForUser(user); }
  catch (error) {
    if (error instanceof CentralDriveConfigError) throw new ApiError(503, error.message);
    throw error;
  }
  if (!connection) throw new ApiError(409, "Connect Google Drive or OneDrive before saving project files.");
  return connection;
}

async function listFiles(user: StoredUser): Promise<Response> {
  let connection: CloudConnection | null;
  try { connection = await storageConnectionForUser(user); }
  catch (error) {
    if (error instanceof CentralDriveConfigError) throw new ApiError(503, error.message);
    throw error;
  }
  if (!connection) return json({ storage: "unconnected", root: "project", entries: [], recent: [], stats: { projects: 0, files: 0, bytes: 0 } });
  const map = await listCloudFiles(connection);
  const fullTree = buildTree(map);
  const recent = flattenFiles(fullTree).slice(0, 12);
  const { nodes: entries, truncated } = limitFileTree(fullTree);
  if (truncated) recent.splice(12);
  return json({ storage: connection.provider, root: "project", entries, recent, stats: storageStats(map), ...(truncated ? { truncated: true } : {}) });
}

async function createEntry(request: Request, user: StoredUser): Promise<Response> {
  const accountId = user.accountId;
  const payload = await request.json().catch(() => null) as { action?: string; name?: string; parent?: string; kind?: string } | null;
  const action = payload?.action ?? "";
  const now = nowIso();
  const cloud = await requireCloudStorage(user);
  if (cloud) {
    let relativePath = "";
    let auditAction = "";
    if (action === "create-project") { relativePath = `Projects/${safeName(payload?.name)}`; await createCloudFolder(cloud, relativePath); auditAction = "project.create"; }
    else if (action === "create-folder") { relativePath = `${normalisePath(payload?.parent).path}/${safeName(payload?.name)}`; await createCloudFolder(cloud, relativePath); auditAction = "project.folder.create"; }
    else if (action === "create-document") {
      const kind = DOCUMENT_KINDS.find(item => item.kind === payload?.kind); if (!kind) throw badRequest("Choose a RAMSport document type.");
      relativePath = `${normalisePath(payload?.parent).path}/${withDocumentExtension(payload?.name ?? "", kind.kind)}`;
      await writeCloudFile(cloud, relativePath, `${JSON.stringify(DOCUMENT_TEMPLATES[kind.kind])}\n`);
      auditAction = "project.document.create";
    } else throw badRequest("Unsupported storage action.");
    await appendAudit(user, auditAction, relativePath, "success", request, { kind: auditAction, storage: cloud.centralFolder ? `central:${cloud.centralFolder}` : cloud.provider, provider: cloud.provider });
    return json({ ok: true, relativePath }, 201);
  }

  const created = await updateFiles<{ relativePath: string; audit: string }>(accountId, map => {
    if (action === "create-project") {
      const name = safeName(payload?.name);
      if (siblingNameTaken(map, "", name)) throw new ApiError(409, "A project with that name already exists.");
      // A project is just a folder. The user creates the documents and
      // sub-folders they need from the file manager, like in Explorer.
      map[name] = { kind: "dir", modified: now, created: now };
      return { relativePath: name, audit: "project.create" };
    }

    if (action === "create-document") {
      const parent = normalisePath(payload?.parent).path;
      if (map[parent]?.kind !== "dir") throw badRequest("Choose an existing folder for the new file.");
      const requestedKind = DOCUMENT_KINDS.find(entry => entry.kind === payload?.kind);
      if (!requestedKind) throw badRequest("Choose a RAMSport document type.");
      const fileName = withDocumentExtension(payload?.name ?? "", requestedKind.kind);
      if (!fileName) throw badRequest("Enter a file name.");
      const target = normalisePath(`${parent}/${fileName}`).path;
      if (siblingNameTaken(map, parent, fileName)) throw new ApiError(409, "A file or folder with that name already exists.");
      map[target] = {
        kind: "file",
        modified: now,
        created: now,
        content: `${JSON.stringify(DOCUMENT_TEMPLATES[requestedKind.kind])}\n`,
      };
      touchParents(map, target, now);
      return { relativePath: target, audit: "project.document.create" };
    }

    if (action === "create-folder") {
      const parent = normalisePath(payload?.parent).path;
      if (map[parent]?.kind !== "dir") throw badRequest("The parent folder no longer exists.");
      const name = safeName(payload?.name);
      const target = `${parent}/${name}`;
      if (siblingNameTaken(map, parent, name)) throw new ApiError(409, "A file or folder with that name already exists.");
      map[target] = { kind: "dir", modified: now, created: now };
      touchParents(map, target, now);
      return { relativePath: target, audit: "project.folder.create" };
    }

    throw badRequest("Unsupported storage action.");
  });

  await appendAudit(user, created.audit, created.relativePath, "success", request, { kind: created.audit, storage: "local" });
  return json({ ok: true, relativePath: created.relativePath }, 201);
}

async function renameEntry(request: Request, user: StoredUser): Promise<Response> {
  const accountId = user.accountId;
  const payload = await request.json().catch(() => null) as { path?: string; name?: string } | null;
  const now = nowIso();
  const source = normalisePath(payload?.path).path;
  const cloud = await requireCloudStorage(user);
  if (cloud) {
    let name = safeName(payload?.name); if (extensionOf(source) && !extensionOf(name)) name += extensionOf(source);
    await renameCloudEntry(cloud, source, name); const target = `${parentOf(source) ? `${parentOf(source)}/` : ""}${name}`;
    await appendAudit(user, "project.rename", target, "success", request, { from: source, to: target, storage: cloud.centralFolder ? `central:${cloud.centralFolder}` : cloud.provider, provider: cloud.provider });
    await rewriteSaveLocations(accountId, source, target); return json({ ok: true, relativePath: target });
  }

  const target = await updateFiles<string>(accountId, map => {
    const entry = map[source];
    if (!entry) throw new ApiError(404, "That file or folder no longer exists.");

    let name = safeName(payload?.name);
    if (entry.kind === "file") {
      const originalExtension = extensionOf(source);
      const requestedExtension = extensionOf(name);
      if (!requestedExtension) name += originalExtension;
      else if (requestedExtension.toLocaleLowerCase() !== originalExtension.toLocaleLowerCase()) {
        throw badRequest(`Keep the ${originalExtension} file extension when renaming this document.`);
      }
    }

    const parent = parentOf(source);
    const renamed = parent ? `${parent}/${name}` : name;
    if (renamed === source) return source;
    if (siblingNameTaken(map, parent, name, source)) throw new ApiError(409, "A file or folder with that name already exists.");

    for (const key of Object.keys(map)) {
      if (key !== source && !key.startsWith(`${source}/`)) continue;
      map[`${renamed}${key.slice(source.length)}`] = map[key];
      delete map[key];
    }
    touchParents(map, renamed, now);
    return renamed;
  });

  await appendAudit(user, "project.rename", target, "success", request, { from: source, to: target, storage: "local" });
  if (target !== source) await rewriteSaveLocations(accountId, source, target);
  return json({ ok: true, relativePath: target });
}

async function deleteEntry(request: Request, user: StoredUser): Promise<Response> {
  const accountId = user.accountId;
  const source = normalisePath(new URL(request.url).searchParams.get("path")).path;
  const cloud = await requireCloudStorage(user);
  if (cloud) {
    await deleteCloudEntry(cloud, source);
    await appendAudit(user, "project.delete", source, "success", request, { path: source, storage: cloud.centralFolder ? `central:${cloud.centralFolder}` : cloud.provider, provider: cloud.provider });
    await rewriteSaveLocations(accountId, source, null);
    return json({ ok: true, relativePath: source });
  }

  await updateFiles(accountId, map => {
    if (!map[source]) throw new ApiError(404, "That file or folder no longer exists.");
    for (const key of Object.keys(map)) {
      if (key === source || key.startsWith(`${source}/`)) delete map[key];
    }
    touchParents(map, source, nowIso());
  });

  await appendAudit(user, "project.delete", source, "success", request, { path: source, storage: "local" });
  await rewriteSaveLocations(accountId, source, null);
  return json({ ok: true, relativePath: source });
}

async function readDocument(request: Request, user: StoredUser): Promise<Response> {
  const accountId = user.accountId;
  const path = normalisePath(new URL(request.url).searchParams.get("path")).path;
  const cloud = await requireCloudStorage(user);
  if (cloud) {
    const file = await readCloudFile(cloud, path); if (byteLength(file.content) > MAX_DOCUMENT_BYTES) throw badRequest("This cloud document is too large to open.");
    let data: unknown = null; try { data = file.content.trim() ? JSON.parse(file.content) : null; } catch { data = null; }
    await appendAudit(user, "project.open", path, "success", request, { path, size: byteLength(file.content), storage: cloud.centralFolder ? `central:${cloud.centralFolder}` : cloud.provider, provider: cloud.provider });
    return json({ path, data, modified: file.modified, size: byteLength(file.content), storage: cloud.provider });
  }
  const map = await loadFiles(accountId);
  const entry = map[path];
  if (!entry || entry.kind !== "file") throw new ApiError(404, "That document no longer exists.");

  const content = entry.content ?? "";
  if (byteLength(content) > MAX_DOCUMENT_BYTES) throw badRequest("This document is too large to open.");
  let data: unknown = null;
  if (content.trim()) {
    try {
      data = JSON.parse(content);
    } catch {
      data = null;
    }
  }
  await appendAudit(user, "project.open", path, "success", request, { path, size: byteLength(content), storage: "local" });
  return json({ path, data, modified: entry.modified, size: byteLength(content) });
}

async function writeDocument(request: Request, user: StoredUser): Promise<Response> {
  const accountId = user.accountId;
  const payload = await request.json().catch(() => null) as { path?: string; data?: unknown } | null;
  const path = normalisePath(payload?.path).path;
  const extension = extensionOf(path).toLocaleLowerCase();
  if (!SAFE_EXTENSIONS.has(extension)) throw badRequest("Only RAMSport document files can be saved here.");

  const value = payload?.data;
  const text = `${JSON.stringify(value === undefined || value === null ? {} : value)}\n`;
  if (byteLength(text) > MAX_DOCUMENT_BYTES) throw badRequest("This document is too large to save.");

  const now = nowIso();
  const cloud = await requireCloudStorage(user);
  if (cloud) {
    await writeCloudFile(cloud, path, text);
    await appendAudit(user, "project.save", path, "success", request, { path, size: byteLength(text), storage: cloud.centralFolder ? `central:${cloud.centralFolder}` : cloud.provider, provider: cloud.provider });
    return json({ ok: true, path, modified: now, size: byteLength(text), storage: cloud.provider });
  }
  await updateFiles(accountId, map => {
    const parent = parentOf(path);
    if (!parent || map[parent]?.kind !== "dir") throw badRequest("The folder no longer exists.");
    map[path] = { kind: "file", modified: now, created: map[path]?.created ?? now, content: text };
    touchParents(map, path, now);
  });
  await appendAudit(user, "project.save", path, "success", request, { path, size: byteLength(text), storage: "local" });

  return json({ ok: true, path, modified: now, size: byteLength(text) });
}

async function getProfile(user: StoredUser): Promise<Response> {
  return json(profileDto(user, await loadProfile(user.accountId, user.username)));
}

async function saveProfile(request: Request, user: StoredUser): Promise<Response> {
  const form = await request.formData();
  const current = await loadProfile(user.accountId, user.username);

  const requestedName = String(form.get("displayName") ?? "").trim();
  const displayName = (requestedName || user.username).slice(0, 80);
  if (!displayName) throw badRequest("Enter a display name.");

  const removePhoto = String(form.get("removePhoto") ?? "") === "true";
  const requestedPreset = String(form.get("avatarPreset") ?? "").trim();
  const preset = stockAvatarPath(requestedPreset) ? requestedPreset : null;
  const image = form.get("image");

  let avatarPreset = removePhoto ? null : current.avatarPreset;
  let avatarDataUrl = removePhoto ? null : current.avatarDataUrl;

  if (preset) {
    avatarPreset = preset;
    avatarDataUrl = null;
  } else if (image && typeof image === "object" && "arrayBuffer" in image && "size" in image) {
    const file = image as File;
    if (file.size > 0) {
      if (file.size > MAX_PHOTO_BYTES) throw badRequest("Choose an image smaller than 5 MB.");
      if (!PHOTO_TYPES.has(file.type)) throw badRequest("Choose a PNG, JPEG or WebP image.");
      const bytes = Buffer.from(await file.arrayBuffer());
      avatarDataUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
      avatarPreset = null;
    }
  }

  const profile: ProfileRecord = { displayName, avatarPreset, avatarDataUrl, updatedAt: nowIso() };
  await writeRecord(rowKey("profile", user.accountId), profile);
  await appendAudit(user, "profile.update", "profile", "success", request, { displayName, avatarUpdated: Boolean(avatarDataUrl || avatarPreset) });
  return json({ ok: true, profile: profileDto(user, profile) });
}

async function removePhoto(request: Request, user: StoredUser): Promise<Response> {
  const current = await loadProfile(user.accountId, user.username);
  await writeRecord(rowKey("profile", user.accountId), {
    displayName: current.displayName,
    avatarPreset: null,
    avatarDataUrl: null,
    updatedAt: nowIso(),
  } satisfies ProfileRecord);
  await appendAudit(user, "profile.photo.remove", "profile", "success", request);
  return json({ ok: true });
}

async function profileImage(user: StoredUser): Promise<Response> {
  const profile = await loadProfile(user.accountId, user.username);
  const match = /^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(profile.avatarDataUrl ?? "");
  // Only the media types accepted on upload may ever be served back.
  if (!match || !PHOTO_TYPES.has(match[1])) throw new ApiError(404, "No profile image.");
  return new Response(Buffer.from(match[2], "base64"), {
    status: 200,
    headers: {
      "content-type": match[1],
      "cache-control": "private, max-age=300",
      "x-content-type-options": "nosniff",
      "x-robots-tag": ROBOTS_HEADER,
      "content-disposition": "inline",
    },
  });
}

async function getSaveLocations(user: StoredUser): Promise<Response> {
  return json({ locations: await loadSaveLocations(user.accountId) });
}

async function setSaveLocation(request: Request, user: StoredUser): Promise<Response> {
  const payload = await request.json().catch(() => null) as { kind?: string; path?: string } | null;
  const kind = payload?.kind === "data" || payload?.kind === "rbd" || payload?.kind === "fta" || payload?.kind === "weibull" || payload?.kind === "mil217f" || payload?.kind === "fmeca" || payload?.kind === "lccpm" || payload?.kind === "lcccm" || payload?.kind === "spares" ? payload.kind : null;
  if (!kind) throw badRequest("Choose a supported document type.");
  const extension = ({ data: ".dreg", rbd: ".rbd", fta: ".fta", weibull: ".wbl", mil217f: ".217f", fmeca: ".fmeca", lccpm: ".lccpm", lcccm: ".lcccm", spares: ".spares" } as const)[kind];
  const path = normalisePath(payload?.path).path;
  if (extensionOf(path).toLocaleLowerCase() !== extension) {
    throw badRequest(`Only ${extension} documents can be remembered for this module.`);
  }

  await mutateRecord<SaveLocations>(rowKey("save-locations", user.accountId), current => ({
    ...sanitiseSaveLocations(current),
    [kind]: path,
  }));
  return json({ ok: true, kind, path });
}

async function recordAudit(request: Request, user: StoredUser): Promise<Response> {
  const allowed = new Set(["module.open", "admin.user.create", "admin.user.delete", "document.rename", "report.export", "file.export"]);
  const payload = await request.json().catch(() => null) as { action?: string; resource?: string; detail?: unknown } | null;
  const action = payload?.action ?? "";
  if (!action || !allowed.has(action)) throw badRequest("Unsupported audit action.");
  if (action.startsWith("admin.") && user.role !== "admin") throw new ApiError(403, "Administrator access required.");
  const resource = (payload?.resource ?? "application").slice(0, 240);
  let detail: Record<string, unknown> | undefined;
  if (payload?.detail && typeof payload.detail === "object" && !Array.isArray(payload.detail)) {
    const serialised = JSON.stringify(payload.detail);
    if (serialised.length <= 12_000) detail = payload.detail as Record<string, unknown>;
  }
  const auditAction = action === "file.export" ? "report.export" : action;
  await appendAudit(user, auditAction, resource, "success", request, detail);
  return json({ ok: true }, 201);
}

/* -------------------------------------------------------------------------- */
/* Module scratchpads                                                          */
/* -------------------------------------------------------------------------- */

const WORKSPACE_KEY_PATTERN = /^[\p{L}\p{N} _.:@/-]{1,200}$/u;
const MAX_WORKSPACE_BYTES = 5_000_000;

function normaliseWorkspaceKey(value: string | null | undefined) {
  const key = (value ?? "").trim();
  if (!WORKSPACE_KEY_PATTERN.test(key) || key.includes("..")) throw badRequest("Invalid workspace key.");
  return key;
}

function workspaceRecordKey(accountId: string, key: string) {
  return `workspace:${ownerAccountId(accountId)}:${key}`;
}

async function readWorkspace(request: Request, user: StoredUser): Promise<Response> {
  const key = normaliseWorkspaceKey(new URL(request.url).searchParams.get("key"));
  const value = await readRecord<unknown>(workspaceRecordKey(user.accountId, key));
  return json({ key, value: value ?? null });
}

async function writeWorkspace(request: Request, user: StoredUser): Promise<Response> {
  const payload = await request.json().catch(() => null) as { key?: string; value?: unknown } | null;
  const key = normaliseWorkspaceKey(payload?.key);
  const text = JSON.stringify(payload?.value ?? null);
  if (byteLength(text) > MAX_WORKSPACE_BYTES) throw badRequest("This workspace snapshot is too large to save.");
  await writeRecord(workspaceRecordKey(user.accountId, key), payload?.value ?? null);
  return json({ ok: true, key });
}

/* -------------------------------------------------------------------------- */
/* Administrator directory                                                     */
/* -------------------------------------------------------------------------- */

async function listUsers(): Promise<Response> {
  const users = await loadUsers();
  return json({
    users: users.map(candidate => ({
      id: candidate.accountId,
      username: candidate.username,
      usernameKey: candidate.usernameKey,
      role: candidate.role,
      active: candidate.active,
      createdAt: candidate.createdAt,
      createdBy: candidate.createdBy,
    })),
  });
}

async function createUser(request: Request, actor: StoredUser): Promise<Response> {
  const payload = await request.json().catch(() => null) as { username?: string; password?: string; role?: string } | null;
  const username = (payload?.username ?? "").trim();
  if (username.length < 3 || username.length > 32) throw badRequest("Username must be between 3 and 32 characters.");
  if (!/^[A-Za-z0-9._-]+$/.test(username)) throw badRequest("Username can use letters, numbers, dot, dash and underscore only.");

  const password = payload?.password ?? "";
  if (password.length < 12) throw badRequest("Password must be at least 12 characters.");
  if (password.length > 128) throw badRequest("Password must be 128 characters or fewer.");
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    throw badRequest("Password must contain at least one uppercase letter, one lowercase letter, and one number.");
  }

  const role = "user" as const;
  const usernameKey = username.toLocaleLowerCase();
  const credentials = await createPassword(password);

  const created = await updateUsers(users => {
    if (users.some(candidate => candidate.usernameKey === usernameKey)) {
      throw new ApiError(409, "That username is already in use.");
    }
    const user: StoredUser = {
      accountId: newAccountId(),
      username,
      usernameKey,
      role,
      passwordSalt: credentials.salt,
      passwordHash: credentials.hash,
      active: true,
      createdAt: nowIso(),
      createdBy: actor.username,
    };
    users.push(user);
    return user;
  });

  await appendAudit(actor, "admin.user.create", created.username, "success", request, { role: created.role, createdBy: actor.username });
  return json({
    user: {
      id: created.accountId,
      username: created.username,
      usernameKey: created.usernameKey,
      role: created.role,
      active: created.active,
      createdAt: created.createdAt,
      createdBy: created.createdBy,
    },
  }, 201);
}

async function deleteUser(request: Request, accountId: string, actor: StoredUser): Promise<Response> {
  const removed = await updateUsers(users => {
    const index = users.findIndex(candidate => candidate.accountId === accountId);
    if (index < 0) throw badRequest("That user no longer exists.");
    const user = users[index];
    if (user.accountId === actor.accountId) throw badRequest("You cannot remove the account you are signed in with.");
    users.splice(index, 1);
    return user;
  });

  // Keep the account's files so a recreated user is not silently destructive,
  // but drop its remembered locations and audit rows.
  await removeRecord(rowKey("save-locations", removed.accountId)).catch(() => undefined);
  await removeRecord(rowKey("audit", removed.accountId)).catch(() => undefined);
  await appendAudit(actor, "admin.user.delete", removed.username, "success", request, { accountId: removed.accountId });
  return json({ ok: true });
}

/* -------------------------------------------------------------------------- */
/* Router                                                                      */
/* -------------------------------------------------------------------------- */

export async function handleApi(request: Request, segments: string[]): Promise<Response> {
  try {
    if (!isSameOriginRequest(request)) {
      throw new ApiError(403, "Cross-site requests are not allowed.");
    }

    const path = `/api/${segments.join("/")}`;
    const method = request.method.toUpperCase();
    const ipKey = `ip:${clientIp(request) ?? "unknown"}`;

    // Outer IP budget applies before body parsing, session lookup or routing so
    // floods are rejected cheaply and unauthenticated scans cannot hammer the
    // token verifier or storage layer.
    enforceRateLimit("api-ip", ipKey);

    // Internal docs, schema probes and debug endpoints are indistinguishable
    // from missing routes, even for signed-in accounts.
    if (isHiddenProbePath(path)) return json({ error: "Not found." }, 404, { "x-robots-tag": ROBOTS_HEADER });

    // Cap every state-changing request before it is buffered. Individual JSON
    // endpoints enforce tighter limits; this is the outer guard for multipart
    // profile uploads (5 MB image) and the module snapshot writer (5 MB).
    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > 6_000_000) {
      throw new ApiError(413, "Request body is too large.");
    }

    // Sign-in is the only public API operation. Every other request resolves
    // the signed cookie once here, then uses this server-owned identity for
    // resource ownership and role checks below.
    if (path === "/api/auth/login" && method === "POST") {
      enforceRateLimit("login-ip", ipKey);
      return await login(request);
    }
    if (path === "/api/contact" && method === "POST") {
      enforceRateLimit("contact-ip", ipKey);
      return await submitContact(request);
    }
    const isOAuthRequest = method === "GET" && (
      path === "/api/auth/providers"
      || path === "/api/auth/google"
      || path === "/api/auth/microsoft"
      || path === "/api/auth/google/callback"
      || path === "/api/auth/microsoft/callback"
      || path.startsWith("/api/cloud/connect/")
    );
    if (isOAuthRequest) enforceRateLimit("oauth-ip", ipKey);
    if (path === "/api/auth/providers" && method === "GET") return json({ google: oauthConfigured("google"), microsoft: oauthConfigured("microsoft") });
    if (path === "/api/auth/google" && method === "GET") return await startCloudLogin(request, "google");
    if (path === "/api/auth/microsoft" && method === "GET") return await startCloudLogin(request, "microsoft");
    if (path === "/api/auth/google/callback" && method === "GET") return await finishCloudLogin(request, "google");
    if (path === "/api/auth/microsoft/callback" && method === "GET") return await finishCloudLogin(request, "microsoft");
    // Health is intentionally public so a platform probe can verify the live
    // process before any user has signed in. It contains no account data.
    if (path === "/api/health" && method === "GET") {
      enforceRateLimit("probe-ip", ipKey);
      return json({ ok: true, storage: usingPostgres() ? "postgresql" : "filesystem", cache: usingRedis() ? "redis" : "disabled", time: nowIso() });
    }
    const administratorPath = path.startsWith("/api/admin/");
    const user = administratorPath ? await requireUser(request, true) : await requireUser(request);
    enforceRateLimit("api-account", `account:${user.accountId}`);
    if (administratorPath) enforceRateLimit("admin-account", `account:${user.accountId}`);

    // Every authenticated state change must echo the synchronizer token bound
    // to this session, on top of the same-origin check performed above.
    if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS" && !hasValidCsrfToken(request)) {
      throw new ApiError(403, "Invalid or missing CSRF token. Refresh the page and try again.");
    }
    if (path === "/api/metrics" && method === "GET") {
      if (user.role !== "admin") throw new ApiError(403, "Administrator access required.");
      const body = [
        "# HELP ramsport_up RAMSport process availability.",
        "# TYPE ramsport_up gauge",
        "ramsport_up 1",
        "# HELP ramsport_process_uptime_seconds RAMSport process uptime in seconds.",
        "# TYPE ramsport_process_uptime_seconds gauge",
        `ramsport_process_uptime_seconds ${Math.round(process.uptime())}`,
      ].join("\n") + "\n";
      return new Response(body, { status: 200, headers: { "content-type": "text/plain; version=0.0.4", "cache-control": "no-store", "x-robots-tag": ROBOTS_HEADER } });
    }
    if (method === "POST" && isCalculationPath(path)) enforceRateLimit("calculation-account", `account:${user.accountId}`);
    const requestedModule = requiredModuleForPath(new URL(request.url).pathname.replace(/^\/api/, ""));
    if (requestedModule && user.role !== "admin" && !allowedModules(user).includes(requestedModule)) throw new ApiError(403, "This RAMSport module is not included in your access. Contact the administrator.");

    if (path === "/api/auth/logout" && method === "POST") return await logout(request, user);
    if (path === "/api/auth/session" && method === "GET") {
      const sessionToken = readCookie(request, SESSION_COOKIE);
      const response = json({
        user: { accountId: user.accountId, username: user.username, role: user.role, modules: user.modules ?? ENGINEERING_MODULES },
        csrfToken: sessionToken ? csrfTokenForSession(sessionToken) : undefined,
      });
      // Existing sessions issued before CSRF cookies were introduced receive
      // one on their first session read without having to sign in again.
      return sessionToken ? withSetCookies(response, [csrfCookie(sessionToken, request)]) : response;
    }

    // Calculation endpoints are authenticated and module-gated here. The
    // client migration will be a separate change; these routes intentionally
    // return the existing engine result shapes without touching documents.
    if (path === "/api/rbd/calculate" && method === "POST") return await calculateRbdEndpoint(request);
    if (path === "/api/fta/calculate" && method === "POST") return await calculateFtaEndpoint(request);

    if (path === "/api/files" && method === "GET") return await listFiles(user);
    if (path === "/api/files" && method === "POST") return await createEntry(request, user);
    if (path === "/api/files" && method === "PATCH") return await renameEntry(request, user);
    if (path === "/api/files" && method === "DELETE") return await deleteEntry(request, user);

    if (path === "/api/files/content" && method === "GET") return await readDocument(request, user);
    if (path === "/api/files/content" && method === "PUT") return await writeDocument(request, user);

    if (path === "/api/profile" && method === "GET") return await getProfile(user);
    if (path === "/api/profile" && method === "POST") return await saveProfile(request, user);
    if (path === "/api/profile" && method === "DELETE") return await removePhoto(request, user);
    if (path === "/api/profile/image" && method === "GET") return await profileImage(user);
    if (path === "/api/cloud/status" && method === "GET") {
      const centralFolder = centralFolderForUser(user);
      return json({ connection: centralFolder ? centralCloudStatus(centralFolder) : await cloudStatus(user.accountId) });
    }
    if (path === "/api/cloud/connect/google" && method === "GET") return await startCloudLogin(request, "google", user);
    if (path === "/api/cloud/connect/microsoft" && method === "GET") return await startCloudLogin(request, "microsoft", user);

    if (path === "/api/save-locations" && method === "GET") return await getSaveLocations(user);
    if (path === "/api/save-locations" && method === "POST") return await setSaveLocation(request, user);

    if (path === "/api/workspace" && method === "GET") return await readWorkspace(request, user);
    if (path === "/api/workspace" && method === "PUT") return await writeWorkspace(request, user);

    // Calculation endpoints are authenticated and module-gated by the checks
    // above. Results are deliberately private because they may contain user
    // documents and must never be served from a shared CDN cache.
    if (path === "/api/calculate/fmeca" && method === "POST") return await calculateFmeca(request);
    if (path === "/api/calculate/lcc-pm" && method === "POST") return await calculateLcc(request, "pm");
    if (path === "/api/calculate/lcc-cm" && method === "POST") return await calculateLcc(request, "cm");
    if (path === "/api/calculate/spares" && method === "POST") return await calculateSpares(request);
    if (path === "/api/calculate/weibull" && method === "POST") {
      if (user.role !== "admin" && !allowedModules(user).includes("weibull")) throw new ApiError(403, "Weibull access is not included in your account.");
      return await calculateWeibull(request);
    }
    if (path === "/api/calculate/mil217f" && method === "POST") {
      if (user.role !== "admin" && !allowedModules(user).includes("mil-std-217f")) throw new ApiError(403, "MIL-STD-217F access is not included in your account.");
      return await calculateMil217f(request);
    }
    if (path === "/api/weibull/material-life" && method === "POST") return await calculateMaterialLife(request);

    const bootstrapMatch = /^\/api\/bootstrap\/(weibull|mil217f|mil-std-217f|fmeca|lcc-pm|lcc-cm|spares|spare-parts)$/.exec(path);
    if (bootstrapMatch && method === "GET") {
      const moduleName = bootstrapMatch[1] === "mil217f" ? "mil-std-217f" : bootstrapMatch[1] === "spares" ? "spare-parts" : bootstrapMatch[1];
      return calculationJson(bootstrapPayload(moduleName));
    }

    if (path === "/api/audit" && method === "POST") return await recordAudit(request, user);

    if (path === "/api/admin/users" && method === "GET") {
      return await listUsers();
    }
    if (path === "/api/admin/tracker" && method === "GET") {
      if (user.role !== "admin") throw new ApiError(403, "Administrator access required.");
      return await tracker(request, user);
    }
    if (path === "/api/admin/users" && method === "POST") {
      return await createUser(request, user);
    }
    if (path === "/api/admin/invitations" && method === "POST") {
      if (user.role !== "admin") throw new ApiError(403, "Administrator access required.");
      return await sendInvitation(request, user);
    }
    if (path === "/api/admin/subscribers" && method === "GET") {
      if (user.role !== "admin") throw new ApiError(403, "Administrator access required.");
      const subscribers = await listSubscribers();
      return json({ subscribers: subscribers.slice(-500), ...(subscribers.length > 500 ? { truncated: true } : {}) });
    }
    if (path === "/api/admin/enquiries" && method === "GET") {
      const local = (await readRecord<ContactEnquiry[]>("contact-enquiries") ?? []).slice(-500);
      const remote = (await listSupabaseAccessRequests()).slice(0, 500);
      const localEmails = new Set(local.map(item => item.email.toLowerCase()));
      const synced = remote.filter(item => !localEmails.has(item.email.toLowerCase())).map(item => ({ id: item.id, name: item.name, organisation: item.organisation, email: item.email, query: item.reason, createdAt: item.created_at, status: item.status === "pending" ? "new" : item.status, approvedEmails: item.status === "approved" ? [item.email] : [] }));
      const enquiries = [...local, ...synced];
      return json({ enquiries: enquiries.slice(-500), ...(enquiries.length > 500 ? { truncated: true } : {}) });
    }
    if (path.startsWith("/api/admin/enquiries/") && method === "POST") {
      if (user.role !== "admin") throw new ApiError(403, "Administrator access required.");
      const rest = path.slice("/api/admin/enquiries/".length);
      const slash = rest.indexOf("/");
      let id: string;
      try { id = decodeURIComponent(slash >= 0 ? rest.slice(0, slash) : rest); }
      catch { throw badRequest("That enquiry id is not valid."); }
      const action = slash >= 0 ? rest.slice(slash + 1) : "";
      if (action === "approve") return await approveEnquiry(request, user, id);
      if (action === "reject") return await rejectEnquiry(request, user, id);
      if (action === "resend") return await resendEnquiryInvites(request, user, id);
      if (action === "reply") return await replyToEnquiry(request, user, id);
      throw new ApiError(404, "Not found.");
    }
    if (path === "/api/admin/subscribers" && (method === "POST" || method === "PATCH" || method === "DELETE")) {
      if (user.role !== "admin") throw new ApiError(403, "Administrator access required.");
      return await manageSubscriber(request, user);
    }
    if (path.startsWith("/api/admin/users/") && method === "DELETE") {
      let accountId: string;
      try {
        accountId = decodeURIComponent(path.slice("/api/admin/users/".length));
      } catch {
        throw badRequest("That account id is not valid.");
      }
      return await deleteUser(request, accountId, user);
    }
    if (path.startsWith("/api/admin/users/") && method === "PATCH") {
      const accountId = decodeURIComponent(path.slice("/api/admin/users/".length));
      const payload = await request.json().catch(() => null) as { active?: unknown } | null;
      if (typeof payload?.active !== "boolean") throw badRequest("Account status must be true or false.");
      const target = (await loadUsers()).find(candidate => candidate.accountId === accountId);
      if (!target) throw badRequest("That user no longer exists.");
      if (target.accountId === user.accountId) throw badRequest("You cannot restrict the account you are signed in with.");
      if (target.createdBy !== "system") throw badRequest("Only built-in accounts use this status control.");
      const updated = await setBuiltInAccountActive(accountId, payload.active);
      await appendAudit(user, payload.active ? "user.enable" : "user.restrict", target.username, "success", request);
      return json({ user: updated });
    }

    return json({ error: "Not found." }, 404);
  } catch (error) {
    return errorResponse(error);
  }
}

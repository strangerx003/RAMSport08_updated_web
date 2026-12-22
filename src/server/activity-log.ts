/**
 * Supabase user activity log.
 *
 * Every sign-in attempt (including failures that have no account row) and
 * every audited file/admin/profile action is mirrored into
 * `public.user_activity_logs`. Logging is best-effort: missing Supabase
 * configuration or a temporary outage must never break the user's request.
 */
import { clientIp } from "./rate-limit";
import { insertSupabaseActivity, supabaseConfigured } from "./supabase";

export type ActivityStatus = "success" | "failed" | "denied" | "blocked";

export type ActivityActor = {
  accountId?: string;
  username?: string;
  email?: string;
  role?: string;
  provider?: string;
};

export type ActivityInput = {
  action: string;
  status?: ActivityStatus;
  actor?: ActivityActor;
  provider?: string;
  resource?: string;
  reason?: string;
  detail?: Record<string, unknown>;
  request?: Request;
};

export function actorFromUser(user: { accountId: string; username: string; role: string; provider?: string; passwordHash?: string }): ActivityActor {
  const username = user.username || "";
  const email = username.includes("@") ? username : undefined;
  return {
    accountId: user.accountId,
    username,
    ...(email ? { email } : {}),
    role: user.role,
    provider: user.provider ?? (user.passwordHash ? "password" : undefined),
  };
}

export function actorFromLogin(identifier: string, extra: Partial<ActivityActor> = {}): ActivityActor {
  const username = identifier.trim().slice(0, 200);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) ? username.toLowerCase() : undefined;
  return { ...(username ? { username } : {}), ...(email ? { email } : {}), ...extra };
}

function requestMeta(request?: Request) {
  if (!request) return {} as { ip?: string; userAgent?: string; device?: string };
  const forwarded = (request.headers.get("x-forwarded-for") ?? "").split(",").map(value => value.trim()).filter(Boolean);
  const ip = clientIp(request) || forwarded.at(-1) || request.headers.get("x-real-ip")?.trim() || undefined;
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) || undefined;
  const device = userAgent?.match(/(Windows NT|Mac OS X|Android|iPhone|iPad|Linux)[^;)]*/i)?.[0]?.slice(0, 100) || undefined;
  return { ...(ip ? { ip } : {}), ...(userAgent ? { userAgent } : {}), ...(device ? { device } : {}) };
}

function categoryFor(action: string) {
  if (action.startsWith("auth.")) return "auth";
  if (action.startsWith("project.")) return "files";
  if (action.startsWith("report.") || action.startsWith("file.export")) return "export";
  if (action.startsWith("cloud.")) return "cloud";
  if (action.startsWith("admin.") || action.startsWith("subscriber.") || action.startsWith("enquiry.") || action.startsWith("user.")) return "admin";
  if (action.startsWith("profile.")) return "profile";
  if (action.startsWith("module.") || action.startsWith("document.")) return "module";
  return "general";
}

function eventTypeFor(action: string, status: string) {
  const map: Record<string, string> = {
    "auth.login": "login",
    "auth.cloud-login": "login",
    "auth.logout": "logout",
    "project.save": "file_saved",
    "project.create": "project_created",
    "project.document.create": "file_created",
    "project.folder.create": "folder_created",
    "project.rename": "file_renamed",
    "project.delete": "file_deleted",
    "project.open": "file_opened",
    "report.export": "file_exported",
    "cloud.connect": "cloud_connected",
    "profile.update": "profile_updated",
    "profile.photo.remove": "profile_photo_removed",
    "admin.user.create": "user_created",
    "admin.user.delete": "user_deleted",
    "user.enable": "user_enabled",
    "user.restrict": "user_restricted",
    "subscriber.authorize": "subscriber_authorized",
    "subscriber.invite": "subscriber_invited",
    "subscriber.revoke": "subscriber_revoked",
    "subscriber.update": "subscriber_updated",
  };
  const base = map[action] ?? (action.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").toLowerCase() || "activity");
  if (status === "success") return base;
  if (base === "login") return "login_failed";
  return `${base}_${status}`;
}

function safeDetail(detail: Record<string, unknown> | undefined) {
  if (!detail) return {};
  try {
    const text = JSON.stringify(detail);
    if (text.length <= 16_000) return detail;
    return { truncated: true, preview: text.slice(0, 16_000) };
  } catch {
    return {};
  }
}

export async function recordActivity(input: ActivityInput): Promise<boolean> {
  if (!supabaseConfigured()) return false;
  const status = input.status ?? "success";
  const actor = input.actor ?? {};
  const meta = requestMeta(input.request);
  try {
    return await insertSupabaseActivity({
      event_type: eventTypeFor(input.action, status),
      category: categoryFor(input.action),
      status,
      action: input.action,
      resource: (input.resource ?? "").slice(0, 500),
      reason: input.reason ? input.reason.slice(0, 500) : null,
      actor_account_id: actor.accountId ?? null,
      actor_username: actor.username ?? null,
      actor_email: actor.email ?? null,
      actor_role: actor.role ?? null,
      provider: input.provider ?? actor.provider ?? null,
      ip: meta.ip ?? null,
      user_agent: meta.userAgent ?? null,
      device: meta.device ?? null,
      detail: safeDetail(input.detail),
    });
  } catch (error) {
    console.warn("[RAMSport] Supabase activity log failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

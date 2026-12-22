/** Server-only Supabase access-request and invitation integration. */

type SupabaseRequest = {
  id: string;
  name: string;
  organisation: string;
  email: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  approved_at?: string | null;
  approved_by?: string | null;
};

const baseUrl = () => (process.env.SUPABASE_URL ?? "").trim().replace(/\/$/, "");
const serviceKey = () => (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
export function supabaseConfigured() { return Boolean(baseUrl() && serviceKey()); }
const RARE_DATA_CACHE_MS = 30_000;
let accessRequestsCache: { value: SupabaseRequest[]; at: number } | null = null;
let activityLogsCache = new Map<number, { value: SupabaseActivityRow[]; at: number }>();

export async function supabaseFetch(path: string, init: RequestInit = {}) {
  if (!supabaseConfigured()) return null;
  return fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: {
      apikey: serviceKey(),
      authorization: `Bearer ${serviceKey()}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
}

export async function createSupabaseAccessRequest(input: { name: string; organisation: string; email: string; reason: string }) {
  const response = await supabaseFetch("/rest/v1/access_requests", {
    method: "POST",
    headers: { prefer: "return=representation" },
    body: JSON.stringify({ name: input.name, organisation: input.organisation, email: input.email, reason: input.reason, status: "pending" }),
  });
  if (response && !response.ok) throw new Error("Supabase could not save the access request.");
  accessRequestsCache = null;
  return response ? await response.json() as SupabaseRequest[] : [];
}

export async function listSupabaseAccessRequests() {
  if (accessRequestsCache && Date.now() - accessRequestsCache.at < RARE_DATA_CACHE_MS) return accessRequestsCache.value;
  const response = await supabaseFetch("/rest/v1/access_requests?select=*&order=created_at.desc");
  if (!response) return [];
  if (!response.ok) throw new Error("Supabase access requests could not be read.");
  const value = await response.json() as SupabaseRequest[];
  accessRequestsCache = { value, at: Date.now() };
  return value;
}

export async function approveSupabaseAccessRequest(email: string, adminUsername: string) {
  if (!supabaseConfigured()) return { enabled: false, invited: false };
  const normalizedEmail = email.trim().toLowerCase();
  const encoded = encodeURIComponent(normalizedEmail);
  const approval = { status: "approved", approved_at: new Date().toISOString(), approved_by: adminUsername };
  const update = await supabaseFetch(`/rest/v1/access_requests?email=eq.${encoded}`, {
    method: "PATCH",
    headers: { prefer: "return=representation" },
    body: JSON.stringify(approval),
  });
  if (!update?.ok) throw new Error("Supabase could not approve the access request.");
  const approvedRows = await update.json() as SupabaseRequest[];
  if (!approvedRows.length) throw new Error("No matching Supabase access request was approved.");
  accessRequestsCache = null;

  // Keep the request and invitation in sync. The admin invite endpoint is
  // intentionally called after approval so the Before User Created hook can
  // see the approved request. If delivery fails, restore pending status so an
  // administrator can safely retry without leaving a false approval behind.
  const invite = await supabaseFetch("/auth/v1/admin/invite", { method: "POST", body: JSON.stringify({ email: normalizedEmail }) });
  if (!invite?.ok) {
    await supabaseFetch(`/rest/v1/access_requests?email=eq.${encoded}`, {
      method: "PATCH",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify({ status: "pending", approved_at: null, approved_by: null }),
    });
    throw new Error("The invitation could not be sent; the access request remains pending.");
  }
  return { enabled: true, invited: true };
}

export async function rejectSupabaseAccessRequest(email: string, adminUsername: string) {
  if (!supabaseConfigured()) return;
  const response = await supabaseFetch(`/rest/v1/access_requests?email=eq.${encodeURIComponent(email.toLowerCase())}`, {
    method: "PATCH",
    headers: { prefer: "return=minimal" },
    body: JSON.stringify({ status: "rejected", approved_by: adminUsername }),
  });
  if (response && !response.ok) throw new Error("Supabase could not reject the access request.");
  accessRequestsCache = null;
}

export type SupabaseActivityRow = {
  id: number;
  created_at: string;
  event_type: string;
  category: string;
  status: string;
  action: string;
  resource: string;
  reason?: string | null;
  actor_account_id?: string | null;
  actor_username?: string | null;
  actor_email?: string | null;
  actor_role?: string | null;
  provider?: string | null;
  ip?: string | null;
  user_agent?: string | null;
  device?: string | null;
  detail?: Record<string, unknown> | null;
};

export async function insertSupabaseActivity(row: Record<string, unknown>) {
  const response = await supabaseFetch("/rest/v1/user_activity_logs", {
    method: "POST",
    headers: { prefer: "return=minimal" },
    body: JSON.stringify(row),
    signal: AbortSignal.timeout(5_000),
  });
  if (!response) return false;
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.warn(`[RAMSport] Supabase activity log insert failed (${response.status}): ${detail.slice(0, 200)}`);
    return false;
  }
  activityLogsCache.clear();
  return true;
}

export async function listSupabaseActivityLogs(limit = 200): Promise<SupabaseActivityRow[] | null> {
  const cached = activityLogsCache.get(limit);
  if (cached && Date.now() - cached.at < RARE_DATA_CACHE_MS) return cached.value;
  const response = await supabaseFetch(`/rest/v1/user_activity_logs?select=*&order=created_at.desc&limit=${Math.max(1, Math.min(limit, 1000))}`);
  if (!response || !response.ok) return null;
  try {
    const value = await response.json() as SupabaseActivityRow[];
    activityLogsCache.set(limit, { value, at: Date.now() });
    return value;
  } catch { return null; }
}


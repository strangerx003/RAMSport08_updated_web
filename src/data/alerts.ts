/**
 * Alerts shown in the title-bar bell.
 *
 * Every entry is derived from the same saved workspace records the modules
 * read, so the panel mirrors what the engineer actually sees: unfinished
 * register rows, incomplete failure-mode worksheets, life data that cannot be
 * analysed yet. Nothing here is a placeholder message.
 */

import {
  AlertTriangleIcon,
  ClipboardCheckIcon,
  DatabaseIcon,
  FlaskConicalIcon,
  ShieldAlertIcon,
  type LucideIcon,
} from "lucide-react";
import {
  readAssetsIfPresent,
  readFmeca,
  readLccPm,
  readWeibull,
} from "@/data/workspace";

export type AlertTone = "success" | "danger" | "info" | "warning";

export type AppAlert = {
  /** Stable across reloads so "read" state survives a new session. */
  id: string;
  icon: LucideIcon;
  tone: AlertTone;
  message: string;
  category: string;
  href: string;
};

const ALERT_READ_KEY = "ramsport-alerts-read";
const TONE_ORDER: Record<AlertTone, number> = { danger: 0, warning: 1, info: 2, success: 3 };
const MAX_ALERTS = 6;

/**
 * How long an alert stays read or swiped away before an unresolved finding
 * returns to the bell. Dismissals are temporary by design: the bell mirrors
 * live workspace records, so hiding a finding must not make it disappear for
 * ever. A fresh sign-in clears the marks immediately as well.
 */
export const ALERT_SNOOZE_MS = 30 * 60 * 1000;

export type AlertMarks = {
  /** id -> epoch ms until which the unread indicator stays cleared. */
  read: Record<string, number>;
  /** id -> epoch ms until which the alert stays swiped out of the list. */
  dismissed: Record<string, number>;
};

/**
 * Which worksheets the signed-in account may actually open. The bell must not
 * report work in modules the user cannot reach, otherwise it looks like the
 * app is inventing notifications. Files and the Data Register are always
 * available, matching the navigation rules in AppShell.
 */
export type AlertScope = {
  modules?: string[];
  isAdmin?: boolean;
};

export function alertHrefAllowed(href: string, scope?: AlertScope) {
  if (!scope || scope.isAdmin) return true;
  if (href === "/data-register" || href === "/dashboard") return true;
  return (scope.modules ?? []).includes(href.replace(/^\//, ""));
}

function pruneExpiryMap(record: Record<string, number>, now: number) {
  const next: Record<string, number> = {};
  for (const [id, expires] of Object.entries(record)) {
    if (typeof expires === "number" && Number.isFinite(expires) && expires > now) next[id] = expires;
  }
  return next;
}

function expiryMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const next: Record<string, number> = {};
  for (const [id, expires] of Object.entries(value as Record<string, unknown>)) {
    if (typeof expires === "number" && Number.isFinite(expires) && expires > 0) next[id] = expires;
  }
  return next;
}

export function pruneAlertMarks(marks: AlertMarks, now = Date.now()): AlertMarks {
  const read = pruneExpiryMap(marks.read, now);
  const dismissed = pruneExpiryMap(marks.dismissed, now);
  if (Object.keys(read).length === Object.keys(marks.read).length
    && Object.keys(dismissed).length === Object.keys(marks.dismissed).length) return marks;
  return { read, dismissed };
}

export function readAlertMarks(now = Date.now()): AlertMarks {
  if (typeof window === "undefined") return { read: {}, dismissed: {} };
  try {
    const raw = window.document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${ALERT_READ_KEY}=`))
      ?.slice(ALERT_READ_KEY.length + 1);
    if (!raw) return { read: {}, dismissed: {} };
    const value: unknown = JSON.parse(decodeURIComponent(raw));
    // Legacy cookies stored a flat array of ids that stayed hidden for a year.
    // Treat them as a fresh snooze so unresolved findings return later.
    if (Array.isArray(value)) {
      const read: Record<string, number> = {};
      const until = now + ALERT_SNOOZE_MS;
      for (const id of value) if (typeof id === "string") read[id] = until;
      return { read, dismissed: {} };
    }
    if (value && typeof value === "object") {
      const data = value as { read?: unknown; dismissed?: unknown };
      return pruneAlertMarks({ read: expiryMap(data.read), dismissed: expiryMap(data.dismissed) }, now);
    }
    return { read: {}, dismissed: {} };
  } catch {
    return { read: {}, dismissed: {} };
  }
}

export function writeAlertMarks(marks: AlertMarks, now = Date.now()) {
  if (typeof window === "undefined") return;
  try {
    const pruned = pruneAlertMarks(marks, now);
    const readIds = Object.keys(pruned.read);
    const dismissedIds = Object.keys(pruned.dismissed);
    if (!readIds.length && !dismissedIds.length) {
      window.document.cookie = `${ALERT_READ_KEY}=; Path=/; Max-Age=0; SameSite=Lax`;
      return;
    }
    const payload = {
      read: Object.fromEntries(readIds.map((id) => [id, Math.round(pruned.read[id])])),
      dismissed: Object.fromEntries(dismissedIds.map((id) => [id, Math.round(pruned.dismissed[id])])),
    };
    const value = encodeURIComponent(JSON.stringify(payload));
    window.document.cookie = `${ALERT_READ_KEY}=${value}; Path=/; Max-Age=${Math.ceil(ALERT_SNOOZE_MS / 1000)}; SameSite=Lax`;
  } catch {
    /* storage disabled */
  }
}

export function markAlertsRead(marks: AlertMarks, ids: string[], now = Date.now()): AlertMarks {
  const until = now + ALERT_SNOOZE_MS;
  const read = { ...marks.read };
  let changed = false;
  for (const id of ids) {
    if ((read[id] ?? 0) < until) { read[id] = until; changed = true; }
  }
  return changed ? { ...marks, read } : marks;
}

export function dismissAlert(marks: AlertMarks, id: string, now = Date.now()): AlertMarks {
  const until = now + ALERT_SNOOZE_MS;
  return {
    read: { ...marks.read, [id]: until },
    dismissed: { ...marks.dismissed, [id]: until },
  };
}

/** Drop marks for alerts that no longer exist; a recurring finding starts clean. */
export function retainAlertMarks(marks: AlertMarks, alerts: { id: string }[], now = Date.now()): AlertMarks {
  const ids = new Set(alerts.map((item) => item.id));
  const keep = (record: Record<string, number>) => Object.fromEntries(
    Object.entries(record).filter(([id, expires]) => ids.has(id) && expires > now),
  );
  const read = keep(marks.read);
  const dismissed = keep(marks.dismissed);
  const same = Object.keys(read).length === Object.keys(marks.read).length
    && Object.keys(dismissed).length === Object.keys(marks.dismissed).length;
  return same ? marks : { read, dismissed };
}

export function clearAlertMarks() {
  if (typeof window === "undefined") return;
  try {
    window.document.cookie = `${ALERT_READ_KEY}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    /* storage disabled */
  }
}

function plural(count: number, singular: string, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export async function loadAlerts(scope?: AlertScope): Promise<AppAlert[]> {
  const allow = (href: string) => alertHrefAllowed(href, scope);

  const [assets, fmeca, weibull, lccPm] = await Promise.all([
    allow("/data-register") ? readAssetsIfPresent().catch(() => null) : Promise.resolve(null),
    allow("/fmeca") ? readFmeca().catch(() => null) : Promise.resolve(null),
    allow("/weibull") ? readWeibull().catch(() => null) : Promise.resolve(null),
    allow("/lcc-pm") ? readLccPm().catch(() => null) : Promise.resolve(null),
  ]);

  const alerts: AppAlert[] = [];

  /* ---------------------------------------------------------------- Register
     Only a saved register counts as "worked". Before the engineer saves, the
     start-up baseline is not their data and must not raise alerts. */
  if (assets && assets.length) {
    const drafts = assets.filter(asset => asset.status === "Draft").length;
    const reviews = assets.filter(asset => asset.status === "In review").length;
    const missingRate = assets.filter(asset => !(Number(asset.lambda) > 0)).length;

    if (missingRate) {
      alerts.push({
        id: "register-missing-rate",
        icon: ShieldAlertIcon,
        tone: "danger",
        message: `${plural(missingRate, "component")} in the Data Register ${missingRate === 1 ? "has" : "have"} no failure rate`,
        category: "Data Register",
        href: "/data-register",
      });
    }
    if (drafts) {
      alerts.push({
        id: "register-draft",
        icon: DatabaseIcon,
        tone: "warning",
        message: `${plural(drafts, "component")} still ${drafts === 1 ? "sits" : "sit"} in Draft status`,
        category: "Data Register",
        href: "/data-register",
      });
    }
    if (reviews) {
      alerts.push({
        id: "register-review",
        icon: ClipboardCheckIcon,
        tone: "info",
        message: `${plural(reviews, "component")} awaiting validation review`,
        category: "Data Register",
        href: "/data-register",
      });
    }
  }

  /* ------------------------------------------------------------------- FMECA */
  if (fmeca && fmeca.items.length) {
    const safetyModes = fmeca.items.flatMap(item => item.modes).filter(mode => mode.severity === "S1" || mode.severity === "S2");
    const unmitigated = safetyModes.filter(mode => !mode.compensating.trim()).length;
    if (unmitigated) {
      alerts.push({
        id: "fmeca-unmitigated",
        icon: AlertTriangleIcon,
        tone: "danger",
        message: `${plural(unmitigated, "S1/S2 failure mode")} ${unmitigated === 1 ? "has" : "have"} no mitigation recorded`,
        category: "FMECA",
        href: "/fmeca",
      });
    }
  }

  /* ----------------------------------------------------------------- Weibull
     A saved worksheet with too few failure times is a genuine "finish this"
     alert; an untouched module stays silent. */
  if (weibull && weibull.points.length < 2) {
    alerts.push({
      id: "weibull-points",
      icon: FlaskConicalIcon,
      tone: "warning",
      message: "Weibull life data needs at least two failure times",
      category: "Weibull Analysis",
      href: "/weibull",
    });
  }

  /* -------------------------------------------------------------------- LCC */
  if (lccPm && lccPm.assets.length) {
    const withoutTasks = lccPm.assets.filter(asset => !asset.pmTasks.length).length;
    if (withoutTasks) {
      alerts.push({
        id: "lcc-pm-tasks",
        icon: AlertTriangleIcon,
        tone: "info",
        message: `${plural(withoutTasks, "LCC-PM asset")} without preventive-maintenance tasks`,
        category: "LCC-PM",
        href: "/lcc-pm",
      });
    }
  }

  return alerts
    .sort((first, second) => TONE_ORDER[first.tone] - TONE_ORDER[second.tone])
    .slice(0, MAX_ALERTS);
}

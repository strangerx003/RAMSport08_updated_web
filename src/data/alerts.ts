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

export function readAlertReadIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${ALERT_READ_KEY}=`))
      ?.slice(ALERT_READ_KEY.length + 1);
    const value: unknown = JSON.parse(raw ? decodeURIComponent(raw) : "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function writeAlertReadIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    const value = encodeURIComponent(JSON.stringify(Array.from(new Set(ids))));
    window.document.cookie = `${ALERT_READ_KEY}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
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

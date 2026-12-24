/**
 * Privacy-conscious browser analytics with PostHog.
 *
 * - Disabled unless NEXT_PUBLIC_POSTHOG_KEY is configured at build time.
 * - No autocapture, no session recording, no surveys/feature-flag fetches and
 *   no persistent browser storage (memory persistence only).
 * - URL query strings and credential/identity fields are stripped before send.
 * - Only pseudonymous account ids and non-sensitive UI events are captured.
 */

import posthog from "posthog-js";

type EventProperties = Record<string, string | number | boolean | null | undefined>;

const SENSITIVE_KEY = /pass(word|code)?|token|secret|e-?mail|username|invite|csrf|cookie|authorization/i;
let started = false;

function config() {
  const key = (process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "").trim();
  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com").trim();
  return { key, host };
}

function safeUrl(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return undefined;
  }
}

function sanitiseProperties(properties: Record<string, unknown> | undefined) {
  if (!properties) return properties;
  for (const key of Object.keys(properties)) {
    if (SENSITIVE_KEY.test(key)) delete properties[key];
    else if (key === "$current_url" || key === "$referrer" || key === "$initial_current_url" || key === "$initial_referrer") {
      const cleaned = safeUrl(properties[key]);
      if (cleaned === undefined) delete properties[key];
      else properties[key] = cleaned;
    } else if (typeof properties[key] === "string" && /^https?:\/\//i.test(properties[key] as string)) {
      const cleaned = safeUrl(properties[key]);
      if (cleaned !== undefined) properties[key] = cleaned;
    }
  }
  return properties;
}

export function analyticsEnabled(): boolean {
  return typeof window !== "undefined" && Boolean(config().key);
}

export function initPostHog() {
  if (typeof window === "undefined" || started) return;
  started = true;
  const { key, host } = config();
  if (!key) return;
  try {
    posthog.init(key, {
      api_host: host,
      ui_host: host.includes(".i.posthog.com") ? host.replace(".i.posthog.com", ".posthog.com") : undefined,
      defaults: "2025-05-24",
      capture_pageview: false,
      capture_pageleave: false,
      autocapture: false,
      rageclick: false,
      capture_dead_clicks: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_feature_flags: true,
      disable_external_dependency_loading: true,
      person_profiles: "identified_only",
      persistence: "memory",
      respect_dnt: true,
      cross_subdomain_cookie: false,
      before_send: (event) => {
        if (!event) return event;
        sanitiseProperties(event.properties as Record<string, unknown> | undefined);
        return event;
      },
    });
  } catch {
    // A blocked analytics script must never affect the application.
  }
}

/** Call once per pathname; strips query/hash so invites and filters stay private. */
export function capturePageView(pathname: string) {
  if (!analyticsEnabled()) return;
  try {
    posthog.capture("$pageview", {
      $current_url: `${window.location.origin}${pathname}`,
      $pathname: pathname,
    });
  } catch { /* analytics is best-effort */ }
}

export function identifyClientUser(accountId: string, role: "admin" | "user") {
  if (!analyticsEnabled()) return;
  try {
    posthog.identify(accountId, { role });
  } catch { /* analytics is best-effort */ }
}

export function resetClientUser() {
  if (!analyticsEnabled()) return;
  try {
    posthog.reset();
  } catch { /* analytics is best-effort */ }
}

export function captureClientEvent(event: string, properties: EventProperties = {}) {
  if (!analyticsEnabled()) return;
  try {
    posthog.capture(event, properties);
  } catch { /* analytics is best-effort */ }
}

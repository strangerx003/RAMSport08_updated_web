/**
 * Server-side PostHog analytics.
 *
 * Analytics is strictly opt-in: without a project API key every helper is a
 * no-op, so local development and tests never send network traffic. Events
 * must contain operational metadata only; never pass usernames, email
 * addresses, passwords, document names or file contents to these helpers.
 */

import { PostHog } from "posthog-node";

let client: PostHog | null = null;

function postHogConfig(): { key: string; host: string } {
  const key = (process.env.POSTHOG_API_KEY ?? process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "").trim();
  const host = (process.env.POSTHOG_HOST ?? process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com").trim();
  return { key, host };
}

function getClient(): PostHog | null {
  const { key, host } = postHogConfig();
  if (!key) return null;
  if (!client) {
    client = new PostHog(key, {
      host,
      flushAt: 20,
      flushInterval: 10_000,
    });
  }
  return client;
}

export function postHogServerEnabled(): boolean {
  return Boolean(postHogConfig().key);
}

export async function captureServerEvent(
  distinctId: string,
  event: string,
  properties: Record<string, string | number | boolean | null | undefined> = {},
): Promise<void> {
  const posthog = getClient();
  if (!posthog) return;
  try {
    posthog.capture({ distinctId, event, properties });
  } catch {
    // Analytics must never break an application request.
  }
}

export async function shutdownPostHog(): Promise<void> {
  const current = client;
  client = null;
  if (!current) return;
  await current.shutdown().catch(() => undefined);
}

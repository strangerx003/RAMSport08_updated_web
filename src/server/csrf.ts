/**
 * Session-bound CSRF protection.
 *
 * State-changing API requests already have to pass the same-origin check and
 * the session cookie is SameSite=Lax. This module adds a synchronizer token as
 * defence in depth for older browsers and misconfigured proxies:
 *
 * - `ramsport_csrf` is a non-HttpOnly, SameSite=Strict cookie readable by the
 *   first-party client.
 * - Its value is an HMAC of the HttpOnly session token, so a cross-site page
 *   cannot mint a matching pair or reuse a token from another session.
 * - Every authenticated POST/PUT/PATCH/DELETE must echo the value in the
 *   `X-CSRF-Token` header. Public sign-in and contact endpoints remain
 *   protected by the same-origin check because they run before a session
 *   exists.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { isSecureRequest, readCookie, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "./session";

export const CSRF_COOKIE = "ramsport_csrf";
export const CSRF_HEADER = "x-csrf-token";
const CSRF_CONTEXT = "ramsport-csrf-v1";

/** Derive the CSRF token bound to a session token. */
export function csrfTokenForSession(sessionToken: string): string {
  return createHmac("sha256", sessionToken).update(CSRF_CONTEXT).digest("base64url");
}

export function csrfCookie(sessionToken: string, request: Request): string {
  return [
    `${CSRF_COOKIE}=${encodeURIComponent(csrfTokenForSession(sessionToken))}`,
    "Path=/",
    "SameSite=Strict",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    ...(isSecureRequest(request) ? ["Secure"] : []),
  ].join("; ");
}

export function clearCsrfCookie(request: Request): string {
  return [
    `${CSRF_COOKIE}=`,
    "Path=/",
    "SameSite=Strict",
    "Max-Age=0",
    ...(isSecureRequest(request) ? ["Secure"] : []),
  ].join("; ");
}

function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True only when cookie and header both match the token bound to the session. */
export function hasValidCsrfToken(request: Request, sessionToken?: string | null): boolean {
  const session = sessionToken ?? readCookie(request, SESSION_COOKIE);
  if (!session) return false;
  const cookie = readCookie(request, CSRF_COOKIE);
  const header = request.headers.get(CSRF_HEADER)?.trim();
  if (!cookie || !header) return false;
  const expected = csrfTokenForSession(session);
  return constantTimeEqual(cookie, expected) && constantTimeEqual(header, expected);
}

/** Append multiple Set-Cookie headers to a Response without losing any. */
export function withSetCookies(response: Response, cookies: string[]): Response {
  for (const value of cookies) response.headers.append("set-cookie", value);
  return response;
}

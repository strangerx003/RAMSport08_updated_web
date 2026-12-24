// Static, dependency-free regression checks for the RAMSport security hardening.
// Source files are read as text; no build, server or installs are involved.
// Resolve paths against the repository root so this runs from any cwd.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const api = read("src/server/api.ts");
const users = read("src/server/users.ts");
const session = read("src/server/session.ts");
const contact = read("src/server/contact.ts");
const rateLimit = read("src/server/rate-limit.ts");
const nextConfig = read("next.config.ts");
const packageJson = read("package.json");
const csrf = read("src/server/csrf.ts");
const apiClient = read("src/lib/api-client.ts");
const posthogServer = read("src/server/posthog.ts");
const posthogClient = read("src/lib/posthog-client.ts");
const posthogProvider = read("src/components/analytics/PostHogProvider.tsx");
const rootLayout = read("src/app/layout.tsx");

// --- Login hardening --------------------------------------------------------

assert.match(api, /DUMMY_PASSWORD_SALT/, "api.ts must define a dummy password salt");
assert.match(api, /DUMMY_PASSWORD_HASH/, "api.ts must define a dummy password hash");
assert.match(api, /verifyHash\(/, "Login must always call verifyHash to avoid a username oracle");
assert.match(
  api,
  /verifyHash\([\s\S]*?DUMMY_PASSWORD_SALT[\s\S]*?DUMMY_PASSWORD_HASH/,
  "Unknown usernames must verify against the dummy salt/hash pair",
);
assert.match(
  api,
  /throw new ApiError\(429/,
  "The login throttle must fail closed with HTTP 429 when its map is full",
);
assert.match(api, /16_384/, "The login endpoint must cap request bodies at 16,384 bytes");
assert.match(api, /6_000_000/, "The global API must cap request bodies at 6,000,000 bytes");
assert.doesNotMatch(
  api,
  /temporary test login is currently retained/,
  "The old evaluation-login message must stay gone",
);

// --- Development accounts ---------------------------------------------------
// The test/user logins are a development convenience and must never become a
// production backdoor.

assert.match(users, /username: "test"/, "The development test login must remain available");
assert.doesNotMatch(users, /username: "user"/, "The development standard user must be removed");
assert.match(users, /devAccountsEnabled/, "Development accounts must be gated");
assert.match(users, /RAMSPORT_DEV_ACCOUNTS/, "The development account gate must be overridable");
assert.match(
  users,
  /NODE_ENV !== "production"/,
  "Development accounts must never seed in production by default",
);
assert.doesNotMatch(
  api,
  /user\.createdBy === "system"/,
  "Seeded development accounts must be protected from deletion",
);

// --- Session cookie and request origin --------------------------------------

assert.doesNotMatch(
  session,
  /headers\.get\(\s*["']x-forwarded-host["']\s*\)/i,
  "session.ts must not trust the client-settable x-forwarded-host header",
);
assert.match(
  session,
  /RAMSPORT_PUBLIC_HOST/,
  "session.ts must allow a canonical public host override",
);
assert.match(
  session,
  /NODE_ENV === "production"/,
  "session.ts must default cookies to Secure in production",
);

// --- Contact endpoint -------------------------------------------------------

assert.match(
  contact,
  /chain\.at\(-1\)/,
  "Contact throttling must key on the trusted right-most proxy hop",
);
assert.match(contact, /emailKey/, "Contact throttling must also key on the email address");
assert.match(contact, /65_536/, "The contact endpoint must cap request bodies at 65,536 bytes");

// --- API rate limiting ------------------------------------------------------

assert.match(rateLimit, /consumeRateLimit/, "The shared API rate limiter must exist");
assert.match(
  rateLimit,
  /chain\.at\(-1\)/,
  "API rate limiting must key on the trusted right-most proxy hop",
);
assert.match(rateLimit, /retry-after/, "Rate-limited responses must include Retry-After");
assert.match(rateLimit, /pruneExpired/, "The limiter must prune expired counters");
assert.match(
  api,
  /enforceRateLimit\("api-ip"/,
  "Every API request must pass through the outer IP rate limit",
);
assert.match(api, /enforceRateLimit\("login-ip"/, "Sign-in must be rate-limited per IP");
assert.match(api, /enforceRateLimit\("contact-ip"/, "Contact must be rate-limited per IP");
assert.match(api, /enforceRateLimit\("api-account"/, "Authenticated API calls must be rate-limited per account");
assert.match(
  api,
  /enforceRateLimit\("calculation-account"/,
  "Calculation endpoints must have a dedicated per-account rate limit",
);

// --- Deployment headers and dependency pin ---------------------------------

assert.match(nextConfig, /poweredByHeader: false/, "Next.js must not advertise its framework");
for (const header of [
  "Content-Security-Policy",
  "Strict-Transport-Security",
  "Cross-Origin-Opener-Policy",
  "Cross-Origin-Resource-Policy",
]) {
  assert.match(nextConfig, new RegExp(header), `The deployment must send ${header}`);
}
assert.match(
  packageJson,
  /"dompurify": "\^3\.5\.1"/,
  "The dompurify override must stay at ^3.5.1",
);

// --- Ownership and origin enforcement ---------------------------------------

assert.match(
  api,
  /requireUser\(request, true\)/,
  "Administrator endpoints must require the admin role",
);
assert.match(api, /isSameOriginRequest\(request\)/, "Mutating API calls must reject cross-site origins");

// --- CSRF synchronizer tokens ------------------------------------------------

assert.match(csrf, /createHmac\("sha256", sessionToken\)/, "CSRF tokens must be bound to the session token");
assert.match(csrf, /timingSafeEqual/, "CSRF token comparisons must be constant time");
assert.match(csrf, /SameSite=Strict/, "The CSRF cookie must be SameSite=Strict");
assert.match(api, /hasValidCsrfToken\(request\)/, "Authenticated mutations must require a valid CSRF token");
assert.match(api, /csrfCookie\(session, request\)/, "Login must issue a session-bound CSRF cookie");
assert.match(api, /clearCsrfCookie\(request\)/, "Logout must clear the CSRF cookie");
assert.match(api, /csrfToken: sessionToken \? csrfTokenForSession\(sessionToken\)/, "The session endpoint must expose the CSRF token for existing sessions");
assert.match(apiClient, /X-CSRF-Token/, "Browser mutations must echo the CSRF token in the request header");
assert.doesNotMatch(api, /csrfTokenForSession\(sessionToken\).*console\.log/, "CSRF tokens must not be logged");

// --- Password-guess throttling ----------------------------------------------

assert.match(api, /const LOGIN_LIMIT = 5;/, "Password login must allow at most five failed guesses per account per window");
assert.match(api, /ratelimit-remaining.*"0"/s, "Blocked sign-in attempts must return rate-limit headers");

// --- PostHog analytics -------------------------------------------------------

assert.match(packageJson, /"posthog-js":/, "posthog-js must be installed for browser analytics");
assert.match(packageJson, /"posthog-node":/, "posthog-node must be installed for server analytics");
assert.match(rootLayout, /<PostHogProvider>/, "The root layout must mount the opt-in analytics provider");
assert.match(posthogClient, /capture_pageview: false/, "Page views must be captured manually without query strings");
assert.match(posthogClient, /autocapture: false/, "PostHog autocapture must stay disabled to protect engineering data");
assert.match(posthogClient, /disable_session_recording: true/, "PostHog session recording must stay disabled");
assert.match(posthogClient, /persistence: "memory"/, "PostHog must not persist identifiers in browser storage");
assert.match(posthogClient, /SENSITIVE_KEY/, "PostHog events must strip sensitive property names");
assert.match(posthogServer, /process\.env\.POSTHOG_API_KEY \?\? process\.env\.NEXT_PUBLIC_POSTHOG_KEY/, "Server analytics must be opt-in through environment configuration");
assert.match(posthogProvider, /initPostHog\(\)/, "The provider must initialise PostHog on the client");
assert.match(nextConfig, /object-src 'none'/, "The CSP must block plugin/object content");
assert.match(nextConfig, /posthogOrigins/, "PostHog origins must only be allowed when configured");

console.log("Security regression checks passed.");

import type { NextConfig } from "next";
// Next bundles Webpack for its config pipeline; the project does not need a
// direct runtime dependency on Webpack.
// @ts-expect-error Next provides this module when evaluating next.config.ts.
import webpack from "webpack";

/**
 * RAMSport server build.
 *
 * The browser calls the same-origin `/api/*` contract. Route handlers persist
 * accounts, project files, profiles and module snapshots on the server using
 * PostgreSQL when `DATABASE_URL` is configured (recommended for production) or a
 * local filesystem store during development.
 */
const isDevelopment = process.env.NODE_ENV !== "production";

// Optional CDN for public assets and Next.js chunks (`NEXT_PUBLIC_CDN_URL`).
// Only a valid http(s) origin is trusted: when it is unset the CSP below stays
// self-only, and when it is set only that one origin is added to the relevant
// directives. Keep the normalisation in step with `src/lib/cdn.ts`.
const cdnBaseUrl = (() => {
  const raw = (process.env.NEXT_PUBLIC_CDN_URL ?? "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
})();
const cdnOrigin = cdnBaseUrl ? new URL(cdnBaseUrl).origin : "";
const cdnSource = cdnOrigin ? ` ${cdnOrigin}` : "";

// `unsafe-eval` is only needed by the development toolchain. Production builds
// run without it, which keeps the CSP meaningfully restrictive. PostHog hosts
// are only added when analytics is actually configured at build time.
const posthogOrigins = (() => {
  const key = (process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "").trim();
  if (!key) return [] as string[];
  const allowed = new Set<string>();
  const add = (raw: string | undefined) => {
    if (!raw) return;
    try {
      const url = new URL(raw.trim());
      if (url.protocol === "https:" || url.protocol === "http:") allowed.add(url.origin);
    } catch { /* ignore malformed optional overrides */ }
  };
  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com").trim();
  add(host);
  add(process.env.NEXT_PUBLIC_POSTHOG_UI_HOST ?? (host.includes("eu.i.posthog.com") ? "https://eu.posthog.com" : "https://us.posthog.com"));
  add(process.env.NEXT_PUBLIC_POSTHOG_ASSETS_HOST ?? (host.includes("eu.i.posthog.com") ? "https://eu-assets.i.posthog.com" : "https://us-assets.i.posthog.com"));
  return [...allowed];
})();
const posthogSource = posthogOrigins.length ? ` ${posthogOrigins.join(" ")}` : "";
const scriptSrc = `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}${cdnSource}${posthogSource}`;

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value:
      `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline'${cdnSource}; img-src 'self' data: blob:${cdnSource}${posthogSource}; font-src 'self' data:${cdnSource}; connect-src 'self'${cdnSource}${posthogSource}; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';${isDevelopment ? "" : " upgrade-insecure-requests;"}`,
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), browsing-topics=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Origin-Agent-Cluster", value: "?1" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  // Never publish readable source maps to browsers in production.
  productionBrowserSourceMaps: false,
  compiler: {
    // Strip debug logging from production client bundles.
    removeConsole: isDevelopment ? false : { exclude: ["error", "warn"] },
  },
  // Set NEXT_STANDALONE=1 for container builds (Dockerfile). Vercel and Render
  // keep their normal build output.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // Automated layout audits drive headless Chrome against 127.0.0.1 instead of
  // localhost. Next refuses the HMR socket across that origin, which leaves the
  // page un-hydrated, so the dev server needs to trust the loopback aliases.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  images: { unoptimized: true },
  // When a CDN is configured Next serves its versioned build chunks (including
  // lazily imported workbench modules) from that prefix. Local/public assets
  // resolve through `assetUrl()` in `src/lib/cdn.ts`.
  assetPrefix: cdnBaseUrl || undefined,
  // Node-only server packages; keep them out of the bundler.
  serverExternalPackages: ["pg", "redis", "posthog-node"],
  webpack(config, { isServer }) {
    if (!isServer) {
      config.resolve ??= {};
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        https: false,
        http: false,
        net: false,
        tls: false,
        child_process: false,
      };
      config.resolve.alias = {
        ...config.resolve.alias,
        "node:fs": false,
        "node:https": false,
        "node:http": false,
        "node:net": false,
        "node:tls": false,
        "node:child_process": false,
      };
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:(fs|https|http|net|tls|child_process)$/, (resource: { request: string }) => {
        resource.request = resource.request.replace(/^node:/, "");
      }));
    }
    return config;
  },
  async rewrites() {
    return [{ source: "/robots.txt", destination: "/website/robots.txt" }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // API responses carry account data and must never be cached or indexed.
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        // Internal workspace surfaces must not be indexed by search engines.
        source: "/(dashboard|admin|tracker|files|data-register|weibull|mil-std-217f|fmeca|lcc-pm|lcc-cm|spare-parts|rbd|fta|compliance|billing|settings|profile)/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
      {
        source: "/(dashboard|admin|tracker|files|data-register|weibull|mil-std-217f|fmeca|lcc-pm|lcc-cm|spare-parts|rbd|fta|compliance|billing|settings|profile)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
    ];
  },
};

export default nextConfig;

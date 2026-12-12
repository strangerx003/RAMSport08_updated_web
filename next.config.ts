import type { NextConfig } from "next";

/**
 * RAMSport server build.
 *
 * The browser calls the same-origin `/api/*` contract. Route handlers persist
 * accounts, project files, profiles and module snapshots on the server using
 * PostgreSQL when `DATABASE_URL` is configured (recommended for production) or a
 * local filesystem store during development.
 */
const isDevelopment = process.env.NODE_ENV !== "production";

// `unsafe-eval` is only needed by the development toolchain. Production builds
// run without it, which keeps the CSP meaningfully restrictive.
const scriptSrc = `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`;

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value:
      `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';`,
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  // Set NEXT_STANDALONE=1 for container builds (Dockerfile). Vercel and Render
  // keep their normal build output.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // Automated layout audits drive headless Chrome against 127.0.0.1 instead of
  // localhost. Next refuses the HMR socket across that origin, which leaves the
  // page un-hydrated, so the dev server needs to trust the loopback aliases.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  images: { unoptimized: true },
  // The PostgreSQL driver is a Node package; keep it out of the bundler.
  serverExternalPackages: ["pg"],
  async rewrites() {
    return [{ source: "/robots.txt", destination: "/website/robots.txt" }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // API responses carry account data and must never be cached by a proxy.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, no-cache, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;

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
        // API responses carry account data and must never be cached by a proxy.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, no-cache, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;

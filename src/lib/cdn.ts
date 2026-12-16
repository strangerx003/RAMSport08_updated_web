import { withBasePath } from "@/lib/base-path";

/**
 * Optional CDN for public assets.
 *
 * Set `NEXT_PUBLIC_CDN_URL` at build time (for example
 * `https://cdn.example.com/ramsport`) to serve the files under `public/` from
 * a CDN. Leave it unset to keep the default first-party behaviour, where
 * assets are resolved from the app origin (and `NEXT_PUBLIC_BASE_PATH` when
 * that is configured).
 *
 * The same environment variable widens the Content-Security-Policy in
 * `next.config.ts` to that origin only, so the default CSP stays strict.
 */
function normaliseCdnBase(rawValue: string | undefined): string {
  const raw = (rawValue ?? "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.origin}${path}`;
  } catch {
    return "";
  }
}

export const CDN_BASE_URL = normaliseCdnBase(process.env.NEXT_PUBLIC_CDN_URL);

/** The configured CDN origin (scheme + host + port), or an empty string. */
export function cdnOrigin(): string {
  if (!CDN_BASE_URL) return "";
  try {
    return new URL(CDN_BASE_URL).origin;
  } catch {
    return "";
  }
}

export function cdnEnabled(): boolean {
  return Boolean(CDN_BASE_URL);
}

function isAbsoluteAsset(path: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(path);
}

/**
 * Resolve a public asset path such as `/brand/ramsport-logo.png` or
 * `/website/assets/css/site.css`. Absolute URLs (`https:`, `data:`, `blob:`)
 * are returned untouched.
 */
export function assetUrl(path: string): string {
  if (!path || isAbsoluteAsset(path)) return path;
  const normalised = path.startsWith("/") ? path : `/${path}`;
  if (CDN_BASE_URL) return `${CDN_BASE_URL}${normalised}`;
  return withBasePath(normalised);
}

/**
 * Resolve a responsive `srcset` string while preserving each candidate's
 * width/density descriptor.
 */
export function assetSrcSet(srcSet: string | undefined): string | undefined {
  if (!srcSet) return undefined;
  return srcSet
    .split(",")
    .map(entry => entry.trim())
    .filter(Boolean)
    .map(entry => {
      const [url, ...descriptor] = entry.split(/\s+/);
      return [assetUrl(url), ...descriptor].join(" ");
    })
    .join(", ");
}
